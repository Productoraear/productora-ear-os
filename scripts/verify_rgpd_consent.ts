/**
 * ════════════════════════════════════════════════════════════════════════════
 * RGPD · ARNÉS DE CONSENTIMIENTO Y DSAR (`npm run verify:rgpd-consent`)
 * ════════════════════════════════════════════════════════════════════════════
 * Problema que resuelve: el alta de afiliados/proveedores escribía el `User` en
 * Prisma y el resto en una bóveda JSON, SIN registro de consentimiento. El
 * RGPD (art. 7) exige DEMOSTRAR que el interesado consintió, con qué versión
 * exacta de la política y por qué canal. Y sin `dueAt` medido, el plazo de un
 * mes del art. 12.3 es una promesa verbal.
 *
 * Este arnés NO se cree nada: comprueba en disco y en ejecución.
 *   1. Estructura: los 3 modelos existen en `prisma/schema.prisma` con sus
 *      `@@map` y sus restricciones `@@unique` (audit_events append-only sin
 *      `updatedAt`, consent_records con uniq por versión, dsar_requests con
 *      `dueAt` obligatorio).
 *   2. Migración: existe el `migration.sql` con los 3 `CREATE TABLE`.
 *   3. Semántica en ejecución: `consent.contract.ts` cumple RGPD-1..RGPD-4
 *      (idempotencia, retirada sin borrado, plazo de 30 días, cero PII).
 *   4. Cableado: existe un punto de escritura real (`src/lib/rgpd/consent-store.ts`)
 *      que usa `prisma.consentRecord.create` — un contrato sin puerto de
 *      escritura sería otra fachada.
 *
 * Exit 0 sólo si TODAS las aserciones pasan. Ver `RESULTADO: n/n`.
 * Uso: node ./node_modules/tsx/dist/cli.mjs scripts/verify_rgpd_consent.ts
 * ════════════════════════════════════════════════════════════════════════════
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DSAR_LEGAL_BUDGET_DAYS,
  DSAR_REQUEST_TYPES,
  ConsentContractError,
  assertConsentRecord,
  buildDsarRequest,
  isConsentActive,
  isDsarOverdue,
  resolveConsentIdempotencyKey,
  resolveDsarDueAt,
} from '../src/lib/ssot-v15/02-contracts/consent.contract';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
const failures: string[] = [];

function check(label: string, condition: boolean, detail = ''): void {
  if (condition) {
    passed += 1;
    console.log(`  [OK  ] ${label}`);
  } else {
    failures.push(`${label}${detail ? ' :: ' + detail : ''}`);
    console.log(`  [FAIL] ${label}${detail ? ' :: ' + detail : ''}`);
  }
}

function read(rel: string): string {
  const abs = path.join(ROOT, rel);
  return existsSync(abs) ? readFileSync(abs, 'utf8') : '';
}

/**
 * SQL ejecutable de una migración: se descartan comentarios de línea (`--`) y de
 * bloque (`/* … *​/`). Un `DROP` dentro de un comentario de rollback NO es una
 * destrucción de datos; leerlo como tal sería un falso positivo que enseña a
 * ignorar la alarma.
 */
function sqlWithoutComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split(/\r?\n/)
    .map((line) => line.replace(/--.*$/, ''))
    .join('\n');
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* 1 · Esquema Prisma                                                          */
/* ──────────────────────────────────────────────────────────────────────────── */

