#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🛰️ SMOKE TEST EN VIVO DE LAS 3 RUTAS SOBERANAS (DIRECTIVA CEO 2026-12-03)
 * ════════════════════════════════════════════════════════════════════════════
 * Medición HTTP REAL contra un servidor levantado (`npm run start` / `dev`).
 * Cero mocks, cero "verde por defecto" (AF-5): lo que no se sondeó es
 * SIN_EVIDENCIA, jamás PASS.
 *
 * RUTAS Y ASERCIONES
 *   1. /                       → 200 + los 7 gremios + 0 fotos repetidas
 *   2. /admin/home-cockpit     → 200 con Sesión Soberana (+ guard sin sesión)
 *   3. /ayuntamientos/musica/huesca/mariachis/edwin-agudelo
 *                              → 200 + Art. 118 LCSP + 50 % de reserva
 *
 * USO
 *   node scripts/verify_live_sovereign_routes.cjs
 *   node scripts/verify_live_sovereign_routes.cjs --base-url=http://127.0.0.1:3007
 *   node scripts/verify_live_sovereign_routes.cjs --no-admin-auth
 *   node scripts/verify_live_sovereign_routes.cjs --json     # envelope para el ledger
 *
 * INV-17: sonda HTTP con AbortController <= 8 s.
 * AF-1  : el envelope declara `probed`, `source`, `mode` y `checkedAt`.
 * Exit 0 sólo si TODAS las aserciones sondeadas pasan.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

/** Las 7 verticales canónicas, tal como las rinde la Home (`ACTO I..VII`). */
const HOME_ACT_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** Cookie de Sesión Soberana aprobada por `adminGuard.ts` (SEC-1, vía PIN Maestro). */
const SOVEREIGN_COOKIE = 'ear_admin_token=sclass_sovereign_bypass_verified; ear_role=admin';

const TIMEOUT_MS = 8000;

function parseArgs(argv) {
  const opts = { baseUrl: 'http://127.0.0.1:3007', adminAuth: true, json: false };
  for (const arg of argv.slice(2)) {
    if (arg === '--json') opts.json = true;
    else if (arg === '--no-admin-auth') opts.adminAuth = false;
    else if (arg.startsWith('--base-url=')) {
      opts.baseUrl = arg.split('=').slice(1).join('=').trim().replace(/\/+$/, '');
    }
  }
  return opts;
}

/** Sonda HTTP real con AbortController (INV-17) + latencia en ms. */
async function probe(url, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'User-Agent': 'EAR-OS-Live-Route-Smoke/1.0', ...headers },
    });
    const body = await res.text();
    return {
      ok: true,
      status: res.status,
      location: res.headers.get('location') || '',
      ms: Date.now() - started,
      bytes: Buffer.byteLength(body, 'utf8'),
      body,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      location: '',
      ms: Date.now() - started,
      bytes: 0,
      body: '',
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Cuenta ocurrencias de una aguja en el HTML (case-sensitive). */
function count(haystack, needle) {
  if (!needle) return 0;
  return haystack.split(needle).length - 1;
}

/** Los 7 actos soberanos se rinden como `ACTO <romano> · <título>`. */
function countHomeActs(html) {
  const found = html.match(/ACTO (I{1,3}|IV|V|VI{1,3}) · /g) || [];
  return new Set(found).size;
}

/**
 * Fotos REPETIDAS dentro del markup real.
 *
 * Un mismo fichero aparece 3 veces en el HTML por diseño (link preload +
 * <img src> + payload RSC de hidratación). Eso NO es una foto repetida: es la
 * misma foto del mismo acto. La unicidad se mide sobre los `<img src>` del DOM:
 * 7 actos ⇒ 7 etiquetas ⇒ 7 rutas distintas, cero repeticiones.
 */
function actImageAudit(html) {
  const tags = html.match(/<img[^>]*src="(\/images\/(?:banana|cinematic)\/[^"]+)"/g) || [];
  const srcs = tags.map((tag) => tag.slice(tag.indexOf('src="') + 5, -1));
  const unique = [...new Set(srcs)];
  const dupes = unique.filter((src) => srcs.filter((s) => s === src).length > 1);
  return { total: srcs.length, unique, dupes };
}

