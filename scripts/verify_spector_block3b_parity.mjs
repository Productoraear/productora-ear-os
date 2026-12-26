import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('d:/EAR_OS_V2/EAR_OS_V2/node_modules/playwright');

const BASE_URL = 'http://127.0.0.1:3007';
const OUT_DIR = 'D:/tmp/spector-parity-3b';
fs.mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
});

const report = [];
let firstProviderSlugHref = null;

for (const vp of [
  { label: 'desktop', width: 1440, height: 900 },
  { label: 'mobile', width: 390, height: 844 },
]) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await context.newPage();

  const targets = [
    { name: 'contacto', path: '/contacto' },
    { name: 'proveedores', path: '/proveedores' },
    { name: 'lab', path: '/lab' },
    { name: 'lab_article', path: '/lab/por-que-falla-la-coordinacion-musical-en-bodas' },
  ];

  for (const t of targets) {
    const consoleErrors = [];
    const onConsole = (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    };
    page.on('console', onConsole);

    const resp = await page.goto(`${BASE_URL}${t.path}`, { waitUntil: 'networkidle', timeout: 45000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await page.waitForTimeout(700);

    const data = await page.evaluate(() => {
      const fontsLoaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
      const bodyText = document.body?.innerText || '';
      const brokenImgs = Array.from(document.querySelectorAll('img'))
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.src);

      const input = document.querySelector('.spector-light-surface input[type="text"]');
      const inputStyle = input ? window.getComputedStyle(input) : null;

      const selectCount = document.querySelectorAll('select').length;
      const firstProviderLink = Array.from(document.querySelectorAll('a[href^="/proveedores/"]'))
        .map((a) => a.getAttribute('href') || '')
        .find((href) => href && !href.includes('/dashboard') && href.split('/').length === 3);

      return {
        hasPlusJakarta: fontsLoaded.some((f) => /Plus Jakarta Sans/i.test(f)),
        hasFragmentMono: fontsLoaded.some((f) => /Fragment Mono/i.test(f)),
        hasProveedorHomologado: /proveedor homologado/i.test(bodyText),
        hasEzkertza: /ezkertza/i.test(bodyText),
        hasCentralita: /\+34\s*693\s*693\s*048/.test(bodyText),
        hasMoreLabs: /MORE LABS/i.test(bodyText),
        brokenImgsCount: brokenImgs.length,
        selectCount,
        firstProviderLink: firstProviderLink || null,
        inputBg: inputStyle?.backgroundColor || null,
        inputColor: inputStyle?.color || null,
      };
    });

    if (t.name === 'proveedores' && data.firstProviderLink && !firstProviderSlugHref) {
      firstProviderSlugHref = data.firstProviderLink;
    }

    const pngPath = path.join(OUT_DIR, `${t.name}-${vp.label}.png`);
    await page.screenshot({ path: pngPath, fullPage: false });

    page.off('console', onConsole);
    report.push({
      route: t.path,
      viewport: vp.label,
      status: resp?.status() || 0,
      consoleErrorsCount: consoleErrors.length,
      consoleErrors,
      pngPath,
      ...data,
    });
  }

  // Probe one real /proveedores/[slug] card
  if (firstProviderSlugHref) {
    const consoleErrors = [];
    const onConsole = (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    };
    page.on('console', onConsole);

    const resp = await page.goto(`${BASE_URL}${firstProviderSlugHref}`, { waitUntil: 'networkidle', timeout: 45000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await page.waitForTimeout(700);

    const data = await page.evaluate(() => {
      const bodyText = document.body?.innerText || '';
      const brokenImgs = Array.from(document.querySelectorAll('img'))
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.src);
      return {
        hasProveedorHomologado: /proveedor homologado/i.test(bodyText),
        hasEzkertza: /ezkertza/i.test(bodyText),
        hasCentralita: /\+34\s*693\s*693\s*048/.test(bodyText),
        hasPresupuestoLink: Boolean(document.querySelector('a[href^="/presupuesto"]')),
        brokenImgsCount: brokenImgs.length,
      };
    });

    const pngPath = path.join(OUT_DIR, `proveedor_slug-${vp.label}.png`);
    await page.screenshot({ path: pngPath, fullPage: false });
    page.off('console', onConsole);

    report.push({
      route: firstProviderSlugHref,
      viewport: vp.label,
      status: resp?.status() || 0,
      consoleErrorsCount: consoleErrors.length,
      consoleErrors,
      pngPath,
      ...data,
    });
  }

  await context.close();
}

await browser.close();

fs.writeFileSync(path.join(OUT_DIR, 'parity-report.json'), JSON.stringify({ firstProviderSlugHref, report }, null, 2));
console.log(JSON.stringify({ firstProviderSlugHref, report }, null, 2));

for (const entry of report) {
  assert.equal(entry.status, 200, `Expected 200 on ${entry.route}`);
  assert.equal(entry.hasProveedorHomologado, false, `Proveedor Homologado leaked on ${entry.route}`);
  assert.equal(entry.hasEzkertza, false, `Ezkertza leaked on ${entry.route}`);
  assert.equal(entry.brokenImgsCount, 0, `Broken imgs on ${entry.route}`);
  assert.equal(entry.consoleErrorsCount, 0, `Console errors on ${entry.route}: ${entry.consoleErrors.join('; ')}`);
  if (entry.route === '/contacto') {
    assert.equal(entry.inputBg, 'rgba(0, 0, 0, 0)', '/contacto input background must be transparent');
    assert.equal(entry.inputColor, 'rgb(38, 42, 45)', '/contacto input color must be #262A2D');
  }
  if (entry.route === '/proveedores') {
    assert.ok(entry.selectCount >= 3, '/proveedores must retain 3 filter selects');
  }
  if (entry.route === firstProviderSlugHref) {
    assert.equal(entry.hasCentralita, true, `${entry.route} must show +34 693 693 048`);
    assert.equal(entry.hasPresupuestoLink, true, `${entry.route} must link to /presupuesto`);
  }
  if (entry.route === '/lab/por-que-falla-la-coordinacion-musical-en-bodas') {
    assert.equal(entry.hasMoreLabs, true, 'Lab article must render MORE LABS');
  }
}

console.log('PARITY_3B_ASSERTIONS=PASS');
