import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  LIMITE_B2G_LCSP_EUR,
  LIMITE_SPL_DB,
  VAT_RATE,
} from '@/lib/constants/ear-os-ssot';

export type B2gContractClassification =
  | 'PRIVADO_CONTRATO_MENOR'
  | 'SERVICIOS_SUMINISTROS_ABIERTO_SIMPLIFICADO';

export interface PlacspFourBlocksInput {
  readonly expedienteNumber: string;
  readonly ayuntamientoName: string;
  readonly concejalia: string;
  readonly dir3Code: string;
  readonly eventName: string;
  readonly eventDate: string;
  readonly serviceDescription: string;
  readonly baseAmountEur: number;
  readonly cpvSummary: string;
  readonly contractorName?: string;
}

export interface PlacspFourBlocks {
  readonly classification: B2gContractClassification;
  readonly classificationLabel: string;
  readonly baseAmountCents: number;
  readonly vatAmountCents: number;
  readonly totalContractCents: number;
  readonly faceRoutingChannel: string;
  readonly memoriaJustificativa: string;
  readonly informeNecesidadInsuficiencia: string;
  readonly acuerdoIniciacion: string;
  readonly borradorDecretoAprobacion: string;
}

export function classifyB2gContract(baseAmountEur: number): B2gContractClassification {
  const baseCents = Math.round(baseAmountEur * 100);
  const preventiveCeilingCents = Math.round(AJUSTE_PREVENTIVO_B2G_EUR * 100);
  return baseCents <= preventiveCeilingCents
    ? 'PRIVADO_CONTRATO_MENOR'
    : 'SERVICIOS_SUMINISTROS_ABIERTO_SIMPLIFICADO';
}

export function buildPlacspFourBlocks(input: PlacspFourBlocksInput): PlacspFourBlocks {
  const baseAmountCents = Math.max(0, Math.round(input.baseAmountEur * 100));
  const vatAmountCents = Math.round(baseAmountCents * VAT_RATE);
  const totalContractCents = baseAmountCents + vatAmountCents;
  const classification = classifyB2gContract(input.baseAmountEur);
  const contractor = input.contractorName?.trim() || 'Productora EAR Audiovisual S.L.';
  const dir3Clean = input.dir3Code.trim().toUpperCase() || 'DIR3-PENDIENTE';

  const baseEurFmt = (baseAmountCents / 100).toFixed(2);
  const totalEurFmt = (totalContractCents / 100).toFixed(2);

  const classificationLabel =
    classification === 'PRIVADO_CONTRATO_MENOR'
      ? `Contrato Privado / Menor Art. 118 LCSP (<= ${AJUSTE_PREVENTIVO_B2G_EUR.toFixed(2)} € base)`
      : `Procedimiento Abierto Simplificado de Servicios/Suministros (> ${AJUSTE_PREVENTIVO_B2G_EUR.toFixed(2)} € / límite ${LIMITE_B2G_LCSP_EUR.toFixed(2)} €)`;

  return {
    classification,
    classificationLabel,
    baseAmountCents,
    vatAmountCents,
    totalContractCents,
    faceRoutingChannel: `FACe / Facturae v3.2.2 · DIR3 ${dir3Clean}`,
    memoriaJustificativa: [
      `MEMORIA JUSTIFICATIVA · EXPEDIENTE ${input.expedienteNumber}`,
      `Órgano de contratación: ${input.ayuntamientoName} (${input.concejalia}) · Código DIR3: ${dir3Clean}.`,
      `Objeto del contrato: ${input.eventName} (${input.eventDate}) — ${input.serviceDescription}.`,
      `Clasificación LCSP: ${classificationLabel}. Codificación CPV: ${input.cpvSummary}.`,
      `Presupuesto base sin IVA: ${baseEurFmt} € · Total con IVA: ${totalEurFmt} € (sin fraccionamiento del objeto contractual).`,
    ].join('\n'),
    informeNecesidadInsuficiencia: [
      `INFORME DE NECESIDAD E INSUFICIENCIA DE MEDIOS`,
      `Se acredita la necesidad pública cultural/social para ${input.eventName} en ${input.ayuntamientoName}.`,
      `El consistorio no dispone de medios propios suficientes (escenarios, microfonía homologada, artistas en cartel ni limitadores < ${LIMITE_SPL_DB} dB SPL Ley 37/2003), justificando la contratación externa con ${contractor}.`,
    ].join('\n'),
    acuerdoIniciacion: [
      `ACUERDO DE INICIACIÓN DEL EXPEDIENTE`,
      `1. Incoar expediente ${input.expedienteNumber} por importe base de ${baseEurFmt} € (IVA aparte) bajo ${classificationLabel}.`,
      `2. Reservar retención de crédito vinculada a la aplicación presupuestaria de ${input.concejalia}.`,
      `3. Incorporar declaración responsable y verificación tributaria/SS del adjudicatario.`,
    ].join('\n'),
    borradorDecretoAprobacion: [
      `BORRADOR DE DECRETO / RESOLUCIÓN DE APROBACIÓN DEL GASTO`,
      `Visto el expediente ${input.expedienteNumber}, la Memoria Justificativa y la acreditación de insuficiencia de medios:`,
      `RESUELVO: Aprobar el gasto de ${baseEurFmt} € + IVA (${totalEurFmt} € total), adjudicar a ${contractor} y habilitar la tramitación de factura electrónica vía FACe con código DIR3 ${dir3Clean}.`,
    ].join('\n'),
  };
}
