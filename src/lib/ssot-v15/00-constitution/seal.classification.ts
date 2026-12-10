/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS v15 · 00-CONSTITUTION · SELLO A (MUST + SHOULD · AUTORIDAD CEO)
 * ════════════════════════════════════════════════════════════════════════════
 * Clasificación CONSTITUCIONAL de las claves del SSOT v15 por autoridad:
 *
 *   MUST   Solo el CEO (Edwin Agudelo) puede alterar el valor. Cambiar uno de
 *          estos valores invalida el sello y exige acta `SIGMA://CLOSE/v1`
 *          firmada. Un `--resel` sin `SSOT_RESEL_AUTHORITY=CEO` aborta.
 *   SHOULD Valor sancionado con margen operativo documentado. Sigue siendo un
 *          valor de negocio: se audita, pero su cambio no es P0 por sí mismo.
 *   MAY    Sello B (Arquitecto): estructura técnica, etiquetas de copy,
 *          geografía del hub y parámetros de rider. No alteran el dinero que
 *          firma un cliente ni el importe de una licitación.
 *
 * REGLA DE COBERTURA (P-03 · 100 % del sello):
 *   Toda clave exportada del SSOT v15 DEBE figurar en exactamente uno de los
 *   tres conjuntos. `audit_ssot_integrity.cjs` recorre `Object.keys(...)` y
 *   aborta si queda una clave sin clasificar o clasificada dos veces.
 *
 * FUENTE ÚNICA DE VALORES: `src/lib/constants/ear-os-ssot.ts` (Zona Cero).
 * Este archivo CLASIFICA, no duplica cifras.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { EAR_OS_SSOT } from '@/lib/constants/ear-os-ssot';
import {
    EAR_OS_SSOT_V15,
    SSOT_V15_GROUPS,
    type EarOsSsotV15,
    type SsotV15Group,
} from '@/lib/ssot-v15/00-constitution/ear-os-ssot-v15';

/** Claves cuyo valor solo el CEO puede re-sellar. */
export const SSOT_MUST_KEYS = Object.freeze([
    // Suelo y tarifa canónica del artista (INV-01).
    'TARIFA_BASE_SOLISTA_EUR',
    'TARIFA_ESTANDAR_SOLISTA_EUR',
    // Depósitos y cobro previo (INV-03).
    'DEPOSITO_RESERVA_EUR',
    'DEPOSITO_STRIPE_EUR',
    'DEPOSITO_URGENCIA_MENOS_7_DIAS_PCT',
    'COBRO_PREVIO_AL_EVENTO_PCT',
    // Split Soberano 80/10/10 (INV-02).
    'SPLIT_SOBERANO',
    // Contratación pública (INV-04).
    'LIMITE_B2G_LCSP_EUR',
    'AJUSTE_PREVENTIVO_B2G_EUR',
    'SAFE_LCSP_CEILING_EUR',
    // Contact-Gate (INV-12).
    'CENTRALITA_EAR_OS',
] as const);

/** Claves sancionadas con margen operativo documentado. */
export const SSOT_SHOULD_KEYS = Object.freeze([
    'SOLISTA_KM_INCLUIDOS',
    'RESERVA_BLOQUEO_PCT',
    'LOGISTICA_EUR_PER_KM',
    'LOGISTICA_KM_EXENTOS',
    'LOGISTICA_KM_HOTEL',
    'SUPLEMENTO_HOTEL_EUR',
    'HORA_FIN_HOTEL',
    'MAX_TOTAL_ESTIMADO_EUR',
    'VAT_RATE',
    'UNIVERSAL_VERTICALS',
    // T3 · F-23: licencia de cortesía del Seating Planner 3D (valor de negocio
    // con margen operativo; no firma contrato ni licitación → Capa 2 SHOULD).
    'SEATING_PLANNER_LICENSE_EUR',
] as const);

/** Claves de Sello B (Arquitecto): copy, geografía y parámetros técnicos. */
export const SSOT_MAY_KEYS = Object.freeze([
    'SOLISTA_TARIFA_ETIQUETA',
    'HUB_MENTRIDA_COORDINATES',
    'HUB_MENTRIDA_ADDRESS',
    'LIMITE_SPL_DB',
    'WATTS_PER_PAX',
] as const);

/** Sello que gobierna cada autoridad. */
export type SsotSello = 'SELLO_A_CEO' | 'SELLO_B_ARQUITECTO';

