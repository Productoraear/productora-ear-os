import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3007';
const CHROME_PATH =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT_DIR = 'D:\\tmp\\spector-block5b';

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
      if (route === '/bodas') {
        await page.screenshot({ path: path.join(OUT_DIR, 'bodas-top.png'), fullPage: false });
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
      await page.waitForTimeout(350);

      if (route === '/') {
        await page.screenshot({ path: path.join(OUT_DIR, 'home-scroll.png'), fullPage: false });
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
        const brokenList = [...document.querySelectorAll('img')]
          .filter((img) => img.complete && img.naturalWidth === 0 && !img.getAttribute('src')?.startsWith('data:'))
          .map((img) => img.getAttribute('src') || 'empty');
        const navCount = document.querySelectorAll('header, [data-spector-navbar="true"]').length;
        const footerCount = document.querySelectorAll('footer').length;
        const hasCanvas = Boolean(document.querySelector('canvas[data-spector-ambient-canvas="true"]'));
        const videoCount = document.querySelectorAll('video[data-spector-hero-video="true"], video[src="/HERO.mp4"]').length;
        const hasSpectorCart = Boolean(document.querySelector('[data-testid="spector-cart-trigger"]'));
        const headerEl = document.querySelector('header');
        const headerText = headerEl ? headerEl.innerText || '' : '';
        const headerHrefs = headerEl
          ? [...headerEl.querySelectorAll('a')].map((a) => a.getAttribute('href') || '')
          : [];
        const hasMaitreLabel = /Ma[îi]tre de sala/i.test(bodyText);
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
          brokenList,
          navCount,
          footerCount,
          hasCanvas,
          videoCount,
          hasSpectorCart,
          headerText,
          headerHrefs,
          hasMaitreLabel,
          revealedCount,
          stickyEls,
          hasProvHomologado,
          hasEzkertza,
          hasBridalWords,
        };
      });

      const hasPlusJakarta = metrics.loadedFonts.some((f) => /plus jakarta/i.test(f));
      const hasFragmentMono = metrics.loadedFonts.some((f) => /fragment mono/i.test(f));

      assert(`Desktop ${route} single navbar (=== 1)`, metrics.navCount === 1, `navCount=${metrics.navCount}`);
      assert(`Desktop ${route} single footer (=== 1)`, metrics.footerCount === 1, `footerCount=${metrics.footerCount}`);
      assert(
        `Desktop ${route} fonts (Plus Jakarta + Fragment Mono)`,
        hasPlusJakarta && hasFragmentMono,
        metrics.loadedFonts.join(', ')
      );
      assert(`Desktop ${route} "Tu Evento (N)" in navbar`, metrics.hasSpectorCart);
      assert(
        `Desktop ${route} CLS budget`,
        route === '/presupuesto' ? metrics.cls <= 0.03 : metrics.cls <= 0.05,
        `cls=${metrics.cls.toFixed(4)}`
      );
      assert(
        `Desktop ${route} brokenImgs === 0`,
        metrics.brokenList.length === 0,
        metrics.brokenList.length > 0 ? metrics.brokenList.join(', ') : 'broken=0'
      );
      assert(`Desktop ${route} no "Proveedor Homologado"`, !metrics.hasProvHomologado);
      assert(`Desktop ${route} no "Maître de sala"`, !metrics.hasMaitreLabel);
      // Decisions #16 & #21 allow Ezkertza inside Home 3D carousel and /proveedores catalog.
      if (!['/', '/proveedores'].includes(route)) {
        assert(`Desktop ${route} Ezkertza === 0`, !metrics.hasEzkertza);
      }

      if (route === '/') {
        const expectedNav = ['/proveedores', '/vimume', '/nosotros', '/presupuesto', '/contacto'];
        const hasExactLinks = expectedNav.every((href) => metrics.headerHrefs.includes(href));
        const hasNoStar = !metrics.headerText.includes('*');
        assert(
          'Desktop / navbar EAR identity (no *, exact 5 links)',
          hasExactLinks && hasNoStar,
          `noStar=${hasNoStar} hrefs=${metrics.headerHrefs.join(',')}`
        );
      }

      if (['/', '/bodas', '/artistas', '/empresarios'].includes(route)) {
        assert(
          `Desktop ${route} ambient <canvas> active & HERO.mp4 removed`,
          metrics.hasCanvas && metrics.videoCount === 0,
          `canvas=${metrics.hasCanvas} videoCount=${metrics.videoCount}`
        );
      }
      if (route === '/presupuesto') {
        assert(
          `Desktop /presupuesto position:sticky active`,
          metrics.stickyEls.includes('sticky'),
          JSON.stringify(metrics.stickyEls)
        );
      }
      if (route === '/bodas' || route === '/empresarios' || route === '/artistas' || route === '/b2g' || route === '/') {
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
        navCount: document.querySelectorAll('header, [data-spector-navbar="true"]').length,
        footerCount: document.querySelectorAll('footer').length,
        stickyEls: [...document.querySelectorAll('[data-spector-sticky="true"]')].map(
          (el) => getComputedStyle(el).position
        ),
        hasAddBtn: Boolean(document.querySelector('[data-testid="provider-detail-add-to-event"]')),
      }));
      assert(
        `Desktop ${realProviderHref} single nav/footer + sticky active`,
        slugCheck.navCount === 1 && slugCheck.footerCount === 1 && slugCheck.stickyEls.includes('sticky') && slugCheck.hasAddBtn,
        JSON.stringify(slugCheck)
      );
      await page.locator('[data-testid="spector-cart-trigger"]').click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT_DIR, 'cart-drawer.png'), fullPage: false });
      const drawerVisible = await page.locator('[role="dialog"][aria-labelledby="cart-title"]').isVisible();
      assert('Desktop SovereignCartDrawer opens from navbar', drawerVisible);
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
        await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-home-390.png'), fullPage: false });
        const cookieCheck = await mPage.evaluate(() => {
          const banner = document.querySelector('[data-testid="rgpd-cookie-banner"]');
          const chatBtn = document.querySelector('#concierge-trigger-button');
          const h1 = document.querySelector('h1');
          const bannerRect = banner ? banner.getBoundingClientRect() : null;
          const h1Rect = h1 ? h1.getBoundingClientRect() : null;
          const chatVisible = chatBtn ? getComputedStyle(chatBtn).display !== 'none' : false;
          const bottomNavCount = document.querySelectorAll('nav[aria-label="Navegación móvil unificada"]').length;
          return {
            bannerVisible: Boolean(bannerRect && bannerRect.height > 0),
            bannerHeight: bannerRect ? Math.round(bannerRect.height) : 0,
            bannerClearsH1: bannerRect && h1Rect ? bannerRect.top >= h1Rect.bottom : true,
            chatHiddenBeforeCookies: !chatVisible,
            bottomNavCount,
          };
        });
        assert(
          'Mobile 390x844 / no fixed bottom dock, compact cookie banner & chat hidden before decision',
          cookieCheck.bottomNavCount === 0 && cookieCheck.bannerVisible && cookieCheck.bannerClearsH1 && cookieCheck.chatHiddenBeforeCookies,
          JSON.stringify(cookieCheck)
        );
        const acceptBtn = mPage.locator('[data-testid="rgpd-cookie-banner"] button:has-text("Aceptar")');
        if (await acceptBtn.isVisible()) {
          await acceptBtn.click();
          await mPage.waitForTimeout(250);
        }
        await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-home-390-after-cookies.png'), fullPage: false });
        const chatVisibleAfter = await mPage.evaluate(() => {
          const chatBtn = document.querySelector('#concierge-trigger-button');
          return chatBtn ? getComputedStyle(chatBtn).display !== 'none' : false;
        });
        assert('Mobile 390x844 / Asesor EAR trigger appears after cookie decision', chatVisibleAfter);
      }
      if (route === '/proveedores') {
        await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-proveedores-390.png'), fullPage: false });
      }
      const mMetrics = await mPage.evaluate(() => {
        const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
        const navCount = document.querySelectorAll('header, [data-spector-navbar="true"]').length;
        const bottomNavCount = document.querySelectorAll('nav[aria-label="Navegación móvil unificada"]').length;
        const cartEl = document.querySelector('[data-testid="cart-trigger-mobile"]');
        const menuEl = document.querySelector('button[aria-label="Abrir menú de navegación"]');
        const cartRect = cartEl ? cartEl.getBoundingClientRect() : null;
        const menuRect = menuEl ? menuEl.getBoundingClientRect() : null;
        return {
          overflow,
          navCount,
          bottomNavCount,
          cartRight: cartRect ? Math.round(cartRect.right) : 999,
          menuRight: menuRect ? Math.round(menuRect.right) : 999,
        };
      });
      assert(
        `Mobile 390x844 ${route} zero overflow, no bottom dock & controls inside 390px`,
        !mMetrics.overflow && mMetrics.navCount === 1 && mMetrics.bottomNavCount === 0 && mMetrics.cartRight <= 390 && mMetrics.menuRight <= 390,
        JSON.stringify(mMetrics)
      );
    }

    await mCtx.close();

    assert(
      'Zero console errors across all desktop & mobile routes',
      consoleErrors.length === 0,
      consoleErrors.join(' | ')
    );
  } finally {
    await browser.close();
  }

  console.log('\n════════════════════════════════════════════════════════════');
  console.log(`BLOQUE 5B VERIFICATION SUMMARY: ${results.length - failed}/${results.length} PASS (FAIL=${failed})`);
  console.log(`SCREENSHOTS: ${OUT_DIR}`);
  console.log('════════════════════════════════════════════════════════════');
  process.exit(failed === 0 ? 0 : 1);
})();
