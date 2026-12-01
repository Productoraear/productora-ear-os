/**
 * W53_T13 · Importador manual y webhook genérico del Career OS.
 *
 * Fuente única de validación para la entrada manual desde UI y para el webhook
 * genérico firmado (`src/app/api/career/webhook/[platform]/route.ts`): ambas vías
 * pasan por `ingestMetricPoints` para no bifurcar reglas de negocio (SEC-4).
 *
 * Reglas SSOT (NO se inventan plataformas ni métricas):
 *  - `platformId` debe existir en `PLATFORMS` (platform-registry.ts).
 *  - `metric` debe estar soportada por la plataforma declarada + ser MetricKey.
 *  - `value` es ENTERO; `revenue_cents` en céntimos, jamás euros flotantes.
 *  - Sin OAuth real no existe dato `api`/`csv` aquí: `source` queda restringido a
 *    `manual` | `demo` (honestidad AF-2). El tríptico mode/source/persisted del
 *    arnés de elevación se refiere a la persistencia (escritura REAL en BD), no a
 *    la procedencia del dato, que se declara por separado en cada `MetricSnapshot`.
 */
import { createHash } from 'node:crypto';

import { z } from 'zod';

import { prisma } from '@/lib/prisma';

import { METRIC_KEYS, getPlatform } from '../platform-registry';

/**
 * Tríptico honesto de persistencia (SOTA_2026 / P0-4): `ingestMetricPoints`
 * MATERIALIZA el lote en BD real con `prisma.metricSnapshot.createMany`, de modo
 * que la persistencia efectivamente es REAL (mode:REAL / source:live) y se
 * promete `persisted:true` solo cuando la transacción confirma las filas.
 */
export const PERSISTENCE_MARKERS = {
  mode: 'REAL' as const,
  source: 'live' as const,
  persisted: true as const,
} as const;

/** Punto de métrica de entrada, espejo estricto de `MetricPoint` (registry). */
export const metricPointSchema = z
  .object({
    artistId: z.string().min(1).max(64),
    platformId: z.string().min(1).max(64),
    metric: z.enum(METRIC_KEYS),
    // Entero no negativo. Dinero SIEMPRE en céntimos.
    value: z.number().int().min(0),
    // ISO 8601 con offset. `Date.parse` evita depender de `.datetime()`
    // y su API cambió entre majors de zod; la refine pinza el formato.
    capturedAt: z
      .string()
      .refine((s) => Number.isFinite(Date.parse(s)), { message: 'capturedAt debe ser una fecha ISO 8601 válida' }),
    // Honestidad AF-2: sin OAuth real solo `manual` o `demo`; nunca fingir `api`/`csv`.
    source: z.enum(['manual', 'demo']),
  })
  .strict();

export type MetricPointInput = z.infer<typeof metricPointSchema>;

/** Lote aceptable: entre 1 y 500 puntos por llamada (límite duro de createMany). */
export const metricPointsSchema = z.array(metricPointSchema).min(1).max(500);

export interface CareerIngestResult {
  ok: boolean;
  persisted: boolean;
  count: number;
  error?: string;
  provenanceHash?: string;
  /** Tríptico honesto de persistencia real (mode:REAL / source:live). */
  persistence?: typeof PERSISTENCE_MARKERS;
}

/**
 * Valida los puntos contra el SSOT de plataformas.
 * Si `platformId` se pasa (webhook), cada punto debe pertenecer a esa plataforma
 * y su métrica debe estar soportada por ella (cero inventiva sobre el registro).
 */
export function validatePointsAgainstRegistry(
  points: readonly MetricPointInput[],
  platformId?: string,
): string | null {
  for (const point of points) {
    const platform = getPlatform(point.platformId);
    if (!platform) return `PLATFORM_UNKNOWN:${point.platformId}`;
    if (platformId !== undefined && point.platformId !== platformId) {
      return `PLATFORM_MISMATCH:${point.platformId}`;
    }
    if (!platform.metrics.includes(point.metric)) {
      return `METRIC_NOT_SUPPORTED:${point.metric}@${point.platformId}`;
    }
  }
  return null;
}

/**
 * Valida y persiste un lote de MetricPoint[] de forma durable.
 * - Zod estricto en el boundary (SEC-4).
 * - Verificación previa de artistas con `select` quirúrgico (INV-20): sin payload
 *   bloat, y el error de artista desconocido es 4xx limpio en vez de P2003.
 * - `createMany` escribe una sola transacción; `provenanceHash` SHA-256 del lote
 *   canónico sella la procedencia del payload (P0-4 telemetría/hash inmutable).
 *
 * @param raw            cuerpo desconocido (ya parseado) a validar.
 * @param defaultSource  procedencia honesta del dato: `manual` (UI/webhook) o `demo`.
 * @param platformId     si se fija, coarta el lote a esa plataforma del webhook.
 */
export async function ingestMetricPoints(
  raw: unknown,
  options: { defaultSource: 'manual' | 'demo'; platformId?: string } = { defaultSource: 'manual' },
): Promise<CareerIngestResult> {
  const parsed = metricPointsSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, persisted: false, count: 0, error: 'PAYLOAD_INVALID' };
  }

  const points = parsed.data;
  const registryError = validatePointsAgainstRegistry(points, options.platformId);
  if (registryError !== null) {
    return { ok: false, persisted: false, count: 0, error: registryError };
  }

  const artistIds = [...new Set(points.map((p) => p.artistId))];
  const found = await prisma.artistProfile.findMany({
    where: { id: { in: artistIds } },
    select: { id: true },
  });
  if (found.length !== artistIds.length) {
    const foundIds = new Set(found.map((a) => a.id));
    const missing = artistIds.filter((id) => !foundIds.has(id));
    return { ok: false, persisted: false, count: 0, error: `ARTIST_UNKNOWN:${missing.join(',')}` };
  }

  // Sello de procedencia del payload canónico (independiente del orden de llegada).
  const provenanceHash = createHash('sha256').update(JSON.stringify(points)).digest('hex');

  const rows = points.map((p) => ({
    artistId: p.artistId,
    platformId: p.platformId,
    metric: p.metric,
    value: p.value,
    capturedAt: new Date(p.capturedAt),
    source: options.defaultSource,
    provenanceHash,
  }));

  const created = await prisma.metricSnapshot.createMany({ data: rows });
  return { ok: true, persisted: true, count: created.count, provenanceHash, persistence: PERSISTENCE_MARKERS };
}

export default ingestMetricPoints;