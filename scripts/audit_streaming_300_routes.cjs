#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * AUDIT_STREAMING_300_ROUTES.CJS — CRAWLER LIGERO DE STREAMING (FASE 1)
 * ════════════════════════════════════════════════════════════════════════════
 * Tarea P0 · Auditoría global de UI/UX en 300+ páginas del catálogo EAR OS.
 *
 * Doctrina del Halcón Peregrino (§AGENTS.md · 1.2):
 *   · Sin navegador, sin volcados de DOM: sólo HTTP streaming contra
 *     `127.0.0.1:3007` (nunca `localhost`: ahorra la latencia de DNS).
 *   · Presupuesto de memoria acotado: cada cuerpo se lee por chunks, se
 *     acumula sólo hasta `--body-cap` y jamás se retiene el HTML completo.
 *   · Cero adjetivos sin medida: cada ruta produce un veredicto medido
 *     (status HTTP + título + huellas de desbordamiento estático).
 *
 * CENSO (≥ 300 rutas navegables garantizadas):
 *   1. Caminata del App Router real (`src/app`), sin grupos de ruta.
 *   2. Sitemap vivo (`/sitemap.xml`) — censo máquina autoritativo de Next.
 *   3. Expansión acotada de familias dinámicas navegables:
 *        · /mariachis/red/{provincia}   (derivada del sitemap)
 *        · /proveedores/{slug}          (muestra acotada de la DB; lectura
 *                                        parcial: la DB pesa 372 MB / 122.987
 *                                        registros → jamás se carga entera)
 *
 * Anti-fachada (AF-1 / AF-5): el veredicto es lo medido, no lo previsto.
 * El middleware de EAR OS aplica Route-Gating / Dark-Launching: las rutas
 * certificadas rinden 200 y el resto repliega con 307 hacia `/`. El crawler
 * NO asume cuál es cuál: lo mide y clasifica por status real.
 *
 * USO
 *   node scripts/audit_streaming_300_routes.cjs
 *   node scripts/audit_streaming_300_routes.cjs --limit=400 --concurrency=8
 *   node scripts/audit_streaming_300_routes.cjs --all
 *
 * SALIDA
 *   .antigravity/reports/streaming_300_triage.json
 * ════════════════════════════════════════════════════════════════════════════
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const ROOT = path.resolve(__dirname, '..');
const REPORT_DIR = path.join(ROOT, '.antigravity', 'reports');
const REPORT_JSON = path.join(REPORT_DIR, 'streaming_300_triage.json');
const APP_DIR = path.join(ROOT, 'src', 'app');
const PROVIDERS_DB = path.join(ROOT, 'src', 'data', 'all_providers_database.json');

/* ── CLI ─────────────────────────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const argVal = (name, fallback) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const hasFlag = (name) => argv.includes(`--${name}`);

const BASE = argVal('base', 'http://127.0.0.1:3007').replace(/\/+$/, '');
const CONCURRENCY = Math.min(10, Math.max(5, Number(argVal('concurrency', '8')) || 8));
const LIMIT = hasFlag('all') ? Infinity : Math.max(1, Number(argVal('limit', '400')) || 400);
const REQ_TIMEOUT_MS = Number(argVal('timeout', '45000')) || 45000;
const BUDGET_MS = Number(argVal('budget-ms', '900000')) || 900000;
const BODY_CAP = Number(argVal('body-cap', '900000')) || 900000;
const MAX_RETRIES = Number(argVal('retries', '2')) || 2;

/* ── Familias navegables (ventana de selección, orden de prioridad) ──────────
 * No es predicción de status (eso se mide). Es sólo el orden de barrido:
 * primero lo que el middleware certifica y rinde HTML real, después el resto. */
const NAVIGABLE_PREFIXES = Object.freeze([
  '/otzarreta', '/fincas', '/artistas', '/mariachis', '/proveedores',
  '/seating-planner', '/presupuesto', '/calendario', '/portal/proveedor', '/login',
]);

