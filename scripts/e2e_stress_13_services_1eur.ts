/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * E2E STRESS & RESCUE VERIFIER · 13 SERVICIOS A 1 € & MOBILE ANTI-HORROR (P0)
 * ═══════════════════════════════════════════════════════════════════════════════
 * Verifica:
 *   1. Aritmética Zero-Float: 13 servicios × 100 céntimos = 1300 céntimos (13,00 €).
 *   2. Contrato API real POST /api/payments/checkout -> HTTP 201 (cero 400/500 en payloads válidos).
 *   3. Playwright headless móvil (iPhone SE 375x667 + iPhone 14 390x844):
 *      - Cero Botón Astra y cero SmartSovereignDock visible en móvil.
 *      - Footer sin overflow horizontal (scrollWidth <= innerWidth), fuentes >= 12px / 14px,
 *        tap targets >= 44x44 px y cero enlaces inertes (`href="#"` o `href=""`).
 *      - Flujo `/` -> `/cotizador?stressServices=13`:
 *        apertura de CartDrawer, scroll MRAH con 13 items x 1,00 €, total 13,00 €,
 *        CTA "Proceder al Pago · 13,00 €" sin solapamiento (`elementFromPoint`) y
 *        respuesta HTTP 201 real del navegador.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import assert from 'node:assert/strict';
import net from 'node:net';
import { spawn, type ChildProcess } from 'node:child_process';
import { chromium, type Browser, type Page } from 'playwright';
import { NextRequest } from 'next/server';
import {
  computeCartDrawerTotals,
  computeMultiServiceTotalsCents,
  type CartExtraServiceItem,
} from '../src/components/checkout/CartDrawer';
import { POST as checkoutPost } from '../src/app/api/payments/checkout/route';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3007';
const URL_OBJ = new URL(BASE_URL);
const PORT = Number(URL_OBJ.port || 3007);
const HOST = URL_OBJ.hostname || 'localhost';

const VIEWPORTS = [
  { name: 'iPhone SE', width: 375, height: 667 },
  { name: 'iPhone 14', width: 390, height: 844 },
] as const;

async function isPortOpen(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function waitForHttpReady(url: string, timeoutMs = 120_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const ac = new AbortController();
      const t = setTimeout(() => ac.abort(), 5000);
      const res = await fetch(`${url}/`, { redirect: 'manual', signal: ac.signal });
      clearTimeout(t);
      if (res.status >= 200 && res.status < 400) {
        return;
      }
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Servidor no respondió HTTP 200 en ${url}/ tras ${timeoutMs} ms`);
}

async function launchBrowser(): Promise<Browser> {
  for (const channel of ['chrome', 'msedge'] as const) {
    try {
      return await chromium.launch({ headless: true, channel });
    } catch {
      // Try next browser channel
    }
  }
  return chromium.launch({ headless: true });
}

async function runUnitAndApiContracts(): Promise<void> {
  const items13: CartExtraServiceItem[] = Array.from({ length: 13 }, (_, idx) => ({
    id: `svc-${idx + 1}`,
    label: `Servicio Modular #${idx + 1}`,
    priceCents: 100,
  }));

  const multiCents = computeMultiServiceTotalsCents(items13);
  assert.equal(multiCents, 1300, '13 servicios x 100 céntimos deben sumar exactamente 1300 céntimos');

  const stressTotals = computeCartDrawerTotals(0, [], false, multiCents);
  assert.equal(stressTotals.totalCents, 1300);
  assert.equal(stressTotals.chargeNowCents, 1300);
  assert.equal(stressTotals.remainingBalanceCents, 0);

  // Sutura comercial 50% Edwin & 100 € terceros intacta
  const edwinTotals = computeCartDrawerTotals(35000, [], true, 0);
  assert.equal(edwinTotals.chargeNowCents, 17500);
  const thirdPartyTotals = computeCartDrawerTotals(45000, [], false, 0);
  assert.equal(thirdPartyTotals.chargeNowCents, 10000);

  // Contrato API directo HTTP 201 (payload estándar y payload rápido CartDrawer)
  const reqFull = new NextRequest(`${BASE_URL}/api/payments/checkout`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      orderId: 'ear_stress_13x1eur',
      amount: 13,
      currency: 'EUR',
      customerEmail: 'reservas@productoraear.com',
      metadata: {
        servicesCount: '13',
        totalCents: '1300',
      },
    }),
  });
  const resFull = await checkoutPost(reqFull);
  assert.equal(resFull.status, 201, 'POST /api/payments/checkout (completo) debe devolver HTTP 201');
  const bodyFull = (await resFull.json()) as { ok: boolean; session: { amount: number } };
  assert.equal(bodyFull.ok, true);
  assert.equal(bodyFull.session.amount, 13);

  const reqCompact = new NextRequest(`${BASE_URL}/api/payments/checkout`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      amount: 13,
      concept: 'Stress Test 13 servicios x 1,00 EUR',
      metadata: { count: 13, isStress: true },
    }),
  });
  const resCompact = await checkoutPost(reqCompact);
  assert.equal(resCompact.status, 201, 'POST /api/payments/checkout (compacto) debe devolver HTTP 201');

  const reqBadAmount = new NextRequest(`${BASE_URL}/api/payments/checkout`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ orderId: 'bad', amount: 0, currency: 'EUR', customerEmail: 'a@b.es' }),
  });
  const resBad = await checkoutPost(reqBadAmount);
  assert.equal(resBad.status, 422, 'Monto <= 0 debe seguir devolviendo HTTP 422');

  console.log('[OK] Contratos aritméticos (13 x 100 = 1300 céntimos) y API HTTP 201 verificados.');
}

