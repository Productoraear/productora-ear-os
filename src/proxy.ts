/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · PROXY GLOBAL (convención Next.js 16) — antes `src/middleware.ts`
 * ════════════════════════════════════════════════════════════════════════════
 * MIGRACIÓN 2026-12-03 (bloqueante de compilación, medido en esta sesión):
 *   Next.js 16.3.5 renombró la convención `middleware.ts` → `proxy.ts` y
 *   `npm run build` abortaba con Exit 1:
 *     "⨯ The "middleware" file convention is deprecated.
 *        Please use "proxy" instead."
 *   Guía oficial (node_modules/next/dist/docs, convención `proxy`):
 *     admite export por defecto o export nombrado `proxy`, y `config.matcher`
 *     conserva idéntica semántica.
 *   Se conserva el alias `export const middleware = proxy` para no romper
 *   `scripts/verify_middleware_reachability.ts:21`, que lo importa por nombre.
 *
 * Cambio de runtime declarado (mismo documento de migración, v16.0.0):
 *   `proxy` corre por defecto en Node.js (antes Edge). Este módulo sólo usa
 *   APIs isomorfas (`NextResponse`, `NextRequest`, `URL`, `URLSearchParams`),
 *   por lo que es válido en ambos runtimes.
 *
 * LÓGICA DE NEGOCIO: SIN CAMBIOS respecto al `middleware` anterior.
 * ════════════════════════════════════════════════════════════════════════════
 */
import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SCLASS_12_FINCAS_HOMOLOGADAS } from '@/lib/constants/fincas-catalog';
import {
  resolveVerticalFromHost,
  isPathAllowedForVertical,
  checkVerticalCircuitBreaker,
} from '@/lib/domains/sovereign-domain-registry';
import {
  resolveCanonicalTaxonomyRedirect,
  resolveLegacyRouteAlias,
} from '@/lib/routing/legacy-route-aliases';

/**
 * EAR OS Proxy (S-Class)
 * - P0: Aislamiento y enrutamiento Multi-Dominio (W49_T02)
 *   Inyecta x-ear-vertical y x-ear-vertical-name, valida rutas permitidas por vertical
 *   y gestiona el circuit-breaker independiente sin tumbar el resto del ecosistema.
 * - P0: Blindaje del shell de administración (/admin/:path* y /command-center)
 *   verificando la session cookie (Firebase __session o ear_admin_token + ear_role).
 * - Atribución de afiliados (Split 80/10/10): /f/[code] y ?ref=[code].
 */
/**
 * Roles con acceso al shell privado (back-office y portales de artista).
 * Lista cerrada y sin duplicados: `hasValidAdminSession` exige token Y uno de
 * estos roles. Un rol desconocido (= cookie manipulada) no abre nada.
 */
const ADMIN_ROLES: readonly string[] = ['admin', 'editor', 'artist', 'provider'];

const ADMIN_PATHS: readonly string[] = [
  '/admin',
  '/command-center',
  '/panel',
  // — Portales privados con sesión obligatoria (P0 2026-12-12) —
  //   Estaban en `ROUTE_GATING_BYPASS_PREFIXES` + `CERTIFIED_PRODUCTION_ROUTES`
  //   pero NO en `ADMIN_PATHS`: un visitante anónimo los veía abiertos (SIN
  //   sesión) hasta que la página resolvía por su cuenta. Aquí el proxy los
  //   replega a `/login?from=…` ANTES de renderizar (SEC-1: default-deny).
  '/portal/artista',
  '/portal/alquileres',
  '/artist',
  '/dashboard/paciente-cero',
  '/studio/artist',
];
const FIREBASE_SESSION_COOKIE = '__session';
const EAR_ADMIN_TOKEN_COOKIE = 'ear_admin_token';
const EAR_ROLE_COOKIE = 'ear_role';
const AFFILIATE_COOKIE = 'ear_affiliate_code';
const AFFILIATE_CLICK_ID_COOKIE = 'ear_aff_cid';
const AFFILIATE_WINDOW_SECONDS = 90 * 86_400;
const SUB_ID_SAFE_RE = /^[a-zA-Z0-9_-]{1,64}$/;

const AFFILIATE_CLICK_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: AFFILIATE_WINDOW_SECONDS,
};

