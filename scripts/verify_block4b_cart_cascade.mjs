import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3007';
const CHROME_PATH =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const results = [];
let failed = 0;

function assert(name, condition, detail = '') {
  if (condition) {
    results.push({ name, status: 'PASS', detail });
    console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    results.push({ name, status: 'FAIL', detail });
    console.error(`[FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function runApiTests() {
  console.log('\n── 1. API Tests (Dynamic actionLinks + Editable % + 2h Cascade + Mixed Checkout) ──');

  // Test 1: Dynamic routing with ZERO bias to /reservar/solista
  const chatRes = await fetch(`${BASE_URL}/api/agents/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Busco fotógrafo y finca en Madrid para 150 invitados',
      pathname: '/',
    }),
  });
  const chatJson = await chatRes.json();
  const links = Array.isArray(chatJson.actionLinks) ? chatJson.actionLinks : [];
  const hasSolistaBias = links.some((l) => String(l.href || '').includes('/reservar/solista'));
  const hasFotoLink = links.some((l) => String(l.href || '').includes('categoria=fotografia') && String(l.href || '').includes('Madrid'));
  const hasFincaLink = links.some((l) => String(l.href || '').includes('categoria=fincas') && String(l.href || '').includes('Madrid'));

  assert(
    'Chat dynamic routing HTTP 200 with zero /reservar/solista bias',
    chatRes.status === 200 && links.length >= 2 && !hasSolistaBias,
    JSON.stringify(links.map((l) => ({ kind: l.kind, href: l.href })))
  );
  assert(
    'Chat dynamic routing includes fotografia & fincas links for Madrid',
    hasFotoLink && hasFincaLink,
    `hasFoto=${hasFotoLink} hasFinca=${hasFincaLink}`
  );

  // Test 1b: Explicit solista request DOES allow /reservar/solista
  const solRes = await fetch(`${BASE_URL}/api/agents/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Quiero reservar al solista Edwin Agudelo para una boda en Toledo el 15 de agosto de 2027',
      pathname: '/',
    }),
  });
  const solJson = await solRes.json();
  assert(
    'Explicit solista request still works cleanly',
    solRes.status === 200 && solJson.success === true,
    `agent=${solJson.agentUsed}`
  );

  // Test 2a: /api/booking/request uses editable % (30% on 4500€ = 1350€, NEVER 100€) + 2h cascade
  const reqRes = await fetch(`${BASE_URL}/api/booking/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      providerId: 'finca-prueba-madrid',
      providerName: 'Finca Prueba Madrid',
      category: 'fincas',
      eventDate: '2027-08-15T18:00:00.000Z',
      eventLocation: 'Madrid',
      guests: 150,
      budgetEur: 4500,
      customDepositPct: 30,
      clientName: 'Cliente Prueba',
      clientPhone: '+34600112233',
    }),
  });
  const reqJson = await reqRes.json();
  assert(
    'POST /api/booking/request 30% on 4500€ = 1350€ (135000 cts) + 2h cascade',
    reqRes.status === 202 &&
      reqJson.depositPct === 30 &&
      reqJson.depositEur === 1350 &&
      reqJson.depositCents === 135000 &&
      reqJson.acceptWindowHours === 2 &&
      Array.isArray(reqJson.cascade?.waves) &&
      reqJson.cascade.waves.length === 2 &&
      reqJson.cascade.waves[0].durationMin === 45 &&
      reqJson.cascade.waves[1].durationMin === 45 &&
      reqJson.cascade.hitlEscalationMin === 120 &&
      reqJson.cascade.hitlPhone === '+34 693 693 048' &&
      String(reqJson.message || '').includes('No esperarás en vano'),
    JSON.stringify({
      status: reqRes.status,
      depositPct: reqJson.depositPct,
      depositEur: reqJson.depositEur,
      depositCents: reqJson.depositCents,
      acceptWindowHours: reqJson.acceptWindowHours,
      waves: reqJson.cascade?.waves?.map((w) => ({ wave: w.wave, dur: w.durationMin, count: w.candidates?.length })),
      hitlMin: reqJson.cascade?.hitlEscalationMin,
    })
  );

  // Test 2b: /api/booking/request rejects out-of-range depositPct (10%) fail-closed with HTTP 400
  const badPctRes = await fetch(`${BASE_URL}/api/booking/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      providerId: 'finca-prueba-madrid',
      providerName: 'Finca Prueba Madrid',
      category: 'fincas',
      eventDate: '2027-08-15T18:00:00.000Z',
      eventLocation: 'Madrid',
      guests: 150,
      budgetEur: 4500,
      customDepositPct: 10,
      clientName: 'Cliente Prueba',
      clientPhone: '+34600112233',
    }),
  });
  assert(
    'POST /api/booking/request rejects customDepositPct=10 with HTTP 400 (no silent clamp)',
    badPctRes.status === 400,
    `status=${badPctRes.status}`
  );

  // Test 3: Mixed checkout endpoint (1 confirmed 350€@50% = 175€ + 1 pending 4500€@30% = 1350€)
  const mixedRes = await fetch(`${BASE_URL}/api/checkout/mixed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      confirmedItems: [
        {
          id: 'edwin-solista-test',
          name: 'Edwin Agudelo Solista',
          category: 'artista',
          providerId: 'e78903',
          providerSlug: 'edwin-agudelo',
          providerName: 'Edwin Agudelo',
          unitPriceEur: 350,
          quantity: 1,
          depositPct: 50,
        },
      ],
      pendingItems: [
        {
          id: 'finca-madrid-test',
          name: 'Finca Madrid Gala',
          category: 'finca',
          providerId: 'finca-madrid-gala',
          providerSlug: 'finca-madrid-gala',
          providerName: 'Finca Madrid Gala',
          unitPriceEur: 4500,
          quantity: 1,
          depositPct: 30,
        },
      ],
      eventDate: '2027-08-15',
      eventLocation: 'Madrid',
      guests: 150,
      clientName: 'Cliente Mixto',
      clientEmail: 'test@productoraear.com',
      clientPhone: '+34600112233',
    }),
  });
  const mixedJson = await mixedRes.json();
  assert(
    'POST /api/checkout/mixed returns MIXED, 17500 cts confirmed, 135000 cts pending, Stripe Test URL & 2h queue',
    mixedRes.status === 200 &&
      mixedJson.ok === true &&
      mixedJson.mode === 'MIXED' &&
      mixedJson.confirmedDepositCents === 17500 &&
      mixedJson.pendingDepositCents === 135000 &&
      typeof mixedJson.stripeCheckoutUrl === 'string' &&
      mixedJson.stripeCheckoutUrl.includes('checkout.stripe.com') &&
      Array.isArray(mixedJson.pendingQueue) &&
      mixedJson.pendingQueue.length === 1 &&
      Boolean(mixedJson.pendingQueue[0].oneClickPayUrl),
    JSON.stringify({
      status: mixedRes.status,
      mode: mixedJson.mode,
      confirmedDepositCents: mixedJson.confirmedDepositCents,
      pendingDepositCents: mixedJson.pendingDepositCents,
      stripePrefix: mixedJson.stripeCheckoutUrl?.slice(0, 42),
      queueLen: mixedJson.pendingQueue?.length,
      has1Click: Boolean(mixedJson.pendingQueue?.[0]?.oneClickPayUrl),
    })
  );
}

