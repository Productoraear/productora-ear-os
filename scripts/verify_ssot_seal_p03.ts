/**
 * ════════════════════════════════════════════════════════════════════════════
 * VERIFY_SSOT_SEAL_P03.ts — ARNÉS DE PUERTAS P-03 / P-04 (Sello SSOT v15)
 * ════════════════════════════════════════════════════════════════════════════
 * Prueba, con Exit Code, que las compuertas nuevas de T2 son BINARIAS:
 *
 *   A1  P-03 · la cobertura del sello es exactamente 100,00 %.
 *   A2  P-03 · `Object.keys(EAR_OS_SSOT_V15)` está totalmente clasificado.
 *   A3  P-03 · cero claves exportadas sin proyectar en el contrato v15.
 *   A4  P-03 · cero clasificaciones fantasma.
 *   A5  P-04 · `SSOT_INTEGRITY_HASH` divergente => `intact: false` (no override).
 *   A6  P-04 · `SSOT_INTEGRITY_HASH` igual al sello => no introduce violación.
 *   A7  F-07 · la referencia primaria es `KNOWN_GOOD_SSOT_HASH` (64 hex).
 *   A8  F-06 · el hash cubre las 26 claves de negocio (no 9 como antes).
 *   A9  F-06 · `canonicalize()` es determinista y respeta los invariantes.
 *
 * Uso:  npm run verify:ssot-seal
 * Salida: Exit 0 = PASS · Exit 1 = FAIL.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
    KNOWN_GOOD_SSOT_HASH,
    assertSealCoverage,
    computeSsotHash,
    listCanonicalizedKeys,
    validateSsotInvariants,
    verifySsotIntegrity,
} from '../src/lib/security/ssotIntegrityGuard';
import {
    SSOT_CONTRACT_TOP_LEVEL_KEYS,
    computeSealCoveragePct,
    findUnclassifiedContractKeys,
    findUnclassifiedSsotKeys,
    findUnprojectedSsotKeys,
    listContractKeys,
    listSsotV15Keys,
    listSsotV15KeysFromContract,
} from '../src/lib/ssot-v15/00-constitution';

/**
 * Claves de negocio del SSOT v15 (Zona Cero + capa operativa T3).
 *
 * 26 claves históricas + `SEATING_PLANNER_LICENSE_EUR` (Capa 2 SHOULD, T3/F-23).
 * El número se declara UNA vez: si alguien añade una clave sin sellarla, la
 * cobertura cae por debajo del 100 % y este arnés lo detecta (P-03).
 */
const SSOT_V15_KEY_COUNT = 27;

let checks = 0;
let failures = 0;

function ok(label: string, condition: boolean, detail = ''): void {
    checks += 1;
    if (condition) {
        console.log(`  PASS ${label}`);
    } else {
        failures += 1;
        console.log(`  FAIL ${label}${detail ? ` -> ${detail}` : ''}`);
    }
}

console.log('=== A1 · P-03 cobertura exacta 100,00 % ===');
const coverage = computeSealCoveragePct();
ok(`cobertura = 100 (recibido ${coverage})`, coverage === 100);
let asserted = 0;
try {
    asserted = assertSealCoverage();
} catch (error: unknown) {
    ok('assertSealCoverage() no lanza', false, error instanceof Error ? error.message : String(error));
}
ok(`assertSealCoverage() devuelve 100 (recibido ${asserted})`, asserted === 100);

console.log('\n=== A2 · P-03 Object.keys(EAR_OS_SSOT_V15) clasificado ===');
const contractKeys = listContractKeys();
const unclassifiedContract = findUnclassifiedContractKeys();
ok(
    `Object.keys(EAR_OS_SSOT_V15) = [${contractKeys.join(', ')}]`,
    contractKeys.length === SSOT_CONTRACT_TOP_LEVEL_KEYS.length,
);
ok(
    `0 claves del contrato sin obligación (recibido ${unclassifiedContract.length})`,
    unclassifiedContract.length === 0,
    unclassifiedContract.join(', '),
);

console.log('\n=== A3 · P-03 cero claves exportadas sin proyectar ===');
const unprojected = findUnprojectedSsotKeys();
ok(
    `0 claves sin proyectar (recibido ${unprojected.length})`,
    unprojected.length === 0,
    unprojected.join(', '),
);

