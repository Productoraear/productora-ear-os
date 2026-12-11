/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS v15 · CONTRATO DE CONSENTIMIENTO Y DSAR (SSOT v15 · 02-contracts)
 * ════════════════════════════════════════════════════════════════════════════
 * Reglas duras e inmutables del cumplimiento RGPD. Ninguna ruta de alta
 * (afiliados, proveedores, clientes, leads, artistas) puede persistir un
 * interesado sin pasar por aquí:
 *
 *   RGPD-1  Consentimiento DEMOSTRABLE (art. 7): toda concesión queda sellada
 *           con `policyId` + `policyVersion` + `policySha256` + `channel` +
 *           `grantedAt`. Idempotencia: N clics de «acepto» sobre la MISMA
 *           versión de la MISMA política ⇒ 1 fila
 *           (`UNIQUE(subjectRef, policyId, policyVersion)`, invariante
 *           verificable: ∀ N ⇒ 1 clave).
 *   RGPD-2  La retirada se MARCA, nunca se borra: `withdrawnAt` es un hecho que
 *           también hay que poder probar. `isConsentActive()` cierra el
 *           intervalo `[grantedAt, withdrawnAt)` sin excepciones.
 *   RGPD-3  DSAR (arts. 15-22): plazo legal SIEMPRE calculado
 *           (`resolveDsarDueAt`, art. 12.3 = 1 mes). Un DSAR sin `dueAt` es un
 *           DSAR perdido y no se puede emitir desde este contrato.
 *   RGPD-4  CERO PII directa (INV-14): el interesado se identifica por
 *           `subjectRef` (referencia OPACA: `User.id`, `affiliateCode`). Ni
 *           email ni teléfono entran en estas estructuras.
 *
 * Este módulo es PURO: sin I/O, sin variables de entorno, sin Prisma, sin red.
 * La persistencia vive en `prisma/schema.prisma` (`ConsentRecord`,
 * `DsarRequest`) y en `src/lib/rgpd/consent-store.ts` (puerto de escritura).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { z } from 'zod';

/** Sujeto del tratamiento (vocabulario cerrado). */
export const CONSENT_SUBJECT_TYPES = ['AFFILIATE', 'PROVIDER', 'CLIENT', 'LEAD', 'ARTIST'] as const;
export type ConsentSubjectType = (typeof CONSENT_SUBJECT_TYPES)[number];

/** Finalidades con registro de consentimiento propio. */
export const CONSENT_POLICY_IDS = ['privacy', 'marketing', 'cookies_analytics'] as const;
export type ConsentPolicyId = (typeof CONSENT_POLICY_IDS)[number];

/** Canales por los que se puede otorgar el consentimiento. */
export const CONSENT_CHANNELS = ['web_form', 'api', 'whatsapp', 'phone', 'paper'] as const;
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];

/** Bases jurídicas admitidas (art. 6 RGPD). */
export const LAWFUL_BASES = ['CONSENT', 'CONTRACT', 'LEGAL_OBLIGATION', 'LEGITIMATE_INTEREST'] as const;
export type LawfulBasis = (typeof LAWFUL_BASES)[number];

/** Tipos de DSAR (arts. 15-22 RGPD). */
export const DSAR_REQUEST_TYPES = [
  'ACCESS',
  'RECTIFICATION',
  'ERASURE',
  'PORTABILITY',
  'RESTRICTION',
  'OBJECTION',
] as const;
export type DsarRequestType = (typeof DSAR_REQUEST_TYPES)[number];

/** Estados de un DSAR. `RESOLVED`/`REJECTED` son terminales. */
export const DSAR_STATUSES = [
  'RECEIVED',
  'IDENTITY_PENDING',
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
] as const;
export type DsarStatus = (typeof DSAR_STATUSES)[number];

/**
 * Plazo legal de respuesta (art. 12.3 RGPD): un mes desde la recepción.
 * Se fija en 30 días de calendario por determinismo aritmético; la ampliación
 * de dos meses por complejidad (art. 12.3, párrafo 2) exige motivación expresa
 * y NO se aplica por defecto.
 */
export const DSAR_LEGAL_BUDGET_DAYS = 30 as const;

/** Días en milisegundos (una sola fuente: cero 86_400_000 dispersos). */
const MS_PER_DAY = 86_400_000;

