import {
  CENTRALITA_EAR_OS,
  HORA_FIN_HOTEL,
  LIMITE_SPL_DB,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  LOGISTICA_KM_HOTEL,
  RESERVA_BLOQUEO_PCT,
  VAT_RATE,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import {
  B2G_MINOR_CONTRACT_CEILING_CENTS,
  DEFAULT_DEPOSIT_CENTS,
  EXPLORATION_SENTINEL_DATE,
  LODGING_SUPPLEMENT_CENTS,
  MAX_QUOTE_TOTAL_CENTS,
  SOLISTA_FLOOR_CENTS,
  TRANSFER_BIZUM_THRESHOLD_CENTS,
  type B2gEvaluation,
  type PaymentRouting,
  type PresupuestoErrorCode,
  type QuoteLineItemInput,
  type QuoteOptionMode,
  type QuotePricingSummary,
  type QuoteRoleContext,
} from '@/lib/schemas/presupuesto-contract';

export type DateValidationResult =
  | {
      readonly ok: true;
      readonly isoDate: string;
      readonly isSentinel: boolean;
    }
  | {
      readonly ok: false;
      readonly errorCode: 'INVALID_EVENT_DATE';
      readonly reason: string;
    };

export function validateRealEventDate(
  dateStr: string,
  exploring: boolean,
  referenceToday?: Date
): DateValidationResult {
  const trimmed = typeof dateStr === 'string' ? dateStr.trim() : '';

  if (exploring && trimmed.length === 0) {
    return {
      ok: true,
      isoDate: EXPLORATION_SENTINEL_DATE,
      isSentinel: true,
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return {
      ok: false,
      errorCode: 'INVALID_EVENT_DATE',
      reason: 'Formato de fecha inválido. Utiliza AAAA-MM-DD.',
    };
  }

  const [year, month, day] = trimmed.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return {
      ok: false,
      errorCode: 'INVALID_EVENT_DATE',
      reason: 'La fecha seleccionada no existe en el calendario real.',
    };
  }

  if (!exploring) {
    const ref = referenceToday ?? new Date();
    const todayUtcMs = Date.UTC(
      ref.getUTCFullYear(),
      ref.getUTCMonth(),
      ref.getUTCDate()
    );
    if (utcDate.getTime() < todayUtcMs) {
      return {
        ok: false,
        errorCode: 'INVALID_EVENT_DATE',
        reason:
          'La fecha seleccionada ya ha pasado. Elige una fecha futura o activa "Solo estoy explorando".',
      };
    }
  }

  return {
    ok: true,
    isoDate: trimmed,
    isSentinel: trimmed === EXPLORATION_SENTINEL_DATE,
  };
}

export interface TravelAndLodgingResult {
  readonly safeKm: number;
  readonly exemptKm: number;
  readonly billableKm: number;
  readonly travelCents: number;
  readonly travelLabel: string;
  readonly lodgingRequired: boolean;
  readonly lodgingExemptedByClient: boolean;
  readonly lodgingCents: number;
  readonly lodgingLabel: string | null;
  readonly lodgingClientOptionLabel: string;
}

export function computeTravelAndLodging(
  distanceKm: number,
  endHour: number,
  clientProvidesLodging: boolean
): TravelAndLodgingResult {
  const safeKm =
    typeof distanceKm === 'number' && Number.isFinite(distanceKm) && distanceKm > 0
      ? Math.round(distanceKm)
      : 0;
  const exemptKm = LOGISTICA_KM_EXENTOS;
  const rateCentsPerKm = Math.round(LOGISTICA_EUR_PER_KM * 100);
  const billableKm = Math.max(0, safeKm - exemptKm);
  const travelCents = Math.round(billableKm * rateCentsPerKm);

  const safeEndHour =
    typeof endHour === 'number' && Number.isFinite(endHour)
      ? Math.round(endHour)
      : 22;
  const isLateNight =
    (safeEndHour >= HORA_FIN_HOTEL && safeEndHour < 12) || safeEndHour >= 25;
  const isLongDistance = safeKm > LOGISTICA_KM_HOTEL;
  const lodgingRequired = isLateNight || isLongDistance;
  const lodgingExemptedByClient = lodgingRequired && clientProvidesLodging === true;
  const lodgingCents =
    lodgingRequired && !lodgingExemptedByClient ? LODGING_SUPPLEMENT_CENTS : 0;

  return {
    safeKm,
    exemptKm,
    billableKm,
    travelCents,
    travelLabel: 'Desplazamiento según distancia real desde la base del proveedor',
    lodgingRequired,
    lodgingExemptedByClient,
    lodgingCents,
    lodgingLabel: lodgingRequired ? 'Dietas y alojamiento equipo' : null,
    lodgingClientOptionLabel: 'El cliente proporciona alojamiento al equipo',
  };
}

export interface AcousticGuidanceResult {
  readonly pax: number;
  readonly isOutdoor: boolean;
  readonly recommendedWatts: number;
  readonly tier: 'equipo_compacto' | 'sonorizacion_media' | 'line_array';
  readonly headline: string;
  readonly description: string;
  readonly comfortDbLimit: number;
}

export function computeAcousticGuidance(
  pax: number,
  isOutdoor: boolean
): AcousticGuidanceResult {
  const safePax =
    typeof pax === 'number' && Number.isFinite(pax) && pax > 0
      ? Math.round(pax)
      : 1;
  const baseWatts = Math.round(safePax * WATTS_PER_PAX);
  const recommendedWatts = isOutdoor ? Math.round(baseWatts * 1.25) : baseWatts;
  const tier: AcousticGuidanceResult['tier'] =
    recommendedWatts > 3000
      ? 'line_array'
      : recommendedWatts > 1500
      ? 'sonorizacion_media'
      : 'equipo_compacto';

  const environmentText = isOutdoor ? 'exterior' : 'interior';
  return {
    pax: safePax,
    isOutdoor,
    recommendedWatts,
    tier,
    headline: 'Potencia recomendada orientativa para tu aforo y espacio',
    description: `Orientación técnica aproximada: ${recommendedWatts.toLocaleString('es-ES')} W para ${safePax} asistentes en entorno ${environmentText}, manteniendo confort acústico por debajo de ${LIMITE_SPL_DB} dB.`,
    comfortDbLimit: LIMITE_SPL_DB,
  };
}

export function evaluateB2gLcsp(
  roleContext: QuoteRoleContext,
  baseCents: number
): B2gEvaluation {
  const safeBaseCents = Math.round(baseCents);
  const isB2g = roleContext === 'b2g';
  if (!isB2g) {
    return {
      isB2g: false,
      minorContractEligible: false,
      ceilingCents: B2G_MINOR_CONTRACT_CEILING_CENTS,
      notice: null,
    };
  }

  if (safeBaseCents <= B2G_MINOR_CONTRACT_CEILING_CENTS) {
    return {
      isB2g: true,
      minorContractEligible: true,
      ceilingCents: B2G_MINOR_CONTRACT_CEILING_CENTS,
      notice:
        'Contrato menor de servicios conforme al Art. 118 LCSP (requiere Órgano Gestor, código DIR3 y validación FACe).',
    };
  }

  return {
    isB2g: true,
    minorContractEligible: false,
    ceilingCents: B2G_MINOR_CONTRACT_CEILING_CENTS,
    notice:
      'Licitación abierta / Procedimiento ordinario: el importe supera 14.250,00 € + IVA y se deriva a contratación formal.',
  };
}

export interface OptionComparisonInput {
  readonly items: readonly QuoteLineItemInput[];
  readonly optionMode: QuoteOptionMode;
  readonly distanceKm: number;
  readonly endHour: number;
  readonly clientProvidesLodging: boolean;
  readonly discountCents?: number;
}

export interface OptionQuoteSummary {
  readonly mode: QuoteOptionMode;
  readonly title: string;
  readonly summary: string;
  readonly baseCents: number;
  readonly vatCents: number;
  readonly totalCents: number;
}

export type OptionComparisonResult =
  | {
      readonly ok: true;
      readonly optionA: OptionQuoteSummary;
      readonly optionB: OptionQuoteSummary;
      readonly packSavingsCents: number;
      readonly travelAndLodging: TravelAndLodgingResult;
      readonly hasEdwinAgudelo: boolean;
      readonly pricing: QuotePricingSummary;
    }
  | {
      readonly ok: false;
      readonly errorCode: Extract<PresupuestoErrorCode, 'FLOOR_VIOLATION' | 'INVALID_COUPON'>;
      readonly reason: string;
    };

export function computeOptionComparison(
  input: OptionComparisonInput
): OptionComparisonResult {
  const safeItems = input.items.map((item) => ({
    ...item,
    totalCents: Math.max(0, Math.round(item.totalCents)),
  }));

  const rawItemsSumCents = safeItems.reduce((sum, item) => sum + item.totalCents, 0);
  const edwinItems = safeItems.filter(
    (item) => item.isEdwinAgudelo || item.providerSlug === 'edwin-agudelo'
  );
  const hasEdwinAgudelo = edwinItems.length > 0;
  const edwinRawCents = edwinItems.reduce((sum, item) => sum + item.totalCents, 0);
  const discountCents = Math.max(0, Math.round(input.discountCents ?? 0));

  const nonEdwinRawCents = Math.max(0, rawItemsSumCents - edwinRawCents);
  const packDiscountRate = safeItems.length >= 2 ? 0.08 : 0.05;
  const potentialPackSavingsCents =
    nonEdwinRawCents > 0 ? Math.round(nonEdwinRawCents * packDiscountRate) : 0;

  const optionAServicesCents = rawItemsSumCents - potentialPackSavingsCents;

  if (hasEdwinAgudelo) {
    if (edwinRawCents < SOLISTA_FLOOR_CENTS) {
      return {
        ok: false,
        errorCode: 'FLOOR_VIOLATION',
        reason:
          'La tarifa de Edwin Agudelo no puede situarse por debajo del suelo de 350,00 €.',
      };
    }
    if (edwinRawCents - discountCents < SOLISTA_FLOOR_CENTS) {
      return {
        ok: false,
        errorCode: 'FLOOR_VIOLATION',
        reason:
          'El cupón o ajuste aplicado perfora el suelo mínimo de 350,00 € para Edwin Agudelo.',
      };
    }
  } else if (
    discountCents > rawItemsSumCents ||
    optionAServicesCents - discountCents < 0
  ) {
    return {
      ok: false,
      errorCode: 'INVALID_COUPON',
      reason: 'El cupón supera el importe neto aplicable de los servicios.',
    };
  }

  const travelAndLodging = computeTravelAndLodging(
    input.distanceKm,
    input.endHour,
    input.clientProvidesLodging
  );

  const optionABaseCents =
    optionAServicesCents +
    travelAndLodging.travelCents +
    travelAndLodging.lodgingCents -
    discountCents;
  const optionBBaseCents =
    rawItemsSumCents +
    travelAndLodging.travelCents +
    travelAndLodging.lodgingCents -
    discountCents;

  if (optionABaseCents < 0 || optionBBaseCents < 0) {
    return {
      ok: false,
      errorCode: 'INVALID_COUPON',
      reason: 'El cupón supera el importe neto aplicable de los servicios.',
    };
  }

  const packSavingsCents = Math.max(0, optionBBaseCents - optionABaseCents);

  const optionAVatCents = Math.round(optionABaseCents * VAT_RATE);
  const optionATotalCents = optionABaseCents + optionAVatCents;
  const optionBVatCents = Math.round(optionBBaseCents * VAT_RATE);
  const optionBTotalCents = optionBBaseCents + optionBVatCents;

  const isPackMode = input.optionMode === 'pack_llave_en_mano';
  const activeBaseCents = isPackMode ? optionABaseCents : optionBBaseCents;
  const activeVatCents = isPackMode ? optionAVatCents : optionBVatCents;
  const activeTotalCents = isPackMode ? optionATotalCents : optionBTotalCents;

  let depositCents: number;
  if (hasEdwinAgudelo && edwinItems.length === safeItems.length) {
    depositCents = Math.round(activeBaseCents * RESERVA_BLOQUEO_PCT);
  } else if (hasEdwinAgudelo) {
    const edwinNetCents = edwinRawCents - discountCents;
    depositCents =
      Math.round(edwinNetCents * RESERVA_BLOQUEO_PCT) + DEFAULT_DEPOSIT_CENTS;
  } else {
    depositCents = DEFAULT_DEPOSIT_CENTS;
  }

  return {
    ok: true,
    optionA: {
      mode: 'pack_llave_en_mano',
      title: 'Opción A · Pack recomendado llave en mano',
      summary:
        'Coordinación integral en una sola reserva con ahorro de conjunto, producción unificada y seguimiento operativo.',
      baseCents: optionABaseCents,
      vatCents: optionAVatCents,
      totalCents: optionATotalCents,
    },
    optionB: {
      mode: 'seleccion_a_medida',
      title: 'Opción B · Selección a medida partida por partida',
      summary:
        'Control individual de cada proveedor y ajuste independiente de partidas según tus prioridades.',
      baseCents: optionBBaseCents,
      vatCents: optionBVatCents,
      totalCents: optionBTotalCents,
    },
    packSavingsCents,
    travelAndLodging,
    hasEdwinAgudelo,
    pricing: {
      baseCents: activeBaseCents,
      travelCents: travelAndLodging.travelCents,
      lodgingCents: travelAndLodging.lodgingCents,
      discountCents,
      vatCents: activeVatCents,
      totalCents: activeTotalCents,
      depositCents,
      packSavingsCents,
    },
  };
}

export interface PaymentRoutingInput {
  readonly roleContext: QuoteRoleContext;
  readonly exploring: boolean;
  readonly baseCents: number;
  readonly totalCents: number;
  readonly hasEdwinAgudelo: boolean;
  readonly depositCents: number;
  readonly institutionalVerificationRequested?: boolean;
  readonly institutionalEntityName?: string;
  readonly institutionalTaxId?: string;
}

export type PaymentRoutingResult =
  | {
      readonly ok: true;
      readonly routing: PaymentRouting;
    }
  | {
      readonly ok: false;
      readonly errorCode: 'OUT_OF_BOUNDS_QUOTE';
      readonly reason: string;
    };

export function resolvePaymentRouting(
  input: PaymentRoutingInput
): PaymentRoutingResult {
  const safeTotalCents = Math.round(input.totalCents);
  const safeBaseCents = Math.round(input.baseCents);
  const safeDepositCents = Math.max(0, Math.round(input.depositCents));

  if (safeTotalCents > MAX_QUOTE_TOTAL_CENTS) {
    if (input.institutionalVerificationRequested) {
      const entity = input.institutionalEntityName?.trim() ?? '';
      const taxId = input.institutionalTaxId?.trim() ?? '';
      if (!entity || !taxId) {
        return {
          ok: false,
          errorCode: 'OUT_OF_BOUNDS_QUOTE',
          reason:
            'La verificación institucional en 2 pasos requiere indicar entidad solicitante y NIF/CIF.',
        };
      }
      return {
        ok: true,
        routing: {
          channel: 'institutional_n8n_2step',
          depositCents: 0,
          stripeEndpoint: null,
          transferBizumEligible: true,
          reason:
            'Presupuesto institucional superior a 1.000.000,00 € derivado a verificación previa en 2 pasos.',
        },
      };
    }

    return {
      ok: false,
      errorCode: 'OUT_OF_BOUNDS_QUOTE',
      reason:
        'El presupuesto supera el límite operativo estándar de 1.000.000,00 €.',
    };
  }

  if (
    input.roleContext === 'b2g' &&
    safeBaseCents > B2G_MINOR_CONTRACT_CEILING_CENTS
  ) {
    return {
      ok: true,
      routing: {
        channel: 'b2g_open_tender',
        depositCents: 0,
        stripeEndpoint: null,
        transferBizumEligible: true,
        reason: 'Licitación abierta / Procedimiento ordinario',
      },
    };
  }

  if (input.exploring) {
    return {
      ok: true,
      routing: {
        channel: 'exploration_save',
        depositCents: 0,
        stripeEndpoint: null,
        transferBizumEligible: false,
        reason: `Modo exploración guardado sin bloqueo de fecha. Atención disponible en Centralita ${CENTRALITA_EAR_OS}.`,
      },
    };
  }

  const stripeEndpoint = input.hasEdwinAgudelo
    ? '/api/reservar/artist-deposit'
    : '/api/payments/create-session';

  const isB2bOrB2g =
    input.roleContext === 'empresa' ||
    input.roleContext === 'b2g' ||
    input.roleContext === 'gran_produccion';
  const transferBizumEligible =
    isB2bOrB2g && safeTotalCents > TRANSFER_BIZUM_THRESHOLD_CENTS;

  if (transferBizumEligible) {
    return {
      ok: true,
      routing: {
        channel: 'transfer_bizum_eligible',
        depositCents: safeDepositCents,
        stripeEndpoint,
        transferBizumEligible: true,
        reason:
          'Importe B2B/B2G superior a 1.500,00 €: disponible reserva inmediata con tarjeta o solicitud formal por Transferencia/Bizum.',
      },
    };
  }

  return {
    ok: true,
    routing: {
      channel: 'stripe_direct',
      depositCents: safeDepositCents,
      stripeEndpoint,
      transferBizumEligible: false,
    },
  };
}

const FORBIDDEN_JARGON_RULES: readonly { label: string; pattern: RegExp }[] = [
  { label: 'Caja Negra', pattern: /caja\s+negra/i },
  { label: 'Hub Méntrida', pattern: /hub\s+m[eé]ntrida/i },
  { label: 'PENDING_ACK', pattern: /pending_ack/i },
  { label: 'Split', pattern: /\bsplit\b/i },
  { label: 'W/pax', pattern: /w\s*\/\s*pax/i },
  { label: 'SSOT', pattern: /\bssot\b/i },
  { label: 'S-Class', pattern: /s-class/i },
];

export function findForbiddenJargon(text: string): string[] {
  if (!text) return [];
  const matches: string[] = [];
  for (const rule of FORBIDDEN_JARGON_RULES) {
    if (rule.pattern.test(text)) {
      matches.push(rule.label);
    }
  }
  return matches;
}

export function assertNoForbiddenJargon(text: string, contextLabel = 'texto'): true {
  const found = findForbiddenJargon(text);
  if (found.length > 0) {
    throw new Error(
      `Jerga interna prohibida detectada en ${contextLabel}: ${found.join(', ')}`
    );
  }
  return true;
}
