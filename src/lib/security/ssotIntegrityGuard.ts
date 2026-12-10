/**
 * SENTINEL DE INTEGRIDAD EN RUNTIME (SSOT INTEGRITY GUARD) v15
 *
 * Verifica en runtime que el SSOT no haya sufrido manipulacion no autorizada.
 *
 * v15 - CAMBIOS ESTRUCTURALES (F-06 / F-07 / P-03 / P-04):
 *   F-06 - La serializacion canonica ya NO es una lista literal de claves
 *          escrita a mano: recorre los grupos MUST / SHOULD / MAY del SSOT v15
 *          y LANZA si alguna clave exportada no esta clasificada.
 *   F-07 - Precedencia invertida: `KNOWN_GOOD_SSOT_HASH` es la referencia
 *          PRIMARIA (sello CEO). Si `SSOT_INTEGRITY_HASH` existe y DIVERGE,
 *          el reporte es `intact: false` con `envHashDivergent: true`.
 *   P-03 - Cobertura del sello: 100 % o error (`computeSealCoveragePct()`).
 *          Refuerzo T2: ademas de las claves de la Zona Cero se recorre
 *          `Object.keys(EAR_OS_SSOT_V15)` y se exige proyeccion completa, de
 *          modo que una clave nueva no puede quedar fuera del hash.
 *   P-04 - Sin override: no existe API publica para fijar el hash en runtime.
 *
 * Cero `any` implicito y sin dependencias externas (solo `node:crypto`).
 */

import { createHash } from 'crypto';
import {
    EAR_OS_SSOT,
    TARIFA_BASE_SOLISTA_EUR,
    TARIFA_ESTANDAR_SOLISTA_EUR,
    SOLISTA_KM_INCLUIDOS,
    RESERVA_BLOQUEO_PCT,
    DEPOSITO_STRIPE_EUR,
    LIMITE_B2G_LCSP_EUR,
    AJUSTE_PREVENTIVO_B2G_EUR,
    SAFE_LCSP_CEILING_EUR,
    LOGISTICA_EUR_PER_KM,
    LOGISTICA_KM_EXENTOS,
    LOGISTICA_KM_HOTEL,
    SUPLEMENTO_HOTEL_EUR,
    HORA_FIN_HOTEL,
    HUB_MENTRIDA_COORDINATES,
    HUB_MENTRIDA_ADDRESS,
    LIMITE_SPL_DB,
    WATTS_PER_PAX,
    VAT_RATE,
    SPLIT_SOBERANO,
    CENTRALITA_EAR_OS,
    UNIVERSAL_VERTICALS,
} from '@/lib/constants/ear-os-ssot';
import {
    EAR_OS_SSOT_V15,
    SSOT_CONTRACT_GROUP,
    SSOT_V15_GROUPS,
    SSOT_KEY_SEAL_GROUP,
    computeSealCoveragePct,
    findMisplacedContractKeys,
    findPhantomSsotKeys,
    findUnclassifiedContractKeys,
    findUnclassifiedSsotKeys,
    findUnprojectedSsotKeys,
    listSsotV15KeysFromContract,
} from '@/lib/ssot-v15/00-constitution';

/** Excepcion de clasificacion del sello (P-03): cobertura incompleta. */
export class SsotSealCoverageError extends Error {
    public readonly unclassified: readonly string[];
    public readonly phantom: readonly string[];
    public readonly uncoveredContract: readonly string[];
    public readonly coveragePct: number;

    constructor(
        unclassified: readonly string[],
        phantom: readonly string[],
        uncoveredContract: readonly string[],
        coveragePct: number,
    ) {
        super(
            'SSOT_SEAL_COVERAGE_ERROR: cobertura del sello ' +
                `${coveragePct.toFixed(2)} % - sin clasificar=[${unclassified.join(', ')}] - ` +
                `fantasma=[${phantom.join(', ')}] - ` +
                `contrato sin sellar=[${uncoveredContract.join(', ')}].`,
        );
        this.name = 'SsotSealCoverageError';
        this.unclassified = unclassified;
        this.phantom = phantom;
        this.uncoveredContract = uncoveredContract;
        this.coveragePct = coveragePct;
    }
}

export interface SsotIntegrityReport {
    intact: boolean;
    computedHash: string;
    referenceHash: string;
    /** F-07: `SSOT_INTEGRITY_HASH` presente y distinta del sello primario. */
    envHashDivergent: boolean;
    /** P-03: cobertura del sello sobre las claves exportadas (0..100). */
    sealCoveragePct: number;
    /** Claves exportadas sin clasificar en el sello (debe ser []). */
    unclassifiedKeys: readonly string[];
    /** P-03: claves de `Object.keys(EAR_OS_SSOT_V15)` sin grupo (debe ser []). */
    uncoveredContractKeys: readonly string[];
    /** Claves exportadas ausentes del contrato tipado v15 (debe ser []). */
    unprojectedKeys: readonly string[];
    invariantsOk: boolean;
    violatedInvariants: string[];
}

