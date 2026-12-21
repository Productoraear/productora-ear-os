/**
 * RFC-004 · BLOQUE 4 — SUITE E2E FINAL CONTRA http://127.0.0.1:3007
 * Valida:
 *  1. /sitemap-index.xml: 0 sitemaps hijos vacíos, 0 duplicados globales, 0 redirects 301/308 en muestra
 *  2. /sitemap-predictivo.xml: 0 URLs 301/308/404
 *  3. Fichas Tier A (200, index,follow, en sitemap) / Tier B (200, noindex,follow, CTA reclamar, fuera sitemap) / Tier C y slug inexistente (404 real)
 *  4. Redirecciones 1 salto (/arroces, /precios, /dj-para-bodas, /fincas/madrid, transpuesta artistas)
 *  5. SSR sin deferredSlot en /bodas/madrid, /confianza sin fugas, /vimume y /b2g 200 con h1=1 y canonical www
 */
import http from 'node:http';

const BASE = process.env.PROBE_BASE_URL || 'http://127.0.0.1:3007';

function rawGet(path) {
  const url = new URL(path, BASE);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port || 80,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        headers: { 'user-agent': 'EAR-OS-RFC004-E2E/1.0', accept: 'text/html,application/xml' },
        timeout: 20000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    req.on('timeout', () => req.destroy(new Error(`Timeout GET ${path}`)));
    req.on('error', reject);
    req.end();
  });
}

function extractLocs(xml) {
  const locs = [];
  const re = /<loc>([\s\S]*?)<\/loc>/gi;
  let m;
  while ((m = re.exec(xml)) !== null) {
    locs.push(m[1].trim());
  }
  return locs;
}

function toPath(loc) {
  try {
    const u = new URL(loc);
    return `${u.pathname}${u.search}`;
  } catch {
    return loc;
  }
}

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

let passed = 0;
let failed = 0;

