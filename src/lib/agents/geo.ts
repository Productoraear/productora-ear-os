/**
 * 🛰️ GEO DATA & MOTOR LOGÍSTICO DETERMINISTA — S-CLASS v15.0
 * ----------------------------------------------------------------------------
 * Fuente canónica de coordenadas y enrutamiento logístico:
 * - Hub Méntrida (Km 0): Base operativa de Edwin Agudelo (Paciente Cero e78903).
 * - Enrutamiento BuyBox desacoplado:
 *   * Distancia <= 150 km: Paquetizado integrado con flota Méntrida (1 solo porte).
 *   * Distancia > 150 km: Desacoplamiento obligatorio al proveedor local homologado.
 * ----------------------------------------------------------------------------
 */

import {
  HUB_MENTRIDA_ADDRESS as SSOT_HUB_MENTRIDA_ADDRESS,
  HUB_MENTRIDA_COORDINATES as SSOT_HUB_MENTRIDA_COORDINATES,
} from '@/lib/constants/ear-os-ssot';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import { findMunicipalityByQuery } from '@/lib/seo/spainMunicipalityCoverage';
import { geocodeAddressSync } from '@/lib/services/geo/geocoder';
import { calculateHaversineDistance } from '@/lib/services/pricing/geo-pricer';

export interface GeoCoordinates {
  readonly latitude: number;
  readonly longitude: number;
}

/**
 * Coordenadas canónicas exactas de Edwin Agudelo (Hub Méntrida Km 0),
 * re-exportadas desde el SSOT inmutable (`ear-os-ssot.ts`).
 */
export const HUB_MENTRIDA_COORDINATES: GeoCoordinates = SSOT_HUB_MENTRIDA_COORDINATES;

export const HUB_MENTRIDA_ADDRESS = SSOT_HUB_MENTRIDA_ADDRESS;

/** Umbral de distancia para despacho integrado vs desacoplado. */
export const INTEGRATED_DISPATCH_THRESHOLD_KM: number = 150;

/** Fincas / recintos homologados de la red S-CLASS (Ley 37/2003 + CETAC 32A). */
export const KNOWN_FINCAS: readonly string[] = [
  'Villa Escorial Park',
  'Finca La Chopera',
  'Soto de Mozanaque',
  'Finca El Regajal',
  'Finca Aldea Santillana',
  'La Casona de Torrelodones',
  'Finca Las Tenadas',
  'Cigarral del Ángel',
  'Finca Los Enebrales',
  'La Quinta de Jarama',
  'Castillo de Viñuelas',
  'Finca Valduerna',
  'Dehesa de Valbueno',
] as const;

/** Matriz de distancia (km) desde el Hub Méntrida hacia poblaciones de la red. */
export const CITY_KM_FROM_MENTRIDA: readonly (readonly [string, number])[] = [
  ['alacuas', 365],
  ['alaquas', 365],
  ['alaquàs', 365],
  ['valencia', 360],
  ['valència', 360],
  ['madrid', 60],
  ['toledo', 45],
  ['mentrida', 0],
  ['méntrida', 0],
  ['sevilla', 530],
  ['barcelona', 620],
  ['albacete', 260],
  ['cuenca', 190],
  ['guadalajara', 110],
  ['ciudad real', 140],
  ['talavera', 75],
  ['aranjuez', 55],
  ['san lorenzo de el escorial', 58],
  ['escorial', 58],
  ['bilbao', 440],
  ['bizkaia', 440],
  ['vizcaya', 440],
  ['derio', 445],
  ['san sebastian', 495],
  ['donostia', 495],
  ['gipuzkoa', 495],
  ['vitoria', 390],
  ['alava', 390],
  ['zaragoza', 355],
  ['malaga', 540],
  ['granada', 435],
  ['alicante', 420],
  ['murcia', 405],
  ['valladolid', 240],
  ['salamanca', 245],
  ['segovia', 120],
  ['avila', 105],
  ['coruna', 610],
  ['a coruna', 610],
  ['vigo', 595],
  ['pontevedra', 605],
  ['oviedo', 475],
  ['asturias', 475],
  ['santander', 450],
  ['cantabria', 450],
  ['pamplona', 435],
  ['navarra', 435],
  ['logrono', 370],
  ['la rioja', 370],
  ['badajoz', 340],
  ['caceres', 250],
  ['cordoba', 390],
  ['cadiz', 625],
  ['huelva', 600],
  ['almeria', 530],
  ['jaen', 340],
  ['tarragona', 560],
  ['girona', 710],
  ['lleida', 495],
  ['castellon', 420],
  ['burgos', 280],
  ['leon', 360],
  ['palencia', 270],
  ['zamora', 275],
  ['soria', 265],
  ['teruel', 330],
  ['huesca', 425],
  ['lugo', 525],
  ['ourense', 515],
  ['palma', 620],
  ['baleares', 620],
  ['tenerife', 1800],
  ['las palmas', 1750],
] as const;

