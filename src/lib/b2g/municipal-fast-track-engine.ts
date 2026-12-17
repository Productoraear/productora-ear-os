/**
 * ════════════════════════════════════════════════════════════════════════════
 * MUNICIPAL-FAST-TRACK-ENGINE.TS — MOTOR DE ADJUDICACIÓN RÁPIDA B2G & MARISLA
 * ════════════════════════════════════════════════════════════════════════════
 * Misión: W50_T01_B2G_MUNICIPAL_TENDER_RADAR_AND_MARIACHI_SLA_ENGINE
 *
 * 1) Expedientes de Contrato Menor Art. 118 LCSP (< 14.250 € ajuste preventivo).
 *    Guard fail-closed sin recorte silencioso, códigos CPV oficiales,
 *    acústica Ley 37/2003 (12 W/pax, < 75 dB SPL), retorno social VIMUME 10%
 *    del Split Soberano y SROI 4.85x.
 * 2) Despachador de Relevo Automático 15-Minutos para Mariachis & Colectivos.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  LIMITE_B2G_LCSP_EUR,
  WATTS_PER_PAX,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
  DEPOSITO_STRIPE_EUR,
  CENTRALITA_EAR_OS,
} from '@/lib/constants/ear-os-ssot';

export type B2GProgramType = 'FESTEJOS_POPULARES' | 'VIMUME_SENIOR_40HZ' | 'GALA_CULTURAL';

export type OfficialCpvCode =
  | '92312000-1'
  | '92312100-2'
  | '92312140-4'
  | '92300000-4'
  | '79952000-2'
  | '79952100-3'
  | '85311100-3'
  | '85312100-0'
  | '32342410-9'
  | '38652120-2'
  | '92000000-1'
  | '92331210-1'
  | '51310000-8'
  | '31527200-8';

export interface OfficialCpvEntry {
  readonly code: OfficialCpvCode;
  readonly title: string;
  readonly scope: string;
}

/** Catálogo oficial de códigos CPV vinculados a contratación pública B2G Productora EAR (PLACSP). */
export const OFFICIAL_B2G_CPV_CODES: readonly OfficialCpvEntry[] = Object.freeze([
  Object.freeze({
    code: '92312000-1',
    title: 'Servicios artísticos',
    scope: 'Interpretación musical, lírica y actuaciones artísticas en directo',
  }),
  Object.freeze({
    code: '92312100-2',
    title: 'Servicios artísticos de cantantes',
    scope: 'Interpretación vocal solista, gala y producción escénica',
  }),
  Object.freeze({
    code: '92312140-4',
    title: 'Servicios artísticos de orquestas y grupos musicales',
    scope: 'Agrupaciones musicales, mariachis y conjuntos en directo',
  }),
  Object.freeze({
    code: '92300000-4',
    title: 'Servicios de entretenimiento y espectáculos',
    scope: 'Programación de espectáculos municipales y galas culturales',
  }),
  Object.freeze({
    code: '79952000-2',
    title: 'Servicios de eventos',
    scope: 'Organización logística y coordinación integral de eventos públicos',
  }),
  Object.freeze({
    code: '79952100-3',
    title: 'Organización de eventos culturales',
    scope: 'Ciclos culturales, festivales y celebraciones institucionales',
  }),
  Object.freeze({
    code: '85311100-3',
    title: 'Servicios de bienestar social para ancianos',
    scope: 'Intervención musical y estimulación cognitiva VIMUME en residencias',
  }),
  Object.freeze({
    code: '85312100-0',
    title: 'Servicios sociales y centros de día VIMUME',
    scope: 'Programa de retorno social VIMUME en centros y comunidad',
  }),
  Object.freeze({
    code: '32342410-9',
    title: 'Equipos de sonido y megafonía',
    scope: 'Suministro técnico y sonorización de espacios municipales',
  }),
  Object.freeze({
    code: '38652120-2',
    title: 'Videoproyectores y sistemas audiovisuales',
    scope: 'Equipamiento de proyección y pantallas para actos públicos',
  }),
  Object.freeze({
    code: '92000000-1',
    title: 'Servicios de esparcimiento y culturales',
    scope: 'Dinamización cultural y agenda festiva municipal',
  }),
  Object.freeze({
    code: '92331210-1',
    title: 'Servicios de animación infantil y ferias',
    scope: 'Programación familiar y actividades en ferias municipales',
  }),
  Object.freeze({
    code: '51310000-8',
    title: 'Instalación de equipos de radio, TV, sonido y vídeo',
    scope: 'Montaje técnico audiovisual en dependencias y plazas municipales',
  }),
  Object.freeze({
    code: '31527200-8',
    title: 'Iluminación festiva y ornamental',
    scope: 'Iluminación escénica y artística para celebraciones municipales',
  }),
]);

