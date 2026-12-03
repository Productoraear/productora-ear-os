/**
 * ════════════════════════════════════════════════════════════════════════════
 * MOTOR READY-TO-BILL · DEPÓSITO DE ARTISTA Y LIQUIDACIÓN EN CÉNTIMOS
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA SUPREMA S-CLASS 2026-12-03 (§3) · Bloqueo Enterprise Ready-to-Bill.
 *
 * REGLAS CANÓNICAS (100 % SSOT `ear-os-ssot.ts` — INV-01/INV-02/INV-03/INV-10):
 *  · Paciente Cero (slug `edwin-agudelo`): la sesión de Stripe cobra el 50 %
 *    del presupuesto = Math.round((tarifaBase + suplementoKm + suplementoHotel)
 *    * 0.50 * 100) céntimos enteros. Cero floats en el importe final.
 *  · Tercero del directorio: fianza fija DEPOSITO_STRIPE_EUR (10 000 céntimos).
 *  · `metadata` de Stripe SIEMPRE completa (clientName, clientPhone,
 *    occasionSlug, eventDate, municipality, selectedSongs, centralitaContact).
 *  · Serie de factura correlativa mercantil: `EAR-2027-<orderId>`.
 *  · Estado de orden liquidada: `RESERVA_CONFIRMADA_50_PORCENTO`.
 *
 * MÓDULO PURO E ISOMORFO: sin Prisma, sin Stripe, sin `node:*`. Por eso el
 * arnés `scripts/verify_billing_engine.cjs` y el webhook consumen EXACTAMENTE
 * el mismo cálculo (cero deriva entre cobro y factura — INV-08).
 *
 * POLÍTICA CERO FLOATS: ninguna cifra monetaria atraviesa este módulo como
 * float sin convertirse a céntimos enteros en el mismo paso.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  RESERVA_BLOQUEO_PCT,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

/** Slug canónico del Paciente Cero (Edwin Agudelo). */
export const PACIENTE_CERO_SLUG = 'edwin-agudelo';

/** Estado de orden liquidada al 50 % (webhook checkout.session.completed). */
export const RESERVA_CONFIRMADA_50_ESTADO = 'RESERVA_CONFIRMADA_50_PORCENTO' as const;

/** Prefijo de la serie de factura mercantil correlativa. */
export const SERIE_FACTURA_PREFIJO = 'EAR-2027-' as const;

/** Régimen de reserva aplicado a la sesión de Stripe. */
export type ReservaRegimen = 'PACIENTE_CERO_50_PORCENTO' | 'TERCEROS_FIANZA_100';

/** Regex E.164 tolerante a separadores: +34 693 693 048 / +34693693048. */
const E164_REGEX = /^\+?[0-9\s().-]{9,20}$/;

/** Céntimos enteros a partir de euros (redondeo determinista). */
function toCents(eur: number): number {
  return Math.round(eur * 100);
}

/** ¿El slug corresponde al Paciente Cero, tolerando mayúsculas y separadores? */
export function isPacienteCero(artistSlug: string | null | undefined): boolean {
  if (typeof artistSlug !== 'string') return false;
  return artistSlug.trim().toLowerCase().replace(/[\s_]+/g, '-') === PACIENTE_CERO_SLUG;
}

/** Base monetaria saneada: NaN/Infinity/negativos → 0 (jamás un importe falso). */
function safeEur(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return numeric;
}

