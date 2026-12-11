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
  AJUSTE_PREVENTIVO_B2G_EUR,
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LIMITE_B2G_LCSP_EUR,
  LOGISTICA_EUR_PER_KM,
  SUPLEMENTO_HOTEL_EUR,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { ACG_SSOT } from '@/lib/acg/acgDecisionEngine';
import { BODAS_NET_PROVEEDOR_78903 } from '@/lib/constants/bodasnet-productora-ear';
import { EDWIN_AGUDELO_POLYMORPHIC_FORMATS } from '@/lib/constants/pricing-catalog';
import { MARIACHI_FORMATS } from '@/lib/mariachi/mariachi-formats';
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

/**
 * Contexto de la VERTICAL ARTÍSTICA (Directiva CEO §2): directorio de artistas y
 * música polimórfica (`/artistas/...`, `/{ocasion}/musica/...`).
 */
export function isArtistFirewallScope(options?: FirewallScopeOptions): boolean {
  const pathname = (options?.pathname ?? '').trim();
  if (isOtzarretaFirewallScope(options)) return false;
  return pathname.includes('/artistas/') || pathname.includes('/musica/');
}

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

/**
 * Importes canónicos de la vertical artística (Directiva CEO §2) derivados de los
 * catálogos SSOT: escalera polimórfica de Edwin Agudelo, formatos mariachi y la
 * logística ACG (`ACG_SSOT.LOGISTICA_EUR_KM` €/km · `ACG_SSOT.SUPLEMENTO_HOTELERO_EUR` €
 * de pernocta, ambos derivados de la Zona Cero). Sin literales sueltos (INV-10).
 */
const ARTIST_CATALOG_AUTHORIZED_AMOUNTS: readonly number[] = Object.freeze([
  ...EDWIN_AGUDELO_POLYMORPHIC_FORMATS.flatMap((f) => [f.basePrice, f.priceRangeMaxEur ?? -1]).filter((p) => p >= 0),
  ...BODAS_NET_PROVEEDOR_78903.formats.map((f) => f.basePriceEur),
  ...MARIACHI_FORMATS.map((f) => f.basePrice),
  ACG_SSOT.LOGISTICA_EUR_KM,
  ACG_SSOT.SUPLEMENTO_HOTELERO_EUR,
  // Techos de contratación pública (Art. 118 LCSP) citables en contexto B2G.
  AJUSTE_PREVENTIVO_B2G_EUR,
  LIMITE_B2G_LCSP_EUR,
]);

/** Conjunto base de importes canónicos generales fuera de un tenant confinado. */
const CANONICAL_AUTHORIZED_AMOUNTS = new Set<number>([
  0,
  TARIFA_BASE_SOLISTA_EUR, // 350
  TARIFA_ESTANDAR_SOLISTA_EUR, // 550
  DEPOSITO_STRIPE_EUR, // 100
  SUPLEMENTO_HOTEL_EUR, // 80
  LOGISTICA_EUR_PER_KM, // 0.5 (sanción CEO)
  40,
  // Los parámetros logísticos restantes entran por IDENTIDAD desde el SSOT
  // (espejo `ACG_SSOT`): el cortafuegos no puede autorizar una cifra que la
  // Zona Cero no publique. `logística > 200 km` y `fin >= 01:00` son cifras
  // canónicas que el Motor de Dirección cita en el copy.
  ACG_SSOT.LOGISTICA_EUR_KM,
  ACG_SSOT.SUPLEMENTO_HOTELERO_EUR,
  ACG_SSOT.HOTEL_KM_UMBRAL,
  ACG_SSOT.KM_EXENTO,
  ...ARTIST_CATALOG_AUTHORIZED_AMOUNTS,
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

/** Reemplazo determinista específico de la VERTICAL ARTÍSTICA (Director de Producción). */
function buildArtistDeterministicReplacement(): string {
  const edwin = EDWIN_AGUDELO_POLYMORPHIC_FORMATS;
  const cuarteto = edwin.find((f) => f.basePrice === 600)?.basePrice ?? 600;
  const sexteto = edwin.find((f) => f.basePrice === 900)?.basePrice ?? 900;
  const pro = BODAS_NET_PROVEEDOR_78903.formats.find((f) => f.basePriceEur === 1450)?.basePriceEur ?? 1450;
  const monumentalBase = BODAS_NET_PROVEEDOR_78903.formats.find((f) => f.basePriceEur === 2200)?.basePriceEur ?? 2200;
  const monumentalMax = edwin.find((f) => f.id === 'edwin-show-caballo')?.basePrice ?? 2800;
  const kmRate = `${ACG_SSOT.LOGISTICA_EUR_KM.toFixed(2).replace('.', ',')} €/km`;
  return (
    `Edwin Agudelo (Paciente Cero e78903) · Tenor Lírico y referente cultural de Productora EAR.\n` +
    `  · Formatos oficiales: Solista ${TARIFA_BASE_SOLISTA_EUR.toFixed(2).replace('.', ',')} € · Cuarteto ${cuarteto.toFixed(2).replace('.', ',')} € · Sexteto ${sexteto.toFixed(2).replace('.', ',')} € · Pro ${pro.toFixed(2).replace('.', ',')} € · Monumental ${monumentalBase.toFixed(2).replace('.', ',')} € - ${monumentalMax.toFixed(2).replace('.', ',')} € (sin IVA).\n` +
    `  · Logística desde el Hub Central Méntrida: ${ACG_SSOT.KM_EXENTO} km exentos incluidos; a partir del km ${ACG_SSOT.KM_EXENTO}, ${kmRate}; pernocta de +${ACG_SSOT.SUPLEMENTO_HOTELERO_EUR.toFixed(2).replace('.', ',')} € si el evento supera ${ACG_SSOT.HOTEL_KM_UMBRAL} km.\n` +
    `  · Para sellar la fecha se exige el depósito Stripe Price-Lock de ${DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',')} €, 100 % deducible.\n` +
    `  · Contact-Gate: toda la coordinación se canaliza a la Centralita Oficial EAR OS (${CENTRALITA_EAR_OS}, 24/7).`
  );
}

/** Interceptor y cortafuegos de salida consciente del tenant activo. */
export function interceptAndValidateOutput(
  candidateText: string,
  authorizedQuote?: SovereignQuoteBreakdown | null,
  additionalAuthorizedAmounts: number[] = [],
  options?: FirewallScopeOptions,
): FirewallCheckResult {
  const isOtzarretaScope = isOtzarretaFirewallScope(options);
  const isArtistScope = isArtistFirewallScope(options);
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
  } else if (isArtistScope) {
    deterministicReplacement = buildArtistDeterministicReplacement();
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
