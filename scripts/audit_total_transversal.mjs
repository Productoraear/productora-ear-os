import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'https://www.productoraear.com';
const CHROME_PATH =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT_JSON = path.join(
  process.cwd(),
  '.antigravity',
  'reports',
  'AUDITORIA_ENTERPRISE_NIVEL5_LIVE_PROBE.json'
);

fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

async function probeHttp(name, url, init = {}) {
  const started = Date.now();
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(12000), ...init });
    const text = await res.text().catch(() => '');
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-JSON
    }
    return {
      name,
      url,
      status: res.status,
      location: res.headers.get('location') || null,
      latencyMs: Date.now() - started,
      bodyPreview: text.slice(0, 260),
      json,
    };
  } catch (err) {
    return {
      name,
      url,
      status: 0,
      error: err instanceof Error ? err.message : String(err),
      latencyMs: Date.now() - started,
    };
  }
}

async function run() {
  const report = {
    checkedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    backendProbes: {},
    chatFunnel: { turns: [], checks: {} },
    desktopRoutes: [],
    mobileRoutes: [],
    providerDetail: null,
    consoleErrors: [],
    summary: { passed: 0, failed: 0 },
  };

  function check(ok) {
    if (ok) report.summary.passed++;
    else report.summary.failed++;
    return Boolean(ok);
  }

  // ── 1. Backend, RBAC & External Integrations (100% non-destructive) ──
  const health = await probeHttp('health', `${BASE_URL}/api/health`);
  const showcase = await probeHttp('editorial-showcase', `${BASE_URL}/api/public/editorial-showcase`);
  const adminPage = await probeHttp('admin-page', `${BASE_URL}/admin`);
  const adminEditorialPage = await probeHttp('admin-editorial-page', `${BASE_URL}/admin/editorial`);
  const adminEditorialApi = await probeHttp('admin-editorial-api', `${BASE_URL}/api/admin/editorial`);
  const adminAffiliatesApi = await probeHttp('admin-affiliates-api', `${BASE_URL}/api/admin/affiliates`);
  const rejectNoToken = await probeHttp('reject-no-token', `${BASE_URL}/api/booking/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: 'REQ-PROBE-NO-TOKEN', providerId: 'prov-probe' }),
  });
  const rejectBadToken = await probeHttp('reject-bad-token', `${BASE_URL}/api/booking/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: 'invalido.0000000000000000000000000000000000000000000000000000000000000000' }),
  });
  const stripeNoSig = await probeHttp('stripe-webhook-no-sig', `${BASE_URL}/api/stripe/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const stripeForgedSig = await probeHttp('stripe-webhook-forged-sig', `${BASE_URL}/api/stripe/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'stripe-signature': 't=1700000000,v1=0000000000000000000000000000000000000000000000000000000000000000',
    },
    body: '{}',
  });
  const waVerify = await probeHttp(
    'whatsapp-verify-bad-token',
    `${BASE_URL}/api/webhooks/whatsapp-concierge?hub.mode=subscribe&hub.verify_token=invalid_probe_token&hub.challenge=123`
  );
  const n8nDispatchForged = await probeHttp('n8n-dispatch-forged', `${BASE_URL}/api/webhooks/n8n-dispatch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-ear-timestamp': String(Math.floor(Date.now() / 1000)),
      'x-ear-signature': '0'.repeat(64),
    },
    body: JSON.stringify({ action: 'HITL_PAUSE', payload: {} }),
  });
  const n8nExternal = await probeHttp('n8n-external-healthz', 'https://n8n.productoraear.com/healthz');
  const n8nCascadeWebhook = await probeHttp(
    'n8n-cascade-webhook',
    'https://n8n.productoraear.com/webhook/call-center-intake',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'audit_block8_ping', dryRun: true, sentAt: new Date().toISOString() }),
    }
  );

  report.backendProbes = {
    health: {
      status: health.status,
      buildSha: health.json?.buildSha ?? null,
      ssotHash: health.json?.ssotHash ?? null,
      ok: health.json?.ok ?? false,
      cronConfigured: health.json?.cron?.configured ?? null,
    },
    editorialShowcase: {
      status: showcase.status,
      hasPiiKeys: /"email"|"phone"|"iban"|"telefono"/i.test(showcase.bodyPreview || ''),
      hasMetrics: Array.isArray(showcase.json?.metrics) && showcase.json.metrics.length > 0,
      schemaVersion: showcase.json?.schemaVersion ?? null,
    },
    rbac: {
      adminPage: { status: adminPage.status, location: adminPage.location },
      adminEditorialPage: { status: adminEditorialPage.status, location: adminEditorialPage.location },
      adminEditorialApi: { status: adminEditorialApi.status },
      adminAffiliatesApi: { status: adminAffiliatesApi.status },
    },
    bookingReject: {
      noTokenStatus: rejectNoToken.status,
      badTokenStatus: rejectBadToken.status,
      badTokenReason: rejectBadToken.json?.reason ?? rejectBadToken.json?.code ?? null,
    },
    stripeWebhook: {
      noSigStatus: stripeNoSig.status,
      noSigCode: stripeNoSig.json?.errorCode ?? null,
      forgedSigStatus: stripeForgedSig.status,
      forgedSigCode: stripeForgedSig.json?.errorCode ?? null,
    },
    whatsappConcierge: { status: waVerify.status, bodyPreview: waVerify.bodyPreview },
    n8nDispatch: { status: n8nDispatchForged.status, bodyPreview: n8nDispatchForged.bodyPreview },
    n8nExternalHealthz: { status: n8nExternal.status, error: n8nExternal.error ?? null, latencyMs: n8nExternal.latencyMs },
    n8nCascadeWebhook: {
      status: n8nCascadeWebhook.status,
      active: [200, 201, 202].includes(n8nCascadeWebhook.status),
      latencyMs: n8nCascadeWebhook.latencyMs,
      bodyPreview: n8nCascadeWebhook.bodyPreview,
    },
  };

  check(health.status === 200 && Boolean(health.json?.ok));
  check(showcase.status === 200 && !report.backendProbes.editorialShowcase.hasPiiKeys);
  check([307, 302, 303, 401].includes(adminPage.status));
  check([307, 302, 303, 401].includes(adminEditorialPage.status));
  check(adminEditorialApi.status === 401);
  check(adminAffiliatesApi.status === 401);
  check(rejectNoToken.status === 400);
  check([401, 503].includes(rejectBadToken.status));
  check(stripeNoSig.status === 400 && stripeForgedSig.status === 400);

  // ── 2. Multi-turn Asesor EAR Funnel Check via /api/agents/chat ──
  const turnsInput = [
    'Hola, organizo una boda en Toledo',
    'El 18 de julio de 2027 para 130 invitados',
    'Busco fotografía y finca, no quiero solista',
    '¿Qué opciones tenéis?',
  ];
  const history = [];
  let bookingSlots = null;
  const sessionId = `audit-b7-${Date.now().toString(36)}`;
  for (const msg of turnsInput) {
    const chatPayload = {
      message: msg,
      history,
      currentPath: '/',
      sessionId,
    };
    if (bookingSlots) chatPayload.bookingSlots = bookingSlots;
    const res = await fetch(`${BASE_URL}/api/agents/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(chatPayload),
      signal: AbortSignal.timeout(20000),
    });
    const data = await res.json().catch(() => ({}));
    const reply = String(data.reply || data.message || '');
    const actionLinks = Array.isArray(data.actionLinks) ? data.actionLinks : [];
    if (data.bookingSlots && typeof data.bookingSlots === 'object') {
      bookingSlots = data.bookingSlots;
    }
    history.push({ role: 'user', content: msg });
    history.push({ role: 'assistant', content: reply });
    report.chatFunnel.turns.push({
      user: msg,
      status: res.status,
      agentUsed: data.agentUsed ?? null,
      replyPreview: reply.slice(0, 260),
      actionLinksCount: actionLinks.length,
      actionLinkHrefs: actionLinks.map((l) => l.href),
      slots: bookingSlots,
      hasRawMarkdownLink: /\[[^\]]+\]\((https?:\/\/|\/)/.test(reply),
      hasMaitre: /Ma[îi]tre de sala/i.test(reply),
      hasSolistaBias: actionLinks.some((l) => String(l.href || '').includes('/reservar/solista')),
    });
  }
  const firstTurn = report.chatFunnel.turns[0] || {};
  const thirdTurn = report.chatFunnel.turns[2] || {};
  const lastTurn = report.chatFunnel.turns[report.chatFunnel.turns.length - 1] || {};
  report.chatFunnel.checks = {
    allHttp200: report.chatFunnel.turns.every((t) => t.status === 200),
    turn1Guided: firstTurn.agentUsed === 'concierge-guided-slots',
    turn3NegatedOk:
      thirdTurn.slots?.explicitSolistaRequested === false &&
      !(thirdTurn.slots?.services || []).includes('Música') &&
      !thirdTurn.hasSolistaBias,
    noSolistaBiasAfterTurn3:
      firstTurn.agentUsed === 'concierge-guided-slots' &&
      thirdTurn.slots?.explicitSolistaRequested === false &&
      !(thirdTurn.slots?.services || []).includes('Música') &&
      !report.chatFunnel.turns[2]?.hasSolistaBias &&
      !report.chatFunnel.turns[3]?.hasSolistaBias &&
      lastTurn.slots?.explicitSolistaRequested === false,
    noMaitreLeak: report.chatFunnel.turns.every((t) => !t.hasMaitre),
    persistedCityOrDate: Boolean(
      lastTurn.slots && (String(lastTurn.slots.city || '').match(/toledo/i) || String(lastTurn.slots.date || '').match(/2027/))
    ),
  };
  check(report.chatFunnel.checks.allHttp200);
  check(report.chatFunnel.checks.noSolistaBiasAfterTurn3);
  check(report.chatFunnel.checks.noMaitreLeak);

  // ── 3. Playwright Desktop & Mobile Live Audit ──
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const DESKTOP_ROUTES = [
    '/',
    '/proveedores',
    '/presupuesto',
    '/reservar/solista',
    '/bodas',
    '/artistas',
    '/empresarios',
    '/b2g',
    '/vimume',
  ];
  const MOBILE_ROUTES = ['/', '/proveedores', '/presupuesto', '/bodas', '/b2g', '/vimume'];

  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__earCls = 0;
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (!e.hadRecentInput) window.__earCls += e.value || 0;
          }
        }).observe({ type: 'layout-shift', buffered: true });
      } catch {}
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (txt.includes('favicon')) return;
        report.consoleErrors.push(`[DESKTOP] ${txt} @ ${msg.location()?.url || ''}`);
      }
    });

    let firstProviderHref = null;
    for (const route of DESKTOP_ROUTES) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(300);
      if (route === '/proveedores') {
        firstProviderHref = await page
          .locator('[data-provider-card="true"] a[href^="/proveedores/"]')
          .first()
          .getAttribute('href')
          .catch(() => null);
      }
      const m = await page.evaluate(() => {
        const body = document.body.innerText || '';
        const broken = [...document.querySelectorAll('img')].filter(
          (img) => img.complete && img.naturalWidth === 0 && !String(img.getAttribute('src') || '').startsWith('data:')
        ).length;
        return {
          navCount: document.querySelectorAll('header, [data-spector-navbar="true"]').length,
          footerCount: document.querySelectorAll('footer').length,
          brokenImgs: broken,
          cls: Number(window.__earCls || 0),
          hasBridalWords: /\bbodas?\b|\bnupcial\b|\bnovios\b/i.test(body),
          hasSClass: /\bS-Class\b/i.test(body),
          hasMaitre: /Ma[îi]tre de sala/i.test(body),
          hasProvHomologado: /Proveedor Homologado/i.test(body),
          hasStarInHeader: (document.querySelector('header')?.innerText || '').includes('*'),
          hasCentralita: /\+34\s*693\s*693\s*048/.test(body),
          has50Pct: /50\s*%/.test(body),
        };
      });
      report.desktopRoutes.push({ route, ...m });
      check(m.navCount === 1 && m.footerCount === 1 && m.brokenImgs === 0 && m.cls <= 0.05);
      check(!m.hasMaitre && !m.hasProvHomologado && !m.hasStarInHeader && (route !== '/artistas' || !m.hasSClass));
      if (route === '/b2g' || route === '/vimume') check(!m.hasBridalWords);
      if (route === '/reservar/solista') check(!m.hasSClass && m.has50Pct);
    }

    if (firstProviderHref) {
      await page.goto(`${BASE_URL}${firstProviderHref}`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(300);
      const detail = await page.evaluate(() => {
        const body = document.body.innerText || '';
        return {
          hasSticky: [...document.querySelectorAll('[data-spector-sticky="true"]')].some(
            (el) => getComputedStyle(el).position === 'sticky'
          ),
          hasCentralita: /\+34\s*693\s*693\s*048/.test(body),
          hasDepositPct: /\d+\s*%/.test(body),
          hasProvHomologado: /Proveedor Homologado/i.test(body),
          hasAddBtn: Boolean(document.querySelector('[data-testid="provider-detail-add-to-event"]')),
        };
      });
      let cartCountAfterAdd = null;
      if (detail.hasAddBtn) {
        await page.locator('[data-testid="provider-detail-add-to-event"]').click();
        await page.waitForTimeout(300);
        cartCountAfterAdd = await page
          .locator('[data-testid="spector-cart-trigger"]')
          .innerText()
          .catch(() => null);
      }
      report.providerDetail = { href: firstProviderHref, ...detail, cartCountAfterAdd };
      check(detail.hasSticky && detail.hasCentralita && detail.hasAddBtn && !detail.hasProvHomologado);
    }
    await ctx.close();

    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mCtx.newPage();
    mPage.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (txt.includes('favicon')) return;
        report.consoleErrors.push(`[MOBILE] ${txt} @ ${msg.location()?.url || ''}`);
      }
    });
    for (const route of MOBILE_ROUTES) {
      await mPage.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 30000 });
      await mPage.waitForTimeout(250);
      const mm = await mPage.evaluate(() => {
        const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
        const bottomNavCount = document.querySelectorAll('nav[aria-label="Navegación móvil unificada"]').length;
        const banner = document.querySelector('[data-testid="rgpd-cookie-banner"]');
        const h1 = document.querySelector('h1');
        const bannerClearsH1 =
          banner && h1 ? banner.getBoundingClientRect().top >= h1.getBoundingClientRect().bottom : true;
        return { overflow, bottomNavCount, bannerClearsH1 };
      });
      report.mobileRoutes.push({ route, ...mm });
      check(!mm.overflow && mm.bottomNavCount === 0 && mm.bannerClearsH1);
    }
    await mCtx.close();
  } finally {
    await browser.close();
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2), 'utf8');
  console.log(`SAVED=${OUT_JSON}`);
  console.log(`HEALTH_SHA=${report.backendProbes.health.buildSha}`);
  console.log(`CHAT_CHECKS=${JSON.stringify(report.chatFunnel.checks)}`);
  console.log(`BACKEND_RBAC=${JSON.stringify(report.backendProbes.rbac)}`);
  console.log(`EXTERNAL_HOOKS=${JSON.stringify({
    bookingReject: report.backendProbes.bookingReject,
    stripeWebhook: report.backendProbes.stripeWebhook,
    whatsappConcierge: report.backendProbes.whatsappConcierge.status,
    n8nDispatch: report.backendProbes.n8nDispatch.status,
    n8nExternalHealthz: report.backendProbes.n8nExternalHealthz,
    n8nCascadeWebhook: report.backendProbes.n8nCascadeWebhook,
  })}`);
  console.log(`CONSOLE_ERRORS=${report.consoleErrors.length}`);
  if (report.consoleErrors.length > 0) console.log(report.consoleErrors.slice(0, 10).join(' | '));
  console.log(`SUMMARY=${report.summary.passed}/${report.summary.passed + report.summary.failed} PASS (FAIL=${report.summary.failed})`);
}

run().catch((err) => {
  console.error('AUDIT_TOTAL_FATAL:', err);
  process.exit(1);
});
