/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * E2E PLAYWRIGHT · OPERACIÓN MESA DE MANDO HUMANA Y DETERMINISTA (/admin)
 * ═══════════════════════════════════════════════════════════════════════════════
 * Verifica:
 *   1. Los 10 endpoints cerrados en Ola 1 responden 401/403 sin sesión admin.
 *   2. En Desktop (1280x800) y Móvil (390x844) autenticados en `/admin`:
 *      - Modo Calma activo por defecto con 4 bloques: VOICE, FINANCE, AGENDA, DIRECTORY.
 *      - Cero jerga técnica prohibida (SHA-256, SSOT, Zod, Prisma, PostgreSQL,
 *        SRE, Exit Code, FSM, AST, GPU, API, Bearer) visible en el tablero.
 *      - Cero errores de consola / hidratación.
 *      - Reordenación funcional de paneles (subir/bajar).
 *      - Ampliación a pantalla completa (`⤢`) y retorno determinista con `Escape`.
 *      - `MasterVoiceForgePanel` llama a `POST /api/admin/compile-intent` -> HTTP 200
 *        y muestra un Prompt Maestro no vacío.
 *      - Cero desbordamiento horizontal (`scrollWidth <= innerWidth + 1`) y objetivos
 *        táctiles `>= 44x44 px` en controles móviles del tablero.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import assert from 'node:assert/strict';
import net from 'node:net';
import { spawn, type ChildProcess } from 'node:child_process';
import { chromium, type Browser, type Page } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3007';
const URL_OBJ = new URL(BASE_URL);
const PORT = Number(URL_OBJ.port || 3007);
const HOST = URL_OBJ.hostname || 'localhost';

const VIEWPORTS = [
  { name: 'Desktop', width: 1280, height: 800, isMobile: false },
  { name: 'Mobile', width: 390, height: 844, isMobile: true },
] as const;

const FORBIDDEN_JARGON = [
  'SHA-256',
  'SSOT',
  'Zod',
  'Prisma',
  'PostgreSQL',
  'SRE',
  'Exit Code',
  'FSM',
  'AST',
  'GPU',
  'API',
  'Bearer',
] as const;

const CLOSED_ENDPOINTS: readonly { path: string; method: 'GET' | 'POST' | 'PATCH'; body?: unknown }[] = [
  { path: '/api/admin/automation-config', method: 'PATCH', body: {} },
  { path: '/api/admin/dispatch/lock', method: 'POST', body: {} },
  { path: '/api/admin/managed-vendors', method: 'POST', body: {} },
  { path: '/api/admin/oracle/dispatch-n8n', method: 'POST', body: {} },
  { path: '/api/admin/session', method: 'GET' },
  { path: '/api/admin/system/run-script', method: 'POST', body: {} },
  { path: '/api/admin/video-factory/fasth3/generate', method: 'POST', body: {} },
  { path: '/api/admin/video-factory/generate', method: 'POST', body: {} },
  { path: '/api/admin/video-factory/media/presets', method: 'GET' },
  { path: '/api/oracle/chat', method: 'POST', body: {} },
];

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
      const res = await fetch(`${url}/login`, { redirect: 'manual', signal: ac.signal });
      clearTimeout(t);
      if (res.status >= 200 && res.status < 400) {
        return;
      }
    } catch {
      // Server booting
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`El servidor no respondió en ${url}/login tras ${timeoutMs} ms`);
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

async function verifyOla1ClosedDoors(): Promise<void> {
  for (const ep of CLOSED_ENDPOINTS) {
    const res = await fetch(`${BASE_URL}${ep.path}`, {
      method: ep.method,
      headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
      body: ep.body ? JSON.stringify(ep.body) : undefined,
    });
    assert.ok(
      res.status === 401 || res.status === 403,
      `[SECURITY] ${ep.method} ${ep.path} respondió HTTP ${res.status} sin sesión (esperado 401/403)`,
    );
  }
  console.log(`[OK] Las ${CLOSED_ENDPOINTS.length} puertas cerradas devolvieron 401/403 sin sesión admin.`);
}

async function getOrderedPanelIds(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-testid="mesa-tablero"] [data-panel-id]')).map(
      (el) => el.getAttribute('data-panel-id') || '',
    ),
  );
}

