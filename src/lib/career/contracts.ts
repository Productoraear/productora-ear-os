/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · GESTOR DE CONTRATOS Y ESTADOS DE FIRMA (W53_T22 · Legal)
 * ════════════════════════════════════════════════════════════════════════════
 * Núcleo puro (sin I/O) del departamento Legal y Contratos. Reglas:
 *
 *   1. CONTRATOS ZOD FAIL-CLOSED (SEC-4): el boundary de mutación de estado se
 *      valida con schema estricto. Un payload que no casa se REJECTA.
 *   2. CLASES DISCOGRÁFICAS / EDITORIALES: `Contract.title` no persiste un tipo
 *      declarado, así que `classifyContractKind` deriva de forma DETERMINISTA
 *      una clase observable a partir del título (mismo patrón que el pipeline
 *      de release-pipeline.ts). Es clasificación informática transparente,
 *      nunca una opinión legal (JUR-1).
 *   3. ESTADOS DE FIRMA (CareerContractStatus): workflow explícito
 *      DRAFT → SENT → SIGNED → ACTIVE → CLOSED, con CANCELLED solo desde
 *      DRAFT/SENT (el estado más exigente: un contrato en vigor no se
 *      cancela sin proceso legal). Cero transiciones inventadas.
 *   4. CERO `any`, tipado derivado de Zod. Seguro para Server Components.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';

// ── Clasificación de tipo de contrato (derivada y observacional) ─────────────

export type CareerContractKind = 'RECORD' | 'PUBLISHING' | 'PERFORMANCE' | 'OTHER';

export const contractKindSchema = z.enum(['RECORD', 'PUBLISHING', 'PERFORMANCE', 'OTHER']);

/** Patrones deterministas de clasificación. Orden de precedencia documentado. */
const KIND_PATTERNS: Readonly<
  Record<Exclude<CareerContractKind, 'OTHER'>, readonly RegExp[]>
> = {
  RECORD: [
    /discogr\w*/i,
    /\brecord\b/i,
    /\bmaster\b/i,
    /fonogr\w*/i,
    /grabaci[oó]n/i,
    /licencia\s+de\s+grabaci[oó]n/i,
    /cesi[oó]n\s+de\s+derechos/i,
  ],
  PUBLISHING: [
    /editorial/i,
    /edici[oó]n\s+musical/i,
    /\bpublishing\b/i,
    /sincronizaci[oó]n/i,
    /\bsync\b/i,
    /derechos\s+de\s+autor/i,
  ],
  PERFORMANCE: [
    /actuaci[oó]n/i,
    /\bbolo\b/i,
    /\bgig\b/i,
    /concierto/i,
    /presentaci[oó]n/i,
    /showcase/i,
  ],
};

/**
 * Clase del contrato derivada del título. Determinista y documentada: primero
 * discográfico, luego editorial, luego actuación; sin coincidencia → OTHER.
 */
export function classifyContractKind(title: string): CareerContractKind {
  const normalized = title.trim();
  for (const kind of ['RECORD', 'PUBLISHING', 'PERFORMANCE'] as const) {
    if (KIND_PATTERNS[kind].some((pattern) => pattern.test(normalized))) return kind;
  }
  return 'OTHER';
}

export const CONTRACT_KIND_LABELS: Readonly<Record<CareerContractKind, string>> = {
  RECORD: 'Discográfico',
  PUBLISHING: 'Editorial',
  PERFORMANCE: 'Actuación',
  OTHER: 'Otro',
};

/** Tonos (tailwind) por clase. Cero emojis (INV-21). */
export const CONTRACT_KIND_TONE: Readonly<Record<CareerContractKind, string>> = {
  RECORD: 'border-[#ecb613]/30 bg-[#ecb613]/10 text-[#ecb613]',
  PUBLISHING: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  PERFORMANCE: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
  OTHER: 'border-white/10 bg-white/5 text-white/50',
};

// ── Estados de firma (espejo del enum CareerContractStatus) ──────────────────

export const CAREER_CONTRACT_STATUSES = [
  'DRAFT',
  'SENT',
  'SIGNED',
  'ACTIVE',
  'CLOSED',
  'CANCELLED',
] as const;

export type CareerContractStatus = (typeof CAREER_CONTRACT_STATUSES)[number];

export const contractStatusSchema = z.enum(CAREER_CONTRACT_STATUSES);

/** Orden canónico del ciclo de vida para la UI (CANCELLED aparte). */
export const CONTRACT_STATUS_FLOW: readonly CareerContractStatus[] = [
  'DRAFT',
  'SENT',
  'SIGNED',
  'ACTIVE',
  'CLOSED',
];

export function isKnownContractStatus(value: string): value is CareerContractStatus {
  return (CAREER_CONTRACT_STATUSES as readonly string[]).includes(value);
}