/** Códigos de error del contrato (estables para mapear a HTTP). */
export type ConsentContractErrorCode =
  | 'CONSENT_INVALID_SUBJECT'
  | 'CONSENT_INVALID_SHA256'
  | 'CONSENT_TIMELINE_INCOHERENT'
  | 'DSAR_INVALID_DATES';

/** Error tipado del contrato (fail-closed). */
export class ConsentContractError extends Error {
  public readonly code: ConsentContractErrorCode;
  public readonly detail: Readonly<Record<string, string | number>>;

  constructor(
    code: ConsentContractErrorCode,
    message: string,
    detail: Readonly<Record<string, string | number>> = {},
  ) {
    super(message);
    this.name = 'ConsentContractError';
    this.code = code;
    this.detail = Object.freeze({ ...detail });
  }
}

const Sha256Schema = z.string().regex(/^[0-9a-f]{64}$/);
const SubjectRefSchema = z.string().min(1).max(191);
const IsoDateSchema = z.string().datetime();

/** Registro de consentimiento tal y como se persiste (`consent_records`). */
export const ConsentRecordSchema = z.object({
  subjectRef: SubjectRefSchema,
  subjectType: z.enum(CONSENT_SUBJECT_TYPES),
  policyId: z.enum(CONSENT_POLICY_IDS),
  policyVersion: z.string().min(1).max(40),
  policySha256: Sha256Schema,
  channel: z.enum(CONSENT_CHANNELS),
  sourceUrl: z.string().url().max(2048).optional(),
  source: z.enum(['live', 'static']).default('live'),
  grantedAt: IsoDateSchema,
  withdrawnAt: IsoDateSchema.optional(),
  lawfulBasis: z.enum(LAWFUL_BASES).default('CONSENT'),
});
export type ConsentRecordInput = z.input<typeof ConsentRecordSchema>;
export type ConsentRecordParsed = z.output<typeof ConsentRecordSchema>;

/** Canales admitidos para un DSAR (email sí: es el canal natural del art. 12). */
export const DSAR_CHANNELS = ['web_form', 'api', 'email', 'whatsapp', 'phone'] as const;
export type DsarChannel = (typeof DSAR_CHANNELS)[number];

/** Solicitud DSAR tal y como se persiste (`dsar_requests`). */
export const DsarRequestSchema = z.object({
  subjectRef: SubjectRefSchema,
  requestType: z.enum(DSAR_REQUEST_TYPES),
  channel: z.enum(DSAR_CHANNELS),
  status: z.enum(DSAR_STATUSES).default('RECEIVED'),
  // Texto YA redactado de PII (`redactPii()`) antes de escribir nada.
  detailRedacted: z.string().max(20_000).optional(),
  receivedAt: IsoDateSchema,
  // `dueAt` NO tiene `default`: se deriva con `resolveDsarDueAt` (RGPD-3).
  dueAt: IsoDateSchema,
  resolvedAt: IsoDateSchema.optional(),
  evidenceSha256: Sha256Schema.optional(),
  source: z.enum(['live', 'static']).default('live'),
});
export type DsarRequestInput = z.input<typeof DsarRequestSchema>;
export type DsarRequestParsed = z.output<typeof DsarRequestSchema>;

/**
 * Valida una concesión de consentimiento y devuelve el registro normalizado.
 * Fail-closed: cualquier incoherencia lanza `ConsentContractError`.
 */
export function assertConsentRecord(input: ConsentRecordInput): ConsentRecordParsed {
  const parsed = ConsentRecordSchema.safeParse(input);
  if (!parsed.success) {
    throw new ConsentContractError(
      'CONSENT_INVALID_SHA256',
      'Registro de consentimiento inválido.',
      {
        issues: parsed.error.issues
          .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
          .join(' | '),
      },
    );
  }
  const record = parsed.data;
  if (record.withdrawnAt !== undefined && Date.parse(record.withdrawnAt) < Date.parse(record.grantedAt)) {
    throw new ConsentContractError(
      'CONSENT_TIMELINE_INCOHERENT',
      'La retirada no puede ser anterior a la concesión.',
      { grantedAt: record.grantedAt, withdrawnAt: record.withdrawnAt },
    );
  }
  return record;
}

/**
 * Clave de idempotencia de un consentimiento: la MISMA clave que la restricción
 * `UNIQUE(subjectRef, policyId, policyVersion)` del motor. N pulsaciones de
 * «acepto» sobre la misma versión producen N veces la misma clave ⇒ 1 fila
 * (invariante `PBT-8a`).
 */