interface CanonicalNumber {
    value: number;
}

interface CanonicalString {
    value: string;
}

interface CanonicalObject {
    nested: Record<string, number>;
}

type CanonicalValue = CanonicalNumber | CanonicalString | CanonicalObject;

/**
 * VERIFICACION DE COBERTURA (P-03 / F-06).
 *
 * Toda clave del SSOT v15 debe estar clasificada en MUST / SHOULD / MAY. El
 * chequeo es CUADRUPLE y fail-closed; basta con que una sola condición falle
 * para que la verificacion LANZE (`SsotSealCoverageError`) en lugar de pasar
 * en silencio:
 *
 *   1. Ninguna clave exportada de la Zona Cero sin grupo de sello.
 *   2. Ninguna clasificacion fantasma (clave clasificada inexistente).
 *   3. Ninguna clave tactil del contrato (`Object.keys(EAR_OS_SSOT_V15)`) sin
 *      grupo declarado: si se añade `LIMITE_FOO` a la interfaz y se olvida su
 *      valor, el sello no puede fingir 100 %.
 *   4. Ninguna clave exportada ausente del contrato tipado (fantasma inverso).
 *
 * Mas la exigencia de cobertura == 100,00 %.
 */
export function assertSealCoverage(): number {
    const unclassified = findUnclassifiedSsotKeys();
    const phantom = findPhantomSsotKeys();
    const uncoveredContract = [
        ...findUnclassifiedContractKeys(),
        ...findMisplacedContractKeys(),
        ...findUnprojectedSsotKeys(),
    ];
    const coveragePct = computeSealCoveragePct();

    if (
        unclassified.length > 0 ||
        phantom.length > 0 ||
        uncoveredContract.length > 0 ||
        coveragePct !== 100 ||
        Object.keys(SSOT_CONTRACT_GROUP).length === 0
    ) {
        throw new SsotSealCoverageError(unclassified, phantom, uncoveredContract, coveragePct);
    }
    return coveragePct;
}

/** Serializa un valor del SSOT a la forma canonica. */
function toCanonicalValue(value: unknown): CanonicalValue {
    if (typeof value === 'number') {
        return { value };
    }
    if (typeof value === 'string') {
        return { value };
    }
    if (Array.isArray(value)) {
        return { value: value.join(',') };
    }
    if (typeof value === 'object' && value !== null) {
        const nested: Record<string, number> = {};
        for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
            if (typeof child === 'number') {
                nested[key] = child;
            }
        }
        return { nested };
    }
    throw new Error(`SSOT_CANONICALIZE_ERROR: tipo no serializable (${typeof value}).`);
}

/**
 * Serializacion canonica y determinista del SSOT v15.
 *
 * P-03 · ALGORITMO EXHAUSTIVO:
 *   1. Se itera `Object.keys(EAR_OS_SSOT_V15)` (exactamente lo que la directiva
 *      T2 exige: grupos MUST / SHOULD / MAY + autoridad `SELLO`). Si una clave
 *      exportada no figura en `SSOT_CONTRACT_GROUP`, se LANZA antes de hashear:
 *      el hash no puede ignorar ninguna clave del SSOT.
 *   2. Cada grupo se recorre con sus claves ordenadas (`sort()`), y la clave
 *      debe estar en el bucket que el sello declara (`SSOT_KEY_SEAL_GROUP`).
 *
 * Resultado: cualquier clave nueva de la Zona Cero que no se clasifique rompe
 * el build (G-1) y la auditoria (G-4) en lugar de quedar fuera del sello.
 */
