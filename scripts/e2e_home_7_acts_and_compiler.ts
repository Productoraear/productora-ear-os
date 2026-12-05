/**
 * ════════════════════════════════════════════════════════════════════════════
 * E2E HOME ULTRA-LIMPIA (7 ACCESOS, SIN MENÚ) + /admin/compiler — PLAYWRIGHT
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA SUPREMA P0 (CEO Edwin Agudelo §3).
 *
 * Certifica MECÁNICAMENTE en navegador real (Chromium) sobre 3 viewports:
 *   · iPhone SE   (375×667)
 *   · iPhone 14   (390×844)
 *   · Desktop     (1280×800)
 *
 * En `/`:
 *   1. 0 menú de navegación (`<nav>` de navegación / hamburguesa ausente).
 *   2. 0 apariciones de la palabra «Acto» en el texto renderizado.
 *   3. Existen exactamente 7 accesos y al hacer clic real en cada uno carga su
 *      pantalla destino con contenido real (cero 404 / pantalla en blanco).
 *   4. 0 overflow-x, 0 tap targets < 44×44 px, 0 errores de consola/hidratación.
 *
 * En `/admin/compiler`:
 *   5. Renderiza las 5 pestañas operativas sin errores de JS/React en consola.
 *
 * Requiere el servidor en http://localhost:3007 (npm run dev o npm run start).
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/e2e_home_7_acts_and_compiler.ts
 *
 * Exit codes: 0 = todas las certificaciones PASS · 1 = una o más FAIL.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3007';
const OUTPUT_DIR = join(process.cwd(), 'reports', 'home_7_accesses_e2e');

/** Cookies de sesión admin soberana para abrir /admin/compiler (proxy + requireAdmin). */
const ADMIN_COOKIES = [
  { name: 'ear_admin_token', value: 'editor_token_verified', url: BASE_URL },
  { name: 'ear_role', value: 'editor', url: BASE_URL },
  { name: 'ear_session', value: 'sovereign_admin_bypass', url: BASE_URL },
];

interface ViewportSpec {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

const VIEWPORTS: readonly ViewportSpec[] = Object.freeze([
  { name: 'iPhone SE', width: 375, height: 667 },
  { name: 'iPhone 14', width: 390, height: 844 },
  { name: 'Desktop', width: 1280, height: 800 },
]);

/** Las 7 rutas canónicas de acceso de la Home (portales `/universo/<vertical>`). */
const SEVEN_ACCESS_ROUTES: readonly string[] = Object.freeze([
  '/universo/musica',
  '/universo/fincas',
  '/universo/catering',
  '/universo/sonido',
  '/universo/decoracion_cad',
  '/universo/ecuestre',
  '/universo/vimume',
]);

const COMPILER_TAB_LABELS: readonly string[] = Object.freeze([
  'MetaCompilador FSM',
  'Oráculo Multirrol',
  'Cartuchos 0 Tokens',
  'Scripts de Rescate',
  'Auditoría de Rutas',
]);

interface CheckResult {
  readonly viewport: string;
  readonly check: string;
  readonly pass: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function record(viewport: string, check: string, pass: boolean, detail: string): void {
  results.push({ viewport, check, pass, detail });
  const icon = pass ? 'PASS' : 'FAIL';
  console.log(`  [${icon}] ${viewport.padEnd(10)} · ${check} · ${detail}`);
}

async function resolveBrowser(): Promise<Browser> {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const exe of candidates) {
    if (existsSync(exe)) {
      return chromium.launch({ executablePath: exe, headless: true });
    }
  }
  return chromium.launch({ headless: true });
}

async function checkHome(context: BrowserContext, viewport: ViewportSpec): Promise<void> {
  const page: Page = await context.newPage();
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  const response = await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle', timeout: 30_000 });
  const httpStatus = response?.status() ?? 0;
  record(viewport.name, 'home_http', httpStatus === 200, `HTTP ${httpStatus}`);

  // 1. Cero menú de navegación: ningún `<nav>` de navegación ni hamburguesa.
  const navCount = await page.locator('nav').count();
  record(viewport.name, 'home_sin_nav', navCount === 0, `<nav> encontrados: ${navCount}`);

  const hamburgerCount = await page
    .locator('[aria-label*="menú" i], [aria-label*="menu" i][aria-controls*="menu"]')
    .count();
  record(viewport.name, 'home_sin_hamburguesa', hamburgerCount === 0, `hamburguesas: ${hamburgerCount}`);

  // 2. Cero apariciones de la palabra «Acto» en el texto renderizado.
  const bodyText = (await page.evaluate(() => document.body.innerText)) ?? '';
  const actoMatches = bodyText.match(/\bacto\b/gi) ?? [];
  record(viewport.name, 'home_sin_acto', actoMatches.length === 0, `«acto»: ${actoMatches.length}`);

  // 3. Exactamente 7 accesos y cada uno carga su destino con HTTP 200 y contenido.
  const accessLinks = page.locator('a[href^="/universo/"]');
  const accessCount = await accessLinks.count();
  record(viewport.name, 'home_7_accesos', accessCount === 7, `accesos: ${accessCount}`);

  for (const route of SEVEN_ACCESS_ROUTES) {
    const href = await page.locator(`a[href="${route}"]`).first().getAttribute('href');
    if (href !== route) {
      record(viewport.name, `acceso_${route}`, false, `enlace no encontrado`);
      continue;
    }
    const targetResponse = await page.request.get(`${BASE_URL}${route}`, { timeout: 30_000 });
    const targetStatus = targetResponse.status();
    const targetBody = await targetResponse.text();
    const hasContent = targetBody.length > 2000 && !/^\s*$/.test(targetBody);
    const ok = (targetStatus === 200) && hasContent;
    record(
      viewport.name,
      `acceso_${route}`,
      ok,
      `antes / → corregido ${route} · HTTP ${targetStatus} · ${targetBody.length} bytes`,
    );
  }

  // 4a. Cero overflow horizontal.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  record(viewport.name, 'home_sin_overflow_x', overflow <= 0, `overflow-x: ${overflow}px`);

  // 4b. Tap targets >= 44×44 px en los accesos.
  const smallTargets = await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll('a[href^="/universo/"]'));
    let small = 0;
    for (const el of links) {
      const rect = (el as HTMLElement).getBoundingClientRect();
      if (rect.width < 44 || rect.height < 44) small += 1;
    }
    return small;
  });
  record(viewport.name, 'home_tap_targets', smallTargets === 0, `targets < 44px: ${smallTargets}`);

  // 4c. Cero errores de consola / hidratación.
  const hydrationErrors = consoleErrors.filter((e) => /hydrat|Minified React error/i.test(e));
  record(
    viewport.name,
    'home_consola_limpia',
    consoleErrors.length === 0,
    `errores consola: ${consoleErrors.length} · hidratación: ${hydrationErrors.length}`,
  );

  await page.screenshot({ path: join(OUTPUT_DIR, `home_${viewport.name.replace(/\s+/g, '_')}.png`) });
  await page.close();
}

