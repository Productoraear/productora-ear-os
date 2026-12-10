/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS v15 · 00-CONSTITUTION · SSOT V15 (CLASIFICADO, INMUTABLE)
 * ════════════════════════════════════════════════════════════════════════════
 * Proyección CONGELADA de la Zona Cero (`src/lib/constants/ear-os-ssot.ts`)
 * organizada por autoridad de sello:
 *
 *   MUST   (Sello A · CEO)          → dinero, split, LCSP, contact-gate
 *   SHOULD (Sello A · CEO)          → logística, reserva, IVA, verticales
 *   MAY    (Sello B · Arquitecto)   → copy, geografía del hub, rider acústico
 *
 * Este objeto es la superficie que `ssotIntegrityGuard.canonicalize()` recorre:
 * si una clave exportada NO está clasificada, el guard lanza y el build cae.
 * Los valores NO se copian a mano: se referencian desde el SSOT canónico, de
 * modo que existe una sola fuente de verdad (INV-10 · cero precios duplicados).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { EAR_OS_SSOT } from '@/lib/constants/ear-os-ssot';

/** Autoridad que firma cada valor. */
export type SsotAuthority = 'CEO' | 'ARQUITECTO';

/* ──────────────────────────────────────────────────────────────────────────────
 * T3 · F-23 · TARIFA OPERATIVA DE SEATING (CAPA 2 SHOULD)
 * ──────────────────────────────────────────────────────────────────────────────
 * La licencia del Seating Planner 3D se regalaba con cada banquete citando el
 * literal «190,00 €» dentro de las reglas del Oráculo (F-23). La cifra es un
 * valor de negocio con margen operativo (no firma un contrato ni una
 * licitación), por lo que vive en la capa SHOULD del sello — NO en Capa 1 MUST
 * (que exige firma del CEO y re-sellado del hash de Zona Cero).
 */
export const SEATING_PLANNER_LICENSE_EUR: number = 190.0;

/**
 * Etiqueta de copy para las cifras del SSOT que aparecen dentro de las
 * directivas del Oráculo (F-23).
 *
 * POR QUÉ VIVE AQUÍ Y NO EN CADA FICHERO DE REGLAS:
 *   Si cinco ficheros de reglas formatean `190` a mano, el día que el CEO
 *   mueva el suelo canónico hay cinco sitios que se pueden quedar obsoletos
 *   (INV-10 · cero precios duplicados). El formateador es el ÚNICO lugar donde
 *   el valor se convierte en texto; las reglas solo interpolan.
 *
 * Formato es-ES determinista y sin dependencia de `Intl` (servidor y cliente
 * producen exactamente el mismo string):
 *   `190`   → `190,00 €`
 *   `0.5`   → `0,50 €`
 *   `14250` → `14.250,00 €`
 */
