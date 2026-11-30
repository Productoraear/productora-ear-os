#!/usr/bin/env node
/**
 * S-01: Auditoría de integridad criptográfica de la Zona Cero (ear-os-ssot.ts)
 * Ejecución in-process vía tsx/esm (0 procesos hijos).
 */
'use strict';

async function main() {
  await import('tsx/esm');
  const {
    computeSsotHash,
    KNOWN_GOOD_SSOT_HASH,
    validateSsotInvariants,
  } = await import('../src/lib/security/ssotIntegrityGuard.ts');

  const computed = computeSsotHash();
  const violations = validateSsotInvariants();

  if (computed !== KNOWN_GOOD_SSOT_HASH || violations.length > 0) {
    console.error('[FAIL] SSOT integrity mismatch:', {
      computed,
      expected: KNOWN_GOOD_SSOT_HASH,
      violations,
    });
    process.exit(1);
  }

  console.log('[PASS] Zona Cero ear-os-ssot.ts verificada:', computed);
  console.log('SSOT_EXIT=0');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
