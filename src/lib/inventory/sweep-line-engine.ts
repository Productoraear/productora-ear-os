import crypto from 'node:crypto';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · RFC-OPS-1 — MOTOR SWEEP-LINE, AMORTIZACIÓN, KITS Y CHECKLISTS
 * ════════════════════════════════════════════════════════════════════════════
 * Módulo 100 % puro (0 BD, 0 floats en dinero, 0 `any`).
 * Todos los importes monetarios se operan estrictamente en céntimos enteros.
 */

export const RESERVATION_STATUSES = [
  'DRAFT',
  'RESERVED',
  'PREPARED',
  'PICKED_UP',
  'RETURNED',
  'CHECKED_IN',
  'CANCELLED',
] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const ACTIVE_COMMITTING_RESERVATION_STATUSES: readonly ReservationStatus[] = [
  'RESERVED',
  'PREPARED',
  'PICKED_UP',
];

export const SUBRENTAL_STATUSES = [
  'TO_RECEIVE',
  'RECEIVED',
  'IN_PROGRESS',
  'TO_RETURN',
  'RETURNED',
  'CANCELLED',
] as const;
export type SubrentalStatus = (typeof SUBRENTAL_STATUSES)[number];

export const ACTIVE_CONFIRMED_SUBRENTAL_STATUSES: readonly SubrentalStatus[] = [
  'RECEIVED',
  'IN_PROGRESS',
];

export const INCIDENT_STATUSES = [
  'OPEN',
  'WAITING',
  'REPAIRING',
  'INVOICED',
  'CLOSED',
  'LOST',
] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const BLOCKING_INCIDENT_STATUSES: readonly IncidentStatus[] = [
  'OPEN',
  'WAITING',
  'REPAIRING',
  'LOST',
];

export interface ReservationWindow {
  readonly quantity: number;
  readonly effectiveStart: Date;
  readonly effectiveEnd: Date;
  readonly status: string;
}

export interface SubrentalWindow {
  readonly quantity: number;
  readonly pickupAt: Date;
  readonly returnAt: Date;
  readonly status: string;
}

export interface BlockingIncidentInput {
  readonly affectedQty: number;
  readonly blocksAvailability?: boolean;
  readonly status?: string;
}

export interface ConflictingPeriod {
  readonly from: string;
  readonly to: string;
  readonly committed: number;
  readonly deficit: number;
}

export interface EquipmentAvailabilityResult {
  readonly equipmentId: string;
  readonly requestedQty: number;
  readonly totalStock: number;
  readonly blockedByIncidentQty: number;
  readonly subrentedConfirmedQty: number;
  readonly peakCommittedQty: number;
  readonly minRemaining: number;
  readonly shortfall: number;
  readonly available: boolean;
  readonly effectiveStart: string;
  readonly effectiveEnd: string;
  readonly conflictingPeriods: readonly ConflictingPeriod[];
  readonly monthlyDepreciationCents: number | null;
}

export interface LinearDepreciationResult {
  readonly costCents: number;
  readonly residualValueCents: number;
  readonly usefulLifeMonths: number;
  readonly monthlyDepreciationCents: number;
  readonly elapsedMonths: number;
  readonly accumulatedDepreciationCents: number;
  readonly netBookValueCents: number;
  readonly fullyDepreciated: boolean;
}

export function computeEffectiveWindow(
  startsAt: Date,
  endsAt: Date,
  bufferBeforeHours: number,
  bufferAfterHours: number,
): { effectiveStart: Date; effectiveEnd: Date } {
  const safeBefore = Math.max(0, Math.round(bufferBeforeHours));
  const safeAfter = Math.max(0, Math.round(bufferAfterHours));
  return {
    effectiveStart: new Date(startsAt.getTime() - safeBefore * 3_600_000),
    effectiveEnd: new Date(endsAt.getTime() + safeAfter * 3_600_000),
  };
}

