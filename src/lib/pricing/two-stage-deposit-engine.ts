import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import type {
  BookingLineItemInput,
  BookingQuoteBreakdown,
  SlaWindowState,
} from '@/lib/schemas/marketplace-booking-contract';

const THIRD_PARTY_RETENTION_CENTS = Math.round(DEPOSITO_STRIPE_EUR * 100); // 10000 céntimos = 100,00 €

export interface TwoStageDepositResult {
  breakdowns: BookingQuoteBreakdown[];
  totalServiceCents: number;
  totalRetentionHoldCents: number;
  totalStage2ConditionalCents: number;
  thirdPartyCount: number;
}

/**
 * Calcula los 2 tramos en céntimos enteros:
 * - Terceros: retención manual de 100,00 € × proveedor + Tramo 2 condicional = max(0, señalProveedor - 100 €).
 * - Edwin Agudelo: exento de reglas de terceros (tarifa y fianza propias según calendario/SSOT).
 */
export function computeTwoStageDeposit(
  items: readonly BookingLineItemInput[],
  eventDateIso?: string
): TwoStageDepositResult {
  const daysToEvent = eventDateIso
    ? Math.floor((Date.parse(eventDateIso) - Date.now()) / 86_400_000)
    : 30;
  const isEdwinUrgent = daysToEvent >= 0 && daysToEvent < 7;

  let totalServiceCents = 0;
  let totalRetentionHoldCents = 0;
  let totalStage2ConditionalCents = 0;
  let thirdPartyCount = 0;

  const breakdowns: BookingQuoteBreakdown[] = items.map((item) => {
    const serviceCents = Math.round(item.totalServiceCents);
    totalServiceCents += serviceCents;

    if (item.isEdwinAgudelo || item.providerSlug === 'edwin-agudelo') {
      const edwinHold = isEdwinUrgent
        ? Math.round(serviceCents * 0.5)
        : Math.min(serviceCents, THIRD_PARTY_RETENTION_CENTS);
      const edwinStage2 = Math.max(0, serviceCents - edwinHold);
      totalRetentionHoldCents += edwinHold;
      totalStage2ConditionalCents += edwinStage2;
      return {
        providerSlug: item.providerSlug,
        providerName: item.providerName,
        category: item.category,
        totalServiceCents: serviceCents,
        retentionHoldCents: edwinHold,
        stage2ConditionalCents: edwinStage2,
        distanceKm: item.distanceKm,
        captureMode: 'edwin_direct',
      };
    }

    thirdPartyCount += 1;
    const holdCents = THIRD_PARTY_RETENTION_CENTS;
    const requiredDeposit = Math.round(item.providerRequiredDepositCents);
    const stage2Cents = Math.max(0, requiredDeposit - THIRD_PARTY_RETENTION_CENTS);

    totalRetentionHoldCents += holdCents;
    totalStage2ConditionalCents += stage2Cents;

    return {
      providerSlug: item.providerSlug,
      providerName: item.providerName,
      category: item.category,
      totalServiceCents: serviceCents,
      retentionHoldCents: holdCents,
      stage2ConditionalCents: stage2Cents,
      distanceKm: item.distanceKm,
      captureMode: 'manual_hold',
    };
  });

  return {
    breakdowns,
    totalServiceCents,
    totalRetentionHoldCents,
    totalStage2ConditionalCents,
    thirdPartyCount,
  };
}

function getTimePartsInTz(date: Date, tz: string): { hour: number; minute: number } {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
  const parts = fmt.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return { hour: hour === 24 ? 0 : hour, minute };
}

/**
 * Suma 120 minutos operativos contando únicamente entre 09:00 y 21:00 en `tz`
 * (pausa nocturna automática fuera de esa ventana).
 */
export function computeOperationalSlaDeadline(
  createdAt: Date,
  tz = 'Europe/Madrid'
): SlaWindowState {
  let remainingMinutes = 120;
  let cursorMs = createdAt.getTime();

  while (remainingMinutes > 0) {
    const { hour, minute } = getTimePartsInTz(new Date(cursorMs), tz);
    const minuteOfDay = hour * 60 + minute;

    if (minuteOfDay < 9 * 60) {
      cursorMs += (9 * 60 - minuteOfDay) * 60_000;
      continue;
    }

    if (minuteOfDay >= 21 * 60) {
      const minutesToMidnight = 24 * 60 - minuteOfDay;
      cursorMs += (minutesToMidnight + 9 * 60) * 60_000;
      continue;
    }

    const availableToday = 21 * 60 - minuteOfDay;
    const consume = Math.min(remainingMinutes, availableToday);
    cursorMs += consume * 60_000;
    remainingMinutes -= consume;
  }

  return {
    createdAtIso: createdAt.toISOString(),
    deadlineIso: new Date(cursorMs).toISOString(),
    timezone: tz,
    operationalMinutes: 120,
    operatingHoursLabel: '09:00–21:00',
    status: 'PENDING_ACCEPTANCE',
    escalationCandidateSlug: null,
  };
}