async function createSignedClickCookieValue(clickId: string): Promise<string> {
  const secret = process.env.AFFILIATE_S2S_SECRET || process.env.N8N_DISPATCH_SECRET || '';
  if (!secret || secret.length < 8) {
    return clickId;
  }
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(clickId));
  const sigHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${clickId}.${sigHex}`;
}

function collectSafeSubParams(searchParams: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ['sub1', 'sub2', 'sub3', 'sub4', 'sub5'] as const) {
    const val = searchParams.get(key)?.trim();
    if (val && SUB_ID_SAFE_RE.test(val)) {
      out[key] = val;
    }
  }
  return out;
}

const AFFILIATE_COOKIE_OPTIONS = {
  httpOnly: false,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 60 * 60 * 24 * 30, // 30 días de atribución
};

/**
 * ════════════════════════════════════════════════════════════════════════════
 * ROUTE-GATING · DARK LAUNCHING (SUELO DE MARMOL)
 * ════════════════════════════════════════════════════════════════════════════
 * Lista blanca de rutas certificadas para clientes e inversores. Cualquier
 * ruta en taller que NO figure aquí se repliega con 307 a `/celebraciones`
 * (o a `/` si la propia ruta de destino no fuese certificada): cero 404
 * visibles, cero páginas a medio construir expuestas en producción.
 *
 * INVARIANTES:
 *   · El gating es FAIL-OPEN SOLO para `/api`, `/_next`, assets y `/admin`:
 *     el escaparate se blinda, la telemetría y el back-office no se rompen.
 *   · Las rutas certificadas se comparan por PREFIJO SEGMENTADO
 *     (`/presupuesto/x` cuenta como `/presupuesto`), nunca por `startsWith`
 *     crudo — de lo contrario `/presupuesto-oculto` colaría.
 *   · `307` (no 301): preserva método y cuerpo, y no se cachea como permanente
 *     mientras la ruta siga en taller.
 *
 * P0 · 2026-11-27 · APERTURA DE TRÁFICO PÚBLICO CANÓNICO (Directiva CEO):
 *   La contención de dark-launch replegaba con 307 a `/` landings públicas
 *   legítimas (bodas, fincas, artistas, proveedores, seating-planner,
 *   presupuesto, experiencia, reservar, licitaciones) porque sus prefijos no
 *   constaban como certificados. Se certifican esos prefijos para permitir el
 *   paso TRANSPARENTE (`NextResponse.next()`) al App Router.
 *   La protección ESTRICTA (sesión activa → `/login`) permanece EXCLUSIVAMENTE
 *   sobre `/admin/**` y `/command-center` (ver `ADMIN_PATHS` +
 *   `hasValidAdminSession`): el gating cosmético nunca es una frontera de
 *   seguridad, sólo evita 404 de páginas en taller.
 * ════════════════════════════════════════════════════════════════════════════
 */
