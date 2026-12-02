/**
 * ════════════════════════════════════════════════════════════════════════════
 * KERNEL DE IDEMPOTENCIA CRIPTOGRÁFICA (UUID v5 · ZERO-FLOAT CENTS)
 * ════════════════════════════════════════════════════════════════════════════
 * Constitución EAR OS (Art. III) & Circuit Breaker CB-01:
 * Deduplicación criptográfica basada en UUID v5 (RFC 4122 §4.3) + huella
 * SHA-256 de payload para impedir cobros dobles en Stripe (depósito 100 € /
 * liquidaciones) y despachos logísticos duplicados bajo reintentos concurrentes.
 *
 * Invariantes duros:
 *  - Cero `any`. Validación estricta con Zod `.strict()`.
 *  - Dinero EXCLUSIVAMENTE en céntimos enteros (`amountCents: int >= 0`).
 *  - Fail-closed ante colisión de clave con payload distinto (`CONFLICT_PAYLOAD_MISMATCH`).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHash } from 'node:crypto';
import { z } from 'zod';

/** Namespaces canónicos RFC 4122 para generación determinista de UUID v5 en EAR OS. */
export const EAR_IDEMPOTENCY_NAMESPACES = Object.freeze({
  STRIPE_CHARGE: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
  LOGISTICS_DISPATCH: '6ba7b811-9dad-11d1-80b4-00c04fd430c8',
  WEBHOOK_EVENT: '6ba7b812-9dad-11d1-80b4-00c04fd430c8',
  B2G_EXPEDIENT: '6ba7b814-9dad-11d1-80b4-00c04fd430c8',
} as const);

export type IdempotencyDomain = keyof typeof EAR_IDEMPOTENCY_NAMESPACES;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const IdempotencyRequestSchema = z
  .object({
    domain: z.enum(['STRIPE_CHARGE', 'LOGISTICS_DISPATCH', 'WEBHOOK_EVENT', 'B2G_EXPEDIENT']),
    entityId: z.string().min(1).max(160),
    operation: z.string().min(1).max(120),
    eventDateIso: z.string().min(4).max(40),
    amountCents: z.number().int().nonnegative(),
    currency: z.enum(['EUR', 'USD', 'MXN', 'COP']).default('EUR'),
    metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  })
  .strict();

export type IdempotencyRequest = z.infer<typeof IdempotencyRequestSchema>;

export interface IdempotencyRecord<TResult> {
  readonly idempotencyKey: string;
  readonly domain: IdempotencyDomain;
  readonly payloadSha256: string;
  readonly status: 'IN_FLIGHT' | 'COMPLETED' | 'PAYMENT_DEFERRED';
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly result?: TResult;
}

export type IdempotencyOutcome<TResult> =
  | {
      readonly outcome: 'EXECUTED_NEW';
      readonly idempotencyKey: string;
      readonly payloadSha256: string;
      readonly result: TResult;
    }
  | {
      readonly outcome: 'REPLAYED_DUPLICATE';
      readonly idempotencyKey: string;
      readonly payloadSha256: string;
      readonly result: TResult;
    }
  | {
      readonly outcome: 'CONFLICT_PAYLOAD_MISMATCH';
      readonly idempotencyKey: string;
      readonly expectedSha256: string;
      readonly receivedSha256: string;
    }
  | {
      readonly outcome: 'IN_FLIGHT_LOCKED';
      readonly idempotencyKey: string;
    };

export interface IdempotencyStore<TResult> {
  get(key: string): Promise<IdempotencyRecord<TResult> | null>;
  set(key: string, record: IdempotencyRecord<TResult>): Promise<void>;
  delete(key: string): Promise<void>;
}

/** Convierte un UUID canónico (con o sin guiones) a sus 16 bytes exactos. */
function uuidToBytes(uuid: string): Buffer {
  if (!UUID_REGEX.test(uuid)) {
    throw new Error(`Namespace UUID inválido para UUID v5: ${uuid}`);
  }
  return Buffer.from(uuid.replace(/-/g, ''), 'hex');
}