export interface B2GExpedienteRequest {
  municipality: string;
  province: string;
  programType: B2GProgramType;
  requestedAmountEur: number;
  targetAudienceEstimate: number;
  eventDateIso: string;
}

export interface B2GExpedienteResult {
  valid: boolean;
  expedienteId: string;
  municipality: string;
  province: string;
  cpvCode: string;
  cpvDescription: string;
  officialCpvCodes: readonly OfficialCpvEntry[];
  programType: B2GProgramType;
  amountEur: number;
  maxLegalCeilingEur: number;
  preventiveCeilingEur: number;
  acousticProtocol: {
    lawReference: string;
    maxDba: number;
    wattsPerPax: number;
    telemetricLimiterRequired: boolean;
  };
  legalJustificationNonFractioning: string;
  socialImpactSroi: {
    ratio: number;
    socialReturnEur: number;
    odsGoals: number[];
  };
  vimumeSocialReturn: {
    splitPercentage: number;
    amountEur: number;
    cpvCode: OfficialCpvCode;
    clause: string;
  };
  contactDispatch: {
    phone: string;
    depositDeductibleEur: number;
  };
  reason?: string;
}

export interface MariachiRelayProvider {
  id: string;
  groupName: string;
  province: string;
  phone: string;
  maskedPhone: string;
  priorityOrder: number;
  timeoutMinutes: number;
}

export interface MariachiRelayCascade {
  bookingId: string;
  province: string;
  depositLockedEur: number;
  slaTimeoutMinutes: number;
  roster: MariachiRelayProvider[];
}

/** CPVs oficiales para Contratación Menor en el Sector Público */
export const B2G_CPV_CODES = Object.freeze({
  FESTEJOS_POPULARES: {
    code: '92312000-1',
    description: 'Servicios artísticos y espectáculos musicales para festejos públicos',
  },
  VIMUME_SENIOR_40HZ: {
    code: '85312100-0',
    description: 'Servicios sociales y retorno social VIMUME (10% Split Soberano) para centros de mayores',
  },
  GALA_CULTURAL: {
    code: '92312100-2',
    description: 'Servicios de producción musical / espectáculos y eventos culturales (CPV 79952100-3)',
  },
} as const);

/**
 * Error explícito fail-closed para propuestas menores que superan el techo preventivo B2G.
 */
export class B2GLcspPreventiveCeilingError extends Error {
  public readonly code: 'PRESUPUESTO_INVALIDO_B2G' | 'PRESUPUESTO_EXCEDE_TECHO_PREVENTIVO_B2G';
  public readonly requestedAmountEur: number;
  public readonly preventiveCeilingEur: number;
  public readonly legalLimitEur: number;

  constructor(
    code: 'PRESUPUESTO_INVALIDO_B2G' | 'PRESUPUESTO_EXCEDE_TECHO_PREVENTIVO_B2G',
    message: string,
    requestedAmountEur: number
  ) {
    super(message);
    this.name = 'B2GLcspPreventiveCeilingError';
    this.code = code;
    this.requestedAmountEur = requestedAmountEur;
    this.preventiveCeilingEur = AJUSTE_PREVENTIVO_B2G_EUR;
    this.legalLimitEur = LIMITE_B2G_LCSP_EUR;
  }
}