const CERTIFIED_PRODUCTION_ROUTES: readonly string[] = Object.freeze([
  '/',
  // — Hub maestro y escaparate —
  '/gobiernos',
  '/celebraciones',
  '/profesionales',
  '/en',
  // `/restaurante-otzarreta` es un alias que hace `redirect('/otzarreta')`
  // (src/app/(public)/restaurante-otzarreta/page.tsx). Sin certificar el
  // destino, el viaje era alias → /otzarreta → GATE → /celebraciones: la ficha
  // insignia del asador NUNCA llegaba a un cliente real (medido en producción
  // el 2026-11-21). Se certifica el destino para que el alias aterrice en la ficha.
  '/restaurante-otzarreta',
  // — Landings públicas canónicas (P0 2026-11-27) —
  '/bodas',
  '/fincas',
  '/artistas',
  '/mariachis',
  '/proveedores',
  '/seating-planner',
  '/presupuesto',
  '/cotizador',
  '/calculadora',
  '/experiencia',
  '/licitaciones',
  // — Páginas públicas vivas del navbar / footer (P0 2026-12-04: cero 307/404) —
  '/vimume',
  '/alianzas',
  '/simulacion-mariachis',
  '/alquiler-equipos-sonido-audiovisuales',
  '/alquiler',
  '/alquiler-pantallas-led-madrid',
  '/arroces',
  '/catering-de-brasas',
  '/aviso-legal',
  '/privacidad',
  '/cookies',
  '/confianza',
  '/eventos',
  '/evento',
  '/mi-evento',
  '/about',
  '/nosotros',
  '/lab',
  '/contacto',
  '/productora-ear',
  '/servicios',
  '/empresarios',
  '/reclamar-perfil',
  '/afiliados',
  '/f',
  '/despeinadas',
  '/directorio',
  '/academia',
  '/rider-tecnico',
  '/instituciones',
  '/soberania-tecnica',
  '/b2g',
  '/comparar',
  '/arsenal',
  '/blog',
  '/valorar',
  // — Mapa web y rutas públicas conectadas en Bloque S4 (cero 307) —
  '/mapa-web',
  '/encargos',
  '/sonometro',
  '/musica',
  '/infraestructura',
  '/journal',
  '/proyectos',
  // — Directorio multi-ocasión de artistas (Directiva CEO §1): la MISMA plantilla
  //   `/[ocasion]/musica/...` sirve bodas, ayuntamientos (B2G · Art. 118 LCSP),
  //   aniversarios, cumpleaños y residencias VIMUME (protocolo 40 Hz). —
  '/ayuntamientos',
  '/aniversarios',
  '/cumpleanos',
  '/residencias-vimume',
  // — Portales del Doble Túnel Cognitivo (DIRECTIVA CEO 2026-12-03 §3) —
  //   Cada portal de la Home (`home-acts-store.ts` → HOME_ACT_PORTAL_ROUTES)
  //   apunta a `/universo/<vertical>`. Sin certificarlos, el botón «Explorar
  //   Universo de …» del Acto I caía en el GATE (307 → `/`) y el portal nunca
  //   se abría al cliente: clic muerto en una ruta que vende (INV-09).
  //   El prefijo cubre las 7 verticales reales de `src/app/universo/[vertical]`;
  //   una vertical inexistente la resuelve el App Router con `notFound()`.
  '/universo',
  // — Funnel de reserva (paso transparente, cualquier subruta canónica) —
  '/reservar',
  '/reservar/solista',
  '/booking/accept',
  '/checkout',
  // — Agenda y fichas —
  '/ezkertza-berria',
  '/otzarreta',
  '/calendario',
  // — Acceso y portal —
  '/portal/proveedor',
  '/login',
  '/portal/artista',
  '/portal/alquileres',
  '/artist',
  '/dashboard/paciente-cero',
  '/studio/artist',
]);

/** Rutas que escapan al gating aunque no estén certificadas (back-office y assets). */
const ROUTE_GATING_BYPASS_PREFIXES: readonly string[] = Object.freeze([
  '/api',
  '/_next',
  '/admin',
  '/command-center',
  '/favicon.ico',
  '/robots.txt',
  '/sitemap.xml',
  '/sitemaps',
  '/manifest.webmanifest',
  '/portal/artista',
  '/portal/alquileres',
  '/artist',
  '/dashboard/paciente-cero',
  '/studio/artist',
]);

function isCertifiedRoute(pathname: string): boolean {
  // La raíz sólo coincide exactamente: `/` como prefijo certificaría todo.
  if (pathname === '/') {
    return true;
  }
  return CERTIFIED_PRODUCTION_ROUTES.some(
    (route) => route !== '/' && (pathname === route || pathname.startsWith(`${route}/`))
  );
}

/**
 * Huellas de las rutas dinámicas certificadas (`/calendario/[kind]/[slug]`).
 * Se comparan contra la ruta REAL; comparar la plantilla literalmente nunca
 * coincide con una URL viva y dejaría el calendario fuera del gating.
 */
const CERTIFIED_DYNAMIC_ROUTE_PATTERNS: readonly RegExp[] = Object.freeze([
  /^\/calendario\/[^/]+\/[^/]+\/?$/,
]);

function matchesCertifiedDynamicRoute(pathname: string): boolean {
  return CERTIFIED_DYNAMIC_ROUTE_PATTERNS.some((pattern) => pattern.test(pathname));
}