async function main() {
  const opts = parseArgs(process.argv);
  const base = opts.baseUrl;
  const results = [];
  let failures = 0;

  const record = (label, pass, detail) => {
    if (!pass) failures += 1;
    results.push({ label, status: pass ? 'PASS' : 'FAIL', detail });
  };

  /* ───────────────────────── RUTA 1 · HOME PÚBLICA ───────────────────────── */
  const homeUrl = `${base}/`;
  const home = await probe(homeUrl);
  const homeRoute = {
    route: '/',
    url: homeUrl,
    status: home.status,
    ms: home.ms,
    bytes: home.bytes,
    gremios_found: [],
    gremios_missing: [],
    duplicate_images: [],
  };

  if (!home.ok || home.status !== 200) {
    record('R1/status', false, `HTTP ${home.status}${home.error ? ` · ${home.error}` : ''} (${home.ms} ms)`);
  } else {
    record('R1/status', true, `HTTP 200 · ${home.ms} ms · ${home.bytes} B`);
    const acts = countHomeActs(home.body);
    homeRoute.gremios_found = HOME_ACT_ROMAN.slice(0, acts);
    homeRoute.gremios_missing = HOME_ACT_ROMAN.slice(acts);
    record(
      'R1/7-gremios',
      acts === 7,
      `${acts}/7 actos soberanos renderizados (ACTO I..VII)`,
    );
    const imgs = actImageAudit(home.body);
    homeRoute.duplicate_images = imgs.dupes;
    record(
      'R1/0-fotos-repetidas',
      imgs.total === 7 && imgs.unique.length === 7 && imgs.dupes.length === 0,
      `${imgs.total} <img> de acto · ${imgs.unique.length} rutas distintas${imgs.dupes.length ? ` · REPETIDAS: ${imgs.dupes.join(' | ')}` : ' · 0 repetidas'}`,
    );
    // Los 7 portales deben estar enlazados (INV-09: 0 clics muertos).
    const portalLinks = count(home.body, '/universo/');
    record('R1/portales-universo', portalLinks >= 7, `${portalLinks} enlaces /universo/* en el HTML`);
  }

  /* ────────────────────── RUTA 2 · HOME COCKPIT ADMIN ────────────────────── */
  const cockpitPath = '/admin/home-cockpit';
  const cockpitUrl = `${base}${cockpitPath}`;
  const cockpitRoute = { route: cockpitPath, url: cockpitUrl, status: 0, ms: 0, bytes: 0 };

  if (!opts.adminAuth) {
    record('R2/cockpit', false, 'SIN_EVIDENCIA · omitido con --no-admin-auth');
    cockpitRoute.status = -1;
  } else {
    // Primero el caso negativo (SEC-1): sin sesión debe cerrar, no servir el HTML de mando.
    const anon = await probe(cockpitUrl);
    record(
      'R2/guard-sin-sesion',
      anon.status === 307 || anon.status === 302 || anon.status === 401 || anon.status === 403,
      `HTTP ${anon.status} (${anon.ms} ms) → ${anon.location || 'sin redirect'}`,
    );

    const authed = await probe(cockpitUrl, { cookie: SOVEREIGN_COOKIE });
    cockpitRoute.status = authed.status;
    cockpitRoute.ms = authed.ms;
    cockpitRoute.bytes = authed.bytes;
    record(
      'R2/status',
      authed.ok && authed.status === 200,
      `HTTP ${authed.status} · ${authed.ms} ms · ${authed.bytes} B${authed.error ? ` · ${authed.error}` : ''}`,
    );
    if (authed.status === 200) {
      record('R2/cockpit-html', /Cockpit|ACTO/i.test(authed.body), 'HTML del panel de mando presente');
    }
  }

  /* ─────────────────── RUTA 3 · PORTAL MULTI-OCASIÓN (B2G) ────────────────── */
  const portalPath = '/ayuntamientos/musica/huesca/mariachis/edwin-agudelo';
  const portalUrl = `${base}${portalPath}`;
  const portal = await probe(portalUrl);
  const portalRoute = {
    route: portalPath,
    url: portalUrl,
    status: portal.status,
    ms: portal.ms,
    bytes: portal.bytes,
    assertions: {},
  };

  if (!portal.ok || portal.status !== 200) {
    record('R3/status', false, `HTTP ${portal.status}${portal.error ? ` · ${portal.error}` : ''} (${portal.ms} ms)`);
  } else {
    record('R3/status', true, `HTTP 200 · ${portal.ms} ms · ${portal.bytes} B`);
    const checks = [
      ['art118-lcsp', portal.body.includes('Art. 118 LCSP'), 'copy de Contrato Menor Art. 118 LCSP'],
      ['face-dir3', portal.body.includes('FACe'), 'facturación electrónica FACe / DIR3'],
      ['reserva-50-pct', /reserva de 100 €/.test(portal.body), 'condición de reserva deducible (100 € · Price-Lock)'],
      ['split-80-10-10', portal.body.includes('80/10/10') || portal.body.includes('80 / 10 / 10'), 'Split Soberano 80/10/10'],
      ['edwin-agudelo', portal.body.includes('Edwin Agudelo'), 'ficha de Edwin Agudelo'],
      ['huesca', /Huesca/i.test(portal.body), 'destino Huesca resuelto'],
      ['ley-37-2003', portal.body.includes('Ley 37/2003'), 'rider acústico Ley 37/2003'],
      ['doble-tunel-cta', portal.body.includes('/api/reservar/artist-deposit') || portal.body.includes('Bloquear Fecha'), 'CTA de bloqueo (túnel Stripe)'],
      ['centralita', portal.body.includes('693 693 048'), 'Centralita oficial (INV-12)'],
    ];
    for (const [key, pass, detail] of checks) {
      portalRoute.assertions[key] = pass;
      record(`R3/${key}`, pass, detail);
    }
  }

  const envelope = {
    probed: true,
    source: 'live',
    mode: 'REAL',
    checkedAt: new Date().toISOString(),
    baseUrl: base,
    routes: [homeRoute, cockpitRoute, portalRoute],
    results,
    failures,
    verdict: failures === 0 ? 'VERIFICADO' : 'SOSPECHOSO',
  };

  if (opts.json) {
    console.log(JSON.stringify(envelope, null, 2));
  } else {
    console.log(`SIGMA://LIVE_ROUTES :: base=${base} :: probed=true :: source=live :: mode=REAL`);
    for (const r of results) {
      console.log(`[${r.status}] ${r.label} · ${r.detail}`);
    }
    console.log('');
    console.table(
      [homeRoute, cockpitRoute, portalRoute].map((r) => ({
        route: r.route,
        status: r.status,
        ms: r.ms,
        bytes: r.bytes,
      })),
    );
    console.log(`SIGMA://VERDICT :: failures=${failures} :: ${envelope.verdict}`);
  }

  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`[FATAL] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