async function verifyAdminViewport(page: Page, vp: (typeof VIEWPORTS)[number]): Promise<void> {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (txt.includes('googleusercontent.com') || txt.includes('googletagmanager.com')) return;
      consoleErrors.push(txt);
    }
  });

  await page.goto(`${BASE_URL}/admin`, { waitUntil: 'load', timeout: 60_000 });
  await page.getByTestId('mesa-cabecera').waitFor({ state: 'visible', timeout: 45_000 });
  await page.waitForFunction(
    () => {
      const btn = document.querySelector('[data-testid="panel-down-voice"]');
      return Boolean(btn && Object.keys(btn).some((k) => k.startsWith('__reactProps')));
    },
    { timeout: 30_000 },
  );
  assert.ok(page.url().includes('/admin'), `[${vp.name}] Redirigido fuera de /admin: ${page.url()}`);

  // 1. Modo Calma activo por defecto + 4 bloques esenciales
  const calmPressed = await page.getByTestId('mesa-mode-calma').getAttribute('aria-pressed');
  assert.equal(calmPressed, 'true', `[${vp.name}] Modo Calma debe estar activo por defecto`);

  const panelIds = await getOrderedPanelIds(page);
  assert.deepEqual(
    panelIds,
    ['VOICE', 'FINANCE', 'AGENDA', 'DIRECTORY'],
    `[${vp.name}] Modo Calma debe mostrar los 4 bloques esenciales`,
  );

  // 2. Lenguaje humano (0 jerga técnica prohibida en texto visible)
  const visibleText = await page.evaluate(() => document.body.innerText);
  const foundJargon: string[] = [];
  for (const term of FORBIDDEN_JARGON) {
    const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    if (re.test(visibleText)) {
      foundJargon.push(term);
    }
  }
  assert.deepEqual(
    foundJargon,
    [],
    `[${vp.name}] Jerga técnica prohibida visible en /admin: ${foundJargon.join(', ')}`,
  );

  // 3. Cero overflow horizontal y tap targets >= 44x44px en controles clave
  const layoutAudit = await page.evaluate((isMobile) => {
    const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
    const smallControls: string[] = [];
    if (isMobile) {
      const selectors = [
        'header button[aria-label="Alternar Menú Lateral"]',
        'header a[aria-label="Cerrar Sesión"]',
        '[data-testid^="panel-up-"]',
        '[data-testid^="panel-down-"]',
        '[data-testid^="panel-expand-"]',
        '[data-testid^="mesa-mode-"]',
        '[data-testid^="mesa-profile-"]',
      ];
      for (const sel of selectors) {
        document.querySelectorAll(sel).forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) return;
          if (r.width < 43.5 || r.height < 43.5) {
            smallControls.push(`${sel}(${Math.round(r.width)}x${Math.round(r.height)})`);
          }
        });
      }
    }
    return {
      overflowX,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      smallControls,
    };
  }, vp.isMobile);

  assert.equal(
    layoutAudit.overflowX,
    false,
    `[${vp.name}] Overflow horizontal en /admin: scrollWidth=${layoutAudit.scrollWidth} > ${layoutAudit.innerWidth}`,
  );
  assert.deepEqual(
    layoutAudit.smallControls,
    [],
    `[${vp.name}] Controles con tap target < 44x44px: ${layoutAudit.smallControls.join(', ')}`,
  );

  // 4. Reordenación funcional de paneles
  await page.getByTestId('panel-down-voice').click();
  const afterDown = await getOrderedPanelIds(page);
  assert.deepEqual(
    afterDown.slice(0, 2),
    ['FINANCE', 'VOICE'],
    `[${vp.name}] Mover abajo no reordenó VOICE tras FINANCE: ${afterDown.join(',')}`,
  );
  await page.getByTestId('panel-up-voice').click();
  const afterUp = await getOrderedPanelIds(page);
  assert.equal(afterUp[0], 'VOICE', `[${vp.name}] Mover arriba no restauró VOICE`);

  // 5. Ampliar a pantalla completa (⤢) y volver con Esc
  await page.getByTestId('panel-expand-voice').click();
  const expandedAttr = await page.locator('#mesa-panel-voice').getAttribute('data-panel-expanded');
  assert.equal(expandedAttr, 'true', `[${vp.name}] Panel VOICE no se amplió`);
  await page.getByTestId('panel-collapse').waitFor({ state: 'visible' });

  await page.keyboard.press('Escape');
  const collapsedAttr = await page.locator('#mesa-panel-voice').getAttribute('data-panel-expanded');
  assert.equal(collapsedAttr, 'false', `[${vp.name}] Escape no cerró el panel ampliado`);

  // 6. Traductor por Voz / Texto -> POST /api/admin/compile-intent -> HTTP 200 + prompt no vacío
  const orderInput = page.locator('#master-voice-order');
  await orderInput.fill(
    'Quiero preparar la boda del sabado en Toledo con Edwin Agudelo y dejar clara la reserva de 100 euros.',
  );
  const submitBtn = page.getByRole('button', { name: /Generar Orden Maestra/i });
  await submitBtn.waitFor({ state: 'visible' });

  const [compileRes] = await Promise.all([
    page.waitForResponse(
      (res) =>
        res.url().includes('/api/admin/compile-intent') &&
        res.request().method() === 'POST',
      { timeout: 60_000 },
    ),
    submitBtn.click(),
  ]);

  assert.equal(
    compileRes.status(),
    200,
    `[${vp.name}] POST /api/admin/compile-intent devolvió HTTP ${compileRes.status()}`,
  );

  const resultBox = page.getByTestId('voice-forge-result');
  await resultBox.waitFor({ state: 'visible', timeout: 10_000 });
  const resultText = (await resultBox.innerText()).trim();
  assert.ok(resultText.length > 20, `[${vp.name}] Prompt maestro vacío o demasiado corto`);

  const engineLabel = (await page.getByTestId('voice-forge-engine').innerText()).trim();
  assert.ok(
    /Motor Local|Nube|Modo Seguro 0 Tokens/i.test(engineLabel),
    `[${vp.name}] Etiqueta de motor inesperada: ${engineLabel}`,
  );

  assert.deepEqual(pageErrors, [], `[${vp.name}] Errores runtime JS: ${pageErrors.join(' | ')}`);
  assert.deepEqual(consoleErrors, [], `[${vp.name}] Errores de consola: ${consoleErrors.join(' | ')}`);

  console.log(
    `[OK] ${vp.name} (${vp.width}x${vp.height}): Modo Calma 4 bloques + 0 jerga + reorder + Esc + Compile (${engineLabel}).`,
  );
}