function record(id, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${id} :: ${detail}`);
}

async function run() {
  console.log(`── RFC-004 BLOQUE 4 · E2E FINAL PROBES (${BASE}) ──`);

  // 1. Global /sitemap-index.xml integrity
  const idxRes = await rawGet('/sitemap-index.xml');
  const childLocs = extractLocs(idxRes.body);
  record(
    'SITEMAP_INDEX_200',
    idxRes.status === 200 && childLocs.length > 0,
    `status=${idxRes.status} children=${childLocs.length}`,
  );

  const globalUrls = new Set();
  const globalDuplicates = [];
  const emptyChildren = [];
  const providerUrlsInSitemap = new Set();

  for (const childLoc of childLocs) {
    const childPath = toPath(childLoc);
    const cr = await rawGet(childPath);
    const locs = extractLocs(cr.body);
    if (cr.status !== 200 || locs.length === 0) {
      emptyChildren.push(`${childPath}(status=${cr.status},urls=${locs.length})`);
    }
    for (const loc of locs) {
      if (globalUrls.has(loc)) globalDuplicates.push(loc);
      globalUrls.add(loc);
      if (childPath.includes('proveedores')) providerUrlsInSitemap.add(loc);
    }
    record(`SITEMAP_CHILD ${childPath}`, cr.status === 200 && locs.length > 0, `status=${cr.status} urls=${locs.length}`);
  }

  record(
    'SITEMAP_GLOBAL_ZERO_EMPTY',
    emptyChildren.length === 0,
    `empty=${emptyChildren.length === 0 ? 'none' : emptyChildren.join(', ')}`,
  );
  record(
    'SITEMAP_GLOBAL_ZERO_DUPES',
    globalDuplicates.length === 0,
    `totalUnique=${globalUrls.size} duplicates=${globalDuplicates.length}${globalDuplicates[0] ? ' sample=' + globalDuplicates[0] : ''}`,
  );

  // Sample check for 301/308 inside /sitemap.xml & /sitemap-predictivo.xml
  const forbiddenInSitemaps = ['/precios', '/arroces', '/dj-para-bodas', '/catalogo-luces'];
  const badRoutesFound = [...globalUrls].filter((u) => {
    const p = toPath(u);
    return forbiddenInSitemaps.includes(p);
  });
  record(
    'SITEMAP_NO_KNOWN_308_ALIASES',
    badRoutesFound.length === 0,
    `bad=${badRoutesFound.length === 0 ? 'none' : badRoutesFound.join(', ')}`,
  );

  const predRes = await rawGet('/sitemap-predictivo.xml');
  const predLocs = extractLocs(predRes.body);
  const predBad = [];
  for (const loc of predLocs) {
    const pr = await rawGet(toPath(loc));
    if (pr.status !== 200) predBad.push(`${toPath(loc)}(${pr.status})`);
  }
  record(
    'SITEMAP_PREDICTIVO_ALL_200',
    predRes.status === 200 && predLocs.length > 0 && predBad.length === 0,
    `urls=${predLocs.length} bad=${predBad.length === 0 ? 'none' : predBad.join(', ')}`,
  );

  // 2. Tier A / B / C probes
  const tierASlug = 'alba-pifarre-lleida';
  const tierBSlug = 'finca-los-sauces-denire-eventos-45446';
  const tierCSlug = '42-street-restaurante-95849';

  const rA = await rawGet(`/proveedores/${tierASlug}`);
  const robotsA = (rA.body.match(/<meta\b[^>]*name=["']robots["'][^>]*content=["']([^"']+)["']/i) || [])[1] || '';
  const inMapA = [...providerUrlsInSitemap].some((u) => u.endsWith(`/proveedores/${tierASlug}`));
  record(
    'TIER_A_SSR_INDEXABLE',
    rA.status === 200 && !/noindex/i.test(robotsA) && inMapA,
    `status=${rA.status} robots="${robotsA}" inSitemap=${inMapA}`,
  );

  const rB = await rawGet(`/proveedores/${tierBSlug}`);
  const robotsB = (rB.body.match(/<meta\b[^>]*name=["']robots["'][^>]*content=["']([^"']+)["']/i) || [])[1] || '';
  const hasClaimB = /\/reclamar-perfil/i.test(rB.body) && /693\s*693\s*048/.test(rB.body);
  const inMapB = [...providerUrlsInSitemap].some((u) => u.endsWith(`/proveedores/${tierBSlug}`));
  record(
    'TIER_B_SSR_NOINDEX_CLAIM',
    rB.status === 200 && /noindex/i.test(robotsB) && hasClaimB && !inMapB,
    `status=${rB.status} robots="${robotsB}" claimCta=${hasClaimB} inSitemap=${inMapB}`,
  );

  const rC = await rawGet(`/proveedores/${tierCSlug}`);
  record('TIER_C_REAL_404', rC.status === 404, `status=${rC.status}`);

  const rMissing = await rawGet('/proveedores/mariachis-almeria');
  record('MISSING_SLUG_REAL_404', rMissing.status === 404, `status=${rMissing.status}`);

  // 3. Single-hop redirects
  for (const [from, expected] of [
    ['/arroces', '/catering-de-brasas'],
    ['/precios', '/presupuesto'],
    ['/dj-para-bodas', '/bodas/dj'],
    ['/fincas/madrid?utm_source=e2e', '/fincas/p/madrid?utm_source=e2e'],
    ['/ayuntamientos/musica/mariachis/huesca/edwin-agudelo', '/ayuntamientos/musica/huesca/mariachis/edwin-agudelo'],
  ]) {
    const r = await rawGet(from);
    const loc = r.headers.location ? toPath(new URL(r.headers.location, BASE).href) : '';
    const ok = (r.status === 301 || r.status === 308) && loc === expected;
    record(`REDIRECT ${from}`, ok, `status=${r.status} location="${loc}"`);
  }

  // 4. Core vertical checks
  const bodasRes = await rawGet('/bodas/madrid');
  const bodasH1 = (bodasRes.body.match(/<h1\b[^>]*>/gi) || []).length;
  const bodasDeferred = /<div\s+hidden\s+id=["']S:0["']/i.test(bodasRes.body);
  record(
    'BODAS_MADRID_SSR',
    bodasRes.status === 200 && bodasH1 === 1 && !bodasDeferred && !/Sincronizando Sistema/i.test(bodasRes.body),
    `status=${bodasRes.status} h1=${bodasH1} deferredSlot=${bodasDeferred}`,
  );

  const confRes = await rawGet('/confianza');
  const confText = stripTags(confRes.body);
  const confLeak = ['SSOT', 'Contratación Menor', 'Art. 118', 'LCSP'].filter((t) =>
    new RegExp(t.replace(/\./g, '\\.'), 'i').test(confText),
  );
  record('CONFIANZA_CLEAN', confRes.status === 200 && confLeak.length === 0, `status=${confRes.status} leaked=${confLeak.length === 0 ? 'none' : confLeak.join(',')}`);

  for (const path of ['/vimume', '/b2g']) {
    const r = await rawGet(path);
    const h1 = (r.body.match(/<h1\b[^>]*>/gi) || []).length;
    const canon = (r.body.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i) || [])[1] || '';
    record(`COMPLIANCE_VERTICAL ${path}`, r.status === 200 && h1 === 1 && canon.startsWith('https://www.productoraear.com'), `status=${r.status} h1=${h1} canon="${canon}"`);
  }

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log(` OLEADA 4 E2E PASS : ${passed}`);
  console.log(` OLEADA 4 E2E FAIL : ${failed}`);
  console.log('═══════════════════════════════════════════════════════════');
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('E2E_FATAL:', err);
  process.exit(1);
});
