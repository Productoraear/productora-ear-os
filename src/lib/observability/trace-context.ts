/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · TRACE PROPAGATION W3C + LEDGER DE AUDITORÍA SIN PII — P-07
 * ════════════════════════════════════════════════════════════════════════════
 * Problema que resuelve: hoy un lead entra por n8n, se cobra en Stripe y se
 * consulta el ledger por MCP sin ningún identificador común. Cuando un cliente
 * reclama «pagué y no veo mi reserva», correlacionar las tres trazas es
 * arqueología manual. Y no existe un rastro append-only de decisiones con
 * autonomía declarada.
 *
 * Contrato:
 *   1. `traceparent` W3C (Trace Context): versión `00`, 32 hex de trace-id,
 *      16 hex de parent-id, flags. Se PROPAGA en cada llamada saliente a n8n,
 *      Stripe y MCP.
 *   2. `AuditEvent`: registro APPEND-ONLY encadenado por SHA-256. No guarda
 *      datos personales: solo `payloadSha256`. El payload NUNCA se persiste.
 *   3. `ESCALATE_HITL`: si la autonomía declarada supera el 90 %, el evento se
 *      marca para revisión humana. Prohibición del 100% (AGENTS.md §2).
 *
 * Módulo de SERVIDOR (`node:crypto`): prohibido en `"use client"` (INV-07).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHash, randomBytes } from 'node:crypto';

/** Cabecera estándar W3C. */
export const TRACEPARENT_HEADER = 'traceparent' as const;
/** Cabecera de estado de traza (vendor-neutral, opcional). */
export const TRACESTATE_HEADER = 'tracestate' as const;

/** Versión del formato W3C soportada. Solo `00`. */
export const TRACEPARENT_VERSION = '00' as const;
/** Flag de muestreo: `01` = sampled. */
export const TRACEPARENT_FLAG_SAMPLED = '01' as const;

/** Techo de autonomía sin HITL (AGENTS.md §2 · prohibición del 100%). */
export const MAX_AUTONOMY_WITHOUT_HITL = 90;

/** Trace-id / span-id todo-cero: prohibidos por el RFC, nunca válidos. */
const ZERO_TRACE_ID = '0'.repeat(32);
const ZERO_SPAN_ID = '0'.repeat(16);
const TRACEPARENT_RE = /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;

/** Contexto de traza ya validado. */
export interface TraceContext {
  readonly traceId: string;
  readonly parentId: string;
  readonly flags: string;
}

/** Destinos que DEBEN recibir `traceparent` (P-07). */
export const TRACE_PROPAGATION_TARGETS = ['n8n', 'stripe', 'mcp'] as const;
export type TracePropagationTarget = (typeof TRACE_PROPAGATION_TARGETS)[number];

/** Genera un trace-id (16 bytes) y un span-id (8 bytes) criptográficos. */
export function newTraceContext(options?: { readonly sampled?: boolean }): TraceContext {
  let parentId = randomBytes(8).toString('hex');
  while (parentId === ZERO_SPAN_ID) parentId = randomBytes(8).toString('hex');
  return {
    traceId: randomBytes(16).toString('hex'),
    parentId,
    flags: options?.sampled === false ? '00' : TRACEPARENT_FLAG_SAMPLED,
  };
}

/** Serializa a la cabecera `traceparent` (RFC: `00-<trace>-<span>-<flags>`). */
export function formatTraceparent(context: TraceContext): string {
  return `${TRACEPARENT_VERSION}-${context.traceId}-${context.parentId}-${context.flags}`;
}

/**
 * Parsea y valida un `traceparent` entrante. Un valor malformado, con versión
 * no soportada o con ids todo-cero se RECHAZA (`null`): se genera uno nuevo en
 * lugar de arrastrar basura por todo el sistema.
 */
export function parseTraceparent(raw: string | null | undefined): TraceContext | null {
  if (typeof raw !== 'string') return null;
  const match = TRACEPARENT_RE.exec(raw.trim().toLowerCase());
  if (match === null) return null;
  const [, version, traceId, parentId, flags] = match;
  if (version !== TRACEPARENT_VERSION) return null;
  if (traceId === ZERO_TRACE_ID || parentId === ZERO_SPAN_ID) return null;
  return { traceId, parentId, flags };
}

/** Continúa una traza entrante (nuevo span, mismo trace-id) o abre una nueva. */
export function continueOrStartTrace(request: Request): TraceContext {
  const incoming = parseTraceparent(request.headers.get(TRACEPARENT_HEADER));
  const fresh = newTraceContext();
  if (incoming === null) return fresh;
  return { traceId: incoming.traceId, parentId: fresh.parentId, flags: incoming.flags };
}

/** Cabeceras salientes que propagan la traza a n8n / Stripe / MCP. */
export function traceHeaders(context: TraceContext): Readonly<Record<string, string>> {
  return { [TRACEPARENT_HEADER]: formatTraceparent(context) };
}


