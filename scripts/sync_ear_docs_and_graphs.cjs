#!/usr/bin/env node
/**
 * sync_ear_docs_and_graphs.cjs — Sincronización determinista (0 tokens)
 * Regenera grafos de topología + mapa Obsidian y actualiza bloques AUTO-SYNC
 * en los 4 manuales vivos de docs/.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const MARKER_START = '<!-- AUTO-SYNC:START -->';
const MARKER_END = '<!-- AUTO-SYNC:END -->';

function run(cmd) {
  console.log(`[sync] ${cmd}`);
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

function readJsonSafe(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch {
    return null;
  }
}

function getGitShortSha() {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function countPrismaModels() {
  const full = path.join(ROOT, 'prisma', 'schema.prisma');
  if (!fs.existsSync(full)) return 0;
  const src = fs.readFileSync(full, 'utf8');
  return [...src.matchAll(/^model\s+(\w+)/gm)].length;
}

function getObsidianStats() {
  const full = path.join(ROOT, 'docs', 'EAR_OS_OBSIDIAN_MAP.html');
  if (!fs.existsSync(full)) return { bytes: 0, exists: false };
  const stat = fs.statSync(full);
  return { bytes: stat.size, exists: true };
}

function updateAutoSyncBlock(relPath, bodyLines) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    console.warn(`[sync] Saltando (no existe): ${relPath}`);
    return false;
  }
  const src = fs.readFileSync(full, 'utf8');
  const startIdx = src.indexOf(MARKER_START);
  const endIdx = src.indexOf(MARKER_END);
  const block = [MARKER_START, ...bodyLines, MARKER_END].join('\n');

  let updated;
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    updated = src.slice(0, startIdx) + block + src.slice(endIdx + MARKER_END.length);
  } else {
    updated = `${src.trimEnd()}\n\n${block}\n`;
  }
  fs.writeFileSync(full, updated, 'utf8');
  console.log(`[sync] Actualizado: ${relPath}`);
  return true;
}

function main() {
  run('node scripts/build_operational_control_plane.cjs');
  run('node scripts/generate_obsidian_map.cjs');

  const nowIso = new Date().toISOString();
  const sha = getGitShortSha();
  const prismaModels = countPrismaModels();
  const topology = readJsonSafe('src/lib/graph/control-plane-topology.json');
  const obsidian = getObsidianStats();
  const asvs = readJsonSafe('.antigravity/reports/asvs_l3_payloads.json');
  const seo = readJsonSafe('.antigravity/reports/seo_metadata_audit.json');
  const cisq = readJsonSafe('.antigravity/reports/cisq_structural.json');
  const omega = readJsonSafe('.antigravity/reports/omega_rojo_scorecard.json');
  const liveProbe = readJsonSafe('.antigravity/reports/AUDITORIA_ENTERPRISE_NIVEL5_LIVE_PROBE.json');

  const topoStats = topology?.stats || {};
  const nByType = topoStats.nodes_by_type || {};
  const crit = topoStats.criticality_distribution || {};

  const syncLines = [
    `> **AUTO-SYNC (${nowIso} · HEAD \`${sha}\`)** — Generado por \`scripts/sync_ear_docs_and_graphs.cjs\` (0 tokens).`,
    '',
    '| Métrica / Compuerta | Estado Actual |',
    '|---|---|',
    `| Topología Control Plane | \`${topoStats.total_nodes ?? 0}\` nodos / \`${topoStats.total_edges ?? 0}\` aristas (\`route=${nByType.route ?? 0}\`, \`api=${nByType.api ?? 0}\`, \`data=${nByType.data ?? 0}\`) |`,
    `| Criticidad Control Plane | \`CRITICAL=${crit.CRITICAL ?? 0}\` · \`HIGH=${crit.HIGH ?? 0}\` · \`MEDIUM=${crit.MEDIUM ?? 0}\` · \`LOW=${crit.LOW ?? 0}\` |`,
    `| Modelos Prisma | \`${prismaModels}\` (incl. \`n8n_outbox_events\`, \`idempotency_key_records\`, \`n8n_inbound_dedup\`) |`,
    `| Mapa Obsidian HTML | \`${obsidian.exists ? `${obsidian.bytes} bytes` : 'ausente'}\` |`,
    `| ASVS L3 (estático) | \`${asvs ? `${asvs.verdict} (${asvs.checks - asvs.failed}/${asvs.checks})` : 'SIN_EVIDENCIA'}\` |`,
    `| SEO Metadata | \`${seo?.totals ? `publicViolations=${seo.totals.violationsPublic}, totalViolations=${seo.totals.violations}, verdict=${seo.verdict}` : 'SIN_EVIDENCIA'}\` |`,
    `| CISQ Estructural | \`${cisq ? `files=${cisq.files}, maxCC=${cisq.maxComplexity}, violations=${(cisq.violations || []).length}` : 'SIN_EVIDENCIA'}\` |`,
    `| Omega Rojo Scorecard | \`${omega ? `${omega.score} ${omega.verdict}` : 'SIN_EVIDENCIA'}\` |`,
    `| Última Sonda Live | \`${liveProbe?.summary ? `${liveProbe.summary.passed}/${liveProbe.summary.passed + liveProbe.summary.failed} PASS (sha=${String(liveProbe.backendProbes?.health?.buildSha || '').slice(0, 8)})` : 'SIN_EVIDENCIA'}\` |`,
  ];

  const targets = [
    'docs/ISO_25010_QUALITY_MAP.md',
    'docs/PLAN_CONVERGENCIA_EAR_OS.md',
    'docs/MANUAL_OPERATIVO_EAR_OS.md',
    'docs/MAPA_GRAFOS_Y_DEPENDENCIAS.md',
  ];
  for (const rel of targets) {
    updateAutoSyncBlock(rel, syncLines);
  }
  console.log('SYNC_EAR_DOCS_AND_GRAPHS=OK');
}

main();
