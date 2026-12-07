import type { MetadataRoute } from 'next';
import { resolveSitemapOrigin } from '@/lib/seo/canonicalSite';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import { MARIACHI_LANDINGS } from '@/lib/mariachi/mariachiLandingCatalog';
import { ARTIST_OCCASIONS } from '@/lib/artists/artist-occasions';
import { OTZARRETA_LANDINGS } from '@/lib/seo/otzarreta-dominance-engine';
import { OTZARRETA_126_LANDINGS } from '@/lib/seo/otzarreta-126-cluster-engine';
import { MARIACHI_LANDINGS as CENTRALITA_LANDINGS } from '@/lib/seo/centralita-mariachis-dominance-engine';
import { EVENT_LANDINGS } from '@/lib/seo/ear-eventos-dominance-engine';
import { MUNICIPALITIES_DATASET } from '@/lib/constants/spanish-municipalities';

// Google indexa el host www (ver GSC export 2026-10-24: el 100% de las páginas son www.productoraear.com).
// El sitemap DEBE declarar el mismo host canónico o Google parte la autoridad entre www y no-www.
// `resolveSitemapOrigin()` fija ese host en producción y mata el apex con 308 (canonicalSite.ts).
const BASE_URL = resolveSitemapOrigin();

type ChangeFrequency = NonNullable<MetadataRoute.Sitemap[number]['changeFrequency']>;

/**
 * `lastmod` del sitemap curado.
 *
 * Hallazgo medido en producción el 2026-10-30: `GET /sitemap.xml` servía el MISMO
 * timestamp (`2026-10-30T21:32:19.851Z`) en las ~778 entradas, regenerado en cada
 * respuesta. Un `lastmod` que dice "todo cambió en este segundo" en cada visita
 * entrena a Google a ignorar el campo por completo: es ruido, no señal.
 *
 * Regla: se resuelve UNA vez por build/proceso.
 *  1. `SITEMAP_LAST_MODIFIED` (ISO) si el despliegue lo declara.
 *  2. `SOURCE_DATE_EPOCH` (segundos, estándar reproducible-build).
 *  3. En su defecto, el instante de arranque del proceso/build.
 */
function resolveSitemapLastModified(): Date {
    const iso = (process.env.SITEMAP_LAST_MODIFIED ?? '').trim();
    if (iso) {
        const parsed = new Date(iso);
        if (!Number.isNaN(parsed.getTime())) return parsed;
    }

    const epoch = (process.env.SOURCE_DATE_EPOCH ?? '').trim();
    if (epoch) {
        const seconds = Number(epoch);
        if (Number.isFinite(seconds) && seconds > 0) return new Date(seconds * 1000);
    }

    return new Date();
}

const SITEMAP_LAST_MODIFIED = resolveSitemapLastModified();

interface StaticRoute {
    path: string;
    priority: number;
    changeFrequency: ChangeFrequency;
}

