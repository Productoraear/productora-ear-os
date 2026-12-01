/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · PIPELINE DE DISTRIBUCIÓN (W53_T19 Distribución)
 * ════════════════════════════════════════════════════════════════════════════
 * Núcleo puro (sin I/O) del departamento de Distribución. El modelo físico
 * `Release` no persiste un avance de entrega DSP, así que este módulo NO inventa
 * un estado de distribución: deriva de forma determinista cuán "lista para
 * distribuir" está cada release a partir de sus atributos reales (UPC, tracks,
 * duración y fecha de estreno). Reglas:
 *
 *   1. READINESS HONESTO (AF-5): verifica compuertas observables del release.
 *      Un campo ausente (UPC sin asignar, release sin fecha) se declara como
 *      pendiente — jamás se asume resuelto.
 *   2. CONTRATO ZOD FAIL-CLOSED (SEC-4): `releaseReadinessInputSchema` valida la
 *      entrada; lo que no casa se rechaza.
 *   3. CERO `any`, tipado derivado de Zod. Seguro para Server Components.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';

/** Compuertas de readiness de un release antes de la entrega a plataformas. */
export const RELEASE_PIPELINE_STEPS = [
  { id: 'UPC', label: 'UPC/EAN asignado', key: 'hasUpc' },
  { id: 'TRACKS', label: 'Tracks definidos', key: 'hasTracks' },
  { id: 'AUDIO', label: 'Audio con duración', key: 'hasAudio' },
  { id: 'FECHA', label: 'Fecha de estreno', key: 'hasReleaseDate' },
] as const;

export type ReleasePipelineStepId = (typeof RELEASE_PIPELINE_STEPS)[number]['id'];

/** Entrada del chequeo, derivada de `Release` + sus `Track[]` (Server Component). */
export const releaseReadinessInputSchema = z
  .object({
    /** UPC/EAN-13 o null si no está asignado (no se inventa). */
    upc: z.string().nullable(),
    /** Timestamp (ms) de `releaseDate`, o null si el estreno no está fijado. */
    releaseDateMs: z.number().int().nullable(),
    /** Número de tracks declarados en el release. */
    trackCount: z.number().int().nonnegative(),
    /** ¿Algún track declara duración útil (> 0 s)? */
    hasDuration: z.boolean(),
  })
  .strict();

export type ReleaseReadinessInput = z.infer<typeof releaseReadinessInputSchema>;

export interface PipelineStepState {
  readonly id: ReleasePipelineStepId;
  readonly label: string;
  readonly fulfilled: boolean;
  /** Motivo determinista de por qué la compuerta está pendiente. */
  readonly missingReason: string | null;
}

export interface ReleaseReadiness {
  /** true si `input` pasó el contrato Zod (invalid input no produce confidence). */
  readonly valid: boolean;
  readonly steps: readonly PipelineStepState[];
  readonly totalSteps: number;
  readonly fulfilledCount: number;
  /** Listo cuando todas las compuertas están superadas. */
  readonly ready: boolean;
}

const MISSING_REASONS: Readonly<Record<keyof Pick<ReleaseReadinessInput, 'upc' | 'releaseDateMs'>, string>> = {
  upc: 'Sin UPC/EAN: no hay identificador de comercio.',
  releaseDateMs: 'Sin fecha de estreno: no se puede planificar la entrega.',
};

/**
 * Verifica las cuatro compuertas de readiness de un release. Determinista y pura.
 * Si la entrada no pasa el contrato Zod, devuelve `valid: false` y un pipeline
 * vacío (AF-5): no se emite juicio sobre datos que no se validaron.
 */
export function checkReleaseReadiness(input: ReleaseReadinessInput): ReleaseReadiness {
  const parsed = releaseReadinessInputSchema.safeParse(input);
  if (!parsed.success) {
    return { valid: false, steps: [], totalSteps: 0, fulfilledCount: 0, ready: false };
  }
  const data = parsed.data;
  const steps: readonly PipelineStepState[] = RELEASE_PIPELINE_STEPS.map((step) => {
    let fulfilled = false;
    let missingReason: string | null = null;
    switch (step.key) {
      case 'hasUpc': {
        fulfilled = data.upc !== null && data.upc.trim().length > 0;
        if (!fulfilled) missingReason = MISSING_REASONS.upc;
        break;
      }
      case 'hasTracks': {
        fulfilled = data.trackCount > 0;
        if (!fulfilled) missingReason = 'Sin tracks: un release necesita al menos una pista.';
        break;
      }
      case 'hasAudio': {
        fulfilled = data.hasDuration;
        if (!fulfilled) missingReason = 'Sin audio medido: ningún track declara duración.';
        break;
      }
      case 'hasReleaseDate': {
        fulfilled = data.releaseDateMs !== null;
        if (!fulfilled) missingReason = MISSING_REASONS.releaseDateMs;
        break;
      }
    }
    return { id: step.id, label: step.label, fulfilled, missingReason };
  });
  const fulfilledCount = steps.reduce((sum, step) => sum + (step.fulfilled ? 1 : 0), 0);
  return {
    valid: true,
    steps,
    totalSteps: steps.length,
    fulfilledCount,
    ready: fulfilledCount === steps.length,
  };
}

/** Progreso 0..100 del pipeline de readiness (0 filas de datos = 0). */
export function readinessPercent(readiness: ReleaseReadiness): number {
  if (!readiness.valid || readiness.totalSteps === 0) return 0;
  return Math.round((readiness.fulfilledCount / readiness.totalSteps) * 100);
}