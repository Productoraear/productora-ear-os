/**
 * RFC-004 · BLOQUE 2 — SONDAS HTTP REALES CONTRA http://127.0.0.1:3007
 * Valida status HTTP crudo (sin seguir redirects automáticamente),
 * destinos 301/308 en 1 salto, HTTP 404 reales, SSR con 1 único <h1>
 * y ausencia de jerga prohibida en /confianza.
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
        headers: {
          'user-agent': 'EAR-OS-Block2-Probe/1.0',
          accept: 'text/html,application/xhtml+xml',
        },
        timeout: 15000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error(`Timeout GET ${path}`));
    });
    req.on('error', reject);
    req.end();
  });
}

function normalizeLocationPath(loc) {
  if (!loc) return '';
  try {
    const parsed = new URL(loc, BASE);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return loc;
  }
}

function extractMain(html) {
  const match = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  return match ? match[1] : html;
}

function countH1(html) {
  const matches = html.match(/<h1\b[^>]*>/gi);
  return matches ? matches.length : 0;
}

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const results = [];
let failed = 0;

function record(id, ok, detail) {
  results.push({ id, ok, detail });
  if (!ok) failed++;
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${id} :: ${detail}`);
}

async function run() {
  console.log(`── RFC-004 BLOQUE 2 · LIVE HTTP PROBES (${BASE}) ──`);

  // 1. Real HTTP 404 probes
  for (const path of [
    '/proveedores/mariachis-almeria',
    '/proveedores/slug-que-no-existe-xyz-999',
    '/proveedores/slug%20inv%C3%A1lido%20%C3%B1',
  ]) {
    const res = await rawGet(path);
    record(`404 ${path}`, res.status === 404, `status=${res.status}`);
  }

  // 2. Single-hop 301/308 redirect probes
  const redirects = [
    { path: '/arroces', expected: '/catering-de-brasas' },
    { path: '/precios', expected: '/presupuesto' },
    { path: '/dj-para-bodas', expected: '/bodas/dj' },
    { path: '/fincas/madrid?utm_source=test', expected: '/fincas/p/madrid?utm_source=test' },
    {
      path: '/ayuntamientos/musica/mariachis/huesca/edwin-agudelo',
      expected: '/ayuntamientos/musica/huesca/mariachis/edwin-agudelo',
    },
  ];

  for (const item of redirects) {
    const res = await rawGet(item.path);
    const isPerm = res.status === 301 || res.status === 308;
    const loc = normalizeLocationPath(res.headers.location);
    const ok = isPerm && loc === item.expected;
    record(
      `301/308 ${item.path}`,
      ok,
      `status=${res.status} location="${loc}" expected="${item.expected}"`,
    );
  }

  // 3. Legacy alias prov-636
  {
    const res = await rawGet('/proveedores/prov-636');
    const isPerm = res.status === 301 || res.status === 308;
    const loc = normalizeLocationPath(res.headers.location);
    record(
      '301/308 /proveedores/prov-636',
      isPerm && loc.startsWith('/proveedores/'),
      `status=${res.status} location="${loc}"`,
    );
  }

  // 4. SSR real on /bodas/madrid and /bodas/madrid/dj
  for (const path of ['/bodas/madrid', '/bodas/madrid/dj']) {
    const res = await rawGet(path);
    const h1Count = countH1(res.body);
    const mainText = stripTags(extractMain(res.body));
    const fullText = stripTags(res.body);
    const hasLoading = /Sincronizando Sistema|Cargando\.\.\./i.test(mainText) || /Sincronizando Sistema|Cargando\.\.\./i.test(fullText);
    const hasCommercialContent =
      /Precios orientativos/i.test(fullText) &&
      /Preguntas frecuentes/i.test(fullText) &&
      /\/presupuesto/i.test(res.body);
    const isDeferredSlot = /<!--\$\?--><template id="B:0"><\/template><!--\/\$-->/.test(extractMain(res.body));
    const ok = res.status === 200 && h1Count === 1 && !hasLoading && hasCommercialContent;
    record(
      `SSR ${path}`,
      ok,
      `status=${res.status} h1=${h1Count} hasLoading=${hasLoading} commercialContent=${hasCommercialContent} deferredSlot=${isDeferredSlot}`,
    );
  }

  // 5. /confianza leak check
  {
    const res = await rawGet('/confianza');
    const visible = stripTags(extractMain(res.body));
    const forbidden = ['SSOT', 'Contratación Menor', 'Contratacion Menor', 'Art. 118', 'LCSP'];
    const found = forbidden.filter((term) => new RegExp(term.replace(/\./g, '\\.'), 'i').test(visible));
    const ok = res.status === 200 && found.length === 0;
    record(
      'CLEAN /confianza',
      ok,
      `status=${res.status} leaked=${found.length === 0 ? 'none' : found.join(', ')}`,
    );
  }

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log(` PROBES PASS : ${results.length - failed}`);
  console.log(` PROBES FAIL : ${failed}`);
  console.log('═══════════════════════════════════════════════════════════');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('PROBE_FATAL:', err);
  process.exit(1);
});
