import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('d:/EAR_OS_V2/EAR_OS_V2/node_modules/playwright');

const BASE_URL = 'http://127.0.0.1:3007';
const OUT_DIR = 'D:/tmp/spector-parity-3a';
const TOKENS_PATH = 'D:/tmp/spector-forensic/tokens.json';
fs.mkdirSync(OUT_DIR, { recursive: true });

const tokens = JSON.parse(fs.readFileSync(TOKENS_PATH, 'utf8'));
assert.ok(tokens?.selectors?.h1, 'tokens.json must exist and contain h1 selector');

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
});

const routes = [
  { name: 'home', path: '/', expectStatus: 200 },
  { name: 'nosotros', path: '/nosotros', expectStatus: 200 },
  { name: 'contacto', path: '/contacto', expectStatus: 200 },
  { name: 'not_found', path: '/proveedores/ruta-inexistente-404', expectStatus: 404 },
];

const report = [];

for (const vp of [
  { label: 'desktop', width: 1440, height: 900 },
  { label: 'mobile', width: 390, height: 844 },
]) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await context.newPage();

  for (const r of routes) {
    const consoleErrors = [];
    const failedLocalHttps = [];
    const onRequestFailed = (req) => {
      const errText = req.failure()?.errorText || '';
      if (/ERR_SSL_PROTOCOL_ERROR/i.test(errText) && req.url().startsWith('https://127.0.0.1:3007')) {
        failedLocalHttps.push(req.url());
      }
    };
    const onConsole = (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Ignore expected HTTP 404 resource log when intentionally probing 404 page
        if (r.expectStatus === 404 && /404|Failed to load resource/i.test(text)) return;
        // Ignore CSP upgrade-insecure-requests artifact strictly on http://127.0.0.1:3007
        if (/ERR_SSL_PROTOCOL_ERROR/i.test(text) && failedLocalHttps.length > 0) return;
        consoleErrors.push(text);
      }
    };
    page.on('requestfailed', onRequestFailed);
    page.on('console', onConsole);

    const resp = await page.goto(`${BASE_URL}${r.path}`, { waitUntil: 'networkidle', timeout: 45000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await page.waitForTimeout(800);

    const metrics = await page.evaluate(() => {
      const fontsLoaded = [...document.fonts]
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family);

      const hasPlusJakarta = fontsLoaded.some((f) => /Plus Jakarta Sans/i.test(f));
      const hasFragmentMono = fontsLoaded.some((f) => /Fragment Mono/i.test(f));

      const bodyText = document.body?.innerText || '';
      const hasEzkertza = /ezkertza/i.test(bodyText);

      const brokenImgs = Array.from(document.querySelectorAll('img'))
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.src);

      const h1 = document.querySelector('h1');
      const h1Style = h1 ? window.getComputedStyle(h1) : null;

      const odometerStatus = document.querySelector('[data-spector-section="numbers"] [role="status"]');
      const odometerDigit = document.querySelector('[data-spector-section="numbers"] .spector-odometer-track span');
      const carousel = document.querySelector('[data-spector-carousel="true"]');
      const progressBar = document.querySelector('[role="progressbar"][aria-label="Progress"]');

      const darkSec = document.querySelector('[data-spector-section="footer"]');
      const storySec = document.querySelector('[data-spector-section="client-story"]');
      const lightSec = document.querySelector('[data-spector-section="process"]') || document.querySelector('.spector-root');

      return {
        hasPlusJakarta,
        hasFragmentMono,
        hasEzkertza,
        brokenImgsCount: brokenImgs.length,
        brokenImgs,
        h1Text: h1 ? (h1.innerText || '').trim().slice(0, 60) : null,
        h1FontSize: h1Style ? parseFloat(h1Style.fontSize) : 0,
        h1FontFamily: h1Style ? h1Style.fontFamily : null,
        odometerPresent: Boolean(odometerStatus),
        odometerDigitHeight: odometerDigit ? Math.round(odometerDigit.getBoundingClientRect().height) : 0,
        carouselPerspective: carousel ? window.getComputedStyle(carousel).perspective : null,
        progressBarSize: progressBar
          ? {
              w: Math.round(progressBar.getBoundingClientRect().width),
              h: Math.round(progressBar.getBoundingClientRect().height),
              bg: window.getComputedStyle(progressBar).backgroundColor,
            }
          : null,
        bgDark: darkSec ? window.getComputedStyle(darkSec).backgroundColor : null,
        bgLight: lightSec ? window.getComputedStyle(lightSec).backgroundColor : null,
        bgStory: storySec ? window.getComputedStyle(storySec).backgroundColor : null,
      };
    });

    const pngPath = path.join(OUT_DIR, `${r.name}-${vp.label}.png`);
    await page.screenshot({ path: pngPath, fullPage: false });

    // Interactive checks on desktop /nosotros
    let interactive = null;
    if (vp.label === 'desktop' && r.name === 'nosotros') {
      const carousel = page.locator('[data-spector-carousel="true"]');
      await carousel.scrollIntoViewIfNeeded();
      await carousel.focus();
      const beforeAria = await carousel.getAttribute('aria-label');
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(300);
      const afterAria = await carousel.getAttribute('aria-label');

      const emailBtn = page.locator('[data-spector-copy="email"]');
      await emailBtn.scrollIntoViewIfNeeded();
      await emailBtn.click();
      await page.waitForTimeout(200);
      const emailCopiedText = await emailBtn.innerText();

      const phoneBtn = page.locator('[data-spector-copy="phone"]');
      await phoneBtn.click();
      await page.waitForTimeout(200);
      const phoneCopiedText = await phoneBtn.innerText();

      interactive = {
        carouselBefore: beforeAria,
        carouselAfter: afterAria,
        carouselChanged: beforeAria !== afterAria && /Item 2 of 6/.test(afterAria || ''),
        emailCopied: /Email copied!/i.test(emailCopiedText),
        phoneCopied: /Phone copied!/i.test(phoneCopiedText),
      };
    }

    page.off('requestfailed', onRequestFailed);
    page.off('console', onConsole);
    report.push({
      route: r.path,
      viewport: vp.label,
      status: resp?.status() || 0,
      consoleErrorsCount: consoleErrors.length,
      consoleErrors,
      localCspUpgradedUrls: failedLocalHttps,
      pngPath,
      ...metrics,
      ...(interactive ? { interactive } : {}),
    });
  }

  await context.close();
}