export function formatEurCopy(amountEur: number): string {
    if (!Number.isFinite(amountEur)) {
        throw new Error(`SSOT_FORMAT_ERROR: importe no finito (recibido: ${String(amountEur)}).`);
    }
    const [integer, decimals] = Math.abs(amountEur).toFixed(2).split('.');
    const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${amountEur < 0 ? '-' : ''}${grouped},${decimals} €`;
}

/**
 * Etiqueta de copy del Split Soberano (`80/10/10`), derivada del SSOT.
 * El día que el CEO altere el reparto, el copy se mueve con él.
 */
export function formatSplitCopy(): string {
    const pct = (value: number): number => Math.round(value * 100);
    return `${pct(EAR_OS_SSOT.SPLIT_SOBERANO.artista)}/${pct(EAR_OS_SSOT.SPLIT_SOBERANO.earOs)}/${pct(
        EAR_OS_SSOT.SPLIT_SOBERANO.vimume,
    )}`;
}

/** Etiqueta de copy del límite acústico legal (`< 75 dB SPL`), derivada del SSOT. */
export function formatSplLimitCopy(): string {
    return `${EAR_OS_SSOT.LIMITE_SPL_DB} dB SPL`;
}

/** Etiqueta de copy de la potencia acústica por asistente (`12 W/pax`). */
export function formatWattsPerPaxCopy(): string {
    return `${EAR_OS_SSOT.WATTS_PER_PAX} W/pax`;
}

/** Grupos de clasificación del SSOT v15. */
export interface EarOsSsotV15 {
    /** Sello A · CEO: cifras que firman contratos. */
    readonly MUST: Readonly<Record<string, unknown>>;
    /** Sello A · CEO: valores sancionados con margen operativo. */
    readonly SHOULD: Readonly<Record<string, unknown>>;
    /** Sello B · Arquitecto: copy, geografía y parámetros técnicos. */
    readonly MAY: Readonly<Record<string, unknown>>;
    /** Autoridad efectiva por grupo. */
    readonly SELLO: Readonly<Record<'MUST' | 'SHOULD' | 'MAY', SsotAuthority>>;
}

const SELLO: Readonly<Record<'MUST' | 'SHOULD' | 'MAY', SsotAuthority>> = Object.freeze({
    MUST: 'CEO',
    SHOULD: 'CEO',
    MAY: 'ARQUITECTO',
});

/**
 * SSOT v15 clasificado. Los valores provienen del objeto canónico congelado
 * (`Object.freeze`), por lo que la referencia es inmutable en runtime.
 */
export const EAR_OS_SSOT_V15: EarOsSsotV15 = Object.freeze({
    MUST: Object.freeze({
        // Suelo y tarifa canónica del artista (INV-01).
        TARIFA_BASE_SOLISTA_EUR: EAR_OS_SSOT.TARIFA_BASE_SOLISTA_EUR,
        TARIFA_ESTANDAR_SOLISTA_EUR: EAR_OS_SSOT.TARIFA_ESTANDAR_SOLISTA_EUR,
        // Pasarela financiera: depósitos y cobro previo (INV-03).
        DEPOSITO_RESERVA_EUR: EAR_OS_SSOT.DEPOSITO_RESERVA_EUR,
        DEPOSITO_STRIPE_EUR: EAR_OS_SSOT.DEPOSITO_STRIPE_EUR,
        DEPOSITO_URGENCIA_MENOS_7_DIAS_PCT: EAR_OS_SSOT.DEPOSITO_URGENCIA_MENOS_7_DIAS_PCT,
        COBRO_PREVIO_AL_EVENTO_PCT: EAR_OS_SSOT.COBRO_PREVIO_AL_EVENTO_PCT,
        // Split Soberano 80/10/10 (INV-02).
        SPLIT_SOBERANO: EAR_OS_SSOT.SPLIT_SOBERANO,
        // Contratación pública Art. 118 LCSP (INV-04).
        LIMITE_B2G_LCSP_EUR: EAR_OS_SSOT.LIMITE_B2G_LCSP_EUR,
        AJUSTE_PREVENTIVO_B2G_EUR: EAR_OS_SSOT.AJUSTE_PREVENTIVO_B2G_EUR,
        SAFE_LCSP_CEILING_EUR: EAR_OS_SSOT.SAFE_LCSP_CEILING_EUR,
        // Contact-Gate soberano (INV-12).
        CENTRALITA_EAR_OS: EAR_OS_SSOT.CENTRALITA_EAR_OS,
    }),
    SHOULD: Object.freeze({
        SOLISTA_KM_INCLUIDOS: EAR_OS_SSOT.SOLISTA_KM_INCLUIDOS,
        RESERVA_BLOQUEO_PCT: EAR_OS_SSOT.RESERVA_BLOQUEO_PCT,
        LOGISTICA_EUR_PER_KM: EAR_OS_SSOT.LOGISTICA_EUR_PER_KM,
        LOGISTICA_KM_EXENTOS: EAR_OS_SSOT.LOGISTICA_KM_EXENTOS,
        LOGISTICA_KM_HOTEL: EAR_OS_SSOT.LOGISTICA_KM_HOTEL,
        SUPLEMENTO_HOTEL_EUR: EAR_OS_SSOT.SUPLEMENTO_HOTEL_EUR,
        HORA_FIN_HOTEL: EAR_OS_SSOT.HORA_FIN_HOTEL,
        MAX_TOTAL_ESTIMADO_EUR: EAR_OS_SSOT.MAX_TOTAL_ESTIMADO_EUR,
        VAT_RATE: EAR_OS_SSOT.VAT_RATE,
        UNIVERSAL_VERTICALS: EAR_OS_SSOT.UNIVERSAL_VERTICALS,
        // T3 · F-23: tarifa operativa del Seating Planner 3D de cortesía.
        SEATING_PLANNER_LICENSE_EUR,
    }),
    MAY: Object.freeze({
        SOLISTA_TARIFA_ETIQUETA: EAR_OS_SSOT.SOLISTA_TARIFA_ETIQUETA,
        HUB_MENTRIDA_COORDINATES: EAR_OS_SSOT.HUB_MENTRIDA_COORDINATES,
        HUB_MENTRIDA_ADDRESS: EAR_OS_SSOT.HUB_MENTRIDA_ADDRESS,
        LIMITE_SPL_DB: EAR_OS_SSOT.LIMITE_SPL_DB,
        WATTS_PER_PAX: EAR_OS_SSOT.WATTS_PER_PAX,
    }),
    SELLO,
});

/** Grupos de clasificación (para recorridos deterministas). */
export const SSOT_V15_GROUPS = Object.freeze(['MUST', 'SHOULD', 'MAY'] as const);

/** Grupo de sello del SSOT v15. */
export type SsotV15Group = (typeof SSOT_V15_GROUPS)[number];

/** Lista ordenada de claves de un grupo del SSOT v15. */
export function keysOfGroup(group: SsotV15Group): readonly string[] {
    return Object.freeze(Object.keys(EAR_OS_SSOT_V15[group]).sort());
}