export interface ArtistDepositInput {
  /** Slug del artista (`edwin-agudelo` activa el régimen del 50 %). */
  readonly artistSlug?: string | null;
  /** Tarifa base declarada por el cliente (se acota al suelo SSOT). */
  readonly tarifaBaseEur?: unknown;
  /** Suplemento logístico por kilómetros facturables. */
  readonly suplementoKmEur?: unknown;
  /** Suplemento hotelero (pernocta). */
  readonly suplementoHotelEur?: unknown;
  /** Presupuesto total alternativo (compatibilidad con `totalEstimado`). */
  readonly totalPresupuestoEur?: unknown;
  /** Número de orden (clave de idempotencia y de la serie de factura). */
  readonly orderId: string;
  /** Nombre del cliente (metadata.clientName). */
  readonly clientName?: string | null;
  /** Teléfono E.164 del cliente (metadata.clientPhone). */
  readonly clientPhone?: string | null;
  /** Ocasión comercial (metadata.occasionSlug). */
  readonly occasionSlug?: string | null;
  /** Fecha del evento ISO `YYYY-MM-DD` (metadata.eventDate). */
  readonly eventDate?: string | null;
  /** Municipio del evento (metadata.municipality). */
  readonly municipality?: string | null;
  /** Temas del repertorio marcados por el cliente. */
  readonly selectedSongs?: readonly string[] | string | null;
}

export interface ArtistDepositSettlement {
  /** Importe exacto de la sesión de Stripe (céntimos enteros). */
  readonly unitAmountCents: number;
  /** Régimen aplicado (`50 %` Paciente Cero · `fianza` terceros). */
  readonly regimen: ReservaRegimen;
  /** Base artística en céntimos (suelo SSOT si no se declara tarifa). */
  readonly tarifaBaseCents: number;
  /** Suplemento de kilómetros en céntimos. */
  readonly suplementoKmCents: number;
  /** Suplemento hotelero en céntimos. */
  readonly suplementoHotelCents: number;
  /** Presupuesto total del show en céntimos (base + logística + hotel). */
  readonly totalPresupuestoCents: number;
  /** Serie de factura mercantil correlativa (`EAR-2027-<orderId>`). */
  readonly invoiceSeries: string;
  /** Estado de la orden tras la liquidación. */
  readonly orderStatus: typeof RESERVA_CONFIRMADA_50_ESTADO;
  /** `metadata` canónica de la sesión de Stripe (SEC-4 · lista blanca). */
  readonly metadata: Readonly<Record<string, string>>;
}

/**
 * Normaliza el repertorio seleccionado. Acepta array, cadena con separadores
 * o `null`. Devuelve títulos limpios y sin duplicados (orden de entrada).
 */
export function normalizeSelectedSongs(
  raw: ArtistDepositInput['selectedSongs'],
): readonly string[] {
  const parts: string[] = Array.isArray(raw)
    ? raw.map((song) => String(song))
    : typeof raw === 'string'
      ? raw.split(/\s*[|;,]\s*/)
      : [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const part of parts) {
    const title = part.trim().slice(0, 120);
    if (title.length === 0) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(title);
  }
  return Object.freeze(normalized.slice(0, 40));
}

/**
 * Normaliza un teléfono para metadata. INV-06: no se inventan dígitos; si el
 * valor no es plausible, la metadata cae a la Centralita oficial (nunca a un
 * número fabricado).
 */
export function normalizeClientPhone(raw: string | null | undefined): string {
  const candidate = typeof raw === 'string' ? raw.trim() : '';
  if (candidate.length === 0) return CENTRALITA_EAR_OS;
  const compact = candidate.replace(/[\s().-]/g, '');
  if (!E164_REGEX.test(candidate) || compact.replace(/\D/g, '').length < 9) {
    return CENTRALITA_EAR_OS;
  }
  return compact;
}

/** Serie de factura mercantil correlativa y determinista para una orden. */
export function buildInvoiceSeries(orderId: string): string {
  const clean = orderId.trim().replace(/[^A-Za-z0-9-]/g, '');
  return `${SERIE_FACTURA_PREFIJO}${clean.length > 0 ? clean : 'SIN-ORDEN'}`;
}

/**
 * MOTOR ÚNICO: calcula el importe de la sesión de Stripe, el régimen y la
 * metadata completa. Determinista: mismas entradas → mismos céntimos.
 */
