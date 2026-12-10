/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS v15 · CONTRATO MONETARIO (SSOT v15 · 02-contracts)
 * ════════════════════════════════════════════════════════════════════════════
 * Reglas duras e inmutables del dinero. Cualquier motor que sume, reste,
 * reparta o compare importes DEBE pasar por aquí:
 *
 *   MONEY-1  Toda aritmética ocurre en CÉNTIMOS ENTEROS (`int`). Cero floats
 *            IEEE-754 en el money-path (doctrina §1.2 «Finanzas P0-1»).
 *   MONEY-2  IVA al 21% calculado con `Math.round` sobre céntimos: nunca
 *            `base * 0.21` en coma flotante.
 *   MONEY-3  Split Soberano 80/10/10 con reparto exacto: el residuo de la
 *            división entera se asigna al ÚLTIMO beneficiario
 *            (`vimume = total - artista - earOs`). Invariante verificable:
 *            `artista + earOs + vimume === total` para TODO `total >= 0`.
 *   MONEY-4  Techo B2G: se RECHAZA (throw/nok explícito), nunca se recorta con
 *            `Math.min`. Un recorte silencioso es una mutación no auditada del
 *            importe que firma el ayuntamiento (Art. 118 LCSP).
 *   MONEY-5  La tasa de IVA se recibe normalizada (0.21). Cualquier valor fuera
 *            del intervalo [0, 1] se rechaza con error tipado.
 *
 * Este módulo es PURO: sin I/O, sin variables de entorno, sin Prisma, sin red.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { z } from 'zod';

/** Céntimos enteros de euro (unidad atómica de todo el money-path). */
export type Cents = number;

/** Tasa de IVA normalizada (fracción de 1). */
export type VatRate = number;

const CentsSchema = z.number().int().finite().nonnegative();
const VatRateSchema = z.number().finite().min(0).max(1);

/** Códigos de error del contrato monetario (estables para mapear a HTTP). */
export type MoneyContractErrorCode =
    | 'MONEY_INVALID_CENTS'
    | 'MONEY_INVALID_VAT_RATE'
    | 'MONEY_SPLIT_DRIFT'
    | 'MONEY_SPLIT_PCT_INVALID'
    | 'B2G_AMOUNT_INVALID';

/** Error tipado del contrato monetario (fail-closed, sin recortes). */
export class MoneyContractError extends Error {
    public readonly code: MoneyContractErrorCode;
    public readonly detail: Readonly<Record<string, number | string>>;

    constructor(
        code: MoneyContractErrorCode,
        message: string,
        detail: Readonly<Record<string, number | string>> = {},
    ) {
        super(message);
        this.name = 'MoneyContractError';
        this.code = code;
        this.detail = Object.freeze({ ...detail });
    }
}

/**
 * Valida un importe en céntimos y lo devuelve normalizado.
 * Rechaza negativos, decimales y `NaN` (MONEY-1).
 */
export function assertCents(value: number): Cents {
    const parsed = CentsSchema.safeParse(value);
    if (!parsed.success) {
        throw new MoneyContractError(
            'MONEY_INVALID_CENTS',
            `MONEY_INVALID_CENTS: se esperaba un entero de céntimos >= 0 (recibido: ${String(value)}).`,
            { received: Number.isFinite(value) ? value : 'NaN' },
        );
    }
    return parsed.data;
}

/** Conversión euros → céntimos con redondeo half-up entero. */
export function eurToCents(amountEur: number): Cents {
    if (!Number.isFinite(amountEur)) {
        throw new MoneyContractError(
            'MONEY_INVALID_CENTS',
            `MONEY_INVALID_CENTS: importe no finito (recibido: ${String(amountEur)}).`,
        );
    }
    return assertCents(Math.round(amountEur * 100));
}

/** Conversión céntimos → euros (sólo para presentación; jamás para calcular). */
export function centsToEur(cents: Cents): number {
    return assertCents(cents) / 100;
}

/** IVA en céntimos enteros sobre una base en céntimos (MONEY-2). */
export function vatCentsFromBase(baseCents: Cents, vatRate: VatRate): Cents {
    const base = assertCents(baseCents);
    const parsedRate = VatRateSchema.safeParse(vatRate);
    if (!parsedRate.success) {
        throw new MoneyContractError(
            'MONEY_INVALID_VAT_RATE',
            `MONEY_INVALID_VAT_RATE: la tasa de IVA debe estar en [0, 1] (recibido: ${String(vatRate)}).`,
            { received: vatRate },
        );
    }
    return Math.round(base * parsedRate.data);
}

/** Porcentajes del Split Soberano (fracciones de 1 que suman 1). */
export interface SovereignSplitPct {
    readonly artista: number;
    readonly earOs: number;
    readonly vimume: number;
}

/** Reparto exacto del Split Soberano en céntimos enteros. */
export interface SovereignSplitResult {
    readonly totalCents: Cents;
    readonly artistaCents: Cents;
    readonly earOsCents: Cents;
    readonly vimumeCents: Cents;
}

const TOLERANCIA_SPLIT_PCT = 1e-9;