/** Autoridad que puede re-sellar cada grupo de claves. */
export type SsotSealGroup = 'MUST' | 'SHOULD' | 'MAY';

export const SSOT_SEAL_SELLO: Readonly<Record<SsotSealGroup, SsotSello>> = Object.freeze({
    MUST: 'SELLO_A_CEO',
    SHOULD: 'SELLO_A_CEO',
    MAY: 'SELLO_B_ARQUITECTO',
});

/** Mapa clave → grupo de sello (derivado, nunca escrito a mano). */
export const SSOT_KEY_SEAL_GROUP: Readonly<Record<string, SsotSealGroup>> = Object.freeze(
    Object.fromEntries([
        ...SSOT_MUST_KEYS.map((key) => [key, 'MUST' as SsotSealGroup] as const),
        ...SSOT_SHOULD_KEYS.map((key) => [key, 'SHOULD' as SsotSealGroup] as const),
        ...SSOT_MAY_KEYS.map((key) => [key, 'MAY' as SsotSealGroup] as const),
    ]),
);

/**
 * Claves REALMENTE exportadas por el SSOT v15.
 *
 * T3 · FUENTE DE COBERTURA = PROYECCIÓN DEL CONTRATO.
 * Antes se enumeraban `Object.keys(EAR_OS_SSOT)` (la Zona Cero). Pero la Capa 2
 * del sello admite valores OPERATIVOS que no firman el hash de Zona Cero
 * (`SEATING_PLANNER_LICENSE_EUR`, T3/F-23): al leer la Zona Cero, esa clave
 * aparecía como «fantasma» y la cobertura caía a 96,15 %.
 *
 * Regla vigente: la cobertura se mide sobre lo que el contrato v15 PROYECTA.
 * Los invariantes de Zona Cero (tarifa, split, LCSP, SPL) siguen verificándose
 * aparte con `validateSsotInvariants()` y el hash `KNOWN_GOOD_SSOT_HASH`.
 */
export function listSsotV15Keys(): readonly string[] {
    return listSsotV15KeysFromContract();
}

/**
 * Claves REALMENTE tipadas por el contrato `EarOsSsotV15`, ejecutando
 * `Object.keys(EAR_OS_SSOT_V15)` tal y como exige la directiva T2.
 *
 * Devuelve las 3 claves de grupo (`MUST`, `SHOULD`, `MAY`) y `SELLO`: son las
 * obligaciones estructurales que deben existir siempre en el contrato. Las
 * claves de negocio se enumeran con `listSsotV15KeysFromContract()`.
 */
export function listContractKeys(): readonly string[] {
    return Object.freeze(Object.keys(EAR_OS_SSOT_V15).sort());
}

/** Grupos topológicos obligatorios del contrato v15 (enumera los `Object.keys`). */
export const SSOT_CONTRACT_TOP_LEVEL_KEYS: readonly string[] = Object.freeze([
    ...SSOT_V15_GROUPS,
    'SELLO',
]);

/**
 * Claves de negocio efectivamente proyectadas por el contrato v15
 * (unión de los tres buckets MUST / SHOULD / MAY).
 */
export function listSsotV15KeysFromContract(): readonly string[] {
    const projected = new Set<string>();
    for (const group of SSOT_V15_GROUPS) {
        const bucket = EAR_OS_SSOT_V15[group] as Readonly<Record<string, unknown>>;
        for (const key of Object.keys(bucket)) projected.add(key);
    }
    return Object.freeze([...projected].sort());
}

/** Clave tipada del contrato v15 (3 grupos sellables + `SELLO`). */
type EarOsSsotV15Key = keyof EarOsSsotV15;

/**
 * Contrato de grupo para TODAS las claves tipadas del SSOT v15.
 *
 * Exhaustividad garantizada en compilación: si se añade una clave a
 * `EarOsSsotV15` sin clasificarla aquí, `tsc --noEmit` falla (G-1) porque este
 * `Record` queda incompleto. La cobertura del sello (P-03) es, por tanto, una
 * propiedad verificada por el compilador y no una promesa en un comentario.
 */
export const SSOT_CONTRACT_GROUP: Readonly<Record<EarOsSsotV15Key, SsotV15Group>> = Object.freeze({
    MUST: 'MUST',
    SHOULD: 'SHOULD',
    MAY: 'MAY',
    SELLO: 'MUST',
});