// Test POST /api/newsletter (validation check + real idempotent subscribe)
const nlInvalidRes = await fetch(`${BASE_URL}/api/newsletter`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({}),
});
const nlValidRes = await fetch(`${BASE_URL}/api/newsletter`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    schemaVersion: 1,
    email: 'spector-parity-probe@productoraear.com',
    sourceRoute: '/nosotros',
    rgpdAccepted: true,
  }),
});
const nlValidBody = await nlValidRes.text();

await browser.close();

const summary = {
  report,
  newsletter: {
    invalidStatus: nlInvalidRes.status,
    validStatus: nlValidRes.status,
    validBody: nlValidBody,
  },
};

fs.writeFileSync(path.join(OUT_DIR, 'parity-report.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));

// Assertions
for (const entry of report) {
  assert.equal(entry.hasPlusJakarta, true, `Plus Jakarta Sans missing on ${entry.route} (${entry.viewport})`);
  assert.equal(entry.hasFragmentMono, true, `Fragment Mono missing on ${entry.route} (${entry.viewport})`);
  assert.equal(entry.brokenImgsCount, 0, `Broken images on ${entry.route}: ${entry.brokenImgs.join(', ')}`);
  assert.equal(entry.hasEzkertza, false, `Ezkertza leaked on ${entry.route}`);
  assert.equal(entry.consoleErrorsCount, 0, `Console errors on ${entry.route}: ${entry.consoleErrors.join('; ')}`);
  if (entry.route === '/contacto' && entry.viewport === 'desktop') {
    assert.equal(entry.h1FontSize, 120, '/contacto desktop H1 must be 120px');
    assert.equal(entry.bgLight, 'rgb(255, 255, 255)', '/contacto bg must be #FFFFFF');
  }
  if (entry.route === '/nosotros' && entry.viewport === 'desktop') {
    assert.equal(entry.odometerDigitHeight, 108, 'Odometer digit height must be 108px');
    assert.equal(entry.carouselPerspective, '1700px', 'Carousel perspective must be 1700px');
    assert.equal(entry.bgDark, 'rgb(5, 6, 9)', 'Dark bg must be #050609');
    assert.equal(entry.bgLight, 'rgb(255, 255, 255)', 'Light bg must be #FFFFFF');
    assert.equal(entry.bgStory, 'rgb(249, 249, 249)', 'Story bg must be #F9F9F9');
    assert.deepEqual(entry.progressBarSize, { w: 2, h: 102, bg: 'rgba(255, 255, 255, 0.1)' });
    assert.equal(entry.interactive?.carouselChanged, true, 'Carousel keyboard ArrowRight failed');
    assert.equal(entry.interactive?.emailCopied, true, 'Email copied! missing');
    assert.equal(entry.interactive?.phoneCopied, true, 'Phone copied! missing');
  }
}
assert.equal(nlInvalidRes.status, 400);
console.log('PARITY_3A_ASSERTIONS=PASS');
console.log(`NEWSLETTER_VALID_STATUS=${nlValidRes.status}`);