/** Distancia (km) por defecto cuando no se detecta población ni contexto. */
export const DEFAULT_DISTANCE_KM: number = 80;

/** Distancia (km) por defecto para contextos de finca homologada. */
export const FINCA_DISTANCE_KM: number = 58;

/** Distancia (km) para Toledo (referencia canónica de la red). */
export const TOLEDO_DISTANCE_KM: number = 45;

const STREET_PREFIX_RE =
  /(?:^|[\s,])(?:calle|c\/|cl\.?|avda\.?|avenida|plaza|pza\.?|paseo|pso\.?|ronda|camino|carretera|ctra\.?|traves[ií]a|glorieta|pasaje|bulevar|v[ií]a|parque|puente)(?:\s+(?:de|del|la|los|las))*\s*$/i;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findWholeTokenIndex(haystack: string, needle: string): number {
  const re = new RegExp(`(?:^|[^a-záéíóúüñ0-9])(${escapeRegex(needle)})(?:$|[^a-záéíóúüñ0-9])`, 'i');
  const match = re.exec(haystack);
  if (!match) return -1;
  const fullIndex = match.index;
  return fullIndex + (match[0].length - match[1].length - (match[0].endsWith(match[1]) ? 0 : 1));
}

function formatKnownCityName(city: string): string {
  return city.charAt(0).toUpperCase() + city.slice(1);
}

function findCityKmMatch(
  segment: string,
  allowStreetMatch: boolean,
): { city: string; distanceKm: number } | null {
  for (const [city, distanceKm] of CITY_KM_FROM_MENTRIDA) {
    const idx = findWholeTokenIndex(segment, city);
    if (idx === -1) continue;
    if (!allowStreetMatch && STREET_PREFIX_RE.test(segment.slice(0, idx))) {
      continue;
    }
    return { city: formatKnownCityName(city), distanceKm };
  }
  return null;
}

/**
 * Blacklist de sustantivos comunes del castellano que coinciden con municipios
 * de baja densidad del INE (p. ej. "Vecinos" en Salamanca, "Peligros" en Granada,
 * "Casas", etc.) para impedir falsos positivos geográficos en frases conversacionales.
 */
export const GEO_COMMON_NOUN_STOPWORDS = new Set<string>([
  'vecinos',
  'vecino',
  'casas',
  'casa',
  'peligros',
  'peligro',
  'amigos',
  'amigo',
  'abuela',
  'abuelo',
  'padres',
  'padre',
  'madre',
  'fiesta',
  'fiestas',
  'policia',
  'policía',
  'real',
  'libre',
  'calendario',
  'fecha',
  'evento',
  'eventos',
]);

const EXPLICIT_MUNICIPALITY_CONTEXT_RE =
  /\b(?:municipio|pueblo|localidad|ayuntamiento)\s+de\s+([a-záéíóúüñ]+)/i;