function canonicalize(): Record<string, CanonicalValue> {
    assertSealCoverage();

    const ordered: Record<string, CanonicalValue> = {};

    // (1) Recorrido de TODAS las claves exportadas por el SSOT v15.
    for (const contractKey of Object.keys(EAR_OS_SSOT_V15)) {
        const group = SSOT_CONTRACT_GROUP[contractKey as keyof typeof SSOT_CONTRACT_GROUP];
        if (group === undefined) {
            throw new SsotSealCoverageError([], [], [contractKey], computeSealCoveragePct());
        }
        if (!(SSOT_V15_GROUPS as readonly string[]).includes(contractKey) && contractKey !== 'SELLO') {
            throw new Error(
                `SSOT_CANONICALIZE_ERROR: la clave '${contractKey}' se exporta pero no es un grupo sellable.`,
            );
        }
    }

    // (2) Serializacion determinista por grupo sellable.
    for (const group of SSOT_V15_GROUPS) {
        const bucket = EAR_OS_SSOT_V15[group] as Readonly<Record<string, unknown>>;
        for (const key of Object.keys(bucket).sort()) {
            const sealGroup = SSOT_KEY_SEAL_GROUP[key];
            if (sealGroup !== group) {
                throw new Error(
                    `SSOT_CANONICALIZE_ERROR: la clave '${key}' figura en el grupo '${group}' ` +
                        `pero el sello la clasifica como '${String(sealGroup)}'.`,
                );
            }
            ordered[key] = toCanonicalValue(bucket[key]);
        }
    }

    // (3) Cierre de cobertura: el hash debe cubrir exactamente las claves
    // proyectadas por el contrato v15. Cualquier desviacion (clave proyectada
    // pero no hasheada, o viceversa) aborta antes de firmar el digest.
    const projected = listSsotV15KeysFromContract();
    const hashed = Object.keys(ordered).sort();
    if (projected.length !== hashed.length || projected.some((key, index) => key !== hashed[index])) {
        throw new Error(
            `SSOT_CANONICALIZE_ERROR: cobertura del hash (${hashed.length}) != contrato v15 ` +
                `(${projected.length}). Claves fuera del hash: ` +
                `[${projected.filter((key) => !hashed.includes(key)).join(', ')}].`,
        );
    }

    return ordered;
}

function stringifyCanonical(input: Record<string, CanonicalValue>): string {
    const entries = Object.entries(input).map(([key, value]) => {
        if ('value' in value) {
            const numeric = typeof value.value === 'number' ? value.value.toFixed(2) : value.value;
            return `${key}:${numeric}`;
        }

        const sortedNested = Object.keys(value.nested)
            .sort()
            .map((k) => `${k}:${value.nested[k].toFixed(4)}`)
            .join(',');
        return `${key}:{${sortedNested}}`;
    });

    return entries.sort().join('|');
}

/** Claves efectivamente cubiertas por el hash canonico (auditoria). */
export function listCanonicalizedKeys(): readonly string[] {
    return Object.freeze(Object.keys(canonicalize()));
}

/**
 * Calcula el hash SHA-256 canonico del SSOT en runtime.
 * Lanza `SsotSealCoverageError` si la clasificacion no cubre el 100 %.
 */
export function computeSsotHash(): string {
    const canonical = stringifyCanonical(canonicalize());
    return createHash('sha256').update(canonical).digest('hex');
}
/**
 * Invariantes de negocio que deben cumplirse SIEMPRE. Su violacion indica
 * manipulacion o regresion del motor financiero.
 */
export function validateSsotInvariants(): string[] {
    const violations: string[] = [];

    const splitSum = SPLIT_SOBERANO.artista + SPLIT_SOBERANO.earOs + SPLIT_SOBERANO.vimume;
    if (Math.abs(splitSum - 1) > 0.0001) {
        violations.push('SPLIT_SOBERANO no suma 100% (80/10/10).');
    }

    const expectedSafeCeiling = LIMITE_B2G_LCSP_EUR * 0.95;
    if (Math.abs(SAFE_LCSP_CEILING_EUR - expectedSafeCeiling) > 0.01) {
        violations.push('SAFE_LCSP_CEILING no es el 95% de LIMITE_B2G_LCSP_EUR.');
    }

    if (Math.abs(AJUSTE_PREVENTIVO_B2G_EUR - SAFE_LCSP_CEILING_EUR) > 0.01) {
        violations.push('AJUSTE_PREVENTIVO_B2G_EUR diverge de SAFE_LCSP_CEILING_EUR.');
    }

    if (DEPOSITO_STRIPE_EUR !== 100) {
        violations.push('DEPOSITO_STRIPE_EUR ha sido alterado (debe ser 100,00 EUR).');
    }

    if (TARIFA_BASE_SOLISTA_EUR !== 350) {
        violations.push('TARIFA_BASE_SOLISTA_EUR ha sido alterado (debe ser 350,00 EUR).');
    }

    if (TARIFA_ESTANDAR_SOLISTA_EUR !== 550 || TARIFA_ESTANDAR_SOLISTA_EUR <= TARIFA_BASE_SOLISTA_EUR) {
        violations.push('TARIFA_ESTANDAR_SOLISTA_EUR alterada (550,00 EUR y debe superar el suelo).');
    }

    if (SOLISTA_KM_INCLUIDOS !== 100) {
        violations.push('SOLISTA_KM_INCLUIDOS alterado (la tarifa estandar incluye 100 km).');
    }

    if (RESERVA_BLOQUEO_PCT !== 0.5) {
        violations.push('RESERVA_BLOQUEO_PCT alterado (la reserva de bloqueo es el 50% del total).');
    }

    if (LIMITE_SPL_DB !== 75 || WATTS_PER_PAX !== 12) {
        violations.push('Rider acustico alterado (75 dB SPL / 12 W-pax).');
    }

    if (LOGISTICA_EUR_PER_KM !== 0.5 || LOGISTICA_KM_EXENTOS !== 100) {
        violations.push('Logistica S-Class alterada (0,50 EUR/km a partir del km 100).');
    }

    if (HUB_MENTRIDA_COORDINATES.latitude !== 40.2378 || HUB_MENTRIDA_COORDINATES.longitude !== -4.1953) {
        violations.push('Coordenadas del Hub Mentrida alteradas (40.2378, -4.1953).');
    }

    if (HUB_MENTRIDA_ADDRESS.postalCode !== '45214') {
        violations.push('Codigo postal del Hub Mentrida alterado (45214).');
    }

    if (SUPLEMENTO_HOTEL_EUR !== 80 || LOGISTICA_KM_HOTEL !== 200 || HORA_FIN_HOTEL !== 1) {
        violations.push('Suplemento hotelero alterado (80 EUR / >200 km / fin >= 1:00 AM).');
    }

    if (VAT_RATE !== 0.21) {
        violations.push('VAT_RATE alterado (debe ser 21%).');
    }

    if (UNIVERSAL_VERTICALS.join(',') !== 'bodas,empresas,gobiernos,familia,arsenal') {
        violations.push('UNIVERSAL_VERTICALS alterado (5 macro-verticales canonicas).');
    }

    return violations;
}

