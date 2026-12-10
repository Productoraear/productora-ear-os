#!/usr/bin/env node
/**
 * S-01 - Auditoria de integridad criptografica de la Zona Cero
 * ---------------------------------------------------------------------------
 * F-15 - SEPARACION AUDITORIA / SELLADO (solo lectura):
 *   Este script JAMAS escribe en disco. El re-sellado vive en
 *   `scripts/baseline_ssot_integrity.ts` (clave `npm run ssot:resel`) y exige
 *   `SSOT_RESEL_AUTHORITY=CEO`. Antes `audit:ssot` apuntaba al script de sellado:
 *   una auditoria de CI podia mutar el sello. Esa era la brecha F-15.
 *
 * F-06 / F-07 - Consume el guard v15 (`verifySsotIntegrity`):
 *   - F-06: cobertura del sello sobre TODAS las claves exportadas = 100 %
 *     (antes 9 claves del SSOT quedaban fuera del hash).
 *   - F-07: `KNOWN_GOOD_SSOT_HASH` es la referencia primaria. Si
 *     `SSOT_INTEGRITY_HASH` existe y diverge -> violacion y Exit 1.
 *   - P-03: cobertura < 100 % -> Exit 1.
 *
 * Ejecucion in-process via tsx/esm (0 procesos hijos, 0 escrituras).
 * ---------------------------------------------------------------------------
 */
'use strict';

async function main() {
  await import('tsx/esm');
  const { verifySsotIntegrity } = await import('./ssot_integrity_verify.ts');

  const report = verifySsotIntegrity();

  console.log('-- SSOT INTEGRITY AUDIT (v15) ------------------------------------');
  console.log(`cobertura sello  : ${report.sealCoveragePct.toFixed(2)} %`);
  console.log(`claves sin sello : ${report.unclassifiedKeys.length}`);
  console.log(`contrato v15     : ${report.uncoveredContractKeys.length} sin grupo / ${report.unprojectedKeys.length} sin proyectar`);
  console.log(`hash calculado   : ${report.computedHash}`);
  console.log(`hash referencia  : ${report.referenceHash}`);
  console.log(`coincide         : ${report.computedHash === report.referenceHash ? 'SI' : 'NO'}`);
  console.log(`envOverride      : ${report.envHashDivergent ? 'DIVERGENTE (prohibido)' : 'ausente/igual'}`);
  console.log(`invariantes      : ${report.invariantsOk ? 'OK' : `VIOLADOS (${report.violatedInvariants.length})`}`);

  for (const key of report.unclassifiedKeys) {
    console.log(`   x CLAVE SIN CLASIFICAR: ${key}`);
  }
  for (const key of report.uncoveredContractKeys) {
    console.log(`   x CLAVE DEL CONTRATO v15 SIN GRUPO DE SELLO: ${key}`);
  }
  for (const key of report.unprojectedKeys) {
    console.log(`   x CLAVE EXPORTADA FUERA DEL CONTRATO v15 (no se sella): ${key}`);
  }
  for (const violation of report.violatedInvariants) {
    console.log(`   x ${violation}`);
  }

  if (!report.intact) {
    console.error('\n[FAIL] SSOT integrity mismatch:', {
      computedHash: report.computedHash,
      referenceHash: report.referenceHash,
      envHashDivergent: report.envHashDivergent,
      sealCoveragePct: report.sealCoveragePct,
      unclassifiedKeys: report.unclassifiedKeys,
      uncoveredContractKeys: report.uncoveredContractKeys,
      unprojectedKeys: report.unprojectedKeys,
      violations: report.violatedInvariants,
    });
    console.error('SSOT_EXIT=1');
    process.exit(1);
  }

  console.log(`\n[PASS] Zona Cero ear-os-ssot.ts verificada: ${report.computedHash}`);
  console.log('SSOT_EXIT=0');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

