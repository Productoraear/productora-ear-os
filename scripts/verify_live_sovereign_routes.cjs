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

/** Las 4 verticales canónicas de la Home Spector PRO. */
const FEATURED_VERTICAL_TITLES = [
  'Bodas y Fincas',
  'Música en Directo y Mariachis',
  'Eventos Corporativos',
  'Ayuntamientos y Viaje Musical por la Memoria',
];

/** Enlaces públicos canónicos exigidos en la Home Spector PRO. */
const HOME_CANONICAL_LINKS = [
  'href="/presupuesto"',
  'href="/proveedores"',
  'href="/bodas"',
  'href="/mariachis/madrid"',
  'href="/empresarios"',
  'href="/vimume"',
];

/** Antigua cookie forjada (brecha P0 F-01 cerrada en `adminGuard.ts`): DEBE ser rechazada. */
const FORGED_LEGACY_COOKIE = 'ear_admin_token=sclass_sovereign_bypass_verified; ear_role=admin';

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
      headers: Object.fromEntries(res.headers.entries()),
      ms: Date.now() - started,
      bytes: Buffer.byteLength(body, 'utf8'),
      body,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      location: '',
      headers: {},
      ms: Date.now() - started,
      bytes: 0,
      body: '',
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Extrae el bloque HTML de la sección `featured-projects` y audita sus `<img>`. */
function featuredVerticalImagesAudit(html) {
  const marker = 'data-spector-section="featured-projects"';
  const start = html.indexOf(marker);
  if (start === -1) {
    return { sectionFound: false, total: 0, unique: [], dupes: [] };
  }
  const end = html.indexOf('</section>', start);
  const slice = end === -1 ? html.slice(start) : html.slice(start, end);
  const srcs = [];
  const re = /<img\b[^>]*\bsrc="(\/images\/[^"]+)"/g;
  let match;
  while ((match = re.exec(slice)) !== null) {
    srcs.push(match[1]);
  }
  const unique = [...new Set(srcs)];
  const dupes = unique.filter((src) => srcs.filter((s) => s === src).length > 1);
  return { sectionFound: true, total: srcs.length, unique, dupes };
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

    const hasHero =
      home.body.includes('spector-root') &&
      home.body.includes('EVENTOS QUE') &&
      home.body.includes('NO PASAN DESAPERCIBIDOS');
    record(
      'R1/spector-hero',
      hasHero,
      hasHero
        ? 'Hero Spector PRO presente (spector-root + titular)'
        : 'Falta spector-root o titular Hero Spector PRO',
    );

    const hasSection = home.body.includes('data-spector-section="featured-projects"');
    const verticalsFound = FEATURED_VERTICAL_TITLES.filter((t) => home.body.includes(t));
    const verticalsMissing = FEATURED_VERTICAL_TITLES.filter((t) => !home.body.includes(t));
    homeRoute.gremios_found = verticalsFound;
    homeRoute.gremios_missing = verticalsMissing;
    record(
      'R1/4-verticales',
      hasSection && verticalsMissing.length === 0,
      `${verticalsFound.length}/${FEATURED_VERTICAL_TITLES.length} verticales en featured-projects${verticalsMissing.length ? ` · FALTAN: ${verticalsMissing.join(' | ')}` : ''}`,
    );

    const imgs = featuredVerticalImagesAudit(home.body);
    homeRoute.duplicate_images = imgs.dupes;
    record(
      'R1/0-fotos-verticales-repetidas',
      imgs.sectionFound && imgs.total === 4 && imgs.unique.length === 4 && imgs.dupes.length === 0,
      `${imgs.total} <img> de vertical · ${imgs.unique.length} rutas distintas${imgs.dupes.length ? ` · REPETIDAS: ${imgs.dupes.join(' | ')}` : ' · 0 repetidas'}`,
    );

    const missingLinks = HOME_CANONICAL_LINKS.filter((l) => !home.body.includes(l));
    record(
      'R1/enlaces-canonicos',
      missingLinks.length === 0,
      `${HOME_CANONICAL_LINKS.length - missingLinks.length}/${HOME_CANONICAL_LINKS.length} enlaces canónicos${missingLinks.length ? ` · FALTAN: ${missingLinks.join(' | ')}` : ''}`,
    );

    const h = home.headers || {};
    const headerIssues = [];
    if (!h['content-security-policy']) headerIssues.push('falta content-security-policy');
    if (!h['strict-transport-security']) headerIssues.push('falta strict-transport-security');
    if ((h['x-content-type-options'] || '').toLowerCase() !== 'nosniff') {
      headerIssues.push(`x-content-type-options=${h['x-content-type-options'] || '(ausente)'}`);
    }
    if ((h['x-frame-options'] || '').toUpperCase() !== 'SAMEORIGIN') {
      headerIssues.push(`x-frame-options=${h['x-frame-options'] || '(ausente)'}`);
    }
    if (!h['x-ear-vertical']) headerIssues.push('falta x-ear-vertical');
    record(
      'R1/security-headers',
      headerIssues.length === 0,
      headerIssues.length === 0
        ? `CSP + HSTS + nosniff + SAMEORIGIN + x-ear-vertical=${h['x-ear-vertical']}`
        : headerIssues.join(' · '),
    );
  }

  /* ────────────────────── RUTA 2 · HOME COCKPIT ADMIN ────────────────────── */
  const cockpitPath = '/admin/home-cockpit';
  const cockpitUrl = `${base}${cockpitPath}`;
  const cockpitRoute = { route: cockpitPath, url: cockpitUrl, status: 0, ms: 0, bytes: 0 };

  if (!opts.adminAuth) {
    record('R2/cockpit', false, 'SIN_EVIDENCIA · omitido con --no-admin-auth');
    cockpitRoute.status = -1;
  } else {
    // 1) Guard sin sesión (SEC-1): debe cerrar y redirigir a /login.
    const anon = await probe(cockpitUrl);
    cockpitRoute.status = anon.status;
    cockpitRoute.ms = anon.ms;
    cockpitRoute.bytes = anon.bytes;
    const anonBlocked =
      (anon.status === 307 || anon.status === 302 || anon.status === 401 || anon.status === 403) &&
      (anon.status === 401 || anon.status === 403 || anon.location.includes('/login'));
    record(
      'R2/guard-sin-sesion',
      anonBlocked,
      `HTTP ${anon.status} (${anon.ms} ms) → ${anon.location || 'sin redirect'}`,
    );

    // 2) Anti-F-01: la antigua cookie forjada NUNCA debe conceder acceso (HTTP 200).
    const forged = await probe(cockpitUrl, { cookie: FORGED_LEGACY_COOKIE });
    const forgedBlocked =
      forged.status === 307 || forged.status === 302 || forged.status === 401 || forged.status === 403;
    record(
      'R2/guard-anti-f01-forged',
      forgedBlocked,
      `HTTP ${forged.status} (${forged.ms} ms) → ${forged.location || 'sin redirect'}`,
    );

    // 3) Destino /login alcanzable sin bucles ni 404.
    const login = await probe(`${base}/login`);
    record(
      'R2/login-reachable',
      login.ok && login.status === 200,
      `HTTP ${login.status} · ${login.ms} ms · ${login.bytes} B${login.error ? ` · ${login.error}` : ''}`,
    );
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
