/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS — COMPILADOR DE PLIEGO MENOR ART. 118 LCSP (<15.000 €)
 * ════════════════════════════════════════════════════════════════════════════
 * Memoria técnica justificativa para contratación directa en el Sector Público:
 *  - Ley 9/2017 de Contratos del Sector Público (LCSP).
 *  - Justificación de la necesidad y no fraccionamiento del objeto del contrato.
 *  - Certificación de solvencia técnica, rider acústico y compromiso VIMUME.
 * ════════════════════════════════════════════════════════════════════════════
 */

import crypto from 'node:crypto';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  LIMITE_B2G_LCSP_EUR,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
  VAT_RATE,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import {
  assertMinorContractPreventiveCeiling,
  B2GLcspPreventiveCeilingError,
  OFFICIAL_B2G_CPV_CODES,
  type OfficialCpvCode,
  type OfficialCpvEntry,
} from './municipal-fast-track-engine';
import {
  buildPlacspFourBlocks,
  classifyB2gContract,
  type B2gContractClassification,
  type PlacspFourBlocks,
} from './placsp-dossier-shared';

export { OFFICIAL_B2G_CPV_CODES, B2GLcspPreventiveCeilingError, buildPlacspFourBlocks, classifyB2gContract };
export type { OfficialCpvCode, OfficialCpvEntry, B2gContractClassification, PlacspFourBlocks };

export interface PliegoLcspInput {
  expedienteNumber?: string;
  ayuntamientoName: string;
  concejalía: string;
  dir3Code: string;
  eventName: string;
  eventDate: string;
  serviceDescription: string;
  baseAmountEur: number;
  vatRatePercent?: number;
  contractorName: string;
  contractorCif: string;
  contractorAddress: string;
  cpvCodes?: readonly OfficialCpvCode[];
  estimatedAttendees?: number;
}

export interface PliegoAcousticTechnicalMemory {
  lawReference: string;
  wattsPerPax: number;
  maxSplDb: number;
  estimatedAttendees: number | null;
  requiredPowerWatts: number | null;
  summary: string;
}

export interface PliegoVimumeSocialReturn {
  splitPercentage: number;
  amountEur: number;
  cpvReference: OfficialCpvCode;
  clause: string;
}

export interface PliegoLcspDocument {
  expedienteNumber: string;
  header: {
    ayuntamiento: string;
    concejalia: string;
    dir3: string;
  };
  objectContract: {
    title: string;
    description: string;
    date: string;
  };
  cpvCodes: readonly OfficialCpvEntry[];
  economicBreakdown: {
    baseAmountEur: number;
    vatRatePercent: number;
    vatAmountEur: number;
    totalContractEur: number;
    preventiveCeilingEur: number;
    legalLimitEur: number;
    isUnderPreventiveCeiling: boolean;
    isUnderMinorLimit: boolean; // Must be true (< 15.000 €)
  };
  acousticTechnicalMemory: PliegoAcousticTechnicalMemory;
  vimumeSocialReturn: PliegoVimumeSocialReturn;
  legalClauses: string[];
  contractClassification: B2gContractClassification;
  placspFourBlocks: PlacspFourBlocks;
  contractor: {
    name: string;
    cif: string;
    address: string;
  };
  sha256Seal: string;
  compiledAt: string;
}

function resolveCpvSelection(requestedCodes?: readonly OfficialCpvCode[]): readonly OfficialCpvEntry[] {
  if (!requestedCodes || requestedCodes.length === 0) {
    return OFFICIAL_B2G_CPV_CODES;
  }
  const selectedSet = new Set<OfficialCpvCode>(requestedCodes);
  const matched = OFFICIAL_B2G_CPV_CODES.filter((entry) => selectedSet.has(entry.code));
  if (matched.length === 0) {
    throw new Error('CPV_INVALIDO_LCSP: Debe vincular al menos un código CPV oficial de contratación menor.');
  }
  return matched;
}