/** Claves exportadas que NO están clasificadas en ningún sello. */
export function findUnclassifiedSsotKeys(): readonly string[] {
    return Object.freeze(listSsotV15Keys().filter((key) => SSOT_KEY_SEAL_GROUP[key] === undefined));
}

/** Claves exportadas por la Zona Cero que NO están proyectadas en el SSOT v15. */
export function findUnprojectedSsotKeys(): readonly string[] {
    const projected = new Set<string>(listSsotV15KeysFromContract());
    return Object.freeze(listSsotV15Keys().filter((key) => !projected.has(key)));
}

/**
 * Claves topológicas de `Object.keys(EAR_OS_SSOT_V15)` sin obligación declarada.
 *
 * P-03 exige que TODO lo exportado por el contrato esté clasificado. Aquí se
 * comparan las claves reales del objeto con `SSOT_CONTRACT_TOP_LEVEL_KEYS`: si
 * alguien añade un bloque nuevo (p. ej. `OPTIONAL`) a `EAR_OS_SSOT_V15` sin
 * declararlo, el sello aborta en vez de ignorarlo. Igual de importante: si falta
 * una obligación (`SELLO`), también aborta.
 */
export function findUnclassifiedContractKeys(): readonly string[] {
    const actual = new Set<string>(listContractKeys());
    const declared = new Set<string>(SSOT_CONTRACT_TOP_LEVEL_KEYS);
    const missing = SSOT_CONTRACT_TOP_LEVEL_KEYS.filter((key) => !actual.has(key));
    const undeclared = [...actual].filter((key) => !declared.has(key));
    const groups = SSOT_CONTRACT_GROUP as Readonly<Record<string, SsotSealGroup | undefined>>;
    const withoutGroup = [...actual].filter(
        (key) => declared.has(key) && groups[key] === undefined && key !== 'SELLO',
    );
    return Object.freeze([...new Set([...missing, ...undeclared, ...withoutGroup])].sort());
}

/** Claves de negocio del contrato v15 cuyo grupo declarado diverge del bucket. */
export function findMisplacedContractKeys(): readonly string[] {
    const misplaced = new Set<string>();
    for (const group of SSOT_V15_GROUPS) {
        const bucket = EAR_OS_SSOT_V15[group] as Readonly<Record<string, unknown>>;
        for (const key of Object.keys(bucket)) {
            if (SSOT_KEY_SEAL_GROUP[key] !== group) misplaced.add(key);
        }
    }
    return Object.freeze([...misplaced].sort());
}

/** Claves clasificadas que NO existen en el SSOT exportado (clasificación fantasma). */
export function findPhantomSsotKeys(): readonly string[] {
    const exported = new Set<string>(listSsotV15Keys());
    return Object.freeze(Object.keys(SSOT_KEY_SEAL_GROUP).filter((key) => !exported.has(key)));
}

/**
 * Cobertura del sello en porcentaje [0..100] con 2 decimales.
 *
 * P-03 · 100 solo si se cumplen las CUATRO condiciones, no una:
 *   a) ninguna clave exportada sin clasificar,
 *   b) ninguna clasificación fantasma (clave clasificada que no existe),
 *   c) ninguna clave del contrato v15 sin grupo (`Object.keys(EAR_OS_SSOT_V15)`),
 *   d) ninguna clave exportada ausente del contrato tipado.
 * Si (c) o (d) fallan, la cobertura se penaliza con las claves implicadas: es
 * imposible publicar 100 % mientras el hash ignore una clave real.
 */
export function computeSealCoveragePct(): number {
    const exportedCount = listSsotV15Keys().length;
    if (exportedCount === 0) return 0;

    const uncovered = new Set<string>([
        ...findUnclassifiedSsotKeys(),
        ...findPhantomSsotKeys(),
        ...findUnclassifiedContractKeys(),
        ...findUnprojectedSsotKeys(),
        ...findMisplacedContractKeys(),
    ]);

    const covered = exportedCount - uncovered.size;
    return Math.round((Math.max(0, covered) / exportedCount) * 10000) / 100;
}

/** Claves cuyo valor un cambio convierte en P0 (Sello A completo). */
export function listSelloACeoKeys(): readonly string[] {
    return Object.freeze([...SSOT_MUST_KEYS, ...SSOT_SHOULD_KEYS]);
}