async function runPlaywrightTests() {
  console.log('\n── 2. Playwright UI Tests (Desktop 1440x900 + Mobile 390x844) ──');
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const consoleErrors = [];

  try {
    // Desktop flow
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        const loc = msg.location()?.url || '';
        if (!text.includes('favicon') && !text.includes('404')) consoleErrors.push(`${text} @ ${loc}`);
      }
    });

    // Check persistent "Tu Evento (0)" across /, /proveedores, /presupuesto
    for (const route of ['/', '/proveedores', '/presupuesto']) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
      const triggerVisible = await page.locator('[data-testid="cart-trigger"]').isVisible();
      assert(`Desktop "Tu Evento (N)" visible on ${route}`, triggerVisible);
    }

    // On /proveedores verify direct <a href="/proveedores/..."> inside cards and click first one
    await page.goto(`${BASE_URL}/proveedores`, { waitUntil: 'networkidle' });
    const cardLinks = page.locator('[data-provider-card="true"] a[href^="/proveedores/"]');
    const linkCount = await cardLinks.count();
    const firstHref = linkCount > 0 ? await cardLinks.first().getAttribute('href') : null;
    assert(
      '/proveedores cards render direct clickable <a href="/proveedores/[slug]">',
      linkCount >= 1 && Boolean(firstHref),
      `links=${linkCount} firstHref=${firstHref}`
    );

    // Navigate directly by clicking the card link
    await cardLinks.first().click();
    await page.waitForURL('**/proveedores/**', { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    const detailText = await page.locator('body').innerText();
    assert(
      'Provider detail page displays percentage deposit (not fixed 100 €)',
      /\d+\s*%\s*deducible/i.test(detailText) && !/100\s*€\s*deducibles/i.test(detailText),
      `url=${page.url()}`
    );

    // Click "Añadir a mi evento" on detail page
    const detailAddBtn = page.locator('[data-testid="provider-detail-add-to-event"]');
    await detailAddBtn.click();
    const cartDialog = page.locator('[role="dialog"][aria-labelledby="cart-title"]');
    await cartDialog.waitFor({ state: 'visible', timeout: 8000 });
    const cartText1 = await cartDialog.innerText();
    assert(
      'Cart drawer opened with real provider item and 2h guarantee promise',
      /tu evento \(1\)/i.test(cartText1) && cartText1.includes('No esperarás en vano'),
      cartText1.slice(0, 140).replace(/\s+/g, ' ')
    );

    // Seed mixed cart with 1 confirmed (350€@50% = 175€) + 1 pending (4500€@30% = 1350€) to verify exact % math
    await page.evaluate(() => {
      const mixed = [
        {
          id: 'edwin-solista-check',
          name: 'Edwin Agudelo Solista',
          category: 'artista',
          providerId: 'e78903',
          providerSlug: 'edwin-agudelo',
          providerName: 'Edwin Agudelo',
          unitPriceEur: 350,
          priceEur: 350,
          priceCents: 35000,
          quantity: 1,
          depositPct: 50,
          availabilityStatus: 'CONFIRMED',
          description: 'Solista confirmado',
        },
        {
          id: 'finca-madrid-check',
          name: 'Finca Madrid Gala',
          category: 'finca',
          providerId: 'finca-madrid-gala',
          providerSlug: 'finca-madrid-gala',
          providerName: 'Finca Madrid Gala',
          unitPriceEur: 4500,
          priceEur: 4500,
          priceCents: 450000,
          quantity: 1,
          depositPct: 30,
          availabilityStatus: 'PENDING_PROVIDER',
          description: 'Finca pendiente 2h',
        },
      ];
      localStorage.setItem('ear_sovereign_cart', JSON.stringify(mixed));
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('[data-testid="cart-trigger"]').click();
    await cartDialog.waitFor({ state: 'visible', timeout: 8000 });
    const mixedDrawerText = await cartDialog.innerText();
    assert(
      'Mixed Cart Drawer shows exact 30% (1.350,00 €), 50% (175,00 €) and 2h promise',
      /tu evento \(2\)/i.test(mixedDrawerText) &&
        /1\.?350,00\s*€/.test(mixedDrawerText) &&
        /175,00\s*€/.test(mixedDrawerText) &&
        mixedDrawerText.includes('No esperarás en vano'),
      mixedDrawerText.replace(/\s+/g, ' ')
    );

    await ctx.close();

    // Mobile 390x844 check
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mCtx.newPage();
    mPage.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        const loc = msg.location()?.url || '';
        if (!text.includes('favicon') && !text.includes('404')) consoleErrors.push(`${text} @ ${loc}`);
      }
    });
    await mPage.goto(`${BASE_URL}/proveedores`, { waitUntil: 'networkidle' });
    const mobileCartTrigger = mPage.locator('[data-testid="cart-trigger-mobile"]');
    const mobileVisible = await mobileCartTrigger.isVisible();
    assert('Mobile 390x844 "Tu Evento (N)" visible on /proveedores', mobileVisible);
    await mCtx.close();

    assert(
      'Zero unexpected browser console errors',
      consoleErrors.length === 0,
      consoleErrors.join(' | ')
    );
  } finally {
    await browser.close();
  }
}

(async () => {
  try {
    await runApiTests();
    await runPlaywrightTests();
    console.log('\n════════════════════════════════════════════════════════════');
    console.log(`BLOQUE 4B VERIFICATION SUMMARY: ${results.length - failed}/${results.length} PASS (FAIL=${failed})`);
    console.log('════════════════════════════════════════════════════════════');
    process.exit(failed === 0 ? 0 : 1);
  } catch (err) {
    console.error('FATAL ERROR:', err);
    process.exit(1);
  }
})();
