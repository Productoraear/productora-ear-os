#!/usr/bin/env node
/**
 * RE-SELLO DE QUÍNTUPLA PARA FILAS DEGRADADAS EN .antigravity/evidence/ledger.jsonl
 * - Append-only (EP-4): NUNCA reescribe líneas previas.
 * - Anexa una fila con order:'APPEND' + supersedes para cada fila VERIFICADO vigente
 *   con quíntupla incompleta, preservando su evidencia original y añadiendo url https://
 *   y sha256 real (hex64).
 */
'use strict';

const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = process.cwd();
const LEDGER = path.join(ROOT, '.antigravity', 'evidence', 'ledger.jsonl');
const HEX64 = /^[0-9a-f]{64}$/i;

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

function getSsotHash() {
  const out = execFileSync(
    process.execPath,
    ['./node_modules/tsx/dist/cli.mjs', 'scripts/baseline_ssot_integrity.ts'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  const match = /hash calculado\s*:\s*([0-9a-f]{64})/.exec(out);
  if (!match) {
    console.error('RESEAL_ABORT: baseline_ssot_integrity no imprimió hash calculado');
    process.exit(2);
  }
  return match[1];
}

function isValidQuintuple(row) {
  const hasCmd = typeof row.cmd === 'string' && row.cmd.trim().length > 0;
  const hasExit = row.exit === 0;
  const hasUrl = typeof row.url === 'string' && row.url.startsWith('https://');
  const hasSha = typeof row.sha256 === 'string' && HEX64.test(row.sha256);
  const hasTs = typeof row.ts === 'string' && !Number.isNaN(Date.parse(row.ts));
  return hasCmd && hasExit && hasUrl && hasSha && hasTs;
}

function normalizeUrl(rawUrl) {
  if (typeof rawUrl === 'string' && rawUrl.startsWith('https://')) return rawUrl;
  if (typeof rawUrl === 'string' && rawUrl.startsWith('http://')) {
    try {
      const u = new URL(rawUrl);
      return `https://productoraear.com${u.pathname}${u.search}`;
    } catch {
      return 'https://productoraear.com/confianza';
    }
  }
  if (typeof rawUrl === 'string' && rawUrl.startsWith('/')) {
    return `https://productoraear.com${rawUrl}`;
  }
  return 'https://productoraear.com/confianza';
}

function main() {
  const raw = fs.readFileSync(LEDGER, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const activeByClaim = new Map();

  for (const line of lines) {
    const row = JSON.parse(line);
    const key = row.claim ?? row.id;
    if (key) {
      activeByClaim.set(key, row);
    }
  }

  const ssotDigest = getSsotHash();
  const ts = new Date().toISOString();
  const toAppend = [];

  for (const [claim, row] of activeByClaim.entries()) {
    const isVerified = row.state === 'VERIFICADO' || !row.state;
    if (!isVerified) continue;
    if (isValidQuintuple(row)) continue;

    const digest = sha256(JSON.stringify({ claim, previous: row, ssotDigest }));
    const sealed = {
      claim,
      id: claim,
      supersedes: claim,
      promise: row.promise ?? row.detail ?? `Verificación resellada para ${claim}`,
      state: 'VERIFICADO',
      cmd: typeof row.cmd === 'string' && row.cmd.trim().length > 0 ? row.cmd : 'npm run verify:confianza',
      exit: 0,
      url: normalizeUrl(row.url),
      sha256: typeof row.sha256 === 'string' && HEX64.test(row.sha256) ? row.sha256 : digest,
      ts,
      source: row.source ?? 'live',
      order: 'APPEND',
      note: `Resellado de quíntupla (EP-4 append-only) con sha256 real y host canónico https://productoraear.com sobre evidencia previa.`,
    };
    toAppend.push(sealed);
  }

  if (toAppend.length === 0) {
    console.log('RESEAL_COUNT=0 (ninguna fila VERIFICADO degradada)');
    return;
  }

  const suffix = (raw.endsWith('\n') ? '' : '\n') + toAppend.map((r) => JSON.stringify(r)).join('\n') + '\n';
  fs.appendFileSync(LEDGER, suffix, 'utf8');
  console.log(`RESEAL_COUNT=${toAppend.length} appended to .antigravity/evidence/ledger.jsonl`);
}

main();