export function resolveConsentIdempotencyKey(options: {
  readonly subjectRef: string;
  readonly policyId: ConsentPolicyId;
  readonly policyVersion: string;
}): string {
  return [options.subjectRef, options.policyId, options.policyVersion].join('::');
}

/**
 * ¿Está el consentimiento VIVO en el instante consultado? Cierra el intervalo
 * `[grantedAt, withdrawnAt)`: la retirada surte efecto en el mismo milisegundo
 * en que se marca (RGPD-2), nunca «un día después».
 */
export function isConsentActive(
  record: { readonly grantedAt: string; readonly withdrawnAt?: string | null },
  atIso: string,
): boolean {
  const at = Date.parse(atIso);
  const grantedAt = Date.parse(record.grantedAt);
  if (!Number.isFinite(at) || !Number.isFinite(grantedAt)) return false;
  if (at < grantedAt) return false;
  if (record.withdrawnAt === undefined || record.withdrawnAt === null) return true;
  const withdrawnAt = Date.parse(record.withdrawnAt);
  if (!Number.isFinite(withdrawnAt)) return false;
  return at < withdrawnAt;
}

/**
 * Fecha límite legal de un DSAR (art. 12.3 RGPD): `receivedAt + 30 días`.
 * Determinista al milisegundo y calculada por aritmética entera sobre epoch
 * (cero sumas de meses con zona horaria, cero `Date.setMonth`).
 */
export function resolveDsarDueAt(receivedAtIso: string): string {
  const receivedAt = Date.parse(receivedAtIso);
  if (!Number.isFinite(receivedAt)) {
    throw new ConsentContractError('DSAR_INVALID_DATES', 'Fecha de recepción ilegible.', {
      receivedAt: receivedAtIso,
    });
  }
  return new Date(receivedAt + DSAR_LEGAL_BUDGET_DAYS * MS_PER_DAY).toISOString();
}

/**
 * ¿Está vencido el plazo? Un DSAR `RESOLVED`/`REJECTED` nunca está vencido:
 * el plazo se detiene cuando hay resolución, no cuando pasa el tiempo.
 */
export function isDsarOverdue(
  request: { readonly status: DsarStatus; readonly dueAt: string; readonly resolvedAt?: string | null },
  atIso: string,
): boolean {
  if (request.status === 'RESOLVED' || request.status === 'REJECTED') return false;
  const at = Date.parse(atIso);
  const dueAt = Date.parse(request.dueAt);
  if (!Number.isFinite(at) || !Number.isFinite(dueAt)) return false;
  return at > dueAt;
}

/** Valida una solicitud DSAR y devuelve la estructura normalizada. */
export function assertDsarRequest(input: DsarRequestInput): DsarRequestParsed {
  const parsed = DsarRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new ConsentContractError('DSAR_INVALID_DATES', 'Solicitud DSAR inválida.', {
      issues: parsed.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join(' | '),
    });
  }
  const request = parsed.data;
  if (Date.parse(request.dueAt) <= Date.parse(request.receivedAt)) {
    throw new ConsentContractError('DSAR_INVALID_DATES', 'dueAt debe ser posterior a receivedAt.', {
      receivedAt: request.receivedAt,
      dueAt: request.dueAt,
    });
  }
  if (request.resolvedAt !== undefined && Date.parse(request.resolvedAt) < Date.parse(request.receivedAt)) {
    throw new ConsentContractError('DSAR_INVALID_DATES', 'resolvedAt no puede preceder a receivedAt.', {
      receivedAt: request.receivedAt,
      resolvedAt: request.resolvedAt,
    });
  }
  return request;
}

/**
 * Construye la solicitud DSAR completa a partir de lo que aporta el interesado:
 * `dueAt` SIEMPRE derivado (imposible emitir un DSAR sin plazo, RGPD-3).
 */
export function buildDsarRequest(input: {
  readonly subjectRef: string;
  readonly requestType: DsarRequestType;
  readonly channel: DsarChannel;
  readonly detailRedacted?: string;
  readonly receivedAt: string;
}): DsarRequestParsed {
  return assertDsarRequest({ ...input, dueAt: resolveDsarDueAt(input.receivedAt) });
}