// Rutas estáticas vendibles: captación, checkout, firma de contratos y páginas estructurales reales.
// Sin doorway, sin bloques duplicados, sin páginas huérfanas.
const STATIC_ROUTES: StaticRoute[] = [
    { path: '', priority: 1.0, changeFrequency: 'daily' },
    { path: '/reservar/solista', priority: 1.0, changeFrequency: 'daily' },
    { path: '/reservar/contrato', priority: 0.95, changeFrequency: 'daily' },
    { path: '/reservar/aceptar', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/panel/reservas', priority: 0.85, changeFrequency: 'daily' },
    { path: '/bodas', priority: 1.0, changeFrequency: 'daily' },
    { path: '/fincas', priority: 0.95, changeFrequency: 'daily' },
    { path: '/fincas/villa-escorial-park', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/fincas/jardines-la-cartuja', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/proveedores', priority: 0.95, changeFrequency: 'daily' },
    { path: '/artistas', priority: 0.9, changeFrequency: 'daily' },
    { path: '/artistas/edwin-agudelo', priority: 0.95, changeFrequency: 'weekly' },
    { path: '/artistas/mariachi-mexicanto', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/academia', priority: 0.9, changeFrequency: 'daily' },
    { path: '/calculadora', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/cotizador', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/seating-planner', priority: 0.95, changeFrequency: 'daily' },
    { path: '/catalogo-luces', priority: 0.95, changeFrequency: 'daily' },
    { path: '/presupuesto', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/checkout/presupuesto', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/vimume', priority: 0.95, changeFrequency: 'daily' },
    { path: '/mariachis', priority: 0.95, changeFrequency: 'daily' },
    { path: '/mariachis/unirse', priority: 0.8, changeFrequency: 'weekly' },
    { path: '/centralita-mariachis', priority: 0.95, changeFrequency: 'daily' },
    { path: '/productora-ear', priority: 0.95, changeFrequency: 'daily' },
    { path: '/dj-para-bodas', priority: 0.9, changeFrequency: 'daily' },
    { path: '/catering-de-brasas', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/arroces', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/arsenal', priority: 0.95, changeFrequency: 'daily' },
    { path: '/alquiler-equipos-sonido-audiovisuales', priority: 0.85, changeFrequency: 'weekly' },
    { path: '/alquiler-pantallas-led-madrid', priority: 0.8, changeFrequency: 'weekly' },
    { path: '/rider-tecnico', priority: 0.7, changeFrequency: 'monthly' },
    { path: '/b2g', priority: 0.8, changeFrequency: 'weekly' },
    { path: '/ayuntamientos', priority: 0.8, changeFrequency: 'weekly' },
    { path: '/empresarios', priority: 0.8, changeFrequency: 'weekly' },
    { path: '/precios', priority: 0.8, changeFrequency: 'weekly' },
    // U13 · Registro público de pruebas (.clinerules §4): una fila por promesa,
    // con su estado y su URL de verificación. Generada en build desde el ledger.
    { path: '/confianza', priority: 0.6, changeFrequency: 'daily' },
    { path: '/servicios', priority: 0.75, changeFrequency: 'weekly' },
];

// Rutas hiperlocales de dinero VERIFICADAS en Google Search Console (export 2026-10-24):
// páginas reales de venta que ya rankean en top 10 y reciben clics. Incluirlas en el sitemap
// concentra el presupuesto de rastreo en lo que convierte, en lugar del spray doorway.
const GSC_VERIFIED_MONEY_ROUTES: StaticRoute[] = [
    { path: '/arsenal/alquiler-sonido/rubi', priority: 0.9, changeFrequency: 'daily' },
    { path: '/bodas/ciudad-real/mariachi-gala/alcazar-de-san-juan', priority: 0.9, changeFrequency: 'daily' },
    { path: '/bodas/zaragoza/catering-brasas/zaragoza', priority: 0.9, changeFrequency: 'daily' },
    { path: '/bodas/toledo/edwin-agudelo-mariachi-6/talavera-de-la-reina', priority: 0.9, changeFrequency: 'daily' },
    { path: '/bodas/murcia/mariachi-gala/yecla', priority: 0.9, changeFrequency: 'daily' },
    { path: '/bodas/toledo/bodas-lujo/escalona', priority: 0.9, changeFrequency: 'daily' },
    { path: '/bodas/bilbao/sonido-iluminacion/getxo', priority: 0.9, changeFrequency: 'daily' },
    { path: '/bodas/toledo/catering-brasas/ocana', priority: 0.85, changeFrequency: 'daily' },
    { path: '/bodas/ciudad-real/catering-brasas/daimiel', priority: 0.85, changeFrequency: 'daily' },
    { path: '/arsenal/alquiler-sonido/bilbao', priority: 0.85, changeFrequency: 'daily' },
    { path: '/bodas/zaragoza/mariachi-gala/calatayud', priority: 0.85, changeFrequency: 'daily' },
    { path: '/bodas/granada/catering-brasas/baza', priority: 0.85, changeFrequency: 'daily' },
    { path: '/bodas/cadiz/mariachi-gala/arcos-de-la-frontera', priority: 0.85, changeFrequency: 'daily' },
    { path: '/arsenal/altavoces-line-array/mostoles', priority: 0.85, changeFrequency: 'daily' },
];

export default function sitemap(): MetadataRoute.Sitemap {
    const lastModified = SITEMAP_LAST_MODIFIED;
    const entries: MetadataRoute.Sitemap = [];

    for (const route of STATIC_ROUTES) {
        entries.push({
            url: `${BASE_URL}${route.path}`,
            lastModified,
            changeFrequency: route.changeFrequency,
            priority: route.priority,
        });
    }

    // Rutas provinciales reales que venden, derivadas del SSOT canónico (52 provincias).
    // /bodas/{provincia} y /fincas/p/{provincia} renderizan páginas dinámicas reales.
    const provinceSlugs: string[] = Object.keys(PROVINCIAS_52_GRAPH);

    for (const slug of provinceSlugs) {
        entries.push({
            url: `${BASE_URL}/bodas/${slug}`,
            lastModified,
            changeFrequency: 'weekly',
            priority: 0.8,
        });
        entries.push({
            url: `${BASE_URL}/fincas/p/${slug}`,
            lastModified,
            changeFrequency: 'weekly',
            priority: 0.8,
        });
    }

    // Clúster S-Class del artista soberano: Edwin Agudelo en TODAS las ocasiones
    // canónicas del directorio multi-ocasión (bodas, ayuntamientos, aniversarios,
    // cumpleanos, residencias-vimume, corporativo, fiestas-patronales) cruzado con
    // las 52 provincias canónicas del SSOT y el género mariachis, prioridad 0.9.
    // Producto cartesiano: [Ocasiones] × [52 Provincias] × [mariachis/edwin-agudelo]
    // (Directiva CEO: expansión de dominancia multi-ocasión — matriz dimensional total).
    // URLs reales resueltas por la plantilla multi-ocasión `/[ocasion]/musica/...`
    // (orden taxonómico género/provincia, canonical de la página; el router semántico
    // acepta también el orden Directiva provincia/género).
    const artistProvinceSlugs: string[] = [...new Set(
        Object.values(PROVINCIAS_52_GRAPH).map((prov) => prov.slug).filter(Boolean),
    )];
    for (const provSlug of artistProvinceSlugs) {
        for (const ocasion of ARTIST_OCCASIONS) {
            entries.push({
                url: `${BASE_URL}/${ocasion}/musica/mariachis/${provSlug}/edwin-agudelo`,
                lastModified,
                changeFrequency: 'weekly',
                priority: 0.9,
            });
        }
    }

    // Sub-landings mariachi de intención (transaccionales), derivadas del
    // catálogo SSOT `MARIACHI_LANDINGS`. Cada una es una página real de venta.
    for (const landing of MARIACHI_LANDINGS) {
        entries.push({
            url: `${BASE_URL}/mariachis/${landing.slug}`,
            lastModified,
            changeFrequency: landing.slug === 'fiestas-patronales' ? 'weekly' : 'daily',
            priority: 0.85,
        });
    }

    // EXCLUIDO A PROPÓSITO: /mariachis/red/{provincia}.
    // Son 24 plazas de captación B2B servidas con `robots: noindex` y
    // distribuidas 1:1 por WhatsApp (ver src/app/(public)/mariachis/red/
    // [provincia]/page.tsx). Listarlas aquí convertiría el sitemap en una
    // puerta de doorway casi idéntica y diluiría el clúster comercial de
    // clientes. Si algún día se indexan, esta exclusión debe revisarse.

    // Clúster Restaurante Ezkertza Berria · Derio (Bizkaia): hub + 126 landings con entidad verificada
    // (72 geo + 54 intención). Sin entidad verificada detrás no hay URL.
    entries.push({
        url: `${BASE_URL}/ezkertza-berria`,
        lastModified,
        changeFrequency: 'weekly',
        priority: 0.95,
    });
    for (const landing of OTZARRETA_LANDINGS) {
        entries.push({
            url: `${BASE_URL}${landing.path}`,
            lastModified,
            changeFrequency: 'weekly',
            priority: landing.kind === 'geo' ? 0.8 : 0.75,
        });
    }

    // Clúster Otzarreta / Ezkertza Berria · Bizkaia / Txorierri: 126 landings transaccionales
    // (18 municipios × 7 ocasiones de consumo: bodas, ceremonias, empresa, comuniones, asador).
    for (const landing of OTZARRETA_126_LANDINGS) {
        entries.push({
            url: `${BASE_URL}/otzarreta/${landing.slug}`,
            lastModified,
            changeFrequency: 'weekly',
            priority: landing.priority,
        });
    }

    // Clúster Centralita de Mariachis · España + Europa: hub + 220 landings
    // (160 geo + 60 intención) con operador verificado y depósito deducible.
    for (const landing of CENTRALITA_LANDINGS) {
        entries.push({
            url: `${BASE_URL}${landing.path}`,
            lastModified,
            changeFrequency: landing.band === 'europa' ? 'weekly' : 'daily',
            priority: landing.kind === 'geo' ? 0.8 : 0.75,
        });
    }

    // Clúster Productora EAR · Bodas y eventos en España: hub + 268 landings
    // (208 provinciales + 60 intención) sobre las 52 provincias del SSOT.
    for (const landing of EVENT_LANDINGS) {
        entries.push({
            url: `${BASE_URL}${landing.path}`,
            lastModified,
            changeFrequency: 'weekly',
            priority: landing.kind === 'geo' ? 0.8 : 0.75,
        });
    }

    // Páginas hiperlocales de dinero ya verificadas en GSC (top 10, con clics).
    for (const route of GSC_VERIFIED_MONEY_ROUTES) {
        entries.push({
            url: `${BASE_URL}${route.path}`,
            lastModified,
            changeFrequency: route.changeFrequency,
            priority: route.priority,
        });
    }

    // Matriz municipal hiperlocal defendible (W42_T07): 5 servicios canónicos x municipios de MUNICIPALITIES_DATASET
    const MUNICIPAL_SITEMAP_SERVICES = ['mariachis', 'dj', 'sonorizacion', 'catering', 'fincas'] as const;
    const seenUrls = new Set<string>(entries.map(e => e.url));

    for (const [provSlug, towns] of Object.entries(MUNICIPALITIES_DATASET)) {
        for (const town of towns) {
            for (const srv of MUNICIPAL_SITEMAP_SERVICES) {
                const url = `${BASE_URL}/bodas/${provSlug}/${srv}/${town.slug}`;
                if (!seenUrls.has(url)) {
                    seenUrls.add(url);
                    entries.push({
                        url,
                        lastModified,
                        changeFrequency: 'weekly',
                        priority: 0.8,
                    });
                }
            }
        }
    }

    return entries;
}
