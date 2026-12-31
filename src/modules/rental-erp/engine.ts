/**
 * Re-exportación canónica del motor puro Sweep-Line, depreciación,
 * rentabilidad en 3 capas, alertas ITV y firmas de integridad dentro de
 * `src/modules/rental-erp/`, más extensiones RFC-OPS-8 para
 * `ResourceUnavailability` y checklists jerárquicos de colecciones.
 */
export {
  RESERVATION_STATUSES,
  ACTIVE_COMMITTING_RESERVATION_STATUSES,
  SUBRENTAL_STATUSES,
  ACTIVE_CONFIRMED_SUBRENTAL_STATUSES,
  INCIDENT_STATUSES,
  BLOCKING_INCIDENT_STATUSES,
  ALLOWED_RESERVATION_TRANSITIONS,
  computeEffectiveWindow,
  computeLinearDepreciation,
  computeKitAvailability,
  resolveInheritedChecklist,
  isValidReservationTransition,
  appendStatusHistory,
  computeWaybillSignatureHash,
  computeThreeLayerProfitability,
  evaluateFleetItvAlerts,
  buildOperationalOutboxAlerts,
  type ReservationStatus,
  type SubrentalStatus,
  type IncidentStatus,
  type ReservationWindow,
  type SubrentalWindow,
  type BlockingIncidentInput,
  type ConflictingPeriod,
  type EquipmentAvailabilityResult,
  type LinearDepreciationResult,
  type KitComponentAvailabilityInput,
  type KitAvailabilityResult,
  type StatusHistoryEntry,
  type ProfitabilityLayer,
  type ThreeLayerProfitabilityResult,
  type FleetItvStatus,
  type FleetItvAlertRow,
  type OperationalOutboxDraft,
} from '@/lib/inventory/sweep-line-engine';

import {
  computeSweepLineAvailability as baseComputeSweepLineAvailability,
  type BlockingIncidentInput,
  type EquipmentAvailabilityResult,
  type ReservationWindow,
  type SubrentalWindow,
} from '@/lib/inventory/sweep-line-engine';

export interface UnavailabilityWindow {
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly quantity: number;
  readonly state: string;
}

export interface ExtendedEquipmentAvailabilityResult extends EquipmentAvailabilityResult {
  readonly blockedByUnavailabilityQty: number;
}

/**
 * Envuelve el motor sweep-line base inyectando indisponibilidades manuales
 * activas (`ResourceUnavailability.state === 'active'`) como intervalos
 * comprometidos. 100 % retrocompatible cuando `unavailabilities` se omite.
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
  readonly unavailabilities?: readonly UnavailabilityWindow[];
  readonly costCents?: number | null;
  readonly residualValueCents?: number;
  readonly usefulLifeMonths?: number | null;
}): ExtendedEquipmentAvailabilityResult {
  const activeUnavail = (input.unavailabilities ?? []).filter(
    (u) => u.state === 'active' && u.endsAt.getTime() > u.startsAt.getTime() && u.quantity > 0,
  );

  const syntheticReservations: ReservationWindow[] = activeUnavail.map((u) => ({
    quantity: Math.max(0, Math.round(u.quantity)),
    effectiveStart: u.startsAt,
    effectiveEnd: u.endsAt,
    status: 'RESERVED',
  }));

  const overlappingUnavailQty = activeUnavail.reduce((sum, u) => {
    const overlaps = u.startsAt.getTime() < input.endsAt.getTime() && u.endsAt.getTime() > input.startsAt.getTime();
    return overlaps ? sum + Math.max(0, Math.round(u.quantity)) : sum;
  }, 0);

  const result = baseComputeSweepLineAvailability({
    ...input,
    reservations: [...input.reservations, ...syntheticReservations],
  });

  return {
    ...result,
    blockedByUnavailabilityQty: overlappingUnavailQty,
  };
}

/**
 * Combina checklists heredados de una cadena de colecciones padre → hijo
 * con los pasos específicos del artículo, deduplicando por texto.
 */
export function resolveCollectionHierarchyChecklist(
  collectionChecklists: ReadonlyArray<ReadonlyArray<string>>,
  itemChecklist: ReadonlyArray<string>,
): Array<{ label: string; checked: boolean; source: 'collection' | 'item' }> {
  const seen = new Set<string>();
  const merged: Array<{ label: string; checked: boolean; source: 'collection' | 'item' }> = [];

  for (const list of collectionChecklists) {
    for (const raw of list) {
      const label = raw.trim();
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({ label, checked: false, source: 'collection' });
    }
  }

  for (const raw of itemChecklist) {
    const label = raw.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({ label, checked: false, source: 'item' });
  }

  return merged;
}
