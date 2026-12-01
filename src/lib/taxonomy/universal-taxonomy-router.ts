/**
 * ════════════════════════════════════════════════════════════════════════════
 * MOTOR POLIMÓRFICO UNIVERSAL DE VENUES & ARTISTAS (N-VERTICALES · NIVEL 5)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva Omega · Nivel 5 (Constitutional Spec-Driven Development):
 * Desacopla rutas, breadcrumbs, logística de 52 provincias y metadatos Schema.org
 * para gobernar las 5 Macro-Verticales soberanas de EAR OS tanto en Venues como
 * en el Roster de Artistas Diamante Rojo:
 *
 *   Nivel 1 (Vertical)      : 'bodas' | 'empresas' | 'gobiernos' | 'familia' | 'arsenal'
 *   Nivel 2 (Macro-Gremio)  : derivado dinámicamente según vertical y dominio (venue/artista).
 *   Nivel 3 (Subcategoría)  : rol o servicio canónico adaptado al contexto.
 *   Nivel 4 (Territorio)    : las 52 provincias españolas con logística desde Hub Méntrida/Madrid.
 *   Nivel 5 (Ficha Canónica): storefront transaccional del proveedor (`/otzarreta`, `/artistas/[slug]`).
 *
 * Cero `any`. Cero dependencias de red. 100 % determinista.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import { ALL_SPANISH_PROVINCES } from '@/lib/geo/spanish-provinces';
import { computeSovereignLogistics, type SovereignLogistics } from '@/lib/pricing/logistics';
import type { ProviderProfileCategory } from '@/lib/providers/trojan-horse-schema';

/* ─────────────────────────────────────────────────────────────────────────────
 * 1. CONTRATOS DE LOS 5 NIVELES UNIVERSALES (VENUES & ARTISTAS)
 * ───────────────────────────────────────────────────────────────────────────── */

export const MACRO_VERTICALS = [
  'bodas',
  'empresas',
  'gobiernos',
  'familia',
  'arsenal',
] as const;

export type MacroVertical = (typeof MACRO_VERTICALS)[number];

export const ARTIST_SUBCATEGORIES = [
  'solistas',
  'mariachis',
  'orquestas',
  'cuartetos-cuerda',
  'djs',
  'shows-ecuestres',
] as const;

export type ArtistCanonicalSubcategory = (typeof ARTIST_SUBCATEGORIES)[number];

export const ARTIST_MACRO_GREMIOS: Readonly<
  Record<MacroVertical, { readonly slug: string; readonly label: string }>
> = Object.freeze({
  bodas: { slug: 'musica', label: 'Música & Animación de Gala' },
  empresas: { slug: 'shows-corporativos', label: 'Impacto Escénico & Keynotes' },
  gobiernos: { slug: 'festejos-cultura', label: 'Conciertos Públicos & Ciclos' },
  familia: { slug: 'serenatas-homenajes', label: 'Celebraciones Emocionales' },
  arsenal: { slug: 'sonorizacion-directo', label: 'Riders & Sistemas Acústicos' },
});

export const ARTIST_SUBCATEGORY_LABELS: Readonly<Record<ArtistCanonicalSubcategory, string>> =
  Object.freeze({
    solistas: 'Solistas & Tenores de Gala',
    mariachis: 'Mariachis de Conservatorio',
    orquestas: 'Orquestas & Grandes Ensambles',
    'cuartetos-cuerda': 'Cuartetos de Cuerda & Cámara',
    djs: 'DJs & Discomóviles S-Class',
    'shows-ecuestres': 'Shows Ecuestres & Alta Escuela',
  });

export interface VerticalDefinition {
  readonly id: MacroVertical;
  readonly label: string;
  readonly rootPath: string;
  readonly audienceLabel: string;
  readonly macroGremios: Readonly<Record<ProviderProfileCategory, { readonly slug: string; readonly label: string }>>;
  readonly subcategories: Readonly<Record<ProviderProfileCategory, { readonly slug: string; readonly label: string }>>;
}

export interface UniversalTaxonomyNode {
  /** Nivel 1: Macro-Vertical soberana */
  readonly level1Vertical: {
    readonly slug: MacroVertical;
    readonly label: string;
    readonly href: string;
  };
  /** Nivel 2: Macro-Gremio derivado de la vertical */
  readonly level2Gremio: {
    readonly slug: string;
    readonly label: string;
    readonly href: string;
  };
  /** Nivel 3: Subcategoría / Rol funcional canónico */
  readonly level3Subcategory: {
    readonly slug: string;
    readonly label: string;
    readonly href: string;
  };
  /** Nivel 4: Ubicación territorial (52 provincias + municipio opcional) */
  readonly level4Territory: {
    readonly provinceSlug: string;
    readonly provinceName: string;
    readonly municipalitySlug: string | null;
    readonly municipalityName: string | null;
    readonly href: string;
  };
  /** Nivel 5: Storefront transaccional canónico del proveedor / activo */
  readonly level5Storefront: {
    readonly providerSlug: string;
    readonly providerName: string;
    readonly canonicalPath: string;
  };
}

export interface ProvinceHubLogisticsResolution {
  readonly slug: string;
  readonly name: string;
  readonly hubOrigin: 'Méntrida / Madrid';
  readonly distanceFromHubKm: number;
  readonly logistics: SovereignLogistics;
}

