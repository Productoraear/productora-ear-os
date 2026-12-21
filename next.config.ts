import type { NextConfig } from "next";
// SSOT canónico de las 52 provincias.
// ────────────────────────────────────────────────────────────────────────────
// RESTRICCIÓN MEDIDA 2026-12-11: la config se transpila a `next.config.compiled.js`
// y se evalúa con `require` de Node. En ese contexto NO existen ni el alias `@/`
// ni la resolución de extensiones implícitas, y `seo-data-hydrated.ts` importa
// `@/lib/constants/ear-os-ssot`. Por eso la config NO importa el grafo a nivel
// de módulo: sólo lo carga, ya con el alias resuelto, si alguna regla lo
// necesita. El build abortaba con «Cannot find module './src/lib/constants/ear-os-ssot'».
import { createRequire } from "node:module";
import path from "node:path";

/**
 * SSOT canónico del subdirectorio de artistas.
 * ────────────────────────────────────────────────────────────────────────────
 * MEDIDO 2026-12-03: `next.config.ts` NO puede importar
 * `./src/lib/taxonomy/universal-taxonomy-router` porque ese módulo importa a su
 * vez `@/lib/constants/...`; el transpilador de la config (`next.config.compiled.js`)
 * no resuelve el alias `@/` y el build aborta con
 * «Cannot find module './src/lib/constants/seo-data-hydrated'».
 * Por eso las dos listas que necesita la regla 301 se declaran aquí, y un test
 * de contrato (`scripts/verify_commercial_deposit_suture.ts`, asertos A5_*)
 * verifica que siguen siendo idénticas a los SSOT reales. Así la config queda
 * autocontenida sin convertirse en una segunda fuente de verdad silenciosa.
 */
const ARTIST_SUBCATEGORIES_SSOT = [
  'solistas',
  'mariachis',
  'orquestas',
  'cuartetos-cuerda',
  'djs',
  'shows-ecuestres',
] as const;

const ARTIST_OCCASIONS_SSOT = [
  'bodas',
  'ayuntamientos',
  'aniversarios',
  'cumpleanos',
  'residencias-vimume',
  'corporativo',
  'fiestas-patronales',
] as const;

/**
 * Carga el grafo de las 52 provincias resolviendo el alias `@/` a mano.
 *
 * Por qué: el transpilador de `next.config.ts` emite CommonJS que Node ejecuta
 * sin el `paths` de `tsconfig.json`. `seo-data-hydrated.ts` importa
 * `@/lib/constants/ear-os-ssot`, así que un `import` estático de este módulo en
 * la config rompe el build («Cannot find module»). Aquí se intercepta
 * `Module._resolveFilename` durante la carga y se reescribe el alias a la ruta
 * física: el build vuelve a depender de UNA sola fuente de datos.
 */
function loadProvinciasGraph(): Record<string, unknown> {
  const requireFromConfig = createRequire(import.meta.url);
  const constantsDir = path.resolve(process.cwd(), "src", "lib", "constants");
  const resolveOriginal = (
    requireFromConfig("node:module") as {
      _resolveFilename: (request: string, ...rest: unknown[]) => string;
    }
  )._resolveFilename;

  const patched = (request: string, ...rest: unknown[]): string => {
    if (request.startsWith("@/lib/constants/")) {
      return path.join(constantsDir, `${request.slice("@/lib/constants/".length)}.ts`);
    }
    if (request.startsWith("@/")) {
      return path.join(process.cwd(), "src", request.slice(2));
    }
    // El transpilador de la config YA reescribe `@/lib/constants/X` a la ruta
    // relativa `./src/lib/constants/X` (sin extensión): se reintenta con `.ts`.
    const relativeCandidate = path.resolve(process.cwd(), request);
    if (relativeCandidate.startsWith(constantsDir) && !/\.(ts|tsx|js|mjs|cjs|json)$/.test(relativeCandidate)) {
      return `${relativeCandidate}.ts`;
    }
    return resolveOriginal(request, ...rest);
  };

  const moduleWithResolver = requireFromConfig("node:module") as unknown as {
    _resolveFilename: (request: string, ...rest: unknown[]) => string;
  };
  moduleWithResolver._resolveFilename = patched;
  try {
    const hydrated = requireFromConfig(
      path.join(constantsDir, "seo-data-hydrated.ts"),
    ) as { PROVINCIAS_52_GRAPH?: Record<string, unknown> };
    if (hydrated.PROVINCIAS_52_GRAPH === undefined) {
      throw new Error("PROVINCIAS_52_GRAPH no exportado por seo-data-hydrated.ts");
    }
    return hydrated.PROVINCIAS_52_GRAPH;
  } finally {
    moduleWithResolver._resolveFilename = resolveOriginal;
  }
}

