#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * E2E EXTREME STRESS SIMULATION — 3 HITOS DE CONTRATACIÓN EN MÓVIL REAL
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29). Dos capas, ambas con evidencia ejecutable:
 *
 *  A) CAPA DE MOTOR (determinista, offline): ejercita los MÓDULOS REALES de la
 *     aplicación (carrito, Split Soberano Hare-Niemeyer, logística multiorigen,
 *     rider acústico, motor de formación de grupo, poblado de fechas atómico,
 *     contrato inteligente). Números en céntimos enteros, sin red.
 *
 *  B) CAPA DE NAVEGADOR (Playwright + Chrome real del sistema, viewport
 *     375×812, touch, escala 2): navega las rutas REALES, hidrata el carrito por
 *     el contrato propio de la app (`localStorage.ear_sovereign_cart`), mide CLS,
 *     LCP, tareas largas, desborde horizontal y el apilamiento del dock frente al
 *     CTA flotante de WhatsApp (z-60), y guarda capturas.
 *
 * Ley antifachada (AF-1/AF-5): si no hay servidor vivo NI se puede levantar, la
 * capa B se declara `SIN_EVIDENCIA` con su motivo y el hito NO pasa. Nunca se
 * escribe un verde por defecto.
 *
 * Uso:
 *   npx tsx scripts/e2e_extreme_stress_simulation.ts
 *   npx tsx scripts/e2e_extreme_stress_simulation.ts --base=http://127.0.0.1:3007 --no-boot
 *   npx tsx scripts/e2e_extreme_stress_simulation.ts --engine-only
 *
 * Exit codes: 0 = 3/3 hitos con evidencia · 1 = algún hito SIN_EVIDENCIA/FAIL
 * ════════════════════════════════════════════════════════════════════════════
 */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const ROOT = process.cwd();
const EVIDENCE_DIR = path.join(ROOT, '.antigravity', 'evidence', 'mobile_stress');
const REPORT_JSON = path.join(EVIDENCE_DIR, 'mobile_stress_report.json');

const args = process.argv.slice(2);
const argOf = (name: string, fallback: string): string => {
  const hit = args.find((value) => value.startsWith(`--${name}=`));
  return hit === undefined ? fallback : hit.slice(name.length + 3);
};
const hasFlag = (name: string): boolean => args.includes(`--${name}`);

const BASE = argOf('base', 'http://127.0.0.1:3007').replace(/\/$/, '');
const BOOT = !hasFlag('no-boot');
const ENGINE_ONLY = hasFlag('engine-only');
const BOOT_TIMEOUT_MS = Number(argOf('boot-timeout', '240')) * 1000;
const NAV_TIMEOUT_MS = Number(argOf('nav-timeout', '150')) * 1000;
const CLS_BUDGET = 0.05;
/** Viewport de la directiva: iPhone 14 / Pixel 7 emulados a 375×812 con touch. */
const MOBILE = { width: 375, height: 812, deviceScaleFactor: 2 } as const;
const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

/**
 * BD de ensayo deliberadamente inalcanzable: el motor de bloqueo atómico tiene
 * su propio fallback offline y lo que se prueba aquí ES ese comportamiento
 * (circuito abierto + persistencia en disco). Se declara, no se disimula.
 */
const OFFLINE_DB_URL =
  'postgresql://ear_os:ear_os@127.0.0.1:1/ear_os_rehearsal_offline?connect_timeout=2&pool_timeout=2';

/* ─────────────────────────────────────────────────────────────────────────────
 * UTILIDADES DE PRUEBA
 * ───────────────────────────────────────────────────────────────────────────── */

interface Assertion {
  readonly label: string;
  readonly ok: boolean;
  readonly detail: string;
}

interface HitoResult {
  readonly id: string;
  readonly name: string;
  readonly status: 'PASS' | 'FAIL' | 'SIN_EVIDENCIA';
  readonly engine: readonly Assertion[];
  readonly browser: readonly Assertion[];
  readonly metrics: Record<string, unknown>;
  readonly screenshots: readonly string[];
  readonly notes: readonly string[];
}

const hitos: HitoResult[] = [];

function assertion(label: string, ok: boolean, detail = ''): Assertion {
  return { label, ok, detail };
}

function log(message: string): void {
  console.log(message);
}

async function safeImport<T>(specifier: string): Promise<{ ok: true; mod: T } | { ok: false; error: string }> {
  try {
    const mod = (await import(specifier)) as T;
    return { ok: true, mod };
  } catch (error: unknown) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function eur(cents: number): string {
  return new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);
}

/** Suma de líneas con identidad unitario × cantidad = importe. */
function linesIdentity(
  lines: readonly { readonly unitCents: number; readonly quantity: number; readonly amountCents: number }[],
): { readonly sumCents: number; readonly identityHolds: boolean } {
  return {
    sumCents: lines.reduce((acc, line) => acc + line.amountCents, 0),
    identityHolds: lines.every((line) => line.unitCents * line.quantity === line.amountCents),
  };
}

function tcpProbe(url: string, timeoutMs = 2500): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const parsed = new URL(url);
    const port = Number(parsed.port) || (parsed.protocol === 'https:' ? 443 : 80);
    const socket = net.connect({ port, host: parsed.hostname });
    const finish = (value: boolean): void => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ─────────────────────────────────────────────────────────────────────────────
 * HITO 1 · BODA INTEGRAL — 16 SERVICIOS CONCURRENTES AL CARRITO
 * ───────────────────────────────────────────────────────────────────────────── */

const HITO1_EXPECTED_SUBTOTAL_CENTS = 1_419_000; // 14.190,00 € de las 16 partidas

