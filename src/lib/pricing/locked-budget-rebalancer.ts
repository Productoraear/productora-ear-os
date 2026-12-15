import { z } from 'zod';

export const RoleContextSchema = z.enum([
  'particular',
  'boda',
  'empresa',
  'b2g',
  'gran_produccion',
]);

export type RoleContext = z.infer<typeof RoleContextSchema>;

export const PartidaItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  category: z.string().min(1),
  weight: z.number().min(0).max(1),
  amountCents: z.number().int().min(0),
  locked: z.boolean(),
  paxSensitive: z.boolean().default(false),
});

export type PartidaItem = z.infer<typeof PartidaItemSchema>;

export const RebalanceRequestSchema = z.object({
  totalBudgetCents: z.number().int().min(0),
  pax: z.number().int().min(1).max(20000).default(100),
  roleContext: RoleContextSchema.default('boda'),
  partidas: z.array(PartidaItemSchema).min(1).max(65),
});

export type RebalanceErrorCode =
  | 'INVALID_REBALANCE_INPUT'
  | 'EXCEEDS_MAX_BUDGET'
  | 'B2G_EXCEEDS_MINOR_CONTRACT'
  | 'LOCKED_SUM_EXCEEDS_TOTAL'
  | 'ALL_PARTIDAS_LOCKED';

export interface RebalanceResult {
  ok: boolean;
  errorCode?: RebalanceErrorCode;
  errorMessage?: string;
  partidas: PartidaItem[];
  totalBudgetCents: number;
  sumCents: number;
}

export const MAX_EVENT_BUDGET_CENTS = 100_000_000; // 1.000.000,00 €
export const MAX_B2G_MINOR_CONTRACT_CENTS = 1_425_000; // 14.250,00 € Art. 118 LCSP

const PAX_SCALED_CATEGORIES = new Set(['catering', 'sonido', 'transporte']);

export function rebalanceLockedBudget(rawInput: unknown): RebalanceResult {
  const parsed = RebalanceRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      errorCode: 'INVALID_REBALANCE_INPUT',
      errorMessage: 'Datos inválidos para recalcular el presupuesto por partidas.',
      partidas: [],
      totalBudgetCents: 0,
      sumCents: 0,
    };
  }

  const { totalBudgetCents, pax, roleContext, partidas } = parsed.data;

  if (totalBudgetCents > MAX_EVENT_BUDGET_CENTS) {
    return {
      ok: false,
      errorCode: 'EXCEEDS_MAX_BUDGET',
      errorMessage: 'El presupuesto global supera el máximo operativo de 1.000.000,00 €.',
      partidas,
      totalBudgetCents,
      sumCents: partidas.reduce((acc, p) => acc + p.amountCents, 0),
    };
  }

  const lockedSum = partidas
    .filter((p) => p.locked)
    .reduce((acc, p) => acc + p.amountCents, 0);

  if (lockedSum > totalBudgetCents) {
    return {
      ok: false,
      errorCode: 'LOCKED_SUM_EXCEEDS_TOTAL',
      errorMessage: 'La suma de partidas bloqueadas supera el presupuesto global.',
      partidas,
      totalBudgetCents,
      sumCents: lockedSum,
    };
  }

  const unlocked = partidas.filter((p) => !p.locked);
  if (unlocked.length === 0) {
    if (lockedSum !== totalBudgetCents) {
      return {
        ok: false,
        errorCode: 'ALL_PARTIDAS_LOCKED',
        errorMessage: 'Todas las partidas están bloqueadas; desbloquea al menos una para cuadrar el total.',
        partidas,
        totalBudgetCents,
        sumCents: lockedSum,
      };
    }
    return {
      ok: true,
      partidas,
      totalBudgetCents,
      sumCents: lockedSum,
    };
  }

  const paxFactor = Math.max(0.5, Math.min(3.5, pax / 100));
  const weightedUnlocked = unlocked.map((p) => {
    const baseWeight = Math.max(0.001, p.weight > 0 ? p.weight : p.amountCents / Math.max(1, totalBudgetCents));
    const factor =
      p.paxSensitive || PAX_SCALED_CATEGORIES.has(p.category) ? paxFactor : 1;
    return { id: p.id, effWeight: baseWeight * factor };
  });

  const weightSum = weightedUnlocked.reduce((acc, item) => acc + item.effWeight, 0);
  const remainingCents = totalBudgetCents - lockedSum;
  const lastUnlockedId = unlocked[unlocked.length - 1].id;

  let allocated = 0;
  const nextPartidas = partidas.map((p) => {
    if (p.locked) return p;
    if (p.id === lastUnlockedId) {
      return { ...p, amountCents: Math.max(0, remainingCents - allocated) };
    }
    const entry = weightedUnlocked.find((w) => w.id === p.id);
    const share = Math.round(
      (remainingCents * (entry?.effWeight ?? 1)) / Math.max(0.0001, weightSum)
    );
    allocated += share;
    return { ...p, amountCents: share };
  });

  const sumCents = nextPartidas.reduce((acc, p) => acc + p.amountCents, 0);

  if (roleContext === 'b2g' && totalBudgetCents > MAX_B2G_MINOR_CONTRACT_CENTS) {
    return {
      ok: false,
      errorCode: 'B2G_EXCEEDS_MINOR_CONTRACT',
      errorMessage:
        'Supera el límite de contrato menor (14.250,00 €). Requiere licitación abierta.',
      partidas: nextPartidas,
      totalBudgetCents,
      sumCents,
    };
  }

  return {
    ok: true,
    partidas: nextPartidas,
    totalBudgetCents,
    sumCents,
  };
}