export interface ArtistTaxonomyNode {
  /** Nivel 1: Macro-Vertical */
  readonly level1Vertical: {
    readonly slug: MacroVertical;
    readonly label: string;
    readonly href: string;
  };
  /** Nivel 2: Macro-Gremio artístico según vertical */
  readonly level2MacroGremio: {
    readonly slug: string;
    readonly label: string;
    readonly href: string;
  };
  /** Nivel 3: Subcategoría canónica artística */
  readonly level3Subcategory: {
    readonly slug: ArtistCanonicalSubcategory;
    readonly label: string;
    readonly href: string;
  };
  /** Nivel 4: Provincia (52 provincias) con logística determinista desde Hub Méntrida/Madrid */
  readonly level4Territory: ProvinceHubLogisticsResolution & {
    readonly href: string;
  };
  /** Nivel 5: Ficha canónica del artista */
  readonly level5ArtistStorefront: {
    readonly artistSlug: string;
    readonly artistName: string;
    readonly storefrontPath: string;
    readonly polymorphicPath: string;
  };
}

export interface PolymorphicSchemaProjection {
  readonly vertical: MacroVertical;
  readonly canonicalUrl: string;
  readonly schemaTypes: readonly string[];
  readonly additionalType?: string;
  readonly headline: string;
  readonly description: string;
  readonly audienceType: string;
  readonly serviceOutput: string;
}

export interface BreadcrumbListItemJsonLd {
  readonly '@type': 'ListItem';
  readonly position: number;
  readonly name: string;
  readonly item: string;
}