/**
 * Amortización lineal estricta en céntimos enteros (paridad con `/api/items/equipment-register`).
 */
export function computeLinearDepreciation(input: {
  readonly costCents: number | null;
  readonly residualValueCents?: number;
  readonly usefulLifeMonths: number | null;
  readonly purchaseDate?: Date | null;
  readonly asOf?: Date;
}): LinearDepreciationResult | null {
  if (
    input.costCents === null ||
    !Number.isFinite(input.costCents) ||
    input.costCents <= 0 ||
    input.usefulLifeMonths === null ||
    !Number.isFinite(input.usefulLifeMonths) ||
    input.usefulLifeMonths <= 0
  ) {
    return null;
  }

  const costCents = Math.round(input.costCents);
  const residualValueCents = Math.max(0, Math.min(costCents, Math.round(input.residualValueCents ?? 0)));
  const usefulLifeMonths = Math.max(1, Math.round(input.usefulLifeMonths));
  const depreciableBaseCents = costCents - residualValueCents;
  const monthlyDepreciationCents = Math.round(depreciableBaseCents / usefulLifeMonths);

  let elapsedMonths = 0;
  if (input.purchaseDate) {
    const asOf = input.asOf ?? new Date();
    const yearDiff = asOf.getUTCFullYear() - input.purchaseDate.getUTCFullYear();
    const monthDiff = asOf.getUTCMonth() - input.purchaseDate.getUTCMonth();
    elapsedMonths = Math.max(0, Math.min(usefulLifeMonths, yearDiff * 12 + monthDiff));
  }

  const rawAccumulated =
    elapsedMonths >= usefulLifeMonths
      ? depreciableBaseCents
      : Math.min(depreciableBaseCents, monthlyDepreciationCents * elapsedMonths);
  const netBookValueCents = Math.max(residualValueCents, costCents - rawAccumulated);

  return {
    costCents,
    residualValueCents,
    usefulLifeMonths,
    monthlyDepreciationCents,
    elapsedMonths,
    accumulatedDepreciationCents: rawAccumulated,
    netBookValueCents,
    fullyDepreciated: netBookValueCents <= residualValueCents,
  };
}

/**
 * Motor sweep-line determinista de disponibilidad con buffers, incidencias bloqueantes
 * y subalquileres confirmados (`RECEIVED` / `IN_PROGRESS`).
 */