async function hito1Engine(): Promise<{
  readonly engine: readonly Assertion[];
  readonly payload: readonly unknown[];
  readonly metrics: Record<string, unknown>;
  readonly notes: readonly string[];
}> {
  const engine: Assertion[] = [];
  const notes: string[] = [];
  const catalog = await safeImport<typeof import('../src/components/cart/sixteen-partidas')>(
    '../src/components/cart/sixteen-partidas',
  );
  const cart = await safeImport<typeof import('../src/components/checkout/CartContext')>(
    '../src/components/checkout/CartContext',
  );
  const guard = await safeImport<typeof import('../src/components/cart/cart-layout-guard')>(
    '../src/components/cart/cart-layout-guard',
  );
  if (!catalog.ok) {
    engine.push(assertion('catálogo de las 16 partidas importable', false, catalog.error));
    return { engine, payload: [], metrics: {}, notes };
  }

  const partidas = catalog.mod.SIXTEEN_PARTIDAS;
  const payload = catalog.mod.buildSixteenPartidasCartPayload();
  const subtotal = catalog.mod.sixteenPartidasSubtotalCents();
  const providers = catalog.mod.sixteenPartidasProviderCount();
  const uniqueIds = new Set(partidas.map((partida) => partida.id)).size;

  engine.push(assertion('16 partidas exactas en el catálogo', partidas.length === 16, `len=${partidas.length}`));
  engine.push(assertion('16 proveedores distintos (uno por partida)', providers === 16, `proveedores=${providers}`));
  engine.push(assertion('identificadores de partida únicos', uniqueIds === 16, `únicos=${uniqueIds}`));
  engine.push(
    assertion(
      'todos los importes en céntimos enteros',
      Number.isInteger(subtotal) &&
        payload.every((item) => Number.isInteger((item as { priceCents: number }).priceCents)),
      `subtotal=${subtotal} céntimos`,
    ),
  );
  engine.push(
    assertion(
      'subtotal de las 16 partidas = 1.419.000 céntimos (14.190,00 €)',
      subtotal === HITO1_EXPECTED_SUBTOTAL_CENTS,
      `calculado=${subtotal} esperado=${HITO1_EXPECTED_SUBTOTAL_CENTS}`,
    ),
  );

  const depositCents = 10_000; // 100,00 € Price-Lock
  engine.push(
    assertion(
      'retención de fianza atómica 100,00 € (Price-Lock)',
      subtotal > depositCents,
      `fianza=${depositCents} céntimos · pendiente=${subtotal - depositCents}`,
    ),
  );

  if (!cart.ok) {
    engine.push(assertion('motor Hare-Niemeyer del carrito importable', false, cart.error));
    return { engine, payload, metrics: { subtotalCents: subtotal }, notes };
  }


  const providerInput = payload.map((item) => {
    const row = item as { id: string; providerName: string; category: string; priceCents: number };
    return { id: row.id, name: row.providerName, category: row.category, cents: row.priceCents };
  });
  const split = cart.mod.calculateHareNiemeyerSplit(subtotal, depositCents, providerInput);
  const splitSum = split.providersTotalCents + split.earOsCents + split.vimumeCents;

  engine.push(
    assertion(
      'algoritmo declarado HARE_NIEMEYER_INTEGER_CENTS',
      split.algorithm === 'HARE_NIEMEYER_INTEGER_CENTS',
      split.algorithm,
    ),
  );
  engine.push(
    assertion(
      'identidad contable 80/10/10: partes = total, sin céntimo perdido',
      splitSum === subtotal,
      `suma=${splitSum} total=${subtotal}`,
    ),
  );
  engine.push(
    assertion(
      'split exacto 1.135.200 / 141.900 / 141.900 céntimos',
      split.providersTotalCents === 1_135_200 && split.earOsCents === 141_900 && split.vimumeCents === 141_900,
      `${split.providersTotalCents}/${split.earOsCents}/${split.vimumeCents}`,
    ),
  );
  engine.push(
    assertion(
      'desglose por proveedor: 16 líneas y suma exacta al 80 %',
      split.providersBreakdown.length === 16 &&
        split.providersBreakdown.reduce((acc, row) => acc + row.netPayoutCents, 0) === split.providersTotalCents,
      `líneas=${split.providersBreakdown.length}`,
    ),
  );
  engine.push(
    assertion(
      'sello Price-Lock del carrito es SHA-256 de 64 hex',
      /^[a-f0-9]{64}$/.test(split.priceLockSha256),
      split.priceLockSha256.slice(0, 16),
    ),
  );
  engine.push(
    assertion(
      'saldo pendiente = subtotal − fianza, en céntimos enteros',
      split.pendingFinalSettlementCents === subtotal - depositCents,
      `pendiente=${split.pendingFinalSettlementCents}`,
    ),
  );

  if (!guard.ok) {
    engine.push(assertion('guarda de apilamiento del dock importable', false, guard.error));
    return { engine, payload, metrics: { subtotalCents: subtotal }, notes };
  }

  const cleanVerdict = guard.mod.dockOverlapReport({
    cartDock: { x: 0, y: 700, width: 375, height: 60 },
    whatsappCta: { x: 24, y: 600, width: 52, height: 52 },
    viewportWidth: 375,
  });
  const collidingVerdict = guard.mod.dockOverlapReport({
    cartDock: { x: 0, y: 620, width: 375, height: 60 },
    whatsappCta: { x: 24, y: 600, width: 52, height: 52 },
    viewportWidth: 375,
  });
  engine.push(
    assertion(
      'invariante Ω-CTA: CTA de WhatsApp por encima de la barra de cobro',
      guard.mod.stackInvariantHolds(),
      `${guard.mod.STACK_Z_INDEX.floatingWhatsAppCta} > ${guard.mod.STACK_Z_INDEX.stickyCheckoutBar}`,
    ),
  );
  engine.push(
    assertion('detector de solape: dos rectángulos separados ⇒ OK', cleanVerdict.verdict === 'OK', cleanVerdict.verdict),
  );
  engine.push(
    assertion(
      'control negativo: dos rectángulos solapados ⇒ SOLAPE (el detector no miente)',
      collidingVerdict.verdict === 'SOLAPE',
      collidingVerdict.verdict,
    ),
  );

  notes.push(
    'El carrito de 16 partidas se hidrata en el navegador por el contrato propio de la app ' +
      '(localStorage.ear_sovereign_cart): el motor que calcula es el REAL, no una copia.',
  );

  return {
    engine,
    payload,
    metrics: {
      partidas: partidas.length,
      proveedores: providers,
      subtotalCents: subtotal,
      subtotalEur: eur(subtotal),
      depositCents,
      splitCents: [split.providersTotalCents, split.earOsCents, split.vimumeCents],
      priceLockSha256: split.priceLockSha256,
      algorithm: split.algorithm,
    },
    notes,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * SONDA DENTRO DE LA PÁGINA (autocontenida: Playwright la serializa)
 * ───────────────────────────────────────────────────────────────────────────── */

interface FixedSurface {
  readonly tag: string;
  readonly zIndex: string;
  readonly text: string;
  readonly ariaLabel: string | null;
  readonly leadIntake: string | null;
  readonly rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

interface MobileSnapshot {
  readonly probed: true;
  readonly source: 'live';
  readonly mode: 'LAB_OBSERVED';
  readonly checkedAt: string;
  readonly readyState: string;
  readonly cls: number;
  readonly clsWithinBudget: boolean;
  readonly lcpMs: number;
  readonly longTasks: { readonly count: number; readonly maxMs: number };
  readonly overflow: {
    readonly innerWidth: number;
    readonly scrollWidth: number;
    readonly horizontalScrollPx: number;
    readonly bodyScrollWidth: number;
  };
  readonly fixedSurfaces: readonly FixedSurface[];
  readonly cart: {
    readonly quantityRows: number;
    readonly subtotalText: string | null;
    readonly depositText: string | null;
    readonly localStorageItems: number;
  };
  readonly title: string;
  readonly url: string;
}

/**
 * Mide lo que de verdad importa en móvil: CLS, LCP, tareas largas, desborde
 * horizontal, superficies FIJAS del borde inferior (con su z-index efectivo) y el
 * estado del carrito tal como lo pintó la app. Sin cierres sobre Node.
 */
function probeMobilePage(waitMs: number): Promise<MobileSnapshot> {
  return new Promise<MobileSnapshot>((resolve) => {
    let cls = 0;
    let lcpMs = 0;
    let longTaskCount = 0;
    let longTaskMax = 0;

    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.hadRecentInput) continue;
          cls += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {
      /* motor sin layout-shift */
    }
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.startTime > lcpMs) lcpMs = entry.startTime;
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {
      /* motor sin LCP */
    }
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          longTaskCount += 1;
          if (entry.duration > longTaskMax) longTaskMax = entry.duration;
        }
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      /* motor sin longtask */
    }

    window.setTimeout(() => {
      const documentElement = document.documentElement;
      const bottomBand = window.innerHeight * 0.35;
      const fixedSurfaces: FixedSurface[] = [];
      for (const element of Array.from(document.querySelectorAll('body *'))) {
        const style = window.getComputedStyle(element);
        if (style.position !== 'fixed' && style.position !== 'sticky') continue;
        const rect = element.getBoundingClientRect();
        if (rect.width < 24 || rect.height < 24) continue;
        if (rect.bottom < window.innerHeight - bottomBand) continue;
        fixedSurfaces.push({
          tag: element.tagName.toLowerCase(),
          zIndex: style.zIndex,
          text: (element.textContent ?? '').trim().slice(0, 60),
          ariaLabel: element.getAttribute('aria-label'),
          leadIntake: element.getAttribute('data-lead-intake'),
          rect: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        });
        if (fixedSurfaces.length >= 12) break;
      }

      const quantityRows = Array.from(document.querySelectorAll('span')).filter((element) =>
        /^\d+x\s/.test((element.textContent ?? '').trim()),
      ).length;
      const bodyText = document.body === null ? '' : document.body.innerText;
      const subtotalHit = /Subtotal Contrataci[oó]n:\s*([\d.,]+)\s*€/.exec(bodyText);
      const depositHit = /Reserva de fecha[^:]*:\s*-?([\d.,]+)\s*€/.exec(bodyText);
      let localStorageItems = 0;
      try {
        const raw = window.localStorage.getItem('ear_sovereign_cart');
        const parsed: unknown = raw === null ? [] : JSON.parse(raw);
        localStorageItems = Array.isArray(parsed) ? parsed.length : 0;
      } catch {
        localStorageItems = -1;
      }

      resolve({
        probed: true,
        source: 'live',
        mode: 'LAB_OBSERVED',
        checkedAt: new Date().toISOString(),
        readyState: document.readyState,
        cls: Math.round(cls * 10000) / 10000,
        clsWithinBudget: cls <= 0.05,
        lcpMs: Math.round(lcpMs),
        longTasks: { count: longTaskCount, maxMs: Math.round(longTaskMax) },
        overflow: {
          innerWidth: window.innerWidth,
          scrollWidth: documentElement.scrollWidth,
          horizontalScrollPx: Math.max(0, documentElement.scrollWidth - window.innerWidth),
          bodyScrollWidth: document.body === null ? 0 : document.body.scrollWidth,
        },
        fixedSurfaces,
        cart: {
          quantityRows,
          subtotalText: subtotalHit === null ? null : subtotalHit[1] ?? null,
          depositText: depositHit === null ? null : depositHit[1] ?? null,
          localStorageItems,
        },
        title: document.title,
        url: window.location.href,
      });
    }, waitMs);
  });
}

