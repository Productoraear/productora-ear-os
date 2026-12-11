/**
 * ════════════════════════════════════════════════════════════════════════════
 * TRIAJE POLIMÓRFICO DEL CONTEXTO RAG DE WHATSAPP (+34 693 693 048)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva Omega §3 · Sutura del Roster Diamante Rojo y Paciente Cero con
 * la Centralita Oficial EAR OS (+34 693 693 048):
 *   1. Boda       -> Protocolo de gala nupcial (12 W/pax, 350 € solista / 750 € quinteto, fianza 100 €).
 *   2. Empresa    -> Factura NIF, seguro RC y formatos 6+ músicos con audio multipista.
 *   3. Gobierno   -> Expediente Contrato Menor Art. 118 LCSP (< 14.250 €), FACe y Doble Impacto VIMUME.
 *   4. Familia    -> Particular para su madre / homenaje: serenata de 350 € con ramo de flores y sombreros.
 *   5. Arsenal    -> Rider técnico Bose F1 Model 812, Shure Axient Digital y control Ley 37/2003.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SAFE_LCSP_CEILING_EUR,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import { PRICING_CATALOG } from '@/lib/constants/pricing-catalog';
import type { MacroVertical } from '@/lib/taxonomy/universal-taxonomy-router';
import {
  OTZARRETA_KNOWLEDGE_BASE,
  OTZARRETA_MAPS_URL,
  resolveOtzarretaQuery,
  type ProviderKnowledgeBase,
  type ProviderResolutionResult,
} from '@/lib/rag/provider-context';

export {
  OTZARRETA_KNOWLEDGE_BASE,
  OTZARRETA_MAPS_URL,
  resolveOtzarretaQuery,
  type ProviderKnowledgeBase,
  type ProviderResolutionResult,
};

export interface WhatsAppVerticalTriageResult {
  readonly vertical: MacroVertical;
  readonly matched: boolean;
  readonly protocolCode:
    | 'PROTOCOLO_GALA_NUPCIAL'
    | 'PROTOCOLO_CORPORATIVO_MULTIPISTA'
    | 'PROTOCOLO_B2G_LCSP_VIMUME'
    | 'PROTOCOLO_SERENATA_MADRE_FLORES'
    | 'PROTOCOLO_ARSENAL_BOSE_SPL';
  readonly centralitaPhone: string;
  readonly recommendedBasePriceEur: number;
  readonly depositEur: number;
  readonly splitRatio: {
    readonly artista: number;
    readonly earOs: number;
    readonly vimume: number;
  };
  readonly reply: string;
  readonly ctaUrl: string;
}

function normalizeQuery(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Clasifica determinísticamente la intención entrante de WhatsApp (+34 693 693 048)
 * hacia una de las 5 Macro-Verticales y devuelve la prescripción canónica (§3).
 */
