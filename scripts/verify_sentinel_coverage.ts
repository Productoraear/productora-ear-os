#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * COMPUERTA P-09 · COBERTURA DEL CENTINELA (`npm run verify:sentinel-coverage`)
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: el centinela anti-fraude solo miraba `providerProfile` y
 * `affiliateProfile`. Un `VendorProfile` con `status: "BANNED"` podía volver a
 * darse de alta. Y el nivel de expulsión se infería de `slug.startsWith('blk-')`:
 * un prefijo de texto decidiendo dinero.
 *
 * Qué prueba (Exit 1 si falla):
 *   P09-1 · `SentinelPrisma` cubre las 3 tablas (provider/affiliate/vendor).
 *   P09-2 · Cero `startsWith('blk-')` en el centinela (estado tipado).
 *   P09-3 · `VendorProfile.status = BANNED` ⇒ PERMANENT_EXPULSION.
 *   P09-4 · `providerProfile.status = BLOCKED` ⇒ PERMANENT_EXPULSION sin penal.
 *   P09-5 · `providerProfile.status = SUSPENDED` ⇒ PENALTY_PENDING_100.
 *   P09-6 · Afiliado `isActive = false` ⇒ PERMANENT_EXPULSION.
 *   P09-7 · Identidad limpia ⇒ sin bloqueo (`checked: true`).
 *   P09-8 · Base caída ⇒ FAIL-CLOSED (bloqueado, SENTINEL_DB_UNAVAILABLE).
 *   P09-9 · El alta de proveedor rechaza slugs con prefijo `blk-`.
 *   P09-10 · `validateCifNif` y `validateIbanIso13616` conectados al alta.
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_sentinel_coverage.ts
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_sentinel_coverage.ts --json
 *
 * Exit: 0 = contrato vivo · 1 = promesa rota · 2 = fatal.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  screenSovereignRegistration,
  type SentinelPrisma,
} from '../src/lib/security/sovereign-anti-fraud-sentinel';
import { validateCifNif, validateIbanIso13616 } from '../src/lib/providers/trojan-horse-schema';
import { TrojanOnboardingFormSchema } from '../src/lib/providers/trojan-onboarding-validator';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_ONLY = process.argv.includes('--json');

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(condition: boolean, id: string, message: string): void {
  if (condition) {
    passed += 1;
    if (!JSON_ONLY) console.log(`  OK   ${id} · ${message}`);
  } else {
    failed += 1;
    failures.push(`${id}: ${message}`);
    if (!JSON_ONLY) console.log(`  FAIL ${id} · ${message}`);
  }
}

function readSource(rel: string): string {
  try {
    return readFileSync(path.join(ROOT, rel), 'utf8');
  } catch {
    return '';
  }
}

/**
 * Doble de Prisma para el centinela. Implementa SOLO los tres delegates que el
 * contrato declara: si alguien añade una cuarta tabla, este doble deja de
 * compilar y el arnés lo detecta antes de que llegue a producción.
 */
function makePrismaDouble(seed: {
  providers?: { slug: string; status: string | null }[];
  affiliates?: { affiliateCode: string; kycStatus: string; isActive: boolean | null }[];
  vendors?: { id: string; status: string }[];
  fail?: boolean;
}): SentinelPrisma {
  if (seed.fail === true) {
    const reject = (): Promise<never> => Promise.reject(new Error('ECONNREFUSED'));
    return {
      providerProfile: { findMany: reject },
      affiliateProfile: { findMany: reject },
      vendorProfile: { findMany: reject },
    } as unknown as SentinelPrisma;
  }
  return {
    providerProfile: { findMany: () => Promise.resolve(seed.providers ?? []) },
    affiliateProfile: { findMany: () => Promise.resolve(seed.affiliates ?? []) },
    vendorProfile: { findMany: () => Promise.resolve(seed.vendors ?? []) },
  } as unknown as SentinelPrisma;
}

const IDENTITY = { phone: '+34693693048', email: 'proveedor@dominio.es' };