async function auditFooterAndLinks(page: Page, label: string): Promise<void> {
  const report = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const footers = Array.from(document.querySelectorAll('footer'));
    const footerOverflow = footers.some((footer) => footer.scrollWidth > window.innerWidth + 1);

    const tinyTexts: string[] = [];
    const smallTargets: string[] = [];
    const inertLinks: string[] = [];

    footers.forEach((footer) => {
      const textEls = footer.querySelectorAll('a, p, span, div, h3, h4, li');
      textEls.forEach((el) => {
        if (el.children.length === 0 && (el.textContent || '').trim().length > 0) {
          const fs = Number.parseFloat(getComputedStyle(el).fontSize || '16');
          if (fs < 12) {
            tinyTexts.push(`${el.tagName}:${fs}px("${(el.textContent || '').trim().slice(0, 24)}")`);
          }
        }
      });

      footer.querySelectorAll('a, button').forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
        const text = (el.getAttribute('aria-label') || el.textContent || '').trim();
        if (rect.width < 43.5 || rect.height < 43.5) {
          smallTargets.push(`${text.slice(0, 25)}(${Math.round(rect.width)}x${Math.round(rect.height)})`);
        }
      });
    });

    document.querySelectorAll('nav a, footer a').forEach((el) => {
      const href = (el.getAttribute('href') || '').trim();
      if (href === '' || href === '#') {
        inertLinks.push((el.textContent || el.getAttribute('aria-label') || 'link').trim());
      }
    });

    const astraMatches = Array.from(document.querySelectorAll('button, a')).filter((el) => {
      const txt = `${el.textContent || ''} ${el.getAttribute('aria-label') || ''}`;
      return /\bastra\b|oráculo astra/i.test(txt);
    }).length;

    const smartDockVisible = Array.from(
      document.querySelectorAll('[data-testid="smart-sovereign-dock"]'),
    ).filter((el) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.height > 0;
    }).length;

    return {
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      docOverflow,
      footerPresent: footers.length > 0,
      footerOverflow,
      tinyTexts,
      smallTargets,
      inertLinks,
      astraMatches,
      smartDockVisible,
    };
  });

  assert.equal(
    report.docOverflow,
    false,
    `[${label}] Overflow horizontal del documento: scrollWidth=${report.scrollWidth} > innerWidth=${report.innerWidth}`,
  );
  assert.equal(report.footerOverflow, false, `[${label}] Footer desborda horizontalmente`);
  assert.deepEqual(report.tinyTexts, [], `[${label}] Textos < 12px detectados en footer`);
  assert.deepEqual(report.smallTargets, [], `[${label}] Tap targets < 44x44px en footer`);
  assert.deepEqual(report.inertLinks, [], `[${label}] Enlaces inertes (# o vacío) detectados`);
  assert.equal(report.astraMatches, 0, `[${label}] Botón Astra sigue presente en DOM móvil`);
  assert.equal(report.smartDockVisible, 0, `[${label}] SmartSovereignDock visible en móvil`);
}