export interface BreadcrumbListJsonLd {
  readonly '@context': 'https://schema.org';
  readonly '@type': 'BreadcrumbList';
  readonly itemListElement: readonly BreadcrumbListItemJsonLd[];
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 2. MATRIZ ONTOLÓGICA DE LAS 5 MACRO-VERTICALES
 * ───────────────────────────────────────────────────────────────────────────── */

export const VERTICAL_ONTOLOGY: Readonly<Record<MacroVertical, VerticalDefinition>> = Object.freeze({
  bodas: {
    id: 'bodas',
    label: 'Bodas & Enlaces de Gala',
    rootPath: '/bodas',
    audienceLabel: 'Parejas y enlaces nupciales',
    macroGremios: {
      FINCA_ALQUILER: { slug: 'fincas-espacios', label: 'Fincas y Palacios Nupciales' },
      RESTAURANTE_BODA: { slug: 'banquetes-asadores', label: 'Restaurantes y Caseríos de Boda' },
      CATERING_BODA: { slug: 'gastronomia-nupcial', label: 'Catering de Alta Cocina' },
      MUSICA_DIRECTO: ARTIST_MACRO_GREMIOS.bodas,
      FOTOGRAFIA_VIDEO: { slug: 'audiovisual-nupcial', label: 'Fotografía y Cine de Boda' },
      FLORISTERIA_DECORACION: { slug: 'arte-floral-decoracion', label: 'Floristería y Escenografía' },
      WEDDING_PLANNER: { slug: 'organizacion-integral', label: 'Wedding Planners y Protocolo' },
      SERVICIOS_COMPLEMENTARIOS: { slug: 'produccion-invitados', label: 'Transporte y Servicios de Gala' },
    },
    subcategories: {
      FINCA_ALQUILER: { slug: 'finca-exclusiva-boda', label: 'Fincas con Jardín y Ceremonia Civil' },
      RESTAURANTE_BODA: { slug: 'caserio-asador-banquetes', label: 'Banquetes Nupciales y Alta Brasa' },
      CATERING_BODA: { slug: 'catering-showcooking', label: 'Catering de Gala In-Situ' },
      MUSICA_DIRECTO: { slug: 'solistas', label: ARTIST_SUBCATEGORY_LABELS.solistas },
      FOTOGRAFIA_VIDEO: { slug: 'reportaje-documental-dron', label: 'Reportaje Cinematográfico y Dron' },
      FLORISTERIA_DECORACION: { slug: 'decoracion-ceremonia-mesas', label: 'Diseño Floral y Ambientación' },
      WEDDING_PLANNER: { slug: 'coordinacion-dia-b', label: 'Dirección y Coordinación Nupcial' },
      SERVICIOS_COMPLEMENTARIOS: { slug: 'autobuses-recena-extras', label: 'Logística de Invitados y Extras' },
    },
  },
  empresas: {
    id: 'empresas',
    label: 'Empresas, Congresos & MICE',
    rootPath: '/empresas',
    audienceLabel: 'Dirección corporativa, RRHH y agencias MICE',
    macroGremios: {
      FINCA_ALQUILER: { slug: 'sedes-corporativas', label: 'Sedes Exclusivas y Espacios MICE' },
      RESTAURANTE_BODA: { slug: 'alta-restauracion-ejecutiva', label: 'Asadores y Centros de Convenciones' },
      CATERING_BODA: { slug: 'catering-corporativo', label: 'Catering Ejecutivo y Coffee Break' },
      MUSICA_DIRECTO: ARTIST_MACRO_GREMIOS.empresas,
      FOTOGRAFIA_VIDEO: { slug: 'produccion-audiovisual-b2b', label: 'Streaming, Aftermovie y Fotografía B2B' },
      FLORISTERIA_DECORACION: { slug: 'escenografia-corporativa', label: 'Branding Espacial y Decoración' },
      WEDDING_PLANNER: { slug: 'produccion-ejecutiva-mice', label: 'Dirección Técnica de Eventos Corporativos' },
      SERVICIOS_COMPLEMENTARIOS: { slug: 'movilidad-transfers-vip', label: 'Transfers Ejecutivos y Azafatas' },
    },
    subcategories: {
      FINCA_ALQUILER: { slug: 'campus-retiros-directivos', label: 'Retiros Directivos y Presentaciones' },
      RESTAURANTE_BODA: { slug: 'comidas-empresa-congresos', label: 'Salones Climatizados para Congresos y Empresas' },
      CATERING_BODA: { slug: 'banquete-gala-empresarial', label: 'Cenas de Gala y Cócteles de Marca' },
      MUSICA_DIRECTO: { slug: 'solistas', label: ARTIST_SUBCATEGORY_LABELS.solistas },
      FOTOGRAFIA_VIDEO: { slug: 'cobertura-congreso-multicamara', label: 'Realización Multicámara y Prensa' },
      FLORISTERIA_DECORACION: { slug: 'diseno-stands-escenarios', label: 'Ambientación de Galas Corporativas' },
      WEDDING_PLANNER: { slug: 'regiduria-protocolo-b2b', label: 'Regiduría y Secretaría Técnica' },
      SERVICIOS_COMPLEMENTARIOS: { slug: 'flota-discrecional-congresos', label: 'Lanzaderas Aeropuerto y Logística VIP' },
    },
  },
  gobiernos: {
    id: 'gobiernos',
    label: 'Gobiernos, Ayuntamientos & LCSP B2G',
    rootPath: '/gobiernos',
    audienceLabel: 'Concejalías de Festejos, Cultura, Mayores e Intervención Municipal',
    macroGremios: {
      FINCA_ALQUILER: { slug: 'espacios-institucionales', label: 'Recintos Homologados de Aforo Público' },
      RESTAURANTE_BODA: { slug: 'recepciones-oficiales', label: 'Restauración Institucional y Protocolo' },
      CATERING_BODA: { slug: 'hosteleria-popular-institucional', label: 'Catering Institucional y Comidas Populares' },
      MUSICA_DIRECTO: ARTIST_MACRO_GREMIOS.gobiernos,
      FOTOGRAFIA_VIDEO: { slug: 'documentacion-institucional', label: 'Memoria Audiovisual de Actos Públicos' },
      FLORISTERIA_DECORACION: { slug: 'ornamentacion-urbana-monumental', label: 'Ornamentación Oficial y Alumbrado' },
      WEDDING_PLANNER: { slug: 'protocolo-institucional', label: 'Coordinación de Actos Oficiales y PRL' },
      SERVICIOS_COMPLEMENTARIOS: { slug: 'logistica-proteccion-municipal', label: 'Transporte Público Discrecional y Carpas' },
    },
    subcategories: {
      FINCA_ALQUILER: { slug: 'recinto-actos-institucionales', label: 'Sedes con Plan de Evacuación y Accesibilidad PMR' },
      RESTAURANTE_BODA: { slug: 'recepcion-alcaldia-protocolo', label: 'Salones Oficiales con Facturae DIR3' },
      CATERING_BODA: { slug: 'licitacion-hosteleria-menor', label: 'Servicio Gastronómico Art. 118 LCSP' },
      MUSICA_DIRECTO: { slug: 'solistas', label: ARTIST_SUBCATEGORY_LABELS.solistas },
      FOTOGRAFIA_VIDEO: { slug: 'streaming-plenos-festejos', label: 'Retransmisión Institucional Homologada' },
      FLORISTERIA_DECORACION: { slug: 'iluminacion-monumental-navidad', label: 'Alumbrado Festivo y Decoración Urbana' },
      WEDDING_PLANNER: { slug: 'direccion-tecnica-festejos', label: 'Coordinación Técnica y Memoria Justificativa' },
      SERVICIOS_COMPLEMENTARIOS: { slug: 'infraestructura-eventos-publicos', label: 'Vallado, Carpas, Escenarios y Movilidad' },
    },
  },
  familia: {
    id: 'familia',
    label: 'Familia, Comuniones & Celebraciones',
    rootPath: '/familia',
    audienceLabel: 'Familias, comuniones, bautizos, aniversarios y grupos',
    macroGremios: {
      FINCA_ALQUILER: { slug: 'fincas-celebraciones-familiares', label: 'Fincas con Jardín y Zona Infantil' },
      RESTAURANTE_BODA: { slug: 'restaurantes-comuniones-grupos', label: 'Asadores Familiares, Comuniones y Bautizos' },
      CATERING_BODA: { slug: 'catering-domicilio-celebraciones', label: 'Catering Familiar y Paellas/Brasas' },
      MUSICA_DIRECTO: ARTIST_MACRO_GREMIOS.familia,
      FOTOGRAFIA_VIDEO: { slug: 'fotografia-comuniones-familia', label: 'Reportajes de Comunión y Aniversarios' },
      FLORISTERIA_DECORACION: { slug: 'mesas-dulces-decoracion', label: 'Decoración Temática y Candy Bar' },
      WEDDING_PLANNER: { slug: 'organizacion-fiestas-familiares', label: 'Organización de Aniversarios y Bodas de Oro' },
      SERVICIOS_COMPLEMENTARIOS: { slug: 'hinchables-monitores-transporte', label: 'Animación Infantil, Columpios y Autobuses' },
    },
    subcategories: {
      FINCA_ALQUILER: { slug: 'alquiler-finca-cumpleanos-comunion', label: 'Espacios Privados con Campa y Columpios' },
      RESTAURANTE_BODA: { slug: 'menus-comunion-grupos-degustacion', label: 'Menús de Comunión, Bautizo y Fin de Semana' },
      CATERING_BODA: { slug: 'banquete-familiar-personalizado', label: 'Menús Adaptados Sin Gluten e Infantiles' },
      MUSICA_DIRECTO: { slug: 'solistas', label: ARTIST_SUBCATEGORY_LABELS.solistas },
      FOTOGRAFIA_VIDEO: { slug: 'album-familiar-estudio-exterior', label: 'Sesiones Exteriores y Vídeo Emotivo' },
      FLORISTERIA_DECORACION: { slug: 'ambientacion-comuniones-bautizos', label: 'Centros Florales y Photocall Familiar' },
      WEDDING_PLANNER: { slug: 'coordinacion-eventos-particulares', label: 'Planificación Integral Sin Estrés' },
      SERVICIOS_COMPLEMENTARIOS: { slug: 'ocio-infantil-seguro', label: 'Monitores, Juegos y Transporte Familiar' },
    },
  },
  arsenal: {
    id: 'arsenal',
    label: 'Arsenal Técnico, Sonido Bose & Alumbrado',
    rootPath: '/arsenal',
    audienceLabel: 'Productoras, técnicos AV, salas, fincas y alquiler directo',
    macroGremios: {
      FINCA_ALQUILER: { slug: 'espacios-calibrados-spl', label: 'Recintos Auditados Acústicamente (< 75 dB SPL)' },
      RESTAURANTE_BODA: { slug: 'salas-sonorizadas-bose', label: 'Salones Climatizados con Sonido Integrado' },
      CATERING_BODA: { slug: 'equipamiento-maquinaria-hosteleria', label: 'Logística de Cocina Móvil y Carpas' },
      MUSICA_DIRECTO: ARTIST_MACRO_GREMIOS.arsenal,
      FOTOGRAFIA_VIDEO: { slug: 'broadcast-pantallas-led', label: 'Pantallas LED P2.9, Cámaras y Realización' },
      FLORISTERIA_DECORACION: { slug: 'alumbrado-twinkly-pro-3d', label: 'Iluminación Monumental LED y Twinkly™ Pro' },
      WEDDING_PLANNER: { slug: 'ingenieria-produccion-tecnica', label: 'Ingeniería Acústica y Regiduría AV' },
      SERVICIOS_COMPLEMENTARIOS: { slug: 'estructuras-truss-generadores', label: 'Tarimas, Truss, Carpas y Grupos Electrógenos' },
    },
    subcategories: {
      FINCA_ALQUILER: { slug: 'certificacion-acustica-ley-37-2003', label: 'Control Sonométrico y Limitadores Homologados' },
      RESTAURANTE_BODA: { slug: 'insonorizacion-line-array-sala', label: 'Sonorización Homologada 12 W/pax' },
      CATERING_BODA: { slug: 'infraestructura-office-exterior', label: 'Equipamiento Técnico de Campaña' },
      MUSICA_DIRECTO: { slug: 'solistas', label: ARTIST_SUBCATEGORY_LABELS.solistas },
      FOTOGRAFIA_VIDEO: { slug: 'alquiler-pantallas-gigantes-exterior', label: 'Pantallas LED Gigantes y Sonido Ambiente' },
      FLORISTERIA_DECORACION: { slug: 'catalogo-652-referencias-luminicas', label: 'Arcos Lumínicos, Motivos 3D y Guirnaldas Pro' },
      WEDDING_PLANNER: { slug: 'direccion-produccion-audiovisual', label: 'Jefatura Técnica y Cue Bridge SGAE' },
      SERVICIOS_COMPLEMENTARIOS: { slug: 'montaje-escenarios-rigging', label: 'Escenarios Homologados y Transporte Técnico' },
    },
  },
});

/* ─────────────────────────────────────────────────────────────────────────────
 * 3. UTILIDADES DE RESOLUCIÓN TERRITORIAL (52 PROVINCIAS) Y LOGÍSTICA HUB
 * ───────────────────────────────────────────────────────────────────────────── */

export function isMacroVertical(value: unknown): value is MacroVertical {
  return typeof value === 'string' && (MACRO_VERTICALS as readonly string[]).includes(value);
}

export function isArtistSubcategory(value: unknown): value is ArtistCanonicalSubcategory {
  return typeof value === 'string' && (ARTIST_SUBCATEGORIES as readonly string[]).includes(value);
}

export function slugifyTaxonomySegment(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const CANONICAL_PROVINCE_ALIASES: Readonly<
  Record<string, { readonly slug: string; readonly name: string; readonly graphKey: string }>
> = Object.freeze({
  bizkaia: { slug: 'bizkaia', name: 'Bizkaia', graphKey: 'vizcaya' },
  vizcaya: { slug: 'bizkaia', name: 'Bizkaia', graphKey: 'vizcaya' },
  gipuzkoa: { slug: 'gipuzkoa', name: 'Gipuzkoa', graphKey: 'guipuzcoa' },
  guipuzcoa: { slug: 'gipuzkoa', name: 'Gipuzkoa', graphKey: 'guipuzcoa' },
  araba: { slug: 'araba', name: 'Araba', graphKey: 'alava' },
  alava: { slug: 'araba', name: 'Araba', graphKey: 'alava' },
  girona: { slug: 'girona', name: 'Girona', graphKey: 'gerona' },
  gerona: { slug: 'girona', name: 'Girona', graphKey: 'gerona' },
  lleida: { slug: 'lleida', name: 'Lleida', graphKey: 'lerida' },
  lerida: { slug: 'lleida', name: 'Lleida', graphKey: 'lerida' },
  ourense: { slug: 'ourense', name: 'Ourense', graphKey: 'orense' },
  orense: { slug: 'ourense', name: 'Ourense', graphKey: 'orense' },
  'a-coruna': { slug: 'a-coruna', name: 'A Coruña', graphKey: 'la-coruna' },
  'la-coruna': { slug: 'a-coruna', name: 'A Coruña', graphKey: 'la-coruna' },
  coruna: { slug: 'a-coruna', name: 'A Coruña', graphKey: 'la-coruna' },
  'illes-balears': { slug: 'illes-balears', name: 'Illes Balears', graphKey: 'baleares' },
  'islas-baleares': { slug: 'illes-balears', name: 'Illes Balears', graphKey: 'baleares' },
  baleares: { slug: 'illes-balears', name: 'Illes Balears', graphKey: 'baleares' },
  castello: { slug: 'castellon', name: 'Castellón', graphKey: 'castellon' },
});

const CANONICAL_HUB_KM_OVERRIDES: Readonly<Record<string, number>> = Object.freeze({
  madrid: 60,
  toledo: 45,
  bizkaia: 440,
  vizcaya: 440,
  sevilla: 530,
  ceuta: 685,
  melilla: 790,
});

/**
 * Resuelve la provincia canónica contra las 52 provincias oficiales de España.
 */
export function resolveCanonicalProvince(provinceInput: string): {
  readonly slug: string;
  readonly name: string;
} {
  const clean = slugifyTaxonomySegment(provinceInput || 'madrid');
  const alias = CANONICAL_PROVINCE_ALIASES[clean];
  if (alias) {
    return { slug: alias.slug, name: alias.name };
  }

  const graphHit = PROVINCIAS_52_GRAPH[clean];
  if (graphHit) {
    return { slug: graphHit.slug, name: graphHit.name };
  }

  const officialHit = ALL_SPANISH_PROVINCES.find(
    (provName) => slugifyTaxonomySegment(provName) === clean,
  );
  if (officialHit) {
    const officialSlug = slugifyTaxonomySegment(officialHit);
    const mappedAlias = CANONICAL_PROVINCE_ALIASES[officialSlug];
    if (mappedAlias) {
      return { slug: mappedAlias.slug, name: mappedAlias.name };
    }
    return { slug: officialSlug, name: officialHit };
  }

  return { slug: 'madrid', name: 'Madrid' };
}

/**
 * Resuelve cualquiera de las 52 provincias españolas con su cálculo logístico
 * determinista desde el Hub Central (Méntrida / Madrid) (§1 Nivel 4).
 */
export function resolveProvinceLogisticsFromHub(
  provinceInput: string,
  endHour?: number,
): ProvinceHubLogisticsResolution {
  const prov = resolveCanonicalProvince(provinceInput);
  const cleanInput = slugifyTaxonomySegment(provinceInput || 'madrid');
  const graphKey = CANONICAL_PROVINCE_ALIASES[cleanInput]?.graphKey ?? prov.slug;

  const overrideKm =
    CANONICAL_HUB_KM_OVERRIDES[prov.slug] ?? CANONICAL_HUB_KM_OVERRIDES[graphKey];
  const graphEntry = PROVINCIAS_52_GRAPH[graphKey] ?? PROVINCIAS_52_GRAPH[prov.slug];
  const distanceFromHubKm =
    overrideKm !== undefined
      ? overrideKm
      : graphEntry && Number.isFinite(graphEntry.distanceFromHubKm)
        ? graphEntry.distanceFromHubKm
        : 80;

  return {
    slug: prov.slug,
    name: prov.name,
    hubOrigin: 'Méntrida / Madrid',
    distanceFromHubKm,
    logistics: computeSovereignLogistics(distanceFromHubKm, endHour),
  };
}

/**
 * Infiere la Macro-Vertical activa a partir del pathname o parámetro explícito.
 */
export function inferVerticalFromPathOrQuery(
  pathname: string,
  verticalParam?: string | string[] | null,
): MacroVertical {
  const explicit = Array.isArray(verticalParam) ? verticalParam[0] : verticalParam;
  if (explicit && isMacroVertical(explicit.toLowerCase())) {
    return explicit.toLowerCase() as MacroVertical;
  }

  const p = pathname.toLowerCase();
  if (p.startsWith('/empresas') || p.includes('/congresos') || p.includes('/corporativ')) {
    return 'empresas';
  }
  if (
    p.startsWith('/gobiernos') ||
    p.startsWith('/ayuntamientos') ||
    p.includes('/b2g') ||
    p.includes('/municipales') ||
    p.includes('/instituciones')
  ) {
    return 'gobiernos';
  }
  if (
    p.startsWith('/familia') ||
    p.includes('/comuniones') ||
    p.includes('/bautizos') ||
    p.includes('/cumpleanos') ||
    p.includes('/aniversarios')
  ) {
    return 'familia';
  }
  if (
    p.startsWith('/arsenal') ||
    p.includes('/alquiler-equipos') ||
    p.includes('/alquiler-pantallas') ||
    p.includes('/iluminacion')
  ) {
    return 'arsenal';
  }
  return 'bodas';
}

/**
 * Clasifica determinísticamente a qué Macro-Verticales pertenece un proveedor
 * cosechado según su categoría y descriptores técnicos (§2.1 Directiva Omega):
 *   · Asador / Finca / Catering -> ['bodas', 'empresas', 'familia']
 *   · Solista / Orquesta / Música -> ['bodas', 'empresas', 'gobiernos', 'familia']
 *   · Sonido / Luces / AV técnico -> ['bodas', 'empresas', 'gobiernos', 'arsenal']
 */
export function deriveSupportedVerticals(
  trojanCategory: ProviderProfileCategory,
  rawCategory?: string | null,
  nameOrDescription?: string | null,
): readonly MacroVertical[] {
  const rawCat = slugifyTaxonomySegment(rawCategory ?? '');
  const text = slugifyTaxonomySegment(nameOrDescription ?? '');

  const isTechnicalArsenal =
    rawCat === 'sonido' ||
    /\b(?:sonorizacion|sonido-profesional|line-array|pantallas-led|iluminacion|alumbrado|alquiler-equipos|twinkly|bose-f1|audiovisuales)\b/.test(
      `${rawCat}-${text}`,
    );

  if (isTechnicalArsenal && trojanCategory !== 'FINCA_ALQUILER' && trojanCategory !== 'RESTAURANTE_BODA') {
    if (trojanCategory === 'MUSICA_DIRECTO') {
      return ['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal'];
    }
    return ['bodas', 'empresas', 'gobiernos', 'arsenal'];
  }

  switch (trojanCategory) {
    case 'FINCA_ALQUILER':
    case 'RESTAURANTE_BODA':
    case 'CATERING_BODA':
      return ['bodas', 'empresas', 'familia'];
    case 'MUSICA_DIRECTO':
      return ['bodas', 'empresas', 'gobiernos', 'familia'];
    case 'FLORISTERIA_DECORACION':
      if (/\b(?:iluminacion|alumbrado|navidad|monumental)\b/.test(text)) {
        return ['bodas', 'empresas', 'gobiernos', 'arsenal'];
      }
      return ['bodas', 'empresas', 'familia'];
    case 'FOTOGRAFIA_VIDEO':
      return ['bodas', 'empresas', 'familia'];
    case 'WEDDING_PLANNER':
      return ['bodas', 'empresas', 'familia'];
    case 'SERVICIOS_COMPLEMENTARIOS':
      if (/\b(?:autobus|transporte|carpa|escenario|generador)\b/.test(`${rawCat}-${text}`)) {
        return ['bodas', 'empresas', 'gobiernos', 'familia'];
      }
      return ['bodas', 'empresas', 'familia'];
  }
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 4. CONSTRUCCIÓN DE ÁRBOL DE 5 NIVELES (ARTISTAS & VENUES)
 * ───────────────────────────────────────────────────────────────────────────── */

/**
 * Construye el árbol polimórfico de 5 niveles para cualquier entidad artística (§1).
 */
export function buildArtistTaxonomyNode(params: {
  readonly vertical: MacroVertical;
  readonly subcategory?: ArtistCanonicalSubcategory;
  readonly province: string;
  readonly artistSlug: string;
  readonly artistName: string;
  readonly endHour?: number;
}): ArtistTaxonomyNode {
  const vDef = VERTICAL_ONTOLOGY[params.vertical] ?? VERTICAL_ONTOLOGY.bodas;
  const gremio = ARTIST_MACRO_GREMIOS[params.vertical] ?? ARTIST_MACRO_GREMIOS.bodas;
  const subcatSlug: ArtistCanonicalSubcategory = params.subcategory ?? 'solistas';
  const subcatLabel = ARTIST_SUBCATEGORY_LABELS[subcatSlug];
  const provLogistics = resolveProvinceLogisticsFromHub(params.province, params.endHour);
  const cleanArtistSlug = slugifyTaxonomySegment(params.artistSlug);

  const l1Href = vDef.rootPath;
  const l2Href = `${l1Href}/${gremio.slug}`;
  const l3Href = `${l2Href}/${subcatSlug}`;
  const l4Href = `${l3Href}/${provLogistics.slug}`;
  const polymorphicPath = `${l4Href}/${cleanArtistSlug}`;
  const storefrontPath = `/artistas/${cleanArtistSlug}`;

  return {
    level1Vertical: {
      slug: vDef.id,
      label: vDef.label,
      href: l1Href,
    },
    level2MacroGremio: {
      slug: gremio.slug,
      label: gremio.label,
      href: l2Href,
    },
    level3Subcategory: {
      slug: subcatSlug,
      label: subcatLabel,
      href: l3Href,
    },
    level4Territory: {
      ...provLogistics,
      href: l4Href,
    },
    level5ArtistStorefront: {
      artistSlug: cleanArtistSlug,
      artistName: params.artistName,
      storefrontPath,
      polymorphicPath,
    },
  };
}

/**
 * Construye el `BreadcrumbList` formal de 5 niveles adaptado a la URL activa
 * de un artista (§2.5):
 *   `["Inicio", verticalLabel, macroGremioLabel, subcatLabel, province, artistName]`
 */
export function buildArtistBreadcrumbs(
  node: ArtistTaxonomyNode,
  options?: { readonly baseUrl?: string },
): BreadcrumbListJsonLd {
  const origin = (options?.baseUrl ?? 'https://productoraear.com').replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Inicio',
        item: `${origin}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: node.level1Vertical.label,
        item: `${origin}${node.level1Vertical.href}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: node.level2MacroGremio.label,
        item: `${origin}${node.level2MacroGremio.href}`,
      },
      {
        '@type': 'ListItem',
        position: 4,
        name: node.level3Subcategory.label,
        item: `${origin}${node.level3Subcategory.href}`,
      },
      {
        '@type': 'ListItem',
        position: 5,
        name: node.level4Territory.name,
        item: `${origin}${node.level4Territory.href}`,
      },
      {
        '@type': 'ListItem',
        position: 6,
        name: node.level5ArtistStorefront.artistName,
        item: `${origin}${node.level5ArtistStorefront.polymorphicPath}`,
      },
    ],
  };
}

