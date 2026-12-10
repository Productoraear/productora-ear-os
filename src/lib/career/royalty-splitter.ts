/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · REPARTO DE REGALÍAS (W53_T21 Finanzas/Royalties · W53_T23)
 * ════════════════════════════════════════════════════════════════════════════
 * Núcleo puro (sin I/O) del departamento Finanzas y Royalties. Reglas:
 *
 *   1. CONTRATOS ZOD FAIL-CLOSED (SEC-4): todo boundary de entrada se valida con
 *      schema estricto. Un payload que no casa se REJECTA, no se repara en silencio.
 *   2. DINERO EN CÉNTIMOS ENTEROS (INV-02 / invariante Career): el `splitsJson`
 *      de `Track` usa puntos base enteros (10 000 = 100,00 %) y las liquidaciones
 *      `gross / withheld / net / shares` viajan en céntimos (`Int`). Prohibido Float.
 *   3. SPLIT SOBERANO 80/10/10 (INV-02): del neto, EAR OS 10% y VIMUME 10% por
 *      división entera; el residuo de un céntimo se asigna al artista. CERO pérdida
 *      de dinero por redondeo.
 *   4. CERO INVENTIVA: el parseo de `splitsJson` devuelve `[]` si el JSON no es un
 *      array válido de compartes (AF-5). No se fabrican repartos.
 *   5. CERO `any`, tipado derivado de Zod. Seguro para Server Components.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';
import { SPLIT_SOBERANO } from '@/lib/constants/ear-os-ssot';

// ── Compartición por track (puntos base enteros, `Track.splitsJson`) ─────────

export const trackShareSchema = z
  .object({
    /** Nombre del titular del share (artista, sello, editor...). */
    name: z.string().trim().min(1).max(160),
    /** Rol declarado (artista, productor, compositor, sello...). */
    role: z.string().trim().min(1).max(80),
    /** Participación en puntos base enteros (10 000 = 100,00 %). */
    shareBp: z.number().int().min(0).max(10_000),
  })
  .strict();

export type TrackShare = z.infer<typeof trackShareSchema>;

export const trackSplitsSchema = z.array(trackShareSchema).max(200);

/** Suma canónica de porcentajes en puntos base (debe acercarse a 10 000). */
export function sharesSumBp(shares: readonly TrackShare[]): number {
  return shares.reduce((sum, share) => sum + share.shareBp, 0);
}

/** puntos base → porcentaje con dos decimales (10 000 bp = 100 %). */
export function bpToPercent(bp: number): number {
  return bp / 100;
}

/**
 * Parsea de forma segura el `splitsJson` de un track (Json de Prisma → `unknown`).
 * Devuelve `[]` cuando no hay reparto declarado o el JSON no casa: ningún reparto
 * se inventa (AF-5). El reparto se da por válido solo si los shares suman 10 000 bp.
 */
export function parseTrackSplits(raw: unknown): TrackShare[] {
  if (raw === null || raw === undefined) return [];
  const parsed = trackSplitsSchema.safeParse(raw);
  if (!parsed.success) return [];
  return parsed.data;
}

/**
 * ¿Un reparto es ejecutable? Solo cuando hay al menos un share y la suma es
 * exactamente 10 000 puntos base (100 %). Un reparto incompleto se reporta como
 * no ejecutable, jamás se corrige silenciosamente.
 */
export function isSplitsComplete(shares: readonly TrackShare[]): boolean {
  return shares.length > 0 && sharesSumBp(shares) === 10_000;
}
// ── Contrato de liquidación (desglose neto con Split Soberano) ───────────────

/**
 * Boundary Zod de una liquidación bruta. Cross-field: la retención no puede
 * superar el bruto (`WITHHELD_EXCEEDS_GROSS`). Ambos en céntimos enteros.
 */
export const settlementInputSchema = z
  .object({
    grossCents: z.number().int().nonnegative(),
    taxWithheldCents: z.number().int().nonnegative(),
  })
  .strict()
  .refine((value) => value.taxWithheldCents <= value.grossCents, {
    message: 'WITHHELD_EXCEEDS_GROSS',
    path: ['taxWithheldCents'],
  });

export type SettlementInput = z.infer<typeof settlementInputSchema>;

