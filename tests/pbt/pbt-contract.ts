/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · PBT (PROPERTY-BASED TESTING) · CONTRATO DE VOLUMEN — F-22 / P-12
 * ════════════════════════════════════════════════════════════════════════════
 * Cada propiedad de `tests/pbt/*.test.ts` debe ejecutarse con ≥ 10 000 casos
 * generados. El número NO se declara en un comentario: se deriva de aquí y el
 * runner (`npm run pbt:invariants`) recalcula el denominador real.
 *
 * Por qué separado: la migración a Prisma (FASE 3) y el runner comparten esta
 * constante. Si alguien baja el volumen para «pasar el gate», el runner detecta
 * `casesPerProperty < PBT_MIN_CASES` y falla con Exit 1 (AF-5, cero verde por
 * defecto).
 * ════════════════════════════════════════════════════════════════════════════
 */

/** Mínimo contractual de casos por propiedad (P-12 · ≥ 10 000). */
export const PBT_MIN_CASES = 10_000 as const;

/** Casos que solicita cada `fc.assert` por defecto. */
export const PBT_RUNS = PBT_MIN_CASES;

/**
 * Presupuesto de tiempo por propiedad (ms). fast-check aborta con
 * `Interrupted` si se excede: un gate que se cuelga es un gate que no existe.
 */
export const PBT_TIMEOUT_MS = 60_000 as const;

/**
 * Registro de VOLUMEN ejecutado (process-local). Cada propiedad anota cuántos
 * casos ha generado realmente; el runner lo vuelca a
 * `.antigravity/evidence/pbt_volume.json` y recalcula el denominador.
 *
 * Motivo: sin esto, «≥ 10 000 casos» sería una promesa en un comentario. Con
 * esto, es una cifra medida (EP-1: sin quíntupla no hay `VERIFICADO`).
 */
const PBT_VOLUME = new Map<string, number>();

/** Anota los casos ejecutados por una propiedad. */
export function recordPbtCases(id: string, cases: number): void {
  PBT_VOLUME.set(id, cases);
}

/** Instantánea del volumen medido (id → casos). */
export function getPbtVolume(): Readonly<Record<string, number>> {
  return Object.freeze(Object.fromEntries(PBT_VOLUME));
}

/** Suma de casos medidos. */
export function getPbtTotalCases(): number {
  let total = 0;
  for (const cases of PBT_VOLUME.values()) total += cases;
  return total;
}