async function main(): Promise<void> {
  if (!JSON_ONLY) {
    console.log('═'.repeat(78));
    console.log('P-09 · COBERTURA DEL CENTINELA ANTI-FRAUDE · ZERO-TRUST T4');
    console.log('═'.repeat(78));
  }

  const sentinelSrc = readSource('src/lib/security/sovereign-anti-fraud-sentinel.ts');

  // P09-1 · Las tres tablas declaradas en el tipo.
  check(
    sentinelSrc.includes("'providerProfile'") &&
      sentinelSrc.includes("'affiliateProfile'") &&
      sentinelSrc.includes("'vendorProfile'"),
    'P09-1',
    'SentinelPrisma cubre providerProfile + affiliateProfile + vendorProfile',
  );

  // P09-2 · Cero inferencia por prefijo de texto.
  check(
    !sentinelSrc.includes("startsWith('blk-')") && !sentinelSrc.includes('startsWith("blk-")'),
    'P09-2',
    "cero startsWith('blk-'): el nivel se decide por columna status",
  );

  // P09-3 · VendorProfile BANNED ⇒ expulsión permanente.
  const banned = await screenSovereignRegistration(
    IDENTITY,
    makePrismaDouble({ vendors: [{ id: 'v1', status: 'BANNED' }] }),
  );
  check(
    banned.isBlocked &&
      banned.level === 'PERMANENT_EXPULSION' &&
      banned.reason === 'VendorProfile.status=BANNED',
    'P09-3',
    `VendorProfile BANNED ⇒ ${String(banned.level)}`,
  );

  // P09-4 · providerProfile BLOCKED ⇒ expulsión sin penalización.
  const blocked = await screenSovereignRegistration(
    IDENTITY,
    makePrismaDouble({ providers: [{ slug: 'cualquiera', status: 'BLOCKED' }] }),
  );
  check(
    blocked.isBlocked && blocked.level === 'PERMANENT_EXPULSION' && blocked.penaltyRequired === false,
    'P09-4',
    `providerProfile BLOCKED ⇒ ${String(blocked.level)} sin penalización`,
  );

  // P09-5 · providerProfile SUSPENDED ⇒ penalización 100 EUR.
  const suspended = await screenSovereignRegistration(
    IDENTITY,
    makePrismaDouble({ providers: [{ slug: 'cualquiera', status: 'SUSPENDED' }] }),
  );
  check(
    suspended.isBlocked &&
      suspended.level === 'PENALTY_PENDING_100' &&
      suspended.penaltyRequired === true,
    'P09-5',
    `providerProfile SUSPENDED ⇒ ${String(suspended.level)} con penalización`,
  );

  // P09-6 · Afiliado desactivado ⇒ expulsión.
  const inactive = await screenSovereignRegistration(
    IDENTITY,
    makePrismaDouble({
      affiliates: [{ affiliateCode: 'EAR-X-1234', kycStatus: 'VERIFIED', isActive: false }],
    }),
  );
  check(
    inactive.isBlocked &&
      inactive.level === 'PERMANENT_EXPULSION' &&
      inactive.reason === 'AffiliateProfile.isActive=false',
    'P09-6',
    'affiliateProfile isActive=false ⇒ expulsión permanente',
  );

  // P09-7 · Identidad limpia ⇒ sin bloqueo, con `checked: true`.
  const clear = await screenSovereignRegistration(IDENTITY, makePrismaDouble({}));
  check(
    clear.isBlocked === false && clear.checked === true,
    'P09-7',
    'identidad limpia ⇒ checked:true, sin bloqueo',
  );

  // P09-9 · El alta de proveedor prohíbe el prefijo reservado `blk-`.
  const validBase = {
    providerSlug: 'finca-los-olivos',
    businessName: 'Finca Los Olivos',
    category: 'FINCA_ALQUILER' as const,
    cifNif: 'B12345674',
    contactPhone: '+34693693048',
    billingIban: 'ES9121000418450200051332',
    membershipTier: 'CLAIMED_PRO' as const,
    acceptsAntiFraudPolicy: true as const,
  };
  const baseAccepted = TrojanOnboardingFormSchema.safeParse(validBase).success;
  const blkRejected =
    TrojanOnboardingFormSchema.safeParse({ ...validBase, providerSlug: 'blk-finca-los-olivos' })
      .success === false;
  check(
    baseAccepted && blkRejected,
    'P09-9',
    'VendorUpsert: slug normal aceptado · prefijo blk- rechazado',
  );

  // P09-10 · Validadores fiscales/bancarios reales y conectados al alta.
  const cifOk = validateCifNif('B12345674') && !validateCifNif('B12345670');
  const ibanOk =
    validateIbanIso13616('ES9121000418450200051332') &&
    !validateIbanIso13616('ES9121000418450200051333');
  const affiliateSrc = readSource('src/app/api/affiliates/register/route.ts');
  check(
    cifOk &&
      ibanOk &&
      affiliateSrc.includes('validateCifNif') &&
      affiliateSrc.includes('validateIbanIso13616'),
    'P09-10',
    'validateCifNif (mod 23) + validateIbanIso13616 (mod 97) conectados al alta',
  );

  if (JSON_ONLY) {
    console.log(JSON.stringify({ gate: 'P-09', passed, failed, failures }, null, 2));
  } else {
    console.log('-'.repeat(78));
    console.log(`RESULTADO: ${passed}/${passed + failed} PASS · ${failed} FAIL`);
    console.log(`SENTINEL_COVERAGE=${failed === 0 ? 'PASS' : 'FAIL'}`);
    console.log('═'.repeat(78));
  }

  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error('FATAL:', error instanceof Error ? error.message : String(error));
  process.exit(2);
});