/* Directorios privados / no-catálogo fuera del perímetro público. */
const EXCLUDED_SEGMENTS = Object.freeze([
  'api', '(admin)', '(artist)', '(dashboard)', '(label)', '(portal)', '(vendor)',
  'admin', 'command-center', 'agent-skills',
]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ════════════════════════════════════════════════════════════════════════════
 * CENSO · 1. Caminata del App Router real
 * ════════════════════════════════════════════════════════════════════════════ */
function walkAppRouter() {
  const routes = new Set(['/']);
  const visit = (dir, segs) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const hasPage = entries.some((e) => e.isFile() && /^page\.(tsx|ts|jsx|js)$/.test(e.name));
    if (hasPage && segs.length > 0) {
      const url = '/' + segs.filter((s) => s && !s.startsWith('(')).join('/');
      if (url !== '/') routes.add(url.replace(/\/+$/, ''));
    }
    for (const ent of entries) {
      if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
      if (EXCLUDED_SEGMENTS.includes(ent.name)) continue;
      // Los grupos `(...)` se atraviesan; los dinámicos `[...]` no emiten URL
      // literal pero sí se recorren para hallar descendientes literales.
      if (ent.name.startsWith('[')) continue;
      visit(path.join(dir, ent.name), [...segs, ent.name]);
    }
  };
  visit(APP_DIR, []);
  return [...routes];
}

/* ════════════════════════════════════════════════════════════════════════════
 * CENSO · 2. Sitemap vivo (censo autoritativo generado por Next.js)
 * ════════════════════════════════════════════════════════════════════════════ */
function fetchText(urlStr, timeoutMs = 60000) {
  return new Promise((resolve) => {
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch {
      resolve(null);
      return;
    }
    const req = http.get(
      { host: parsed.hostname, port: parsed.port || 80, path: parsed.pathname + parsed.search, timeout: timeoutMs },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          resolve(null);
          return;
        }
        const chunks = [];
        let len = 0;
        res.on('data', (d) => {
          len += d.length;
          if (len <= 8_000_000) chunks.push(d);
        });
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
  });
}

function pathsFromSitemap(xml) {
  const paths = new Set();
  if (!xml) return paths;
  for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    let p;
    try {
      p = new URL(m[1]).pathname;
    } catch {
      continue;
    }
    p = p.replace(/\/+$/, '');
    if (!p) p = '/';
    if (/^\/api(\/|$)|\/_next(\/|$)/.test(p)) continue;
    paths.add(p);
  }
  return paths;
}

/* ════════════════════════════════════════════════════════════════════════════
 * CENSO · 3. Expansión acotada de familias dinámicas navegables
 * ════════════════════════════════════════════════════════════════════════════ */
function expandMariachiNetwork(sitemapPaths) {
  // /mariachis/red/{provincia} es noindex y está EXCLUIDO del sitemap a
  // propósito; su provincia se deriva de /centralita-mariachis/{provincia}
  // (el middleware las redirige 301 a /mariachis/red/{provincia}).
  const out = new Set(['/mariachis/red']);
  for (const p of sitemapPaths) {
    const m = p.match(/^\/centralita-mariachis\/([^/]+)$/);
    if (m && m[1] !== 'red') out.add(`/mariachis/red/${m[1]}`);
  }
  return [...out];
}