export function computeArtistDepositSettlement(
  input: ArtistDepositInput,
): ArtistDepositSettlement {
  const pacienteCero = isPacienteCero(input.artistSlug);

  // Suelo constitucional (INV-01): la tarifa declarada jamás cae por debajo.
  const tarifaDeclarada = safeEur(input.tarifaBaseEur ?? input.totalPresupuestoEur);
  const tariffBaseEur = Math.max(tarifaDeclarada, TARIFA_BASE_SOLISTA_EUR);
  const tarifaBaseCents = toCents(tariffBaseEur);

  const kmEur = pacienteCero ? safeEur(input.suplementoKmEur) : 0;
  const hotelEur = pacienteCero ? safeEur(input.suplementoHotelEur) : 0;

  const totalPresupuestoCents = tarifaBaseCents + toCents(kmEur) + toCents(hotelEur);

  // §3.1 — Directiva literal: round((tarifa + km + hotel) * 0.50 * 100).
  const unitAmountCents = pacienteCero
    ? Math.round((tariffBaseEur + kmEur + hotelEur) * RESERVA_BLOQUEO_PCT * 100)
    : toCents(DEPOSITO_STRIPE_EUR);

  const songs = normalizeSelectedSongs(input.selectedSongs);
  const clientName = (input.clientName ?? '').toString().trim().slice(0, 120);
  const clientPhone = normalizeClientPhone(input.clientPhone);
  const occasionSlug = (input.occasionSlug ?? '').toString().trim().toLowerCase().slice(0, 60);
  const eventDate = (input.eventDate ?? '').toString().trim().slice(0, 40);
  const municipality = (input.municipality ?? '').toString().trim().slice(0, 120);
  const invoiceSeries = buildInvoiceSeries(input.orderId);

  // Stripe limita cada valor de metadata a 500 caracteres: se trunca, no revienta.
  const metadata: Record<string, string> = {
    orderId: input.orderId.slice(0, 120),
    reservaRegimen: pacienteCero ? 'PACIENTE_CERO_50_PORCENTO' : 'TERCEROS_FIANZA_100',
    clientName: clientName.length > 0 ? clientName : 'Cliente Centralita',
    clientPhone,
    occasionSlug: occasionSlug.length > 0 ? occasionSlug : 'sin-ocasion',
    eventDate: eventDate.length > 0 ? eventDate : new Date().toISOString().slice(0, 10),
    municipality: municipality.length > 0 ? municipality : 'A confirmar (Hub Méntrida)',
    selectedSongs: songs.join(' | ').slice(0, 500),
    selectedSongsCount: String(songs.length),
    centralitaContact: CENTRALITA_EAR_OS,
    invoiceSeries,
    tierCents: String(unitAmountCents),
    totalPresupuestoCents: String(totalPresupuestoCents),
  };

  return {
    unitAmountCents,
    regimen: pacienteCero ? 'PACIENTE_CERO_50_PORCENTO' : 'TERCEROS_FIANZA_100',
    tarifaBaseCents,
    suplementoKmCents: toCents(kmEur),
    suplementoHotelCents: toCents(hotelEur),
    totalPresupuestoCents,
    invoiceSeries,
    orderStatus: RESERVA_CONFIRMADA_50_ESTADO,
    metadata: Object.freeze(metadata),
  };
}

/**
 * Reconstruye el importe esperado a partir de la metadata de un evento de
 * Stripe ya cobrado. Permite FALSABILIDAD: si el importe cobrado no coincide
 * con el régimen declarado, el webhook puede detectarlo (nunca lo maquilla).
 */
export function expectedDepositFromMetadata(
  metadata: Readonly<Record<string, string | undefined>>,
): number {
  if (metadata.reservaRegimen === 'PACIENTE_CERO_50_PORCENTO') {
    const totalCents = Number(metadata.totalPresupuestoCents ?? 0);
    const base =
      Number.isFinite(totalCents) && totalCents > 0 ? totalCents : toCents(TARIFA_BASE_SOLISTA_EUR);
    return Math.round(base * RESERVA_BLOQUEO_PCT);
  }
  return toCents(DEPOSITO_STRIPE_EUR);
}