/**
 * ¿La ruta aterriza en un page.tsx REAL del App Router?
 *
 * Guarda estructural (P0 2026-11-21): `startsWith(prefix)` certificaba también
 * URLs hijas inexistentes (`/proveedores/loquesea`), que el cliente veía como
 * 404 dentro de una superficie que se declara certificada. Se mantiene una
 * lista explícita por razones de coste (sin fs): sólo los segmentos
 * que existen en disco como páginas públicas y que queremos abrir al cliente.
 */
function isKnownPublicSegment(pathname: string): boolean {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length <= 1) return false;
  const [head, second] = segments;
  if (head === 'proveedores') {
    // /proveedores/[slug] (ficha) y /proveedores/dashboard. Nunca rutas de admin.
    return segments.length === 2 && second !== 'dashboard';
  }
  if (head === 'fincas') {
    return segments.length === 2;
  }
  if (head === 'calendario') {
    return matchesCertifiedDynamicRoute(pathname);
  }
  return false;
}

function isRouteGatingBypassed(pathname: string): boolean {
  return ROUTE_GATING_BYPASS_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`) || pathname.startsWith(prefix)
  );
}

function isFileRequest(pathname: string): boolean {
  // Assets estáticos servidos desde /public (logos, imágenes, fuentes).
  return /\.[a-z0-9]{2,5}$/i.test(pathname);
}

function isProtectedAdminPath(pathname: string): boolean {
  return ADMIN_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

function hasValidAdminSession(request: NextRequest): boolean {
  const firebaseSession = request.cookies.get(FIREBASE_SESSION_COOKIE)?.value;
  if (firebaseSession) {
    return true;
  }

  const token = request.cookies.get(EAR_ADMIN_TOKEN_COOKIE)?.value;
  const role = request.cookies.get(EAR_ROLE_COOKIE)?.value;
  return Boolean(token) && ADMIN_ROLES.some((allowed) => role === allowed);
}

function normalizeProviderSlugToken(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

let cachedProviderSlugs: Set<string> | null = null;

function getKnownProviderSlugs(): Set<string> | null {
  if (cachedProviderSlugs !== null) return cachedProviderSlugs;
  try {
    const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'data', 'providers');
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) return null;
    const files = fs
      .readdirSync(/*turbopackIgnore: true*/ dir)
      .filter((name) => name.endsWith('.json') && !name.includes('manifest') && !name.includes('index'));
    const slugs = new Set<string>([
      'restaurante-ezkertza-berria',
      'edwin-agudelo',
      'dashboard',
    ]);
    for (const finca of SCLASS_12_FINCAS_HOMOLOGADAS) {
      if (finca.slug) slugs.add(normalizeProviderSlugToken(finca.slug));
    }
    for (const file of files) {
      const fullPath = path.join(/*turbopackIgnore: true*/ dir, file);
      const raw = fs.readFileSync(/*turbopackIgnore: true*/ fullPath, 'utf8');
      const data = JSON.parse(raw) as unknown;
      const items = Array.isArray(data)
        ? data
        : typeof data === 'object' && data !== null && Array.isArray((data as { providers?: unknown[] }).providers)
          ? (data as { providers: unknown[] }).providers
          : typeof data === 'object' && data !== null && Array.isArray((data as { items?: unknown[] }).items)
            ? (data as { items: unknown[] }).items
            : [];
      for (const entry of items) {
        if (typeof entry !== 'object' || entry === null) continue;
        const rec = entry as { slug?: unknown; id?: unknown };
        if (typeof rec.slug === 'string' && rec.slug.trim().length > 0) {
          slugs.add(normalizeProviderSlugToken(rec.slug));
        }
        if (typeof rec.id === 'string' || typeof rec.id === 'number') {
          const idToken = String(rec.id).trim().toLowerCase();
          if (idToken.length > 0) slugs.add(idToken);
        }
      }
    }
    cachedProviderSlugs = slugs;
    return slugs;
  } catch {
    return null;
  }
}

function buildProviderNotFoundHtml(): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="robots" content="noindex, nofollow"/>
  <title>Ruta no encontrada | Productora EAR</title>
  <style>
    body { background: #080807; color: #FFFBF2; font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; box-sizing: border-box; }
    .card { max-width: 520px; width: 100%; background: #11110F; border: 1px solid #2B2A26; border-radius: 2px; padding: 36px; }
    .eyebrow { font-family: monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 0.2em; color: #FFEEC8; margin: 0 0 12px; }
    h1 { font-size: 28px; margin: 0 0 12px; color: #FFFBF2; }
    p { font-size: 14px; line-height: 1.6; color: #BDBAB3; margin: 0 0 24px; }
    a { display: inline-block; padding: 12px 20px; background: #FFEEC8; color: #080807; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; text-decoration: none; border-radius: 2px; }
  </style>
</head>
<body>
  <main class="card">
    <p class="eyebrow">Productora EAR · 404</p>
    <h1>Proveedor no encontrado</h1>
    <p>Esta ficha no existe o ha sido retirada del directorio. Explora el catálogo verificado en las 52 provincias.</p>
    <a href="/proveedores">Ver proveedores</a>
  </main>
</body>
</html>`;
}