export function triageWhatsAppVerticalContext(
  rawQuery: string,
): WhatsAppVerticalTriageResult {
  const q = normalizeQuery(rawQuery);
  const cleanCentralita = CENTRALITA_EAR_OS.replace(/\D/g, '');
  const quintetoEur = PRICING_CATALOG['quinteto-750-mariachi']?.basePrice ?? 750;
  const grupo6Eur = PRICING_CATALOG['grupo-6-mariachi']?.basePrice ?? 600;
  const grupo9Eur = PRICING_CATALOG['grupo-9-mariachi-pro']?.basePrice ?? 900;
  const grupoMonumentalEur = PRICING_CATALOG['grupo-13-mariachi-premium']?.basePrice ?? 1300;

  // 1. Ayuntamientos / Gobiernos / B2G Art. 118 LCSP + VIMUME
  if (
    /\b(?:ayuntamiento|concejalia|alcaldia|b2g|licitacion|lcsp|art\.?\s*118|contrato\s+menor|face|facturae|dir3|fiestas\s+patronales|plaza\s+mayor|centro\s+de\s+mayores|vimume|diputacion)\b/.test(
      q,
    )
  ) {
    return {
      vertical: 'gobiernos',
      matched: true,
      protocolCode: 'PROTOCOLO_B2G_LCSP_VIMUME',
      centralitaPhone: CENTRALITA_EAR_OS,
      recommendedBasePriceEur: grupoMonumentalEur,
      depositEur: DEPOSITO_STRIPE_EUR,
      splitRatio: SPLIT_SOBERANO,
      reply: `Centralita Institucional EAR OS (${CENTRALITA_EAR_OS}): prescribimos expediente directo de Contrato Menor Art. 118 LCSP (techo preventivo ${SAFE_LCSP_CEILING_EUR.toLocaleString('es-ES')} € sin IVA) con facturación electrónica FACe/DIR3 y Programa Doble Impacto (Concierto en Plaza Mayor + sesión terapéutica VIMUME en Centro de Mayores).`,
      ctaUrl: `https://wa.me/${cleanCentralita}?text=${encodeURIComponent('Hola Centralita EAR OS, solicito memoria técnica Art. 118 LCSP y Programa VIMUME.')}`,
    };
  }

  // 2. Empresas / MICE / Corporativo (Factura NIF + formatos 6+ con audio multipista)
  if (
    /\b(?:empresa|empresas|corporativ|congreso|convencion|mice|factura|cif|nif|cena\s+de\s+empresa|evento\s+empresarial|marca|agencia|directivos)\b/.test(
      q,
    )
  ) {
    return {
      vertical: 'empresas',
      matched: true,
      protocolCode: 'PROTOCOLO_CORPORATIVO_MULTIPISTA',
      centralitaPhone: CENTRALITA_EAR_OS,
      recommendedBasePriceEur: grupo6Eur,
      depositEur: DEPOSITO_STRIPE_EUR,
      splitRatio: SPLIT_SOBERANO,
      reply: `Centralita Corporativa EAR OS (${CENTRALITA_EAR_OS}): emitimos factura oficial con NIF, seguro de Responsabilidad Civil (1.000.000 €) y formatos de 6+ músicos en riguroso directo (desde ${grupo6Eur} € agrupación de 6 y ${grupo9Eur} € ensamble de 9) con rider Bose F1 y grabación de audio multipista. Bloqueo de fecha con fianza deducible de ${DEPOSITO_STRIPE_EUR} €.`,
      ctaUrl: `https://wa.me/${cleanCentralita}?text=${encodeURIComponent('Hola Centralita EAR OS, solicito propuesta corporativa con factura NIF y formato 6+ con audio multipista.')}`,
    };
  }

  // 3. Familia / Particular para su madre / Serenata / Cumpleaños / Aniversario
  if (
    /\b(?:madre|mama|padre|abuel|serenata|cumpleanos|aniversario|bodas\s+de\s+oro|sorpresa|particular|familia|comunion|bautizo|homenaje|flores|ramo)\b/.test(
      q,
    )
  ) {
    return {
      vertical: 'familia',
      matched: true,
      protocolCode: 'PROTOCOLO_SERENATA_MADRE_FLORES',
      centralitaPhone: CENTRALITA_EAR_OS,
      recommendedBasePriceEur: TARIFA_BASE_SOLISTA_EUR,
      depositEur: DEPOSITO_STRIPE_EUR,
      splitRatio: SPLIT_SOBERANO,
      reply: `Centralita Familiar EAR OS (${CENTRALITA_EAR_OS}): para homenajear a tu madre o familiar ofrecemos la Serenata Sorpresa de Gala por ${TARIFA_BASE_SOLISTA_EUR} € (voz tenor Edwin Agudelo en directo), incluyendo ramo de flores de cortesía, photocall con sombreros charros y dedicatoria personalizada. Bloquea tu fecha con ${DEPOSITO_STRIPE_EUR} € deducibles.`,
      ctaUrl: `https://wa.me/${cleanCentralita}?text=${encodeURIComponent('Hola Centralita EAR OS, quiero reservar la serenata de 350 € con ramo de flores incluido.')}`,
    };
  }

  // 4. Arsenal técnico / Sonorización / Alquiler Bose
  if (
    /\b(?:arsenal|alquiler\s+sonido|bose\s+f1|shure\s+axient|pantallas?\s+led|rider\s+tecnico|sonorizacion|altavoces|twinkly)\b/.test(
      q,
    ) &&
    !/\b(?:boda|enlace|novios|nupcial)\b/.test(q)
  ) {
    return {
      vertical: 'arsenal',
      matched: true,
      protocolCode: 'PROTOCOLO_ARSENAL_BOSE_SPL',
      centralitaPhone: CENTRALITA_EAR_OS,
      recommendedBasePriceEur: TARIFA_BASE_SOLISTA_EUR,
      depositEur: DEPOSITO_STRIPE_EUR,
      splitRatio: SPLIT_SOBERANO,
      reply: `Centralita Técnica EAR OS (${CENTRALITA_EAR_OS}): desplegamos sistemas Line Array Bose F1 Model 812, microfonía Shure Axient Digital y mezcla XR18 calibrados a ${WATTS_PER_PAX} W/pax bajo normativa acústica Ley 37/2003 (< 75 dB SPL). Reserva técnica con depósito de ${DEPOSITO_STRIPE_EUR} €.`,
      ctaUrl: `https://wa.me/${cleanCentralita}?text=${encodeURIComponent('Hola Centralita EAR OS, solicito rider técnico y sonorización Bose F1.')}`,
    };
  }

  // 5. Bodas / Gala Nupcial (Explícita o fallback por defecto nupcial)
  const isExplicitWedding = /\b(?:boda|bodas|novios|novia|novio|nupcial|enlace|ceremonia|coctel|banquete)\b/.test(
    q,
  );

  return {
    vertical: 'bodas',
    matched: isExplicitWedding,
    protocolCode: 'PROTOCOLO_GALA_NUPCIAL',
    centralitaPhone: CENTRALITA_EAR_OS,
    recommendedBasePriceEur: TARIFA_BASE_SOLISTA_EUR,
    depositEur: DEPOSITO_STRIPE_EUR,
    splitRatio: SPLIT_SOBERANO,
    reply: `Protocolo de Gala Nupcial EAR OS (${CENTRALITA_EAR_OS}): diseñamos la banda sonora de vuestra boda (ceremonia, cóctel y banquete) a ${WATTS_PER_PAX} W/pax desde ${TARIFA_BASE_SOLISTA_EUR} € (Solista de Gala) o ${quintetoEur} € (Quinteto Imperial), con bloqueo de fecha en exclusiva mediante depósito Stripe Price-Lock de ${DEPOSITO_STRIPE_EUR} € (100% deducible).`,
    ctaUrl: `https://wa.me/${cleanCentralita}?text=${encodeURIComponent('Hola Centralita EAR OS, solicito el protocolo de gala nupcial y disponibilidad de fecha.')}`,
  };
}
