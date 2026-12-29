/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS — ORQUESTACIÓN B2B / FESTIVALES (2PC, DEFAULT-DENY & BUY BOX 24H)
 * ════════════════════════════════════════════════════════════════════════════
 * Dual-Engine Persistence:
 *   1. Primario (PostgreSQL via Prisma): `B2bBookingOrder`, `B2bBookingLine`,
 *      `B2bBookingAuditLog` cuando PostgreSQL está disponible.
 *   2. Secundario (Fallback Offline Resiliente): `.data/offline-b2b-orders.json`
 *      con cola de serialización (`enqueueMutation`), escritura atómica
 *      (`.tmp` + `rename`/`copyFile` Windows) y circuit breaker de 10s.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash, createHmac } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { classifyDbFailure } from '@/lib/db/dbFailureClassifier';
import {
  CENTRALITA_EAR_OS,
  COBRO_PREVIO_AL_EVENTO_PCT,
  DEPOSITO_STRIPE_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
  ACCEPTANCE_SLA_MS,
  B2B_ACCEPTANCE_SLA_MS,
  signAcceptanceToken,
} from '@/lib/booking/acceptance-token';
import {
  resolveBuyBoxFallback,
  type ResolveBuyBoxFallbackResult,
} from '@/lib/services/marketplace/buybox-matching-engine';
import { listFichasForBuyBox } from '@/lib/providers/fichaProvider';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import { normalizeBodasNetCategory } from '@/lib/constants/spain-regions-and-categories';

export { resolveBuyBoxFallback };
export type { ResolveBuyBoxFallbackResult };

/** Ventana SLA oficial B2B / Festivales: 24 horas. */
export const B2B_SLA_MS: number = B2B_ACCEPTANCE_SLA_MS;

/** Constantes canónicas Bloque 4B: depósito editable % + cascada 2h n8n */
const PERCENT_MULTIPLIER = 100;
export const DEFAULT_PROVIDER_DEPOSIT_PCT = 30;
export const MIN_PROVIDER_DEPOSIT_PCT = 20;
export const MAX_PROVIDER_DEPOSIT_PCT = Math.round(COBRO_PREVIO_AL_EVENTO_PCT * PERCENT_MULTIPLIER);
export const CASCADE_WAVE_DURATION_MIN = 45;
export const CASCADE_WAVE_SIZE = 3;
export const CASCADE_TOTAL_WINDOW_MIN = 120;
export const CASCADE_GUARANTEE_PROMISE =
  'No esperarás en vano: respuesta garantizada en menos de 2 horas.';

const DB_CIRCUIT_BREAKER_TTL_MS = 10_000;

const STORE_FILE =
  process.env.EAR_OFFLINE_B2B_ORDERS_STORE?.trim() ||
  path.join(process.cwd(), '.data', 'offline-b2b-orders.json');

export type B2bAckChannel = 'WHATSAPP' | 'PORTAL';

export interface B2bBookingLineInput {
  readonly id?: string;
  readonly category: string;
  readonly providerId: string;
  readonly providerName?: string | null;
  readonly providerAsin?: string | null;
  readonly providerPhone?: string | null;
  readonly providerPhoneWaRef?: string | null;
  readonly destinationText?: string;
  readonly priceEur: number;
  readonly customDepositEur?: number | null;
  readonly customDepositPct?: number | null;
  readonly ackCode?: string | null;
}

export interface B2bBookingLineState {
  id: string;
  orderId?: string;
  category?: string;
  providerId: string;
  providerName?: string | null;
  providerAsin?: string | null;
  providerPhoneWaRef?: string | null;
  destinationText?: string;
  status: string;
  priceEur?: number;
  depositEur?: number;
  customDepositEur?: number | null;
  customDepositPct?: number | null;
  ackCode?: string | null;
  ackChannel?: string | null;
  acceptedAt?: Date | string | null;
  rejectedAt?: Date | string | null;
  slaExpiresAt?: string | null;
  excludeProviderIds?: string[];
  fallbackCount?: number;
}

export interface B2bOrderLike {
  id?: string;
  requestId?: string;
  title?: string;
  eventDate?: string;
  eventLocation?: string;
  destinationCity?: string;
  destinationText?: string;
  guestCount?: number;
  totalEur?: number;
  depositTotalEur?: number;
  status?: string;
  clientName?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  stripeSessionId?: string | null;
  checkoutUrl?: string | null;
  contractId?: string | null;
  contractSha256?: string | null;
  createdAt?: string;
  updatedAt?: string;
  lines: B2bBookingLineState[];
}

export interface B2bAuditLogRecord {
  readonly id: string;
  readonly orderId: string;
  readonly lineId: string | null;
  readonly action: string;
  readonly actor: string;
  readonly previousProviderId: string | null;
  readonly nextProviderId: string | null;
  readonly details?: Record<string, unknown>;
  readonly sha256: string;
  readonly createdAt: string;
}

export interface PersistedBookingRequest {
  readonly id: string;
  readonly requestId: string;
  readonly providerId: string;
  readonly providerName: string;
  readonly category: string;
  readonly eventDate: string;
  readonly eventLocation: string;
  readonly guests: number;
  readonly budgetEur: number;
  readonly depositPct?: number | null;
  readonly depositCents?: number | null;
  readonly depositEur: number;
  readonly clientName: string;
  readonly clientPhone: string;
  readonly notes?: string;
  readonly startTime?: string;
  readonly durationHours?: number;
  readonly eventType?: string;
  readonly venueAddress?: string;
  readonly city?: string;
  readonly status:
    | 'PENDIENTE_PROVEEDOR'
    | 'ACCEPTED_BY_PROVIDER'
    | 'REJECTED_BY_PROVIDER'
    | 'FIANZA_STRIPE_LOCKED'
    | 'EXPIRADO';
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly acceptedAt?: string | null;
  readonly rejectedAt?: string | null;
  readonly checkoutUrl?: string | null;
  readonly stripeSessionId?: string | null;
  readonly fallbackProviderId?: string | null;
  readonly fallbackProviderName?: string | null;
  readonly excludeProviderIds?: readonly string[];
  readonly cascade?: TwoHourCascadePlan | null;
  readonly oneClickPayUrl?: string | null;
}

interface OfflineB2bStoreData {
  orders: B2bOrderLike[];
  auditLogs: B2bAuditLogRecord[];
  bookingRequests: PersistedBookingRequest[];
  updatedAt: string;
}

interface OfflineB2bStoreCache {
  loaded: boolean;
  data: OfflineB2bStoreData;
}

interface GlobalB2bStoreState {
  __earB2bMutationQueue?: Promise<unknown>;
  __earB2bDbCircuitBreakerUntil?: number;
  __earB2bOfflineStoreCache?: OfflineB2bStoreCache;
}

const globalStore = globalThis as typeof globalThis & GlobalB2bStoreState;

const cache: OfflineB2bStoreCache = (globalStore.__earB2bOfflineStoreCache ??= {
  loaded: false,
  data: {
    orders: [],
    auditLogs: [],
    bookingRequests: [],
    updatedAt: new Date().toISOString(),
  },
});

function enqueueMutation<T>(task: () => Promise<T>): Promise<T> {
  const previous = globalStore.__earB2bMutationQueue ?? Promise.resolve();
  const next = previous.then(task, task);
  globalStore.__earB2bMutationQueue = next.catch(() => undefined);
  return next;
}

function isDbCircuitOpen(): boolean {
  const until = globalStore.__earB2bDbCircuitBreakerUntil;
  return typeof until === 'number' && Date.now() < until;
}

function tripDbCircuit(): void {
  globalStore.__earB2bDbCircuitBreakerUntil = Date.now() + DB_CIRCUIT_BREAKER_TTL_MS;
}

function isDbConnectivityError(err: unknown): boolean {
  if (!err) return false;
  const report = classifyDbFailure(err);
  if (
    report.kind === 'DB_UNREACHABLE' ||
    report.kind === 'DB_URL_MISSING' ||
    report.kind === 'DB_POOL_TIMEOUT' ||
    report.kind === 'DB_CONNECTION_CLOSED'
  ) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';
  return (
    name.includes('PrismaClientInitializationError') ||
    msg.includes("Can't reach database server") ||
    msg.includes('could not connect to server') ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('P1001') ||
    msg.includes('Environment variable not found')
  );
}

function canUsePrisma(): boolean {
  return Boolean(process.env.POSTGRES_PRISMA_URL?.trim()) && !isDbCircuitOpen();
}

async function loadStoreFromDisk(): Promise<void> {
  if (cache.loaded) return;
  try {
    const raw = await fs.readFile(STORE_FILE, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const rec = parsed as Partial<OfflineB2bStoreData>;
      cache.data = {
        orders: Array.isArray(rec.orders) ? rec.orders : [],
        auditLogs: Array.isArray(rec.auditLogs) ? rec.auditLogs : [],
        bookingRequests: Array.isArray(rec.bookingRequests) ? rec.bookingRequests : [],
        updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString(),
      };
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') {
      console.warn('[b2b-orchestration] Almacén offline corrupto o ilegible; se reinicializa:', error);
    }
    cache.data = {
      orders: [],
      auditLogs: [],
      bookingRequests: [],
      updatedAt: new Date().toISOString(),
    };
  } finally {
    cache.loaded = true;
  }
}

