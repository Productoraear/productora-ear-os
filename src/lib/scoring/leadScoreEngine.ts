/**
 * 🏛️ INSTITUTIONAL & B2G LEAD SCORE ENGINE (ART. 118 LCSP < 14.250 €)
 * Bloque B0.08 — Detección algorítmica de dominios gubernamentales y scoring de prioridad.
 */

import { SAFE_LCSP_CEILING_EUR } from '@/lib/constants/ear-os-ssot';

export interface LeadInput {
  email?: string;
  phone?: string;
  name?: string;
  organizationName?: string;
  budgetEur?: number;
  isInstitutional?: boolean;
  eventDate?: string;
  province?: string;
  notes?: string;
}

export interface LeadScoreResult {
  score: number; // 0 - 100
  tier: 'CRITICAL_B2G' | 'VIP_PRIVATE' | 'STANDARD' | 'LOW';
  isGovDomain: boolean;
  govDomainDetected?: string;
  isContractorUnder15k: boolean;
  scoringFactors: string[];
  recommendedAction: string;
}

const GOV_DOMAIN_REGEX = /(?:\.gob\.es|\.es|ayto|ayuntamiento|diputacion|diputacio|junta|cabildo|consell|gobierno|madrid\.es|bcn\.cat|gencat\.cat|juntadeandalucia\.es)/i;

export function calculateLeadScore(input: LeadInput): LeadScoreResult {
  let score = 30; // Score base
  const factors: string[] = [];

  const email = (input.email || '').toLowerCase().trim();
  const org = (input.organizationName || '').toLowerCase();
  const notes = (input.notes || '').toLowerCase();
  const budget = Number(input.budgetEur || 0);

  // 1. Detección de dominio o entidad gubernamental / B2G
  const domainMatch = email.match(/@([\w.-]+\.[a-z]{2,})/i);
  const domain = domainMatch ? domainMatch[1] : '';

  const isGovDomain = GOV_DOMAIN_REGEX.test(domain) || GOV_DOMAIN_REGEX.test(org) || GOV_DOMAIN_REGEX.test(notes);

  if (isGovDomain) {
    score += 45;
    factors.push(`Dominio/Entidad Institucional B2G detectado: ${domain || org}`);
  }

  // 2. Encaje en Contrato Menor B2G (Art. 118 LCSP < 14.250 € sin IVA)
  const isContractorUnder15k = budget > 0 && budget <= SAFE_LCSP_CEILING_EUR;
  if (isGovDomain && isContractorUnder15k) {
    score += 20;
    factors.push(`Presupuesto en rango de Adjudicación Directa B2G (${budget} € <= ${SAFE_LCSP_CEILING_EUR.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €)`);
  } else if (budget >= 3000) {
    score += 15;
    factors.push(`Presupuesto alto (${budget} €)`);
  } else if (budget >= 350) {
    score += 10;
    factors.push(`Presupuesto estándar (${budget} €)`);
  }

  // 3. Teléfono verificado
  if (input.phone && input.phone.replace(/\D/g, '').length >= 9) {
    score += 10;
    factors.push('Teléfono de contacto verificado');
  }

  // 4. Ubicación prioritaria
  if (input.province && /(Madrid|Toledo|Guadalajara|Ciudad Real|Cuenca|Segovia|Ávila)/i.test(input.province)) {
    score += 5;
    factors.push(`Provincia de cobertura directa Hub Méntrida: ${input.province}`);
  }

  const finalScore = Math.min(100, Math.max(0, score));

  let tier: LeadScoreResult['tier'] = 'STANDARD';
  let recommendedAction = 'Responder por email o WhatsApp estándar en < 24h.';

  if (finalScore >= 80 || isGovDomain) {
    tier = 'CRITICAL_B2G';
    recommendedAction = '🚨 ATENCIÓN INMEDIATA B2G: Llamar o enviar mensaje WhatsApp directo desde Centralita (+34 693 693 048) en < 15 min.';
  } else if (finalScore >= 65) {
    tier = 'VIP_PRIVATE';
    recommendedAction = '⭐ PRIORIDAD ALTA: Despachar propuesta formal con depósito Price-Lock 100 € en Stripe.';
  } else if (finalScore < 40) {
    tier = 'LOW';
    recommendedAction = 'Nivel de prioridad bajo. Enviar catálogo automatizado.';
  }

  return {
    score: finalScore,
    tier,
    isGovDomain,
    govDomainDetected: isGovDomain ? (domain || org) : undefined,
    isContractorUnder15k,
    scoringFactors: factors,
    recommendedAction
  };
}

export type FunnelTemperature = 'FRIO' | 'TIBIO' | 'LISTO';

export const FUNNEL_TEMP_STORAGE_KEY = 'ear_os_funnel_temperature';
export const FUNNEL_TEMP_EVENT = 'ear:funnel-temperature';

export function resolveTemperatureFromScore(score: number): FunnelTemperature {
  if (score >= 65) return 'LISTO';
  if (score >= 40) return 'TIBIO';
  return 'FRIO';
}

export function readClientFunnelTemperature(): FunnelTemperature {
  if (typeof window === 'undefined') return 'FRIO';
  try {
    const raw = window.sessionStorage.getItem(FUNNEL_TEMP_STORAGE_KEY);
    if (raw === 'TIBIO' || raw === 'LISTO') return raw;
    return 'FRIO';
  } catch {
    return 'FRIO';
  }
}

export function writeClientFunnelTemperature(temp: FunnelTemperature): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readClientFunnelTemperature();
    const rank: Record<FunnelTemperature, number> = { FRIO: 0, TIBIO: 1, LISTO: 2 };
    if (rank[temp] > rank[current]) {
      window.sessionStorage.setItem(FUNNEL_TEMP_STORAGE_KEY, temp);
      window.dispatchEvent(new CustomEvent(FUNNEL_TEMP_EVENT, { detail: temp }));
    }
  } catch {
    // ignore storage restriction
  }
}

export interface SilentTemperatureCta {
  readonly temperature: FunnelTemperature;
  readonly primaryLabel: string;
  readonly secondaryLabel: string;
  readonly href: string;
}

export function resolveSilentTemperatureCta(input: {
  score?: number;
  temperature?: FunnelTemperature;
  vertical?: string;
  subsector?: string;
  province?: string;
  providerSlug?: string;
}): SilentTemperatureCta {
  const temperature =
    input.temperature ??
    (typeof input.score === 'number'
      ? resolveTemperatureFromScore(input.score)
      : readClientFunnelTemperature());

  const params = new URLSearchParams();
  if (input.vertical) params.set('vertical', input.vertical);
  if (input.subsector) params.set('subsector', input.subsector);
  if (input.province) params.set('provincia', input.province);
  if (input.providerSlug) params.set('proveedor', input.providerSlug);
  const qs = params.toString();
  const href = qs ? `/presupuesto?${qs}` : '/presupuesto';

  if (temperature === 'LISTO') {
    return {
      temperature,
      primaryLabel: 'Bloquear fecha 100 € (sin cargo si no hay disponibilidad)',
      secondaryLabel: 'Formalizar reserva',
      href,
    };
  }
  if (temperature === 'TIBIO') {
    return {
      temperature,
      primaryLabel: 'Ver precio cerrado',
      secondaryLabel: 'Desbloquear contacto directo 10 €',
      href,
    };
  }
  return {
    temperature: 'FRIO',
    primaryLabel: 'Presupuesto gratis',
    secondaryLabel: 'Explorar disponibilidad',
    href,
  };
}