/* ──────────────────────────────────────────────────────────────────────────── */
/* Ledger de auditoría append-only sin PII                                     */
/* ──────────────────────────────────────────────────────────────────────────── */

/** Decisión registrada en el ledger. */
export type AuditDecision = 'ALLOW' | 'DENY' | 'ESCALATE_HITL';

/** Evento de auditoría. Solo hashes: cero PII (INV-14). */
export interface AuditEvent {
  readonly seq: number;
  readonly decidedAt: string;
  readonly target: TracePropagationTarget | 'internal';
  readonly action: string;
  readonly decision: AuditDecision;
  /** Autonomía declarada del flujo (%). */
  readonly autonomyPct: number;
  /** SHA-256 del payload. El payload NUNCA se guarda. */
  readonly payloadSha256: string;
  readonly traceId: string;
  readonly spanId: string;
  /** Hash del evento anterior: cadena tamper-evident. */
  readonly previousHash: string;
  readonly eventHash: string;
}

/** Semilla de la cadena (64 ceros). */
export const AUDIT_GENESIS_HASH = '0'.repeat(64);

/**
 * Decide si un flujo requiere revisión humana. Regla dura del CEO: por encima
 * del 90 % de autonomía SIEMPRE hay un humano en el bucle (§2 · prohibición del
 * 100 %). Nunca se devuelve `ALLOW` por encima del techo.
 */
export function decideAuditOutcome(options: {
  readonly autonomyPct: number;
  readonly blocked?: boolean;
}): AuditDecision {
  if (options.blocked === true) return 'DENY';
  if (!Number.isFinite(options.autonomyPct) || options.autonomyPct > MAX_AUTONOMY_WITHOUT_HITL) {
    return 'ESCALATE_HITL';
  }
  return 'ALLOW';
}

/** SHA-256 hex de una cadena UTF-8. */
export function sha256HexLocal(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/** JSON con claves ordenadas: dos payloads iguales dan el mismo hash. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(',')}}`;
}


/**
 * Hash del evento. Se calcula sobre los campos canónicos EXCLUYENDO `eventHash`
 * (no puede firmarse a sí mismo) e incluyendo `previousHash` (encadenado).
 */
function computeEventHash(event: Omit<AuditEvent, 'eventHash'>): string {
  return sha256HexLocal(
    [
      String(event.seq),
      event.decidedAt,
      event.target,
      event.action,
      event.decision,
      String(event.autonomyPct),
      event.payloadSha256,
      event.traceId,
      event.spanId,
      event.previousHash,
    ].join('|'),
  );
}

/**
 * Crea un evento de auditoría encadenado. No toca ninguna base de datos: es
 * puro y determinista, de modo que la ruta decide dónde persistirlo.
 *
 * `payload` se reduce a su SHA-256 canónico: ni email, ni teléfono, ni nombre
 * llegan a esta función más allá del hash (INV-14).
 */
export function createAuditEvent(options: {
  readonly seq: number;
  readonly target: TracePropagationTarget | 'internal';
  readonly action: string;
  readonly autonomyPct: number;
  readonly payload: unknown;
  readonly trace: TraceContext;
  readonly previousHash?: string;
  readonly decidedAt?: string;
  readonly blocked?: boolean;
}): AuditEvent {
  const decidedAt = options.decidedAt ?? new Date().toISOString();
  const payloadSha256 = sha256HexLocal(
    typeof options.payload === 'string' ? options.payload : canonicalJson(options.payload),
  );
  const base: Omit<AuditEvent, 'eventHash'> = {
    seq: options.seq,
    decidedAt,
    target: options.target,
    action: options.action,
    decision: decideAuditOutcome({ autonomyPct: options.autonomyPct, blocked: options.blocked }),
    autonomyPct: options.autonomyPct,
    payloadSha256,
    traceId: options.trace.traceId,
    spanId: options.trace.parentId,
    previousHash: options.previousHash ?? AUDIT_GENESIS_HASH,
  };
  return { ...base, eventHash: computeEventHash(base) };
}

/**
 * Verifica la integridad de una cadena de eventos. Devuelve el índice de la
 * primera ruptura y el motivo: un ledger sin verificación es un adorno.
 */
export function verifyAuditChain(events: readonly AuditEvent[]): {
  readonly intact: boolean;
  readonly brokenAtIndex: number | null;
  readonly reason: string | null;
} {
  let expectedPrev = AUDIT_GENESIS_HASH;
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index];
    if (event.previousHash !== expectedPrev) {
      return {
        intact: false,
        brokenAtIndex: index,
        reason: `Enlace roto en seq=${event.seq}: previousHash no encadena.`,
      };
    }
    if (computeEventHash(event) !== event.eventHash) {
      return {
        intact: false,
        brokenAtIndex: index,
        reason: `Hash inválido en seq=${event.seq}: el evento fue manipulado.`,
      };
    }
    expectedPrev = event.eventHash;
  }
  return { intact: true, brokenAtIndex: null, reason: null };
}