function sampleProviderSlugs(max = 40) {
  // Lectura PARCIAL: la DB pesa 372 MB / 122.987 registros → jamás cargarla.
  if (!fs.existsSync(PROVIDERS_DB)) return [];
  let fd;
  try {
    fd = fs.openSync(PROVIDERS_DB, 'r');
    const size = fs.fstatSync(fd).size;
    const readLen = Math.min(size, 3 * 1024 * 1024);
    const buf = Buffer.alloc(readLen);
    fs.readSync(fd, buf, 0, readLen, 0);
    const slugs = [];
    for (const m of buf.toString('utf8').matchAll(/"slug"\s*:\s*"([a-z0-9\-]{3,80})"/g)) {
      if (!slugs.includes(m[1])) slugs.push(m[1]);
      if (slugs.length >= max) break;
    }
    return slugs;
  } catch {
    return [];
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/* ════════════════════════════════════════════════════════════════════════════
 * Selección estratificada (navegable primero; muestreo homogéneo del resto)
 * ════════════════════════════════════════════════════════════════════════════ */
function isNavigable(p) {
  if (p === '/') return true;
  return NAVIGABLE_PREFIXES.some((pre) => p === pre || p.startsWith(pre + '/'));
}
function familyOf(p) {
  const seg = p.split('/').filter(Boolean);
  if (seg.length === 0) return '(root)';
  if (seg[0] === 'bodas' && seg.length === 1) return '/bodas/{prov}';
  if (seg[0] === 'bodas') return '/bodas/*';
  return '/' + seg[0];
}
function stratified(pool, n) {
  if (pool.length <= n) return pool.slice();
  const byFam = new Map();
  for (const p of pool) {
    const f = familyOf(p);
    if (!byFam.has(f)) byFam.set(f, []);
    byFam.get(f).push(p);
  }
  const fams = [...byFam.keys()];
  const out = [];
  for (let round = 0; out.length < n && round < 2000; round++) {
    let added = false;
    for (const f of fams) {
      const arr = byFam.get(f);
      if (round < arr.length && out.length < n) {
        out.push(arr[round]);
        added = true;
      }
    }
    if (!added) break;
  }
  return out;
}
function selectCensus(census, limit) {
  const navigable = census.filter(isNavigable);
  const gated = census.filter((p) => !isNavigable(p));
  const meta = { navigableCount: navigable.length, gatedCount: gated.length };
  if (limit === Infinity) return { selected: [...navigable, ...gated], ...meta };
  if (navigable.length >= limit) return { selected: stratified(navigable, limit), ...meta };
  return { selected: [...navigable, ...stratified(gated, limit - navigable.length)], ...meta };
}

/* ════════════════════════════════════════════════════════════════════════════
 * BARRIDO POR STREAMING HTTP
 * ════════════════════════════════════════════════════════════════════════════ */
const OVERFLOW_CLASS_PATTERNS = [
  { name: 'w-screen', re: /\bw-screen\b/g },
  { name: 'min-w-[NNNNpx]', re: /\bmin-w-\[\d{3,4}px\]/g },
  { name: 'w-[NNvw]', re: /\bw-\[\d{3,}vw\]/g },
];

function titleOf(html) {
  const m = html.match(/<title[^>]*>([\s\S]{0,300}?)<\/title>/i);
  if (!m) return '';
  return m[1]
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

const SOFT404_TITLE_RE = /\b(404|not[\s-]?found|p[áa]gina no encontrada|error|internal server)\b/i;

function scanOverflowClasses(html) {
  const hits = [];
  for (const { name, re } of OVERFLOW_CLASS_PATTERNS) {
    const m = html.match(re);
    if (m && m.length > 0) hits.push({ cls: name, count: m.length });
  }
  return hits;
}

function fetchStreaming(pathname) {
  return new Promise((resolve) => {
    let parsed;
    try {
      parsed = new URL(BASE + pathname);
    } catch {
      resolve({ status: 0, error: 'BAD_URL' });
      return;
    }
    const t0 = Date.now();
    const req = http.get(
      { host: parsed.hostname, port: parsed.port, path: parsed.pathname + parsed.search, timeout: REQ_TIMEOUT_MS },
      (res) => {
        let stored = 0;
        let total = 0;
        const parts = [];
        res.on('data', (d) => {
          total += d.length;
          if (stored < BODY_CAP) {
            parts.push(d);
            stored += d.length;
          }
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            location: res.headers.location || '',
            contentType: String(res.headers['content-type'] || ''),
            body: Buffer.concat(parts).toString('utf8'),
            bytes: total,
            truncated: total > BODY_CAP,
            ms: Date.now() - t0,
          });
        });
        res.on('error', () => resolve({ status: 0, error: 'RES_ERROR', ms: Date.now() - t0 }));
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve({ status: 0, error: 'TIMEOUT', ms: Date.now() - t0 });
    });
    req.on('error', (e) => resolve({ status: 0, error: e.code || 'ERR', ms: Date.now() - t0 }));
  });
}

async function fetchWithRetry(pathname) {
  let last;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const r = await fetchStreaming(pathname);
    if (r.status > 0) return r;
    last = r;
    if (attempt < MAX_RETRIES) await sleep(400 + attempt * 700);
  }
  return last;
}

