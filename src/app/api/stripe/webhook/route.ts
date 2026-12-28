import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createHash, randomUUID } from 'crypto';
import { prisma } from '@/lib/prisma';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import {
  checkDateAvailability,
  confirmDateLockPaid,
  lockDateAtomically,
  unlockDateAtomically,
} from '@/lib/availability/atomicDateLockEngine';
import {
  releaseEntitySlot,
  reserveEntitySlot,
  sanitizeEntitySlug,
  setEntityDateBlock,
} from '@/lib/calendar/entity-calendar-store';
import { parseCalendarEntityKindParam } from '@/lib/calendar/entity-registry';
import { LEDGER_SSOT } from '@/lib/vendor/ledgerEngine';
import { generateModelo182Draft } from '@/lib/vimume-mecenazgo-engine';
import { waitUntil } from '@vercel/functions';
import { createClient } from '@supabase/supabase-js';
import { getStripe } from '@/lib/payments';
import { confirmContactUnlockPaid } from '@/lib/payments/client-credit-store';
import { replenishAfterAnchor } from '@/lib/concierge/deferred-demand';
import { buildPostConversionScript } from '@/lib/concierge/sovereign-script';
import {
  assertContractIssuable,
  computeParametricDepositEur,
  getB2bOrder,
  recordB2bEscrowPayment,
} from '@/lib/booking/b2b-orchestration';
import { LIMITE_SPL_DB, UNIVERSAL_VERTICALS, type UniversalVertical } from '@/lib/constants/ear-os-ssot';
import { assertCents } from '@/lib/ssot-v15/02-contracts/money.contract';
import { allocateSovereignSplitCents } from '@/lib/finance/splitSettlementEngine';
import {
  RESERVA_CONFIRMADA_50_ESTADO,
  buildInvoiceSeries,
  expectedDepositFromMetadata,
  isPacienteCero,
} from '@/lib/payments/artist-deposit-settlement';
import {
  createEidasAuditEntry,
  verifyEidasAuditEntry,
  type EidasAuditEntry,
  type EidasContractTerms,
} from '@/lib/security/eidas-audit-trail';
import { STRIPE_MASTER_CATALOG } from '@/config/stripe-products';
import { applyOrderClawback } from '@/lib/affiliates/affiliate-clawback-engine';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * ¿Hay una URL de PostgreSQL configurada para Prisma?
 *
 * MEDIDO (auditoría AUDIT-STRIPE-READONLY-LIVE-PROBE-2026-12-11): el webhook
 * sólo miraba `POSTGRES_PRISMA_URL`, pero el `datasource` de Prisma del repo
 * resuelve `DATABASE_URL`. Con la URL real configurada bajo ese nombre, el
 * ledger NUNCA se escribía y el webhook respondía 200 igualmente: una venta
 * cobrada en Stripe que no dejaba rastro contable. Se aceptan ambas.
 */
function hasPrismaDataSourceUrl(): boolean {
  return Boolean(process.env.POSTGRES_PRISMA_URL || process.env.DATABASE_URL);
}

/** Códigos públicos de rechazo del webhook (nunca un `error.message` de Stripe). */
const WEBHOOK_ERROR_CODES = Object.freeze({
  PAYMENTS_NOT_CONFIGURED: 'PAYMENTS_NOT_CONFIGURED',
  SIGNATURE_MISSING: 'WEBHOOK_SIGNATURE_MISSING',
  SIGNATURE_INVALID: 'WEBHOOK_SIGNATURE_INVALID',
  SECRET_MISSING: 'WEBHOOK_SECRET_MISSING',
  LEDGER_PERSIST_FAILED: 'LEDGER_PERSIST_FAILED',
} as const);

/** Respuesta 4xx/5xx instrumentada: `errorCode` público + `ok:false` + `traceId`. */
function webhookReject(errorCode: string, details: string, status: 400 | 500 | 503, traceId = randomUUID()) {
  return NextResponse.json({ ok: false, error: errorCode, errorCode, details, traceId }, { status });
}

/**
 * Precedencia de la prueba privada de pasarela (P0-2 · SMOKE_TEST).
 *
 * El bug medido: `metadata.mode === 'SMOKE_TEST'` se evaluaba ANTES de saber si
 * el pago era real, de modo que cualquier checkout público que enviase
 * `metadata.mode="SMOKE_TEST"` se saltaba el ledger y devolvía 200: un pago real
 * de un cliente quedaba como "prueba" y no se persistía jamás.
 *
 * Regla fail-closed: sólo se aísla la sesión si (a) la metadata declara la
 * prueba privada, (b) el importe es la tarifa de prueba de 1,00 € y (c) la
 * sesión NO está en `livemode`. Un `jsonl` de smoke-test en modo live se trata
 * como pago real: el dinero existe y debe contabilizarse.
 */
function isIsolatedSmokeTest(session: Stripe.Checkout.Session, amountCents: number): boolean {
  const metadata = session.metadata ?? {};
  const declaresSmokeTest =
    metadata.mode === 'SMOKE_TEST' || metadata.tipo === 'SMOKE_TEST_LOCK';
  if (!declaresSmokeTest) return false;
  if (session.livemode) return false;
  return amountCents === SMOKE_TEST_AMOUNT_CENTS;
}

/**
 * Tarifa de la prueba privada de pasarela (1,00 €): se lee del catálogo
 * Stripe del repo, no de un literal duplicado (INV-10).
 */
const SMOKE_TEST_AMOUNT_CENTS = STRIPE_MASTER_CATALOG.ARTIST_VERIFICATION.unitAmountCents;

/** Línea de servicio deserializada desde `ProductionEvent.serviceLines` (Json). */
interface ServiceLine {
  id?: string;
  providerId?: string;
  unitPrice?: number;
  providerSplit?: number;
}