export function compilePliegoMenorLcsp(input: PliegoLcspInput): PliegoLcspDocument {
  // Guard fail-closed: error explícito si supera AJUSTE_PREVENTIVO_B2G_EUR (14.250 €) sin recorte silencioso.
  const baseAmountEur = assertMinorContractPreventiveCeiling(input.baseAmountEur);

  const vatRate = input.vatRatePercent ?? Math.round(VAT_RATE * 100);
  const vatAmountEur = Math.round(baseAmountEur * (vatRate / 100) * 100) / 100;
  const totalContractEur = Math.round((baseAmountEur + vatAmountEur) * 100) / 100;

  const cpvCodes = resolveCpvSelection(input.cpvCodes);
  const cpvSummary = cpvCodes.map((entry) => `${entry.code} (${entry.title})`).join(' · ');

  const estimatedAttendees =
    input.estimatedAttendees !== undefined && Number.isFinite(input.estimatedAttendees) && input.estimatedAttendees > 0
      ? Math.round(input.estimatedAttendees)
      : null;
  const requiredPowerWatts = estimatedAttendees !== null ? estimatedAttendees * WATTS_PER_PAX : null;

  const vimumePct = Math.round(SPLIT_SOBERANO.vimume * 100);
  const vimumeAmountEur = Math.round(baseAmountEur * SPLIT_SOBERANO.vimume * 100) / 100;

  const acousticTechnicalMemory: PliegoAcousticTechnicalMemory = {
    lawReference: 'Ley 37/2003 del Ruido',
    wattsPerPax: WATTS_PER_PAX,
    maxSplDb: LIMITE_SPL_DB,
    estimatedAttendees,
    requiredPowerWatts,
    summary:
      `Memoria Técnica Acústica: dimensionamiento de ${WATTS_PER_PAX} W/pax` +
      (requiredPowerWatts !== null && estimatedAttendees !== null
        ? ` (${requiredPowerWatts} W totales para ${estimatedAttendees} asistentes)`
        : '') +
      ` con limitador sonométrico homologado < ${LIMITE_SPL_DB} dB SPL conforme a la Ley 37/2003 del Ruido.`,
  };

  const vimumeSocialReturn: PliegoVimumeSocialReturn = {
    splitPercentage: vimumePct,
    amountEur: vimumeAmountEur,
    cpvReference: '85312100-0',
    clause: `Cláusula de Retorno Social VIMUME: ${vimumePct}% del Split Soberano (${vimumeAmountEur.toFixed(2)} €) asignado a programas socioculturales, neuroacústica senior 40 Hz y accesibilidad universal (CPV 85312100-0).`,
  };

  const expedienteNumber =
    input.expedienteNumber ??
    `EXP-LCSP-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const legalClauses = [
    `Conformidad con el Artículo 118 de la Ley 9/2017 (LCSP) para contratos menores de servicios cuyo valor estimado es inferior a ${LIMITE_B2G_LCSP_EUR.toFixed(2)} € y cumple el techo preventivo operativo de ${AJUSTE_PREVENTIVO_B2G_EUR.toFixed(2)} €.`,
    `Codificación CPV oficial vinculada al expediente: ${cpvSummary}.`,
    'Declaración expresa de que el contratista no ha suscrito más contratos menores que individual o conjuntamente superen la cifra fijada legalmente.',
    'Certificación de hallarse al corriente en el cumplimiento de las obligaciones tributarias con la AEAT y con la Seguridad Social.',
    acousticTechnicalMemory.summary,
    vimumeSocialReturn.clause,
  ];

  const hashContent = `${expedienteNumber}:${input.ayuntamientoName}:${baseAmountEur}:${input.contractorCif}:${input.eventDate}:${cpvCodes.map((c) => c.code).join(',')}:${WATTS_PER_PAX}:${LIMITE_SPL_DB}:${vimumeAmountEur}`;
  const sha256Seal = crypto.createHash('sha256').update(hashContent).digest('hex');

  const placspFourBlocks = buildPlacspFourBlocks({
    expedienteNumber,
    ayuntamientoName: input.ayuntamientoName,
    concejalia: input.concejalía,
    dir3Code: input.dir3Code,
    eventName: input.eventName,
    eventDate: input.eventDate,
    serviceDescription: input.serviceDescription,
    baseAmountEur,
    cpvSummary,
    contractorName: input.contractorName,
  });

  return {
    expedienteNumber,
    header: {
      ayuntamiento: input.ayuntamientoName,
      concejalia: input.concejalía,
      dir3: input.dir3Code,
    },
    objectContract: {
      title: input.eventName,
      description: input.serviceDescription,
      date: input.eventDate,
    },
    cpvCodes,
    economicBreakdown: {
      baseAmountEur,
      vatRatePercent: vatRate,
      vatAmountEur,
      totalContractEur,
      preventiveCeilingEur: AJUSTE_PREVENTIVO_B2G_EUR,
      legalLimitEur: LIMITE_B2G_LCSP_EUR,
      isUnderPreventiveCeiling: baseAmountEur <= AJUSTE_PREVENTIVO_B2G_EUR,
      isUnderMinorLimit: baseAmountEur < LIMITE_B2G_LCSP_EUR,
    },
    acousticTechnicalMemory,
    vimumeSocialReturn,
    legalClauses,
    contractClassification: placspFourBlocks.classification,
    placspFourBlocks,
    contractor: {
      name: input.contractorName,
      cif: input.contractorCif,
      address: input.contractorAddress,
    },
    sha256Seal,
    compiledAt: new Date().toISOString(),
  };
}