/**
 * Reparto exacto del Split Soberano (MONEY-3).
 *
 * Algoritmo determinista:
 *   `artista = floor(total * pctArtista)`
 *   `earOs   = floor(total * pctEarOs)`
 *   `vimume  = total - artista - earOs`   ← el residuo va al último beneficiario
 *
 * Garantía: la suma es EXACTAMENTE `total` para cualquier `total` entero >= 0,
 * sin `Math.min` ni correcciones posteriores (prohibido el recorte silencioso).
 */
export function splitSovereignCents(totalCents: Cents, split: SovereignSplitPct): SovereignSplitResult {
    const total = assertCents(totalCents);

    const pctSum = split.artista + split.earOs + split.vimume;
    if (!Number.isFinite(pctSum) || Math.abs(pctSum - 1) > TOLERANCIA_SPLIT_PCT) {
        throw new MoneyContractError(
            'MONEY_SPLIT_PCT_INVALID',
            `MONEY_SPLIT_PCT_INVALID: los porcentajes del Split Soberano deben sumar 1 (recibido: ${pctSum}).`,
            { artista: split.artista, earOs: split.earOs, vimume: split.vimume },
        );
    }
    if (split.artista < 0 || split.earOs < 0 || split.vimume < 0) {
        throw new MoneyContractError(
            'MONEY_SPLIT_PCT_INVALID',
            'MONEY_SPLIT_PCT_INVALID: ningún porcentaje del Split Soberano puede ser negativo.',
            { artista: split.artista, earOs: split.earOs, vimume: split.vimume },
        );
    }

    const artistaCents = Math.floor(total * split.artista);
    const earOsCents = Math.floor(total * split.earOs);
    // El último beneficiario absorbe el residuo de la división entera.
    const vimumeCents = total - artistaCents - earOsCents;

    if (artistaCents + earOsCents + vimumeCents !== total) {
        throw new MoneyContractError(
            'MONEY_SPLIT_DRIFT',
            `MONEY_SPLIT_DRIFT: ${artistaCents} + ${earOsCents} + ${vimumeCents} !== ${total}.`,
            { total, artistaCents, earOsCents, vimumeCents },
        );
    }

    return Object.freeze({ totalCents: total, artistaCents, earOsCents, vimumeCents });
}

/** Resultado del guard de techo B2G. */
export type B2gCeilingVerdict =
    | {
          readonly ok: true;
          /** Importe solicitado, redondeado a céntimos enteros. */
          readonly amountCents: Cents;
          /** Techo preventivo aplicado (céntimos). */
          readonly ceilingCents: Cents;
      }
    | {
          readonly ok: false;
          readonly code: 'B2G_CEILING_BREACH';
          /** Importe solicitado (céntimos), SIN recortar. */
          readonly requestedCents: Cents;
          /** Techo preventivo SSOT (céntimos). */
          readonly ceilingCents: Cents;
          /** Exceso sobre el techo (céntimos). */
          readonly excessCents: Cents;
          /** Mensaje accionable para el operador / el ayuntamiento. */
          readonly message: string;
      };

/**
 * Guard de techo B2G (MONEY-4 · Art. 118 LCSP).
 *
 * PROHIBIDO `Math.min(amount, ceiling)`: el importe no se recorta nunca en
 * silencio. Si el solicitado excede el techo preventivo, el guard devuelve
 * `ok: false` con `code: 'B2G_CEILING_BREACH'` para que la ruta responda 400.
 */
export function guardB2gCeiling(amountEur: number, ceilingEur: number): B2gCeilingVerdict {
    if (!Number.isFinite(amountEur)) {
        throw new MoneyContractError(
            'B2G_AMOUNT_INVALID',
            `B2G_AMOUNT_INVALID: importe B2G no finito (recibido: ${String(amountEur)}).`,
        );
    }
    if (!Number.isFinite(ceilingEur) || ceilingEur <= 0) {
        throw new MoneyContractError(
            'B2G_AMOUNT_INVALID',
            `B2G_AMOUNT_INVALID: techo preventivo inválido (recibido: ${String(ceilingEur)}).`,
            { ceilingEur },
        );
    }

    const requestedCents = Math.round(amountEur * 100);
    const ceilingCents = Math.round(ceilingEur * 100);

    if (requestedCents > ceilingCents) {
        const excessCents = requestedCents - ceilingCents;
        const requestedEur = (requestedCents / 100).toFixed(2);
        const ceilingEurText = (ceilingCents / 100).toFixed(2);
        return Object.freeze({
            ok: false,
            code: 'B2G_CEILING_BREACH',
            requestedCents,
            ceilingCents,
            excessCents,
            message:
                `B2G_CEILING_BREACH: el importe solicitado (${requestedEur} €) excede el techo preventivo de ` +
                `${ceilingEurText} € del Art. 118 LCSP. Prohibido recortar en silencio: ajuste la propuesta ` +
                'o tramite por procedimiento abierto.',
        });
    }

    return Object.freeze({ ok: true, amountCents: requestedCents, ceilingCents });
}

/** Desglose base + IVA + total, íntegramente en céntimos enteros. */
export interface VatBreakdownCents {
    readonly baseCents: Cents;
    readonly vatCents: Cents;
    readonly totalCents: Cents;
}

export function breakdownWithVat(baseCents: Cents, vatRate: VatRate): VatBreakdownCents {
    const base = assertCents(baseCents);
    const vat = vatCentsFromBase(base, vatRate);
    return Object.freeze({ baseCents: base, vatCents: vat, totalCents: base + vat });
}