console.log('\n=== A4 · P-03 cero clasificaciones fantasma ===');
const unclassified = findUnclassifiedSsotKeys();
ok(
    `0 claves exportadas sin clasificar (recibido ${unclassified.length})`,
    unclassified.length === 0,
    unclassified.join(', '),
);

console.log('\n=== A5 · P-04 SSOT_INTEGRITY_HASH divergente => rojo ===');
const previousEnv = process.env.SSOT_INTEGRITY_HASH;
process.env.SSOT_INTEGRITY_HASH = 'f'.repeat(64);
const divergent = verifySsotIntegrity();
ok('envHashDivergent = true', divergent.envHashDivergent === true);
ok('intact = false (sin override posible)', divergent.intact === false);

console.log('\n=== A6 · P-04 SSOT_INTEGRITY_HASH igual al sello => no rompe ===');
process.env.SSOT_INTEGRITY_HASH = KNOWN_GOOD_SSOT_HASH;
const sameEnv = verifySsotIntegrity();
ok('envHashDivergent = false', sameEnv.envHashDivergent === false);
if (previousEnv === undefined) {
    delete process.env.SSOT_INTEGRITY_HASH;
} else {
    process.env.SSOT_INTEGRITY_HASH = previousEnv;
}

console.log('\n=== A7 · F-07 referencia primaria = KNOWN_GOOD_SSOT_HASH ===');
ok('KNOWN_GOOD_SSOT_HASH es SHA-256 hex (64)', /^[a-f0-9]{64}$/.test(KNOWN_GOOD_SSOT_HASH));
const report = verifySsotIntegrity();
ok('referenceHash === KNOWN_GOOD_SSOT_HASH', report.referenceHash === KNOWN_GOOD_SSOT_HASH);

console.log('\n=== A8 · F-06 el hash cubre las 27 claves de negocio ===');
const hashedKeys = listCanonicalizedKeys();
const exportedKeys = listSsotV15Keys();
const projectedKeys = listSsotV15KeysFromContract();
ok(
    `claves exportadas por la Zona Cero = ${SSOT_V15_KEY_COUNT} (recibido ${exportedKeys.length})`,
    exportedKeys.length === SSOT_V15_KEY_COUNT,
    exportedKeys.join(', '),
);
ok(
    `claves proyectadas en el contrato v15 = ${SSOT_V15_KEY_COUNT} (recibido ${projectedKeys.length})`,
    projectedKeys.length === SSOT_V15_KEY_COUNT,
);
ok(
    `claves hasheadas = ${SSOT_V15_KEY_COUNT} (recibido ${hashedKeys.length})`,
    hashedKeys.length === SSOT_V15_KEY_COUNT,
    hashedKeys.join(', '),
);
ok(
    'hash cubre TODAS las claves exportadas (antes omitia 9)',
    exportedKeys.every((key) => hashedKeys.includes(key)),
    exportedKeys.filter((key) => !hashedKeys.includes(key)).join(', '),
);

console.log('\n=== A9 · F-06 canonicalize() determinista ===');
const hash1 = computeSsotHash();
const hash2 = computeSsotHash();
ok('dos invocaciones producen el mismo hash', hash1 === hash2, `${hash1} vs ${hash2}`);
const violations = validateSsotInvariants();
ok(`invariantes de negocio OK (${violations.length} violaciones)`, violations.length === 0, violations.join(' | '));

console.log('\n-------------------------------------------------------------------');
console.log(`hash calculado : ${hash1}`);
console.log(`hash sellado   : ${KNOWN_GOOD_SSOT_HASH}`);
console.log(
    `estado sello   : ${hash1 === KNOWN_GOOD_SSOT_HASH ? 'SELLADO' : 'PENDIENTE DE FIRMA CEO (P-04)'}`,
);
console.log(`Aserciones: ${checks} - Fallos: ${failures}`);
console.log(failures === 0 ? 'VEREDICTO: PASS' : 'VEREDICTO: FAIL');
console.log('-------------------------------------------------------------------');
process.exit(failures === 0 ? 0 : 1);

