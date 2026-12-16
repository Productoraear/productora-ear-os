interface ProbeResult {
  name: string;
  passed: boolean;
  detail: string;
}

const DEFAULT_BASE = 'https://www.productoraear.com';

async function main(): Promise<void> {
  const baseArg = process.argv.find((a) => a.startsWith('--base='));
  const baseUrl = (baseArg ? baseArg.slice('--base='.length) : DEFAULT_BASE).replace(/\/+$/, '');
  const results: ProbeResult[] = [];

  const record = (name: string, passed: boolean, detail: string) => {
    results.push({ name, passed, detail });
    console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}  ::  ${detail}`);
  };

  // 1. Uptime rutas críticas
  const criticalRoutes = ['/', '/proveedores', '/presupuesto', '/artistas/edwin-agudelo'];
  for (const route of criticalRoutes) {
    const res = await fetch(`${baseUrl}${route}`, { signal: AbortSignal.timeout(12000) });
    const html = await res.text();
    const visibleText = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ');
    const hasJargon = /\b(S-Class|SSOT|SHA-256|W\/pax|Otzarreta)\b/.test(visibleText);
    record(
      `UPTIME_${route}`,
      res.status === 200 && !hasJargon,
      `HTTP ${res.status} · bytes=${html.length} · jargon=${hasJargon}`
    );
  }

  // 2. robots.txt bloquea admin, portal, api, login
  const robotsRes = await fetch(`${baseUrl}/robots.txt`, { signal: AbortSignal.timeout(8000) });
  const robotsTxt = await robotsRes.text();
  const robotsOk =
    robotsRes.status === 200 &&
    robotsTxt.includes('Disallow: /admin/') &&
    robotsTxt.includes('Disallow: /portal/') &&
    robotsTxt.includes('Disallow: /api/') &&
    robotsTxt.includes('Disallow: /login');
  record('ROBOTS_TXT_DISALLOW', robotsOk, `HTTP ${robotsRes.status} · len=${robotsTxt.length}`);

  // 3. sitemap.xml HTTP 200
  const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`, { signal: AbortSignal.timeout(12000) });
  const sitemapXml = await sitemapRes.text();
  record(
    'SITEMAP_XML_200',
    sitemapRes.status === 200 && sitemapXml.includes('<urlset'),
    `HTTP ${sitemapRes.status} · bytes=${sitemapXml.length}`
  );

  // 4. cMail sin pago -> 403 PAYMENT_REQUIRED
  const cMailRes = await fetch(`${baseUrl}/api/chat/concierge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Envíame el resumen por email',
      pathname: '/',
      sendEmailSummary: true,
    }),
    signal: AbortSignal.timeout(8000),
  });
  const cMailJson = (await cMailRes.json()) as { errorCode?: string };
  record(
    'CONCIERGE_CMAIL_403',
    cMailRes.status === 403 && cMailJson.errorCode === 'PAYMENT_REQUIRED',
    `HTTP ${cMailRes.status} · errorCode=${String(cMailJson.errorCode)}`
  );

  const failures = results.filter((r) => !r.passed);
  console.log(
    `\nPOST_DEPLOY_VERIFICATION=${failures.length === 0 ? 'PASS' : 'FAIL'} checks=${results.length} failures=${failures.length}`
  );
  if (failures.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[POST_DEPLOY_PROBE_ERROR]', err);
  process.exitCode = 1;
});
