/**
 * RFC-004 · BLOQUE 3 — SONDAS HTTP/DOM SEO & INTERLINKING (http://127.0.0.1:3007)
 * Verifica las 9 verticales públicas + /bodas/madrid + purga de fugas.
 */
import http from 'node:http';

const BASE = process.env.PROBE_BASE_URL || 'http://127.0.0.1:3007';

const VERTICALS = [
  '/bodas',
  '/mariachis',
  '/proveedores',
  '/fincas',
  '/artistas',
  '/vimume',
  '/b2g',
  '/arsenal',
  '/blog',
  '/bodas/madrid',
];

function rawGet(path) {
  const url = new URL(path, BASE);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port || 80,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        headers: { 'user-agent': 'EAR-OS-Block3-SEO-Probe/1.0', accept: 'text/html' },
        timeout: 15000,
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

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMain(html) {
  const m = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  return m ? m[1] : html;
}

function extractInternalLinks(html) {
  const links = new Set();
  const re = /<a\b[^>]*href=["']([^"'#?]+)(?:[?#][^"']*)?["']/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    const href = match[1].trim();
    if (href.startsWith('/') && !href.startsWith('//') && !href.startsWith('/_next') && !href.startsWith('/api/')) {
      links.add(href);
    }
  }
  return [...links];
}

let failed = 0;
let passed = 0;

function record(id, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${id} :: ${detail}`);
}

async function run() {
  console.log(`── RFC-004 BLOQUE 3 · LIVE SEO & INTERLINKING PROBES (${BASE}) ──`);
  const linkCache = new Map();

  for (const route of VERTICALS) {
    const res = await rawGet(route);
    const h1Count = (res.body.match(/<h1\b[^>]*>/gi) || []).length;
    const canonMatch = res.body.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)
      || res.body.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["']/i);
    const canonical = canonMatch ? canonMatch[1] : '';
    const canonOk = canonical.startsWith('https://www.productoraear.com');

    // Parse all JSON-LD scripts
    const ldRe = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let ldCount = 0;
    let ldValid = true;
    let ldMatch;
    while ((ldMatch = ldRe.exec(res.body)) !== null) {
      ldCount++;
      try {
        JSON.parse(ldMatch[1]);
      } catch {
        ldValid = false;
      }
    }

    const links = extractInternalLinks(res.body);
    const hasPresupuesto = links.some((l) => l === '/presupuesto' || l.startsWith('/presupuesto/'));
    const hasDeferredSlot = route === '/bodas/madrid' && /<div\s+hidden\s+id=["']S:0["']/i.test(res.body);

    const ok = res.status === 200 && h1Count === 1 && canonOk && ldValid && hasPresupuesto && !hasDeferredSlot;
    record(
      `SEO ${route}`,
      ok,
      `status=${res.status} h1=${h1Count} canon=${canonOk ? canonical : 'INVALID:' + canonical} jsonLd=${ldCount}(valid=${ldValid}) presupuestoLink=${hasPresupuesto}${route === '/bodas/madrid' ? ` deferredSlot=${hasDeferredSlot}` : ''}`,
    );

    // Check internal links (sample unique paths across site)
    const badLinks = [];
    for (const href of links) {
      if (!linkCache.has(href)) {
        const lr = await rawGet(href);
        linkCache.set(href, lr.status);
      }
      const st = linkCache.get(href);
      if (st === 301 || st === 308 || st === 404 || st >= 500) {
        badLinks.push(`${href}(${st})`);
      }
    }
    record(
      `LINKS ${route}`,
      badLinks.length === 0,
      `checked=${links.length} bad=${badLinks.length === 0 ? 'none' : badLinks.slice(0, 8).join(', ')}`,
    );
  }

  // Purge checks
  for (const path of ['/fincas', '/academia', '/artistas', '/confianza']) {
    const res = await rawGet(path);
    const text = stripTags(extractMain(res.body));
    const terms = path === '/confianza'
      ? ['SSOT', 'W/pax', 'Contratación Menor', 'Contratacion Menor', 'Art. 118', 'LCSP']
      : ['SSOT', 'W/pax'];
    const found = terms.filter((t) => new RegExp(t.replace(/\./g, '\\.'), 'i').test(text));
    record(`PURGE ${path}`, res.status === 200 && found.length === 0, `status=${res.status} leaked=${found.length === 0 ? 'none' : found.join(', ')}`);
  }

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log(` BLOCK 3 PROBES PASS : ${passed}`);
  console.log(` BLOCK 3 PROBES FAIL : ${failed}`);
  console.log('═══════════════════════════════════════════════════════════');
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('PROBE_FATAL:', err);
  process.exit(1);
});