/** Resultado del desglose de una liquidación (todo en céntimos). */
export interface SovereignSettlement {
  readonly grossCents: number;
  readonly taxWithheldCents: number;
  /** netCents = gross − withheld (nunca negativo gracias al refine). */
  readonly netCents: number;
  readonly artistShareCents: number;
  readonly platformShareCents: number;
  readonly vimumeShareCents: number;
}

/**
 * Coeficientes del Split Soberano (SSOT, INV-02).
 *
 * T3 · F-10: no se escriben aquí. Se LEEN de la Zona Cero para que exista una
 * sola definición del reparto 80/10/10 en todo el árbol.
 */
const SPLIT_EAR_OS = SPLIT_SOBERANO.earOs;
const SPLIT_VIMUME = SPLIT_SOBERANO.vimume;

/**
 * Desglose de una liquidación: primero se descuenta la retención fiscal del bruto
 * y después se reparte el neto 80/10/10. Las divisiones se truncan al céntimo y el
 * residuo íntegro se asigna al artista: no se pierde ni se fabrica dinero.
 */
export function allocateSettlement(input: SettlementInput): SovereignSettlement {
  const netCents = input.grossCents - input.taxWithheldCents;
  const platformCents = Math.floor(Math.max(0, netCents) * SPLIT_EAR_OS);
  const vimumeCents = Math.floor(Math.max(0, netCents) * SPLIT_VIMUME);
  const artistShareCents = netCents - platformCents - vimumeCents;
  return {
    grossCents: input.grossCents,
    taxWithheldCents: input.taxWithheldCents,
    netCents,
    artistShareCents,
    platformShareCents: platformCents,
    vimumeShareCents: vimumeCents,
  };
}

/** Validación estricta de un settlement ya calculado (espejo de `RoyaltyStatement`). */
export const settlementStatementSchema = z
  .object({
    grossCents: z.number().int().nonnegative(),
    taxWithheldCents: z.number().int().nonnegative(),
    netCents: z.number().int().nonnegative(),
    artistShareCents: z.number().int().nonnegative(),
    platformShareCents: z.number().int().nonnegative(),
    vimumeShareCents: z.number().int().nonnegative(),
  })
  .strict()
  .refine((value) => value.netCents === value.grossCents - value.taxWithheldCents, {
    message: 'NET_MISMATCH',
    path: ['netCents'],
  })
  .refine(
    (value) =>
      value.artistShareCents + value.platformShareCents + value.vimumeShareCents === value.netCents,
    { message: 'SHARES_SUM_MISMATCH', path: ['artistShareCents'] },
  );

export type SettlementStatement = z.infer<typeof settlementStatementSchema>;

// ── Reparto proporcional por track (sin pérdida de céntimos) ─────────────────

export interface TrackPayoutRow {
  readonly name: string;
  readonly role: string;
  readonly shareBp: number;
  /** céntimos asignados al titular sobre `poolCents`. */
  readonly payoutCents: number;
}

/**
 * Reparte un pool de céntimos entre los titulares según su peso en puntos base.
 * La suma de los `payoutCents` SIEMPRE es exactamente `poolCents`: el residuo de
 * la división entera se concede a la mayor participación para no perder dinero.
 * Un reparto incompleto devuelve un resultado vacío (no se fabrican pesos).
 */
export function allocateTrackPayout(
  poolCents: number,
  shares: readonly TrackShare[],
): TrackPayoutRow[] {
  if (!isSplitsComplete(shares) || poolCents < 0 || !Number.isInteger(poolCents)) return [];
  const totalBp = sharesSumBp(shares);
  const rows: TrackPayoutRow[] = shares.map((share) => ({
    name: share.name,
    role: share.role,
    shareBp: share.shareBp,
    payoutCents: Math.floor((poolCents * share.shareBp) / totalBp),
  }));
  const assigned = rows.reduce((sum, row) => sum + row.payoutCents, 0);
  let remainder = poolCents - assigned;
  if (remainder > 0) {
    let largestIndex = 0;
    for (let i = 1; i < rows.length; i += 1) {
      if (rows[i].shareBp > rows[largestIndex].shareBp) largestIndex = i;
    }
    rows[largestIndex] = {
      ...rows[largestIndex],
      payoutCents: rows[largestIndex].payoutCents + remainder,
    };
  }
  return rows;
}

/** Serie monetaria determinista de un conjunto de céntimos (espejo de db.ts). */
export function formatCentsLocal(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const units = Math.floor(abs / 100);
  const decimals = abs % 100;
  return `${sign}${units},${decimals.toString().padStart(2, '0')} €`;
}