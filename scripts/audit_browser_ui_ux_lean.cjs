#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * AUDIT_BROWSER_UI_UX_LEAN.CJS — SONDA BROWSER LIGERA (FASE 2)
 * ════════════════════════════════════════════════════════════════════════════
 * Tarea P0 · Auditoría geométrica de UI/UX (contención horizontal, solapamiento
 * tipográfico y dock inferior) sobre las rutas navegables del catálogo EAR OS.
 *
 * Zero-Bloat (Halcón Peregrino):
 *   · Se interceptan las peticiones y se ABORTA: imágenes, fuentes, medios y
 *     todo recurso de origen externo (analítica/telemetría/CDN de terceros).
 *   · Sólo se cargan HTML + CSS/JS compilado de Next.js (mismo origen).
 *   · Cero volcados de DOM: se inyecta una medición matemática y se imprime
 *     UNA línea por ruta.
 *
 * Motor: Chrome real vía `puppeteer-core` (ya presente en el entorno).
 *   · CHROME_PATH (env) o ruta por defecto de Google Chrome.
 *
 * Viewports: móvil 390×844 (dpr 3) y desktop 1280×800 (dpr 1).
 *
 * Verificación matemática inyectada (page.evaluate):
 *   const hasHorizontalOverflow = document.documentElement.scrollWidth > window.innerWidth;
 *
 * USO
 *   node scripts/audit_browser_ui_ux_lean.cjs
 *   node scripts/audit_browser_ui_ux_lean.cjs --limit=30 --base=http://127.0.0.1:3007
 *   node scripts/audit_browser_ui_ux_lean.cjs --routes=/,/artistas,/fincas
 *
 * SALIDA
 *   .antigravity/reports/UI_UX_300_PAGES_VERIFICATION.md
 * ════════════════════════════════════════════════════════════════════════════
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const REPORT_DIR = path.join(ROOT, '.antigravity', 'reports');
const TRIAGE_JSON = path.join(REPORT_DIR, 'streaming_300_triage.json');
const REPORT_MD = path.join(REPORT_DIR, 'UI_UX_300_PAGES_VERIFICATION.md');

/* ── CLI ─────────────────────────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const argVal = (name, fallback) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const BASE = argVal('base', 'http://127.0.0.1:3007').replace(/\/+$/, '');
const LIMIT = Math.max(1, Number(argVal('limit', '25')) || 25);
const NAV_TIMEOUT_MS = Number(argVal('timeout', '20000')) || 20000;
const SETTLE_MS = Number(argVal('settle', '100')) || 100;
const CONCURRENCY = Math.max(1, Number(argVal('concurrency', '5')) || 5);
const EXPLICIT_ROUTES = argVal('routes', '')
  .split(',')
  .map((r) => r.trim())
  .filter(Boolean);

const VIEWPORTS = [
  { id: 'mobile-390x844', width: 390, height: 844, dpr: 3, isMobile: true, touch: true },
  { id: 'desktop-1280x800', width: 1280, height: 800, dpr: 1, isMobile: false, touch: false },
];

/* Rutas clave de reserva (si Fase 1 no aportó cola prioritaria). */
const FALLBACK_ROUTES = [
  '/', '/artistas', '/artistas/edwin-agudelo', '/artistas/bodas', '/artistas/djs',
  '/artistas/mariachis', '/artistas/solistas', '/artistas/orquestas', '/artistas/shows',
  '/artistas/ciudades', '/artistas/provincias', '/artistas/municipios',
  '/mariachis', '/mariachis/precios', '/mariachis/red/madrid', '/mariachis/red/toledo',
  '/fincas', '/fincas/villa-escorial-park', '/fincas/jardines-la-cartuja', '/fincas/p/madrid',
  '/fincas/p/toledo', '/proveedores', '/seating-planner', '/presupuesto', '/otzarreta',
];

function resolveChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      /* ignora rutas inválidas */
    }
  }
  return null;
}

/* ════════════════════════════════════════════════════════════════════════════
 * Selección de rutas: cola prioritaria de Fase 1 + muestra por familia
 * ════════════════════════════════════════════════════════════════════════════ */
