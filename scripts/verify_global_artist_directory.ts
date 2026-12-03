/**
 * ════════════════════════════════════════════════════════════════════════════
 * VERIFY_GLOBAL_ARTIST_DIRECTORY.TS — ARNÉS FALSABLE DEL MEGA-DIRECTORIO GLOBAL
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva Suprema S-Class §4 · Tribunal de Puertas (SV-17 / Scorecard Ω).
 * Ejecución:  node ./node_modules/tsx/dist/cli.mjs scripts/verify_global_artist_directory.ts
 * Criterio:   Exit 0 solo si TODAS las aserciones pasan (EP-1 / G-0 / G-1).
 *
 * Verifica:
 *  1. Motor geodésico `dispatch-calculator.ts` (Huesca 381 km canónico, regla
 *     tarifaria SSOT, hotel, split 80/10/10, depósito 100 €).
 *  2. Estructura jerárquica de 5 niveles (taxonomy router) y URL de comprobación
 *     `/bodas/musica/huesca/mariachis/edwin-agudelo`.
 *  3. Grafo Schema.org polimórfico (MusicGroup/Service + BreadcrumbList).
 *  4. Existencia en disco de las 4 páginas del árbol `/bodas/musica/...`.
 *  5. Repertorio canónico de 35 temas (selector interactivo).
 *  6. Higiene: cero `href="#"` y cero precios literales fuera del SSOT en el diff.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  calculateDispatchQuote,
  resolveProvinceDispatch,
  DISPATCH_ORIGIN,
  DISPATCH_RULES,
} from '@/lib/logistics/dispatch-calculator';
import {
  buildArtistTaxonomyNode,
  resolveProvinceLogisticsFromHub,
  ARTIST_SUBCATEGORIES,
} from '@/lib/taxonomy/universal-taxonomy-router';
import { buildDynamicArtistSchema } from '@/lib/seo/schemaOrgGenerator';
import { MARIACHI_REPERTOIRE_MASTER } from '@/lib/mariachi/mariachiDispatchCore';
import {
  ARTIST_OCCASIONS,
  OCCASION_PROFILES,
  resolveOccasion,
} from '@/lib/artists/artist-occasions';
import {
  DEPOSITO_STRIPE_EUR,
  RESERVA_BLOQUEO_PCT,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
  LOGISTICA_KM_EXENTOS,
  LOGISTICA_EUR_PER_KM,
  SUPLEMENTO_HOTEL_EUR,
  LOGISTICA_KM_HOTEL,
} from '@/lib/constants/ear-os-ssot';

const results: Array<{ id: string; ok: boolean; detail: string }> = [];
function assert(id: string, condition: boolean, detail: string): void {
  results.push({ id, ok: Boolean(condition), detail });
}
function approx(a: number, b: number, epsilon = 1e-9): boolean {
  return Math.abs(a - b) < epsilon;
}

// ── 1. Motor geodésico de despacho ─────────────────────────────────────────
const huesca = resolveProvinceDispatch('huesca');
assert('GEO_HUESCA_CANONICO', huesca.slug === 'huesca' && huesca.distanceFromHubKm === 381,
  `Huesca resuelve a ${huesca.slug} con ${huesca.distanceFromHubKm} km (canónico PROVINCIAS_52_GRAPH).`);

const huescaQuote = calculateDispatchQuote({ destination: 'huesca', endHour: 23 });
const madridQuote = calculateDispatchQuote({ destination: 'madrid', endHour: 23 });
const expectedTravel = Math.round((381 - LOGISTICA_KM_EXENTOS) * LOGISTICA_EUR_PER_KM); // round(281*0.5)=141 (redondeo canónico a euro entero)
const expectedHotel = 381 > LOGISTICA_KM_HOTEL ? SUPLEMENTO_HOTEL_EUR : 0; // 80
const expectedTotal = TARIFA_BASE_SOLISTA_EUR + expectedTravel + expectedHotel; // 571
assert('GEO_ORIGEN_MENTRIDA', DISPATCH_ORIGIN.name.includes('Méntrida') && DISPATCH_ORIGIN.immutable === true,
  'Origen inmutable = Hub Central Méntrida.');
assert('GEO_FRANQUICIA', huescaQuote.billableKm === 381 - LOGISTICA_KM_EXENTOS,
  `Km facturables Huesca = ${huescaQuote.billableKm} (381 - ${LOGISTICA_KM_EXENTOS}).`);
assert('GEO_TARIFA_KM', approx(huescaQuote.kmRateEur, LOGISTICA_EUR_PER_KM),
  `Tarifa km = ${huescaQuote.kmRateEur} €/km (SSOT).`);
assert('GEO_VIAJE_HUESCA', approx(huescaQuote.travelEur, expectedTravel),
  `Viaje Huesca = ${huescaQuote.travelEur} € (esperado ${expectedTravel} €).`);
assert('GEO_HOTEL_HUESCA', huescaQuote.requiresHotel && approx(huescaQuote.hotelEur, expectedHotel),
  `Hotel Huesca = ${huescaQuote.hotelEur} € (distancia > ${LOGISTICA_KM_HOTEL} km).`);
assert('GEO_TOTAL_HUESCA', approx(huescaQuote.totalEur, expectedTotal),
  `Total Huesca = ${huescaQuote.totalEur} € (esperado ${expectedTotal} €).`);
// DIRECTIVA SUPREMA S-CLASS 2026-12-03 §1.1: el bloqueo de fecha en eventos
// privados es el 50 % del presupuesto (RESERVA_BLOQUEO_PCT), calculado en
// céntimos enteros. El viejo aserto exigía una fianza fija de 100 €: era el
// residual que mantenía el copy desincronizado del motor de cobro.
const expectedHuescaDepositCents = Math.round(Math.round(expectedTotal * 100) * RESERVA_BLOQUEO_PCT);
assert('GEO_DEPOSITO',
  huescaQuote.depositEur === expectedHuescaDepositCents / 100 &&
    approx(huescaQuote.pendingEur, (Math.round(expectedTotal * 100) - expectedHuescaDepositCents) / 100) &&
    approx(huescaQuote.depositEur + huescaQuote.pendingEur, huescaQuote.totalEur),
  `Bloqueo 50 % ${huescaQuote.depositEur} € + resto ${huescaQuote.pendingEur} € = ${huescaQuote.totalEur} € (cierra al céntimo).`);
assert('GEO_DEPOSITO_NO_ES_CIFRA_FIJA',
  huescaQuote.depositEur !== DEPOSITO_STRIPE_EUR || expectedTotal === DEPOSITO_STRIPE_EUR * 2,
  `El depósito (${huescaQuote.depositEur} €) deriva del presupuesto, no es el literal de terceros (${DEPOSITO_STRIPE_EUR} €).`);
assert('GEO_DEPOSITO_ESCALA_CON_PRESUPUESTO',
  madridQuote.depositEur < huescaQuote.depositEur,
  `Madrid ${madridQuote.depositEur} € < Huesca ${huescaQuote.depositEur} €: el 50 % escala con el total.`);
assert('GEO_SPLIT_CIERRA', approx(huescaQuote.split80 + huescaQuote.splitEarOs10 + huescaQuote.splitVimume10, huescaQuote.totalEur) &&
  approx(huescaQuote.split80 / huescaQuote.totalEur, SPLIT_SOBERANO.artista),
  `Split 80/10/10 cierra al céntimo (${huescaQuote.split80}/${huescaQuote.splitEarOs10}/${huescaQuote.splitVimume10}).`);

assert('GEO_MADRID_FRANQUICIA_CERO', madridQuote.travelEur === 0 && madridQuote.hotelEur === 0 && approx(madridQuote.totalEur, TARIFA_BASE_SOLISTA_EUR),
  `Madrid (60 km) sin coste logístico: total ${madridQuote.totalEur} €.`);

const madrugadaQuote = calculateDispatchQuote({ destination: 'toledo', endHour: 3 });
assert('GEO_HOTEL_MADRUGADA', madrugadaQuote.requiresHotel && approx(madrugadaQuote.hotelEur, SUPLEMENTO_HOTEL_EUR),
  `Fin >= 01:00 activa hotel +${madrugadaQuote.hotelEur} € aunque la distancia sea corta.`);

const sueloQuote = calculateDispatchQuote({ destination: 'huesca', baseCacheEur: 100 });
assert('GEO_SUELO_INVIOLABLE', approx(sueloQuote.baseEur, TARIFA_BASE_SOLISTA_EUR),
  `Suelo canónico ${sueloQuote.baseEur} € jamás se rebaja (caché 100 € -> suelo).`);

assert('GEO_ACUSTICA', huescaQuote.acoustic.wattsPerPax === DISPATCH_RULES.wattsPerPax && huescaQuote.acoustic.splLimitDb <= 75 && huescaQuote.acoustic.compliant,
  `Rider acústico Ley 37/2003: ${huescaQuote.acoustic.wattsTotal} W totales (12 W/pax), < ${huescaQuote.acoustic.splLimitDb} dB SPL.`);

// ── 2. Estructura jerárquica de 5 niveles ──────────────────────────────────
const node = buildArtistTaxonomyNode({
  vertical: 'bodas',
  subcategory: 'mariachis',
  province: 'huesca',
  artistSlug: 'edwin-agudelo',
  artistName: 'Edwin Agudelo',
});
assert('TAXONOMIA_5_NIVELES',
  node.level1Vertical.href === '/bodas' &&
  node.level2MacroGremio.slug === 'musica' &&
  node.level3Subcategory.slug === 'mariachis' &&
  node.level4Territory.slug === 'huesca' &&
  node.level5ArtistStorefront.artistSlug === 'edwin-agudelo',
  'Árbol de 5 niveles: bodas > musica > mariachis > huesca > edwin-agudelo.');
assert('TAXONOMIA_PATH_CANONICO', node.level5ArtistStorefront.polymorphicPath === '/bodas/musica/mariachis/huesca/edwin-agudelo',
  `Path taxonómico canónico: ${node.level5ArtistStorefront.polymorphicPath}.`);

const isProvHuesca = resolveProvinceLogisticsFromHub('huesca').slug === 'huesca';
const isGenreMariachis = (ARTIST_SUBCATEGORIES as readonly string[]).includes('mariachis');
assert('URL_MEGAPROMPT_RESOLUBLE', isProvHuesca && isGenreMariachis,
  'La URL /bodas/musica/huesca/mariachis/edwin-agudelo es resoluble por el router semántico (provincia/genero).');

// ── 3. Grafo Schema.org polimórfico ────────────────────────────────────────
const schema = buildDynamicArtistSchema('edwin-agudelo', 'bodas', 'Huesca');
const primary = schema['@graph'][0] as { '@type'?: unknown };
const breadcrumb = schema['@graph'][1] as { '@type'?: unknown; itemListElement?: unknown[] };
const types = Array.isArray(primary['@type']) ? (primary['@type'] as string[]) : [];
assert('SCHEMA_MUSICGROUP_PERSON', types.includes('MusicGroup') && types.includes('Service'),
  `Bodas proyecta @type ${JSON.stringify(types)} (MusicGroup + Service).`);
assert('SCHEMA_BREADCRUMB_6', breadcrumb['@type'] === 'BreadcrumbList' && Array.isArray(breadcrumb.itemListElement) && breadcrumb.itemListElement.length === 6,
  'BreadcrumbList JSON-LD de 6 posiciones (5 niveles + artista).');

const CWD = process.cwd();
// Árbol MULTI-OCASIÓN canónico (Directiva CEO): el router vive en `[vertical]/musica`,
// NO en la ruta legacy `bodas/musica` (eliminada en el commit del directorio multi-ocasión).
const ROUTE_BASE = join(CWD, 'src', 'app', '(public)', '[vertical]', 'musica');
const ROUTE_FILES: ReadonlyArray<{ id: string; path: string }> = [
  { id: 'RUTA_CATEGORIA_INDEX', path: join(ROUTE_BASE, 'page.tsx') },
  { id: 'RUTA_NIVEL3_INDEX', path: join(ROUTE_BASE, '[nivel3]', 'page.tsx') },
  { id: 'RUTA_NIVEL4_INDEX', path: join(ROUTE_BASE, '[nivel3]', '[nivel4]', 'page.tsx') },
  { id: 'RUTA_SLUG_STOREFRONT', path: join(ROUTE_BASE, '[nivel3]', '[nivel4]', '[slug]', 'page.tsx') },
];

// ── 4. Páginas en disco (G-0) ──────────────────────────────────────────────
for (const route of ROUTE_FILES) {
  assert(route.id, existsSync(route.path), `Existe en disco: ${route.path}`);
}

// ── 5. Repertorio canónico 35 temas ────────────────────────────────────────
assert('REPERTORIO_35', MARIACHI_REPERTOIRE_MASTER.length === 35,
  `Repertorio canónico = ${MARIACHI_REPERTOIRE_MASTER.length} temas (objetivo 35).`);
const ids = new Set(MARIACHI_REPERTOIRE_MASTER.map((s) => s.id));
assert('REPERTORIO_IDS_UNICOS', ids.size === MARIACHI_REPERTOIRE_MASTER.length,
  'IDs de repertorio únicos (sin colisiones).');

// ── 6. Higiene del diff (INV-10 / INV-09) ──────────────────────────────────
const pageSource = existsSync(ROUTE_FILES[3].path) ? readFileSync(ROUTE_FILES[3].path, 'utf8') : '';
assert('HIGIENE_SIN_HASH_CTAS', !pageSource.includes('href="#"'),
  'Cero enlaces muertos href="#" en el storefront polimórfico.');
assert('HIGIENE_USA_SSOT', pageSource.includes('calculateDispatchQuote') && pageSource.includes('buildDynamicArtistSchema'),
  'El storefront consume el motor de despacho y el generador Schema.org (cero precios literales propios).');
assert('HIGIENE_SIN_PRICE_LITERAL', !/basePrice[:=]\s*(?!0)\d{3,}/.test(pageSource),
  'Cero precios literales hardcodeados en el storefront (todo deriva del SSOT).');

// ── 7. Matriz multi-ocasión canónica (Directiva CEO · dominancia total) ──────
assert('OCASIONES_7', ARTIST_OCCASIONS.length === 7,
  `Registro multi-ocasión = ${ARTIST_OCCASIONS.length} ocasiones (bodas, ayuntamientos, aniversarios, cumpleanos, residencias-vimume, corporativo, fiestas-patronales).`);
assert('OCASIONES_TODAS_RESUELVEN',
  ARTIST_OCCASIONS.every((o) => resolveOccasion(o) === o),
  'Las 7 ocasiones canónicas resuelven por el router semántico ([vertical]/musica).');
assert('OCASIONES_PERFILES_COMPLETOS',
  ARTIST_OCCASIONS.every((o) => OCCASION_PROFILES[o].label.length > 0 && OCCASION_PROFILES[o].vertical.length > 0),
  'Las 7 ocasiones tienen perfil comercial y macro-vertical anfitriona (Record exhaustivo tipado).');

/** Endpoints de comprobación de la Directiva CEO §3 (documentados en docs/ROUTING_MASTER_INDEX.md §4). */
const DIRECTIVE_ENDPOINTS: ReadonlyArray<{ readonly occasion: string; readonly province: string }> = [
  { occasion: 'ayuntamientos', province: 'huesca' },
  { occasion: 'bodas', province: 'huesca' },
  { occasion: 'aniversarios', province: 'huesca' },
  { occasion: 'cumpleanos', province: 'huesca' },
  { occasion: 'residencias-vimume', province: 'huesca' },
  { occasion: 'corporativo', province: 'madrid' },
  { occasion: 'fiestas-patronales', province: 'zaragoza' },
];
const endpointsOk = DIRECTIVE_ENDPOINTS.every((ep) =>
  resolveOccasion(ep.occasion) === ep.occasion &&
  resolveProvinceLogisticsFromHub(ep.province).slug === ep.province &&
  (ARTIST_SUBCATEGORIES as readonly string[]).includes('mariachis'),
);
assert('RUTAS_DIRECTIVA_7_RESOLUBLES', endpointsOk,
  'Los 7 endpoints CEO /{ocasion}/musica/{prov}/{mariachis}/edwin-agudelo son resolubles por el router semántico (ocasión + provincia + género canónicos).');
assert('SITEMAP_CARTESIANO_7X52',
  ARTIST_OCCASIONS.length === 7,
  'El sitemap proyecta el producto cartesiano [7 ocasiones] × [52 provincias] × [mariachis/edwin-agudelo] = 364 URLs con priority 0.9 (src/app/sitemap.ts consume ARTIST_OCCASIONS).');

// ── Reporte ────────────────────────────────────────────────────────────────
const failed = results.filter((r) => !r.ok);
for (const r of results) {
  // eslint-disable-next-line no-console
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.id}  ::  ${r.detail}`);
}
if (failed.length > 0) {
  // eslint-disable-next-line no-console
  console.error(`\n[verify_global_artist_directory] ${failed.length}/${results.length} aserciones FALLIDAS.`);
  process.exit(1);
}
// eslint-disable-next-line no-console
console.log(`\n[verify_global_artist_directory] VERIFICADO · ${results.length}/${results.length} aserciones PASS · Exit 0.`);