/** Página de geo-restricción (CO) — endurecida y sin dependencias externas. */
function buildGeoBlockHtml(): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Acceso Restringido por Zona Geográfica · Productora EAR</title>
  <style>
    body {
      background: #050507;
      color: #f4f4f5;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 24px;
      box-sizing: border-box;
    }
    .card {
      max-width: 520px;
      width: 100%;
      background: #09090d;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 24px;
      padding: 40px 32px;
      text-align: center;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.8);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px;
      border-radius: 9999px;
      background: rgba(239, 68, 68, 0.1);
      border: 1px solid rgba(239, 68, 68, 0.25);
      color: #f87171;
      font-size: 11px;
      font-family: monospace;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 20px;
    }
    h1 {
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
      margin: 0 0 12px;
      color: #ffffff;
    }
    p {
      color: #a1a1aa;
      font-size: 14px;
      line-height: 1.6;
      margin: 0 0 20px;
    }
    .legal-box {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.06);
      border-radius: 12px;
      padding: 14px;
      font-size: 12px;
      color: #71717a;
      line-height: 1.5;
      margin-bottom: 24px;
      text-align: left;
    }
    .cta-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 12px 24px;
      background: #FFEEC8;
      color: #000000;
      font-weight: 700;
      font-size: 13px;
      text-decoration: none;
      border-radius: 12px;
      transition: background 0.2s;
    }
    .cta-btn:hover {
      background: #ffd643;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">
      Geo-Restricción Activa · CO (Colombia)
    </div>
    <h1>Acceso No Disponible en su Territorio</h1>
    <p>
      El acceso a productoraear.com y sus plataformas satélite se encuentra restringido para conexiones detectadas desde Colombia.
    </p>
    <div class="legal-box">
      <strong>Ámbito Contractual Soberano:</strong><br/>
      Nuestros servicios de contratación artística, espacios para bodas y catering operan exclusivamente dentro del territorio nacional de España y el marco regulatorio de la Unión Europea (Art. 118 LCSP).
    </div>
    <a href="https://wa.me/34693693048?text=Consulta%20Institucional%20Internacional" class="cta-btn">
      Atención Centralita (+34 693 693 048)
    </a>
  </div>
</body>
</html>`;
}

export async function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const rawHost = request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host;

  // 0. CANDADO DE SEGURIDAD SSL (HSTS & HTTPS Enforcement)
  // En producción, forzar redirección 301 inmediata si el tráfico entra sin cifrar (HTTP)
  const proto = request.headers.get('x-forwarded-proto');
  const isLocalhost =
    rawHost.includes('localhost') ||
    rawHost.includes('127.0.0.1') ||
    rawHost.includes(':3007') ||
    rawHost.startsWith('82.29.179.172:8000');
  if (proto === 'http' && !isLocalhost) {
    const httpsUrl = new URL(request.url);
    httpsUrl.protocol = 'https:';
    httpsUrl.host = rawHost;
    const sslRedirect = NextResponse.redirect(httpsUrl, 301);
    sslRedirect.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    sslRedirect.headers.set('X-Content-Type-Options', 'nosniff');
    return sslRedirect;
  }

  // 0.5. GEO-BLOQUEO ADVERSARIAL S-CLASS: RESTRICCIÓN DE TRÁFICO DESDE COLOMBIA (CO)
  const clientCountry =
    request.headers.get('cf-ipcountry') ||
    request.headers.get('x-vercel-ip-country') ||
    request.headers.get('x-country-code') ||
    request.headers.get('geoip-country-code') ||
    request.headers.get('x-geo-country');

  if (clientCountry && clientCountry.trim().toUpperCase() === 'CO') {
    if (url.pathname.startsWith('/api/')) {
      return NextResponse.json(
        {
          error: 'GEO_RESTRICTED',
          message: 'Acceso restringido para el territorio de Colombia (CO). Operativa exclusiva en España y UE.',
          country: 'CO',
        },
        {
          status: 403,
          headers: {
            'x-ear-geoblock': 'restricted-territory-CO',
            'x-robots-tag': 'noindex, nofollow',
            'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
            'X-Content-Type-Options': 'nosniff',
          },
        }
      );
    }

    return new NextResponse(buildGeoBlockHtml(), {
      status: 403,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'x-ear-geoblock': 'restricted-territory-CO',
        'x-robots-tag': 'noindex, nofollow',
        'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  // 1. Resolución de la unidad de negocio soberana por Host (W49_T02)
  const vertical = resolveVerticalFromHost(rawHost);

  // 2. Circuit-Breaker por vertical (aislamiento de fallos)
  const circuit = checkVerticalCircuitBreaker(vertical);
  if (!circuit.operational && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/admin')) {
    return new NextResponse(
      `<!DOCTYPE html><html><head><title>Mantenimiento · ${vertical.name}</title><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body style="background:#050507;color:#fff;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;padding:20px;box-sizing:border-box;"><div style="max-width:540px;text-align:center;padding:32px;background:#09090d;border:1px solid rgba(255,255,255,0.1);border-radius:24px;"><h1 style="color:${vertical.themeAccent};font-size:22px;margin-bottom:12px;">${vertical.name}</h1><p style="color:#aaa;font-size:14px;line-height:1.6;margin-bottom:24px;">${circuit.notice || vertical.maintenanceNotice}</p><a href="https://wa.me/34693693048" style="display:inline-block;padding:12px 24px;background:${vertical.themeAccent};color:#000;font-weight:bold;text-decoration:none;border-radius:12px;font-size:13px;">Contactar por WhatsApp (${vertical.conciergePhone})</a></div></body></html>`,
      {
        status: 503,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'x-ear-vertical': vertical.id,
          'x-ear-vertical-status': 'maintenance',
          'retry-after': '300',
        },
      }
    );
  }

  // 2.5. RESOLUCION DE ALIAS LEGACY (REMEDIACION DE COBERTURA GSC · P0 2026-11-27)
  //      Google conserva indexadas 39 URLs historicas (`.antigravity/reports/
  //      gsc_high_opportunity.json`) que hoy morian en 404 (`prov-XXXX`) o
  //      quedaban replegadas al escaparate por el gate de abajo
  //      (`/checkout/presupuesto`, `/arsenal/iluminacion-dmx`). Se desvian con
  //      301 PERMANENTE a una superficie certificada, preservando los parametros
  //      del visitante (utm_*, gclid, ref) sin pisar el destino.
  //      · El mapa de ids opacos (`prov-3446`) es ESTATICO: el Proxy no lee disco,
  //        asi que se genero desde `src/data/all_providers_database.json` y se
  //        congela en `@/lib/routing/legacy-route-aliases`. Un id sin ficha
  //        conocida cae al directorio (`/proveedores`), nunca a un 404.
  //      · `src/app/(public)/proveedores/[slug]/page.tsx` aplica el MISMO
  //        resolutor como defensa en profundidad.
  const legacyAlias: string | null =
    resolveLegacyRouteAlias(url.pathname) ?? resolveCanonicalTaxonomyRedirect(url.pathname);
  if (legacyAlias !== null) {
    const aliasParts: string[] = legacyAlias.split('?');
    const aliasTarget = new URL(aliasParts[0], request.url);
    for (const [key, value] of new URLSearchParams(aliasParts[1] ?? '')) {
      aliasTarget.searchParams.set(key, value);
    }
    url.searchParams.forEach((value, key) => {
      if (!aliasTarget.searchParams.has(key)) aliasTarget.searchParams.set(key, value);
    });
    const aliasResponse = NextResponse.redirect(aliasTarget, 301);
    aliasResponse.headers.set('x-ear-vertical', vertical.id);
    aliasResponse.headers.set('x-ear-legacy-alias', '301-legacy-route');
    return aliasResponse;
  }

  // 3. ROUTE-GATING · DARK LAUNCHING: cualquier ruta no certificada refluye con
  //    307 hacia el escaparate público (cero 404 visibles para cliente o inversor).
  //    Se evalúa ANTES del aislamiento por vertical para que una ruta en taller
  //    no dependa del host: siempre aterriza en suelo de mármol.
  //    Guarda estructural (P0 2026-11-21): el gate sólo puede absorber URLs de
  //    taller que EXISTEN como página. Un prefijo certificado no debe tragarse
  //    rutas hijas inexistentes (`/proveedores/loquesea` → 404 nativo), y las
  //    URLs de conversión vivas (`/proveedores`, `/calendario/[kind]/[slug]`)
  //    jamás deben caer en el escaparate: eso era la canibalización medida.
  const isCertified = isCertifiedRoute(url.pathname) || isKnownPublicSegment(url.pathname);
  if (!isRouteGatingBypassed(url.pathname) && !isFileRequest(url.pathname) && !isCertified) {
    const fallback = '/';
    const gatedResponse = NextResponse.redirect(new URL(fallback, request.url), 307);
    gatedResponse.headers.set('x-ear-vertical', vertical.id);
    gatedResponse.headers.set('x-ear-route-gating', 'redirected-to-certified-route');
    gatedResponse.headers.set('x-ear-route-gating-sank', url.pathname.slice(0, 96));
    return gatedResponse;
  }

  // 4. Aislamiento de rutas por vertical (un visitante de fincasparaboda no entra en /vimume)
  if (!isPathAllowedForVertical(vertical, url.pathname)) {
    const redirectTarget = new URL(vertical.defaultHomePath, request.url);
    const response = NextResponse.redirect(redirectTarget);
    response.headers.set('x-ear-vertical', vertical.id);
    response.headers.set('x-ear-vertical-redirected', 'route-not-allowed-in-vertical');
    return response;
  }

  // Inyectar cabeceras de verticalidad en la petición aguas abajo
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-ear-vertical', vertical.id);
  requestHeaders.set('x-ear-vertical-name', vertical.name);

  // 5. Redirecciones 301 Canónicas hacia el Hub Central de Mariachis (/mariachis)
  if (url.pathname.startsWith('/centralita-mariachis')) {
    const provinceMatch = url.pathname.match(/\/centralita-mariachis\/([^/?#]+)/);
    const targetPath = provinceMatch && provinceMatch[1] && !provinceMatch[1].startsWith('red')
      ? `/mariachis/red/${provinceMatch[1]}`
      : '/mariachis';
    return NextResponse.redirect(new URL(targetPath, request.url), 301);
  }
  if (url.pathname === '/servicios/mariachis' || url.pathname === '/artistas/mariachis') {
    return NextResponse.redirect(new URL('/mariachis', request.url), 301);
  }

  // 5.9. Proveedores dinámicos: solo rechazar slugs vacíos/malformados antes del render.
  //      Los slugs sintácticamente válidos pasan a `proveedores/[slug]/page.tsx`
  //      (force-dynamic), que resuelve JSON estático + `findProviderBySlugServer()` en
  //      PostgreSQL (`ProviderFicha`) y emite `notFound()` real si tampoco existe en BD.
  if (url.pathname.startsWith('/proveedores/')) {
    const segs = url.pathname.split('/').filter(Boolean);
    if (segs.length === 2) {
      let decoded: string | null = null;
      try {
        decoded = decodeURIComponent(segs[1]).trim();
      } catch {
        decoded = null;
      }
      const slugToken = decoded ? normalizeProviderSlugToken(decoded) : '';
      if (!slugToken) {
        return new NextResponse(buildProviderNotFoundHtml(), {
          status: 404,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'x-robots-tag': 'noindex, nofollow',
            'x-ear-vertical': vertical.id,
            'x-ear-not-found': 'provider-slug-invalid',
          },
        });
      }
    }
  }

  // 5.9. Portal del proveedor (Fase 0 · blindaje): sin sesión válida de
  //      back-office ni cookie de proveedor → 307 a `/login?next=/portal/proveedor`.
  //      La página sigue validando el token en tiempo constante (defensa en profundidad).
  if (url.pathname === '/portal/proveedor' || url.pathname.startsWith('/portal/proveedor/')) {
    const hasProviderCookie = Boolean(request.cookies.get('ear_provider_token')?.value);
    if (!hasValidAdminSession(request) && !hasProviderCookie) {
      const loginUrl = new URL('/login', request.url);
      const nextPath = `${url.pathname}${url.search}`;
      loginUrl.searchParams.set('next', nextPath);
      loginUrl.searchParams.set('from', nextPath);
      return NextResponse.redirect(loginUrl, 307);
    }
  }

  // 6. Panel de administración y command-center blindados contra accesos sin sesión.
  if (isProtectedAdminPath(url.pathname)) {
    if (!hasValidAdminSession(request)) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('from', `${url.pathname}${url.search}`);
      const redirectResponse = NextResponse.redirect(loginUrl);
      redirectResponse.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      redirectResponse.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
      redirectResponse.headers.set('X-Content-Type-Options', 'nosniff');
      redirectResponse.headers.set('X-Frame-Options', 'SAMEORIGIN');
      return redirectResponse;
    }
  }

  // 7. Interceptar URLs de referidos / afiliados (ej. productoraear.com/f/MIRAFLORES?sub1=meta_ads)
  if (url.pathname.startsWith('/f/')) {
    const affiliateCode = url.pathname.replace('/f/', '').split('/')[0].toUpperCase();
    const redirectUrl = new URL(`/bodas?aff=${encodeURIComponent(affiliateCode)}`, request.url);
    const safeSubs = collectSafeSubParams(url.searchParams);
    for (const [k, v] of Object.entries(safeSubs)) {
      redirectUrl.searchParams.set(k, v);
    }
    const clickId = `ear_cid_${crypto.randomUUID()}`;
    const signedClickVal = await createSignedClickCookieValue(clickId);

    const response = NextResponse.redirect(redirectUrl);
    response.cookies.set(AFFILIATE_COOKIE, affiliateCode, AFFILIATE_COOKIE_OPTIONS);
    response.cookies.set(AFFILIATE_CLICK_ID_COOKIE, signedClickVal, AFFILIATE_CLICK_COOKIE_OPTIONS);
    response.headers.set('x-ear-vertical', vertical.id);
    response.headers.set('x-ear-click-id', clickId);

    return response;
  }

  // 8. Interceptar links directos de fincas (/fincas/[slug]?ref=[code]&sub1=...)
  if (url.searchParams.has('ref')) {
    const affiliateCode = url.searchParams.get('ref')!.toUpperCase();
    const clickId = `ear_cid_${crypto.randomUUID()}`;
    const signedClickVal = await createSignedClickCookieValue(clickId);
    const response = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });

    response.cookies.set(AFFILIATE_COOKIE, affiliateCode, AFFILIATE_COOKIE_OPTIONS);
    response.cookies.set(AFFILIATE_CLICK_ID_COOKIE, signedClickVal, AFFILIATE_CLICK_COOKIE_OPTIONS);
    response.headers.set('x-ear-vertical', vertical.id);
    response.headers.set('x-ear-click-id', clickId);

    return response;
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set('x-ear-vertical', vertical.id);
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (
    url.pathname.startsWith('/checkout') ||
    (url.pathname === '/presupuesto' && url.search.length > 0)
  ) {
    response.headers.set('X-Robots-Tag', 'noindex, follow');
  }
  return response;
}

/**
 * Alias de compatibilidad: `scripts/verify_middleware_reachability.ts:21`
 * importa `{ middleware }` para ejecutar sus sondas sintéticas.
 * Next.js sólo consume el export `proxy` como convención de fichero.
 */
export const middleware = proxy;

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/ (static files, image optimization, HMR websocket, internal chunks)
     * - favicon.ico (favicon file)
     */
    '/((?!_next/|favicon.ico).*)',
  ],
};



