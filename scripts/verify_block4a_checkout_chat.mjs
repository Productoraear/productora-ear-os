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

async function postChat(payload) {
  const res = await fetch(`${BASE_URL}/api/agents/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function runApiTests() {
  console.log('\n── 1. API /api/agents/chat (4 turnos + Camaleón B2G + Regresiones) ──');

  // 4-turn flow without amnesia
  const history = [];
  let bookingSlots = undefined;
  const turns = [
    'Hola, quiero organizar la música y fotografía para una boda en Toledo el 15 de agosto de 2027 para 120 invitados.',
    'Termina a las 02:00 AM y busco algo elegante, unos 2.500 € en total.',
    '¿Qué packs tienes o cómo añado música y fotografía pieza a pieza a un carrito?',
    'Perfecto, quiero pagar ya. Dame el enlace directo al carrito o a Stripe.',
  ];

  const turnOutputs = [];
  for (let i = 0; i < turns.length; i++) {
    const msg = turns[i];
    const { status, json } = await postChat({
      message: msg,
      pathname: '/',
      history,
      bookingSlots,
    });
    assert(`Turn ${i + 1} HTTP 200`, status === 200 && json.success === true, `status=${status}`);
    bookingSlots = json.bookingSlots;
    history.push({ role: 'user', content: msg });
    history.push({ role: 'assistant', content: String(json.reply || '') });
    turnOutputs.push(json);

    const hasRawMd = /\[[^\]]+\]\((?:https?:\/\/|\/)/i.test(String(json.reply || ''));
    assert(`Turn ${i + 1} zero raw markdown links`, !hasRawMd, hasRawMd ? json.reply : 'clean');
  }

  assert(
    'BookingSlots persisted all 6 fields across 4 turns',
    bookingSlots?.city === 'Toledo' &&
      bookingSlots?.date === '2027-08-15' &&
      bookingSlots?.guests === 120 &&
      bookingSlots?.endTime === '02:00' &&
      bookingSlots?.budgetEur === 2500 &&
      Array.isArray(bookingSlots?.services) &&
      bookingSlots.services.includes('Música') &&
      bookingSlots.services.includes('Fotografía'),
    JSON.stringify(bookingSlots)
  );

  // Zero repeated questions on already-provided city/date/guests in T1..T4
  const repeatedRegex =
    /¿(?:en\s+qu[eé]\s+(?:ciudad|localidad|provincia)|qu[eé]\s+(?:fecha|localidad|ciudad)|para\s+cu[aá]ntos\s+invitados|cu[aá]ntos\s+invitados)/i;
  for (let i = 0; i < turnOutputs.length; i++) {
    const rep = repeatedRegex.test(String(turnOutputs[i].reply || ''));
    assert(`Turn ${i + 1} zero repeated questions (city/date/guests)`, !rep, rep ? turnOutputs[i].reply : 'ok');
  }

  assert(
    'Turn 3 returns actionable actionLinks (>0)',
    Array.isArray(turnOutputs[2].actionLinks) && turnOutputs[2].actionLinks.length > 0,
    JSON.stringify(turnOutputs[2].actionLinks)
  );
  assert(
    'Turn 4 returns actionable actionLinks with real selected date 2027-08-15',
    Array.isArray(turnOutputs[3].actionLinks) &&
      turnOutputs[3].actionLinks.length > 0 &&
      turnOutputs[3].actionLinks.some((l) => String(l.href || '').includes('/reservar/solista?date=2027-08-15')),
    JSON.stringify(turnOutputs[3].actionLinks)
  );

  // URL Chameleon /b2g
  const b2gRes = await postChat({
    message: 'Hola, queremos organizar un concierto para fiestas patronales del Ayuntamiento de Toledo.',
    pathname: '/b2g',
  });
  assert(
    'Chameleon /b2g sets vertical=B2G and forbids bridal terms',
    b2gRes.status === 200 &&
      b2gRes.json.bookingSlots?.vertical === 'B2G' &&
      !/\bboda|nupcial|novios\b/i.test(String(b2gRes.json.reply || '')) &&
      Array.isArray(b2gRes.json.actionLinks) &&
      b2gRes.json.actionLinks.length > 0,
    `vertical=${b2gRes.json.bookingSlots?.vertical} links=${b2gRes.json.actionLinks?.length}`
  );

  // Regression 1: Confused user on Home
  const confusedRes = await postChat({
    message: 'Hola, estoy un poco perdido, ¿qué ofrecéis exactamente?',
    pathname: '/',
  });
  assert(
    'Regression 1_Usuario_Confuso_Home (no 650 €, no 100 €, no actionLinks)',
    confusedRes.status === 200 &&
      !/650\s*€|100\s*€|12\s*pulgadas/i.test(String(confusedRes.json.reply || '')) &&
      Array.isArray(confusedRes.json.actionLinks) &&
      confusedRes.json.actionLinks.length === 0,
    String(confusedRes.json.reply || '').slice(0, 110)
  );

  // Regression 2: Toledo 01:30 = 430 € (+80 €)
  const toledoRes = await postChat({
    message: '¿Cuánto cuesta Edwin Agudelo en Toledo el 15 de agosto de 2027 a las 01:30?',
    pathname: '/',
  });
  assert(
    'Regression TOLEDO_0130 includes 430 and 80',
    toledoRes.status === 200 &&
      String(toledoRes.json.reply || '').includes('430') &&
      String(toledoRes.json.reply || '').includes('80'),
    `agent=${toledoRes.json.agentUsed} reply=${String(toledoRes.json.reply || '').slice(0, 120)}`
  );
}

async function runPlaywrightTests() {
  console.log('\n── 2. Playwright UI (Mobile 390x844 Chat + Desktop 1440x900 /reservar/solista) ──');
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    // A. Mobile 390x844 on / — trigger button visible immediately without scrolling + chat renders buttons without raw markdown
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    const trigger = mobilePage.locator('#concierge-trigger-button');
    await trigger.waitFor({ state: 'visible', timeout: 10000 });
    const box = await trigger.boundingBox();
    assert(
      'Mobile 390x844 #concierge-trigger-button visible at y=0 without scrolling',
      Boolean(box) && box.width > 40 && box.height >= 40 && box.x >= 0 && box.y >= 0 && box.y + box.height <= 844,
      JSON.stringify(box)
    );

    await trigger.click();
    const chatDialog = mobilePage.locator('[role="dialog"][aria-label="Asesor Productora EAR"]');
    await chatDialog.waitFor({ state: 'visible', timeout: 8000 });
    const input = chatDialog.locator('input[type="text"]');
    await input.fill('Hola, boda en Toledo el 15 de agosto de 2027 para 120 invitados, música y fotografía, quiero pagar ya.');
    await chatDialog.locator('button[type="submit"]').click();

    await mobilePage.waitForFunction(
      () => {
        const dlg = document.querySelector('[role="dialog"][aria-label="Asesor Productora EAR"]');
        if (!dlg) return false;
        return dlg.innerText.includes('2027-08-15') || dlg.innerText.includes('Toledo');
      },
      { timeout: 15000 }
    );
    const dialogText = await chatDialog.innerText();
    const actionBtnCount = await chatDialog.locator('button:has-text("Configurar pack"), button:has-text("Reservar música")').count();
    assert(
      'Mobile chat renders zero raw markdown links and real HTML action buttons',
      !/\[[^\]]+\]\(https?:\/\//i.test(dialogText) && actionBtnCount >= 1,
      `actionBtns=${actionBtnCount}`
    );
    await mobileCtx.close();

    // B. Desktop 1440x900 on /reservar/solista — real date 2027-08-15 + 50% deposit (17500 cents) + no S-Class
    const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await desktopCtx.newPage();

    let capturedReqBody = null;
    let capturedResBody = null;
    let capturedResStatus = null;

    await page.route('**/api/reservar/solista/deposit', async (route) => {
      const req = route.request();
      if (req.method() === 'POST') {
        try {
          capturedReqBody = JSON.parse(req.postData() || '{}');
        } catch {
          capturedReqBody = null;
        }
        const response = await route.fetch();
        capturedResStatus = response.status();
        const text = await response.text();
        try {
          capturedResBody = JSON.parse(text);
        } catch {
          capturedResBody = { raw: text };
        }
        // Fulfill without navigating away to external Stripe if we want to inspect response cleanly
        await route.fulfill({
          status: capturedResStatus,
          contentType: 'application/json',
          body: JSON.stringify({ ...capturedResBody, url: null }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto(`${BASE_URL}/reservar/solista`, { waitUntil: 'networkidle' });
    const dateInput = page.locator('#solista-date-input');
    await dateInput.waitFor({ state: 'visible', timeout: 10000 });
    await dateInput.fill('2027-08-15');
    await page.waitForTimeout(300);

    const bodyText = await page.locator('body').innerText();
    assert(
      '/reservar/solista displays 50 % deposit (175 €) on 350 € base',
      bodyText.includes('175') && bodyText.includes('50 %'),
      '175 € / 50 % visible'
    );

    const reserveBtn = page.locator('button:has-text("RESERVAR FECHA")').first();
    await reserveBtn.click();
    await page.waitForTimeout(3000);

    assert(
      '/reservar/solista sends real selected date fecha === "2027-08-15"',
      capturedReqBody?.fecha === '2027-08-15',
      JSON.stringify(capturedReqBody)
    );

    // Check API response (note: if Stripe key is configured in local env, status=200 with depositCents=17500 & checkoutTitle without S-Class)
    if (capturedResStatus === 200) {
      assert(
        'POST /api/reservar/solista/deposit returns depositCents === 17500 (50 %) & zero "S-Class"',
        capturedResBody?.depositCents === 17500 &&
          capturedResBody?.fecha === '2027-08-15' &&
          typeof capturedResBody?.checkoutTitle === 'string' &&
          !/S-Class/i.test(capturedResBody.checkoutTitle) &&
          typeof capturedResBody?.url === 'string' &&
          capturedResBody.url.includes('checkout.stripe.com'),
        JSON.stringify({
          depositCents: capturedResBody?.depositCents,
          fecha: capturedResBody?.fecha,
          checkoutTitle: capturedResBody?.checkoutTitle,
          urlPrefix: capturedResBody?.url?.slice(0, 45),
        })
      );

      // Also inspect real Stripe Checkout page in test mode to verify 175,00 € and zero S-Class
      if (capturedResBody?.url && capturedResBody.url.includes('checkout.stripe.com')) {
        const stripePage = await desktopCtx.newPage();
        await stripePage.goto(capturedResBody.url, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await stripePage.waitForTimeout(4000);
        const stripeText = await stripePage.locator('body').innerText();
        assert(
          'Stripe Checkout live test page shows 175,00 € and zero "S-Class"',
          /175[.,]00/.test(stripeText) && !/S-Class/i.test(stripeText),
          stripeText.slice(0, 180).replace(/\s+/g, ' ')
        );
        await stripePage.close();
      }
    } else {
      assert(
        'POST /api/reservar/solista/deposit returned HTTP 200',
        false,
        `status=${capturedResStatus} body=${JSON.stringify(capturedResBody)}`
      );
    }

    await desktopCtx.close();
  } finally {
    await browser.close();
  }
}

(async () => {
  try {
    await runApiTests();
    await runPlaywrightTests();
    console.log(`\n════════════════════════════════════════════════════════════`);
    console.log(`BLOQUE 4A VERIFICATION SUMMARY: ${results.length - failed}/${results.length} PASS (FAIL=${failed})`);
    console.log(`════════════════════════════════════════════════════════════`);
    process.exit(failed === 0 ? 0 : 1);
  } catch (err) {
    console.error('FATAL ERROR:', err);
    process.exit(1);
  }
})();