/**
 * Guard fail-closed de contratación menor (Art. 118 LCSP).
 * Lanza error explícito si el importe no es válido o supera AJUSTE_PREVENTIVO_B2G_EUR (14.250 €),
 * sin recortar silenciosamente.
 */
export function assertMinorContractPreventiveCeiling(requestedAmountEur: number): number {
  const amountEur = Math.round(requestedAmountEur * 100) / 100;
  if (!Number.isFinite(amountEur) || amountEur <= 0) {
    throw new B2GLcspPreventiveCeilingError(
      'PRESUPUESTO_INVALIDO_B2G',
      `PRESUPUESTO_INVALIDO_B2G: El importe de la propuesta menor debe ser mayor que 0,00 € (recibido: ${String(requestedAmountEur)}).`,
      amountEur
    );
  }
  if (amountEur > AJUSTE_PREVENTIVO_B2G_EUR) {
    throw new B2GLcspPreventiveCeilingError(
      'PRESUPUESTO_EXCEDE_TECHO_PREVENTIVO_B2G',
      `PRESUPUESTO_EXCEDE_TECHO_PREVENTIVO_B2G: El importe solicitado (${amountEur.toFixed(2)} €) excede el techo preventivo de ${AJUSTE_PREVENTIVO_B2G_EUR.toFixed(2)} € (< ${LIMITE_B2G_LCSP_EUR.toFixed(2)} € Art. 118 LCSP). Prohibido recortar silenciosamente; ajuste la propuesta o tramite por procedimiento abierto.`,
      amountEur
    );
  }
  return amountEur;
}

/**
 * Genera el expediente técnico y administrativo blindado según Art. 118 LCSP.
 */