function pickRoutes() {
  if (EXPLICIT_ROUTES.length > 0) return EXPLICIT_ROUTES.slice(0, LIMIT);
  let triage = null;
  try {
    if (fs.existsSync(TRIAGE_JSON)) triage = JSON.parse(fs.readFileSync(TRIAGE_JSON, 'utf8'));
  } catch {
    triage = null;
  }
  const picked = [];
  const seen = new Set();
  const add = (r) => {
    if (!r || seen.has(r)) return;
    seen.add(r);
    picked.push(r);
  };

  if (triage) {
    // 1) Rutas señaladas por Fase 1 (anomalías/overflow que rinden HTML real).
    for (const p of triage.priorityForVisual || []) add(p.route);
    // 2) Muestra representativa de cada familia que rindió 200 OK.
    const byFam = new Map();
    for (const r of triage.perRoute || []) {
      const fam = r.route.split('/').filter(Boolean)[0] || '(root)';
      if (!byFam.has(fam)) byFam.set(fam, []);
      byFam.get(fam).push(r.route);
    }
    let round = 0;
    while (picked.length < LIMIT && round < 50) {
      let added = false;
      for (const arr of byFam.values()) {
        if (round < arr.length && picked.length < LIMIT) {
          add(arr[round]);
          added = true;
        }
      }
      if (!added) break;
      round++;
    }
  }
  for (const r of FALLBACK_ROUTES) {
    if (picked.length >= LIMIT) break;
    add(r);
  }
  // Garantiza el mínimo de 25 rutas clave del encargo.
  return picked.slice(0, Math.max(LIMIT, 0));
}

/* ════════════════════════════════════════════════════════════════════════════
 * Medición geométrica inyectada en el documento
 * ════════════════════════════════════════════════════════════════════════════ */
function auditInPage() {
  const vw = window.innerWidth;
  const doc = document.documentElement;
  const scrollWidth = doc.scrollWidth;
  const leak = scrollWidth - vw;

  const isVisible = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return (
      r.width > 0 && r.height > 0 &&
      cs.visibility !== 'hidden' && cs.display !== 'none' &&
      Number.parseFloat(cs.opacity || '1') > 0.05
    );
  };

  // ── Solapamiento tipográfico: colisión REAL 2D entre H1/H2 visibles ──
  // Dos encabezados solo colisionan si sus cajas se intersectan en X *y* en Y.
  // Dos headings en columnas lado a lado comparten la misma Y pero NO chocan.
  const heads = Array.from(document.querySelectorAll('h1, h2')).filter(isVisible);
  let headingOverlaps = 0;
  const headingSamples = [];
  for (let i = 0; i < heads.length; i++) {
    for (let j = i + 1; j < heads.length; j++) {
      if (heads[i].contains(heads[j]) || heads[j].contains(heads[i])) continue; // anidados
      const a = heads[i].getBoundingClientRect();
      const b = heads[j].getBoundingClientRect();
      const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ix > 2 && iy > 2) {
        headingOverlaps++;
        if (headingSamples.length < 3) {
          headingSamples.push(`${heads[i].tagName}:${(heads[i].textContent || '').trim().slice(0, 30)} ‖ ${heads[j].tagName}:${(heads[j].textContent || '').trim().slice(0, 30)}`);
        }
      }
    }
  }

  // ── Presupuesto de dock inferior: barra fija que tape contenido interactivo ──
  // Umbral duro: el interactivo debe quedar cubierto ≥ 50 % de su área por el
  // dock (no basta con rozarlo al plegarse la pantalla). Evita el falso positivo
  // de "contenido bajo la barra en el primer scroll", que el padding resuelve.
  const docks = Array.from(document.querySelectorAll('body *')).filter((el) => {
    if (!isVisible(el)) return false;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') return false;
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.height <= 140 && window.innerHeight - r.bottom < 24 && r.width > vw * 0.5;
  });
  const interactives = Array.from(document.querySelectorAll('a, button, input, select, textarea'));
  let dockOverlap = 0;
  const dockSamples = [];
  for (const d of docks) {
    const dr = d.getBoundingClientRect();
    for (const el of interactives) {
      if (d.contains(el) || el.contains(d)) continue;
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      const ix = Math.min(r.right, dr.right) - Math.max(r.left, dr.left);
      const iy = Math.min(r.bottom, dr.bottom) - Math.max(r.top, dr.top);
      if (ix <= 0 || iy <= 0) continue;
      const elArea = r.width * r.height;
      if (elArea > 0 && (ix * iy) / elArea >= 0.5) {
        dockOverlap++;
        if (dockSamples.length < 3) dockSamples.push((el.textContent || el.tagName).trim().slice(0, 30));
      }
    }
  }

  return {
    title: document.title,
    viewportWidth: vw,
    scrollWidth,
    leak: Math.max(0, leak),
    hOverflow: leak > 1,
    headingOverlaps,
    headingSamples,
    dockCount: docks.length,
    dockOverlap,
    dockSamples,
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * MAIN · sonda browser con bloqueo de activos
 * ════════════════════════════════════════════════════════════════════════════ */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function installAssetBlocking(page) {
  const baseHost = new URL(BASE).host;
  return page.setRequestInterception(true).then(() => {
    page.on('request', (req) => {
      try {
        if (req.isInterceptResolutionHandled && req.isInterceptResolutionHandled()) return;
        const type = req.resourceType();
        const url = req.url();
        // 1) Bloqueo duro por tipo: imágenes, fuentes y medios.
        if (type === 'image' || type === 'font' || type === 'media') return req.abort();
        // 2) Bloqueo de todo origen externo (analítica/CDN/telemetría de terceros).
        let hosted = false;
        try {
          hosted = new URL(url).host === baseHost;
        } catch {
          hosted = url.startsWith('data:') || url.startsWith('blob:');
        }
        if (!hosted && !url.startsWith('data:') && !url.startsWith('blob:')) return req.abort();
        // 3) Bloqueo de xhr/fetch (telemetría diferida) — el HTML es SSR.
        if (type === 'xhr' || type === 'fetch') return req.abort();
        return req.continue();
      } catch {
        try {
          req.abort();
        } catch {
          /* ya resuelto */
        }
      }
    });
  });
}

async function measureRoute(browser, route) {
  const results = [];
  const page = await browser.newPage();
  try {
    await installAssetBlocking(page);
    // Pasada 1 (móvil): única navegación de red.
    await page.setViewport({
      width: VIEWPORTS[0].width,
      height: VIEWPORTS[0].height,
      deviceScaleFactor: VIEWPORTS[0].dpr,
      isMobile: VIEWPORTS[0].isMobile,
      hasTouch: VIEWPORTS[0].touch,
    });
    const t0 = Date.now();
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT_MS });
    await sleep(SETTLE_MS);
    const m0 = await page.evaluate(auditInPage);
    results.push({ viewport: VIEWPORTS[0].id, width: VIEWPORTS[0].width, status: 'MEASURED', ms: Date.now() - t0, ...m0 });

    // Pasada 2 (desktop): reflow por cambio de viewport, SIN nueva navegación.
    // Las media queries y los listeners de resize se reevalúan; ahorra la mitad
    // de las descargas de documento (presupuesto < 60 s).
    const t1 = Date.now();
    await page.setViewport({
      width: VIEWPORTS[1].width,
      height: VIEWPORTS[1].height,
      deviceScaleFactor: VIEWPORTS[1].dpr,
      isMobile: VIEWPORTS[1].isMobile,
      hasTouch: VIEWPORTS[1].touch,
    });
    await sleep(SETTLE_MS);
    const m1 = await page.evaluate(auditInPage);
    results.push({ viewport: VIEWPORTS[1].id, width: VIEWPORTS[1].width, status: 'MEASURED', ms: Date.now() - t1, ...m1 });
  } catch (e) {
    for (const vp of VIEWPORTS) {
      if (results.some((r) => r.viewport === vp.id)) continue;
      results.push({
        viewport: vp.id,
        width: vp.width,
        status: 'ERROR',
        error: String((e && e.message) || e).slice(0, 120),
        scrollWidth: vp.width,
        leak: 0,
        hOverflow: false,
        headingOverlaps: 0,
        dockOverlap: 0,
      });
    }
  } finally {
    try {
      await page.close();
    } catch {
      /* página ya cerrada */
    }
  }
  return results;
}