export const CONTRACT_STATUS_LABELS: Readonly<Record<CareerContractStatus, string>> = {
  DRAFT: 'Borrador',
  SENT: 'Enviado',
  SIGNED: 'Firmado',
  ACTIVE: 'Activo',
  CLOSED: 'Cerrado',
  CANCELLED: 'Cancelado',
};

export const CONTRACT_STATUS_TONE: Readonly<Record<CareerContractStatus, string>> = {
  DRAFT: 'border-white/10 bg-white/5 text-white/50',
  SENT: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  SIGNED: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
  ACTIVE: 'border-[#ecb613]/30 bg-[#ecb613]/10 text-[#ecb613]',
  CLOSED: 'border-white/10 bg-white/5 text-white/50',
  CANCELLED: 'border-red-500/30 bg-red-500/10 text-red-400',
};

/**
 * Máquina de estados explícita. CANCELLED solo desde DRAFT/SENT: cancelar un
 * contrato firmado o activo requiere proceso legal, no un clic (JUR-1).
 */
export const CONTRACT_TRANSITIONS: Readonly<
  Record<CareerContractStatus, readonly CareerContractStatus[]>
> = {
  DRAFT: ['SENT', 'CANCELLED'],
  SENT: ['SIGNED', 'CANCELLED'],
  SIGNED: ['ACTIVE', 'CLOSED'],
  ACTIVE: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

export function isTerminalContractStatus(status: CareerContractStatus): boolean {
  return status === 'CLOSED' || status === 'CANCELLED';
}

/** Estados alcanzables desde el estado actual (workflow del gestor de firma). */
export function nextAllowedStatuses(
  status: CareerContractStatus,
): readonly CareerContractStatus[] {
  return CONTRACT_TRANSITIONS[status];
}

/** ¿La transición actual → next está declarada en el workflow? (fail-closed). */
export function canTransitionContractStatus(
  current: CareerContractStatus,
  next: CareerContractStatus,
): boolean {
  return next !== current && CONTRACT_TRANSITIONS[current].includes(next);
}

// ── Boundary Zod de la mutación de estado (SEC-4, fail-closed) ───────────────

export const contractStatusUpdateSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    currentStatus: contractStatusSchema,
    nextStatus: contractStatusSchema,
  })
  .strict()
  .refine(
    (value) => canTransitionContractStatus(value.currentStatus, value.nextStatus),
    { message: 'TRANSITION_FORBIDDEN', path: ['nextStatus'] },
  );

export type ContractStatusUpdateInput = z.infer<typeof contractStatusUpdateSchema>;

// ── Resumen del departamento (agregación pura sobre filas reales) ────────────

export interface ContractsSummary {
  readonly total: number;
  /** Filas con estado reconocido del enum (las demás se cuentan aparte). */
  readonly known: number;
  readonly unknownStatuses: number;
  readonly signedCount: number;
  readonly pendingSignatureCount: number;
  readonly totalAmountCents: number;
  readonly signedAmountCents: number;
  readonly counts: Readonly<Record<CareerContractStatus, number>>;
  readonly amountsByStatus: Readonly<Record<CareerContractStatus, number>>;
}

const EMPTY_STATUS_COUNTS: Readonly<Record<CareerContractStatus, number>> = {
  DRAFT: 0,
  SENT: 0,
  SIGNED: 0,
  ACTIVE: 0,
  CLOSED: 0,
  CANCELLED: 0,
};

/**
 * Agrega filas reales de `Contract`. Un estado fuera del enum se cuenta en
 * `unknownStatuses` (AF-5): no se reasigna a otro estado para maquillar.
 */
export function summarizeContracts(
  rows: readonly { readonly status: string; readonly amountCents: number }[],
): ContractsSummary {
  const counts: Record<CareerContractStatus, number> = { ...EMPTY_STATUS_COUNTS };
  const amountsByStatus: Record<CareerContractStatus, number> = { ...EMPTY_STATUS_COUNTS };
  let total = 0;
  let known = 0;
  let unknownStatuses = 0;
  let signedCount = 0;
  let pendingSignatureCount = 0;
  let totalAmountCents = 0;
  let signedAmountCents = 0;

  for (const row of rows) {
    total += 1;
    if (!isKnownContractStatus(row.status)) {
      unknownStatuses += 1;
      continue;
    }
    known += 1;
    counts[row.status] += 1;
    amountsByStatus[row.status] += row.amountCents;
    totalAmountCents += row.amountCents;
    if (row.status === 'SIGNED' || row.status === 'ACTIVE' || row.status === 'CLOSED') {
      signedCount += 1;
      signedAmountCents += row.amountCents;
    }
    if (row.status === 'DRAFT' || row.status === 'SENT') pendingSignatureCount += 1;
  }

  return {
    total,
    known,
    unknownStatuses,
    signedCount,
    pendingSignatureCount,
    totalAmountCents,
    signedAmountCents,
    counts,
    amountsByStatus,
  };
}