function sanitizeCommonNounStopwords(rawQuery: string): string {
  const explicitMatch = rawQuery.match(EXPLICIT_MUNICIPALITY_CONTEXT_RE);
  const explicitlyNamedTown = explicitMatch ? explicitMatch[1].toLowerCase() : null;

  return rawQuery
    .split(/(\s+|[,.;:!?¿¡()]+)/)
    .map((token) => {
      const clean = token
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (
        (GEO_COMMON_NOUN_STOPWORDS.has(token.toLowerCase()) || GEO_COMMON_NOUN_STOPWORDS.has(clean)) &&
        clean !== explicitlyNamedTown
      ) {
        return '';
      }
      return token;
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveMunicipalityResult(
  query: string,
): { city: string; distanceKm: number } | null {
  const sanitizedQuery = sanitizeCommonNounStopwords(query);
  if (!sanitizedQuery) return null;
  const municipality = findMunicipalityByQuery(sanitizedQuery);
  if (!municipality) return null;
  const muniNorm = municipality.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (
    GEO_COMMON_NOUN_STOPWORDS.has(muniNorm) &&
    !EXPLICIT_MUNICIPALITY_CONTEXT_RE.test(query)
  ) {
    return null;
  }
  if (municipality.slug === 'mentrida') {
    return { city: municipality.name, distanceKm: 0 };
  }
  const coords =
    geocodeAddressSync(municipality.provinceSlug) ??
    geocodeAddressSync(municipality.provinceName);
  if (coords) {
    const roadKm = Math.round(calculateHaversineDistance(HUB_MENTRIDA_COORDINATES, coords) * 1.22);
    return { city: municipality.name, distanceKm: roadKm };
  }
  const graphEntry = PROVINCIAS_52_GRAPH[municipality.provinceSlug];
  if (graphEntry && Number.isFinite(graphEntry.distanceFromHubKm)) {
    return { city: municipality.name, distanceKm: graphEntry.distanceFromHubKm };
  }
  return null;
}

/**
 * Resuelve la población detectada y su distancia al Hub Méntrida.
 * Prioriza el diccionario rápido de red (Bilbao=440, Derio=445, etc.) y cae
 * de forma determinista a los 8.131 municipios oficiales + Haversine desde
 * Hub Méntrida. Devuelve `null` si no se reconoce ninguna población.
 */
export function resolveCityDistance(
  input: string,
): { city: string; distanceKm: number } | null {
  if (typeof input !== 'string') return null;
  const lower = input.toLowerCase().trim();
  if (lower.length === 0) return null;

  const segments = lower
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  // 1. Priorizar segmentos de destino (de derecha a izquierda en direcciones como
  //    "Calle Toledo, Sevilla") evitando falsos positivos por nombres de vía.
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const hit = findCityKmMatch(segments[i], false);
    if (hit) return hit;
  }

  // 2. Resolución sobre los 8.131 municipios oficiales (de derecha a izquierda en
  //    segmentos no puramente callejeros para no confundir "Calle Toledo, Barakaldo").
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const seg = segments[i];
    if (STREET_PREFIX_RE.test(seg.replace(/\s+[a-záéíóúüñ0-9-]+$/i, ' ').trim())) {
      continue;
    }
    const muniHit = resolveMunicipalityResult(seg);
    if (muniHit) return muniHit;
  }

  const fullMuniHit = resolveMunicipalityResult(lower);
  if (fullMuniHit) return fullMuniHit;

  // 3. Geocodificación directa por segmento (derecha a izquierda) y luego texto completo.
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const segCoords = geocodeAddressSync(segments[i]);
    if (segCoords) {
      const roadKm = Math.round(
        calculateHaversineDistance(HUB_MENTRIDA_COORDINATES, segCoords) * 1.22,
      );
      return { city: segments[i], distanceKm: roadKm };
    }
  }

  const directCoords = geocodeAddressSync(lower);
  if (directCoords) {
    const roadKm = Math.round(
      calculateHaversineDistance(HUB_MENTRIDA_COORDINATES, directCoords) * 1.22,
    );
    return { city: lower, distanceKm: roadKm };
  }

  // 4. Último recurso: si solo había una vía con nombre de ciudad (p. ej. "Calle Toledo")
  return findCityKmMatch(lower, true);
}

export type LogisticsDispatchMode = 'INTEGRATED_MENTRIDA_FLEET' | 'DECOUPLED_LOCAL_BUYBOX';

export interface LogisticsRoutingPlan {
  readonly destination: string;
  readonly distanceToMentridaKm: number;
  readonly dispatchMode: LogisticsDispatchMode;
  readonly soloArtistFromMentrida: boolean;
  readonly technicalSoundFromMentrida: boolean;
  readonly reason: string;
}

/**
 * Resuelve el despacho logístico dual S-Class:
 * - Edwin Agudelo (1P Solista) SIEMPRE viaja desde Hub Méntrida con su cálculo canónico.
 * - El equipamiento técnico (sonido/iluminación) viaja desde Méntrida si <= 150 km,
 *   o se desacopla hacia el proveedor homologado más próximo si > 150 km.
 */
export function planLogisticsDispatch(
  destinationText: string,
  explicitDistanceKm?: number
): LogisticsRoutingPlan {
  const resolved = resolveCityDistance(destinationText.toLowerCase());
  const distance = explicitDistanceKm !== undefined && explicitDistanceKm >= 0
    ? explicitDistanceKm
    : (resolved?.distanceKm ?? DEFAULT_DISTANCE_KM);
  const city = resolved?.city ?? destinationText;

  const isIntegrated = distance <= INTEGRATED_DISPATCH_THRESHOLD_KM;

  return {
    destination: city,
    distanceToMentridaKm: distance,
    dispatchMode: isIntegrated ? 'INTEGRATED_MENTRIDA_FLEET' : 'DECOUPLED_LOCAL_BUYBOX',
    soloArtistFromMentrida: true,
    technicalSoundFromMentrida: isIntegrated,
    reason: isIntegrated
      ? `Distancia ${distance} km <= ${INTEGRATED_DISPATCH_THRESHOLD_KM} km: porte único paquetizado desde Hub Méntrida.`
      : `Distancia ${distance} km > ${INTEGRATED_DISPATCH_THRESHOLD_KM} km: artista desde Méntrida y dotación técnica desacoplada al proveedor local más cercano en ${city}.`,
  };
}