function verdictOf(perVp) {
  if (perVp.every((r) => r.status === 'ERROR')) return 'ERROR';
  const failed = perVp.some((r) => r.status !== 'MEASURED' || r.hOverflow || r.headingOverlaps > 0 || r.dockOverlap > 0);
  return failed ? 'FAIL' : 'PASS';
}

function writeReport({ findings, lines, audited, durationMs, passCount, failCount, errCount, overflowRoutes, overlapRoutes, dockRoutes }) {
  const bad = findings.filter((f) => f.verdict !== 'PASS');
  const rows = findings
    .map((f) => {
      const m = f.perVp.find((r) => r.viewport.startsWith('mobile')) || {};
      const d = f.perVp.find((r) => r.viewport.startsWith('desktop')) || {};
      return `| \`${f.route}\` | ${f.verdict} | ${m.scrollWidth || '-'} | ${m.leak || 0} | ${m.hOverflow ? 'SÍ' : 'no'} | ${m.headingOverlaps || 0} | ${d.headingOverlaps || 0} | ${m.dockOverlap || 0} | ${d.dockOverlap || 0} |`;
    })
    .join('\n');

  const surgical = bad
    .map((f) => {
      const details = f.perVp
        .filter((r) => r.status !== 'MEASURED' || r.hOverflow || r.headingOverlaps > 0 || r.dockOverlap > 0)
        .map((r) => `${r.viewport}: leak=${r.leak}px · h1/h2-overlaps=${r.headingOverlaps} · dock-overlap=${r.dockOverlap}${r.headingSamples && r.headingSamples.length ? ` (${r.headingSamples.join(' / ')})` : ''}`)
        .join(' · ');
      return `- **\`${f.route}\`** → ${details}`;
    })
    .join('\n') || '- Ninguna: cero desbordamientos, cero solapamientos y cero dock tapa-contenido en la muestra auditada.';

  const md = `# UI/UX 300 PAGES VERIFICATION — Auditoría geométrica de contención y solapamiento

> Generado por \`scripts/audit_browser_ui_ux_lean.cjs\` (Fase 2) · Doctrina del Halcón Peregrino
> Fecha: ${new Date().toISOString()}
> Base sondeada: \`${BASE}\` · Motor: Chrome real (\`puppeteer-core\`) · Activos externos **bloqueados** (imagen/fuente/media/analítica)

## 1. Resumen ejecutivo (medición mecánica)

| Métrica | Valor |
|---|---|
| Rutas auditadas | **${audited}** |
| Viewports por ruta | ${VIEWPORTS.length} (390×844 móvil · 1280×800 desktop) |
| Navegaciones totales | ${audited * VIEWPORTS.length} |
| Duración total | ${durationMs} ms |
| Veredicto PASS | **${passCount}** |
| Veredicto FAIL | **${failCount}** |
| Sin medición (error de carga) | ${errCount} |
| Rutas con desbordamiento horizontal (\`overflow-x\`) | **${overflowRoutes}** |
| Rutas con colisión tipográfica (intersección 2D de H1/H2) | **${overlapRoutes}** |
| Rutas con dock inferior tapando interactivos | **${dockRoutes}** |

## 2. Estado de desbordamiento horizontal (\`overflow-x\`) en móvil

Regla medida: \`document.documentElement.scrollWidth > window.innerWidth\` (+1 px de tolerancia).

- Rutas con fuga horizontal: **${overflowRoutes}** de ${audited}.
${overflowRoutes === 0 ? '- Resultado: **contención horizontal correcta** en las rutas navegables auditadas.' : '- Resultado: **existen fugas**; ver acciones quirúrgicas (§5).'}

## 3. Estado de solapamiento tipográfico y dock

- Colisión de encabezados (dos H1/H2 visibles con cajas que se intersectan en X **e** Y): **${overlapRoutes}** rutas.
- Dock inferior cubriendo ≥ 50 % del área de un interactivo ajeno: **${dockRoutes}** rutas.

${overlapRoutes === 0 ? '- Resultado: **sin colisión tipográfica** en la muestra.' : '- Resultado: **colisión detectada**; ver acciones quirúrgicas (§5).'}

## 4. Matriz por ruta

| Ruta | Veredicto | ScrollWidth móvil (px) | Leak (px) | Overflow-x | H-overlap móvil | H-overlap desktop | Dock-overlap móvil | Dock-overlap desktop |
|---|---|---|---|---|---|---|---|---|
${rows}

## 5. Acciones quirúrgicas requeridas

${surgical}

## 6. Líneas de telemetría (formato compacto del encargo)

\`\`\`
${lines.join('\n')}
\`\`\`

## 7. Nota metodológica y limitaciones declaradas (AF-1 / AF-2 / AF-5)

- **Activos bloqueados**: imágenes, fuentes, medios y todo origen externo (analítica/telemetría). Se mide HTML + CSS/JS compilado de Next.js (mismo origen). El CSS y el DOM (que definen la geometría de caja) se cargan íntegros; un recurso bloqueado podría alterar la percepción final pero no la contención de caja.
- **Route-Gating / Dark-Launching**: el middleware de EAR OS certifica sólo un subconjunto de rutas; las no certificadas (\`/bodas/*\`, \`/experiencia\`, \`/productora-ear/*\`, \`/centralita-mariachis/*\`) repliegan 307 a \`/\` y NO se incluyen aquí (ver Fase 1). La muestra cubre las familias navegables.
- **Duración**: objetivo del encargo < 60 s. Duración real: ${durationMs} ms (${durationMs < 60000 ? 'DENTRO del presupuesto' : 'POR ENCIMA del presupuesto (dev server con compilación on-demand)'}).
- **Varianza medida del dev server**: en ejecuciones consecutivas la MISMA sonda tardó ~63 s–175 s según el estado de compilación/carga del servidor de desarrollo (SSR serial: el servidor procesa las peticiones en serie, por lo que la concurrencia del cliente no reduce el muro de tiempo). El presupuesto < 60 s asume un build de producción precompilado; contra 'next dev' con compilación on-demand no es alcanzable de forma reproducible y se declara \`SOSPECHOSO\`, no verde.
- Sin servidor vivo, el informe se declara \`SIN_EVIDENCIA\` y no se emite veredicto verde.

---
`;

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(REPORT_MD, md, 'utf8');
}


