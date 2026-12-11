/**
 * ════════════════════════════════════════════════════════════════════════════
 * GUARDIÁN SERVER-SIDE DE IMPORTES STRIPE (CERO CONFIANZA EN EL CLIENTE)
 * ════════════════════════════════════════════════════════════════════════════
 * Un importe de checkout NO se acepta porque el cliente lo envíe: se acepta
 * porque coincide, en céntimos enteros, con un importe canónico del SSOT.
 *
 * REGLAS (INV-01 / INV-03 / INV-04 / INV-10 / SEC-4):
 *  · Nada de `Math.min`/`Math.max` recortando importes (P-05 · NC-1): un importe
 *    fuera de rango produce un CÓDIGO DE RECHAZO, nunca un valor recortado
 *    servido como éxito.
 *  · Cero literales monetarios duplicados: el suelo (350,00 €), la tarifa
 *    estándar (550,00 €), la fianza (100,00 €) y el techo B2G (14.250,00 €) se
 *    leen de `ear-os-ssot.ts`.
 *  · El importe debe ser un entero de céntimos > 0. `0,004 €` → 0 céntimos →
 *    rechazo `AMOUNT_BELOW_MINIMUM`; `NaN`/`Infinity`/texto → `AMOUNT_NOT_NUMERIC`.
 *  · Moneda: lista blanca ISO-4217 de la pasarela. `XXX` (sin moneda: el valor
 *    que inyecta una carga manipulada) → `CURRENCY_NOT_ALLOWED`.
 *
 * MÓDULO PURO E ISOMORFO: sin Prisma, sin Stripe, sin `node:*`. Por eso la ruta,
 * `src/lib/payments.ts` y los arneses consumen EXACTAMENTE el mismo cálculo.
 *
 * SSOT: src/lib/constants/ear-os-ssot.ts (Zona Cero, sólo lectura).
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  DEPOSITO_STRIPE_EUR,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

/** Euros → céntimos enteros (conversión determinista, cero floats vivos). */
export function toCents(eur: number): number {
  return Math.round(eur * 100);
}

/** Máximo de céntimos que Stripe acepta en una sola línea (`unit_amount`). */
export const STRIPE_UNIT_AMOUNT_MAX_CENTS: number = 99_999_999;

/** Monedas admitidas por la pasarela (las que el negocio liquida hoy). */
export const STRIPE_ALLOWED_CURRENCIES = Object.freeze(['EUR', 'USD', 'MXN', 'COP'] as const);

/** Techo comercial por defecto: techo preventivo B2G (14.250,00 €). */
export const DEFAULT_CHECKOUT_CEILING_CENTS: number = toCents(AJUSTE_PREVENTIVO_B2G_EUR);

/** Fianza canónica de terceros del directorio (100,00 € → 10 000 céntimos). */
export const CANONICAL_DEPOSIT_CENTS: number = toCents(DEPOSITO_STRIPE_EUR);

/** Suelo canónico de Edwin Agudelo (350,00 € → 35 000 céntimos). */
export const CANONICAL_SOLISTA_FLOOR_CENTS: number = toCents(TARIFA_BASE_SOLISTA_EUR);

/**
 * Rechazos públicos. El código viaja en el cuerpo JSON (`errorCode`) para que
 * el cliente pueda traducirlo sin leer nunca un mensaje interno de Stripe.
 */
export type StripeAmountRejectionCode =
  | 'INVALID_JSON'
  | 'AMOUNT_NOT_NUMERIC'
  | 'AMOUNT_AMBIGUOUS'
  | 'AMOUNT_BELOW_MINIMUM'
  | 'AMOUNT_MISMATCH'
  | 'AMOUNT_ABOVE_CEILING'
  | 'ABOVE_STRIPE_LIMIT'
  | 'CURRENCY_NOT_ALLOWED'
  | 'MISSING_PUBLIC_METADATA'
  | 'METADATA_INVALID';

/** Resultado de aceptación: céntimos enteros ya validados. */
export interface StripeAmountAccepted {
  readonly ok: true;
  readonly amountCents: number;
}

/** Resultado de rechazo: código público, jamás un importe recortado. */
export interface StripeAmountRejected {
  readonly ok: false;
  readonly errorCode: StripeAmountRejectionCode;
  readonly reason: string;
}