export function computeSweepLineAvailability(input: {
  readonly equipmentId: string;
  readonly quantityTotal: number;
  readonly bufferBeforeHours: number;
  readonly bufferAfterHours: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly requestedQty: number;
  readonly reservations: readonly ReservationWindow[];
  readonly subrents: readonly SubrentalWindow[];
  readonly blockingIncidents: readonly BlockingIncidentInput[];
  readonly costCents?: number | null;
  readonly residualValueCents?: number;
  readonly usefulLifeMonths?: number | null;
}): EquipmentAvailabilityResult {
  if (input.endsAt.getTime() <= input.startsAt.getTime()) {
    throw new Error('INVALID_TIME_WINDOW: endsAt must be strictly after startsAt');
  }

  const requestedQty = Math.max(0, Math.round(input.requestedQty));
  const totalStock = Math.max(0, Math.round(input.quantityTotal));
  const { effectiveStart, effectiveEnd } = computeEffectiveWindow(
    input.startsAt,
    input.endsAt,
    input.bufferBeforeHours,
    input.bufferAfterHours,
  );
  const effStartMs = effectiveStart.getTime();
  const effEndMs = effectiveEnd.getTime();

  const blockedByIncidentQty = input.blockingIncidents.reduce((sum, inc) => {
    if (inc.blocksAvailability === false) return sum;
    if (
      inc.status !== undefined &&
      !BLOCKING_INCIDENT_STATUSES.includes(inc.status as IncidentStatus)
    ) {
      return sum;
    }
    return sum + Math.max(0, Math.round(inc.affectedQty));
  }, 0);

  interface SweepEvent {
    readonly t: number;
    readonly resDelta: number;
    readonly subDelta: number;
    /** Releases (-res, +sub) execute before acquisitions (+res, -sub) at identical timestamps. */
    readonly order: number;
  }

  const events: SweepEvent[] = [
    { t: effStartMs, resDelta: 0, subDelta: 0, order: 0 },
    { t: effEndMs, resDelta: 0, subDelta: 0, order: 0 },
  ];

  for (const r of input.reservations) {
    if (!ACTIVE_COMMITTING_RESERVATION_STATUSES.includes(r.status as ReservationStatus)) continue;
    const qty = Math.max(0, Math.round(r.quantity));
    if (qty === 0) continue;
    const s = Math.max(effStartMs, r.effectiveStart.getTime());
    const e = Math.min(effEndMs, r.effectiveEnd.getTime());
    if (s < e) {
      events.push({ t: s, resDelta: qty, subDelta: 0, order: 1 });
      events.push({ t: e, resDelta: -qty, subDelta: 0, order: -1 });
    }
  }

  for (const sr of input.subrents) {
    if (!ACTIVE_CONFIRMED_SUBRENTAL_STATUSES.includes(sr.status as SubrentalStatus)) continue;
    const qty = Math.max(0, Math.round(sr.quantity));
    if (qty === 0) continue;
    const s = Math.max(effStartMs, sr.pickupAt.getTime());
    const e = Math.min(effEndMs, sr.returnAt.getTime());
    if (s < e) {
      events.push({ t: s, resDelta: 0, subDelta: qty, order: -1 });
      events.push({ t: e, resDelta: 0, subDelta: -qty, order: 1 });
    }
  }

  events.sort((a, b) => a.t - b.t || a.order - b.order);

  let curRes = 0;
  let curSub = 0;
  let peakCommittedQty = 0;
  let maxSubInWindow = 0;
  let minRemaining = Number.POSITIVE_INFINITY;
  const conflictingPeriods: ConflictingPeriod[] = [];

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    curRes += ev.resDelta;
    curSub += ev.subDelta;

    // Coalesce all events sharing the exact same timestamp before measuring interval [t, nextT).
    const nextEv = events[i + 1];
    if (!nextEv || nextEv.t === ev.t) continue;
    if (ev.t < effStartMs || nextEv.t > effEndMs) continue;

    const remaining = totalStock - blockedByIncidentQty + curSub - curRes;
    if (curRes > peakCommittedQty) peakCommittedQty = curRes;
    if (curSub > maxSubInWindow) maxSubInWindow = curSub;
    if (remaining < minRemaining) minRemaining = remaining;

    if (remaining < requestedQty) {
      conflictingPeriods.push({
        from: new Date(ev.t).toISOString(),
        to: new Date(nextEv.t).toISOString(),
        committed: curRes,
        deficit: requestedQty - remaining,
      });
    }
  }

  if (!Number.isFinite(minRemaining)) {
    minRemaining = totalStock - blockedByIncidentQty;
  }

  const shortfall = Math.max(0, requestedQty - minRemaining);
  const dep = computeLinearDepreciation({
    costCents: input.costCents ?? null,
    residualValueCents: input.residualValueCents ?? 0,
    usefulLifeMonths: input.usefulLifeMonths ?? null,
  });

  return {
    equipmentId: input.equipmentId,
    requestedQty,
    totalStock,
    blockedByIncidentQty,
    subrentedConfirmedQty: maxSubInWindow,
    peakCommittedQty,
    minRemaining,
    shortfall,
    available: shortfall === 0,
    effectiveStart: effectiveStart.toISOString(),
    effectiveEnd: effectiveEnd.toISOString(),
    conflictingPeriods,
    monthlyDepreciationCents: dep ? dep.monthlyDepreciationCents : null,
  };
}

export interface KitComponentAvailabilityInput {
  readonly equipmentId: string;
  readonly requiredPerKit: number;
  readonly availableUnits: number;
}