async function main(): Promise<void> {
  const alreadyUp = await isPortOpen(HOST, PORT);
  let serverProc: ChildProcess | null = null;

  if (!alreadyUp) {
    console.log(`[INFO] Iniciando servidor Next en ${BASE_URL}...`);
    serverProc = spawn(
      process.execPath,
      ['./node_modules/next/dist/bin/next', 'dev', '-p', String(PORT)],
      {
        cwd: process.cwd(),
        stdio: 'ignore',
        env: { ...process.env, PORT: String(PORT) },
      },
    );
    await waitForHttpReady(BASE_URL, 120_000);
  } else {
    await waitForHttpReady(BASE_URL, 20_000);
  }

  const browser = await launchBrowser();
  try {
    await verifyOla1ClosedDoors();

    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.isMobile,
        isMobile: vp.isMobile,
      });
      await context.addCookies([
        { name: 'ear_admin_token', value: 'sclass_sovereign_bypass_verified', url: BASE_URL },
        { name: 'ear_role', value: 'admin', url: BASE_URL },
        { name: 'ear_session', value: 'sovereign_admin_active', url: BASE_URL },
      ]);
      const page = await context.newPage();
      await verifyAdminViewport(page, vp);
      await context.close();
    }
  } finally {
    await browser.close();
    if (serverProc && serverProc.pid) {
      try {
        if (process.platform === 'win32') {
          spawn('taskkill', ['/pid', String(serverProc.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          process.kill(serverProc.pid);
        }
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  console.log('\nPASS: Mesa de Mando Humana (/admin) verificada end-to-end con Exit Code 0.');
}

main().catch((err) => {
  console.error('\nFAIL:', err);
  process.exit(1);
});