async function runMobileBrowserSuite(): Promise<void> {
  const alreadyUp = await isPortOpen(HOST, PORT);
  let serverProc: ChildProcess | null = null;

  if (!alreadyUp) {
    console.log(`[INFO] Iniciando servidor Next en ${BASE_URL}...`);
    const isWin = process.platform === 'win32';
    serverProc = spawn(
      process.execPath,
      ['./node_modules/next/dist/bin/next', 'dev', '-p', String(PORT)],
      {
        cwd: process.cwd(),
        stdio: 'ignore',
        detached: !isWin,
        env: { ...process.env, PORT: String(PORT) },
      },
    );
    await waitForHttpReady(BASE_URL, 90_000);
  } else {
    await waitForHttpReady(BASE_URL, 20_000);
  }

  const browser = await launchBrowser();
  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();

      // 1. Portada `/` -> auditoría anti-Astra y zero-overflow
      await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(800);
      await auditFooterAndLinks(page, `${vp.name} /`);

      // 2. Superficie con SovereignFooter completo (`/eventos`)
      await page.goto(`${BASE_URL}/eventos`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(600);
      await auditFooterAndLinks(page, `${vp.name} /eventos`);

      // 3. Flujo /cotizador con 13 servicios x 1,00 € = 13,00 €
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(`${BASE_URL}/cotizador?stressServices=13`, {
        waitUntil: 'networkidle',
      });
      const blockBtn = page.getByTestId('cotizador-mobile-block-date');
      await blockBtn.waitFor({ state: 'visible', timeout: 20_000 });
      await auditFooterAndLinks(page, `${vp.name} /cotizador`);

      // Verificar que no queda montado SovereignMobileHUD sobre MultiPricer Sticky HUD
      const mobileHudCount = await page
        .locator('nav[aria-label="Navegación móvil unificada"]')
        .count();
      assert.equal(
        mobileHudCount,
        0,
        `[${vp.name}] SovereignMobileHUD no debe renderizarse sobre /cotizador`,
      );

      // Verificar que sólo hay <= 2 regiones fijas en la mitad inferior y abrir CartDrawer
      const drawer = page.getByTestId('cotizador-cart-drawer');
      await blockBtn.click();
      try {
        await drawer.waitFor({ state: 'visible', timeout: 8_000 });
      } catch {
        // Si la hidratación estaba terminando en dev mode tras la primera navegación, reintentar tras pause breve
        await page.waitForTimeout(1000);
        await blockBtn.click();
        await drawer.waitFor({ state: 'visible', timeout: 12_000 });
      }
      assert.deepEqual(pageErrors, [], `[${vp.name}] Errores runtime JS en /cotizador`);

      const itemCount = await drawer.locator('[data-testid^="cart-extra-item-"]').count();
      assert.equal(itemCount, 13, `[${vp.name}] El CartDrawer debe renderizar exactamente 13 items`);

      const totalText = await page.getByTestId('cart-drawer-total').innerText();
      assert.ok(
        totalText.includes('13,00'),
        `[${vp.name}] Total esperado 13,00 €, obtenido: ${totalText}`,
      );

      // Scroll hasta el último item (#13) y verificar CTA sin obstrucciones
      await page.getByTestId('cart-extra-item-13').scrollIntoViewIfNeeded();
      const cta = page.getByTestId('cart-drawer-stripe-cta');
      await cta.waitFor({ state: 'visible' });
      const ctaText = await cta.innerText();
      assert.ok(
        ctaText.includes('13,00'),
        `[${vp.name}] CTA debe reflejar 13,00 €, texto: ${ctaText}`,
      );

      const ctaBox = await cta.boundingBox();
      assert.ok(ctaBox && ctaBox.height >= 44, `[${vp.name}] Altura de CTA insuficiente`);
      assert.ok(
        ctaBox && ctaBox.y >= 0 && ctaBox.y + ctaBox.height <= vp.height + 1,
        `[${vp.name}] CTA fuera de viewport vertical: ${JSON.stringify(ctaBox)}`,
      );

      const hitTag = await page.evaluate(
        ({ x, y }) => {
          const hit = document.elementFromPoint(x, y);
          return Boolean(hit?.closest('[data-testid="cart-drawer-stripe-cta"]'));
        },
        { x: ctaBox!.x + ctaBox!.width / 2, y: ctaBox!.y + ctaBox!.height / 2 },
      );
      assert.equal(
        hitTag,
        true,
        `[${vp.name}] Elemento superpuesto obstruye el CTA Proceder al Pago`,
      );

      // Disparo real contra POST /api/payments/checkout y aserción HTTP 201
      const [checkoutResponse] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes('/api/payments/checkout') &&
            res.request().method() === 'POST',
          { timeout: 15_000 },
        ),
        cta.click(),
      ]);

      assert.equal(
        checkoutResponse.status(),
        201,
        `[${vp.name}] POST /api/payments/checkout devolvió ${checkoutResponse.status()} en lugar de 201`,
      );

      const feedbackStatus = await page
        .getByTestId('cart-drawer-feedback')
        .getAttribute('data-checkout-status');
      assert.equal(feedbackStatus, '201');

      await context.close();
      console.log(`[OK] ${vp.name} (${vp.width}x${vp.height}): 13x1 EUR CartDrawer + 0 Astra + 0 Overflow + HTTP 201.`);
    }
  } finally {
    await browser.close();
    if (serverProc && serverProc.pid) {
      try {
        if (process.platform === 'win32') {
          spawn('taskkill', ['/pid', String(serverProc.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          process.kill(-serverProc.pid);
        }
      } catch {
        // Ignore cleanup failure
      }
    }
  }
}

async function main(): Promise<void> {
  await runUnitAndApiContracts();
  await runMobileBrowserSuite();
  console.log('\nPASS: Estres 13x1 EUR CartDrawer, auditoria movil y HTTP 201 verificados con Exit Code 0.');
}

main().catch((err) => {
  console.error('\nFAIL:', err);
  process.exit(1);
});