export interface KitAvailabilityResult {
  readonly maxAvailableKits: number;
  readonly bottleneckEquipmentId: string | null;
  readonly components: ReadonlyArray<{
    readonly equipmentId: string;
    readonly requiredPerKit: number;
    readonly availableUnits: number;
    readonly possibleKits: number;
  }>;
}

/**
 * Calcula cuántos packs/kits completos se pueden servir simultáneamente
 * aplicando el mínimo común de sus componentes.
 */
export function computeKitAvailability(
  components: readonly KitComponentAvailabilityInput[],
): KitAvailabilityResult {
  if (components.length === 0) {
    return { maxAvailableKits: 0, bottleneckEquipmentId: null, components: [] };
  }

  let maxAvailableKits = Number.POSITIVE_INFINITY;
  let bottleneckEquipmentId: string | null = null;
  const evaluated = components.map((comp) => {
    const req = Math.max(1, Math.round(comp.requiredPerKit));
    const avail = Math.max(0, Math.floor(comp.availableUnits));
    const possibleKits = Math.floor(avail / req);
    if (possibleKits < maxAvailableKits) {
      maxAvailableKits = possibleKits;
      bottleneckEquipmentId = comp.equipmentId;
    }
    return {
      equipmentId: comp.equipmentId,
      requiredPerKit: req,
      availableUnits: avail,
      possibleKits,
    };
  });

  return {
    maxAvailableKits: Number.isFinite(maxAvailableKits) ? maxAvailableKits : 0,
    bottleneckEquipmentId,
    components: evaluated,
  };
}

const DEFAULT_CHECKLISTS_BY_CATEGORY: Readonly<
  Record<string, { readonly out: readonly string[]; readonly in: readonly string[] }>
> = {
  SOUND_PA: {
    out: ['Cable alimentación PowerCON/IEC', 'Cables XLR balanceados', 'Fundas/flightcase cerrados', 'Prueba rápida de ganancia'],
    in: ['Verificar conos y rejilla sin golpes', 'Recuento cables XLR/alimentación', 'Limpieza de superficie'],
  },
  MIXER: {
    out: ['Fuente de alimentación', 'Cable Ethernet/router', 'Prueba de canales y phantom 48V'],
    in: ['Verificar faders/conectores', 'Reset escena por defecto', 'Guardar en flightcase'],
  },
  MICROPHONE: {
    out: ['Baterías nuevas o cargadas', 'Receptor + antenas', 'Pinza y antiviento'],
    in: ['Verificar cápsula sin abolladuras', 'Comprobar emparejamiento RF', 'Retirar pilas usadas'],
  },
  LIGHTING: {
    out: ['Clamps de seguridad + cable acero', 'Cable DMX y alimentación', 'Prueba de color/dimmer'],
    in: ['Verificar lentes y ventiladores', 'Recuento clamps y cables DMX'],
  },
};

export function resolveInheritedChecklist(
  category: string,
  direction: 'OUT' | 'IN',
  itemChecklist?: readonly string[] | null,
): string[] {
  const defaults = DEFAULT_CHECKLISTS_BY_CATEGORY[category.toUpperCase()] ?? {
    out: ['Verificación visual y de encendido', 'Cables y accesorios completos'],
    in: ['Inspección física de retorno', 'Comprobar accesorios incluidos'],
  };
  const base = direction === 'OUT' ? defaults.out : defaults.in;
  const custom = Array.isArray(itemChecklist)
    ? itemChecklist.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim())
    : [];

  const seen = new Set<string>();
  const merged: string[] = [];
  for (const label of [...base, ...custom]) {
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(label);
    }
  }
  return merged;
}