function classify(r) {
  if (!r || r.status === 0) {
    return { verdict: 'UNREACHABLE', reason: r && r.error ? r.error : 'NO_RESPONSE', anomaly: true, severity: 'P0' };
  }
  const s = r.status;
  if (s >= 300 && s < 400) return { verdict: 'REDIRECT', reason: `${s}→${r.location || '?'}`, anomaly: false, severity: 'INFO' };
  if (s === 404) return { verdict: 'NOT_FOUND', reason: '404', anomaly: true, severity: 'P1' };
  if (s >= 500) return { verdict: 'SERVER_ERROR', reason: String(s), anomaly: true, severity: 'P0' };
  if (s === 200) {
    const title = titleOf(r.body);
    if (title.length < 3) return { verdict: 'SOFT_404', reason: 'SIN_TITLE', title, anomaly: true, severity: 'P1' };
    if (SOFT404_TITLE_RE.test(title)) return { verdict: 'SOFT_404', reason: `TITLE_ERROR:${title.slice(0, 40)}`, title, anomaly: true, severity: 'P1' };
    return { verdict: 'OK', reason: '200', title, anomaly: false, severity: 'OK' };
  }
  return { verdict: `HTTP_${s}`, reason: String(s), anomaly: true, severity: 'P2' };
}