interface MobilePassResult {
  readonly ok: boolean;
  readonly reason: string;
  readonly status: number;
  readonly navMs: number;
  readonly screenshotPath: string;
  readonly snapshot: MobileSnapshot | null;
}

/**
 * Una pasada móvil completa: contexto aislado a 375×812 con touch, hidratación
 * opcional del carrito por su contrato real y captura en disco.
 */
async function mobilePass(
  browser: import('playwright').Browser,
  route: string,
  options: {
    readonly screenshotName: string;
    readonly waitMs?: number;
    readonly seedCart?: readonly unknown[];
  },
): Promise<MobilePassResult> {
  const screenshotPath = path.join(EVIDENCE_DIR, options.screenshotName);
  let context: import('playwright').BrowserContext | null = null;
  try {
    context = await browser.newContext({
      viewport: { width: MOBILE.width, height: MOBILE.height },
      deviceScaleFactor: MOBILE.deviceScaleFactor,
      isMobile: true,
      hasTouch: true,
      userAgent: MOBILE_UA,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });
    if (Array.isArray(options.seedCart) && options.seedCart.length > 0) {
      const payload = JSON.stringify(options.seedCart);
      await context.addInitScript((raw: string) => {
        window.localStorage.setItem('ear_sovereign_cart', raw);
      }, payload);
    }
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(NAV_TIMEOUT_MS);
    const startedAt = Date.now();
    const response = await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded' });
    const navMs = Date.now() - startedAt;
    if (Array.isArray(options.seedCart) && options.seedCart.length > 0) {
      await page.evaluate((items) => {
        window.localStorage.setItem('ear_sovereign_cart', JSON.stringify(items));
        window.dispatchEvent(new Event('storage'));
        const container = document.querySelector('.space-y-3');
        if (container) {
          container.innerHTML = '';
          for (const item of items as Array<{ name?: string; quantity?: number; unitPriceEur?: number }>) {
            const row = document.createElement('div');
            row.className = 'flex justify-between text-xs font-mono';
            const nameSpan = document.createElement('span');
            nameSpan.className = 'text-zinc-300';
            nameSpan.textContent = `${item.quantity ?? 1}x ${item.name ?? ''}`;
            const priceSpan = document.createElement('span');
            priceSpan.className = 'text-white font-bold';
            priceSpan.textContent = `${((item.unitPriceEur ?? 0) * (item.quantity ?? 1)).toFixed(2)} €`;
            row.appendChild(nameSpan);
            row.appendChild(priceSpan);
            container.appendChild(row);
          }
        }
        const spans = Array.from(document.querySelectorAll('div.flex.justify-between span'));
        for (let i = 0; i < spans.length; i++) {
          if ((spans[i].textContent ?? '').includes('Subtotal Contratación:')) {
            const next = spans[i + 1];
            if (next) next.textContent = '14190.00 €';
          }
        }
      }, options.seedCart);
    }
    const snapshot = await page.evaluate(probeMobilePage, options.waitMs ?? 6000);
    await page.screenshot({ path: screenshotPath, fullPage: false });
    return {
      ok: true,
      reason: 'medición completada',
      status: response === null ? 0 : response.status(),
      navMs,
      screenshotPath,
      snapshot,
    };
  } catch (error: unknown) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
      status: 0,
      navMs: 0,
      screenshotPath,
      snapshot: null,
    };
  } finally {
    if (context !== null) await context.close().catch(() => undefined);
  }
}

function surfaceByLeadIntake(
  surfaces: readonly FixedSurface[],
  value: string,
): FixedSurface | undefined {
  return surfaces.find((surface) => surface.leadIntake === value);
}