/**
 * Etiqueta humana de una apertura de repliegue (`1 prioridad`, `3 prioridades`).
 * Cero cifras inventadas: solo cuenta los registros realmente presentados.
 */
function demandCountLabel(count: number): string {
  return count === 1 ? '1 prioridad' : `${count} prioridades`;
}

function normalizeEidasVertical(raw: string | undefined): UniversalVertical {
  const candidate = raw?.trim().toLowerCase() ?? '';
  if ((UNIVERSAL_VERTICALS as readonly string[]).includes(candidate)) {
    return candidate as UniversalVertical;
  }
  return 'bodas';
}

function normalizeEidasCurrency(raw: string | null | undefined): 'EUR' | 'USD' | 'MXN' | 'COP' {
  const upper = raw?.trim().toUpperCase();
  if (upper === 'USD' || upper === 'MXN' || upper === 'COP') {
    return upper;
  }
  return 'EUR';
}

function normalizeProviderSlugForEidas(raw: string | undefined): string {
  const candidate = (raw ?? '').trim().toLowerCase().slice(0, 128);
  return candidate.length >= 2 ? candidate : 'edwin-agudelo';
}

function sealDepositWithEidasAudit(params: {
  readonly sessionId: string;
  readonly metadata: Record<string, string>;
  readonly signerIdentifier: string;
  readonly clientIpOrUserAgent: string;
  readonly totalCents: number;
  readonly depositCents: number;
  readonly currency: 'EUR' | 'USD' | 'MXN' | 'COP';
  readonly splitCents: {
    readonly artistaCents: number;
    readonly earOsCents: number;
    readonly vimumeCents: number;
  };
  readonly sealSecret: string;
}): EidasAuditEntry {
  const contractId = (params.metadata.orderId || params.metadata.b2bOrderId || params.sessionId).slice(0, 128);
  const eventDateIso = (
    params.metadata.eventDate ||
    params.metadata.fecha ||
    new Date().toISOString().slice(0, 10)
  ).slice(0, 40);
  const providerSlug = normalizeProviderSlugForEidas(
    params.metadata.entitySlug || params.metadata.artistProfileId || params.metadata.providerId,
  );
  const vertical = normalizeEidasVertical(params.metadata.vertical);
  const quoteHash = params.metadata.quoteHash || params.metadata.priceLockHash || 'DIRECT_DEPOSIT';

  const terms: EidasContractTerms = {
    contractId: contractId.length >= 3 ? contractId : `ear-${params.sessionId}`.slice(0, 128),
    vertical,
    providerSlug,
    eventDateIso: eventDateIso.length >= 4 ? eventDateIso : new Date().toISOString().slice(0, 10),
    totalCents: params.totalCents,
    depositCents: params.depositCents,
    currency: params.currency,
    splitCents: {
      artistaCents: params.splitCents.artistaCents,
      earOsCents: params.splitCents.earOsCents,
      vimumeCents: params.splitCents.vimumeCents,
    },
    acousticMaxSplDb: LIMITE_SPL_DB,
    termsVersion: 'EAR-OS-SSOT-v14.1',
    termsText: `Confirmación de fianza EAR OS Price-Lock SHA-256 · Sesión ${params.sessionId} · Quote ${quoteHash} · Depósito ${params.depositCents} cts · Total ${params.totalCents} cts · Split 80/10/10.`,
  };

  const entry = createEidasAuditEntry({
    terms,
    signerIdentifier: params.signerIdentifier,
    clientIpOrUserAgent: params.clientIpOrUserAgent,
    signatureLevel: 'AdES',
    sealSecret: params.sealSecret,
  });

  const verification = verifyEidasAuditEntry(entry, terms, params.sealSecret);
  if (!verification.valid) {
    throw new Error(`EIDAS_SELF_VERIFICATION_FAILED: ${verification.reasons.join(' | ')}`);
  }

  return entry;
}

// 🔒 FAIL-CLOSED STRIPE (BLINDAJE SESSION_SECRET P0) — PEREZOSO.
// El módulo se importa SIEMPRE con éxito; la verificación fail-closed ocurre
// dentro de POST al resolver la instancia (sin clave legítima => 503).

const getAdminSupabase = () => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('[STRIPE_WEBHOOK] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY no configurados para telemetría admin.');
  }
  return createClient(
    supabaseUrl,
    serviceRoleKey,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
};