async function persistStoreToDisk(): Promise<void> {
  try {
    cache.data.updatedAt = new Date().toISOString();
    await fs.mkdir(path.dirname(STORE_FILE), { recursive: true });
    const tmp = `${STORE_FILE}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(cache.data, null, 2), 'utf8');
    try {
      await fs.rename(tmp, STORE_FILE);
    } catch {
      await fs.copyFile(tmp, STORE_FILE);
      await fs.unlink(tmp).catch(() => undefined);
    }
  } catch (error) {
    console.warn('[b2b-orchestration] Persistencia en disco no disponible; operando en memoria:', error);
  }
}

function buildAuditSha256(payload: Record<string, unknown>): string {
  return createHash('sha256').update(JSON.stringify(payload), 'utf8').digest('hex');
}

const LOCKED_ORDER_STATUSES = new Set(['PAID_ESCROW', 'CONTRACT_ISSUED', 'CANCELLED']);

function isOrderLocked(order: Pick<B2bOrderLike, 'status'>): boolean {
  return typeof order.status === 'string' && LOCKED_ORDER_STATUSES.has(order.status);
}

function computeProviderPhoneWaRef(phone: string): string {
  const secret = process.env.WHATSAPP_WA_REF_SECRET || 'ear-os-wa-ref';
  return createHmac('sha256', secret)
    .update(phone.replace(/\D/g, ''), 'utf8')
    .digest('hex')
    .slice(0, 24);
}

function findOfflineOrderInCache(idOrRequestId: string): B2bOrderLike | null {
  const key = idOrRequestId.trim();
  if (!key) return null;
  return cache.data.orders.find((o) => o.id === key || o.requestId === key) ?? null;
}

function cloneOrder(order: B2bOrderLike): B2bOrderLike {
  return {
    ...order,
    lines: order.lines.map((l) => ({
      ...l,
      excludeProviderIds: l.excludeProviderIds ? [...l.excludeProviderIds] : undefined,
    })),
  };
}

// ============================================================================
// MOTOR PURO DETERMINISTA (F5, F6, F7)
// ============================================================================

export interface ParametricDepositInput {
  readonly lineTotalEur: number;
  readonly customDepositEur?: number | null;
  readonly customDepositPct?: number | null;
}

export function computeDepositCentsByPct(params: {
  readonly totalCents: number;
  readonly depositPct: number;
}): number {
  const { totalCents, depositPct } = params;
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new Error('INVALID_TOTAL_CENTS: El importe total en céntimos debe ser un entero >= 0.');
  }
  if (
    typeof depositPct !== 'number' ||
    !Number.isFinite(depositPct) ||
    depositPct < MIN_PROVIDER_DEPOSIT_PCT ||
    depositPct > MAX_PROVIDER_DEPOSIT_PCT
  ) {
    throw new Error(
      `INVALID_DEPOSIT_PCT: El porcentaje de señal debe estar entre ${MIN_PROVIDER_DEPOSIT_PCT} % y ${MAX_PROVIDER_DEPOSIT_PCT} %.`
    );
  }
  const depositCents = Math.round((totalCents * depositPct) / 100);
  if (depositCents > totalCents) {
    throw new Error('DEPOSIT_EXCEEDS_TOTAL: La señal calculada no puede superar el total.');
  }
  return depositCents;
}

/**
 * F6 — Fianza Paramétrica por Porcentaje Editable (20 % – 100 %, sin 100 € fijos en terceros):
 *   - Si la ficha fija porcentaje personalizado: calcula `computeDepositCentsByPct` en céntimos enteros.
 *   - Si fija importe personalizado > 0: valida `depositCents <= totalCents` sin recorte silencioso.
 *   - En otro caso: aplica `DEFAULT_PROVIDER_DEPOSIT_PCT` (30 %).
 */
export function computeParametricDepositEur(input: ParametricDepositInput): number {
  const safeTotal =
    Number.isFinite(input.lineTotalEur) && input.lineTotalEur > 0 ? input.lineTotalEur : 0;
  const totalCents = Math.round(safeTotal * 100);

  if (
    typeof input.customDepositPct === 'number' &&
    Number.isFinite(input.customDepositPct)
  ) {
    return computeDepositCentsByPct({ totalCents, depositPct: input.customDepositPct }) / 100;
  }

  if (
    typeof input.customDepositEur === 'number' &&
    Number.isFinite(input.customDepositEur) &&
    input.customDepositEur > 0
  ) {
    const customCents = Math.round(input.customDepositEur * 100);
    if (customCents > totalCents) {
      throw new Error('DEPOSIT_EXCEEDS_TOTAL: La señal personalizada no puede superar el total.');
    }
    return customCents / 100;
  }

  return computeDepositCentsByPct({ totalCents, depositPct: DEFAULT_PROVIDER_DEPOSIT_PCT }) / 100;
}

export interface CascadeWaveEntry {
  readonly providerId: string;
  readonly providerName: string;
}

export interface TwoHourCascadeWave {
  readonly wave: 1 | 2;
  readonly startMin: number;
  readonly endMin: number;
  readonly durationMin: number;
  readonly candidates: readonly CascadeWaveEntry[];
}

export interface TwoHourCascadePlan {
  readonly requestId: string;
  readonly totalWindowMin: number;
  readonly waveDurationMin: number;
  readonly waves: readonly TwoHourCascadeWave[];
  readonly hitlEscalationMin: number;
  readonly hitlPhone: string;
  readonly promise: string;
  readonly oneClickPayUrl: string | null;
}

export function buildTwoHourCascadePlan(params: {
  readonly requestId: string;
  readonly primaryProviderId: string;
  readonly primaryProviderName: string;
  readonly category: string;
  readonly province?: string;
  readonly baseUrl: string;
  readonly candidatesPool?: readonly CascadeWaveEntry[];
}): TwoHourCascadePlan {
  const pool: CascadeWaveEntry[] = [
    { providerId: params.primaryProviderId, providerName: params.primaryProviderName },
  ];
  const seen = new Set<string>([params.primaryProviderId]);

  const sourcePool = params.candidatesPool ?? [];
  for (const c of sourcePool) {
    if (pool.length >= CASCADE_WAVE_SIZE * 2) break;
    if (!c.providerId || seen.has(c.providerId)) continue;
    seen.add(c.providerId);
    pool.push(c);
  }

  const wave1 = pool.slice(0, CASCADE_WAVE_SIZE);
  const wave2 = pool.slice(CASCADE_WAVE_SIZE, CASCADE_WAVE_SIZE * 2);

  const nowMs = Date.now();
  const oneClickToken = signAcceptanceToken({
    requestId: params.requestId,
    providerId: params.primaryProviderId,
    timestamp: nowMs,
    slaMs: ACCEPTANCE_SLA_MS,
  });
  const normalizedBase = params.baseUrl.replace(/\/+$/, '');
  const oneClickPayUrl = oneClickToken
    ? `${normalizedBase}/reservar/aceptar?requestId=${encodeURIComponent(params.requestId)}&token=${encodeURIComponent(oneClickToken)}`
    : null;

  return {
    requestId: params.requestId,
    totalWindowMin: CASCADE_TOTAL_WINDOW_MIN,
    waveDurationMin: CASCADE_WAVE_DURATION_MIN,
    waves: [
      {
        wave: 1,
        startMin: 0,
        endMin: CASCADE_WAVE_DURATION_MIN,
        durationMin: CASCADE_WAVE_DURATION_MIN,
        candidates: wave1,
      },
      {
        wave: 2,
        startMin: CASCADE_WAVE_DURATION_MIN,
        endMin: CASCADE_WAVE_DURATION_MIN * 2,
        durationMin: CASCADE_WAVE_DURATION_MIN,
        candidates: wave2,
      },
    ],
    hitlEscalationMin: CASCADE_TOTAL_WINDOW_MIN,
    hitlPhone: CENTRALITA_EAR_OS,
    promise: CASCADE_GUARANTEE_PROMISE,
    oneClickPayUrl,
  };
}

export async function dispatchTwoHourCascade(params: {
  readonly requestId: string;
  readonly primaryProviderId: string;
  readonly primaryProviderName: string;
  readonly category: string;
  readonly province?: string;
  readonly eventDate: string;
  readonly eventLocation: string;
  readonly guests: number;
  readonly totalCents: number;
  readonly depositPct: number;
  readonly depositCents: number;
  readonly clientName: string;
  readonly clientPhone: string;
  readonly baseUrl: string;
}): Promise<TwoHourCascadePlan> {
  let pool: CascadeWaveEntry[] = [];
  try {
    const normalizedCat = normalizeBodasNetCategory(params.category);
    let fichas = listFichasForBuyBox({
      categories: normalizedCat !== 'ALL' ? [normalizedCat] : undefined,
    });
    if (fichas.length < CASCADE_WAVE_SIZE * 2) {
      const allFichas = listFichasForBuyBox();
      const seenSlugs = new Set(fichas.map((f) => f.slug));
      fichas = [...fichas, ...allFichas.filter((f) => !seenSlugs.has(f.slug))];
    }
    const provNeedle = (params.province ?? '').trim().toLowerCase();
    const matched = provNeedle
      ? fichas.filter((f) => `${f.province} ${f.municipality} ${f.slug}`.toLowerCase().includes(provNeedle))
      : fichas;
    const source =
      matched.length >= CASCADE_WAVE_SIZE * 2
        ? matched
        : [...matched, ...fichas.filter((f) => !matched.includes(f))];
    pool = source.slice(0, 12).map((f) => ({
      providerId: String(f.slug),
      providerName: String(f.name || f.slug),
    }));
  } catch {
    pool = [];
  }

  const plan = buildTwoHourCascadePlan({
    requestId: params.requestId,
    primaryProviderId: params.primaryProviderId,
    primaryProviderName: params.primaryProviderName,
    category: params.category,
    province: params.province,
    baseUrl: params.baseUrl,
    candidatesPool: pool,
  });

  fireAndForgetN8n('call-center-intake', {
    kind: 'cascade_2h_start',
    requestId: params.requestId,
    providerId: params.primaryProviderId,
    providerName: params.primaryProviderName,
    category: params.category,
    province: params.province ?? params.eventLocation,
    eventDate: params.eventDate,
    eventLocation: params.eventLocation,
    guests: params.guests,
    totalCents: params.totalCents,
    depositPct: params.depositPct,
    depositCents: params.depositCents,
    clientName: params.clientName,
    clientPhone: params.clientPhone,
    cascade: plan,
    timestamp: new Date().toISOString(),
  });

  return plan;
}

export const resolveParametricDepositEur = computeParametricDepositEur;
export const computeLineDepositEur = computeParametricDepositEur;

/**
 * F5 — Default-Deny Gate:
 * NUNCA emitir contrato ni garantizar reserva sin acuse "OK" expreso de
 * TODAS las líneas del expediente multi-proveedor.
 */
export function assertContractIssuable(order: B2bOrderLike): void {
  if (!order || !Array.isArray(order.lines) || order.lines.length === 0) {
    throw new Error(
      'B2B_DEFAULT_DENY_EMPTY_ORDER: No se puede emitir contrato sin partidas confirmadas.'
    );
  }

  const unconfirmed = order.lines.find((line) => line.status !== 'CONFIRMED');
  if (unconfirmed) {
    throw new Error(
      `B2B_DEFAULT_DENY_UNCONFIRMED_LINE: La línea ${unconfirmed.id} (estado=${unconfirmed.status}) requiere acuse "OK" expreso del proveedor.`
    );
  }
}

export interface AcknowledgeBookingLineInput<T extends B2bOrderLike = B2bOrderLike> {
  readonly order: T;
  readonly lineId: string;
  readonly channel: B2bAckChannel;
  readonly command: string;
  readonly now?: number;
}

const ACK_COMMAND_PATTERN = /^(OK|ACEPTO)(?:\s+([A-Z0-9_-]{1,32}))?$/i;

/**
 * F5 — Procesa el acuse expreso ("OK", "OK <CODE>", "ACEPTO") vía WhatsApp o Portal.
 * Transiciona únicamente la línea objetivo a `CONFIRMED` y deja las hermanas intactas.
 */
export function acknowledgeBookingLine<T extends B2bOrderLike>(
  input: AcknowledgeBookingLineInput<T>
): T {
  if (isOrderLocked(input.order)) {
    throw new Error(
      `B2B_ORDER_LOCKED: El pedido ${input.order.id ?? input.order.requestId ?? ''} está en estado ${input.order.status} y no admite mutaciones 2PC.`
    );
  }

  const trimmed = input.command.trim();
  const match = trimmed.match(ACK_COMMAND_PATTERN);
  if (!match) {
    throw new Error(
      'B2B_INVALID_ACK_COMMAND: El proveedor debe responder expresamente "OK", "OK <CODIGO>" o "ACEPTO".'
    );
  }

  const suppliedCode = match[2]?.trim().toUpperCase() ?? null;
  const target = input.order.lines.find((line) => line.id === input.lineId);
  if (!target) {
    throw new Error(`B2B_LINE_NOT_FOUND: No existe la línea ${input.lineId} en el pedido.`);
  }

  if (target.status !== 'PENDING' && target.status !== 'CONFIRMED') {
    throw new Error(
      `B2B_LINE_NOT_PENDING: No se puede confirmar la línea ${input.lineId} en estado ${target.status}.`
    );
  }

  if (
    target.ackCode &&
    suppliedCode &&
    target.ackCode.trim().toUpperCase() !== suppliedCode
  ) {
    throw new Error(
      `B2B_ACK_CODE_MISMATCH: El código ${suppliedCode} no coincide con la línea ${input.lineId}.`
    );
  }

  const acceptedIso = new Date(input.now ?? Date.now()).toISOString();

  const updatedLines = input.order.lines.map((line) => {
    if (line.id !== input.lineId) {
      return line;
    }
    return {
      ...line,
      status: 'CONFIRMED',
      ackChannel: input.channel,
      acceptedAt: acceptedIso,
    };
  });

  const allConfirmed = updatedLines.length > 0 && updatedLines.every((l) => l.status === 'CONFIRMED');

  return {
    ...input.order,
    status: allConfirmed ? 'CONFIRMED' : 'PARTIAL_ACK',
    updatedAt: acceptedIso,
    lines: updatedLines,
  };
}

export const processProviderAck = acknowledgeBookingLine;

export interface LineSlaEvaluationInput {
  readonly createdAtMs?: number;
  readonly nowMs?: number;
  readonly slaMs?: number;
  readonly slaExpiresAt?: string | Date | null;
}

/**
 * F7 — Evalúa si la ventana SLA (por defecto 24h) de una partida ha expirado.
 */
export function isLineSlaExpired(input: LineSlaEvaluationInput): boolean {
  const nowMs = input.nowMs ?? Date.now();
  if (typeof input.createdAtMs === 'number' && Number.isFinite(input.createdAtMs)) {
    const slaMs =
      typeof input.slaMs === 'number' && Number.isFinite(input.slaMs) && input.slaMs > 0
        ? input.slaMs
        : B2B_SLA_MS;
    return nowMs - input.createdAtMs >= slaMs;
  }
  if (input.slaExpiresAt) {
    const expMs = new Date(input.slaExpiresAt).getTime();
    if (Number.isFinite(expMs)) {
      return nowMs >= expMs;
    }
  }
  return false;
}

export const evaluateLineSla = isLineSlaExpired;

export interface ApplyBuyBoxFallbackInput<T extends B2bOrderLike = B2bOrderLike> {
  readonly order: T;
  readonly lineId: string;
  readonly reason: 'RECHAZO' | 'SLA_EXPIRED';
  readonly now?: number;
}

/**
 * F7 — Conmutación automática Buy Box sobre una línea rechazada o expirada:
 *   - Protege líneas ya `CONFIRMED` (nunca sobrescribe una línea confirmada).
 *   - Cambia ÚNICAMENTE la línea objetivo al siguiente proveedor homologado más cercano.
 *   - Preserva intactas las líneas hermanas (providerId, status, priceEur, depositEur).
 */
export function applyBuyBoxFallbackToOrder<T extends B2bOrderLike>(
  input: ApplyBuyBoxFallbackInput<T>
): T {
  if (isOrderLocked(input.order)) {
    return input.order;
  }

  const target = input.order.lines.find((line) => line.id === input.lineId);
  if (!target) {
    throw new Error(`B2B_LINE_NOT_FOUND: No existe la línea ${input.lineId} en el pedido.`);
  }

  if (target.status !== 'PENDING' && target.status !== 'CONFIRMED') {
    throw new Error(
      `B2B_LINE_NOT_PENDING: No se puede confirmar la línea ${input.lineId} en estado ${target.status}.`
    );
  }

  // Guardia anti-sobrescritura (T2_F7_06): una línea ya CONFIRMED es inmutable ante failover tardío
  if (target.status === 'CONFIRMED') {
    return input.order;
  }

  const nowMs = input.now ?? Date.now();
  const destinationText =
    target.destinationText?.trim() ||
    input.order.destinationCity?.trim() ||
    input.order.destinationText?.trim() ||
    'Madrid';

  const fallback = resolveBuyBoxFallback({
    line: {
      id: target.id,
      category: target.category ?? 'sonido',
      providerId: target.providerId,
      status: target.status,
      destinationText,
      excludeProviderIds: target.excludeProviderIds,
      slaExpiresAt: target.slaExpiresAt ?? undefined,
    },
    reason: input.reason,
    now: nowMs,
  });

  const nowIso = new Date(nowMs).toISOString();
  const nextSlaIso = new Date(nowMs + B2B_SLA_MS).toISOString();

  const updatedLines = input.order.lines.map((line) => {
    if (line.id !== input.lineId) {
      return line;
    }

    if (!fallback.newProviderId) {
      return {
        ...line,
        status: 'UNFULFILLED',
        ackCode: null,
        ackChannel: null,
        rejectedAt: nowIso,
        excludeProviderIds: [...fallback.excludeProviderIds],
      };
    }

    const nextFallbackCount = (line.fallbackCount ?? 0) + 1;
    let rotatedAckCode = generateShortAckCode(
      `${line.id}:${fallback.newProviderId}:${nowMs}:${nextFallbackCount}`
    );
    if (line.ackCode && rotatedAckCode === line.ackCode.trim().toUpperCase()) {
      rotatedAckCode = generateShortAckCode(
        `${line.id}:${fallback.newProviderId}:${nowMs}:${nextFallbackCount}:rot`
      );
    }

    return {
      ...line,
      providerId: fallback.newProviderId,
      providerName: fallback.provider?.name ?? line.providerName ?? null,
      providerAsin: fallback.provider?.asin ?? line.providerAsin ?? null,
      status: 'PENDING',
      ackCode: rotatedAckCode,
      ackChannel: null,
      acceptedAt: null,
      rejectedAt: null,
      slaExpiresAt: nextSlaIso,
      excludeProviderIds: [...fallback.excludeProviderIds],
      fallbackCount: nextFallbackCount,
    };
  });

  return {
    ...input.order,
    updatedAt: nowIso,
    lines: updatedLines,
  };
}

export const handleLineRejectionOrExpiry = applyBuyBoxFallbackToOrder;

// ============================================================================
// CAPA DE PERSISTENCIA DUAL-ENGINE (PRISMA + .data/offline-b2b-orders.json)
// ============================================================================

export interface CreateMultiProviderOrderInput {
  readonly requestId?: string;
  readonly title: string;
  readonly eventDate: string;
  readonly eventLocation: string;
  readonly destinationCity: string;
  readonly guestCount?: number;
  readonly clientName?: string;
  readonly clientEmail?: string;
  readonly clientPhone?: string;
  readonly lines: readonly B2bBookingLineInput[];
}

function generateShortAckCode(seed: string): string {
  return 'OK' + createHash('sha256').update(seed).digest('hex').slice(0, 6).toUpperCase();
}

export async function createMultiProviderOrder(
  input: CreateMultiProviderOrderInput
): Promise<B2bOrderLike> {
  if (!input.lines || input.lines.length === 0) {
    throw new Error('B2B_ORDER_EMPTY: Se requiere al menos una partida de proveedor.');
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const slaIso = new Date(nowMs + B2B_SLA_MS).toISOString();
  const requestId =
    input.requestId?.trim() ||
    `B2B-${createHash('sha256')
      .update(`${input.title}:${input.eventDate}:${input.destinationCity}:${nowMs}`)
      .digest('hex')
      .slice(0, 10)
      .toUpperCase()}`;

  const orderId = `ord_${createHash('sha256').update(`${requestId}:${nowMs}`).digest('hex').slice(0, 14)}`;

  const builtLines: B2bBookingLineState[] = input.lines.map((line, idx) => {
    const lineId = line.id?.trim() || `line_${idx + 1}_${orderId.slice(4, 10)}`;
    const priceEur = Math.max(0, Math.round(line.priceEur * 100) / 100);
    const depositEur = computeParametricDepositEur({
      lineTotalEur: priceEur,
      customDepositEur: line.customDepositEur,
      customDepositPct: line.customDepositPct,
    });
    const ackCode =
      line.ackCode?.trim().toUpperCase() ||
      generateShortAckCode(`${orderId}:${lineId}:${line.providerId}`);

    const providerPhoneWaRef =
      line.providerPhoneWaRef?.trim() ||
      (line.providerPhone?.trim() ? computeProviderPhoneWaRef(line.providerPhone) : null);

    return {
      id: lineId,
      orderId,
      category: line.category,
      providerId: line.providerId,
      providerName: line.providerName ?? null,
      providerAsin: line.providerAsin ?? null,
      providerPhoneWaRef,
      destinationText: line.destinationText?.trim() || input.destinationCity,
      status: 'PENDING',
      priceEur,
      depositEur,
      customDepositEur: line.customDepositEur ?? null,
      customDepositPct: line.customDepositPct ?? null,
      ackCode,
      ackChannel: null,
      acceptedAt: null,
      rejectedAt: null,
      slaExpiresAt: slaIso,
      excludeProviderIds: [],
      fallbackCount: 0,
    };
  });

  const totalEur = Math.round(builtLines.reduce((acc, l) => acc + (l.priceEur ?? 0), 0) * 100) / 100;
  const depositTotalEur =
    Math.round(builtLines.reduce((acc, l) => acc + (l.depositEur ?? DEPOSITO_STRIPE_EUR), 0) * 100) / 100;

  const linePhoneWaRefs: Record<string, string> = {};
  for (const l of builtLines) {
    if (l.providerPhoneWaRef) {
      linePhoneWaRefs[l.id] = l.providerPhoneWaRef;
    }
  }

  const order: B2bOrderLike = {
    id: orderId,
    requestId,
    title: input.title,
    eventDate: input.eventDate,
    eventLocation: input.eventLocation,
    destinationCity: input.destinationCity,
    destinationText: input.destinationCity,
    guestCount: input.guestCount ?? 100,
    totalEur,
    depositTotalEur,
    status: 'PENDING_ACK',
    clientName: input.clientName ?? null,
    clientEmail: input.clientEmail ?? null,
    clientPhone: input.clientPhone ?? null,
    stripeSessionId: null,
    checkoutUrl: null,
    contractId: null,
    contractSha256: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    lines: builtLines,
  };

  if (canUsePrisma()) {
    try {
      await prisma.b2bBookingOrder.create({
        data: {
          id: orderId,
          requestId,
          title: input.title,
          eventDate: input.eventDate,
          eventLocation: input.eventLocation,
          destinationCity: input.destinationCity,
          guestCount: input.guestCount ?? 100,
          totalCents: Math.round(totalEur * 100),
          depositTotalCents: Math.round(depositTotalEur * 100),
          status: 'PENDING_ACK',
          clientName: input.clientName ?? null,
          clientEmail: input.clientEmail ?? null,
          clientPhone: input.clientPhone ?? null,
          metadata: Object.keys(linePhoneWaRefs).length > 0 ? { linePhoneWaRefs } : undefined,
          lines: {
            create: builtLines.map((l) => ({
              id: l.id,
              category: l.category ?? 'servicios',
              providerId: l.providerId,
              providerName: l.providerName ?? null,
              providerAsin: l.providerAsin ?? null,
              destinationText: l.destinationText ?? input.destinationCity,
              status: 'PENDING',
              priceCents: Math.round((l.priceEur ?? 0) * 100),
              depositCents: Math.round((l.depositEur ?? DEPOSITO_STRIPE_EUR) * 100),
              customDepositCents:
                typeof l.customDepositEur === 'number' ? Math.round(l.customDepositEur * 100) : null,
              customDepositPct:
                typeof l.customDepositPct === 'number' ? Math.round(l.customDepositPct) : null,
              ackCode: l.ackCode ?? null,
              slaExpiresAt: new Date(slaIso),
              excludeProviderIds: [],
              fallbackCount: 0,
            })),
          },
          auditLogs: {
            create: {
              action: 'ORDER_CREATED',
              actor: 'SYSTEM',
              sha256: buildAuditSha256({ orderId, requestId, lineCount: builtLines.length }),
            },
          },
        },
      });
    } catch (err) {
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      } else {
        console.warn('[b2b-orchestration] Prisma create fallback a offline store:', err);
      }
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    cache.data.orders = [
      order,
      ...cache.data.orders.filter((o) => o.id !== orderId && o.requestId !== requestId),
    ];
    cache.data.auditLogs.push({
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      orderId,
      lineId: null,
      action: 'ORDER_CREATED',
      actor: 'SYSTEM',
      previousProviderId: null,
      nextProviderId: null,
      sha256: buildAuditSha256({ orderId, requestId, lineCount: builtLines.length }),
      createdAt: nowIso,
    });
    await persistStoreToDisk();
    return order;
  });
}

function mapPrismaOrderToLike(dbOrder: {
  id: string;
  requestId: string;
  title: string;
  eventDate: string;
  eventLocation: string;
  destinationCity: string;
  guestCount: number;
  totalCents: number;
  depositTotalCents: number;
  status: string;
  clientName: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  stripeSessionId: string | null;
  contractId: string | null;
  contractSha256: string | null;
  metadata?: unknown;
  createdAt: Date;
  updatedAt: Date;
  lines: Array<{
    id: string;
    orderId: string;
    category: string;
    providerId: string;
    providerName: string | null;
    providerAsin: string | null;
    destinationText: string;
    status: string;
    priceCents: number;
    depositCents: number;
    customDepositCents: number | null;
    customDepositPct: number | null;
    ackCode: string | null;
    ackChannel: string | null;
    acceptedAt: Date | null;
    rejectedAt: Date | null;
    slaExpiresAt: Date;
    excludeProviderIds: string[];
    fallbackCount: number;
  }>;
}): B2bOrderLike {
  const metaRecord =
    dbOrder.metadata && typeof dbOrder.metadata === 'object' && !Array.isArray(dbOrder.metadata)
      ? (dbOrder.metadata as Record<string, unknown>)
      : null;
  const linePhoneWaRefs =
    metaRecord?.linePhoneWaRefs &&
    typeof metaRecord.linePhoneWaRefs === 'object' &&
    !Array.isArray(metaRecord.linePhoneWaRefs)
      ? (metaRecord.linePhoneWaRefs as Record<string, unknown>)
      : null;
  const checkoutUrl =
    typeof metaRecord?.checkoutUrl === 'string' && metaRecord.checkoutUrl.trim().length > 0
      ? metaRecord.checkoutUrl
      : null;

  return {
    id: dbOrder.id,
    requestId: dbOrder.requestId,
    title: dbOrder.title,
    eventDate: dbOrder.eventDate,
    eventLocation: dbOrder.eventLocation,
    destinationCity: dbOrder.destinationCity,
    destinationText: dbOrder.destinationCity,
    guestCount: dbOrder.guestCount,
    totalEur: dbOrder.totalCents / 100,
    depositTotalEur: dbOrder.depositTotalCents / 100,
    status: dbOrder.status,
    clientName: dbOrder.clientName,
    clientEmail: dbOrder.clientEmail,
    clientPhone: dbOrder.clientPhone,
    stripeSessionId: dbOrder.stripeSessionId,
    checkoutUrl,
    contractId: dbOrder.contractId,
    contractSha256: dbOrder.contractSha256,
    createdAt: dbOrder.createdAt.toISOString(),
    updatedAt: dbOrder.updatedAt.toISOString(),
    lines: dbOrder.lines.map((l) => ({
      id: l.id,
      orderId: l.orderId,
      category: l.category,
      providerId: l.providerId,
      providerName: l.providerName,
      providerAsin: l.providerAsin,
      providerPhoneWaRef:
        typeof linePhoneWaRefs?.[l.id] === 'string' ? (linePhoneWaRefs[l.id] as string) : null,
      destinationText: l.destinationText,
      status: l.status,
      priceEur: l.priceCents / 100,
      depositEur: l.depositCents / 100,
      customDepositEur: l.customDepositCents !== null ? l.customDepositCents / 100 : null,
      customDepositPct: l.customDepositPct,
      ackCode: l.ackCode,
      ackChannel: l.ackChannel,
      acceptedAt: l.acceptedAt ? l.acceptedAt.toISOString() : null,
      rejectedAt: l.rejectedAt ? l.rejectedAt.toISOString() : null,
      slaExpiresAt: l.slaExpiresAt.toISOString(),
      excludeProviderIds: l.excludeProviderIds,
      fallbackCount: l.fallbackCount,
    })),
  };
}

export async function getB2bOrder(idOrRequestId: string): Promise<B2bOrderLike | null> {
  const key = idOrRequestId.trim();
  if (!key) return null;

  if (canUsePrisma()) {
    try {
      const dbOrder = await prisma.b2bBookingOrder.findFirst({
        where: { OR: [{ id: key }, { requestId: key }] },
        include: { lines: true },
      });
      if (dbOrder) {
        return mapPrismaOrderToLike(dbOrder);
      }
    } catch (err) {
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      }
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    const hit = findOfflineOrderInCache(key);
    return hit ? cloneOrder(hit) : null;
  });
}

export async function listB2bOrders(): Promise<readonly B2bOrderLike[]> {
  if (canUsePrisma()) {
    try {
      const rows = await prisma.b2bBookingOrder.findMany({
        include: { lines: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      return rows.map(mapPrismaOrderToLike);
    } catch (err) {
      if (isDbConnectivityError(err)) tripDbCircuit();
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    return cache.data.orders.map(cloneOrder);
  });
}

export async function persistB2bOrderUpdate(
  order: B2bOrderLike,
  audit?: {
    readonly lineId?: string | null;
    readonly action: string;
    readonly actor: string;
    readonly previousProviderId?: string | null;
    readonly nextProviderId?: string | null;
    readonly details?: Record<string, unknown>;
  }
): Promise<B2bOrderLike> {
  const orderId = order.id ?? order.requestId ?? '';

  if (canUsePrisma() && orderId) {
    try {
      const persisted = await prisma.$transaction(async (tx) => {
        const currentDb = await tx.b2bBookingOrder.findFirst({
          where: { OR: [{ id: orderId }, ...(order.requestId ? [{ requestId: order.requestId }] : [])] },
          include: { lines: true },
        });
        if (!currentDb) return null;

        const targetStatus =
          currentDb.status === 'PAID_ESCROW' && order.status !== 'PAID_ESCROW'
            ? 'PAID_ESCROW'
            : (order.status ?? currentDb.status);

        const prevMeta =
          currentDb.metadata && typeof currentDb.metadata === 'object' && !Array.isArray(currentDb.metadata)
            ? (currentDb.metadata as Record<string, unknown>)
            : {};
        const nextMeta =
          order.checkoutUrl !== undefined
            ? { ...prevMeta, checkoutUrl: order.checkoutUrl }
            : prevMeta;

        await tx.b2bBookingOrder.update({
          where: { id: currentDb.id },
          data: {
            status: targetStatus,
            stripeSessionId: order.stripeSessionId ?? undefined,
            contractId: order.contractId ?? undefined,
            contractSha256: order.contractSha256 ?? undefined,
            metadata: Object.keys(nextMeta).length > 0 ? (nextMeta as object) : undefined,
          },
        });
        if (currentDb.status !== 'PAID_ESCROW' && currentDb.status !== 'CONTRACT_ISSUED') {
          for (const line of order.lines) {
            await tx.b2bBookingLine.updateMany({
              where: { id: line.id, orderId: currentDb.id },
              data: {
                providerId: line.providerId,
                providerName: line.providerName ?? null,
                providerAsin: line.providerAsin ?? null,
                status: line.status,
                ackCode: line.ackCode ?? null,
                ackChannel: line.ackChannel ?? null,
                acceptedAt: line.acceptedAt ? new Date(line.acceptedAt) : null,
                rejectedAt: line.rejectedAt ? new Date(line.rejectedAt) : null,
                slaExpiresAt: line.slaExpiresAt ? new Date(line.slaExpiresAt) : undefined,
                excludeProviderIds: line.excludeProviderIds ?? [],
                fallbackCount: line.fallbackCount ?? 0,
              },
            });
          }
        }
        if (audit) {
          await tx.b2bBookingAuditLog.create({
            data: {
              orderId: currentDb.id,
              lineId: audit.lineId ?? null,
              action: audit.action,
              actor: audit.actor,
              previousProviderId: audit.previousProviderId ?? null,
              nextProviderId: audit.nextProviderId ?? null,
              sha256: buildAuditSha256({ orderId: currentDb.id, ...audit }),
            },
          });
        }
        const refreshed = await tx.b2bBookingOrder.findUnique({
          where: { id: currentDb.id },
          include: { lines: true },
        });
        return refreshed ? mapPrismaOrderToLike(refreshed) : null;
      });
      if (persisted) return persisted;
    } catch (err) {
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      }
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    const existing = findOfflineOrderInCache(orderId);
    const nextOrder: B2bOrderLike =
      existing?.status === 'PAID_ESCROW' && order.status !== 'PAID_ESCROW'
        ? {
            ...existing,
            contractId: order.contractId ?? existing.contractId ?? null,
            contractSha256: order.contractSha256 ?? existing.contractSha256 ?? null,
            checkoutUrl: order.checkoutUrl ?? existing.checkoutUrl ?? null,
            stripeSessionId: order.stripeSessionId ?? existing.stripeSessionId ?? null,
            updatedAt: new Date().toISOString(),
          }
        : cloneOrder(order);

    cache.data.orders = [
      nextOrder,
      ...cache.data.orders.filter(
        (o) => o.id !== nextOrder.id && (!nextOrder.requestId || o.requestId !== nextOrder.requestId)
      ),
    ];
    if (audit && orderId) {
      cache.data.auditLogs.push({
        id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        orderId,
        lineId: audit.lineId ?? null,
        action: audit.action,
        actor: audit.actor,
        previousProviderId: audit.previousProviderId ?? null,
        nextProviderId: audit.nextProviderId ?? null,
        details: audit.details,
        sha256: buildAuditSha256({ orderId, ...audit }),
        createdAt: new Date().toISOString(),
      });
    }
    await persistStoreToDisk();
    return cloneOrder(nextOrder);
  });
}

export async function saveB2bCheckoutSession(params: {
  readonly orderId: string;
  readonly checkoutUrl: string;
  readonly stripeSessionId?: string | null;
}): Promise<B2bOrderLike | null> {
  if (canUsePrisma()) {
    try {
      const updatedDb = await prisma.$transaction(async (tx) => {
        const currentDb = await tx.b2bBookingOrder.findFirst({
          where: { OR: [{ id: params.orderId }, { requestId: params.orderId }] },
          include: { lines: true },
        });
        if (!currentDb) return null;
        const prevMeta =
          currentDb.metadata && typeof currentDb.metadata === 'object' && !Array.isArray(currentDb.metadata)
            ? (currentDb.metadata as Record<string, unknown>)
            : {};
        if (typeof prevMeta.checkoutUrl === 'string' && prevMeta.checkoutUrl.trim().length > 0) {
          return mapPrismaOrderToLike(currentDb);
        }
        const saved = await tx.b2bBookingOrder.update({
          where: { id: currentDb.id },
          data: {
            stripeSessionId: params.stripeSessionId ?? currentDb.stripeSessionId ?? undefined,
            metadata: { ...prevMeta, checkoutUrl: params.checkoutUrl } as object,
          },
          include: { lines: true },
        });
        return mapPrismaOrderToLike(saved);
      });
      if (updatedDb) return updatedDb;
    } catch (err) {
      if (isDbConnectivityError(err)) tripDbCircuit();
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    const existing = findOfflineOrderInCache(params.orderId);
    if (!existing) return null;
    if (existing.checkoutUrl) return cloneOrder(existing);
    const updated: B2bOrderLike = {
      ...existing,
      checkoutUrl: params.checkoutUrl,
      stripeSessionId: params.stripeSessionId ?? existing.stripeSessionId ?? null,
      updatedAt: new Date().toISOString(),
    };
    cache.data.orders = [
      updated,
      ...cache.data.orders.filter((o) => o.id !== existing.id && (!existing.requestId || o.requestId !== existing.requestId)),
    ];
    await persistStoreToDisk();
    return cloneOrder(updated);
  });
}

function isConcurrencyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  if (code === 'P2002' || code === 'P2034') return true;
  const message = err instanceof Error ? err.message : String(err);
  return /could not serialize access|deadlock detected|B2B_LINE_CONFLICT|B2B_LINE_ALREADY_CONFIRMED|BOOKING_CONFLICT/i.test(
    message
  );
}

export async function acknowledgeAndPersistB2bLine(params: {
  readonly orderId: string;
  readonly lineId: string;
  readonly channel: B2bAckChannel;
  readonly command: string;
  readonly providerId?: string;
}): Promise<B2bOrderLike | null> {
  if (canUsePrisma()) {
    try {
      const txResult = await prisma.$transaction(
        async (tx) => {
          const dbOrder = await tx.b2bBookingOrder.findFirst({
            where: { OR: [{ id: params.orderId }, { requestId: params.orderId }] },
            include: { lines: true },
          });
          if (!dbOrder) return null;

          const mappedBefore = mapPrismaOrderToLike(dbOrder);
          const validated = acknowledgeBookingLine({
            order: mappedBefore,
            lineId: params.lineId,
            channel: params.channel,
            command: params.command,
          });

          const nowDate = new Date();
          const lineUpdate = await tx.b2bBookingLine.updateMany({
            where: {
              id: params.lineId,
              orderId: dbOrder.id,
              status: 'PENDING',
              ...(params.providerId ? { providerId: params.providerId } : {}),
            },
            data: {
              status: 'CONFIRMED',
              ackChannel: params.channel,
              acceptedAt: nowDate,
            },
          });
          if (lineUpdate.count === 0) {
            throw new Error(
              `B2B_LINE_ALREADY_CONFIRMED: La línea ${params.lineId} ya fue confirmada o reasignada en el pedido ${dbOrder.id}.`
            );
          }

          const freshLines = await tx.b2bBookingLine.findMany({ where: { orderId: dbOrder.id } });
          const allConfirmed = freshLines.length > 0 && freshLines.every((l) => l.status === 'CONFIRMED');
          const nextStatus = allConfirmed ? 'CONFIRMED' : 'PARTIAL_ACK';

          const orderUpdate = await tx.b2bBookingOrder.updateMany({
            where: {
              id: dbOrder.id,
              status: { notIn: ['PAID_ESCROW', 'CONTRACT_ISSUED', 'CANCELLED'] },
            },
            data: { status: nextStatus },
          });
          if (orderUpdate.count === 0) {
            throw new Error(`B2B_ORDER_LOCKED: El pedido ${dbOrder.id} ya no admite mutaciones 2PC.`);
          }

          await tx.b2bBookingAuditLog.create({
            data: {
              orderId: dbOrder.id,
              lineId: params.lineId,
              action: 'LINE_CONFIRMED',
              actor: params.channel,
              sha256: buildAuditSha256({
                orderId: dbOrder.id,
                lineId: params.lineId,
                action: 'LINE_CONFIRMED',
                actor: params.channel,
                command: params.command.trim(),
              }),
            },
          });

          const refreshed = await tx.b2bBookingOrder.findUnique({
            where: { id: dbOrder.id },
            include: { lines: true },
          });
          return refreshed ? mapPrismaOrderToLike(refreshed) : validated;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 5000,
          timeout: 10000,
        }
      );
      return txResult;
    } catch (err) {
      if (isConcurrencyError(err)) {
        throw new Error(
          err instanceof Error && err.message.startsWith('B2B_LINE_ALREADY_CONFIRMED')
            ? err.message
            : `B2B_LINE_CONFLICT: Colisión concurrente confirmando línea ${params.lineId}.`
        );
      }
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      } else {
        throw err;
      }
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    const existing = findOfflineOrderInCache(params.orderId);
    if (!existing) return null;

    const updated = acknowledgeBookingLine({
      order: existing,
      lineId: params.lineId,
      channel: params.channel,
      command: params.command,
    });

    const targetId = updated.id ?? updated.requestId ?? params.orderId;
    cache.data.orders = [
      updated,
      ...cache.data.orders.filter(
        (o) => o.id !== updated.id && (!updated.requestId || o.requestId !== updated.requestId)
      ),
    ];
    cache.data.auditLogs.push({
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      orderId: targetId,
      lineId: params.lineId,
      action: 'LINE_CONFIRMED',
      actor: params.channel,
      previousProviderId: null,
      nextProviderId: null,
      details: { command: params.command.trim() },
      sha256: buildAuditSha256({
        orderId: targetId,
        lineId: params.lineId,
        action: 'LINE_CONFIRMED',
        actor: params.channel,
        command: params.command.trim(),
      }),
      createdAt: new Date().toISOString(),
    });
    await persistStoreToDisk();
    return cloneOrder(updated);
  });
}

export interface FailoverPersistResult {
  readonly switched: boolean;
  readonly reason: 'SWITCHED' | 'ALREADY_CONFIRMED' | 'EXHAUSTED' | 'NOT_FOUND' | 'ORDER_LOCKED';
  readonly previousProviderId: string | null;
  readonly newProviderId: string | null;
  readonly order: B2bOrderLike | null;
}

export async function failoverAndPersistB2bLine(params: {
  readonly orderId: string;
  readonly lineId: string;
  readonly reason: 'RECHAZO' | 'SLA_EXPIRED';
  readonly actor?: string;
}): Promise<FailoverPersistResult> {
  if (canUsePrisma()) {
    try {
      const txResult = await prisma.$transaction(async (tx): Promise<FailoverPersistResult> => {
        const dbOrder = await tx.b2bBookingOrder.findFirst({
          where: { OR: [{ id: params.orderId }, { requestId: params.orderId }] },
          include: { lines: true },
        });
        if (!dbOrder) {
          return {
            switched: false,
            reason: 'NOT_FOUND',
            previousProviderId: null,
            newProviderId: null,
            order: null,
          };
        }
        const existing = mapPrismaOrderToLike(dbOrder);
        if (isOrderLocked(existing)) {
          return {
            switched: false,
            reason: 'ORDER_LOCKED',
            previousProviderId: null,
            newProviderId: null,
            order: existing,
          };
        }
        const targetBefore = existing.lines.find((l) => l.id === params.lineId);
        if (!targetBefore) {
          return {
            switched: false,
            reason: 'NOT_FOUND',
            previousProviderId: null,
            newProviderId: null,
            order: existing,
          };
        }
        if (targetBefore.status === 'CONFIRMED') {
          return {
            switched: false,
            reason: 'ALREADY_CONFIRMED',
            previousProviderId: targetBefore.providerId,
            newProviderId: targetBefore.providerId,
            order: existing,
          };
        }

        const updated = applyBuyBoxFallbackToOrder({
          order: existing,
          lineId: params.lineId,
          reason: params.reason,
        });
        const targetAfter = updated.lines.find((l) => l.id === params.lineId);
        if (!targetAfter) {
          return {
            switched: false,
            reason: 'NOT_FOUND',
            previousProviderId: targetBefore.providerId,
            newProviderId: null,
            order: existing,
          };
        }

        const switched = Boolean(
          targetAfter.providerId !== targetBefore.providerId && targetAfter.status === 'PENDING'
        );

        const lineUpdate = await tx.b2bBookingLine.updateMany({
          where: {
            id: params.lineId,
            orderId: dbOrder.id,
            status: 'PENDING',
            providerId: targetBefore.providerId,
          },
          data: {
            providerId: targetAfter.providerId,
            providerName: targetAfter.providerName ?? null,
            providerAsin: targetAfter.providerAsin ?? null,
            status: targetAfter.status,
            ackCode: targetAfter.ackCode ?? null,
            ackChannel: null,
            acceptedAt: null,
            rejectedAt: targetAfter.rejectedAt ? new Date(targetAfter.rejectedAt) : null,
            slaExpiresAt: targetAfter.slaExpiresAt ? new Date(targetAfter.slaExpiresAt) : undefined,
            excludeProviderIds: targetAfter.excludeProviderIds ?? [],
            fallbackCount: targetAfter.fallbackCount ?? 0,
          },
        });
        if (lineUpdate.count === 0) {
          const fresh = await tx.b2bBookingOrder.findUnique({
            where: { id: dbOrder.id },
            include: { lines: true },
          });
          const freshMapped = fresh ? mapPrismaOrderToLike(fresh) : existing;
          return {
            switched: false,
            reason: 'ALREADY_CONFIRMED',
            previousProviderId: targetBefore.providerId,
            newProviderId: targetBefore.providerId,
            order: freshMapped,
          };
        }

        await tx.b2bBookingAuditLog.create({
          data: {
            orderId: dbOrder.id,
            lineId: params.lineId,
            action: switched ? `BUYBOX_FAILOVER_${params.reason}` : `BUYBOX_EXHAUSTED_${params.reason}`,
            actor: params.actor ?? 'SYSTEM',
            previousProviderId: targetBefore.providerId,
            nextProviderId: switched ? targetAfter.providerId : null,
            sha256: buildAuditSha256({
              orderId: dbOrder.id,
              lineId: params.lineId,
              action: switched ? `BUYBOX_FAILOVER_${params.reason}` : `BUYBOX_EXHAUSTED_${params.reason}`,
              actor: params.actor ?? 'SYSTEM',
            }),
          },
        });

        const refreshed = await tx.b2bBookingOrder.findUnique({
          where: { id: dbOrder.id },
          include: { lines: true },
        });
        return {
          switched,
          reason: switched ? 'SWITCHED' : 'EXHAUSTED',
          previousProviderId: targetBefore.providerId,
          newProviderId: targetAfter.providerId ?? null,
          order: refreshed ? mapPrismaOrderToLike(refreshed) : updated,
        };
      });
      return txResult;
    } catch (err) {
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      } else {
        throw err;
      }
    }
  }

  return enqueueMutation(async (): Promise<FailoverPersistResult> => {
    await loadStoreFromDisk();
    const existing = findOfflineOrderInCache(params.orderId);
    if (!existing) {
      return {
        switched: false,
        reason: 'NOT_FOUND',
        previousProviderId: null,
        newProviderId: null,
        order: null,
      };
    }

    if (isOrderLocked(existing)) {
      return {
        switched: false,
        reason: 'ORDER_LOCKED',
        previousProviderId: null,
        newProviderId: null,
        order: cloneOrder(existing),
      };
    }

    const targetBefore = existing.lines.find((l) => l.id === params.lineId);
    if (!targetBefore) {
      return {
        switched: false,
        reason: 'NOT_FOUND',
        previousProviderId: null,
        newProviderId: null,
        order: cloneOrder(existing),
      };
    }

    if (targetBefore.status === 'CONFIRMED') {
      return {
        switched: false,
        reason: 'ALREADY_CONFIRMED',
        previousProviderId: targetBefore.providerId,
        newProviderId: targetBefore.providerId,
        order: cloneOrder(existing),
      };
    }

    const updated = applyBuyBoxFallbackToOrder({
      order: existing,
      lineId: params.lineId,
      reason: params.reason,
    });

    const targetAfter = updated.lines.find((l) => l.id === params.lineId);
    const switched = Boolean(
      targetAfter &&
        targetAfter.providerId !== targetBefore.providerId &&
        targetAfter.status === 'PENDING'
    );

    const targetId = updated.id ?? updated.requestId ?? params.orderId;
    const action = switched ? `BUYBOX_FAILOVER_${params.reason}` : `BUYBOX_EXHAUSTED_${params.reason}`;
    cache.data.orders = [
      updated,
      ...cache.data.orders.filter(
        (o) => o.id !== updated.id && (!updated.requestId || o.requestId !== updated.requestId)
      ),
    ];
    cache.data.auditLogs.push({
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      orderId: targetId,
      lineId: params.lineId,
      action,
      actor: params.actor ?? 'SYSTEM',
      previousProviderId: targetBefore.providerId,
      nextProviderId: switched ? targetAfter?.providerId ?? null : null,
      sha256: buildAuditSha256({
        orderId: targetId,
        lineId: params.lineId,
        action,
        actor: params.actor ?? 'SYSTEM',
        previousProviderId: targetBefore.providerId,
        nextProviderId: switched ? targetAfter?.providerId ?? null : null,
      }),
      createdAt: new Date().toISOString(),
    });
    await persistStoreToDisk();

    return {
      switched,
      reason: switched ? 'SWITCHED' : 'EXHAUSTED',
      previousProviderId: targetBefore.providerId,
      newProviderId: targetAfter?.providerId ?? null,
      order: cloneOrder(updated),
    };
  });
}

export async function findB2bLineByAckCodeOrOrder(params: {
  readonly ackCode?: string | null;
  readonly orderId?: string | null;
  readonly lineId?: string | null;
  readonly waRef?: string | null;
  readonly action?: 'ACCEPT' | 'REJECT';
}): Promise<{ order: B2bOrderLike; line: B2bBookingLineState } | null> {
  const allowedStatuses = params.action === 'REJECT' ? ['PENDING'] : ['PENDING', 'CONFIRMED'];
  const allowedSet = new Set(allowedStatuses);

  if (params.orderId) {
    const order = await getB2bOrder(params.orderId);
    if (order && !isOrderLocked(order)) {
      const line = params.lineId
        ? order.lines.find((l) => l.id === params.lineId && allowedSet.has(l.status))
        : order.lines.find((l) => l.status === 'PENDING');
      if (line) return { order, line };
    }
  }

  const code = params.ackCode?.trim().toUpperCase();
  if (code) {
    const orders = await listB2bOrders();
    for (const order of orders) {
      if (isOrderLocked(order)) continue;
      const matched = order.lines.find(
        (l) =>
          allowedSet.has(l.status) &&
          l.ackCode &&
          l.ackCode.trim().toUpperCase() === code
      );
      if (matched) return { order, line: matched };
    }

    if (canUsePrisma()) {
      try {
        const lineRow = await prisma.b2bBookingLine.findFirst({
          where: {
            ackCode: code,
            status: { in: allowedStatuses },
            order: {
              status: { notIn: ['CANCELLED', 'PAID_ESCROW', 'CONTRACT_ISSUED'] },
            },
          },
          include: { order: { include: { lines: true } } },
        });
        if (lineRow?.order) {
          const mapped = mapPrismaOrderToLike(lineRow.order);
          if (!isOrderLocked(mapped)) {
            const line = mapped.lines.find(
              (l) => l.id === lineRow.id && allowedSet.has(l.status)
            );
            if (line) return { order: mapped, line };
          }
        }
      } catch (err) {
        if (isDbConnectivityError(err)) tripDbCircuit();
      }
    }

    return null;
  }

  // Comando sin <CODE> ("OK", "ACEPTO", "RECHAZO"):
  // NUNCA resolver sin autenticación por `pendingCandidates.length === 1`.
  // Solo resuelve si `waRef` autentica explícitamente contra `providerPhoneWaRef`
  // o una referencia vinculada (`order.id`, `order.requestId`, `line.providerId`).
  const waRef = params.waRef?.trim();
  if (!waRef) {
    return null;
  }

  const orders = await listB2bOrders();
  const pendingCandidates: Array<{ order: B2bOrderLike; line: B2bBookingLineState }> = [];
  for (const order of orders) {
    if (isOrderLocked(order)) {
      continue;
    }
    for (const line of order.lines) {
      if (line.status === 'PENDING') {
        pendingCandidates.push({ order, line });
      }
    }
  }

  const refMatches = pendingCandidates.filter(
    (c) =>
      (c.line.providerPhoneWaRef && c.line.providerPhoneWaRef === waRef) ||
      c.order.id === waRef ||
      c.order.requestId === waRef ||
      c.line.providerId === waRef
  );
  if (refMatches.length === 1) {
    return refMatches[0];
  }

  return null;
}

export async function recordB2bEscrowPayment(params: {
  readonly orderId: string;
  readonly stripeSessionId: string;
  readonly amountTotalEur: number;
}): Promise<B2bOrderLike | null> {
  const computeRequiredDeposit = (order: B2bOrderLike): number => {
    const lineSum = order.lines.reduce(
      (acc, l) =>
        acc +
        computeParametricDepositEur({
          lineTotalEur: l.priceEur ?? 0,
          customDepositEur: l.customDepositEur ?? (l.customDepositPct ? null : l.depositEur),
          customDepositPct: l.customDepositPct,
        }),
      0
    );
    return Math.max(
      DEPOSITO_STRIPE_EUR,
      order.depositTotalEur ?? 0,
      Math.round(lineSum * 100) / 100
    );
  };

  if (canUsePrisma()) {
    try {
      const txOrder = await prisma.$transaction(async (tx) => {
        const dbOrder = await tx.b2bBookingOrder.findFirst({
          where: { OR: [{ id: params.orderId }, { requestId: params.orderId }] },
          include: { lines: true },
        });
        if (!dbOrder) return null;
        const existing = mapPrismaOrderToLike(dbOrder);
        if (existing.status === 'PAID_ESCROW' && existing.stripeSessionId === params.stripeSessionId) {
          return existing;
        }
        assertContractIssuable(existing);
        const requiredDepositEur = computeRequiredDeposit(existing);
        if (params.amountTotalEur < requiredDepositEur) {
          throw new Error(
            `B2B_ESCROW_UNDERPAYMENT: Importe ${params.amountTotalEur} € inferior a la fianza exigida (${requiredDepositEur} €).`
          );
        }
        const saved = await tx.b2bBookingOrder.update({
          where: { id: dbOrder.id },
          data: {
            status: 'PAID_ESCROW',
            stripeSessionId: params.stripeSessionId,
          },
          include: { lines: true },
        });
        await tx.b2bBookingAuditLog.create({
          data: {
            orderId: dbOrder.id,
            action: 'B2B_ESCROW_PAID',
            actor: 'STRIPE',
            sha256: buildAuditSha256({
              orderId: dbOrder.id,
              action: 'B2B_ESCROW_PAID',
              actor: 'STRIPE',
              stripeSessionId: params.stripeSessionId,
              amountTotalEur: params.amountTotalEur,
            }),
          },
        });
        return mapPrismaOrderToLike(saved);
      });
      return txOrder;
    } catch (err) {
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      } else {
        throw err;
      }
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    const existing = findOfflineOrderInCache(params.orderId);
    if (!existing) return null;

    if (existing.status === 'PAID_ESCROW' && existing.stripeSessionId === params.stripeSessionId) {
      return cloneOrder(existing);
    }

    assertContractIssuable(existing);
    const requiredDepositEur = computeRequiredDeposit(existing);
    if (params.amountTotalEur < requiredDepositEur) {
      throw new Error(
        `B2B_ESCROW_UNDERPAYMENT: Importe ${params.amountTotalEur} € inferior a la fianza exigida (${requiredDepositEur} €).`
      );
    }

    const updated: B2bOrderLike = {
      ...existing,
      status: 'PAID_ESCROW',
      stripeSessionId: params.stripeSessionId,
      updatedAt: new Date().toISOString(),
    };

    const targetId = updated.id ?? updated.requestId ?? params.orderId;
    cache.data.orders = [
      updated,
      ...cache.data.orders.filter(
        (o) => o.id !== updated.id && (!updated.requestId || o.requestId !== updated.requestId)
      ),
    ];
    cache.data.auditLogs.push({
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      orderId: targetId,
      lineId: null,
      action: 'B2B_ESCROW_PAID',
      actor: 'STRIPE',
      previousProviderId: null,
      nextProviderId: null,
      details: {
        stripeSessionId: params.stripeSessionId,
        amountTotalEur: params.amountTotalEur,
      },
      sha256: buildAuditSha256({
        orderId: targetId,
        action: 'B2B_ESCROW_PAID',
        actor: 'STRIPE',
        stripeSessionId: params.stripeSessionId,
        amountTotalEur: params.amountTotalEur,
      }),
      createdAt: new Date().toISOString(),
    });
    await persistStoreToDisk();
    return cloneOrder(updated);
  });
}

// ============================================================================
// PERSISTENCIA DURABLE EN POSTGRESQL DE SOLICITUDES UNITARIAS (REQ-*)
// ============================================================================

function mapPrismaBookingRequest(row: {
  id: string;
  requestId: string;
  providerId: string;
  providerName: string;
  category: string;
  eventDate: string;
  eventLocation: string;
  guests: number;
  budgetEur: number;
  depositPct: number | null;
  depositCents: number | null;
  depositEur: number;
  clientName: string;
  clientPhone: string;
  notes: string | null;
  startTime: string | null;
  durationHours: number | null;
  eventType: string | null;
  venueAddress: string | null;
  city: string | null;
  status: string;
  createdAt: Date;
  expiresAt: Date;
  acceptedAt: Date | null;
  rejectedAt: Date | null;
  checkoutUrl: string | null;
  stripeSessionId: string | null;
  fallbackProviderId: string | null;
  fallbackProviderName: string | null;
  excludeProviderIds: string[];
  cascadeJson: Prisma.JsonValue | null;
  oneClickPayUrl: string | null;
}): PersistedBookingRequest {
  return {
    id: row.id,
    requestId: row.requestId,
    providerId: row.providerId,
    providerName: row.providerName,
    category: row.category,
    eventDate: row.eventDate,
    eventLocation: row.eventLocation,
    guests: row.guests,
    budgetEur: row.budgetEur,
    depositPct: row.depositPct,
    depositCents: row.depositCents,
    depositEur: row.depositEur,
    clientName: row.clientName,
    clientPhone: row.clientPhone,
    notes: row.notes ?? undefined,
    startTime: row.startTime ?? undefined,
    durationHours: row.durationHours ?? undefined,
    eventType: row.eventType ?? undefined,
    venueAddress: row.venueAddress ?? undefined,
    city: row.city ?? undefined,
    status: row.status as PersistedBookingRequest['status'],
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
    rejectedAt: row.rejectedAt ? row.rejectedAt.toISOString() : null,
    checkoutUrl: row.checkoutUrl ?? null,
    stripeSessionId: row.stripeSessionId ?? null,
    fallbackProviderId: row.fallbackProviderId ?? null,
    fallbackProviderName: row.fallbackProviderName ?? null,
    excludeProviderIds: row.excludeProviderIds ?? [],
    cascade:
      row.cascadeJson && typeof row.cascadeJson === 'object'
        ? (row.cascadeJson as unknown as TwoHourCascadePlan)
        : null,
    oneClickPayUrl: row.oneClickPayUrl ?? null,
  };
}

export async function recordBookingRequest(
  record: PersistedBookingRequest
): Promise<PersistedBookingRequest> {
  if (canUsePrisma()) {
    try {
      const expiresDate = new Date(record.expiresAt);
      const saved = await prisma.bookingRequest.upsert({
        where: { requestId: record.requestId },
        create: {
          requestId: record.requestId,
          providerId: record.providerId,
          providerName: record.providerName,
          category: record.category,
          eventDate: record.eventDate,
          eventLocation: record.eventLocation,
          guests: record.guests,
          budgetEur: record.budgetEur,
          depositPct: record.depositPct ?? null,
          depositCents: record.depositCents ?? null,
          depositEur: record.depositEur,
          clientName: record.clientName,
          clientPhone: record.clientPhone,
          notes: record.notes ?? null,
          startTime: record.startTime ?? null,
          durationHours: record.durationHours ?? null,
          eventType: record.eventType ?? null,
          venueAddress: record.venueAddress ?? null,
          city: record.city ?? null,
          status: record.status,
          expiresAt: Number.isNaN(expiresDate.getTime())
            ? new Date(Date.now() + 2 * 60 * 60 * 1000)
            : expiresDate,
          acceptedAt: record.acceptedAt ? new Date(record.acceptedAt) : null,
          rejectedAt: record.rejectedAt ? new Date(record.rejectedAt) : null,
          checkoutUrl: record.checkoutUrl ?? null,
          stripeSessionId: record.stripeSessionId ?? null,
          fallbackProviderId: record.fallbackProviderId ?? null,
          fallbackProviderName: record.fallbackProviderName ?? null,
          excludeProviderIds: record.excludeProviderIds ? [...record.excludeProviderIds] : [],
          cascadeJson: record.cascade
            ? (record.cascade as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          oneClickPayUrl: record.oneClickPayUrl ?? null,
        },
        update: {
          providerName: record.providerName,
          category: record.category,
          eventDate: record.eventDate,
          eventLocation: record.eventLocation,
          guests: record.guests,
          budgetEur: record.budgetEur,
          depositPct: record.depositPct ?? undefined,
          depositCents: record.depositCents ?? undefined,
          depositEur: record.depositEur,
          clientName: record.clientName,
          clientPhone: record.clientPhone,
          notes: record.notes ?? undefined,
          startTime: record.startTime ?? undefined,
          durationHours: record.durationHours ?? undefined,
          eventType: record.eventType ?? undefined,
          venueAddress: record.venueAddress ?? undefined,
          city: record.city ?? undefined,
          cascadeJson: record.cascade
            ? (record.cascade as unknown as Prisma.InputJsonValue)
            : undefined,
          oneClickPayUrl: record.oneClickPayUrl ?? undefined,
        },
      });
      return mapPrismaBookingRequest(saved);
    } catch (err) {
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      } else {
        throw err;
      }
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    const existing = cache.data.bookingRequests.find((r) => r.requestId === record.requestId);
    const next = existing
      ? {
          ...existing,
          ...record,
          status: existing.status,
          acceptedAt: existing.acceptedAt ?? record.acceptedAt ?? null,
          checkoutUrl: existing.checkoutUrl ?? record.checkoutUrl ?? null,
        }
      : record;
    cache.data.bookingRequests = [
      next,
      ...cache.data.bookingRequests.filter((r) => r.requestId !== record.requestId),
    ].slice(0, 200);
    await persistStoreToDisk();
    return next;
  });
}

export async function getBookingRequest(
  requestId: string
): Promise<PersistedBookingRequest | null> {
  if (canUsePrisma()) {
    try {
      const row = await prisma.bookingRequest.findUnique({ where: { requestId } });
      if (row) return mapPrismaBookingRequest(row);
    } catch (err) {
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      } else {
        throw err;
      }
    }
  }

  await loadStoreFromDisk();
  return cache.data.bookingRequests.find((r) => r.requestId === requestId) ?? null;
}

export async function listBookingRequests(
  limit: number = 20
): Promise<readonly PersistedBookingRequest[]> {
  const safeLimit = Math.max(1, Math.min(limit, 100));
  if (canUsePrisma()) {
    try {
      const rows = await prisma.bookingRequest.findMany({
        orderBy: { createdAt: 'desc' },
        take: safeLimit,
      });
      return rows.map(mapPrismaBookingRequest);
    } catch (err) {
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      } else {
        throw err;
      }
    }
  }

  await loadStoreFromDisk();
  return cache.data.bookingRequests.slice(0, safeLimit);
}

/**
 * Reclamo atómico y `Serializable` de una solicitud unitaria `REQ-*`.
 * Garantiza 1 ganador (200) y N-1 rechazados (`BOOKING_CONFLICT` → 409).
 */
export async function claimBookingRequestAcceptanceAtomically(params: {
  readonly requestId: string;
  readonly providerId: string;
  readonly depositEur: number;
  readonly checkoutUrl: string;
  readonly stripeSessionId?: string | null;
  readonly acceptedAt?: string;
}): Promise<PersistedBookingRequest> {
  const nowIso = params.acceptedAt ?? new Date().toISOString();
  const nowDate = new Date(nowIso);
  const safeDeposit = Math.max(DEPOSITO_STRIPE_EUR, params.depositEur);

  if (canUsePrisma()) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const existing = await tx.bookingRequest.findUnique({
            where: { requestId: params.requestId },
          });

          if (!existing) {
            const created = await tx.bookingRequest.create({
              data: {
                requestId: params.requestId,
                providerId: params.providerId,
                providerName: params.providerId,
                category: 'servicios',
                eventDate: nowIso.slice(0, 10),
                eventLocation: 'España',
                guests: 100,
                budgetEur: 350,
                depositEur: safeDeposit,
                clientName: 'Cliente EAR',
                clientPhone: '',
                status: 'ACCEPTED_BY_PROVIDER',
                expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
                acceptedAt: nowDate,
                checkoutUrl: params.checkoutUrl,
                stripeSessionId: params.stripeSessionId ?? null,
              },
            });
            return mapPrismaBookingRequest(created);
          }

          if (existing.providerId !== params.providerId) {
            throw new Error(`BOOKING_CONFLICT: Solicitud ${params.requestId} reasignada a otro proveedor.`);
          }

          const updated = await tx.bookingRequest.updateMany({
            where: {
              requestId: params.requestId,
              providerId: params.providerId,
              status: { in: ['PENDIENTE_PROVEEDOR', 'PENDING_PROVIDER'] },
            },
            data: {
              status: 'ACCEPTED_BY_PROVIDER',
              depositEur: safeDeposit,
              acceptedAt: nowDate,
              checkoutUrl: params.checkoutUrl,
              stripeSessionId: params.stripeSessionId ?? null,
            },
          });

          if (updated.count === 0) {
            throw new Error(
              `BOOKING_CONFLICT: La solicitud ${params.requestId} ya fue aceptada, rechazada o bloqueada.`
            );
          }

          const refreshed = await tx.bookingRequest.findUnique({
            where: { requestId: params.requestId },
          });
          if (!refreshed) {
            throw new Error(`BOOKING_CONFLICT: Solicitud ${params.requestId} no disponible tras reclamo.`);
          }
          return mapPrismaBookingRequest(refreshed);
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 5000,
          timeout: 10000,
        }
      );
    } catch (err) {
      if (isConcurrencyError(err)) {
        throw new Error(
          err instanceof Error && err.message.startsWith('BOOKING_CONFLICT')
            ? err.message
            : `BOOKING_CONFLICT: Colisión concurrente aceptando ${params.requestId}.`
        );
      }
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      } else {
        throw err;
      }
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    const existing = cache.data.bookingRequests.find((r) => r.requestId === params.requestId);
    if (existing) {
      if (existing.providerId !== params.providerId || existing.status !== 'PENDIENTE_PROVEEDOR') {
        throw new Error(
          `BOOKING_CONFLICT: La solicitud ${params.requestId} ya no está pendiente para este proveedor.`
        );
      }
    }
    const updated: PersistedBookingRequest = existing
      ? {
          ...existing,
          providerId: params.providerId,
          depositEur: safeDeposit,
          status: 'ACCEPTED_BY_PROVIDER',
          acceptedAt: nowIso,
          checkoutUrl: params.checkoutUrl,
          stripeSessionId: params.stripeSessionId ?? existing.stripeSessionId ?? null,
        }
      : {
          id: params.requestId,
          requestId: params.requestId,
          providerId: params.providerId,
          providerName: params.providerId,
          category: 'servicios',
          eventDate: nowIso.slice(0, 10),
          eventLocation: 'España',
          guests: 100,
          budgetEur: 350,
          depositEur: safeDeposit,
          clientName: 'Cliente EAR',
          clientPhone: '',
          status: 'ACCEPTED_BY_PROVIDER',
          createdAt: nowIso,
          expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
          acceptedAt: nowIso,
          checkoutUrl: params.checkoutUrl,
          stripeSessionId: params.stripeSessionId ?? null,
        };
    cache.data.bookingRequests = [
      updated,
      ...cache.data.bookingRequests.filter((r) => r.requestId !== params.requestId),
    ].slice(0, 200);
    await persistStoreToDisk();
    return updated;
  });
}

export async function markBookingRequestAccepted(params: {
  readonly requestId: string;
  readonly providerId: string;
  readonly depositEur: number;
  readonly checkoutUrl: string;
  readonly stripeSessionId?: string | null;
  readonly acceptedAt?: string;
}): Promise<PersistedBookingRequest> {
  const nowIso = params.acceptedAt ?? new Date().toISOString();
  const safeDeposit = Math.max(DEPOSITO_STRIPE_EUR, params.depositEur);

  if (canUsePrisma()) {
    try {
      const updated = await prisma.bookingRequest.update({
        where: { requestId: params.requestId },
        data: {
          providerId: params.providerId,
          depositEur: safeDeposit,
          status: 'ACCEPTED_BY_PROVIDER',
          acceptedAt: new Date(nowIso),
          checkoutUrl: params.checkoutUrl,
          stripeSessionId: params.stripeSessionId ?? null,
        },
      });
      return mapPrismaBookingRequest(updated);
    } catch (err) {
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      } else {
        throw err;
      }
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    const existing = cache.data.bookingRequests.find((r) => r.requestId === params.requestId);
    const updated: PersistedBookingRequest = existing
      ? {
          ...existing,
          providerId: params.providerId,
          depositEur: safeDeposit,
          status: 'ACCEPTED_BY_PROVIDER',
          acceptedAt: nowIso,
          checkoutUrl: params.checkoutUrl,
          stripeSessionId: params.stripeSessionId ?? existing.stripeSessionId ?? null,
        }
      : {
          id: params.requestId,
          requestId: params.requestId,
          providerId: params.providerId,
          providerName: params.providerId,
          category: 'servicios',
          eventDate: nowIso.slice(0, 10),
          eventLocation: 'España',
          guests: 100,
          budgetEur: 350,
          depositEur: safeDeposit,
          clientName: 'Cliente EAR',
          clientPhone: '',
          status: 'ACCEPTED_BY_PROVIDER',
          createdAt: nowIso,
          expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
          acceptedAt: nowIso,
          checkoutUrl: params.checkoutUrl,
          stripeSessionId: params.stripeSessionId ?? null,
        };

    cache.data.bookingRequests = [
      updated,
      ...cache.data.bookingRequests.filter((r) => r.requestId !== params.requestId),
    ].slice(0, 200);
    await persistStoreToDisk();
    return updated;
  });
}

export async function markBookingRequestRejected(params: {
  readonly requestId: string;
  readonly providerId: string;
  readonly fallbackProviderId?: string | null;
  readonly fallbackProviderName?: string | null;
  readonly excludeProviderIds?: readonly string[];
}): Promise<PersistedBookingRequest | null> {
  if (canUsePrisma()) {
    try {
      const txOut = await prisma.$transaction(
        async (tx) => {
          const existing = await tx.bookingRequest.findUnique({
            where: { requestId: params.requestId },
          });
          const nowDate = new Date();
          if (!existing) {
            const created = await tx.bookingRequest.create({
              data: {
                requestId: params.requestId,
                providerId: params.fallbackProviderId ?? params.providerId,
                providerName: params.fallbackProviderName ?? params.providerId,
                category: 'sonido',
                eventDate: nowDate.toISOString().slice(0, 10),
                eventLocation: 'España',
                guests: 100,
                budgetEur: 350,
                depositEur: DEPOSITO_STRIPE_EUR,
                clientName: 'Cliente EAR',
                clientPhone: '',
                status: params.fallbackProviderId ? 'PENDIENTE_PROVEEDOR' : 'REJECTED_BY_PROVIDER',
                expiresAt: new Date(Date.now() + B2B_SLA_MS),
                rejectedAt: nowDate,
                fallbackProviderId: params.fallbackProviderId ?? null,
                fallbackProviderName: params.fallbackProviderName ?? null,
                excludeProviderIds: params.excludeProviderIds
                  ? [...params.excludeProviderIds]
                  : [params.providerId],
              },
            });
            return mapPrismaBookingRequest(created);
          }

          if (
            existing.status === 'ACCEPTED_BY_PROVIDER' ||
            existing.status === 'FIANZA_STRIPE_LOCKED' ||
            existing.status === 'REJECTED_BY_PROVIDER' ||
            existing.status === 'EXPIRADO'
          ) {
            return mapPrismaBookingRequest(existing);
          }

          const updated = await tx.bookingRequest.update({
            where: { requestId: params.requestId },
            data: {
              providerId: params.fallbackProviderId ?? existing.providerId,
              providerName: params.fallbackProviderName ?? existing.providerName,
              status: params.fallbackProviderId ? 'PENDIENTE_PROVEEDOR' : 'REJECTED_BY_PROVIDER',
              rejectedAt: nowDate,
              expiresAt: params.fallbackProviderId
                ? new Date(Date.now() + B2B_SLA_MS)
                : existing.expiresAt,
              fallbackProviderId: params.fallbackProviderId ?? null,
              fallbackProviderName: params.fallbackProviderName ?? null,
              excludeProviderIds: params.excludeProviderIds
                ? [...params.excludeProviderIds]
                : Array.from(new Set([...(existing.excludeProviderIds ?? []), params.providerId])),
            },
          });
          return mapPrismaBookingRequest(updated);
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 5000,
          timeout: 10000,
        }
      );
      return txOut;
    } catch (err) {
      if (isDbConnectivityError(err)) {
        tripDbCircuit();
      } else {
        throw err;
      }
    }
  }

  return enqueueMutation(async () => {
    await loadStoreFromDisk();
    const existing = cache.data.bookingRequests.find((r) => r.requestId === params.requestId);
    const nowIso = new Date().toISOString();
    if (!existing) {
      const synthetic: PersistedBookingRequest = {
        id: params.requestId,
        requestId: params.requestId,
        providerId: params.fallbackProviderId ?? params.providerId,
        providerName: params.fallbackProviderName ?? params.providerId,
        category: 'sonido',
        eventDate: nowIso.slice(0, 10),
        eventLocation: 'España',
        guests: 100,
        budgetEur: 350,
        depositEur: DEPOSITO_STRIPE_EUR,
        clientName: 'Cliente EAR',
        clientPhone: '',
        status: params.fallbackProviderId ? 'PENDIENTE_PROVEEDOR' : 'REJECTED_BY_PROVIDER',
        createdAt: nowIso,
        expiresAt: new Date(Date.now() + B2B_SLA_MS).toISOString(),
        rejectedAt: nowIso,
        fallbackProviderId: params.fallbackProviderId ?? null,
        fallbackProviderName: params.fallbackProviderName ?? null,
        excludeProviderIds: params.excludeProviderIds ?? [params.providerId],
      };
      cache.data.bookingRequests = [synthetic, ...cache.data.bookingRequests].slice(0, 200);
      await persistStoreToDisk();
      return synthetic;
    }

    if (
      existing.status === 'ACCEPTED_BY_PROVIDER' ||
      existing.status === 'FIANZA_STRIPE_LOCKED' ||
      existing.status === 'REJECTED_BY_PROVIDER' ||
      existing.status === 'EXPIRADO'
    ) {
      return existing;
    }

    const updated: PersistedBookingRequest = {
      ...existing,
      providerId: params.fallbackProviderId ?? existing.providerId,
      providerName: params.fallbackProviderName ?? existing.providerName,
      status: params.fallbackProviderId ? 'PENDIENTE_PROVEEDOR' : 'REJECTED_BY_PROVIDER',
      rejectedAt: nowIso,
      expiresAt: params.fallbackProviderId
        ? new Date(Date.now() + B2B_SLA_MS).toISOString()
        : existing.expiresAt,
      fallbackProviderId: params.fallbackProviderId ?? null,
      fallbackProviderName: params.fallbackProviderName ?? null,
      excludeProviderIds:
        params.excludeProviderIds ??
        Array.from(new Set([...(existing.excludeProviderIds ?? []), params.providerId])),
    };

    cache.data.bookingRequests = [
      updated,
      ...cache.data.bookingRequests.filter((r) => r.requestId !== params.requestId),
    ].slice(0, 200);
    await persistStoreToDisk();
    return updated;
  });
}