export function buildUniversalTaxonomyNode(params: {
  readonly vertical: MacroVertical;
  readonly trojanCategory: ProviderProfileCategory;
  readonly province: string;
  readonly municipality?: string | null;
  readonly providerSlug: string;
  readonly providerName: string;
  readonly customStorefrontPath?: string;
}): UniversalTaxonomyNode {
  const def = VERTICAL_ONTOLOGY[params.vertical];
  const gremio = def.macroGremios[params.trojanCategory];
  const subcat = def.subcategories[params.trojanCategory];
  const prov = resolveCanonicalProvince(params.province);
  const muniSlug = params.municipality ? slugifyTaxonomySegment(params.municipality) : null;

  const level1Href = def.rootPath;
  const level2Href = `${def.rootPath}/${gremio.slug}`;
  const level3Href = `${level2Href}/${subcat.slug}`;
  const level4Href = muniSlug
    ? `${level3Href}/${prov.slug}/${muniSlug}`
    : `${level3Href}/${prov.slug}`;

  const cleanProviderSlug = slugifyTaxonomySegment(params.providerSlug);
  const canonicalPath =
    params.customStorefrontPath ?? `${level4Href}/${cleanProviderSlug}`;

  return {
    level1Vertical: {
      slug: def.id,
      label: def.label,
      href: level1Href,
    },
    level2Gremio: {
      slug: gremio.slug,
      label: gremio.label,
      href: level2Href,
    },
    level3Subcategory: {
      slug: subcat.slug,
      label: subcat.label,
      href: level3Href,
    },
    level4Territory: {
      provinceSlug: prov.slug,
      provinceName: prov.name,
      municipalitySlug: muniSlug,
      municipalityName: params.municipality?.trim() || null,
      href: level4Href,
    },
    level5Storefront: {
      providerSlug: cleanProviderSlug,
      providerName: params.providerName,
      canonicalPath,
    },
  };
}

