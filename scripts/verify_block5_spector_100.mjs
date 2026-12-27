import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3007';
const CHROME_PATH =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT_DIR = 'D:\\tmp\\spector-block5';

fs.mkdirSync(OUT_DIR, { recursive: true });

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

const ROUTES = [
  '/',
  '/proveedores',
  '/presupuesto',
  '/reservar/solista',
  '/bodas',
  '/artistas',
  '/empresarios',
  '/mi-evento',
  '/b2g',
  '/vimume',
];

async function installClsObserver(page) {
  await page.addInitScript(() => {
    window.__earCls = 0;
    try {
      const po = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) {
            window.__earCls += entry.value || 0;
          }
        }
      });
      po.observe({ type: 'layout-shift', buffered: true });
    } catch {
      // ignore if unsupported
    }
  });
}

(async () => {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const consoleErrors = [];

  try {
    // ── DESKTOP 1440x900 ──
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await installClsObserver(page);
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        const loc = msg.location()?.url || '';
        if (text.includes('favicon')) return;
        consoleErrors.push(`${text} @ ${loc}`);
      }
    });

    let realProviderHref = null;

    for (const route of ROUTES) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(350);

      if (route === '/') {
        await page.screenshot({ path: path.join(OUT_DIR, 'home-top.png'), fullPage: false });
      }
      if (route === '/b2g') {
        await page.screenshot({ path: path.join(OUT_DIR, 'b2g-top.png'), fullPage: false });
      }
      if (route === '/vimume') {
        await page.screenshot({ path: path.join(OUT_DIR, 'vimume-top.png'), fullPage: false });
      }

      if (route === '/proveedores') {
        const href = await page
          .locator('[data-provider-card="true"] a[href^="/proveedores/"]')
          .first()
          .getAttribute('href');
        if (href) realProviderHref = href;
      }

      // Trigger scroll reveals
      const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y <= scrollHeight; y += 700) {
        await page.evaluate((pos) => window.scrollTo(0, pos), y);
        await page.waitForTimeout(120);
      }
      await page.waitForTimeout(300);

      if (route === '/') {
        await page.screenshot({ path: path.join(OUT_DIR, 'home-scroll.png'), fullPage: false });
      }
      if (route === '/bodas') {
        await page.screenshot({ path: path.join(OUT_DIR, 'bodas-scroll.png'), fullPage: false });
      }
      if (route === '/presupuesto') {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(OUT_DIR, 'presupuesto-sticky.png'), fullPage: false });
      }

      const metrics = await page.evaluate(() => {
        const loadedFonts = [...document.fonts]
          .filter((f) => f.status === 'loaded')
          .map((f) => f.family);
        const bodyText = document.body.innerText || '';
        const brokenImgs = [...document.querySelectorAll('img')].filter(
          (img) => img.complete && img.naturalWidth === 0 && !img.getAttribute('src')?.startsWith('data:')
        ).length;
        const hasSpectorCart = Boolean(
          document.querySelector('[data-testid="spector-cart-trigger"]')
        );
        const revealedCount = document.querySelectorAll('[data-spector-revealed="true"]').length;
        const stickyEls = [...document.querySelectorAll('[data-spector-sticky="true"]')].map(
          (el) => getComputedStyle(el).position
        );
        const hasProvHomologado = /Proveedor Homologado/i.test(bodyText);
        const hasEzkertza = /Ezkertza/i.test(bodyText);
        const hasBridalWords = /\bbodas?\b|\bnupcial\b|\bnovios\b/i.test(bodyText);
        return {
          cls: Number(window.__earCls || 0),
          loadedFonts: [...new Set(loadedFonts)],
          brokenImgs,
          hasSpectorCart,
          revealedCount,
          stickyEls,
          hasProvHomologado,
          hasEzkertza,
          hasBridalWords,
        };
      });

      const hasPlusJakarta = metrics.loadedFonts.some((f) => /plus jakarta/i.test(f));
      const hasFragmentMono = metrics.loadedFonts.some((f) => /fragment mono/i.test(f));

      assert(
        `Desktop ${route} fonts (Plus Jakarta + Fragment Mono)`,
        hasPlusJakarta && hasFragmentMono,
        metrics.loadedFonts.join(', ')
      );
      assert(`Desktop ${route} "Tu Evento (N)" in SpectorNavbar`, metrics.hasSpectorCart);
      assert(`Desktop ${route} CLS <= 0.05`, metrics.cls <= 0.05, `cls=${metrics.cls.toFixed(4)}`);
      assert(`Desktop ${route} brokenImgs === 0`, metrics.brokenImgs === 0, `broken=${metrics.brokenImgs}`);
      assert(`Desktop ${route} no "Proveedor Homologado"`, !metrics.hasProvHomologado);
      assert(`Desktop ${route} Ezkertza === 0`, !metrics.hasEzkertza);

      if (route === '/presupuesto') {
        assert(
          `Desktop /presupuesto position:sticky active`,
          metrics.stickyEls.includes('sticky'),
          JSON.stringify(metrics.stickyEls)
        );
      }
      if (route === '/bodas' || route === '/empresarios' || route === '/artistas' || route === '/b2g') {
        assert(
          `Desktop ${route} scroll-reveals activated`,
          metrics.revealedCount >= 1,
          `revealed=${metrics.revealedCount}`
        );
      }
      if (route === '/b2g' || route === '/vimume') {
        assert(
          `Desktop ${route} zero bridal mentions`,
          !metrics.hasBridalWords,
          metrics.hasBridalWords ? 'BRIDAL_WORD_FOUND' : 'clean'
        );
      }
    }

    // Visit real provider detail slug & check sticky + open CartDrawer
    if (realProviderHref) {
      await page.goto(`${BASE_URL}${realProviderHref}`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT_DIR, 'proveedores-slug-sticky.png'), fullPage: false });
      const slugCheck = await page.evaluate(() => ({
        stickyEls: [...document.querySelectorAll('[data-spector-sticky="true"]')].map(
          (el) => getComputedStyle(el).position
        ),
        hasAddBtn: Boolean(document.querySelector('[data-testid="provider-detail-add-to-event"]')),
      }));
      assert(
        `Desktop ${realProviderHref} sticky panel active`,
        slugCheck.stickyEls.includes('sticky') && slugCheck.hasAddBtn,
        JSON.stringify(slugCheck)
      );
      await page.locator('[data-testid="spector-cart-trigger"]').click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT_DIR, 'cart-drawer.png'), fullPage: false });
      const drawerVisible = await page.locator('[role="dialog"][aria-labelledby="cart-title"]').isVisible();
      assert('Desktop SovereignCartDrawer opens from SpectorNavbar', drawerVisible);
    } else {
      assert('Found real provider detail href on /proveedores', false);
    }

    await ctx.close();

    // ── MOBILE 390x844 ──
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mCtx.newPage();
    mPage.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        const loc = msg.location()?.url || '';
        if (text.includes('favicon')) return;
        consoleErrors.push(`[MOBILE] ${text} @ ${loc}`);
      }
    });

    for (const route of ['/', '/proveedores', '/presupuesto', '/bodas', '/b2g', '/vimume']) {
      await mPage.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 30000 });
      await mPage.waitForTimeout(250);
      if (route === '/') {
        await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-home.png'), fullPage: false });
      }
      const overflow = await mPage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      assert(
        `Mobile 390x844 ${route} zero horizontal overflow`,
        !overflow,
        `overflow=${overflow}`
      );
    }

    await mCtx.close();

    assert(
      'Zero console errors (no 401 on /presupuesto, no ERR_SSL_PROTOCOL_ERROR on /proveedores)',
      consoleErrors.length === 0,
      consoleErrors.join(' | ')
    );
  } finally {
    await browser.close();
  }

  console.log('\n════════════════════════════════════════════════════════════');
  console.log(`BLOQUE 5 VERIFICATION SUMMARY: ${results.length - failed}/${results.length} PASS (FAIL=${failed})`);
  console.log(`SCREENSHOTS: ${OUT_DIR}`);
  console.log('════════════════════════════════════════════════════════════');
  process.exit(failed === 0 ? 0 : 1);
})();