export const ALLOWED_RESERVATION_TRANSITIONS: Readonly<Record<ReservationStatus, readonly ReservationStatus[]>> = {
  DRAFT: ['RESERVED', 'CANCELLED'],
  RESERVED: ['PREPARED', 'CANCELLED'],
  PREPARED: ['PICKED_UP', 'RESERVED', 'CANCELLED'],
  PICKED_UP: ['RETURNED'],
  RETURNED: ['CHECKED_IN'],
  CHECKED_IN: [],
  CANCELLED: ['DRAFT'],
};

export function isValidReservationTransition(from: ReservationStatus, to: ReservationStatus): boolean {
  return ALLOWED_RESERVATION_TRANSITIONS[from].includes(to);
}

export interface StatusHistoryEntry {
  readonly status: ReservationStatus;
  readonly userId: string;
  readonly at: string;
}

export function appendStatusHistory(
  current: readonly StatusHistoryEntry[],
  status: ReservationStatus,
  userId: string,
  at: Date = new Date(),
): StatusHistoryEntry[] {
  return [...current, { status, userId, at: at.toISOString() }];
}

/**
 * Hash SHA-256 determinista para firmas de albarán (`waybill.signatureHash`).
 */
export function computeWaybillSignatureHash(payload: {
  readonly waybillId: string;
  readonly signedAtIso: string;
  readonly signerName: string;
  readonly itemQuantities: ReadonlyArray<{ readonly id: string; readonly qty: number }>;
}): string {
  const canonicalItems = [...payload.itemQuantities]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((x) => `${x.id}:${Math.round(x.qty)}`)
    .join('|');
  const raw = `${payload.waybillId}::${payload.signedAtIso}::${payload.signerName.trim()}::${canonicalItems}`;
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

export interface ProfitabilityLayer {
  readonly revenueCents: number;
  readonly externalCostCents: number;
  readonly internalCostCents: number;
  readonly marginCents: number;
  readonly marginPct: number;
}

export interface ThreeLayerProfitabilityResult {
  readonly virtual: ProfitabilityLayer;
  readonly prevista: ProfitabilityLayer;
  readonly real: ProfitabilityLayer;
}

function buildProfitLayer(
  revenueCents: number,
  externalCostCents: number,
  internalCostCents: number,
): ProfitabilityLayer {
  const rev = Math.max(0, Math.round(revenueCents));
  const ext = Math.max(0, Math.round(externalCostCents));
  const intC = Math.max(0, Math.round(internalCostCents));
  const marginCents = rev - ext - intC;
  const marginPct = rev > 0 ? Math.round((marginCents * 100) / rev) : 0;
  return { revenueCents: rev, externalCostCents: ext, internalCostCents: intC, marginCents, marginPct };
}

/**
 * Rentabilidad en 3 capas estilo Filmo OS (Virtual / Prevista / Real),
 * estrictamente en céntimos enteros (`Int`).
 */
export function computeThreeLayerProfitability(input: {
  readonly virtualRevenueCents: number;
  readonly plannedExternalCostCents: number;
  readonly plannedInternalCostCents: number;
  readonly actualRevenueCents?: number;
  readonly actualExternalCostCents?: number;
  readonly actualInternalCostCents?: number;
}): ThreeLayerProfitabilityResult {
  const virtual = buildProfitLayer(input.virtualRevenueCents, 0, 0);
  const prevista = buildProfitLayer(
    input.virtualRevenueCents,
    input.plannedExternalCostCents,
    input.plannedInternalCostCents,
  );
  const real = buildProfitLayer(
    input.actualRevenueCents ?? input.virtualRevenueCents,
    input.actualExternalCostCents ?? input.plannedExternalCostCents,
    input.actualInternalCostCents ?? input.plannedInternalCostCents,
  );
  return { virtual, prevista, real };
}

export type FleetItvStatus = 'OVERDUE' | 'DUE_SOON' | 'OK' | 'UNKNOWN';

export interface FleetItvAlertRow {
  readonly id: string;
  readonly unitCode: string;
  readonly name: string;
  readonly registrationNumber: string | null;
  readonly nextItvDate: string | null;
  readonly daysRemaining: number | null;
  readonly itvStatus: FleetItvStatus;
}

export function evaluateFleetItvAlerts(
  vehicles: ReadonlyArray<{
    readonly id: string;
    readonly unitCode: string | null;
    readonly name: string | null;
    readonly registrationNumber: string | null;
    readonly nextItvDate: Date | null;
  }>,
  asOf: Date = new Date(),
  warningDays = 30,
): FleetItvAlertRow[] {
  const asOfMs = asOf.getTime();
  return vehicles.map((v) => {
    if (!v.nextItvDate) {
      return {
        id: v.id,
        unitCode: v.unitCode ?? v.id,
        name: v.name ?? v.unitCode ?? 'Unidad sin nombre',
        registrationNumber: v.registrationNumber,
        nextItvDate: null,
        daysRemaining: null,
        itvStatus: 'UNKNOWN' as const,
      };
    }
    const diffDays = Math.ceil((v.nextItvDate.getTime() - asOfMs) / 86_400_000);
    const itvStatus: FleetItvStatus =
      diffDays < 0 ? 'OVERDUE' : diffDays <= warningDays ? 'DUE_SOON' : 'OK';
    return {
      id: v.id,
      unitCode: v.unitCode ?? v.id,
      name: v.name ?? v.unitCode ?? 'Unidad sin nombre',
      registrationNumber: v.registrationNumber,
      nextItvDate: v.nextItvDate.toISOString(),
      daysRemaining: diffDays,
      itvStatus,
    };
  });
}

export interface OperationalOutboxDraft {
  readonly slug: string;
  readonly cadenceTime: '07:00' | '08:05' | '08:15' | '08:30' | '09:05';
  readonly title: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

/**
 * Cadencia de alertas operativas paridad Filmo OS listas para `N8nOutboxEvent`:
 *  - 07:00 salidas y retornos del día
 *  - 08:05 entregas mañana sin asignar
 *  - 08:15 ITV vehículos <= 30 días
 *  - 08:30 subalquileres vencidos
 *  - 09:05 stock bajo mínimo
 */
export function buildOperationalOutboxAlerts(input: {
  readonly windowStart: Date;
  readonly todayDeliveriesCount: number;
  readonly unassignedTomorrowCount: number;
  readonly itvDueSoonIds: readonly string[];
  readonly overdueSubrentalIds: readonly string[];
  readonly lowStockSkus: readonly string[];
}): OperationalOutboxDraft[] {
  const dateKey = input.windowStart.toISOString().slice(0, 10);
  return [
    {
      slug: 'ops/daily-logistics-0700',
      cadenceTime: '07:00',
      title: 'Salidas y retornos del día',
      payload: { date: dateKey, todayDeliveriesCount: Math.max(0, Math.round(input.todayDeliveriesCount)) },
    },
    {
      slug: 'ops/unassigned-tomorrow-0805',
      cadenceTime: '08:05',
      title: 'Trabajos mañana sin asignar',
      payload: { date: dateKey, unassignedTomorrowCount: Math.max(0, Math.round(input.unassignedTomorrowCount)) },
    },
    {
      slug: 'ops/fleet-itv-30d-0815',
      cadenceTime: '08:15',
      title: 'Vehículos con ITV próxima (<= 30 días) o vencida',
      payload: { date: dateKey, count: input.itvDueSoonIds.length, unitIds: [...input.itvDueSoonIds] },
    },
    {
      slug: 'ops/subrentals-overdue-0830',
      cadenceTime: '08:30',
      title: 'Subalquileres vencidos pendientes de devolución',
      payload: { date: dateKey, count: input.overdueSubrentalIds.length, subrentalIds: [...input.overdueSubrentalIds] },
    },
    {
      slug: 'ops/low-stock-0905',
      cadenceTime: '09:05',
      title: 'Equipos por debajo de stock mínimo',
      payload: { date: dateKey, count: input.lowStockSkus.length, skus: [...input.lowStockSkus] },
    },
  ];
}