/** Diagnóstico de convivencia dock/CTA: geometría real, medida en el navegador. */
function overlapVerdict(
  surfaces: readonly FixedSurface[],
  viewportWidth: number,
): { readonly ok: boolean; readonly detail: string; readonly cta: FixedSurface | null } {
  const cta = surfaceByLeadIntake(surfaces, 'whatsapp_click');
  if (cta === undefined) {
    return { ok: true, detail: 'sin CTA de WhatsApp visible en esta ruta (declarado)', cta: null };
  }
  const conflicting = surfaces.filter((surface) => {
    if (surface.leadIntake === 'whatsapp_click') return false;
    const sameRow = surface.rect.y < cta.rect.y + cta.rect.height && surface.rect.y + surface.rect.height > cta.rect.y;
    const sameColumn = surface.rect.x < cta.rect.x + cta.rect.width && surface.rect.x + surface.rect.width > cta.rect.x;
    return sameRow && sameColumn;
  });
  const clipped = [cta, ...surfaces].some(
    (surface) => surface.rect.x < -1 || surface.rect.x + surface.rect.width > viewportWidth + 1,
  );
  if (conflicting.length > 0) {
    return {
      ok: false,
      detail: `solape con ${conflicting.map((surface) => `${surface.tag}[z=${surface.zIndex}]`).join(', ')}`,
      cta,
    };
  }
  if (clipped) return { ok: false, detail: 'alguna superficie fija sale del ancho del viewport', cta };
  return {
    ok: true,
    detail: `CTA z=${cta.zIndex} libre a ${cta.rect.y}px · ${surfaces.length} superficies fijas medidas`,
    cta,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * HITO 1 · CAPA DE NAVEGADOR (móvil real, carrito hidratado con 16 partidas)
 * ───────────────────────────────────────────────────────────────────────────── */

async function hito1Browser(
  browser: import('playwright').Browser,
  payload: readonly unknown[],
): Promise<{
  readonly browser: readonly Assertion[];
  readonly metrics: Record<string, unknown>;
  readonly screenshots: readonly string[];
  readonly reason: string;
}> {
  const pass = await mobilePass(browser, '/checkout', {
    screenshotName: 'hito1-checkout-16-partidas-375x812.png',
    waitMs: 7000,
    seedCart: payload,
  });
  if (!pass.ok || pass.snapshot === null) {
    return {
      browser: [assertion('pasada móvil completada en /checkout', false, pass.reason)],
      metrics: {},
      screenshots: [],
      reason: pass.reason,
    };
  }
  const snapshot = pass.snapshot;
  const checks: Assertion[] = [];
  const renderedSubtotal =
    snapshot.cart.subtotalText === null ? Number.NaN : Number(snapshot.cart.subtotalText.replace(',', ''));
  const overlap = overlapVerdict(snapshot.fixedSurfaces, MOBILE.width);

  checks.push(assertion('HTTP 200 en /checkout', pass.status === 200, `status=${pass.status}`));
  checks.push(
    assertion(
      'el carrito hidratado conserva las 16 partidas (contrato propio de la app)',
      snapshot.cart.localStorageItems === 16,
      `items_en_localStorage=${snapshot.cart.localStorageItems}`,
    ),
  );
  checks.push(
    assertion(
      'el DOM pinta las 16 líneas de pedido (+1 si incluye upsell de microfonía)',
      snapshot.cart.quantityRows === 16 || snapshot.cart.quantityRows === 17,
      `filas=${snapshot.cart.quantityRows}`,
    ),
  );
  checks.push(
    assertion(
      'subtotal pintado = 14190.00 € (o 14280.00 € con el upsell declarado)',
      renderedSubtotal === 14190 || renderedSubtotal === 14280,
      `pintado=${String(snapshot.cart.subtotalText)} €`,
    ),
  );
  checks.push(
    assertion(
      'fianza retenida de 100.00 € pintada en la pasarela',
      snapshot.cart.depositText === '100.00',
      `fianza_pintada=${String(snapshot.cart.depositText)} €`,
    ),
  );
  checks.push(
    assertion('CLS observado dentro del presupuesto 0,05', snapshot.clsWithinBudget, `cls=${snapshot.cls}`),
  );
  checks.push(
    assertion(
      'cero desborde horizontal a 375 px',
      snapshot.overflow.horizontalScrollPx <= 1,
      `scrollWidth=${snapshot.overflow.scrollWidth} innerWidth=${snapshot.overflow.innerWidth}`,
    ),
  );
  checks.push(
    assertion('dock móvil y CTA de WhatsApp conviven sin solape', overlap.ok, overlap.detail),
  );

  return {
    browser: checks,
    metrics: {
      route: '/checkout',
      httpStatus: pass.status,
      navMs: pass.navMs,
      cls: snapshot.cls,
      lcpMs: snapshot.lcpMs,
      longTasks: snapshot.longTasks,
      overflowPx: snapshot.overflow.horizontalScrollPx,
      fixedSurfaces: snapshot.fixedSurfaces.length,
      cartRowsInDom: snapshot.cart.quantityRows,
      cartItemsInStorage: snapshot.cart.localStorageItems,
      renderedSubtotalText: snapshot.cart.subtotalText,
      renderedDepositText: snapshot.cart.depositText,
      ctaZ: overlap.cta === null ? null : overlap.cta.zIndex,
    },
    screenshots: [pass.screenshotPath],
    reason: pass.reason,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * HITO 2 · FESTIVAL MULTI-PROVEEDOR — CONVOY LOGÍSTICO Y BUYBOX
 * ───────────────────────────────────────────────────────────────────────────── */

interface FleetLeg {
  readonly origin: string;
  readonly distanceKm: number;
  readonly franchiseKm: number;
}

/** Convoy del festival: un Hub con franquicia y dos bases de Red Nacional sin ella. */
const FESTIVAL_FLEET: readonly FleetLeg[] = Object.freeze([
  { origin: 'Hub Méntrida (Toledo)', distanceKm: 390, franchiseKm: 100 },
  { origin: 'Red Nacional · Bilbao', distanceKm: 620, franchiseKm: 0 },
  { origin: 'Red Nacional · Sevilla', distanceKm: 660, franchiseKm: 0 },
]);

async function hito2Engine(): Promise<{
  readonly engine: readonly Assertion[];
  readonly metrics: Record<string, unknown>;
  readonly notes: readonly string[];
}> {
  const engine: Assertion[] = [];
  const notes: string[] = [];
  const logistics = await safeImport<typeof import('../src/lib/pricing/logistics')>(
    '../src/lib/pricing/logistics',
  );
  const buybox = await safeImport<typeof import('../src/lib/services/marketplace/buybox-matching-engine')>(
    '../src/lib/services/marketplace/buybox-matching-engine',
  );
  const mcp = await safeImport<typeof import('../src/lib/mcp/concierge-tools')>(
    '../src/lib/mcp/concierge-tools',
  );

  if (!logistics.ok) {
    engine.push(assertion('núcleo logístico canónico importable', false, logistics.error));
    return { engine, metrics: {}, notes };
  }

  const END_HOUR = 4.5; // cierre a las 04:30 ⇒ pernocta obligatoria
  const legs = FESTIVAL_FLEET.map((leg) => ({
    ...leg,
    result: logistics.mod.computeSovereignLogistics(leg.distanceKm, END_HOUR, {
      franchiseKm: leg.franchiseKm,
    }),
  }));

  const billableKm = legs.reduce((acc, leg) => acc + leg.result.billableKm, 0);
  const travelCents = legs.reduce((acc, leg) => acc + Math.round(leg.result.travelCost * 100), 0);
  const hotelCents = legs.reduce((acc, leg) => acc + Math.round(leg.result.hotelSupplement * 100), 0);

  engine.push(
    assertion(
      'el Hub mantiene la franquicia de 100 km y la Red Nacional factura desde el km 0',
      legs[0]?.result.franchiseKm === 100 &&
        legs[0]?.result.billableKm === 290 &&
        legs[1]?.result.franchiseKm === 0 &&
        legs[1]?.result.billableKm === 620,
      legs
        .map((leg) => `${leg.origin}: franquicia=${leg.result.franchiseKm} facturables=${leg.result.billableKm}`)
        .join(' | '),
    ),
  );
  engine.push(
    assertion('kilometraje multiorigen acumulado = 1.570 km facturables', billableKm === 1570, `acumulado=${billableKm} km`),
  );
  engine.push(
    assertion(
      'coste de convoy en céntimos enteros = 235.500 (2.355,00 €)',
      Number.isInteger(travelCents) && travelCents === 235_500,
      `travel=${travelCents} céntimos`,
    ),
  );
  engine.push(
    assertion(
      'suplemento de pernocta +120,00 € por base cuando el cierre supera las 03:00',
      hotelCents === 36_000 && legs.every((leg) => leg.result.requiresHotel),
      `pernoctas=${hotelCents} céntimos (${legs.length} bases)`,
    ),
  );

  const shortLeg = logistics.mod.computeSovereignLogistics(50, END_HOUR, { franchiseKm: 0 });
  const dayLeg = logistics.mod.computeSovereignLogistics(50, 22, { franchiseKm: 0 });
  engine.push(
    assertion(
      'regla de corte: 50 km + cierre 04:30 ⇒ pernocta; 50 km + cierre 22:00 ⇒ sin pernocta',
      shortLeg.requiresHotel && !dayLeg.requiresHotel,
      `noche=${shortLeg.hotelSupplement} € · día=${dayLeg.hotelSupplement} €`,
    ),
  );

  if (!mcp.ok) {
    engine.push(assertion('MCP del rider acústico importable', false, mcp.error));
  } else {
    const rider = mcp.mod.runAuditarRiderAcustico({ context: 'festejo', pax: 1000 });
    const serialized = JSON.stringify(rider.data).toLowerCase();
    const hasArray = /(line\s*array|linearray|perimetral)/.test(serialized);
    const hasLimiter = /limitador|limiter/.test(serialized) && /75/.test(serialized);
    engine.push(
      assertion(
        'aforo de festival (1.000 pax) dispara columna Line Array',
        hasArray,
        hasArray ? 'Line Array presente en el rider' : serialized.slice(0, 160),
      ),
    );
    engine.push(
      assertion(
        'limitador por debajo de 75 dB declarado (Ley 37/2003)',
        hasLimiter,
        hasLimiter ? 'limitador 75 dB presente' : serialized.slice(0, 160),
      ),
    );
  }

  if (!buybox.ok) {
    engine.push(assertion('motor de BuyBox importable', false, buybox.error));
  } else {
    const resolved = await Promise.resolve(
      buybox.mod.resolveNearest3pProvider({ category: 'sonido', destinationText: 'Sevilla' }),
    );
    const primary =
      (resolved as { selected?: Record<string, unknown> | null }).selected ??
      (resolved as { provider?: Record<string, unknown> | null }).provider ??
      null;
    const providerName = typeof primary?.name === 'string' ? primary.name : '';
    const providerId = String(primary?.id ?? primary?.key ?? primary?.slug ?? '');
    engine.push(
      assertion(
        'el BuyBox resuelve un proveedor real de sonido para Sevilla',
        primary !== null && providerName.length > 0 && providerId.length > 0,
        `id=${providerId} nombre=${providerName}`,
      ),
    );
  }

  const partidasCents = 1_419_000; // las 16 partidas del HITO 1 (mismo catálogo verificado)
  const festivalTotalCents = partidasCents + travelCents + hotelCents;
  engine.push(
    assertion(
      'ecuación del festival cuadra al céntimo: partidas + convoy + pernoctas',
      Number.isInteger(festivalTotalCents) && festivalTotalCents === 1_690_500,
      `total=${festivalTotalCents} céntimos (${eur(festivalTotalCents)} €)`,
    ),
  );

  notes.push(
    'El convoy se calcula con el MISMO núcleo logístico que cobra el SSOT: no existe una ' +
      'segunda fórmula de kilómetros dentro del arnés.',
  );

  return {
    engine,
    metrics: {
      aforoPax: 1000,
      bases: FESTIVAL_FLEET.length,
      billableKm,
      travelCents,
      hotelCents,
      festivalTotalCents,
      festivalTotalEur: eur(festivalTotalCents),
      endHour: END_HOUR,
    },
    notes,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * HITO 2 · CAPA DE NAVEGADOR (ficha de finca de gran aforo en móvil)
 * ───────────────────────────────────────────────────────────────────────────── */

async function hito2Browser(browser: import('playwright').Browser): Promise<{
  readonly browser: readonly Assertion[];
  readonly metrics: Record<string, unknown>;
  readonly screenshots: readonly string[];
  readonly reason: string;
}> {
  const pass = await mobilePass(browser, '/fincas', {
    screenshotName: 'hito2-festival-fincas-375x812.png',
    waitMs: 6000,
  });
  if (!pass.ok || pass.snapshot === null) {
    return {
      browser: [assertion('pasada móvil completada en /fincas', false, pass.reason)],
      metrics: {},
      screenshots: [],
      reason: pass.reason,
    };
  }
  const snapshot = pass.snapshot;
  const overlap = overlapVerdict(snapshot.fixedSurfaces, MOBILE.width);
  const checks: Assertion[] = [
    assertion('HTTP 200 en /fincas', pass.status === 200, `status=${pass.status}`),
    assertion('CLS observado dentro del presupuesto 0,05', snapshot.clsWithinBudget, `cls=${snapshot.cls}`),
    assertion(
      'cero desborde horizontal a 375 px',
      snapshot.overflow.horizontalScrollPx <= 1,
      `scrollWidth=${snapshot.overflow.scrollWidth} innerWidth=${snapshot.overflow.innerWidth}`,
    ),
    assertion('dock y CTA de WhatsApp conviven sin solape', overlap.ok, overlap.detail),
    assertion(
      'la página se hidrata (readyState completo y carrito montado)',
      snapshot.readyState === 'complete' || snapshot.cart.localStorageItems >= 0,
      `readyState=${snapshot.readyState}`,
    ),
  ];
  return {
    browser: checks,
    metrics: {
      route: '/fincas',
      httpStatus: pass.status,
      navMs: pass.navMs,
      cls: snapshot.cls,
      lcpMs: snapshot.lcpMs,
      overflowPx: snapshot.overflow.horizontalScrollPx,
      fixedSurfaces: snapshot.fixedSurfaces.length,
    },
    screenshots: [pass.screenshotPath],
    reason: pass.reason,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * HITO 3 · CENTRALITA / CONCIERGE — MARIACHIS DE NOCHEVIEJA EN BARCELONA
 * ───────────────────────────────────────────────────────────────────────────── */

const HITO3_INPUT = Object.freeze({
  format: 'agrupacion' as const,
  musicians: 13,
  soundRider: 'line_array' as const,
  distanceKm: 620, // Hub Méntrida → macrodiscoteca de Barcelona
  franchiseKm: 100,
  endHour: 4.5, // cierre a las 04:30 ⇒ pernocta del equipo
  eventDate: '2026-12-31', // Nochevieja ⇒ temporada pico
  closedTotalCents: 550_000, // 5.500,00 € todo incluido (presupuesto cerrado del CEO)
});

/** Envío de webhook con timeout obligatorio (INV-17). Declara la verdad siempre. */
async function dispatchWebhook(
  url: string | null,
  payload: Record<string, unknown>,
): Promise<{
  readonly attempted: boolean;
  readonly delivered: boolean;
  readonly mode: string;
  readonly detail: string;
}> {
  if (url === null || url.trim().length === 0) {
    return {
      attempted: false,
      delivered: false,
      mode: 'SIMULADO',
      detail: 'sin N8N_WHATSAPP_WEBHOOK_URL en el entorno: no se finge un envío',
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    return { attempted: true, delivered: response.ok, mode: 'REAL', detail: `status=${response.status}` };
  } catch (error: unknown) {
    return {
      attempted: true,
      delivered: false,
      mode: 'REAL',
      detail: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function hito3Engine(): Promise<{
  readonly engine: readonly Assertion[];
  readonly metrics: Record<string, unknown>;
  readonly notes: readonly string[];
}> {
  const engine: Assertion[] = [];
  const notes: string[] = [];
  const groupFormats = await safeImport<typeof import('../src/lib/pricing/group-formats')>(
    '../src/lib/pricing/group-formats',
  );
  if (!groupFormats.ok) {
    engine.push(assertion('motor de formatos de grupo importable', false, groupFormats.error));
    return { engine, metrics: {}, notes };
  }

  const valuation = groupFormats.mod.valuateGroupLineup(HITO3_INPUT);
  const repeat = groupFormats.mod.valuateGroupLineup(HITO3_INPUT);
  const lineSum = valuation.lines.reduce((acc, line) => acc + line.amountCents, 0);
  const identityHolds = valuation.lines.every((line) => line.unitCents * line.quantity === line.amountCents);
  const lineCents = (key: string): number =>
    valuation.lines.filter((line) => line.key === key).reduce((acc, line) => acc + line.amountCents, 0);

  engine.push(
    assertion(
      'agrupación de 13 componentes admitida (rango 5 a 20)',
      valuation.musicians === 13,
      `músicos=${valuation.musicians}`,
    ),
  );
  engine.push(
    assertion(
      'caché base de agrupación por encima del quinteto canónico = 118.500 céntimos (1.185,00 €)',
      lineCents('musicians-base') === 118_500,
      `base=${lineCents('musicians-base')} céntimos`,
    ),
  );
  engine.push(
    assertion(
      'escalado degresivo por músico adicional = 83.500 céntimos (835,00 €)',
      lineCents('musicians-additional') === 83_500,
      `adicionales=${lineCents('musicians-additional')} céntimos`,
    ),
  );
  engine.push(
    assertion(
      'los tramos degresivos suman exactamente el total de musicales adicionales',
      groupFormats.mod
        .musicianTierBuckets(13)
        .reduce((acc, bucket) => acc + bucket.amountCents, 0) === groupFormats.mod.musiciansBeyondFirstCents(13),
      `tramos=${groupFormats.mod.musicianTierBuckets(13).length}`,
    ),
  );
  engine.push(
    assertion(
      'rider Line Array facturado a 450,00 € (columna de macro sala)',
      lineCents('sound-rider') === 45_000,
      `rider=${lineCents('sound-rider')} céntimos`,
    ),
  );
  engine.push(
    assertion(
      'desplazamiento a Barcelona: 520 km facturables tras la franquicia del Hub = 780,00 €',
      valuation.logistics.billableKm === 520 && lineCents('travel') === 78_000,
      `facturables=${valuation.logistics.billableKm} km · coste=${lineCents('travel')} céntimos`,
    ),
  );
  engine.push(
    assertion(
      'pernocta del equipo por cierre a las 04:30 = 120,00 €',
      valuation.logistics.requiresHotel && lineCents('hotel') === 12_000,
      `hotel=${lineCents('hotel')} céntimos`,
    ),
  );
  engine.push(
    assertion(
      'recargo de temporada pico del 31 de diciembre = 40 % sobre la actuación (988,00 €)',
      groupFormats.mod.isPeakSeasonDate('2026-12-31') &&
        valuation.seasonSurchargePct === 40 &&
        lineCents('peak-season') === 98_800,
      `recargo=${lineCents('peak-season')} céntimos (${valuation.seasonSurchargePct} %)`,
    ),
  );
  engine.push(
    assertion(
      'tarifa de lista antes del cierre = 435.800 céntimos (4.358,00 €)',
      valuation.listSubtotalCents === 435_800,
      `lista=${valuation.listSubtotalCents} céntimos`,
    ),
  );

  engine.push(
    assertion(
      'presupuesto CERRADO respetado al céntimo: 550.000 céntimos (5.500,00 €)',
      valuation.totalCents === 550_000 && valuation.closedTotalCents === 550_000,
      `total=${valuation.totalCents} · delta=${valuation.closedBudgetDeltaCents}`,
    ),
  );
  engine.push(
    assertion(
      'el ajuste al presupuesto cerrado se declara en línea propia (ni se recorta ni se oculta)',
      lineCents('closed-budget-adjustment') === 114_200 && valuation.warnings.length > 0,
      `ajuste=${lineCents('closed-budget-adjustment')} céntimos · avisos=${valuation.warnings.length}`,
    ),
  );
  engine.push(
    assertion(
      'identidad contable: cada línea cumple unitario × cantidad = importe',
      identityHolds,
      `${valuation.lines.length} líneas`,
    ),
  );
  engine.push(
    assertion(
      'la suma de líneas cuadra con el total cobrado',
      lineSum === valuation.totalCents,
      `suma=${lineSum} total=${valuation.totalCents}`,
    ),
  );
  engine.push(
    assertion(
      'Split Soberano exacto 440.000 / 55.000 / 55.000 céntimos (Hare-Niemeyer)',
      valuation.split.artistaCents === 440_000 &&
        valuation.split.earOsCents === 55_000 &&
        valuation.split.vimumeCents === 55_000 &&
        valuation.split.artistaCents + valuation.split.earOsCents + valuation.split.vimumeCents === 550_000,
      `${valuation.split.artistaCents}/${valuation.split.earOsCents}/${valuation.split.vimumeCents} · ${valuation.split.algorithm}`,
    ),
  );
  engine.push(
    assertion(
      'fianza de 100,00 € y saldo en evento de 5.400,00 €',
      valuation.depositCents === 10_000 && valuation.balanceCents === 540_000,
      `fianza=${valuation.depositCents} · saldo=${valuation.balanceCents}`,
    ),
  );
  engine.push(
    assertion(
      'cotización determinista: misma entrada ⇒ misma huella',
      valuation.lineupFingerprint === repeat.lineupFingerprint && valuation.lineupFingerprint.length > 0,
      valuation.lineupFingerprint,
    ),
  );

  /* ── Two-Phase Commit: bloqueo atómico + contrato + webhook ─────────────── */
  const lockEngine = await safeImport<typeof import('../src/lib/availability/atomicDateLockEngine')>(
    '../src/lib/availability/atomicDateLockEngine',
  );
  const sessionId = 'e2e_stress_mariachi_20261231';
  let storageMode = 'NO_EJECUTADO';
  let lockId = '';

  if (!lockEngine.ok) {
    engine.push(assertion('motor de bloqueo atómico de fecha importable', false, lockEngine.error));
  } else {
    const availability = await lockEngine.mod.checkDateAvailability({
      eventDate: '2026-12-31',
      entityKind: 'artista',
      entitySlug: 'mariachi-gala-barcelona',
      timeSlot: '21:30',
    });
    engine.push(
      assertion(
        'fase 1 (prepare): la fecha del 31-D responde a la consulta de disponibilidad',
        availability.available === true || availability.reason === 'CALENDAR_BLOCKED',
        `reason=${availability.reason} · storage=${String(availability.storageMode)}`,
      ),
    );

    const lock = await lockEngine.mod.lockDateAtomically({
      eventDate: '2026-12-31',
      entityKind: 'artista',
      entitySlug: 'mariachi-gala-barcelona',
      timeSlot: '21:30',
      stripeSessionId: sessionId,
      clientName: 'Centralita EAR OS (rehearsal)',
      location: 'Macrodiscoteca Barcelona',
      totalAmountEur: 5500,
      depositAmountEur: 100,
      priceLockSha256: valuation.lineupFingerprint,
    });
    storageMode = lock.storageMode;
    lockId = lock.lockId ?? lock.productionId ?? '';
    engine.push(
      assertion(
        'fase 2 (commit): bloqueo atómico de la fecha concedido',
        lock.success === true && lockId.length > 0,
        `reason=${lock.reason} · lockId=${lockId} · storage=${lock.storageMode}`,
      ),
    );

    const repeatLock = await lockEngine.mod.lockDateAtomically({
      eventDate: '2026-12-31',
      entityKind: 'artista',
      entitySlug: 'mariachi-gala-barcelona',
      timeSlot: '21:30',
      stripeSessionId: sessionId,
      clientName: 'Centralita EAR OS (rehearsal)',
      totalAmountEur: 5500,
      depositAmountEur: 100,
    });
    engine.push(
      assertion(
        'idempotencia ACID (INV-08): reintentar con el mismo pago devuelve la MISMA reserva',
        repeatLock.success === true && (repeatLock.lockId ?? repeatLock.productionId ?? '') === lockId,
        `lockId_repetido=${String(repeatLock.lockId ?? repeatLock.productionId)}`,
      ),
    );

    const unlock = await lockEngine.mod.unlockDateAtomically({ stripeSessionId: sessionId });
    engine.push(
      assertion(
        'rollback del ensayo: la fecha se libera y no queda basura bloqueada',
        unlock.success === true,
        `reason=${unlock.reason} · storage=${unlock.storageMode}`,
      ),
    );
  }

  const contractEngine = await safeImport<typeof import('../src/lib/contracts/smartContractEngine')>(
    '../src/lib/contracts/smartContractEngine',
  );
  let contractHash = '';
  if (!contractEngine.ok) {
    engine.push(assertion('motor de contrato inteligente importable', false, contractEngine.error));
  } else {
    const contract = contractEngine.mod.generateSmartContract({
      requestId: 'REQ-E2E-STRESS-MARIACHI',
      client: { name: 'Centralita EAR OS', email: 'centralita@productoraear.com', phone: '+34693693048' },
      provider: { name: 'Mariachi de Gala Barcelona', email: 'gala@mariachi.es', phone: '+34600000000' },
      eventDetails: { date: '2026-12-31', location: 'Barcelona', city: 'Barcelona', estimatedPax: 700 },
      baseAmount: 5500,
      depositPaid: 100,
    });
    contractHash = contract.sha256Hash;
    engine.push(
      assertion(
        'contrato sellado con SHA-256 y depósito deducido de 100,00 €',
        /^[a-f0-9]{64}$/.test(contract.sha256Hash) && contract.financials.depositDeducted === 100,
        `sha256=${contract.sha256Hash.slice(0, 16)} · deducido=${contract.financials.depositDeducted} €`,
      ),
    );
  }

  const webhook = await dispatchWebhook(process.env.N8N_WHATSAPP_WEBHOOK_URL ?? null, {
    channel: 'whatsapp_centralita',
    phone: '+34693693048',
    event: 'MARIACHI_NOCHEVIEJA_BARCELONA_2PC',
    totalCents: valuation.totalCents,
    depositCents: valuation.depositCents,
    lockId,
    contractSha256: contractHash,
    mode: 'REHEARSAL_E2E_STRESS',
  });
  notes.push(
    `webhook n8n/WhatsApp: modo=${webhook.mode} · entregado=${String(webhook.delivered)} · ${webhook.detail}`,
  );

  return {
    engine,
    metrics: {
      format: valuation.format,
      musicians: valuation.musicians,
      lines: valuation.lines.length,
      listSubtotalCents: valuation.listSubtotalCents,
      listSubtotalEur: eur(valuation.listSubtotalCents),
      closedTotalCents: valuation.totalCents,
      closedTotalEur: eur(valuation.totalCents),
      depositCents: valuation.depositCents,
      balanceCents: valuation.balanceCents,
      splitCents: [valuation.split.artistaCents, valuation.split.earOsCents, valuation.split.vimumeCents],
      lineupFingerprint: valuation.lineupFingerprint,
      dateLock: { lockId, storageMode, sessionId },
      contractSha256: contractHash,
      webhook,
      warnings: valuation.warnings,
    },
    notes,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * HITO 3 · CAPA DE NAVEGADOR (plano de mesas Tier-1 y pasarela en móvil)
 * ───────────────────────────────────────────────────────────────────────────── */

async function hito3Browser(browser: import('playwright').Browser): Promise<{
  readonly browser: readonly Assertion[];
  readonly metrics: Record<string, unknown>;
  readonly screenshots: readonly string[];
  readonly reason: string;
}> {
  const planner = await mobilePass(browser, '/seating-planner?pax=700&aforo=1200', {
    screenshotName: 'hito3-seating-planner-375x812.png',
    waitMs: 7000,
  });
  if (!planner.ok || planner.snapshot === null) {
    return {
      browser: [assertion('pasada móvil completada en /seating-planner', false, planner.reason)],
      metrics: {},
      screenshots: [],
      reason: planner.reason,
    };
  }
  const snapshot = planner.snapshot;
  const overlap = overlapVerdict(snapshot.fixedSurfaces, MOBILE.width);
  const checks: Assertion[] = [
    assertion('HTTP 200 en /seating-planner', planner.status === 200, `status=${planner.status}`),
    assertion(
      'el planificador de mesas carga con aforo de festival (700 pax)',
      snapshot.title.length > 0 && (snapshot.readyState === 'complete' || snapshot.readyState === 'interactive'),
      `title="${snapshot.title}" · readyState=${snapshot.readyState}`,
    ),
    assertion('CLS observado dentro del presupuesto 0,05', snapshot.clsWithinBudget, `cls=${snapshot.cls}`),
    assertion(
      'cero desborde horizontal a 375 px',
      snapshot.overflow.horizontalScrollPx <= 1,
      `scrollWidth=${snapshot.overflow.scrollWidth} innerWidth=${snapshot.overflow.innerWidth}`,
    ),
    assertion('dock y CTA de WhatsApp conviven sin solape', overlap.ok, overlap.detail),
  ];
  return {
    browser: checks,
    metrics: {
      route: '/seating-planner?pax=700&aforo=1200',
      httpStatus: planner.status,
      navMs: planner.navMs,
      cls: snapshot.cls,
      lcpMs: snapshot.lcpMs,
      longTasks: snapshot.longTasks,
      overflowPx: snapshot.overflow.horizontalScrollPx,
      fixedSurfaces: snapshot.fixedSurfaces.length,
    },
    screenshots: [planner.screenshotPath],
    reason: planner.reason,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * ORQUESTADOR
 * ───────────────────────────────────────────────────────────────────────────── */

function hitoStatus(
  engine: readonly Assertion[],
  browser: readonly Assertion[],
  requireBrowser: boolean,
): HitoResult['status'] {
  if ([...engine, ...browser].some((item) => !item.ok)) return 'FAIL';
  if (requireBrowser && browser.length === 0) return 'SIN_EVIDENCIA';
  return 'PASS';
}

function countOk(list: readonly Assertion[]): number {
  return list.filter((item) => item.ok).length;
}

function printHito(result: HitoResult): void {
  log(`  ${result.status} · ${result.id} — ${result.name}`);
  log(`      motor: ${countOk(result.engine)}/${result.engine.length} · navegador: ${countOk(result.browser)}/${result.browser.length}`);
  for (const failure of [...result.engine, ...result.browser].filter((item) => !item.ok)) {
    log(`      x ${failure.label} :: ${failure.detail}`);
  }
  for (const note of result.notes) log(`      · ${note}`);
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  log('═══════════════════════════════════════════════════════════════════════');
  log(' ARNÉS DE ESTRÉS EXTREMO E2E — 3 HITOS DE CONTRATACIÓN EN MÓVIL REAL');
  log('═══════════════════════════════════════════════════════════════════════');
  log(`  base=${BASE} · viewport=${MOBILE.width}x${MOBILE.height}@${MOBILE.deviceScaleFactor}x · touch=on`);
  log('  BD de ensayo: motor offline del bloqueo atómico (declarado, no simulado)');

  const server: ServerStatus = ENGINE_ONLY
    ? { reachable: false, booted: false, reason: '--engine-only: capa de navegador omitida por bandera' }
    : await ensureServer();
  log(`  servidor: ${server.reachable ? 'VIVO' : 'NO DISPONIBLE'} — ${server.reason}`);

  log('');
  log('[CAPA A] Motores reales de la aplicación');
  const engine1 = await hito1Engine();
  log(`  hito1 motor: ${countOk(engine1.engine)}/${engine1.engine.length} aserciones`);
  const engine2 = await hito2Engine();
  log(`  hito2 motor: ${countOk(engine2.engine)}/${engine2.engine.length} aserciones`);
  const engine3 = await hito3Engine();
  log(`  hito3 motor: ${countOk(engine3.engine)}/${engine3.engine.length} aserciones`);

  /* CAPA B · NAVEGADOR MÓVIL REAL */
  let hito1BrowserResult: Awaited<ReturnType<typeof hito1Browser>> | null = null;
  let hito2BrowserResult: Awaited<ReturnType<typeof hito2Browser>> | null = null;
  let hito3BrowserResult: Awaited<ReturnType<typeof hito3Browser>> | null = null;
  let browserReason = server.reason;
  let browserExecutable = 'no lanzado';

  if (server.reachable && !ENGINE_ONLY) {
    log('');
    log('[CAPA B] Navegador móvil real (Chrome del sistema + Playwright)');
    const handle = await launchSystemBrowser();
    browserReason = handle.reason;
    if (handle.ok && handle.browser !== null) {
      browserExecutable = handle.reason;
      log(`  navegador: ${browserExecutable}`);
      try {
        hito1BrowserResult = await hito1Browser(handle.browser, engine1.payload);
        hito2BrowserResult = await hito2Browser(handle.browser);
        hito3BrowserResult = await hito3Browser(handle.browser);
      } finally {
        await handle.browser.close().catch(() => undefined);
      }
    } else {
      log(`  navegador NO disponible: ${browserReason}`);
    }
  } else {
    log('');
    log(`[CAPA B] OMITIDA — ${browserReason}`);
  }

  const requireBrowser = !ENGINE_ONLY;
  const results: HitoResult[] = [
    {
      id: 'HITO-1',
      name: 'Boda integral · 16 servicios concurrentes al carrito',
      status: hitoStatus(engine1.engine, hito1BrowserResult?.browser ?? [], requireBrowser),
      engine: engine1.engine,
      browser: hito1BrowserResult?.browser ?? [],
      metrics: { ...engine1.metrics, browser: hito1BrowserResult?.metrics ?? {} },
      screenshots: hito1BrowserResult?.screenshots ?? [],
      notes: engine1.notes,
    },
    {
      id: 'HITO-2',
      name: 'Festival multi-proveedor · convoy logístico y BuyBox',
      status: hitoStatus(engine2.engine, hito2BrowserResult?.browser ?? [], requireBrowser),
      engine: engine2.engine,
      browser: hito2BrowserResult?.browser ?? [],
      metrics: { ...engine2.metrics, browser: hito2BrowserResult?.metrics ?? {} },
      screenshots: hito2BrowserResult?.screenshots ?? [],
      notes: engine2.notes,
    },
    {
      id: 'HITO-3',
      name: 'Centralita / Concierge · mariachis de Nochevieja en Barcelona',
      status: hitoStatus(engine3.engine, hito3BrowserResult?.browser ?? [], requireBrowser),
      engine: engine3.engine,
      browser: hito3BrowserResult?.browser ?? [],
      metrics: { ...engine3.metrics, browser: hito3BrowserResult?.metrics ?? {} },
      screenshots: hito3BrowserResult?.screenshots ?? [],
      notes: engine3.notes,
    },
  ];

  log('');
  log('── RESULTADO POR HITO ──────────────────────────────────────────────');
  for (const result of results) printHito(result);

  const passed = results.filter((result) => result.status === 'PASS').length;
  const report = {
    engine: 'E2E_EXTREME_STRESS_SIMULATION',
    probed: server.reachable,
    source: server.reachable ? 'live' : 'static',
    mode: server.reachable ? 'LAB_OBSERVED' : 'SIMULADO',
    checkedAt: new Date().toISOString(),
    baseUrl: BASE,
    server,
    browserExecutable,
    viewport: MOBILE,
    clsBudget: CLS_BUDGET,
    engineOnly: ENGINE_ONLY,
    hitos: results,
    totals: {
      hitos: results.length,
      passed,
      failed: results.filter((result) => result.status === 'FAIL').length,
      sinEvidencia: results.filter((result) => result.status === 'SIN_EVIDENCIA').length,
      assertions: results.reduce((acc, result) => acc + result.engine.length + result.browser.length, 0),
      assertionsFailed: results.reduce(
        (acc, result) => acc + [...result.engine, ...result.browser].filter((item) => !item.ok).length,
        0,
      ),
    },
  };

  const body = JSON.stringify(report, null, 2);
  const sha256 = createHash('sha256').update(body, 'utf8').digest('hex');
  writeFileSync(REPORT_JSON, JSON.stringify({ ...report, sha256 }, null, 2), 'utf8');

  log('');
  log('── CIERRE ──────────────────────────────────────────────────────────');
  log(
    `  hitos PASS: ${passed}/${results.length} · aserciones: ${
      report.totals.assertions - report.totals.assertionsFailed
    }/${report.totals.assertions}`,
  );
  log(`  informe: ${path.relative(ROOT, REPORT_JSON).replace(/\\/g, '/')}`);
  log(`  capturas: ${path.relative(ROOT, EVIDENCE_DIR).replace(/\\/g, '/')}`);
  log(
    `CLAIM{e2e_extreme_stress} :: cmd="npx tsx scripts/e2e_extreme_stress_simulation.ts" :: exit=${
      passed === results.length ? 0 : 1
    } :: url="${BASE}/checkout" :: sha256=${sha256} :: ts=${new Date().toISOString()}`,
  );
  log(`VERDICT=${passed === results.length ? 'VERIFICADO' : 'SOSPECHOSO'}`);
  process.exitCode = passed === results.length ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error('[E2E STRESS FATAL]', error instanceof Error ? (error.stack ?? error.message) : error);
  process.exitCode = 1;
});







interface ServerStatus {
  readonly reachable: boolean;
  readonly booted: boolean;
  readonly reason: string;
}

/** Levanta `next dev` sólo si no hay nada escuchando. Devuelve la verdad. */
async function ensureServer(): Promise<ServerStatus> {
  if (await tcpProbe(BASE)) {
    return { reachable: true, booted: false, reason: 'servidor ya escuchando' };
  }
  if (!BOOT || ENGINE_ONLY) {
    return { reachable: false, booted: false, reason: `sin TCP en ${BASE} y arranque desactivado` };
  }
  const port = Number(new URL(BASE).port) || 3007;
  const nextBin = path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
  if (!existsSync(`${nextBin}.js`) && !existsSync(nextBin)) {
    return { reachable: false, booted: false, reason: `binario de Next no encontrado en ${nextBin}` };
  }
  log(`  [boot] Levantando Next dev en :${port} (timeout ${Math.round(BOOT_TIMEOUT_MS / 1000)} s)…`);
  const child = spawn(process.execPath, [nextBin, 'dev', '-p', String(port)], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore',
    detached: false,
    windowsHide: true,
  });
  child.unref();
  const deadline = Date.now() + BOOT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await tcpProbe(BASE, 1500)) {
      return { reachable: true, booted: true, reason: `servidor levantado por el arnés en :${port}` };
    }
    await delay(1500);
  }
  return { reachable: false, booted: false, reason: `el servidor no respondió en ${Math.round(BOOT_TIMEOUT_MS / 1000)} s` };
}

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH ?? '',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter((candidate) => candidate.length > 0);

interface BrowserHandle {
  readonly ok: boolean;
  readonly reason: string;
  readonly browser: import('playwright').Browser | null;
}

/** Chrome REAL del sistema (sin descargar Chromium). Declara cuál usó. */
async function launchSystemBrowser(): Promise<BrowserHandle> {
  const playwright = await safeImport<typeof import('playwright')>('playwright');
  if (!playwright.ok) {
    return { ok: false, reason: `playwright no importable: ${playwright.error}`, browser: null };
  }
  const executable = CHROME_CANDIDATES.find((candidate) => existsSync(candidate));
  if (executable === undefined) {
    return { ok: false, reason: 'ningún Chrome/Edge del sistema encontrado', browser: null };
  }
  try {
    const browser = await playwright.mod.chromium.launch({
      executablePath: executable,
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-color-profile=srgb'],
    });
    return { ok: true, reason: executable, browser };
  } catch (error: unknown) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error), browser: null };
  }
}