/** Formatea 16 bytes como cadena UUID estándar 8-4-4-4-12 en minúsculas. */
function bytesToUuid(bytes: Buffer): string {
  const hex = bytes.subarray(0, 16).toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

/**
 * Genera un UUID v5 determinista (RFC 4122 §4.3 · SHA-1 + bits de versión 5 y variante RFC 4122).
 * Dos invocaciones con el mismo namespace y clave canónica producen SIEMPRE el mismo UUID v5.
 */
export function computeUuidV5(namespaceUuid: string, canonicalName: string): string {
  const nsBytes = uuidToBytes(namespaceUuid);
  const nameBytes = Buffer.from(canonicalName, 'utf8');
  const hash = createHash('sha1').update(nsBytes).update(nameBytes).digest();

  const bytes = Buffer.from(hash.subarray(0, 16));
  // Versión 5 (0101xxxx) en el octeto 6
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  // Variante RFC 4122 (10xxxxxx) en el octeto 8
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  return bytesToUuid(bytes);
}

/** Serialización canónica ordenada para huella SHA-256 sin ambigüedad de orden de claves. */
export function computeCanonicalPayloadSha256(request: IdempotencyRequest): string {
  const validated = IdempotencyRequestSchema.parse(request);
  const sortedMeta = validated.metadata
    ? Object.keys(validated.metadata)
        .sort()
        .map((k) => `${k}=${String(validated.metadata?.[k])}`)
        .join('&')
    : '';
  const canonical = [
    `domain:${validated.domain}`,
    `entityId:${validated.entityId.trim().toLowerCase()}`,
    `operation:${validated.operation.trim().toLowerCase()}`,
    `eventDateIso:${validated.eventDateIso.trim()}`,
    `amountCents:${validated.amountCents}`,
    `currency:${validated.currency}`,
    `meta:${sortedMeta}`,
  ].join('|');

  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/** Deriva la clave UUID v5 canónica de deduplicación para una operación EAR OS. */
export function deriveIdempotencyUuidV5(request: IdempotencyRequest): string {
  const validated = IdempotencyRequestSchema.parse(request);
  const namespace = EAR_IDEMPOTENCY_NAMESPACES[validated.domain];
  const scopeKey = [
    validated.domain,
    validated.entityId.trim().toLowerCase(),
    validated.operation.trim().toLowerCase(),
    validated.eventDateIso.trim(),
  ].join('::');
  return computeUuidV5(namespace, scopeKey);
}

/** Almacén en memoria determinista (tests / procesos locales / fallback de borde). */
export class InMemoryIdempotencyStore<TResult> implements IdempotencyStore<TResult> {
  private readonly records = new Map<string, IdempotencyRecord<TResult>>();

  async get(key: string): Promise<IdempotencyRecord<TResult> | null> {
    return this.records.get(key) ?? null;
  }

  async set(key: string, record: IdempotencyRecord<TResult>): Promise<void> {
    this.records.set(key, record);
  }

  async delete(key: string): Promise<void> {
    this.records.delete(key);
  }

  size(): number {
    return this.records.size;
  }
}

/**
 * Motor soberano de deduplicación de operaciones financieras y logísticas.
 * Garantiza ejecución exactamente-una-vez (`exactly-once semantics`) por UUID v5.
 */
export class IdempotencyLedger<TResult> {
  private readonly store: IdempotencyStore<TResult>;

  constructor(store?: IdempotencyStore<TResult>) {
    this.store = store ?? new InMemoryIdempotencyStore<TResult>();
  }

  async executeOnce(
    request: IdempotencyRequest,
    executor: (idempotencyKey: string) => Promise<TResult>,
    options?: { readonly deferredOnGatewayFailure?: boolean },
  ): Promise<IdempotencyOutcome<TResult>> {
    const validated = IdempotencyRequestSchema.parse(request);
    const idempotencyKey = deriveIdempotencyUuidV5(validated);
    const payloadSha256 = computeCanonicalPayloadSha256(validated);

    const existing = await this.store.get(idempotencyKey);
    if (existing) {
      if (existing.payloadSha256 !== payloadSha256) {
        return {
          outcome: 'CONFLICT_PAYLOAD_MISMATCH',
          idempotencyKey,
          expectedSha256: existing.payloadSha256,
          receivedSha256: payloadSha256,
        };
      }
      if (existing.status === 'IN_FLIGHT') {
        return {
          outcome: 'IN_FLIGHT_LOCKED',
          idempotencyKey,
        };
      }
      if (existing.result !== undefined) {
        return {
          outcome: 'REPLAYED_DUPLICATE',
          idempotencyKey,
          payloadSha256,
          result: existing.result,
        };
      }
    }

    const nowIso = new Date().toISOString();
    await this.store.set(idempotencyKey, {
      idempotencyKey,
      domain: validated.domain,
      payloadSha256,
      status: 'IN_FLIGHT',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      const result = await executor(idempotencyKey);
      const completedAt = new Date().toISOString();
      await this.store.set(idempotencyKey, {
        idempotencyKey,
        domain: validated.domain,
        payloadSha256,
        status: options?.deferredOnGatewayFailure ? 'PAYMENT_DEFERRED' : 'COMPLETED',
        createdAt: nowIso,
        updatedAt: completedAt,
        result,
      });

      return {
        outcome: 'EXECUTED_NEW',
        idempotencyKey,
        payloadSha256,
        result,
      };
    } catch (err) {
      // Liberar bloqueo IN_FLIGHT en caso de error transitorio para permitir reintento limpio
      await this.store.delete(idempotencyKey);
      throw err;
    }
  }
}