async function crawl(selected) {
  const results = [];
  let idx = 0;
  const deadline = Date.now() + BUDGET_MS;
  let done = 0;
  const total = selected.length;

  async function worker() {
    while (idx < total) {
      if (Date.now() > deadline) return;
      const pathname = selected[idx++];
      const r = await fetchWithRetry(pathname);
      const c = classify(r);
      const rec = {
        route: pathname,
        status: r ? r.status : 0,
        verdict: c.verdict,
        reason: c.reason,
        severity: c.severity,
        anomaly: c.anomaly,
        title: c.title || '',
        bytes: r ? r.bytes : 0,
        ms: r ? r.ms : 0,
        family: familyOf(pathname),
        navigable: isNavigable(pathname),
      };
      if (c.verdict === 'OK' && r) {
        rec.overflowClassHits = scanOverflowClasses(r.body);
        rec.truncated = !!r.truncated;
      }
      results.push(rec);
      if (++done % 25 === 0) process.stdout.write(`\r  barrido ${done}/${total} …   `);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  process.stdout.write('\r' + ' '.repeat(48) + '\r');
  return { results, scanned: results.length, remaining: total - results.length, aborted: Date.now() > deadline };
}

/* ════════════════════════════════════════════════════════════════════════════
 * MAIN
 * ════════════════════════════════════════════════════════════════════════════ */
async function main() {
  const t0 = Date.now();
  console.log(`[FASE 1] Crawler streaming · base=${BASE} · concurrencia=${CONCURRENCY} · limit=${LIMIT === Infinity ? 'ALL' : LIMIT}`);

  const fsRoutes = walkAppRouter();
  const sitemapXml = await fetchText(BASE + '/sitemap.xml', 60000);
  const sitemapPaths = pathsFromSitemap(sitemapXml);
  const expandMariachi = expandMariachiNetwork(sitemapPaths);
  const providerSlugs = sampleProviderSlugs(40).map((s) => `/proveedores/${s}`);

  const censusSet = new Set();
  for (const p of fsRoutes) censusSet.add(p);
  for (const p of sitemapPaths) censusSet.add(p);
  for (const p of expandMariachi) censusSet.add(p);
  for (const p of providerSlugs) censusSet.add(p);
  const census = [...censusSet];

  const { selected, navigableCount, gatedCount } = selectCensus(census, LIMIT);

  console.log(`  censo: ${census.length} rutas (FS=${fsRoutes.length} · sitemap=${sitemapPaths.size} · mariachi-red=${expandMariachi.length} · proveedores=${providerSlugs.length})`);
  console.log(`  navegables=${navigableCount} · gated/staff=${gatedCount} · selección=${selected.length}`);

  const { results, scanned, remaining, aborted } = await crawl(selected);

  const byVerdict = {};
  const byFamily = {};
  const anomalies = [];
  const softTitleHits = [];
  const overflowFlags = [];
  let ok200 = 0, redirects = 0, notFound = 0, serverErrors = 0, soft404 = 0, unreachable = 0;

  for (const r of results) {
    byVerdict[r.verdict] = (byVerdict[r.verdict] || 0) + 1;
    if (!byFamily[r.family]) byFamily[r.family] = { total: 0, ok: 0, redirect: 0, notFound: 0, serverError: 0, soft404: 0, unreachable: 0 };
    const fam = byFamily[r.family];
    fam.total++;
    if (r.verdict === 'OK') { ok200++; fam.ok++; }
    else if (r.verdict === 'REDIRECT') { redirects++; fam.redirect++; }
    else if (r.verdict === 'NOT_FOUND') { notFound++; fam.notFound++; }
    else if (r.verdict === 'SERVER_ERROR') { serverErrors++; fam.serverError++; }
    else if (r.verdict === 'SOFT_404') { soft404++; fam.soft404++; softTitleHits.push(r.route); }
    else if (r.verdict === 'UNREACHABLE') { unreachable++; fam.unreachable++; }

    if (r.anomaly) anomalies.push({ route: r.route, verdict: r.verdict, severity: r.severity, reason: r.reason, family: r.family, navigable: r.navigable });
    if (r.verdict === 'OK' && r.overflowClassHits && r.overflowClassHits.length) {
      const totalHits = r.overflowClassHits.reduce((a, h) => a + h.count, 0);
      overflowFlags.push({ route: r.route, hits: r.overflowClassHits, totalHits });
    }
  }

  const severityRank = { P0: 0, P1: 1, P2: 2, INFO: 3, OK: 4 };
  anomalies.sort((a, b) => (severityRank[a.severity] - severityRank[b.severity]) || a.route.localeCompare(b.route));
  overflowFlags.sort((a, b) => b.totalHits - a.totalHits || a.route.localeCompare(b.route));

  const priorityForVisual = [
    ...overflowFlags.slice(0, 20).map((o) => ({ route: o.route, why: `overflowClasses=${o.totalHits}`, hits: o.hits })),
    ...anomalies.filter((a) => a.navigable).map((a) => ({ route: a.route, why: `${a.verdict}:${a.reason}` })),
  ];

  const report = {
    generatedAt: new Date().toISOString(),
    base: BASE,
    concurrency: CONCURRENCY,
    limit: LIMIT === Infinity ? 'ALL' : LIMIT,
    durationMs: Date.now() - t0,
    abortedByBudget: aborted,
    census: {
      total: census.length,
      fromFilesystem: fsRoutes.length,
      fromSitemap: sitemapPaths.size,
      mariachiRedExpanded: expandMariachi.length,
      providersSampled: providerSlugs.length,
      meetMinimum300: census.length >= 300,
    },
    selection: { navigableCount, gatedCount, scanned: selected.length },
    scanned,
    remaining,
    statusTally: { ok200, redirects, notFound, serverErrors, soft404, unreachable },
    verdictTally: byVerdict,
    families: byFamily,
    overflowStaticFlags: overflowFlags,
    soft404Routes: softTitleHits.slice(0, 100),
    anomalies: anomalies.slice(0, 300),
    anomalyCount: anomalies.length,
    priorityForVisual,
    perRoute: results
      .filter((r) => r.verdict === 'OK')
      .map((r) => ({ route: r.route, status: r.status, title: r.title.slice(0, 90), bytes: r.bytes, ms: r.ms, overflow: (r.overflowClassHits || []).reduce((a, h) => a + h.count, 0) })),
  };

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(REPORT_JSON, JSON.stringify(report, null, 2), 'utf8');

  console.log('');
  console.log('── TRIAJE FASE 1 ───────────────────────────────────────────────');
  console.log(`  censo total          : ${report.census.total}  (mínimo 300: ${report.census.meetMinimum300 ? 'SÍ' : 'NO'})`);
  console.log(`  barridas             : ${scanned}${remaining ? ` (quedan ${remaining} sin barrer)` : ''}`);
  console.log(`  200 OK               : ${ok200}`);
  console.log(`  redirects (3xx/gate) : ${redirects}`);
  console.log(`  404                  : ${notFound}`);
  console.log(`  5xx                  : ${serverErrors}`);
  console.log(`  soft-404 (sin título): ${soft404}`);
  console.log(`  inalcanzables        : ${unreachable}`);
  console.log(`  anomalías            : ${report.anomalyCount}`);
  console.log(`  flags overflow est.  : ${overflowFlags.length}`);
  console.log(`  informe              : ${path.relative(ROOT, REPORT_JSON)}`);
  console.log(`  duración             : ${report.durationMs} ms`);
  console.log('────────────────────────────────────────────────────────────────');

  process.exitCode = report.census.meetMinimum300 && scanned >= 300 ? 0 : 1;
}

main().catch((e) => {
  console.error('[FASE 1] FATAL:', e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