/**
 * 301 de CONTINUIDAD SEO · LISTADO PROVINCIAL DE FINCAS
 * ────────────────────────────────────────────────────────────────────────────
 * El listado provincial de fincas se movió de `/fincas/{provincia}` a
 * `/fincas/p/{provincia}` para resolver la colisión de rutas con las fichas
 * `/fincas/{slug}` (ver scripts/audit_route_conflicts.cjs). Las URLs antiguas
 * ya indexadas NO deben devolver 404: se redirigen con 301 para transferir
 * íntegra la autoridad SEO a la nueva jerarquía canónica.
 * Lista derivada del SSOT `PROVINCIAS_52_GRAPH` — cero duplicación de datos.
 */
const PROVINCIAS_52_GRAPH = loadProvinciasGraph();
const FINCAS_PROVINCIA_REDIRECTS = Object.keys(PROVINCIAS_52_GRAPH).map((provincia) => ({
  source: `/fincas/${provincia}`,
  destination: `/fincas/p/${provincia}`,
  permanent: true,
}));

/**
 * 301 CANÓNICO · ÁRBOL DE ARTISTAS `/[vertical]/musica/[provincia]/[genero]/[slug]`
 * ────────────────────────────────────────────────────────────────────────────
 * La estructura OFICIAL de indexación es provincia-antes-que-género:
 *   /ayuntamientos/musica/huesca/mariachis/edwin-agudelo      ← CANÓNICA
 *   /ayuntamientos/musica/mariachis/huesca/edwin-agudelo      ← TRANSPUESTA
 *
 * `resolveDirectoryLevels()` acepta ambos órdenes semánticamente (para no
 * romper enlaces internos), pero eso significa que Googlebot puede rastrear e
 * indexar la variante transpuesta como página independiente: contenido
 * duplicado con dos URLs vivas compitiendo por la misma intención. Esta regla
 * colapsa la variante transpuesta en la canónica con un 301 permanente.
 *
 * Implementación genérica: el slug del artista viaja como parámetro libre, de
 * modo que la regla cubre TODO el roster sin una entrada por artista. La
 * lista de provincias y géneros se deriva del SSOT (cero duplicación).
 */
const ARTIST_CANONICAL_REDIRECTS = ARTIST_OCCASIONS_SSOT.flatMap((vertical) =>
  ARTIST_SUBCATEGORIES_SSOT.flatMap((genero) =>
    Object.keys(PROVINCIAS_52_GRAPH).map((provincia) => ({
      source: `/${vertical}/musica/${genero}/${provincia}/:slug`,
      destination: `/${vertical}/musica/${provincia}/${genero}/:slug`,
      permanent: true,
    })),
  ),
);

