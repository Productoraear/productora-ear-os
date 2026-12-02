/**
 * ════════════════════════════════════════════════════════════════════════════
 * ANTI-HALLUCINATION FIREWALL — MAMPARO 3: CORTAFUEGOS DETERMINISTA POR TENANT
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (Nivel 5 · Doctrina Palantir / Stripe):
 * Interceptor estricto en el pipeline de respuesta antes de emitir a Web o WhatsApp,
 * con aislamiento duro de espacio aéreo por `tenantId` / `providerSlug`:
 *
 *  - Si `providerSlug === 'otzarreta'` (o ruta `/otzarreta`): valida
 *    EXCLUSIVAMENTE contra precios oficiales de Otzarreta (0, 0.00, 2.50, 100,
 *    145, 155, 165, 173, 185 y menús oficiales del dossier de Derio).
 *  - PROHIBICIÓN ABSOLUTA: si el cortafuegos purga una respuesta en `/otzarreta`,
 *    el fallback JAMÁS menciona a Edwin Agudelo, mariachis ni tarifas 350 €/550 €;
 *    emite el fallback oficial de sala con derivación a Centralita Oficial EAR OS (+34 693 693 048).
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_EUR_PER_KM,
  SUPLEMENTO_HOTEL_EUR,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
  EZKERTZA_DAILY_AND_SPECIAL_MENUS,
  OTZARRETA_COMMUNION_MENUS,
  OTZARRETA_GROUP_MENUS,
  OTZARRETA_WEDDING_MENUS,
} from '@/lib/constants/otzarreta-entity';
import type { SovereignQuoteBreakdown } from './sovereign-agentic-tools';

export interface FirewallCheckResult {
  readonly passed: boolean;
  readonly sanitizedText: string;
  readonly detectedAmounts: readonly number[];
  readonly unauthorizedAmounts: readonly number[];
  readonly correctedReason: string | null;
}

export interface FirewallScopeOptions {
  readonly providerSlug?: string | null;
  readonly pathname?: string | null;
}

const OTZARRETA_TENANT_RE = /(?:^|\/)(?:otzarreta|restaurante-otzarreta|restaurante-eduardo-martinez)(?:\/|$|\?)/i;

export function isOtzarretaFirewallScope(options?: FirewallScopeOptions): boolean {
  const slug = (options?.providerSlug ?? '').trim();
  const pathname = (options?.pathname ?? '').trim();
  if (/^(?:restaurante-)?otzarreta$/i.test(slug)) return true;
  return OTZARRETA_TENANT_RE.test(pathname);
}

/** Importes oficiales exclusivos del caserío Ezkertza Berria & Otzarreta (Derio). */
const OTZARRETA_AUTHORIZED_AMOUNTS = new Set<number>([
  0,
  0.0,
  2.5,
  40,
  DEPOSITO_STRIPE_EUR, // 100
  145,
  155,
  165,
  173,
  185,
  ...OTZARRETA_WEDDING_MENUS.map((m) => m.priceEur ?? -1).filter((p) => p >= 0),
  ...OTZARRETA_COMMUNION_MENUS.flatMap((m) => [m.price2026Eur, m.price2027Eur]).filter((p) => p >= 0),
  ...OTZARRETA_GROUP_MENUS.map((m) => m.priceEur).filter((p) => p >= 0),
  ...EZKERTZA_DAILY_AND_SPECIAL_MENUS.map((m) => m.priceEur ?? -1).filter((p) => p >= 0),
]);

/** Conjunto base de importes canónicos generales fuera de un tenant confinado. */
const CANONICAL_AUTHORIZED_AMOUNTS = new Set<number>([
  0,
  TARIFA_BASE_SOLISTA_EUR, // 350
  TARIFA_ESTANDAR_SOLISTA_EUR, // 550
  DEPOSITO_STRIPE_EUR, // 100
  SUPLEMENTO_HOTEL_EUR, // 80
  LOGISTICA_EUR_PER_KM, // 0.5
  40,
  ...OTZARRETA_AUTHORIZED_AMOUNTS,
]);

/** Extrae todos los importes en euros mencionados en el texto (incluyendo 0,00 €). */
export function extractMonetaryAmounts(text: string): number[] {
  const amounts: number[] = [];
  const regex =
    /(?:€\s*(\d{1,3}(?:[.\s]\d{3})*|\d+)(?:[.,](\d{1,2}))?|(\d{1,3}(?:[.\s]\d{3})*|\d+)(?:[.,](\d{1,2}))?\s*(?:€|euros?\b|eur\b))/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const whole = (match[1] || match[3] || '').replace(/[.\s]/g, '');
    const decimal = match[2] || match[4] ? `.${match[2] || match[4]}` : '';
    const parsed = parseFloat(`${whole}${decimal}`);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      amounts.push(parsed);
    }
  }

  return amounts;
}

