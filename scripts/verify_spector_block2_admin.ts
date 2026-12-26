import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

let passed = 0;

function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS [${passed}] ${name}`);
}

const FILES_TO_CHECK = [
  'src/components/admin/editorial/types.ts',
  'src/components/admin/editorial/CaseStudiesPanel.tsx',
  'src/components/admin/editorial/TeamSpecialistsPanel.tsx',
  'src/components/admin/editorial/MetricsAuditablePanel.tsx',
  'src/components/admin/editorial/NewsletterSubscribersPanel.tsx',
  'src/components/admin/editorial/EditorialCeoConsole.tsx',
  'src/app/(admin)/admin/editorial/page.tsx',
];

test('All Block 2 files exist and contain zero explicit any types', () => {
  for (const rel of FILES_TO_CHECK) {
    const content = readText(rel);
    assert.equal(/:\s*any\b|\bas\s+any\b/.test(content), false, `Found any in ${rel}`);
  }
});

test('/admin/editorial Server Component enforces requireAdminFromHeaders fail-closed redirect', () => {
  const pageSrc = readText('src/app/(admin)/admin/editorial/page.tsx');
  assert.match(pageSrc, /requireAdminFromHeaders\(\)/);
  assert.match(pageSrc, /if\s*\(\s*!auth\.ok\s*\)/);
  assert.match(pageSrc, /redirect\(\s*'\/login\?from=\/admin\/editorial'\s*\)/);
  assert.match(pageSrc, /index:\s*false/);
});

test('Editorial panels validate payloads with strict Zod schemas from Block 1', () => {
  const caseSrc = readText('src/components/admin/editorial/CaseStudiesPanel.tsx');
  const teamSrc = readText('src/components/admin/editorial/TeamSpecialistsPanel.tsx');
  const metricSrc = readText('src/components/admin/editorial/MetricsAuditablePanel.tsx');

  assert.match(caseSrc, /CaseStudyPayloadSchema\.safeParse/);
  assert.match(caseSrc, /metrics\.length\s*>=\s*4/);
  assert.match(teamSrc, /TeamMemberPayloadSchema\.safeParse/);
  assert.match(metricSrc, /MetricBindingPayloadSchema\.safeParse/);
});

test('MetricsAuditablePanel blocks manual editing when sourceMode is COMPUTED_DB', () => {
  const metricSrc = readText('src/components/admin/editorial/MetricsAuditablePanel.tsx');
  assert.match(metricSrc, /disabled=\{isComputedMode\}/);
  assert.match(metricSrc, /draft\.sourceMode === 'COMPUTED_DB' \? null : draft\.manualValue/);
  assert.match(metricSrc, /COMPUTED_DB/);
});

test('admin-navigation.ts registers /admin/editorial under cabina-ceo', () => {
  const navSrc = readText('src/lib/config/admin-navigation.ts');
  assert.match(navSrc, /href:\s*'\/admin\/editorial'/);
  assert.match(navSrc, /id:\s*'editorial-pro'/);
});

test('EditorialCeoConsole renders all 4 panels without full page reload', () => {
  const consoleSrc = readText('src/components/admin/editorial/EditorialCeoConsole.tsx');
  assert.match(consoleSrc, /<CaseStudiesPanel/);
  assert.match(consoleSrc, /<TeamSpecialistsPanel/);
  assert.match(consoleSrc, /<MetricsAuditablePanel/);
  assert.match(consoleSrc, /<NewsletterSubscribersPanel/);
  assert.match(consoleSrc, /\/api\/admin\/editorial/);
});

console.log(`ALL_BLOCK2_CHECKS_PASSED=${passed}`);