export async function POST(req: NextRequest) {
  const signature = req.headers.get('stripe-signature');
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let stripeClient: Stripe;
  try {
    stripeClient = getStripe();
  } catch {
    // Sin clave legítima no se procesa nada (fail-closed en uso).
    return webhookReject(
      WEBHOOK_ERROR_CODES.PAYMENTS_NOT_CONFIGURED,
      'La pasarela de pago no está configurada en este entorno.',
      503,
    );
  }

  if (!signature) {
    return webhookReject(
      WEBHOOK_ERROR_CODES.SIGNATURE_MISSING,
      'Falta la cabecera stripe-signature.',
      400,
    );
  }

  let event: Stripe.Event;
  try {
    const body = await req.text();

    // 🔒 BLINDAJE P0-1: la firma es OBLIGATORIA en TODOS los entornos.
    // Sin secret de firma NO se procesa ningún evento bajo ninguna circunstancia.
    if (!webhookSecret) {
      console.error('❌ [SECURITY_VIOLATION] STRIPE_WEBHOOK_SECRET no configurado. Evento rechazado.');
      return webhookReject(
        WEBHOOK_ERROR_CODES.SECRET_MISSING,
        'El secreto de firma del webhook no está configurado.',
        400,
      );
    }

    // `constructEvent` es el ÚNICO camino: verifica HMAC-SHA256 + ventana
    // anti-replay. Una firma forjada lanza y se responde 400 con código público.
    event = stripeClient.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (err) {
    // INV-14: sin PII ni detalle criptográfico en logs; sólo el tipo de fallo.
    console.warn(
      '⚠️ [SECURITY_ALERT] Verificación de firma del webhook fallida:',
      err instanceof Error ? err.name : 'unknown',
    );
    return webhookReject(
      WEBHOOK_ERROR_CODES.SIGNATURE_INVALID,
      'La firma del webhook no es válida para este secreto.',
      400,
    );
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const clientEmail = session.customer_details?.email || session.customer_email || 'unknown';
      const amountCents = session.amount_total ?? 1000;
      const amountTotal = amountCents / 100;
      const metadata = session.metadata ?? {};

      console.log(`✅ [STRIPE WEBHOOK] checkout.session.completed | id=${session.id} | amount=${amountTotal}€`);

      // 🛰️ N8N DLQ (0 LEAD HUÉRFANOS): despacho NO bloqueante al orquestador.
      // Reintentos + Dead Letter Queue ya garantizados por n8n-dispatcher (P1).
      fireAndForgetN8n('stripe-price-lock', {
        stripeSessionId: session.id,
        clientEmail,
        amountTotal,
        amountCents,
        verifactuRequired: amountCents > 500,
        edwinGoogleCalendarSync: isPacienteCero(metadata.artistSlug ?? metadata.entitySlug ?? metadata.artista ?? '')
          ? { calendarOwnerEmail: 'productoraear@gmail.com', bidirectionalBlock: true }
          : null,
        telegramCeoAlert:
          isPacienteCero(metadata.artistSlug ?? metadata.entitySlug ?? metadata.artista ?? '') ||
          amountCents > 500,
        quoteHash: metadata.quoteHash ?? null,
        metadata,
      });

      const tasks: Array<Promise<unknown>> = [];
      const criticalTasks: Array<Promise<unknown>> = [];

      // 0. PRUEBA PRIVADA DE PASARELA (1,00 €): se registra y se aísla.
      // Sin este corte, un smoke-test de 1,00 € entraría en el ledger de
      // comisiones como si fuera un depósito real y contaminaría el Split
      // 80/10/10 con una cifra sin valor comercial.
      //
      // P0-2 · PRECEDENCIA CORREGIDA: la metadata por sí sola NO basta. El
      // `metadata.mode="SMOKE_TEST"` que cualquier checkout público puede
      // enviar se evaluaba antes de mirar el importe ni el modo live, de modo
      // que un pago real se descartaba devolviendo 200. Ahora el aislamiento
      // exige declaración + tarifa de prueba del catálogo + `livemode=false`.
      if (isIsolatedSmokeTest(session, amountCents)) {
        console.log(
          `🧪 [STRIPE WEBHOOK] Smoke-test privado confirmado | id=${session.id} | ${amountTotal.toFixed(2)} € | fecha=${metadata.fecha ?? 'sin fecha'}`,
        );
        return NextResponse.json({
          received: true,
          mode: 'SMOKE_TEST',
          isolatedFromLedger: true,
          sessionId: session.id,
          amountCents,
        });
      }

      if (metadata.mode === 'SMOKE_TEST' || metadata.tipo === 'SMOKE_TEST_LOCK') {
        // Declarado como prueba pero NO aislable (importe distinto o livemode):
        // se trata como pago REAL. Se deja rastro explícito para auditoría.
        console.warn(
          `⚠️ [STRIPE WEBHOOK] metadata declara SMOKE_TEST pero la sesión ${session.id} NO es aislable (livemode=${String(session.livemode)} amountCents=${amountCents}). Se contabiliza como pago real.`,
        );
      }

      if (metadata.type === 'CONTACT_UNLOCK_10EUR' && metadata.providerSlug && metadata.clientToken) {
        criticalTasks.push(
          confirmContactUnlockPaid({
            stripeSessionId: session.id,
            stripePaymentIntent:
              typeof session.payment_intent === 'string' ? session.payment_intent : null,
            providerSlug: metadata.providerSlug,
            clientToken: metadata.clientToken,
            clientEmail: clientEmail !== 'unknown' ? clientEmail : null,
            amountCents,
          }).then((res) => {
            if (!res.ok) {
              throw new Error(`CONTACT_UNLOCK_PERSIST_FAILED:${session.id}`);
            }
          }),
        );
      }

      // 0bis. RESERVA DE ARTISTA LIQUIDADA (READY-TO-BILL · DIRECTIVA §3.2)
      // Paciente Cero (edwin-agudelo): 50 % del presupuesto cobrado en Stripe.
      // Terceros del directorio: fianza fija 100,00 €.
      // Se sella la orden `RESERVA_CONFIRMADA_50_PORCENTO` con su serie de
      // factura mercantil correlativa `EAR-2027-<orderId>`. Idempotente por
      // `stripeSessionId` (INV-08: N reintentos ⇒ 1 fila).
      const esReservaArtista =
        metadata.tipo === 'RESERVA_ARTISTA_50_PORCENTO' ||
        metadata.tipo === 'DEPOSITO_ARTISTA_TRAMO' ||
        Boolean(metadata.reservaRegimen);

      // Datos de la orden Ready-to-Bill. Se calculan ANTES de la escritura única
      // del ledger para poder inyectarlos en la misma fila (cero doble ledger).
      let readyToBillExtra: Record<string, unknown> | null = null;
      let readyToBillAmountEur: number | null = null;
      let readyToBillSeries: string | null = null;

      // Motivo por el que el ledger NO quedó persistido (null = persistido o no
      // aplicable). Un pago cobrado sin fila contable NUNCA puede devolver 200;
      // el error se materializa al final, cuando ya corrieron las tareas
      // críticas (p. ej. la liquidación 2PC del pedido B2B).
      let ledgerPersistError: string | null = null;

      // ── READY-TO-BILL · DATOS DE LIQUIDACIÓN (sin escribir el ledger) ───────
      // P0-2 · ANTI DOBLE-LEDGER: este bloque ANTES hacía su propio
      // `commissionLedger.upsert({ where: { reference: session.id } })` y el
      // bloque 80/10/10 volvía a escribir la MISMA fila con otro `amount`: la
      // segunda escritura pisaba a la primera y la contabilidad quedaba con la
      // cifra que ganase la carrera. Ahora sólo se calculan los datos de
      // reserva; la ÚNICA escritura idempotente ocurre en el bloque 80/10/10.
      if (esReservaArtista) {
        const orderId = (metadata.orderId || session.id).slice(0, 120);
        const invoiceSeries = metadata.invoiceSeries || buildInvoiceSeries(orderId);
        const esperadoCents = expectedDepositFromMetadata(metadata);
        // FALSABILIDAD (AF-1): se mide la desviación, no se maquilla.
        const desviacionCents = amountCents - esperadoCents;
        const pacienteCero = isPacienteCero(metadata.artistId) || metadata.reservaRegimen === 'PACIENTE_CERO_50_PORCENTRO';
        const totalPresupuestoCents = Number(metadata.totalPresupuestoCents ?? 0);
        const baseSplitCents =
          Number.isFinite(totalPresupuestoCents) && totalPresupuestoCents > 0
            ? totalPresupuestoCents
            : amountCents * 2;
        const splitSoberano = allocateSovereignSplitCents(baseSplitCents);

        console.log(
          `🧾 [READY-TO-BILL] ${invoiceSeries} | regimen=${metadata.reservaRegimen ?? 'TERCEROS_FIANZA_100'} | cobrado=${amountCents}cts | esperado=${esperadoCents}cts | desviacion=${desviacionCents}cts | estado=${RESERVA_CONFIRMADA_50_ESTADO}`,
        );

        readyToBillExtra = {
          reservaEstado: RESERVA_CONFIRMADA_50_ESTADO,
          invoiceSeries,
          orderId,
          regimen: pacienteCero ? 'PACIENTE_CERO_50_PORCENTRO' : 'TERCEROS_FIANZA_100',
          reservaCents: amountCents,
          reservaEsperadaCents: esperadoCents,
          desviacionCents,
          totalPresupuestoCents: baseSplitCents,
          splitCents: splitSoberano,
        };
        readyToBillAmountEur = baseSplitCents / 100;
        readyToBillSeries = invoiceSeries;
      }

      // 1. FLUJO SMARTLOCK (Price-Lock 72h)
      if (metadata.intentSlug || metadata.vertical) {
        const lockedAt = new Date();
        const expiresAt = new Date(lockedAt.getTime() + 72 * 60 * 60 * 1000);
        tasks.push(
          prisma.smartLock.upsert({
            where: { stripeSessionId: session.id },
            update: { status: 'ACTIVE_LOCKED', amountCents, lockedAt, expiresAt },
            create: {
              email: clientEmail,
              vertical: metadata.vertical ?? 'bodas',
              intentSlug: metadata.intentSlug ?? 'checkout-general',
              stripeSessionId: session.id,
              amountCents,
              status: 'ACTIVE_LOCKED',
              lockedAt,
              expiresAt,
            },
          }).catch(err => console.warn('[STRIPE WEBHOOK] SmartLock persist skipped:', err.message))
        );
      }

      // 2. FLUJO DE COMISIONES Y SPLIT 80/10/10 (Commission Ledger)
      // P0: el split se calcula sobre el TOTAL del show (350 € => 280/35/35),
      // NO sobre el depósito de 100 €. El depósito es solo la tranche de cierre.
      const isSolistaDeposit50 =
        metadata.tipo === 'DEPOSITO_SOLISTA_50_PCT' ||
        metadata.tipo === 'DEPOSITO_SOLISTA_S_CLASS';
      const isB2bEscrow =
        metadata.tipo === 'B2B_FESTIVAL_2PC_ESCROW' ||
        (Boolean(metadata.b2bOrderId) && amountTotal >= LEDGER_SSOT.DEPOSIT_STRIPE_EUR);

      if (metadata.quoteHash || amountTotal === LEDGER_SSOT.DEPOSIT_STRIPE_EUR || isB2bEscrow || isSolistaDeposit50) {
        const quoteHash = metadata.quoteHash || metadata.priceLockHash || 'DIRECT_DEPOSIT';
        const parsedTotalShow = metadata.totalEstimado ? Number(metadata.totalEstimado) : 0;
        const splitBase = Number.isFinite(parsedTotalShow) && parsedTotalShow > 0 ? parsedTotalShow : amountTotal;
        const splitBaseCents = Math.max(1, Math.round(splitBase * 100));
        const hamiltonSplit = allocateSovereignSplitCents(splitBaseCents);
        const providerCents = hamiltonSplit.artistaCents;
        const platformCents = hamiltonSplit.earOsCents;
        const reserveCents = hamiltonSplit.vimumeCents;
        const providerAmount = providerCents / 100;
        const platformFee = platformCents / 100;
        const reserveFund = reserveCents / 100;

        let eidasAuditEntry: EidasAuditEntry | null = null;
        try {
          const clientContext =
            req.headers.get('user-agent') || req.headers.get('x-forwarded-for') || 'stripe-webhook-v1';
          eidasAuditEntry = sealDepositWithEidasAudit({
            sessionId: session.id,
            metadata,
            signerIdentifier: clientEmail,
            clientIpOrUserAgent: clientContext,
            totalCents: splitBaseCents,
            depositCents: Math.max(0, Math.round(amountCents)),
            currency: normalizeEidasCurrency(session.currency),
            splitCents: {
              artistaCents: providerCents,
              earOsCents: platformCents,
              vimumeCents: reserveCents,
            },
            sealSecret: webhookSecret,
          });
          // INV-14: cero PII cruda en logs — solo identificadores y hashes SHA-256 seudonimizados.
          console.log(
            `🛡️ [eIDAS SEAL VERIFIED] entryId=${eidasAuditEntry.entryId} | termsSha256=${eidasAuditEntry.termsSha256.slice(0, 16)} | chain=${eidasAuditEntry.evidenceChainHash.slice(0, 16)} | utc=${eidasAuditEntry.timestampUtc} | depositCents=${amountCents}`,
          );
        } catch (eidasError: unknown) {
          const eidasMessage = eidasError instanceof Error ? eidasError.message : String(eidasError);
          console.error(`❌ [eIDAS SEAL ERROR] sessionId=${session.id} | reason=${eidasMessage}`);
        }

        let vimumeCertificate = null;
        if (metadata.affiliateCode) {
          vimumeCertificate = generateModelo182Draft({
            amount: reserveFund,
            donorType: 'persona_juridica',
            donorName: `Finca Afiliada / Prescriptor: ${metadata.affiliateCode}`,
            isRecurringThreeYears: true,
          });
          console.log(`🏛️ [VIMUME SSOT] Certificado Modelo 182 emitido para ${metadata.affiliateCode} (Hash: ${vimumeCertificate.firmaCriptograficaSha256})`);
        }

        // ── ESCRITURA ÚNICA E IDEMPOTENTE DEL LEDGER (INV-08) ───────────────
        // Un solo `upsert` por `stripeSessionId`: N reintentos de Stripe => 1 fila.
        // El importe contable es el del PRESUPUESTO (base del split 80/10/10); para
        // una reserva de artista se usa el del motor Ready-to-Bill, que declara ese
        // mismo presupuesto (cero deriva entre cobro y contabilidad).
        if (!hasPrismaDataSourceUrl()) {
          // Fail-closed (AF-1): un pago cobrado SIN fila contable no puede devolver
          // 200. El error se propaga al cierre para que Stripe reintente.
          console.error(
            `❌ [LEDGER] Sin URL de PostgreSQL (POSTGRES_PRISMA_URL/DATABASE_URL): sesión ${session.id} NO persistida.`,
          );
          ledgerPersistError = 'No se pudo registrar el pago: la base de datos no está configurada.';
        }

        const ledgerAmountEur = readyToBillAmountEur ?? splitBase;
        const ledgerNotes = JSON.stringify({
          ...(readyToBillExtra ?? {}),
          split: { provider80: providerAmount, earOsFee10: platformFee, reserveFund10: reserveFund },
          splitCents: hamiltonSplit,
          depositCollected: amountTotal,
          depositCents: amountCents,
          metadata,
          customerEmail: clientEmail,
          vimumeCertificate,
          eidasAuditEntry,
        });

        try {
          const reference = session.id;
          await prisma.commissionLedger.upsert({
            where: { reference },
            update: {
              status: 'PAID',
              amount: ledgerAmountEur,
              notes: ledgerNotes,
            },
            create: {
              amount: ledgerAmountEur,
              currency: session.currency?.toUpperCase() || 'EUR',
              status: 'PAID',
              reference,
              sourceEvent: readyToBillSeries
                ? `STRIPE_ARTIST_RESERVA_${RESERVA_CONFIRMADA_50_ESTADO}`
                : `STRIPE_CHECKOUT_PRICE_LOCK_${quoteHash}`,
              description: readyToBillSeries
                ? `Reserva de artista ${readyToBillSeries} (${RESERVA_CONFIRMADA_50_ESTADO})`
                : `Depósito de Reserva EAR OS (Price-Lock) - Quote ${quoteHash}`,
              notes: ledgerNotes,
            },
          });
          console.log(`📜 [LEDGER COMMITTED] Entrada 80/10/10 idempotente para ${session.id}`);
        } catch (ledgerError: unknown) {
          // NUNCA se silencia: antes un `.catch` respondía 200 con la BD caída y la
          // venta desaparecía del ledger sin que nadie lo supiera.
          console.error(
            `❌ [LEDGER] Fallo persistiendo ${session.id}:`,
            ledgerError instanceof Error ? ledgerError.message : String(ledgerError),
          );
          ledgerPersistError = 'No se pudo registrar el pago en el ledger.';
        }
      }

      // 2bis. FLUJO DEPOSITO SOLISTA (50 % / compat legacy S-CLASS): promover el lock ACID a PAID_CONFIRMED
      if (
        (metadata.tipo === 'DEPOSITO_SOLISTA_50_PCT' || metadata.tipo === 'DEPOSITO_SOLISTA_S_CLASS') &&
        metadata.fecha
      ) {
        const artistSlug = metadata.artistProfileId || metadata.entitySlug || 'edwin-agudelo';
        const parsedTotalEur = Number(metadata.totalEstimado);
        criticalTasks.push(
          confirmDateLockPaid({
            eventDate: metadata.fecha,
            artistProfileId: artistSlug,
            entityKind: 'artista',
            entitySlug: artistSlug,
            clientName: clientEmail,
            clientEmail,
            location: metadata.formato || 'Reserva Solista Edwin Agudelo',
            stripeSessionId: session.id,
            priceLockSha256: metadata.priceLockHash || undefined,
            totalAmountEur: Number.isFinite(parsedTotalEur) && parsedTotalEur > 0 ? parsedTotalEur : undefined,
            depositAmountEur: amountTotal,
            status: 'PAID_CONFIRMED',
          }).then((lockResult) => {
            if (lockResult.success) {
              console.log(
                `🔒 [ATOMIC DATE LOCK] Fecha ${metadata.fecha} promovida a PAID_CONFIRMED (productionId=${lockResult.productionId})`,
              );
            } else {
              console.warn(
                `⚠️ [ATOMIC DATE LOCK] Colisión al confirmar ${metadata.fecha}: ${lockResult.reason}`,
              );
            }
          }),
        );
      }

      // 2quater. FLUJO CALENDAR_ENTITY_DEPOSIT_100: confirmar bloqueo idempotente por entidad
      if (metadata.tipo === 'CALENDAR_ENTITY_DEPOSIT_100' && metadata.entitySlug && metadata.eventDate) {
        const calendarDepositTask = async () => {
          const kind = parseCalendarEntityKindParam(metadata.entityKind) ?? 'servicios';
          const slug = sanitizeEntitySlug(metadata.entitySlug);
          if (!slug) return;

          const scopeKey = kind === 'artista' ? slug : `${kind}:${slug}`;
          const timeSlot = metadata.timeSlot?.trim() || undefined;
          const displayHolder = metadata.clientName?.trim() || clientEmail;

          if (metadata.lockTicket) {
            await unlockDateAtomically({ stripeSessionId: metadata.lockTicket });
          }

          const lockResult = await lockDateAtomically({
            eventDate: metadata.eventDate,
            artistProfileId: scopeKey,
            entityKind: kind,
            entitySlug: slug,
            timeSlot,
            clientName: displayHolder,
            clientEmail,
            clientPhone: metadata.clientPhone?.trim() || undefined,
            stripeSessionId: session.id,
            priceLockSha256: metadata.priceLockHash?.trim() || undefined,
            depositAmountEur: amountTotal,
            status: 'PAID_CONFIRMED',
            location: metadata.entityName?.trim() ? `Agenda ${metadata.entityName.trim()}` : `Agenda ${slug}`,
          });

          if (!lockResult.success) {
            console.warn(
              `⚠️ [CALENDAR DEPOSIT WEBHOOK] No se pudo confirmar ${kind}:${slug} (${metadata.eventDate}): ${lockResult.reason}`,
            );
          }

          if (timeSlot) {
            await reserveEntitySlot(kind, slug, metadata.eventDate, timeSlot, displayHolder);
          } else {
            await setEntityDateBlock(kind, slug, metadata.eventDate, true, displayHolder);
          }
        };

        tasks.push(
          calendarDepositTask().catch((err: unknown) =>
            console.warn(
              '[CALENDAR DEPOSIT WEBHOOK] Fallo resiliente:',
              err instanceof Error ? err.message : String(err),
            ),
          ),
        );
      }

      // 2quinquies. FLUJO B2B_FESTIVAL_2PC_ESCROW: liquidación paramétrica >= 100 € y >= order.depositTotalEur
      if (isB2bEscrow && metadata.b2bOrderId) {
        const b2bOrderId = metadata.b2bOrderId;
        const parsedTotalEstimado = metadata.totalEstimado ? Number(metadata.totalEstimado) : amountTotal;
        const verifiedDepositFloor = computeParametricDepositEur({
          lineTotalEur: Number.isFinite(parsedTotalEstimado) && parsedTotalEstimado > 0 ? parsedTotalEstimado : amountTotal,
          customDepositEur: amountTotal,
        });

        const b2bEscrowTask = async () => {
          if (amountTotal < LEDGER_SSOT.DEPOSIT_STRIPE_EUR) {
            console.warn(
              `⚠️ [B2B ESCROW] Importe ${amountTotal} € inferior al suelo constitucional de ${LEDGER_SSOT.DEPOSIT_STRIPE_EUR} €`,
            );
            return;
          }

          const existingOrder = await getB2bOrder(b2bOrderId);
          if (!existingOrder) {
            console.warn(`⚠️ [B2B ESCROW] Pedido B2B ${b2bOrderId} no encontrado al liquidar sesión ${session.id}.`);
            return;
          }

          try {
            assertContractIssuable(existingOrder);
          } catch (denyErr: unknown) {
            console.warn(
              `⚠️ [B2B ESCROW] Pedido B2B ${b2bOrderId} bloqueado por Default-Deny 2PC:`,
              denyErr instanceof Error ? denyErr.message : String(denyErr),
            );
            return;
          }

          const lineDepositSum = existingOrder.lines.reduce(
            (acc, l) =>
              acc +
              computeParametricDepositEur({
                lineTotalEur: l.priceEur ?? 0,
                customDepositEur: l.customDepositEur ?? (l.customDepositPct ? null : l.depositEur),
                customDepositPct: l.customDepositPct,
              }),
            0,
          );
          const requiredOrderDepositEur = Math.max(
            LEDGER_SSOT.DEPOSIT_STRIPE_EUR,
            existingOrder.depositTotalEur ?? 0,
            Math.round(lineDepositSum * 100) / 100,
          );
          if (amountTotal < requiredOrderDepositEur) {
            console.warn(
              `⚠️ [B2B ESCROW] Pago insuficiente (${amountTotal} €) para ${b2bOrderId}: fianza exigida ${requiredOrderDepositEur} €`,
            );
            return;
          }

          const escrowOrder = await recordB2bEscrowPayment({
            orderId: b2bOrderId,
            stripeSessionId: session.id,
            amountTotalEur: Math.max(verifiedDepositFloor, amountTotal),
          });
          if (!escrowOrder) {
            console.warn(`⚠️ [B2B ESCROW] Pedido B2B ${b2bOrderId} no encontrado al liquidar sesión ${session.id}.`);
            return;
          }
          fireAndForgetN8n('stripe-price-lock', {
            event: 'B2B_ESCROW_PAID',
            b2bOrderId,
            stripeSessionId: session.id,
            amountTotalEur: amountTotal,
            parametricFloorEur: requiredOrderDepositEur,
          });
        };

        criticalTasks.push(b2bEscrowTask());
      }

      // 2ter. REPLIEGUE CONCÉNTRICO (FASE 4): el ancla ya está cobrada, así que
      // se recupera la libreta de peticiones satélite y se abre el expediente.
      // Idempotente por diseño: `replenishAfterAnchor` solo promueve STASHED →
      // PRESENTED, de modo que N reintentos de Stripe producen 1 sola apertura.
      // El diálogo se encola al orquestador (n8n) con la MISMA clave de
      // idempotencia que la sesión de Stripe: cero diálogos duplicados.
      if (metadata.providerId) {
        const providerId = metadata.providerId;
        const sessionIdForDemand = metadata.sessionId || session.id;

        const replenishTask = async () => {
          const replenishment = await replenishAfterAnchor({
            sessionId: sessionIdForDemand,
            providerId,
            anchorSessionId: session.id,
          });
          if (!replenishment.ok || replenishment.presented.length === 0) return;

          const provider = await prisma.providerProfile.findUnique({
            where: { id: providerId },
            select: { companyName: true, name: true, slug: true },
          });
          const providerName =
            provider?.companyName?.trim() || provider?.name?.trim() || provider?.slug || 'la entidad reservada';

          const dialogue = buildPostConversionScript({
            providerName,
            anchorOfferName: null,
            demands: replenishment.presented.map((demand) => ({
              category: demand.category,
              rawPrompt: demand.rawPrompt,
            })),
          });
          if (dialogue === null) return;

          // Trazabilidad comercial en el panel: el esquema real de
          // `AdminNotification` sólo tiene `message` (+ isRead/timestamp).
          await prisma.adminNotification.create({
            data: {
              message: `${providerName} · ${dialogue}`,
            },
          }).catch((err: unknown) =>
            console.warn('[CONCENTRIC] Aviso admin no persistido:', err instanceof Error ? err.message : String(err)),
          );

          fireAndForgetN8n('concierge-deferred-demand', {
            sessionId: sessionIdForDemand,
            providerId,
            stripeSessionId: session.id,
            providerName,
            dialogue,
            demands: replenishment.presented.map((demand) => ({
              id: demand.id,
              category: demand.category,
              status: demand.status,
            })),
          });

          console.log(
            `🎯 [CONCENTRIC] Repliegue abierto para ${demandCountLabel(replenishment.presented.length)} · provider=${providerId}`,
          );
        };
        tasks.push(replenishTask());
      }

      // 3. FLUJO DE PAGOS B2B/B2G Y PAYOUTS (Transfers)
      if (metadata.productionEventId) {
        const prodEventId = metadata.productionEventId;
        const payoutTask = async () => {
          try {
            const prodEvent = await prisma.productionEvent.findUnique({ where: { id: prodEventId } });
            if (!prodEvent) return;

            const services: ServiceLine[] = typeof prodEvent.serviceLines === 'string'
              ? (JSON.parse(prodEvent.serviceLines) as ServiceLine[])
              : (prodEvent.serviceLines as unknown as ServiceLine[]);

            const transfers = services
              .filter((service: ServiceLine) => Boolean(service.providerId))
              .map(async (service: ServiceLine) => {
                const provider = await prisma.providerProfile.findUnique({
                  where: { id: service.providerId as string },
                });
                if (provider?.stripeAccountId) {
                  const payoutCents = Math.round(
                    (service.providerSplit ?? (service.unitPrice ?? 0) * LEDGER_SSOT.SPLIT_ARTIST_PCT) * 100
                  );
                  // 🔒 IDEMPOTENCIA ACID (P0): retries de Stripe del MISMO evento
                  // producen EXACTAMENTE 1 transferencia por línea de servicio.
                  return stripeClient.transfers.create(
                    {
                      amount: payoutCents,
                      currency: 'eur',
                      destination: provider.stripeAccountId,
                      transfer_group: prodEventId,
                      metadata: { serviceId: service.id ?? 'service' },
                    },
                    {
                      idempotencyKey: createHash('sha256')
                        .update(`${prodEventId}:${service.providerId ?? 'service'}:${service.id ?? 'service'}`)
                        .digest('hex'),
                    }
                  );
                }
                return undefined;
              });

            await Promise.allSettled(transfers);

            await prisma.productionEvent.update({
              where: { id: prodEventId },
              data: {
                status: 'PAID_CONFIRMED',
                metadata: {
                  ...(typeof prodEvent.metadata === 'object' && prodEvent.metadata ? prodEvent.metadata : {}),
                  paidAt: new Date().toISOString(),
                  stripeSessionId: session.id
                }
              }
            });

            const supabase = getAdminSupabase();
            await supabase.from('fleet_telemetry_events').insert({
              unit_id: prodEventId,
              event_data: { event: 'PRODUCTION_PAID_CONFIRMED', productionId: prodEventId, timestamp: new Date().toISOString() }
            });
          } catch (e) {
            console.error('[Webhook Payout Error]', e);
          }
        };
        tasks.push(payoutTask());
      }

      if (criticalTasks.length > 0) {
        try {
          await Promise.all(criticalTasks);
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          console.error('❌ [B2B ESCROW WEBHOOK] Error crítico persistiendo liquidación B2B:', message);
          return webhookReject(
            WEBHOOK_ERROR_CODES.LEDGER_PERSIST_FAILED,
            'No se pudo persistir la liquidación B2B.',
            500,
          );
        }
      }

      // GA - PERSISTENCIA CONTABLE OBLIGATORIA (AF-1 / INV-08)
      // Se evalúa DESPUÉS de las tareas críticas: la liquidación del pedido B2B
      // (2PC) debe quedar registrada aunque la fila del ledger commissionLedger
      // falle por base de datos; pero el webhook NO puede responder 200 si el
      // pago cobrado no dejó rastro contable. Stripe reintenta con la misma
      // `reference`, de modo que el reintento es idempotente (1 sola fila).
      if (ledgerPersistError !== null) {
        return webhookReject(
          WEBHOOK_ERROR_CODES.LEDGER_PERSIST_FAILED,
          ledgerPersistError,
          500,
        );
      }

      if (tasks.length > 0) {
        waitUntil(Promise.allSettled(tasks));
      }
      return NextResponse.json({ received: true });
    }

    case 'checkout.session.expired': {
      const session = event.data.object as Stripe.Checkout.Session;
      const metadata = session.metadata ?? {};

      if (metadata.tipo === 'CALENDAR_ENTITY_DEPOSIT_100' && metadata.lockTicket) {
        const releaseExpiredTask = async () => {
          await unlockDateAtomically({ stripeSessionId: metadata.lockTicket });

          if (metadata.entitySlug && metadata.eventDate && metadata.timeSlot) {
            const kind = parseCalendarEntityKindParam(metadata.entityKind) ?? 'servicios';
            const slug = sanitizeEntitySlug(metadata.entitySlug);
            if (!slug) return;
            const scopeKey = kind === 'artista' ? slug : `${kind}:${slug}`;
            const avail = await checkDateAvailability({
              eventDate: metadata.eventDate,
              artistProfileId: scopeKey,
              entityKind: kind,
              entitySlug: slug,
              timeSlot: metadata.timeSlot,
            });
            if (avail.available) {
              await releaseEntitySlot(kind, slug, metadata.eventDate, metadata.timeSlot);
            }
          }
        };

        waitUntil(
          releaseExpiredTask().catch((err: unknown) =>
            console.warn(
              '[CALENDAR EXPIRED WEBHOOK] Error liberando bloqueo expirado:',
              err instanceof Error ? err.message : String(err),
            ),
          ),
        );
      }

      return NextResponse.json({ received: true });
    }

    case 'payment_intent.succeeded': {
      const pi = event.data.object as Stripe.PaymentIntent;
      console.log(`[STRIPE WEBHOOK] payment_intent.succeeded | id=${pi.id} | amount=${pi.amount}`);
      return NextResponse.json({ received: true });
    }

    case 'charge.refunded': {
      const charge = event.data.object as Stripe.Charge;
      const traceId = randomUUID();
      const orderRef =
        charge.metadata?.orderId ||
        charge.metadata?.stripeSessionId ||
        (typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.id);
      const totalOrderCents = assertCents(charge.amount ?? 0);
      const refundedCents = assertCents(charge.amount_refunded ?? 0);
      if (hasPrismaDataSourceUrl() && totalOrderCents > 0 && refundedCents > 0) {
        const outcome = await applyOrderClawback({
          prisma,
          stripeEventId: event.id,
          orderRef,
          refundedCents,
          totalOrderCents,
          entryType: 'REFUND',
          reason: `Stripe charge.refunded (${refundedCents}/${totalOrderCents} cts)`,
          actor: 'STRIPE_WEBHOOK',
          traceId,
        });
        console.log(
          `[STRIPE CLAWBACK] charge.refunded event=${event.id} order=${orderRef.slice(0, 48)} delta=${outcome.appliedCents}cts idempotent=${String(outcome.idempotent)} traceId=${traceId}`,
        );
        return NextResponse.json({ received: true, clawback: outcome, traceId });
      }
      return NextResponse.json({ received: true, clawback: 'SKIPPED_NO_DB_OR_ZERO', traceId });
    }

    case 'charge.dispute.created': {
      const dispute = event.data.object as Stripe.Dispute;
      const traceId = randomUUID();
      const orderRef =
        dispute.metadata?.orderId ||
        (typeof dispute.payment_intent === 'string'
          ? dispute.payment_intent
          : typeof dispute.charge === 'string'
            ? dispute.charge
            : dispute.id);
      const totalOrderCents = assertCents(dispute.amount ?? 0);
      if (hasPrismaDataSourceUrl() && totalOrderCents > 0) {
        const outcome = await applyOrderClawback({
          prisma,
          stripeEventId: event.id,
          orderRef,
          refundedCents: totalOrderCents,
          totalOrderCents,
          entryType: 'DISPUTE_HOLD',
          reason: `Stripe charge.dispute.created (${dispute.reason})`,
          actor: 'STRIPE_WEBHOOK',
          traceId,
        });
        console.log(
          `[STRIPE CLAWBACK] charge.dispute.created event=${event.id} order=${orderRef.slice(0, 48)} delta=${outcome.appliedCents}cts traceId=${traceId}`,
        );
        return NextResponse.json({ received: true, clawback: outcome, traceId });
      }
      return NextResponse.json({ received: true, clawback: 'SKIPPED_NO_DB_OR_ZERO', traceId });
    }

    case 'charge.dispute.closed': {
      const dispute = event.data.object as Stripe.Dispute;
      const traceId = randomUUID();
      const orderRef =
        dispute.metadata?.orderId ||
        (typeof dispute.payment_intent === 'string'
          ? dispute.payment_intent
          : typeof dispute.charge === 'string'
            ? dispute.charge
            : dispute.id);
      const totalOrderCents = assertCents(dispute.amount ?? 0);
      if (hasPrismaDataSourceUrl() && totalOrderCents > 0) {
        const entryType = dispute.status === 'won' ? 'DISPUTE_WON_REINSTATE' : 'DISPUTE_LOST';
        const outcome = await applyOrderClawback({
          prisma,
          stripeEventId: event.id,
          orderRef,
          refundedCents: totalOrderCents,
          totalOrderCents,
          entryType,
          reason: `Stripe charge.dispute.closed status=${dispute.status}`,
          actor: 'STRIPE_WEBHOOK',
          traceId,
        });
        console.log(
          `[STRIPE CLAWBACK] charge.dispute.closed status=${dispute.status} event=${event.id} delta=${outcome.appliedCents}cts traceId=${traceId}`,
        );
        return NextResponse.json({ received: true, clawback: outcome, traceId });
      }
      return NextResponse.json({ received: true, clawback: 'SKIPPED_NO_DB_OR_ZERO', traceId });
    }

    default:
      return NextResponse.json({ received: true, ignored: event.type });
  }
}