/** Interceptor y cortafuegos de salida consciente del tenant activo. */
export function interceptAndValidateOutput(
  candidateText: string,
  authorizedQuote?: SovereignQuoteBreakdown | null,
  additionalAuthorizedAmounts: number[] = [],
  options?: FirewallScopeOptions,
): FirewallCheckResult {
  const isOtzarretaScope = isOtzarretaFirewallScope(options);
  const detectedAmounts = extractMonetaryAmounts(candidateText);

  // En `/otzarreta`, confinar estrictamente al catálogo del caserío (ignorar tarifas de artistas externos)
  const allowed = new Set<number>(
    isOtzarretaScope ? OTZARRETA_AUTHORIZED_AMOUNTS : CANONICAL_AUTHORIZED_AMOUNTS,
  );

  if (!isOtzarretaScope) {
    for (const amt of additionalAuthorizedAmounts) {
      allowed.add(amt);
    }
  }

  if (authorizedQuote) {
    allowed.add(authorizedQuote.totalEur);
    allowed.add(authorizedQuote.subtotalCents / 100);
    allowed.add(authorizedQuote.depositEur);
    allowed.add(authorizedQuote.remainderCents / 100);
    allowed.add(authorizedQuote.vatTotalCents / 100);
    allowed.add(authorizedQuote.vatFoodCents / 100);
    allowed.add(authorizedQuote.vatTechCents / 100);
    for (const line of authorizedQuote.lines) {
      allowed.add(line.amountCents / 100);
    }
    allowed.add(authorizedQuote.split.artistaCents / 100);
    allowed.add(authorizedQuote.split.earOsCents / 100);
    allowed.add(authorizedQuote.split.vimumeCents / 100);
  }

  const unauthorizedAmounts: number[] = [];
  for (const amount of detectedAmounts) {
    const isAllowed = Array.from(allowed).some(
      (cand) =>
        Math.abs(cand - amount) < 0.05 ||
        Math.abs(cand * 1.1 - amount) < 0.05 ||
        Math.abs(cand * 1.21 - amount) < 0.05,
    );
    if (!isAllowed) {
      unauthorizedAmounts.push(amount);
    }
  }

  if (unauthorizedAmounts.length === 0) {
    return {
      passed: true,
      sanitizedText: candidateText,
      detectedAmounts,
      unauthorizedAmounts: [],
      correctedReason: null,
    };
  }

  const reason = `ALUCINACION_PRECIO_DETECTADA: Importes no autorizados en la respuesta libre: [${unauthorizedAmounts.join(', ')} €].`;

  let deterministicReplacement: string;
  if (authorizedQuote) {
    const linesFmt = authorizedQuote.lines
      .map(
        (l) =>
          `  · ${l.label}: ${(l.amountCents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2 })} € (+${l.vatPct}% IVA)`,
      )
      .join('\n');

    deterministicReplacement =
      `COTIZACIÓN OFICIAL DETERMINISTA (MOTOR SOBERANO EAR OS)\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `${linesFmt}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `Subtotal: ${(authorizedQuote.subtotalCents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2 })} €\n` +
      `Total con IVA: ${authorizedQuote.totalEur.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €\n` +
      `Fianza de reserva (Price-Lock 72h): ${authorizedQuote.depositEur.toFixed(2)} €\n` +
      `Split Soberano 80/10/10: Artista/Proveedor ${(authorizedQuote.split.artistaCents / 100).toFixed(2)} € · Plataforma ${(authorizedQuote.split.earOsCents / 100).toFixed(2)} € · VIMUME ${(authorizedQuote.split.vimumeCents / 100).toFixed(2)} €.\n\n` +
      `Aviso de Cortafuegos: Respuesta recalculada con cero margen de error sobre los contratos oficiales de la casa.`;
  } else if (isOtzarretaScope) {
    deterministicReplacement =
      `En el Asador Tradicional de Gala en Derio (Txorierri) - Finca Asociada a Productora EAR nuestras tarifas oficiales verificadas son:\n` +
      `  · Menús de Gala dirigidos por Eduardo Martínez: desde 145,00 € hasta 185,00 € (+10% IVA).\n` +
      `  · Adaptación para celíacos, alérgenos y menú vegano: suplemento 0,00 € (pan sin gluten en carta 2,50 €).\n` +
      `  · Bloqueo oficial de fecha en exclusiva (1 boda/día): depósito Price-Lock de ${DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',')} € en Stripe con sello SHA-256 (100% deducible).\n` +
      `Para atención directa de sala o propuestas a medida, contacta con la Centralita Oficial EAR OS: ${CENTRALITA_EAR_OS} (Horario 24/7).`;
  } else {
    deterministicReplacement =
      `Las cifras oficiales de catálogo son:\n` +
      `  · Solista de Gala Edwin Agudelo: ${TARIFA_BASE_SOLISTA_EUR.toFixed(2).replace('.', ',')} € base / ${TARIFA_ESTANDAR_SOLISTA_EUR.toFixed(2).replace('.', ',')} € con 100 km exentos desde Méntrida.\n` +
      `  · Restaurante Otzarreta (Derio): Menús de gala desde 145,00 € hasta 185,00 € (+10% IVA) de Eduardo Martínez.\n` +
      `  · Depósito de reserva y retención: ${DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',')} €.\n` +
      `Para un presupuesto exacto indícame comensales, fecha y ubicación.`;
  }

  return {
    passed: false,
    sanitizedText: deterministicReplacement,
    detectedAmounts,
    unauthorizedAmounts,
    correctedReason: reason,
  };
}