export function generateMunicipalExpediente(req: B2GExpedienteRequest): B2GExpedienteResult {
  const rawAmountEur = Math.round(req.requestedAmountEur * 100) / 100;
  const vimumePct = Math.round(SPLIT_SOBERANO.vimume * 100);

  // Guard fail-closed: sin recorte silencioso si el importe es inválido o supera el ajuste preventivo (14.250 €)
  try {
    assertMinorContractPreventiveCeiling(rawAmountEur);
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.message : 'PRESUPUESTO_EXCEDE_TECHO_PREVENTIVO_B2G';
    return {
      valid: false,
      expedienteId: '',
      municipality: req.municipality,
      province: req.province,
      cpvCode: '',
      cpvDescription: '',
      officialCpvCodes: OFFICIAL_B2G_CPV_CODES,
      programType: req.programType,
      amountEur: rawAmountEur,
      maxLegalCeilingEur: LIMITE_B2G_LCSP_EUR,
      preventiveCeilingEur: AJUSTE_PREVENTIVO_B2G_EUR,
      acousticProtocol: {
        lawReference: `Ley 37/2003 del Ruido (< ${LIMITE_SPL_DB} dB SPL)`,
        maxDba: LIMITE_SPL_DB,
        wattsPerPax: WATTS_PER_PAX,
        telemetricLimiterRequired: true,
      },
      legalJustificationNonFractioning: '',
      socialImpactSroi: { ratio: 0, socialReturnEur: 0, odsGoals: [] },
      vimumeSocialReturn: {
        splitPercentage: vimumePct,
        amountEur: 0,
        cpvCode: '85312100-0',
        clause: '',
      },
      contactDispatch: { phone: CENTRALITA_EAR_OS, depositDeductibleEur: DEPOSITO_STRIPE_EUR },
      reason,
    };
  }

  const amountEur = rawAmountEur;
  const cpv = B2G_CPV_CODES[req.programType];
  const expedienteId = `EXP-B2G-${req.province.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-6)}`;

  // Memoria técnica acústica vinculada a SSOT (12 W/pax, < 75 dB SPL Ley 37/2003)
  const acousticProtocol = req.programType === 'FESTEJOS_POPULARES'
    ? {
        lawReference: `Ley 37/2003 del Ruido (< ${LIMITE_SPL_DB} dB SPL en recintos públicos)`,
        maxDba: LIMITE_SPL_DB,
        wattsPerPax: WATTS_PER_PAX,
        telemetricLimiterRequired: true,
      }
    : req.programType === 'VIMUME_SENIOR_40HZ'
    ? {
        lawReference: `Ley 37/2003 y Protocolo VIMUME 40 Hz (< ${LIMITE_SPL_DB} dB SPL)`,
        maxDba: LIMITE_SPL_DB,
        wattsPerPax: WATTS_PER_PAX,
        telemetricLimiterRequired: true,
      }
    : {
        lawReference: `Ley 37/2003 del Ruido y CTE DB-HR (< ${LIMITE_SPL_DB} dB SPL)`,
        maxDba: LIMITE_SPL_DB,
        wattsPerPax: WATTS_PER_PAX,
        telemetricLimiterRequired: true,
      };

  const sroiRatio = 4.85;
  const socialReturnEur = Math.round(amountEur * sroiRatio * 100) / 100;
  const vimumeReturnEur = Math.round(amountEur * SPLIT_SOBERANO.vimume * 100) / 100;

  return {
    valid: true,
    expedienteId,
    municipality: req.municipality,
    province: req.province,
    cpvCode: cpv.code,
    cpvDescription: cpv.description,
    officialCpvCodes: OFFICIAL_B2G_CPV_CODES,
    programType: req.programType,
    amountEur,
    maxLegalCeilingEur: LIMITE_B2G_LCSP_EUR,
    preventiveCeilingEur: AJUSTE_PREVENTIVO_B2G_EUR,
    acousticProtocol,
    legalJustificationNonFractioning: `Se justifica la necesidad puntual e individualizada de la prestación en ${req.municipality} (${req.province}) para fecha ${req.eventDateIso}. No concurre fraccionamiento del objeto del contrato (Art. 118 LCSP, techo preventivo ${AJUSTE_PREVENTIVO_B2G_EUR.toFixed(2)} € < ${LIMITE_B2G_LCSP_EUR.toFixed(2)} €) por responder a una necesidad artística única, singular y no recurrente en el ejercicio presupuestario.`,
    socialImpactSroi: {
      ratio: sroiRatio,
      socialReturnEur,
      odsGoals: [3, 8, 11],
    },
    vimumeSocialReturn: {
      splitPercentage: vimumePct,
      amountEur: vimumeReturnEur,
      cpvCode: '85312100-0',
      clause: `Cláusula de Retorno Social VIMUME: ${vimumePct}% del Split Soberano (${vimumeReturnEur.toFixed(2)} €) destinado a neuroacústica senior 40 Hz y accesibilidad universal bajo CPV 85312100-0.`,
    },
    contactDispatch: {
      phone: CENTRALITA_EAR_OS,
      depositDeductibleEur: DEPOSITO_STRIPE_EUR,
    },
  };
}

/**
 * Calcula la cascada de relevo de 15 minutos para Mariachis & Grupos de Alta Demanda.
 */
export function buildMariachiRelayCascade(
  bookingId: string,
  province: string,
  candidateGroups: Array<{ id: string; name: string; phone: string }>
): MariachiRelayCascade {
  const roster: MariachiRelayProvider[] = candidateGroups.map((g, idx) => ({
    id: g.id,
    groupName: g.name,
    province,
    phone: g.phone,
    maskedPhone: g.phone.length > 4 ? `+34 *** *** ${g.phone.slice(-3)}` : '+34 *** *** ***',
    priorityOrder: idx + 1,
    timeoutMinutes: 15,
  }));

  return {
    bookingId,
    province,
    depositLockedEur: DEPOSITO_STRIPE_EUR,
    slaTimeoutMinutes: 15,
    roster,
  };
}

/** Devuelve la agrupación activa según los minutos transcurridos en el ping de servicio */
export function getActiveRelayProvider(cascade: MariachiRelayCascade, elapsedMinutes: number): MariachiRelayProvider | null {
  if (cascade.roster.length === 0) return null;
  const index = Math.floor(elapsedMinutes / cascade.slaTimeoutMinutes);
  return index < cascade.roster.length ? cascade.roster[index] : null;
}