/**
 * Proyecta polimórficamente el tipo Schema.org, titular, audiencia y ruta canónica
 * de un proveedor en función de la Macro-Vertical de entrada (§1.2 Directiva Omega).
 */
export function projectPolymorphicProvider(params: {
  readonly vertical: MacroVertical;
  readonly trojanCategory: ProviderProfileCategory;
  readonly providerSlug: string;
  readonly providerName: string;
  readonly province: string;
  readonly municipality?: string | null;
  readonly baseUrl?: string;
  readonly overridePath?: string;
}): PolymorphicSchemaProjection {
  const origin = (params.baseUrl ?? 'https://productoraear.com').replace(/\/+$/, '');
  const node = buildUniversalTaxonomyNode({
    vertical: params.vertical,
    trojanCategory: params.trojanCategory,
    province: params.province,
    municipality: params.municipality,
    providerSlug: params.providerSlug,
    providerName: params.providerName,
    customStorefrontPath: params.overridePath,
  });

  const placeLabel = node.level4Territory.municipalityName
    ? `${node.level4Territory.municipalityName} (${node.level4Territory.provinceName})`
    : node.level4Territory.provinceName;

  const isVenueOrGastro =
    params.trojanCategory === 'RESTAURANTE_BODA' ||
    params.trojanCategory === 'FINCA_ALQUILER' ||
    params.trojanCategory === 'CATERING_BODA';

  const canonicalUrl = `${origin}${node.level5Storefront.canonicalPath}`;

  if (params.vertical === 'empresas') {
    return {
      vertical: 'empresas',
      canonicalUrl,
      schemaTypes: isVenueOrGastro
        ? ['BusinessEvent', 'ConferenceCenter']
        : ['PerformingGroup', 'BusinessEvent'],
      headline: `${params.providerName} · Congresos, Comidas Ejecutivas y Eventos MICE en ${placeLabel}`,
      description: `${node.level3Subcategory.label} en ${placeLabel} para eventos corporativos, juntas directivas y congresos bajo contratación garantizada EAR OS.`,
      audienceType: VERTICAL_ONTOLOGY.empresas.audienceLabel,
      serviceOutput: 'ConferenceCenter & BusinessEvent Production',
    };
  }

  if (params.vertical === 'familia') {
    return {
      vertical: 'familia',
      canonicalUrl,
      schemaTypes: isVenueOrGastro
        ? ['FoodEstablishment', 'Restaurant']
        : ['Service', 'IndividualProduct'],
      headline: `${params.providerName} · Comuniones, Bautizos y Celebraciones de Grupo en ${placeLabel}`,
      description: `${node.level3Subcategory.label} en ${placeLabel}: menús de grupo, comuniones, aniversarios e instalaciones familiares homologadas.`,
      audienceType: VERTICAL_ONTOLOGY.familia.audienceLabel,
      serviceOutput: 'Family & Group Celebration Service',
    };
  }

  if (params.vertical === 'gobiernos') {
    return {
      vertical: 'gobiernos',
      canonicalUrl,
      schemaTypes: isVenueOrGastro
        ? ['GovernmentService', 'Organization']
        : ['GovernmentService', 'MusicEvent'],
      additionalType: 'https://schema.org/PublicService',
      headline: `${params.providerName} · Contratación Pública Art. 118 LCSP en ${placeLabel}`,
      description: `${node.level3Subcategory.label} en ${placeLabel} con facturación electrónica Facturae DIR3 y techo preventivo de contrato menor (14.250 €).`,
      audienceType: VERTICAL_ONTOLOGY.gobiernos.audienceLabel,
      serviceOutput: 'B2G Public Procurement Service (Art. 118 LCSP)',
    };
  }

  if (params.vertical === 'arsenal') {
    return {
      vertical: 'arsenal',
      canonicalUrl,
      schemaTypes: ['Service', 'Product'],
      headline: `${params.providerName} · Ingeniería Acústica, Sonido Bose & Equipamiento AV en ${placeLabel}`,
      description: `${node.level3Subcategory.label} en ${placeLabel} con calibración electroacústica 12 W/pax y cumplimiento Ley 37/2003 (< 75 dB SPL).`,
      audienceType: VERTICAL_ONTOLOGY.arsenal.audienceLabel,
      serviceOutput: 'Professional AV & Acoustic Hardware Deployment',
    };
  }

  return {
    vertical: 'bodas',
    canonicalUrl,
    schemaTypes: isVenueOrGastro
      ? ['EventVenue', 'Restaurant']
      : params.trojanCategory === 'MUSICA_DIRECTO'
        ? ['MusicGroup', 'Service']
        : ['LocalBusiness', 'ProfessionalService'],
    headline: `${params.providerName} · ${node.level3Subcategory.label} en ${placeLabel}`,
    description: `${node.level2Gremio.label} en ${placeLabel} con reserva blindada mediante depósito deducible Stripe Price-Lock.`,
    audienceType: VERTICAL_ONTOLOGY.bodas.audienceLabel,
    serviceOutput: 'S-Class Wedding & Gala Production',
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 5. GENERADOR DINÁMICO DE BREADCRUMBS JSON-LD (5 NIVELES)
 * ───────────────────────────────────────────────────────────────────────────── */

/**
 * Inyecta dinámicamente el `BreadcrumbList` Schema.org de 5 niveles según la
 * vertical activa, gremio, subcategoría, provincia y nombre de proveedor (§1.3).
 */
export function buildDynamicBreadcrumbs(
  vertical: MacroVertical,
  gremio: string,
  subcat: string,
  provincia: string,
  providerName: string,
  options?: {
    readonly baseUrl?: string;
    readonly providerSlug?: string;
    readonly customProviderPath?: string;
    readonly includeHomeRoot?: boolean;
  },
): BreadcrumbListJsonLd {
  const origin = (options?.baseUrl ?? 'https://productoraear.com').replace(/\/+$/, '');
  const vDef = VERTICAL_ONTOLOGY[vertical] ?? VERTICAL_ONTOLOGY.bodas;
  const gremioSlug = slugifyTaxonomySegment(gremio);
  const subcatSlug = slugifyTaxonomySegment(subcat);
  const prov = resolveCanonicalProvince(provincia);
  const provSlug = prov.slug;
  const provDisplay = prov.name;
  const providerSlug = slugifyTaxonomySegment(options?.providerSlug ?? providerName);

  const l1Url = `${origin}${vDef.rootPath}`;
  const l2Url = `${l1Url}/${gremioSlug}`;
  const l3Url = `${l2Url}/${subcatSlug}`;
  const l4Url = `${l3Url}/${provSlug}`;
  const l5Url = options?.customProviderPath
    ? `${origin}${options.customProviderPath}`
    : `${l4Url}/${providerSlug}`;

  const baseItems: Array<{ readonly name: string; readonly item: string }> = [
    ...(options?.includeHomeRoot ? [{ name: 'Inicio', item: `${origin}/` }] : []),
    { name: vDef.label, item: l1Url },
    { name: gremio, item: l2Url },
    { name: subcat, item: l3Url },
    { name: provDisplay, item: l4Url },
    { name: providerName, item: l5Url },
  ];

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: baseItems.map((entry, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: entry.name,
      item: entry.item,
    })),
  };
}