console.log('RGPD · 1) Esquema Prisma (3 modelos persistidos)');
const schema = read('prisma/schema.prisma');
check('prisma/schema.prisma existe', schema.length > 0);
check('model AuditEvent presente', /model\s+AuditEvent\s*\{/.test(schema));
check('AuditEvent mapeada a audit_events', /@@map\("audit_events"\)/.test(schema));
check('model ConsentRecord presente', /model\s+ConsentRecord\s*\{/.test(schema));
check('ConsentRecord mapeada a consent_records', /@@map\("consent_records"\)/.test(schema));
check(
  'ConsentRecord con unicidad (subjectRef, policyId, policyVersion)',
  /@@unique\(\[subjectRef,\s*policyId,\s*policyVersion\]/.test(schema),
);
check('model DsarRequest presente', /model\s+DsarRequest\s*\{/.test(schema));
check('DsarRequest mapeada a dsar_requests', /@@map\("dsar_requests"\)/.test(schema));
const auditBlock = /model\s+AuditEvent\s*\{[\s\S]*?\n\}/.exec(schema)?.[0] ?? '';
check('AuditEvent append-only (sin updatedAt)', auditBlock.length > 0 && !/updatedAt/.test(auditBlock));

/* ──────────────────────────────────────────────────────────────────────────── */
/* 2 · Migración SQL                                                           */
/* ──────────────────────────────────────────────────────────────────────────── */

console.log('RGPD · 2) Migración local');
const migrationPath = 'prisma/migrations/20261211180000_add_audit_event_consent_dsar/migration.sql';
const migration = read(migrationPath);
check(`${migrationPath} existe`, migration.length > 0);
for (const table of ['audit_events', 'consent_records', 'dsar_requests']) {
  check(`migration.sql crea ${table}`, new RegExp(`CREATE TABLE[^;]*"${table}"`, 'i').test(migration));
}
check('migration.sql sin DROP (solo aditivo)', !sqlWithoutComments(migration).match(/\bDROP\s+TABLE\b/i));


/* ──────────────────────────────────────────────────────────────────────────── */
/* 3 · Semántica en ejecución (RGPD-1..RGPD-4)                                 */
/* ──────────────────────────────────────────────────────────────────────────── */

console.log('RGPD · 3) Semántica del contrato (ejecución real)');

const SHA = 'c'.repeat(64);
const baseConsent = {
  subjectRef: 'aff_0001',
  subjectType: 'AFFILIATE' as const,
  policyId: 'privacy' as const,
  policyVersion: '2026-12-01',
  policySha256: SHA,
  channel: 'web_form' as const,
  grantedAt: '2026-12-01T10:00:00.000Z',
  lawfulBasis: 'CONSENT' as const,
};

check(
  'RGPD-1 · clave de idempotencia estable (3 pulsaciones ⇒ 1 clave)',
  new Set([
    resolveConsentIdempotencyKey({ subjectRef: 'aff_0001', policyId: 'privacy', policyVersion: '2026-12-01' }),
    resolveConsentIdempotencyKey({ subjectRef: 'aff_0001', policyId: 'privacy', policyVersion: '2026-12-01' }),
    resolveConsentIdempotencyKey({ subjectRef: 'aff_0001', policyId: 'privacy', policyVersion: '2026-12-01' }),
  ]).size === 1,
);

const parsedConsent = assertConsentRecord(baseConsent);
check('RGPD-2 · consentimiento vivo tras la concesión', isConsentActive(parsedConsent, '2026-12-02T00:00:00.000Z'));
check('RGPD-2 · consentimiento NO vivo antes de la concesión', !isConsentActive(parsedConsent, '2026-11-30T00:00:00.000Z'));
const withdrawn = assertConsentRecord({ ...baseConsent, withdrawnAt: '2026-12-03T00:00:00.000Z' });
check('RGPD-2 · la retirada cierra el consentimiento', !isConsentActive(withdrawn, '2026-12-03T00:00:00.000Z'));
check('RGPD-2 · la retirada NO borra la concesión', withdrawn.grantedAt === baseConsent.grantedAt);

let timelineRejected: unknown = null;
try {
  assertConsentRecord({ ...baseConsent, withdrawnAt: '2026-11-01T00:00:00.000Z' });
} catch (error: unknown) {
  timelineRejected = error;
}
check(
  'RGPD-2 · retirada anterior a la concesión ⇒ ConsentContractError',
  timelineRejected instanceof ConsentContractError && timelineRejected.code === 'CONSENT_TIMELINE_INCOHERENT',
);

const receivedAt = '2026-12-01T10:00:00.000Z';
const dueAt = resolveDsarDueAt(receivedAt);
check(
  `RGPD-3 · dueAt = receivedAt + ${DSAR_LEGAL_BUDGET_DAYS} días (art. 12.3)`,
  Date.parse(dueAt) - Date.parse(receivedAt) === DSAR_LEGAL_BUDGET_DAYS * 86_400_000,
);
const dsar = buildDsarRequest({
  subjectRef: 'aff_0001',
  requestType: 'ERASURE',
  channel: 'email',
  receivedAt,
});
check('RGPD-3 · DSAR emitido siempre con dueAt', dsar.dueAt === dueAt);
check('RGPD-3 · DSAR abierto vencido tras dueAt', isDsarOverdue({ status: dsar.status, dueAt }, '2027-01-15T00:00:00.000Z'));
check('RGPD-3 · DSAR resuelto nunca vence', !isDsarOverdue({ status: 'RESOLVED', dueAt }, '2027-01-15T00:00:00.000Z'));
check('RGPD-3 · los 6 derechos (arts. 15-22) están declarados', DSAR_REQUEST_TYPES.length === 6);

const consentSource = read('src/lib/ssot-v15/02-contracts/consent.contract.ts');
check('RGPD-4 · contrato PURO (sin Prisma ni I/O)', !/from '@\/lib\/prisma'|prisma\./.test(consentSource));
check('RGPD-4 · el contrato no admite campos PII directos', !/\b(email|phone|fullName)\s*:/.test(consentSource));


/* ──────────────────────────────────────────────────────────────────────────── */
/* 4 · Cableado: puerto de escritura real                                       */
/* ──────────────────────────────────────────────────────────────────────────── */

console.log('RGPD · 4) Cableado de escritura');
const storePath = 'src/lib/rgpd/consent-store.ts';
const store = read(storePath);
check(`${storePath} existe (puerto de escritura)`, store.length > 0);
check('...escribe consentimiento con prisma.consentRecord', /prisma\.consentRecord\.(create|upsert)/.test(store));
check('...escribe DSAR con prisma.dsarRequest', /prisma\.dsarRequest\.create/.test(store));
check('...persiste auditoría con prisma.auditEvent', /prisma\.auditEvent\.create/.test(store));
check('...usa el contrato (no duplica validación)', /02-contracts\/consent\.contract/.test(store));
check('...append-only: cero update/delete sobre auditEvent', !/prisma\.auditEvent\.(update|delete)/.test(store));

/* ──────────────────────────────────────────────────────────────────────────── */
/* Resultado                                                                   */
/* ──────────────────────────────────────────────────────────────────────────── */

const total = passed + failures.length;
console.log('='.repeat(78));
console.log(`RESULTADO: ${passed}/${total} aserciones RGPD`);
if (failures.length > 0) {
  for (const failure of failures) console.log(`  · ${failure}`);
  console.log('RGPD_CONSENT=FAIL');
  process.exit(1);
}
console.log('RGPD_CONSENT=PASS');
process.exit(0);
