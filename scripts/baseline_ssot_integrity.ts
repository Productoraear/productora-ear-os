/**
 * RE-SELLADO SANCIONADO DEL SSOT FINANCIERO (EAR OS - ZONA CERO)
 * ---------------------------------------------------------------------------
 * F-15 · SEPARACION AUDITORIA / SELLADO:
 *   `audit:ssot` (audit_ssot_integrity.cjs) SOLO audita: no escribe en disco.
 *   Este script es el UNICO procedimiento autorizado de re-sellado y exige
 *   autoridad explicita:
 *
 *     SSOT_RESEL_AUTHORITY=CEO npm run ssot:resel -- --seal
 *
 * Salvaguardas (fail-closed):
 *   1. Sin `SSOT_RESEL_AUTHORITY=CEO` -> Exit 1 (no se sella nada).
 *   2. En CI (`CI=true`) -> Exit 1 siempre: el sello se firma en local y se
 *      revisa en el PR, nunca desde un runner.
 *   3. Invariantes de negocio violados -> Exit 1, no se escribe nada.
 *   4. Cobertura del sello < 100 % -> Exit 1, no se escribe nada.
 *   5. Sin `--seal` -> modo auditoria (no escribe).
 *
 * Uso:
 *   SSOT_RESEL_AUTHORITY=CEO npm run ssot:resel            (audita)
 *   SSOT_RESEL_AUTHORITY=CEO npm run ssot:resel -- --seal  (sella)
 * ---------------------------------------------------------------------------
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    KNOWN_GOOD_SSOT_HASH,
    assertSealCoverage,
    computeSsotHash,
    listCanonicalizedKeys,
    validateSsotInvariants,
} from '../src/lib/security/ssotIntegrityGuard';

const HASH_PATTERN: RegExp = /export const KNOWN_GOOD_SSOT_HASH = '[a-f0-9]{64}';/;
const scriptDir: string = path.dirname(fileURLToPath(import.meta.url));
const guardPath: string = path.resolve(scriptDir, '../src/lib/security/ssotIntegrityGuard.ts');

const authority: string = (process.env.SSOT_RESEL_AUTHORITY ?? '').trim();
const isCi: boolean = (process.env.CI ?? '').trim().toLowerCase() === 'true';
const wantsSeal: boolean = process.argv.includes('--seal');

console.log('-- SSOT RESEAL (acto sancionado) ---------------------------------');

/**
 * Modo AUDITAR (por defecto, sin `--seal`): SIEMPRE ejecuta la auditoría, sin
 * exigir autoridad. Lo consume el hook `pre-commit` de TIER-1 para verificar
 * que la Zona Cero no ha mutado. La salvaguarda CONST-2 se mantiene intacta
 * porque este modo no escribe ni una línea en disco (F-15: auditar != sellar).
 *
 * Modo SELLAR (`--seal`): exige `SSOT_RESEL_AUTHORITY=CEO`, tal como manda
 * CONST-2 ("ninguna IA puede sellar el SSOT por sí misma").
 */
if (wantsSeal && authority !== 'CEO') {
    console.error(
        'RESEAL DENEGADO: exige SSOT_RESEL_AUTHORITY=CEO. ' +
            `Recibido: '${authority || '(vacio)'}'. Ninguna IA puede sellar el SSOT por si misma (CONST-2).`,
    );
    process.exit(1);
}

if (wantsSeal && isCi) {
    console.error(
        'RESEAL DENEGADO: CI=true. El sello del SSOT se firma en local con acta del CEO ' +
            'y se revisa en el PR; jamas desde un runner (P-04).',
    );
    process.exit(1);
}

const computedHash: string = computeSsotHash();
const violations: readonly string[] = validateSsotInvariants();
const referenceHash: string = KNOWN_GOOD_SSOT_HASH;

let coveragePct: number;
try {
    coveragePct = assertSealCoverage();
} catch (error: unknown) {
    console.error(
        'RESEAL ABORTADO: cobertura del sello incompleta (P-03). ' +
            (error instanceof Error ? error.message : String(error)),
    );
    process.exit(1);
}

console.log(`claves cubiertas : ${listCanonicalizedKeys().length}`);
console.log(`cobertura sello  : ${coveragePct.toFixed(2)} %`);
console.log(`hash calculado   : ${computedHash}`);
console.log(`hash referencia  : ${referenceHash}`);
console.log(`coincide         : ${computedHash === referenceHash ? 'SI' : 'NO'}`);
console.log(`invariantes      : ${violations.length === 0 ? 'OK' : `VIOLADOS (${violations.length})`}`);
for (const violation of violations) console.log(`   x ${violation}`);

if (violations.length > 0) {
    console.error('\nRESEAL ABORTADO: corrige los invariantes antes de sellar.');
    process.exit(1);
}

// `wantsSeal` ya se declaró en la guarda CONST-2 (línea 42). Duplicarlo aquí
// rompía `tsc` (TS2451) y, por tanto, el propio hook pre-commit.
if (!wantsSeal) {
    console.log('\nModo auditoria (sin --seal). No se escribe nada en disco.');
    process.exit(computedHash === referenceHash ? 0 : 1);
}

const source: string = readFileSync(guardPath, 'utf8');
const nextSource: string = source.replace(
    HASH_PATTERN,
    `export const KNOWN_GOOD_SSOT_HASH = '${computedHash}';`,
);

if (nextSource === source) {
    console.log('\nEl hash ya estaba sellado. Nada que escribir.');
    process.exit(0);
}

writeFileSync(guardPath, nextSource, 'utf8');

const sealed: string = readFileSync(guardPath, 'utf8');
if (!sealed.includes(`KNOWN_GOOD_SSOT_HASH = '${computedHash}'`)) {
    console.error('\nFALLO DE SELLADO: el hash no quedo escrito en el guardian.');
    process.exit(1);
}

console.log(`\nSSOT SELLADO: ${computedHash}`);
console.log('Registra la sancion del CEO en el commit antes del push a origin (Coolify).');
process.exit(0);