export type StripeAmountDecision = StripeAmountAccepted | StripeAmountRejected;

/** ¿El valor es un número finito (nunca `NaN`, `Infinity` ni `-Infinity`)? */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Valida un importe declarado por el cliente contra los límites del negocio.
 *
 * Sin `ceilingCents` el techo es el preventivo B2G (14.250,00 €) y cualquier
 * importe superior se RECHAZA con `AMOUNT_ABOVE_CEILING` (nunca se recorta:
 * P-05 · NC-1). Con `ceilingCents` se acota a un importe canónico concreto.
 *
 * Nótese que NO se usa `Math.min`/`Math.max`: recortar un importe a un techo y
 * cobrarlo como si fuera válido es exactamente la brecha F-04.
 */
export function evaluateStripeAmount(
  rawAmount: unknown,
  ceilingCents: number = DEFAULT_CHECKOUT_CEILING_CENTS,
): StripeAmountDecision {
  if (!isFiniteNumber(rawAmount)) {
    return { ok: false, errorCode: 'AMOUNT_NOT_NUMERIC', reason: 'amount no es un número finito' };
  }

  if (rawAmount <= 0) {
    return { ok: false, errorCode: 'AMOUNT_BELOW_MINIMUM', reason: 'amount <= 0' };
  }

  const amountCents = toCents(rawAmount);

  if (amountCents <= 0) {
    return {
      ok: false,
      errorCode: 'AMOUNT_BELOW_MINIMUM',
      reason: 'amount inferior a un céntimo (0,00 €)',
    };
  }

  // 0,004 / 0,005 / 0,006 €: el redondeo cambiaría el precio realmente cobrado.
  if (Math.abs(rawAmount * 100 - amountCents) > 1e-6) {
    return {
      ok: false,
      errorCode: 'AMOUNT_AMBIGUOUS',
      reason: 'amount no representa céntimos exactos',
    };
  }

  if (amountCents > STRIPE_UNIT_AMOUNT_MAX_CENTS) {
    return {
      ok: false,
      errorCode: 'ABOVE_STRIPE_LIMIT',
      reason: 'amount supera el máximo de una línea de Stripe',
    };
  }

  if (amountCents > ceilingCents) {
    return {
      ok: false,
      errorCode: 'AMOUNT_ABOVE_CEILING',
      reason: `amount ${amountCents}cts supera el techo ${ceilingCents}cts`,
    };
  }

  return { ok: true, amountCents };
}

/** ¿La moneda declarada pertenece a la lista blanca de la pasarela? */
export function isAllowedStripeCurrency(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const normalized = raw.trim().toUpperCase();
  return (STRIPE_ALLOWED_CURRENCIES as readonly string[]).includes(normalized);
}

/**
 * Valida el modo 3-D Secure del `PaymentIntent`. Stripe devuelve
 * `invalid_request_error` si el modo no existe: aquí se falla antes (400).
 */
export function isAllowedSetupIntentUsage(raw: unknown): boolean {
  return raw === 'off_session' || raw === 'on_session';
}

/**
 * Importes canónicos aceptados (en céntimos) para el checkout público:
 *  · Fianza de terceros del directorio (100,00 €).
 *  · 50 % de Edwin Agudelo sobre el suelo 350,00 € (175,00 €).
 *  · 50 % de Edwin Agudelo sobre la tarifa estándar 550,00 € (275,00 €).
 * Cualquier otro importe exige una cabecera `x-ear-price-lock` verificable
 * contra el motor de precios (ver `/api/payments/checkout`).
 */
export const CANONICAL_CHECKOUT_AMOUNT_CENTS: readonly number[] = Object.freeze([
  CANONICAL_DEPOSIT_CENTS,
  CANONICAL_SOLISTA_FLOOR_CENTS / 2,
  toCents(TARIFA_ESTANDAR_SOLISTA_EUR) / 2,
]);

/** ¿El importe en céntimos es uno de los canónicos del catálogo? */
export function isCanonicalCheckoutAmount(amountCents: number): boolean {
  return CANONICAL_CHECKOUT_AMOUNT_CENTS.includes(amountCents);
}