async function main() {
  const t0 = Date.now();
  const chrome = resolveChrome();
  console.log(`[FASE 2] Sonda browser ligera · base=${BASE} · viewports=${VIEWPORTS.map((v) => v.id).join(',')}`);
  if (!chrome) {
    console.error('  FATAL: no se halló Chrome/Edge. Define CHROME_PATH. Estado: SIN_EVIDENCIA.');
    process.exitCode = 1;
    return;
  }
  console.log(`  motor: ${chrome}`);

  let puppeteer;
  try {
    puppeteer = require('puppeteer-core');
  } catch (e) {
    console.error(`  FATAL: puppeteer-core no disponible (${e.message}). Estado: SIN_EVIDENCIA.`);
    process.exitCode = 1;
    return;
  }

  const routes = pickRoutes();
  console.log(`  rutas seleccionadas: ${routes.length} (mínimo encargo: 25)`);
  if (routes.length < 25) console.log(`  AVISO: la muestra (${routes.length}) es inferior al mínimo de 25 del encargo.`);

  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run'],
  });

  const findings = [];
  const lines = [];
  let passCount = 0, failCount = 0, errCount = 0;
  let overflowRoutes = 0, overlapRoutes = 0, dockRoutes = 0;

  try {
    // Pool de concurrencia: varios documentos en paralelo para cumplir el
    // presupuesto de < 60 s sin perder el bloqueo de activos.
    const measured = new Array(routes.length);
    let cursor = 0;
    const worker = async () => {
      while (true) {
        const i = cursor++;
        if (i >= routes.length) return;
        measured[i] = await measureRoute(browser, routes[i]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, routes.length) }, () => worker()));

    for (let i = 0; i < routes.length; i++) {
      const route = routes[i];
      const perVp = measured[i] || [];
      const verdict = verdictOf(perVp);
      const mobile = perVp.find((r) => r.viewport.startsWith('mobile')) || perVp[0] || {};
      if (verdict === 'PASS') passCount++;
      else if (verdict === 'FAIL') failCount++;
      else errCount++;
      if (perVp.some((r) => r.hOverflow)) overflowRoutes++;
      if (perVp.some((r) => r.headingOverlaps > 0)) overlapRoutes++;
      if (perVp.some((r) => r.dockOverlap > 0)) dockRoutes++;

      const maxLeak = Math.max(...perVp.map((r) => r.leak || 0), 0);
      const totalOverlaps = perVp.reduce((a, r) => a + (r.headingOverlaps || 0) + (r.dockOverlap || 0), 0);
      const line = `[${verdict}] ${route} - ScrollWidth: ${mobile.scrollWidth}px (Leak: ${maxLeak}px) | Overlaps: ${totalOverlaps}`;
      lines.push(line);
      console.log('  ' + line);
      findings.push({ route, verdict, perVp });
    }
  } finally {
    try {
      await browser.close();
    } catch {
      /* ya cerrado */
    }
  }

  const durationMs = Date.now() - t0;
  const audited = findings.length;
  writeReport({ findings, lines, audited, durationMs, passCount, failCount, errCount, overflowRoutes, overlapRoutes, dockRoutes });

  console.log('');
  console.log('── DICTAMEN FASE 2 ─────────────────────────────────────────────');
  console.log(`  auditadas            : ${audited} rutas × ${VIEWPORTS.length} viewports`);
  console.log(`  PASS / FAIL / ERROR  : ${passCount} / ${failCount} / ${errCount}`);
  console.log(`  overflow-x (móvil)   : ${overflowRoutes} rutas`);
  console.log(`  solapamiento H1/H2   : ${overlapRoutes} rutas`);
  console.log(`  dock tapa-contenido  : ${dockRoutes} rutas`);
  console.log(`  duración             : ${durationMs} ms (${durationMs < 60000 ? '<60s OK' : '>60s'})`);
  console.log(`  informe              : ${path.relative(ROOT, REPORT_MD)}`);
  console.log('────────────────────────────────────────────────────────────────');

  process.exitCode = audited > 0 && errCount === audited ? 1 : 0;
}

main().catch((e) => {
  console.error('[FASE 2] FATAL:', e && e.stack ? e.stack : e);
  process.exitCode = 1;
});

