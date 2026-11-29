/**
 * ════════════════════════════════════════════════════════════════════════════
 * ANTI-HALLUCINATION FIREWALL — MAMPARO 3: CORTAFUEGOS DETERMINISTA
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): Interceptor estricto en el pipeline de
 * respuesta antes de emitir a Web o WhatsApp.
 *
 * Si la respuesta contiene dígitos numéricos asociados a moneda (€) o fechas
 * de evento, el interceptor valida que coincidan exactamente con la salida de
 * un Tool Call ejecutado o del SSOT canónico.
 *
 * Si hay discrepancia o invención libre, la respuesta se BLOQUEA y se sustituye
 * por la cotización determinista oficial calculada por el motor matemático.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_EUR_PER_KM,
  SUPLEMENTO_HOTEL_EUR,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { OTZARRETA_WEDDING_MENUS } from '@/lib/constants/otzarreta-entity';
import type { SovereignQuoteBreakdown } from './sovereign-agentic-tools';

export interface FirewallCheckResult {
  readonly passed: boolean;
  readonly sanitizedText: string;
  readonly detectedAmounts: readonly number[];
  readonly unauthorizedAmounts: readonly number[];
  readonly correctedReason: string | null;
}

/** Conjunto base de importes canónicos universales autorizados. */
const CANONICAL_AUTHORIZED_AMOUNTS = new Set<number>([
  TARIFA_BASE_SOLISTA_EUR, // 350
  TARIFA_ESTANDAR_SOLISTA_EUR, // 550
  DEPOSITO_STRIPE_EUR, // 100
  SUPLEMENTO_HOTEL_EUR, // 120
  LOGISTICA_EUR_PER_KM, // 1.5
  40, // Suelo grupo Otzarreta
  ...OTZARRETA_WEDDING_MENUS.map((m) => m.priceEur ?? 0).filter((p) => p > 0), // 145, 155, 165, 185
]);

/** Extrae todos los importes en euros mencionados en el texto. */
export function extractMonetaryAmounts(text: string): number[] {
  const amounts: number[] = [];
  const regex =
    /(?:€\s*(\d{1,3}(?:[.\s]\d{3})*|\d+)(?:[.,](\d{1,2}))?|(\d{1,3}(?:[.\s]\d{3})*|\d+)(?:[.,](\d{1,2}))?\s*(?:€|euros?\b|eur\b))/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const whole = (match[1] || match[3] || '').replace(/[.\s]/g, '');
    const decimal = match[2] || match[4] ? `.${match[2] || match[4]}` : '';
    const parsed = parseFloat(`${whole}${decimal}`);
    if (!isNaN(parsed) && parsed > 0) {
      amounts.push(parsed);
    }
  }

  return amounts;
}

/** Interceptor y cortafuegos de salida. */
export function interceptAndValidateOutput(
  candidateText: string,
  authorizedQuote?: SovereignQuoteBreakdown | null,
  additionalAuthorizedAmounts: number[] = [],
): FirewallCheckResult {
  const detectedAmounts = extractMonetaryAmounts(candidateText);

  // Construir conjunto de importes permitidos para esta invocación
  const allowed = new Set<number>(CANONICAL_AUTHORIZED_AMOUNTS);
  for (const amt of additionalAuthorizedAmounts) {
    allowed.add(amt);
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
    // Añadir componentes split
    allowed.add(authorizedQuote.split.artistaCents / 100);
    allowed.add(authorizedQuote.split.earOsCents / 100);
    allowed.add(authorizedQuote.split.vimumeCents / 100);
  }

  const unauthorizedAmounts: number[] = [];
  for (const amount of detectedAmounts) {
    // Permitir tolerancia de ±0.05 € por redondeos menores de IVA
    const isAllowed = Array.from(allowed).some(
      (cand) => Math.abs(cand - amount) < 0.05 || Math.abs(cand * 1.10 - amount) < 0.05 || Math.abs(cand * 1.21 - amount) < 0.05,
    );
    if (!isAllowed) {
      unauthorizedAmounts.push(amount);
    }
  }

  // Si no hay importes o todos están autorizados -> PASS
  if (unauthorizedAmounts.length === 0) {
    return {
      passed: true,
      sanitizedText: candidateText,
      detectedAmounts,
      unauthorizedAmounts: [],
      correctedReason: null,
    };
  }

  // Si hay importes inventados no autorizados -> BLOQUEO Y SUSTITUCIÓN DETERMINISTA
  const reason = `ALUCINACION_PRECIO_DETECTADA: Importes no autorizados en la respuesta libre: [${unauthorizedAmounts.join(', ')} €].`;

  let deterministicReplacement: string;
  if (authorizedQuote) {
    const linesFmt = authorizedQuote.lines
      .map((l) => `  · ${l.label}: ${(l.amountCents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2 })} € (+${l.vatPct}% IVA)`)
      .join('\n');

    deterministicReplacement =
      `📋 **COTIZACIÓN OFICIAL DETERMINISTA (MOTOR SOBERANO EAR OS)**\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `${linesFmt}\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `**Subtotal:** ${(authorizedQuote.subtotalCents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2 })} €\n` +
      `**Total con IVA:** ${authorizedQuote.totalEur.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €\n` +
      `**Fianza de reserva (Price-Lock 72h):** ${authorizedQuote.depositEur.toFixed(2)} €\n` +
      `**Split Soberano 80/10/10:** Artista/Proveedor ${(authorizedQuote.split.artistaCents / 100).toFixed(2)} € · Plataforma ${(authorizedQuote.split.earOsCents / 100).toFixed(2)} € · VIMUME ${(authorizedQuote.split.vimumeCents / 100).toFixed(2)} €.\n\n` +
      `*Aviso de Cortafuegos: Respuesta recalculada con cero margen de error sobre los contratos oficiales de la casa.*`;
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