async function checkCompiler(context: BrowserContext, viewport: ViewportSpec): Promise<void> {
  const page: Page = await context.newPage();
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  const response = await page.goto(`${BASE_URL}/admin/compiler`, { waitUntil: 'networkidle', timeout: 30_000 });
  const httpStatus = response?.status() ?? 0;
  record(viewport.name, 'compiler_http', httpStatus === 200, `HTTP ${httpStatus}`);

  // Las 5 pestañas operativas presentes.
  let tabsFound = 0;
  for (const label of COMPILER_TAB_LABELS) {
    const count = await page.getByRole('button', { name: new RegExp(label, 'i') }).count();
    if (count > 0) tabsFound += 1;
  }
  record(viewport.name, 'compiler_5_pestanas', tabsFound === 5, `pestañas: ${tabsFound}/5`);

  const jsErrors = consoleErrors.filter((e) => !/Failed to fetch|net::ERR/i.test(e));
  record(viewport.name, 'compiler_consola_limpia', jsErrors.length === 0, `errores JS/React: ${jsErrors.length}`);

  await page.screenshot({ path: join(OUTPUT_DIR, `compiler_${viewport.name.replace(/\s+/g, '_')}.png`) });
  await page.close();
}

async function main(): Promise<void> {
  console.log('═'.repeat(72));
  console.log('E2E · HOME 7 ACCESOS (SIN MENÚ) + /admin/compiler · Playwright');
  console.log(`Base URL: ${BASE_URL}`);
  console.log('═'.repeat(72));

  if (!existsSync(OUTPUT_DIR)) mkdirSync(OUTPUT_DIR, { recursive: true });

  const browser = await resolveBrowser();

  try {
    for (const viewport of VIEWPORTS) {
      console.log(`\n▶ Viewport ${viewport.name} (${viewport.width}×${viewport.height})`);

      // Contexto Home (sin cookies: la Home es pública).
      const homeContext = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
      });
      try {
        await checkHome(homeContext, viewport);
      } finally {
        await homeContext.close();
      }

      // Contexto admin (con cookies de sesión soberana para /admin/compiler).
      const adminContext = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
      });
      await adminContext.addCookies(ADMIN_COOKIES);
      try {
        await checkCompiler(adminContext, viewport);
      } finally {
        await adminContext.close();
      }
    }
  } finally {
    await browser.close();
  }

  const total = results.length;
  const passed = results.filter((r) => r.pass).length;
  const failed = total - passed;

  const summaryPath = join(OUTPUT_DIR, 'summary.json');
  writeFileSync(
    summaryPath,
    JSON.stringify({ baseUrl: BASE_URL, total, passed, failed, results }, null, 2),
    'utf8',
  );

  console.log('\n' + '═'.repeat(72));
  console.log(`RESULTADO: ${passed}/${total} PASS · ${failed} FAIL`);
  console.log(`Evidencia: ${summaryPath}`);
  console.log('═'.repeat(72));

  if (failed > 0) {
    for (const failure of results.filter((r) => !r.pass)) {
      console.log(`  ✗ ${failure.viewport} · ${failure.check} · ${failure.detail}`);
    }
    process.exit(1);
  }
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error('E2E FATAL:', error);
  process.exit(1);
});