/**
 * Verifica la integridad del SSOT en runtime (F-07 - precedencia invertida).
 *
 * Resolucion de la referencia:
 *   1. `KNOWN_GOOD_SSOT_HASH` es la referencia PRIMARIA (sello del CEO).
 *   2. Si `SSOT_INTEGRITY_HASH` existe y DIVERGE del sello, se registra la
 *      violacion y el reporte es `intact: false`. La variable de entorno ya NO
 *      puede sustituir al sello en silencio.
 *
 * Tambien exige cobertura del sello del 100 % (P-03) y devuelve las claves sin
 * clasificar para que el llamante pueda abortar con nombre y apellidos.
 */
export function verifySsotIntegrity(): SsotIntegrityReport {
    const computedHash = computeSsotHash();
    const referenceHash = KNOWN_GOOD_SSOT_HASH;
    const envHash = process.env.SSOT_INTEGRITY_HASH?.trim() || null;
    const envHashDivergent = envHash !== null && envHash !== referenceHash;

    const violations = [...validateSsotInvariants()];
    if (envHashDivergent) {
        violations.push(
            'SSOT_INTEGRITY_HASH diverge del sello primario KNOWN_GOOD_SSOT_HASH (override prohibido).',
        );
    }

    const unclassifiedKeys = findUnclassifiedSsotKeys();
    const uncoveredContractKeys = [
        ...findUnclassifiedContractKeys(),
        ...findMisplacedContractKeys(),
    ];
    const unprojectedKeys = findUnprojectedSsotKeys();
    const coveragePct = computeSealCoveragePct();

    if (unclassifiedKeys.length > 0) {
        violations.push(
            `Claves exportadas sin clasificar en el sello: ${unclassifiedKeys.join(', ')}.`,
        );
    }
    if (uncoveredContractKeys.length > 0) {
        violations.push(
            `Claves de EAR_OS_SSOT_V15 sin grupo de sello: ${uncoveredContractKeys.join(', ')}.`,
        );
    }
    if (unprojectedKeys.length > 0) {
        violations.push(
            `Claves exportadas ausentes del contrato v15 (fuera del hash): ${unprojectedKeys.join(', ')}.`,
        );
    }
    if (coveragePct !== 100) {
        violations.push(`Cobertura del sello ${coveragePct.toFixed(2)} % < 100,00 % (P-03).`);
    }

    const invariantsOk = violations.length === 0;
    const hashOk = referenceHash.length > 0 && computedHash === referenceHash;

    return {
        intact: hashOk && invariantsOk,
        computedHash,
        referenceHash,
        envHashDivergent,
        sealCoveragePct: coveragePct,
        unclassifiedKeys,
        uncoveredContractKeys: Object.freeze(uncoveredContractKeys),
        unprojectedKeys,
        invariantsOk,
        violatedInvariants: violations,
    };
}

/**
 * Sello primario del SSOT (referencia unica de verdad).
 *
 * P-04 - SIN OVERRIDE: este valor solo cambia mediante el acto sancionado
 * `npm run ssot:resel` (exige `SSOT_RESEL_AUTHORITY=CEO` y falla en CI).
 */
export const KNOWN_GOOD_SSOT_HASH = 'cce29f65cdf74dfde75f2f6d4162559bf1fb024116cdfaecb47776e4b3ccbc8f';

export { EAR_OS_SSOT };