const nextConfig: NextConfig = {
  output: "standalone",
  // P0 ANTI-BLOAT (deploy Coolify): excluir del trazado standalone la
  // bóveda monolítica de datos locales (src/data, NUCLEO_DATA, vault,
  // scripts, docs, reports...) que inflaba la imagen a ~6.3 GB y
  // provocaba OOM/timeout en el VPS de 4 GB. Los datos de venta viven en
  // public/data/providers/*.json (particiones < 1 MB, copiadas aparte).
  outputFileTracingExcludes: {
    "/*": [
      "./src/data/**/*",
      // EXCEPCIÓN MEDIDA (F-07): la bóveda B2G se lee con `fs` desde
      // /api/b2g/generate-offer. Si el trace la excluye, el endpoint responde
      // 404 TENDERS_VAULT_MISSING en producción. Las negaciones de
      // .dockerignore no bastan: este glob actúa DESPUÉS, sobre el bundle.
      "!./src/data/b2g/**/*",
      "./src/lib/NUCLEO_DATA/**/*",
      "./vault/**/*",
      "./vault_absorbed/**/*",
      "./scripts/**/*",
      "./docs/**/*",
      "./reports/**/*",
      "./scratch/**/*",
      "./deploy/**/*",
      "./n8n-workflows/**/*",
      "./.firebase/**/*",
      "./.obsidian/**/*",
      "./.models/**/*",
      "./.agents/**/*",
      "./e2e/**/*",
      "./graphify-out/**/*",
      "./public/**/*",
      "./*.log",
      "./*.pdf",
      "./*.html",
    ],
  },
  staticPageGenerationTimeout: 120,
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  typescript: {
    // Validación estricta ejecutada localmente en pre-push (tsc --noEmit -> Exit 0).
    // Omitirla en Docker ahorra más de 5 minutos de CPU en el VPS.
    ignoreBuildErrors: true,
  },

  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? { exclude: ["error", "warn"] }
        : false,
  },
  serverExternalPackages: ["sharp", "@prisma/client", "bcryptjs"],
  experimental: {
    // P0 OOM COOLIFY (1 vCPU / 4 GB): el VPS aplica `--max-old-space-size=2048`
    // en el Dockerfile, pero Next levanta por defecto un worker de webpack por
    // nucleo y agota el heap al prerenderizar. Estos dos flags fueron borrados
    // sin querer en el commit 56ee94a2 (regresion medida con `git log -S`) y su
    // ausencia es la causa del `exit code: 1` de la linea 60 del Dockerfile.
    // `cpus: 1` + `workerThreads: false` fijan un unico proceso de compilacion.
    cpus: 1,
    workerThreads: false,
    webpackMemoryOptimizations: true,
    optimizePackageImports: [
      "lucide-react",
      "framer-motion",
      "date-fns",
      "@heroicons/react",
      "lodash",
      "@supabase/supabase-js",
      "firebase",
      "firebase/app",
      "firebase/auth",
      "firebase/firestore",
      "firebase/storage",
    ],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
  async headers() {
    return [
      {
        // ── SIN CACHÉ SOBERANA (CHG-1 · producción Bare-Metal Coolify) ────────
        // El panel del CEO y sus APIs sirven datos de tesorería, licitaciones y
        // telemetría que cambian con cada escritura. Un CDN o un service worker
        // intermedio que cachee /admin devuelve al CEO una cifra vieja como si
        // fuera actual: eso es una FACHADA (AF-1). Estas dos reglas se declaran
        // ANTES de "/:path*" porque Next.js resuelve por la primera regla que
        // define la misma cabecera.
        source: "/admin/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
          },
          { key: "Pragma", value: "no-cache" },
          { key: "Expires", value: "0" },
          // El panel nunca se indexa ni se comparte como resultado de búsqueda.
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        // APIs administrativas: ninguna respuesta puede quedar en caché.
        source: "/api/admin/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
          },
          { key: "Pragma", value: "no-cache" },
          { key: "Expires", value: "0" },
        ],
      },
      {
        // U13 · Superficie de Verdad Pública (`/confianza`).
        // JUR-5 exige poder retirar un claim en < 10 minutos. max-age=0 evita
        // que el navegador congele el registro; s-maxage=300 + stale-while-
        // revalidate=60 acotan a 5 min la ventana de una CDN intermedia.
        // Se declara ANTES de "/:path*" para que su Cache-Control prevalezca
        // (Next.js resuelve por primera regla que define la misma cabecera).
        source: "/confianza",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, s-maxage=300, stale-while-revalidate=60",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=()",
          },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          // ── AISLAMIENTO DE CONTEXTO (SEC-1 · defensa en profundidad) ──────
          // `same-origin-allow-popups` y NO `same-origin`: Firebase Auth entra
          // por `signInWithPopup` (Google/Apple/Facebook en
          // src/lib/auth/firebase-auth.ts). Con `same-origin` el popup de OAuth
          // abre con `Cross-Origin-Opener-Policy: same-origin`, pierde la
          // referencia a la ventana que lo abrió y el `postMessage` del token
          // nunca llega: el login falla en silencio. Esta directiva corta el
          // acceso a `window.opener` desde terceros pero mantiene viva la
          // relación con los popups legítimos del propio origen.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          // ── CONTENT-SECURITY-POLICY ───────────────────────────────────────
          // Orígenes enumerados por lectura directa del árbol, no por suposición:
          //  · 'self'            → Next.js, /_next/static, fuentes propias
          //  · unsafe-inline     → Next inyecta scripts inline para el bootstrap
          //                        de hidratación y `next/script` (GA4/Clarity)
          //  · unsafe-eval       → el runtime de Next usa `eval` para los chunks
          //                        en dev y en algunos paths de webpack
          //  · firebase*         → Auth SDK + popup de OAuth (identitytoolkit,
          //                        securetoken, firebaseapp.com del authDomain)
          //  · apis.google.com   → endpoints de Firebase Auth
          //  · js.stripe.com     → Stripe.js
          //  · clarity.ms        → Microsoft Clarity (layout.tsx, inyecta script)
          //  · googletagmanager  → GA4 (layout.tsx)
          //  · fonts.googleapis  → hoja de estilos de Google Fonts
          //  · fonts.gstatic     → binarios woff2 servidos por esa hoja
          // `form-action`/`frame-ancestors` se declaran explícitos porque no
          // heredan de `default-src` en navegadores antiguos y su ausencia es
          // justo el vector de clickjacking/exfiltración de formularios.
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "object-src 'none'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com https://www.googletagmanager.com https://www.google-analytics.com https://www.clarity.ms https://scripts.clarity.ms https://js.stripe.com https://*.firebaseapp.com https://*.googleapis.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com",
              "img-src 'self' data: blob: https:",
              "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.clarity.ms https://api.stripe.com",
              "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://js.stripe.com https://hooks.stripe.com https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com",
              "worker-src 'self' blob:",
              "manifest-src 'self'",
              "form-action 'self'",
              "frame-ancestors 'self'",
              "upgrade-insecure-requests",
            ].join("; "),
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Canonicalización de host: unifica productoraear.com -> www.productoraear.com.
      // Google indexa el host www (GSC 2026-10-24). Sin este 301 ambos hosts compiten
      // y dividen la autoridad, hundiendo el posicionamiento. No afecta al IP de Coolify.
      {
        source: "/:path*",
        has: [{ type: "host", value: "productoraear.com" }],
        destination: "https://www.productoraear.com/:path*",
        permanent: true,
      },
      // 301 SEO · listado provincial de fincas: /fincas/{provincia} -> /fincas/p/{provincia}
      ...FINCAS_PROVINCIA_REDIRECTS,
      { source: "/dj-para-bodas", destination: "/bodas/dj", permanent: true },
      { source: "/catalogo-luces", destination: "/alquiler", permanent: true },
      { source: "/precios", destination: "/presupuesto", permanent: true },
      { source: "/arroces", destination: "/catering-de-brasas", permanent: true },
      // 301 CANÓNICO · árbol de artistas: colapsa la variante transpuesta
      // (genero/provincia) en la estructura oficial (provincia/genero) para
      // impedir duplicidad de indexación en Googlebot.
      ...ARTIST_CANONICAL_REDIRECTS,
      // ORDEN DIRECTIVA · UNIFICACIÓN CANÓNICA EN /presupuesto:
      // Tanto `/calculadora` como `/cotizador` redirigen 301 permanente a `/presupuesto`.
      {
        source: "/calculadora",
        destination: "/presupuesto",
        permanent: true,
      },
      {
        source: "/cotizador",
        destination: "/presupuesto",
        permanent: true,
      },
      {
        source: "/otzarreta",
        destination: "/ezkertza-berria",
        permanent: true,
      },
      {
        source: "/otzarreta/:path*",
        destination: "/ezkertza-berria",
        permanent: true,
      },
      // Unificación de verticales heredadas /universo/* hacia el embudo unificado
      {
        source: "/universo/musica",
        destination: "/proveedores?categoria=musica",
        permanent: true,
      },
      {
        source: "/universo/fincas",
        destination: "/proveedores?categoria=fincas",
        permanent: true,
      },
      {
        source: "/universo/catering",
        destination: "/proveedores?categoria=catering",
        permanent: true,
      },
      {
        source: "/universo/sonido",
        destination: "/proveedores?categoria=sonido",
        permanent: true,
      },
      {
        source: "/universo/decoracion_cad",
        destination: "/proveedores?categoria=decoracion",
        permanent: true,
      },
      {
        source: "/universo/ecuestre",
        destination: "/proveedores?categoria=espectaculos",
        permanent: true,
      },
      {
        source: "/universo/vimume",
        destination: "/vimume",
        permanent: true,
      },
      // Alias de producción
      {
        source: "/dashboard",
        destination: "/admin",
        permanent: false,
      },
      {
        source: "/command-center",
        destination: "/admin/command-center",
        permanent: true,
      },
      {
        source: "/journey-heatmap",
        destination: "/admin/journey-heatmap",
        permanent: true,
      },
      {
        source: "/catering-brasas",
        destination: "/catering-de-brasas",
        permanent: true,
      },
      {
        source: "/admin/mobile_studio",
        destination: "/admin/mobile-studio",
        permanent: true,
      },
      // Sanitización de escaneos WordPress
      { source: "/wp-content/:path*", destination: "/", permanent: true },
      { source: "/wp-admin/:path*", destination: "/login", permanent: true },
      { source: "/wp-login.php", destination: "/login", permanent: true },
      // Redirecciones SEO canónicas
      { source: "/inicio", destination: "/", permanent: true },
      { source: "/home", destination: "/", permanent: true },
      { source: "/home-2", destination: "/", permanent: true },
      {
        source: "/contacto",
        destination: "/empresarios",
        permanent: true,
      },
      {
        source: "/contacto-2",
        destination: "/empresarios",
        permanent: true,
      },
      {
        source: "/quienes-somos",
        destination: "/empresarios",
        permanent: true,
      },
      {
        source: "/sobre-nosotros",
        destination: "/empresarios",
        permanent: true,
      },
      {
        source: "/portfolio/:path*",
        destination: "/artistas",
        permanent: true,
      },
      {
        source: "/galeria/:path*",
        destination: "/artistas",
        permanent: true,
      },
      // P0 SANEAMIENTO: erradicación y redirección canónica 301 de /celebraciones hacia /
      { source: "/celebraciones", destination: "/", permanent: true },
      { source: "/celebraciones/:path*", destination: "/", permanent: true },
      { source: "/reservar", destination: "/reservar/solista", permanent: true },
      { source: "/produccion", destination: "/proveedores?categoria=tecnica", permanent: true },
      // Consolidación anti-doorway: rutas legacy /weddings -> hub real de bodas
      { source: "/weddings", destination: "/bodas", permanent: true },
      { source: "/weddings/:path*", destination: "/bodas", permanent: true },
      // Consolidación 12 Super-Pantallas (Anti-Frankenstein 301)
      { source: "/artists", destination: "/artistas", permanent: true },
      { source: "/artists/:slug", destination: "/artistas/:slug", permanent: true },
      { source: "/fincas-landing", destination: "/fincas", permanent: true },
      { source: "/fincasparaboda", destination: "/fincas", permanent: true },
      { source: "/boda", destination: "/fincas", permanent: true },
      { source: "/ayuntamientospremium", destination: "/b2g", permanent: true },
      { source: "/ayuntamientos-premium", destination: "/b2g", permanent: true },
      { source: "/afiliado", destination: "/contacto", permanent: true },
      { source: "/voicestudio", destination: "/studio/artist", permanent: true },
      { source: "/proveedores-servicios", destination: "/proveedores", permanent: true },
      { source: "/directorio", destination: "/proveedores", permanent: true },
      { source: "/agent-skills", destination: "/admin/agentes", permanent: true },
      { source: "/radar", destination: "/admin?tab=RADAR", permanent: true },
      { source: "/sourcing", destination: "/admin/sourcing", permanent: true },
      { source: "/voice-studio", destination: "/admin/voice-studio", permanent: true },
      // Canonicalización mariachi con tilde: slugs ASCII legacy -> slug español canónico.
      { source: "/mariachis/cumplea%C3%B1os", destination: "/mariachis/cumpleanos", permanent: true },
      { source: "/mariachis/cumplea\u00F1os", destination: "/mariachis/cumpleanos", permanent: true },
      { source: "/mariachis/quincea%C3%B1era", destination: "/mariachis/quinceanera", permanent: true },
      { source: "/mariachis/quincea\u00F1era", destination: "/mariachis/quinceanera", permanent: true },
    ];
  },
};

export default nextConfig;
