import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import Stripe from 'stripe';
import crypto from 'crypto';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkDateAvailability, lockDateAtomically, unlockDateAtomically } from '@/lib/availability/atomicDateLockEngine';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import {
  MAX_TOTAL_ESTIMADO_EUR,
  RESERVA_BLOQUEO_PCT,
} from '@/lib/constants/ear-os-ssot';
import { classifyDbFailure } from '@/lib/db/dbFailureClassifier';
import { LANDING_CLUSTERS, sanitizeLandingSlug } from '@/lib/reservar/landing-attribution';
import {
  SOLISTA_PRESUPUESTO_ERROR_CODE,
  describePresupuestoMismatch,
  verifySolistaPresupuesto,
} from '@/lib/reservar/solista-pricing';
import {
  IdempotencyLedger,
  InMemoryIdempotencyStore,
  deriveIdempotencyUuidV5,
  type IdempotencyDomain,
  type IdempotencyRecord,
  type IdempotencyRequest,
  type IdempotencyStore,
} from '@/lib/kernel/idempotency-ledger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://productoraear.com';

// ── BLINDAJE DE ENTRADA (OWASP ASVS L3) ─────────────────────────────────────
// Ventana física razonable de kilometraje para la red nacional. Rechaza NaN,
// Infinity, negativos y valores absurdos que corromperían la telemetría.
const MAX_DISTANCIA_KM = 5000;
// Techo anti-desbordamiento del presupuesto declarado por el cliente.
// P0-2: único valor canónico y compartido con el MCP Concierge (SSOT).
// Prohibido recortar en silencio con `Math.min`: un presupuesto que excede el
// techo se RECHAZA con 400 explícito, jamás se maquilla.
const MAX_TOTAL_ESTIMADO_INPUT_EUR = MAX_TOTAL_ESTIMADO_EUR;
const MAX_FORMATO_CHARS = 120;

interface DepositRequestBody {
  fecha?: unknown;
  formato?: unknown;
  distanciaKm?: unknown;
  horaFin?: unknown;
  totalEstimado?: unknown;
  artistProfileId?: unknown;
  idempotencyKey?: unknown;
  landingSlug?: unknown;
  landingCluster?: unknown;
  landingFormatId?: unknown;
}

interface SanitizedDepositRequest {
  fecha: string;
  formato: string;
  distanciaKm: number;
  horaFin: string;
  totalEstimado: number;
  totalCents: number;
  artistProfileId?: string;
  idempotencyKey?: string;
  /** Slug de la landing de origen (atribución comercial, OWASP-safe). */
  landingSlug?: string;
  /** Clúster de procedencia, siempre dentro de la allow-list. */
  landingCluster?: string;
  /** Formato SSOT que la landing estaba vendiendo. */
  landingFormatId?: string;
}

/** Elimina caracteres de control y colapsa espacios: anti-inyección en metadata Stripe. */
function sanitizeText(value: string, maxLength: number): string {
  let clean = '';
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    clean += code < 32 || code === 127 ? ' ' : char;
  }
  return clean.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

/** Acepta únicamente tokens seguros (ids de artista, claves de idempotencia). */
function sanitizeToken(value: unknown, minLength: number, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length < minLength || trimmed.length > maxLength) return undefined;
  return /^[A-Za-z0-9_-]+$/.test(trimmed) ? trimmed : undefined;
}

/**
 * Normaliza la fecha a `YYYY-MM-DD` y exige un día real del calendario.
 * Rechaza `2026-02-31` (Date lo desbordaría a marzo) y cualquier entrada no ISO.
 */
function parseIsoDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const candidate = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return null;
  const parsed = new Date(`${candidate}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10) === candidate ? candidate : null;
}

/** Franja de finalización en formato 24h estricto; cualquier otra forma se descarta. */
function parseHoraFin(value: unknown): string {
  if (typeof value !== 'string') return '';
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  return match ? `${match[1]}:${match[2]}` : '';
}

/** Convierte a número finito (acepta string numérico de formularios legacy). */
function parseFiniteNumber(value: unknown): number | null {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim().length > 0
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Error tipado de validación. `code` viaja al cuerpo HTTP para que el cliente
 * (y la telemetría) distingan la causa sin leer prosa.
 */
interface DepositRequestError {
  error: string;
  code?: string;
  /** Motivo de máquina del rechazo (`TOTAL_ESTIMADO_NO_COINCIDE`…). */
  reason?: string;
  /** Presupuesto canónico recalculado (euros), si aplica. */
  totalEstimadoCanonico?: number | null;
  /** Presupuesto que declaró el cliente (euros), si aplica. */
  totalEstimadoRecibido?: number | null;
}

/**
 * Narrowing tipado y sanitización del payload. Cero `any`: `req.json()` es
 * `unknown` hasta que este guardián lo convierte en un contrato verificable.
 */
const SolistaDepositEnvelopeSchema = z.object({
  fecha: z.string().trim().min(8),
  formato: z.string().trim().max(MAX_FORMATO_CHARS).optional(),
  distanciaKm: z.union([z.number(), z.string()]),
  horaFin: z.string().optional(),
  totalEstimado: z.union([z.number(), z.string()]).optional(),
  artistProfileId: z.string().optional(),
  idempotencyKey: z.string().optional(),
  landingSlug: z.string().optional(),
  landingCluster: z.string().optional(),
  landingFormatId: z.string().optional(),
});

function parseDepositRequest(rawBody: unknown): SanitizedDepositRequest | DepositRequestError {
  const envelope = SolistaDepositEnvelopeSchema.safeParse(rawBody);
  if (!envelope.success) {
    return {
      error: 'Payload inválido: se espera un objeto JSON de reserva con fecha y distanciaKm.',
      code: 'INVALID_PAYLOAD',
    };
  }

  const body = rawBody as DepositRequestBody;

  const fecha = parseIsoDate(body.fecha);
  if (!fecha) {
    return { error: 'Fecha inválida: se requiere un día real en formato YYYY-MM-DD.' };
  }

  const distanciaKm = parseFiniteNumber(body.distanciaKm);
  if (distanciaKm === null || distanciaKm < 0 || distanciaKm > MAX_DISTANCIA_KM) {
    return {
      error: `Distancia inválida: se requiere un número entre 0 y ${MAX_DISTANCIA_KM} km.`,
    };
  }

  const formatoSanitized = typeof body.formato === 'string' ? sanitizeText(body.formato, MAX_FORMATO_CHARS) : '';
  const totalEstimado = parseFiniteNumber(body.totalEstimado) ?? 0;
  const horaFin = parseHoraFin(body.horaFin);

  // ── P0-2 · GUARD, NO CLAMP ──────────────────────────────────────────────────
  // Un importe negativo o por encima del techo SSOT no se «ajusta»: se rechaza
  // con 400 explícito. El recorte silencioso convertía 100.000.000 € en
  // 1.000.000 € y el cliente recibía un checkout con un número que no pidió.
  if (totalEstimado < 0 || totalEstimado > MAX_TOTAL_ESTIMADO_INPUT_EUR) {
    return {
      error: `PRESUPUESTO_EXCEDE_MAXIMO_LEGAL: el importe debe estar entre 0,00 € y ${MAX_TOTAL_ESTIMADO_INPUT_EUR.toLocaleString('es-ES')},00 €.`,
      code: 'PRESUPUESTO_EXCEDE_MAXIMO_LEGAL',
    };
  }

  // ── P0-4 · GUARD DE PRESUPUESTO CANÓNICO (HTTP 400 antes de tocar la BD) ──
  // El cliente manda `formato` (perfil del configurador o id SSOT) y
  // `totalEstimado`. Ambos se recompilan con la MISMA aritmética del front
  // (`computeSolistaPresupuesto`: tarifa SSOT + `computeSovereignLogistics`).
  // Un importe manipulado —350 € para un ensamble de 1.300 €— deja de llegar
  // a `lockDateAtomically` y jamás se convierte en una reserva real.
  const presupuesto = verifySolistaPresupuesto({
    formato: formatoSanitized.length > 0 ? formatoSanitized : null,
    distanciaKm,
    horaFin,
    totalEstimado: body.totalEstimado,
  });

  if (!presupuesto.ok) {
    return {
      error: describePresupuestoMismatch(presupuesto),
      code: SOLISTA_PRESUPUESTO_ERROR_CODE,
      reason: presupuesto.reason ?? 'TOTAL_ESTIMADO_NO_COINCIDE',
      totalEstimadoCanonico:
        presupuesto.canonicoCents === null ? null : presupuesto.canonicoCents / 100,
      totalEstimadoRecibido:
        presupuesto.declaradoCents === null ? null : presupuesto.declaradoCents / 100,
    };
  }

  const canonico = presupuesto.presupuesto;
  if (canonico === null) {
    return {
      error: describePresupuestoMismatch(presupuesto),
      code: SOLISTA_PRESUPUESTO_ERROR_CODE,
      reason: 'FORMATO_DESCONOCIDO',
    };
  }

  // ── ATRIBUCIÓN (P1): procedencia de la landing ────────────────────────────
  // El clúster NUNCA se acepta como texto libre: allow-list cerrada o vacío.
  // El slug se valida con el mismo contrato que usa el configurador cliente.
  const landingSlug = sanitizeLandingSlug(body.landingSlug) ?? undefined;
  const clusterRaw =
    typeof body.landingCluster === 'string'
      ? sanitizeText(body.landingCluster, 40).toLowerCase()
      : '';
  const landingCluster = (LANDING_CLUSTERS as readonly string[]).includes(clusterRaw)
    ? clusterRaw
    : undefined;
  const landingFormatId = sanitizeToken(body.landingFormatId, 2, 32)?.toLowerCase();

  return {
    fecha,
    formato: canonico.formato.name,
    distanciaKm,
    horaFin,
    // El importe que viaja a Stripe y a la BD es el CANÓNICO recalculado, no el
    // que declaró el navegador (ambos ya coinciden al céntimo tras el guard).
    totalEstimado: canonico.totalEur,
    totalCents: canonico.totalCents,
    artistProfileId: sanitizeToken(body.artistProfileId, 1, 64) ?? canonico.formato.id,
    idempotencyKey: sanitizeToken(body.idempotencyKey, 8, 128),
    landingSlug,
    landingCluster,
    landingFormatId,
  };
}

/**
 * Vista tipada de un error de Stripe v22 sin `any`: el discriminante fiable es
 * `type` (`StripeRateLimitError`, `StripeConnectionError`, `StripeAPIError`…)
 * y `code` sólo cuando es un string (`rate_limit`, `idempotency_error`…).
 */
interface StripeErrorView {
  readonly type: string;
  readonly code: string;
}

interface SolistaDepositSuccessPayload {
  readonly url: string;
  readonly orderId: string;
  readonly priceLockHash: string;
  readonly idempotencyUuidV5: string;
  readonly depositCents: number;
  readonly fecha: string;
  readonly checkoutTitle: string;
  readonly landingSlug: string;
  readonly landingCluster: string;
}

class SolistaDepositHttpError extends Error {
  readonly status: number;
  readonly payload: Record<string, unknown>;
  readonly responseHeaders: Record<string, string>;

  constructor(
    status: number,
    payload: Record<string, unknown>,
    responseHeaders: Record<string, string> = { 'Cache-Control': 'no-store' },
  ) {
    super(typeof payload.error === 'string' ? payload.error : `HTTP_${status}`);
    this.status = status;
    this.payload = payload;
    this.responseHeaders = responseHeaders;
  }
}

class PrismaIdempotencyStore<TResult> implements IdempotencyStore<TResult> {
  private readonly fallback = new InMemoryIdempotencyStore<TResult>();

  async get(key: string): Promise<IdempotencyRecord<TResult> | null> {
    try {
      const row = await prisma.idempotencyKeyRecord.findUnique({
        where: { idempotencyKey: key },
      });
      if (!row) return this.fallback.get(key);
      return {
        idempotencyKey: row.idempotencyKey,
        domain: row.domain as IdempotencyDomain,
        payloadSha256: row.payloadSha256,
        status: row.status as IdempotencyRecord<TResult>['status'],
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        result: row.resultJson === null ? undefined : (row.resultJson as unknown as TResult),
      };
    } catch (err: unknown) {
      console.error('[SOLISTA DEPOSIT] PrismaIdempotencyStore.get fallback RAM:', err instanceof Error ? err.message : String(err));
      return this.fallback.get(key);
    }
  }

  async set(key: string, record: IdempotencyRecord<TResult>): Promise<void> {
    try {
      const resultJson =
        record.result === undefined
          ? Prisma.JsonNull
          : (record.result as unknown as Prisma.InputJsonValue);
      await prisma.idempotencyKeyRecord.upsert({
        where: { idempotencyKey: key },
        create: {
          idempotencyKey: key,
          domain: record.domain,
          payloadSha256: record.payloadSha256,
          status: record.status,
          resultJson,
        },
        update: {
          domain: record.domain,
          payloadSha256: record.payloadSha256,
          status: record.status,
          resultJson,
        },
      });
    } catch (err: unknown) {
      console.error('[SOLISTA DEPOSIT] PrismaIdempotencyStore.set fallback RAM:', err instanceof Error ? err.message : String(err));
      await this.fallback.set(key, record);
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await prisma.idempotencyKeyRecord.deleteMany({
        where: { idempotencyKey: key },
      });
    } catch (err: unknown) {
      console.error('[SOLISTA DEPOSIT] PrismaIdempotencyStore.delete fallback RAM:', err instanceof Error ? err.message : String(err));
    }
    await this.fallback.delete(key);
  }
}

const solistaDepositLedger = new IdempotencyLedger<SolistaDepositSuccessPayload>(
  new PrismaIdempotencyStore<SolistaDepositSuccessPayload>(),
);

/** Extrae la vista tipada de un error de Stripe; `null` si no lo es. */
function asStripeError(error: unknown): StripeErrorView | null {
  if (typeof error !== 'object' || error === null) return null;
  const record = error as Record<string, unknown>;
  const type = record.type;
  if (typeof type !== 'string' || !type.startsWith('Stripe')) return null;
  const code = record.code;
  return { type, code: typeof code === 'string' ? code : '' };
}

export async function POST(req: NextRequest) {
  // Declarado fuera del `try` para que el clasificador del `catch` disponga de
  // la misma referencia tipada (cero `any`, cero `TS18046`).
  let stripe: Stripe | null = null;
  try {
    const stripeSecret = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecret) {
      // Resiliencia S-Class: si el servidor no tiene inyectada la clave secreta de API,
      // nunca bloqueamos el cobro. Redirigimos al Stripe Payment Link oficial configurado.
      const fallbackUrl =
        process.env.NEXT_PUBLIC_STRIPE_SOLISTA_LINK ||
        'https://buy.stripe.com/5kQ5kF2Ryh03fCT3Et4Vy0f';
      return NextResponse.json({
        url: fallbackUrl,
        mode: 'payment_link_fallback',
        warning: 'stripe_secret_missing_fallback_to_payment_link',
      });
    }

    stripe = new Stripe(stripeSecret, {
      apiVersion: '2025-01-27.acacia' as never,
    });

    // Lectura defensiva: un body corrupto jamás debe escalar a un 500.
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = parseDepositRequest(rawBody);

    if ('error' in parsed) {
      // P0-2 / P0-4: el motivo viaja con código de máquina accionable
      // (`PRESUPUESTO_EXCEDE_MAXIMO_LEGAL`, `PRESUPUESTO_NO_COINCIDE_CON_CALCULO_CANONICO`),
      // no como prosa suelta imposible de auditar.
      const errorPayload: Record<string, unknown> = {
        ok: false,
        error: parsed.error,
        errorCode: parsed.code ?? 'SOLICITUD_INVALIDA',
      };
      if (parsed.code !== undefined) errorPayload.code = parsed.code;
      if (parsed.reason !== undefined) errorPayload.reason = parsed.reason;
      if (parsed.totalEstimadoCanonico !== undefined) {
        errorPayload.totalEstimadoCanonico = parsed.totalEstimadoCanonico;
      }
      if (parsed.totalEstimadoRecibido !== undefined) {
        errorPayload.totalEstimadoRecibido = parsed.totalEstimadoRecibido;
      }

      return NextResponse.json(errorPayload, {
        status: 400,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const {
      fecha,
      formato,
      distanciaKm,
      horaFin,
      totalEstimado,
      totalCents,
      artistProfileId,
      idempotencyKey,
      landingSlug,
      landingCluster,
      landingFormatId,
    } = parsed;

    // Sutura Comercial (SSOT): 50 % exacto en céntimos enteros (sin floats ni Math.min).
    const depositCents = Math.round(totalCents * RESERVA_BLOQUEO_PCT);
    const depositEur = depositCents / 100;

    // Atribución lista para persistir: cadena vacía = sin procedencia declarada.
    const attributionSlug = landingSlug ?? '';
    const attributionCluster = landingCluster ?? '';
    const attributionFormatId = landingFormatId ?? '';
    const lockHolder = artistProfileId ?? 'edwin-agudelo';

    // Idempotencia de orden: si el cliente aporta una clave estable, dos reintentos
    // del mismo intento producen el MISMO orderId, el MISMO priceLockHash y el MISMO
    // UUID v5 determinista RFC 4122 (SCORECARD Ω-DIAMANTE §19).
    const orderId = `EAR-SOLISTA-${idempotencyKey ?? Date.now()}`;
    const priceLockHash = crypto
      .createHash('sha256')
      .update(`${orderId}-${depositCents}-${fecha}-${stripeSecret}`)
      .digest('hex');
    const priceLockRef = { idempotencyKey: priceLockHash };

    const operationScopeToken = idempotencyKey
      ? crypto.createHash('sha256').update(idempotencyKey).digest('hex').slice(0, 32)
      : crypto.randomUUID().replace(/-/g, '');

    const idempotencyRequest: IdempotencyRequest = {
      domain: 'STRIPE_CHARGE',
      entityId: lockHolder,
      operation: `solista_deposit:${operationScopeToken}`,
      eventDateIso: fecha,
      amountCents: depositCents,
      currency: 'EUR',
      metadata: {
        formato,
        distanciaKm,
        horaFin,
        totalEstimadoCents: totalCents,
      },
    };
    const expectedUuidV5 = deriveIdempotencyUuidV5(idempotencyRequest);
    const stripeClient = stripe;

    const idempotentOutcome = await solistaDepositLedger.executeOnce(
      idempotencyRequest,
      async (stripeIdempotencyKey: string): Promise<SolistaDepositSuccessPayload> => {
        // ── W06-001 · GUARDIÁN ANTI-COLISIÓN ACID ──────────────────────────────
        // Verificación atómica de disponibilidad ANTES de materializar la sesión
        // Stripe. Impide que dos clientes reserven el mismo sábado.
        const availability = await checkDateAvailability({
          eventDate: fecha,
          artistProfileId,
          // Aislamiento por entidad: la agenda del artista evaluado, no la global.
          entityKind: 'artista',
          entitySlug: artistProfileId,
        });

        if (!availability.available) {
          // La fecha inválida es un error de cliente (400), no una colisión (409).
          if (availability.reason === 'INVALID_DATE') {
            throw new SolistaDepositHttpError(400, {
              ok: false,
              error: 'Fecha inválida: el motor de disponibilidad no pudo interpretar el día solicitado.',
              reason: availability.reason,
            });
          }

          throw new SolistaDepositHttpError(409, {
            ok: false,
            code: 'DATE_LOCK_CONTENTION',
            error:
              'La fecha solicitada ya está comprometida por una reserva activa. Selecciona otro día o contacta por WhatsApp para la lista de espera prioritaria.',
            reason: availability.reason,
            conflictingBlockId: availability.conflictingBlockId,
            conflictingProductionId: availability.conflictingProductionId,
          });
        }

        // ── P0-3 · ESCRITURA DEL CANDADO (reserva pesimista, no sólo lectura) ───
        const lockTicket = `${idempotencyKey ?? crypto.randomUUID()}-${Date.now()}`;
        const lockSha256 = crypto
          .createHash('sha256')
          .update(`${lockHolder}::${fecha}::${lockTicket}`)
          .digest('hex');

        const dateLock = await lockDateAtomically({
          eventDate: fecha,
          artistProfileId: lockHolder,
          entityKind: 'artista',
          entitySlug: lockHolder,
          // Sin franja declarada, la agenda es exclusiva: un evento por artista/día.
          clientName: 'Depósito Price-Lock pendiente',
          stripeSessionId: lockTicket,
          priceLockSha256: lockSha256,
          totalAmountEur: totalEstimado > 0 ? totalEstimado : undefined,
          depositAmountEur: depositEur,
          status: 'PENDING_DEPOSIT',
          location: `Reserva ${formato} · ${distanciaKm} km`,
        });

        if (!dateLock.success) {
          const isInvalidDate = dateLock.reason === 'INVALID_DATE';
          throw new SolistaDepositHttpError(isInvalidDate ? 400 : 409, {
            ok: false,
            code: 'DATE_LOCK_CONTENTION',
            reason: dateLock.reason,
            error: isInvalidDate
              ? 'Fecha inválida: el motor de bloqueo no pudo interpretar el día solicitado.'
              : 'Otro comprador acaba de bloquear ese día con este artista. Selecciona otra fecha o entra en la lista de espera por WhatsApp en el +34 693 693 048.',
            conflictingProductionId: dateLock.productionId,
            conflictingBlockId: dateLock.blockId,
          });
        }

        // Si Stripe no emite enlace de pago, el candado se LIBERA: una caída de la
        // pasarela no puede congelar la agenda del artista (compensación explícita).
        const releaseDateLock = async (): Promise<void> => {
          try {
            await unlockDateAtomically({
              stripeSessionId: lockTicket,
              eventDate: fecha,
              artistProfileId: lockHolder,
              entityKind: 'artista',
              entitySlug: lockHolder,
            });
          } catch (unlockError: unknown) {
            console.error('[SOLISTA DEPOSIT] No se pudo liberar el candado de fecha', classifyDbFailure(unlockError));
          }
        };

        const checkoutTitle = `Señal de Reserva (50 %) — ${formato === 'mariachi' ? 'Mariachi de Gala' : 'Solista Edwin Agudelo'}`;
        let session: Stripe.Checkout.Session;
        try {
          session = await stripeClient.checkout.sessions.create(
            {
              payment_method_types: ['card'],
              mode: 'payment',
              success_url: `${BASE_URL}/reservar/solista?deposit=confirmado&order_id=${orderId}&lock=${priceLockHash.slice(0, 16)}&session_id={CHECKOUT_SESSION_ID}${attributionSlug ? `&landing=${encodeURIComponent(attributionSlug)}&cluster=${encodeURIComponent(attributionCluster)}` : ''}`,
              cancel_url: `${BASE_URL}/reservar/solista?deposit=cancelado`,
              line_items: [
                {
                  price_data: {
                    currency: 'eur',
                    product_data: {
                      name: checkoutTitle,
                      description: `Bloqueo exclusivo de fecha ${fecha} · Distancia ${distanciaKm} km · Fin ~${horaFin || 'N/D'} · Presupuesto total ${totalEstimado || 0} €`,
                    },
                    unit_amount: depositCents,
                  },
                  quantity: 1,
                },
              ],
              metadata: {
                orderId,
                tipo: 'DEPOSITO_SOLISTA_50_PCT',
                fecha,
                formato,
                distanciaKm: String(distanciaKm),
                horaFin,
                totalEstimado: String(totalEstimado),
                artistProfileId: artistProfileId ?? '',
                depositCents: String(depositCents),
                idempotencyKey: idempotencyKey ?? '',
                idempotencyUuidV5: stripeIdempotencyKey,
                priceLockIdempotencyRef: priceLockRef.idempotencyKey,
                // Atribución comercial: la landing que originó el depósito.
                landingSlug: attributionSlug,
                landingCluster: attributionCluster,
                landingFormatId: attributionFormatId,
                priceLockHash,
              },
            },
            { idempotencyKey: stripeIdempotencyKey },
          );
        } catch (stripeFailure: unknown) {
          await releaseDateLock();
          throw stripeFailure;
        }

        // Despacho asíncrono al workflow n8n de Stripe Price-Lock (no bloqueante).
        fireAndForgetN8n('stripe-price-lock', {
          event: 'deposit_session_created',
          orderId,
          priceLockHash,
          priceLockIdempotencyRef: priceLockRef.idempotencyKey,
          idempotencyUuidV5: stripeIdempotencyKey,
          fecha,
          formato,
          distanciaKm,
          horaFin,
          totalEstimado,
          depositCents,
          artistProfileId: artistProfileId ?? '',
          idempotencyKey: idempotencyKey ?? '',
          // Atribución: n8n recibe de qué landing vino el dinero (cero leads huérfanos).
          landingSlug: attributionSlug,
          landingCluster: attributionCluster,
          landingFormatId: attributionFormatId,
          sessionId: session.id,
          timestamp: new Date().toISOString(),
        });

        // Sin URL de checkout no hay pago posible: fallar explícito, nunca devolver null.
        if (!session.url) {
          console.error('[SOLISTA DEPOSIT] Stripe devolvió una sesión sin URL de checkout', session.id);
          await releaseDateLock();
          throw new SolistaDepositHttpError(502, {
            ok: false,
            code: 'STRIPE_NO_CHECKOUT_URL',
            error:
              'Stripe no generó el enlace de pago. Reintenta en unos segundos o contacta por WhatsApp al +34 693 693 048.',
            orderId,
            priceLockHash,
          });
        }

        return {
          url: session.url,
          orderId,
          priceLockHash,
          idempotencyUuidV5: stripeIdempotencyKey,
          depositCents,
          fecha,
          checkoutTitle,
          landingSlug: attributionSlug,
          landingCluster: attributionCluster,
        };
      },
    );

    if (idempotentOutcome.outcome === 'CONFLICT_PAYLOAD_MISMATCH') {
      return NextResponse.json(
        {
          ok: false,
          code: 'CONFLICT_PAYLOAD_MISMATCH',
          idempotencyUuidV5: idempotentOutcome.idempotencyKey,
          error:
            'La clave de idempotencia ya fue utilizada con parámetros distintos. Recalcula la reserva para emitir una nueva clave.',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (idempotentOutcome.outcome === 'IN_FLIGHT_LOCKED') {
      return NextResponse.json(
        {
          ok: false,
          code: 'IDEMPOTENCY_IN_FLIGHT',
          idempotencyUuidV5: idempotentOutcome.idempotencyKey,
          error: 'Tu solicitud de fianza ya está siendo procesada. Espera unos segundos.',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'Retry-After': '5' } },
      );
    }

    return NextResponse.json(
      {
        ...idempotentOutcome.result,
        idempotencyUuidV5: expectedUuidV5,
        replayed: idempotentOutcome.outcome === 'REPLAYED_DUPLICATE',
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error: unknown) {
    if (error instanceof SolistaDepositHttpError) {
      return NextResponse.json(error.payload, {
        status: error.status,
        headers: error.responseHeaders,
      });
    }
    // ════════════════════════════════════════════════════════════════════════
    // P0-1 · CLASIFICADOR DE FALLO (cero 500 mudo en la ruta del dinero)
    // ════════════════════════════════════════════════════════════════════════
    // Causa raíz MEDIDA en la auditoría de estrés (100 bloqueos concurrentes):
    //   StripeRateLimitError → «Request rate limit exceeded» → 500 genérico
    //   (25 de 100 compradores perdían la reserva en el último paso).
    // Aquí todo fallo se traduce a un código HTTP estructurado y accionable.
    const report = classifyDbFailure(error);
    const stripeError = asStripeError(error);
    const stripeType: string = stripeError?.type ?? '';
    const stripeCode: string = stripeError?.code ?? '';

    console.error('[SOLISTA DEPOSIT ERROR]', {
      errorCode: report.code,
      dbKind: report.kind,
      stripeType: stripeType || null,
      stripeCode: stripeCode || null,
    });

    // 1 · Saturación de Stripe: el fan debe REINTENTAR, no perder la reserva.
    if (
      stripeType === 'StripeRateLimitError' ||
      stripeCode === 'rate_limit' ||
      stripeType === 'StripeConnectionError'
    ) {
      return NextResponse.json(
        {
          ok: false,
          code: 'DATE_LOCK_CONTENTION',
          reason: 'STRIPE_RATE_LIMIT',
          error:
            'Estamos recibiendo una punta de reservas simultáneas. Reintenta en 30 segundos: tu fecha no se ha perdido. También puedes cerrarla por WhatsApp en el +34 693 693 048.',
          retryAfterSeconds: 30,
        },
        { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': '30' } }
      );
    }

    // 1b · Colision de unicidad (Prisma P2002): bloqueo ya existente para esa fecha/cliente.
    if (report.code === 'P2002') {
      return NextResponse.json(
        {
          ok: false,
          code: 'DATE_ALREADY_LOCKED',
          error:
            'Ya existe un bloqueo en curso para esta fecha. Si eres tu, revisa tu correo; si necesitas ayuda, escribe al +34 693 693 048.',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // 2 · Motor de bloqueo / base de datos saturada o inalcanzable.
    if (
      report.kind === 'DB_POOL_TIMEOUT' ||
      report.kind === 'DB_CONNECTION_CLOSED' ||
      report.kind === 'DB_UNREACHABLE' ||
      report.code === 'P2034' ||
      report.code === 'P2024' ||
      report.code === '40001' ||
      report.code === '40P01'
    ) {
      return NextResponse.json(
        {
          ok: false,
          code: 'DATE_LOCK_CONTENTION',
          reason: report.kind,
          error:
            'El candado de fecha está bajo contención en este instante. Reintenta en unos segundos o cierra la reserva por WhatsApp en el +34 693 693 048.',
          retryAfterSeconds: 10,
        },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'Retry-After': '10' } }
      );
    }

    // 3 · Stripe rechazó la petición (validación, clave revocada…): 422 explícito.
    if (stripeType !== '') {
      return NextResponse.json(
        {
          ok: false,
          code: 'STRIPE_SESSION_REJECTED',
          reason: stripeType,
          error:
            'Stripe no pudo crear el enlace de pago. Inténtalo de nuevo o contacta por WhatsApp al +34 693 693 048.',
        },
        { status: 422, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // 4 · Último recurso: 503 declarado, nunca un 500 mudo.
    // AF-1: `SIN_EVIDENCIA` de causa exacta ⇒ se declara y se pide reintento.
    return NextResponse.json(
      {
        ok: false,
        code: 'DEPOSIT_UNAVAILABLE',
        reason: report.kind,
        error:
          'El servicio de reservas no está disponible en este momento. Reintenta en un minuto o contacta por WhatsApp al +34 693 693 048.',
        retryAfterSeconds: 60,
      },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '60' } }
    );
  }
}