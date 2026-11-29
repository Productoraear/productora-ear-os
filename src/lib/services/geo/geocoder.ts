/**
 * 🏛️ S-CLASS GEOCODING CORE ENGINE
 * Convierte ubicaciones textuales (e.g. "Madrid, España") en coordenadas físicas reales (latitud/longitud)
 * garantizando cero latencia, cero API cost, y total compatibilidad con PostGIS (geography 4326).
 */

import { HUB_MENTRIDA_COORDINATES } from '../../constants/ear-os-ssot';

export interface GeoCoordinates {
  latitude?: number;
  longitude?: number;
  lat?: number;
  lng?: number;
}

// Canonical Spanish Provinces Coordinate Matrix (S-Class Offline Sovereignty)
const PROVINCES_MAP: Record<string, { latitude: number; longitude: number }> = {
  mentrida: {
    latitude: HUB_MENTRIDA_COORDINATES.latitude,
    longitude: HUB_MENTRIDA_COORDINATES.longitude,
  },
  madrid: { latitude: 40.416775, longitude: -3.703790 },
  barcelona: { latitude: 41.385064, longitude: 2.173403 },
  sevilla: { latitude: 37.389092, longitude: -5.984459 },
  valencia: { latitude: 39.469907, longitude: -0.376288 },
  malaga: { latitude: 36.721261, longitude: -4.421266 },
  zaragoza: { latitude: 41.648823, longitude: -0.889085 },
  alicante: { latitude: 38.345170, longitude: -0.481006 },
  murcia: { latitude: 37.992240, longitude: -1.130654 },
  cadiz: { latitude: 36.527061, longitude: -6.292557 },
  bilbao: { latitude: 43.263013, longitude: -2.934989 },
  vizcaya: { latitude: 43.263013, longitude: -2.934989 },
  bizkaia: { latitude: 43.263013, longitude: -2.934989 },
  baleares: { latitude: 39.695262, longitude: 3.017571 },
  illesbalears: { latitude: 39.695262, longitude: 3.017571 },
  islasbaleares: { latitude: 39.695262, longitude: 3.017571 },
  mallorca: { latitude: 39.695262, longitude: 3.017571 },
  laspalmas: { latitude: 28.123546, longitude: -15.436257 },
  canarias: { latitude: 28.123546, longitude: -15.436257 },
  tenerife: { latitude: 28.463629, longitude: -16.251847 },
  santacruzdetenerife: { latitude: 28.463629, longitude: -16.251847 },
  asturias: { latitude: 43.360290, longitude: -5.844760 },
  oviedo: { latitude: 43.360290, longitude: -5.844760 },
  coruna: { latitude: 43.362344, longitude: -8.411540 },
  acoruna: { latitude: 43.362344, longitude: -8.411540 },
  lacoruna: { latitude: 43.362344, longitude: -8.411540 },
  pontevedra: { latitude: 42.431000, longitude: -8.644350 },
  lugo: { latitude: 43.012070, longitude: -7.555980 },
  orense: { latitude: 42.335790, longitude: -7.863880 },
  ourense: { latitude: 42.335790, longitude: -7.863880 },
  almeria: { latitude: 36.834042, longitude: -2.463714 },
  granada: { latitude: 37.177338, longitude: -3.598557 },
  cordoba: { latitude: 37.888175, longitude: -4.779383 },
  jaen: { latitude: 37.779590, longitude: -3.784900 },
  huelva: { latitude: 37.261420, longitude: -6.944720 },
  toledo: { latitude: 39.862831, longitude: -4.027324 },
  ciudadreal: { latitude: 38.986260, longitude: -3.929070 },
  albacete: { latitude: 38.994350, longitude: -1.858560 },
  cuenca: { latitude: 40.070392, longitude: -2.137416 },
  guadalajara: { latitude: 40.630180, longitude: -3.162790 },
  castellon: { latitude: 39.986400, longitude: -0.051325 },
  castello: { latitude: 39.986400, longitude: -0.051325 },
  tarragona: { latitude: 41.118882, longitude: 1.244491 },
  gerona: { latitude: 41.979401, longitude: 2.821426 },
  girona: { latitude: 41.979401, longitude: 2.821426 },
  lerida: { latitude: 41.617590, longitude: 0.620015 },
  lleida: { latitude: 41.617590, longitude: 0.620015 },
  huesca: { latitude: 42.136160, longitude: -0.408710 },
  teruel: { latitude: 40.345600, longitude: -1.106510 },
  larioja: { latitude: 42.279930, longitude: -2.519150 },
  logrono: { latitude: 42.279930, longitude: -2.519150 },
  navarra: { latitude: 42.695390, longitude: -1.676079 },
  pamplona: { latitude: 42.695390, longitude: -1.676079 },
  alava: { latitude: 42.846718, longitude: -2.671635 },
  araba: { latitude: 42.846718, longitude: -2.671635 },
  vitoria: { latitude: 42.846718, longitude: -2.671635 },
  guipuzcoa: { latitude: 43.212000, longitude: -2.193000 },
  gipuzkoa: { latitude: 43.318300, longitude: -1.981200 },
  donostia: { latitude: 43.318300, longitude: -1.981200 },
  sansebastian: { latitude: 43.212000, longitude: -2.193000 },
  leon: { latitude: 42.598726, longitude: -5.567096 },
  zamora: { latitude: 41.506330, longitude: -5.744560 },
  salamanca: { latitude: 40.968818, longitude: -5.663539 },
  burgos: { latitude: 42.343990, longitude: -3.696906 },
  palencia: { latitude: 42.009550, longitude: -4.528320 },
  valladolid: { latitude: 41.652251, longitude: -4.724532 },
  avila: { latitude: 40.656720, longitude: -4.700220 },
  segovia: { latitude: 40.942900, longitude: -4.108807 },
  soria: { latitude: 41.766100, longitude: -2.476100 },
  caceres: { latitude: 39.475281, longitude: -6.372250 },
  badajoz: { latitude: 38.877892, longitude: -6.970610 },
  cantabria: { latitude: 43.182840, longitude: -3.987820 },
  santander: { latitude: 43.182840, longitude: -3.987820 },
  ceuta: { latitude: 35.889400, longitude: -5.319800 },
  melilla: { latitude: 35.292300, longitude: -2.938100 },
};

/**
 * Normaliza y extrae { latitude, longitude } desde cualquier objeto GeoCoordinates
 */
export function normalizeCoords(coords: GeoCoordinates): { latitude: number; longitude: number } {
  const latitude = coords.latitude !== undefined ? coords.latitude : (coords.lat !== undefined ? coords.lat : 40.416775);
  const longitude = coords.longitude !== undefined ? coords.longitude : (coords.lng !== undefined ? coords.lng : -3.703790);
  return { latitude, longitude };
}

/**
 * Normaliza y limpia una ubicación en texto plano para buscarla en el diccionario canónico.
 */
function normalizeQuery(query: string): string {
  return query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Quitar acentos
    .replace(/[^a-z0-9]/g, '')       // Solo caracteres alfanuméricos
    .trim();
}

/** Kilómetro Cero de la Península: SOLO como último recurso de la API tolerante. */
const MADRID_FALLBACK: { latitude: number; longitude: number } = {
  latitude: 40.416775,
  longitude: -3.703790,
};

/**
 * 🎯 GEOCODIFICACIÓN ESTRICTA (FAIL-CLOSED)
 * Devuelve `null` si la ubicación no es identificable en la matriz canónica.
 *
 * Motivo doctrinal (AF-5, prohibido el "verde por defecto"): atribuir Madrid a
 * una dirección desconocida convierte un presupuesto en una factura falsa
 * (error de hasta 600 km). Todo motor que facture kilometraje DEBE usar esta
 * función, nunca `geocodeAddress`.
 */
export function geocodeAddressSync(address: string): { latitude: number; longitude: number } | null {
  if (!address || !address.trim()) return null;

  const normalized = normalizeQuery(address);

  // 1. Coordenadas explícitas e.g. "40.416,-3.703"
  const geoRegex = /(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/;
  const match = address.match(geoRegex);
  if (match) {
    const lat = parseFloat(match[1]);
    const lng = parseFloat(match[2]);
    if (!isNaN(lat) && !isNaN(lng)) {
      return { latitude: lat, longitude: lng };
    }
  }

  // 2. Coincidencia exacta en matriz provincial / Hub
  if (PROVINCES_MAP[normalized]) {
    return PROVINCES_MAP[normalized];
  }

  // 3. Coincidencia por palabra individual antes de subcadenas
  const words = address.toLowerCase().split(/[\s,]+/);
  for (const word of words) {
    const normWord = normalizeQuery(word);
    if (normWord && PROVINCES_MAP[normWord]) {
      return PROVINCES_MAP[normWord];
    }
  }

  // 4. Matriz provincial estática (coincidencia por subcadena normalizada)
  for (const key of Object.keys(PROVINCES_MAP)) {
    if (normalized.includes(key)) {
      return PROVINCES_MAP[key];
    }
  }

  return null;
}

/**
 * Geocodificación tolerante (compatibilidad histórica).
 * Si detecta coordenadas en formato "lat,lng" o similar, las parsea directamente.
 *
 * ⚠️ NO usar en la ruta de dinero: cae a Madrid cuando no reconoce la
 * dirección. Para facturación usar `geocodeAddressSync` + rechazo explícito.
 */
export async function geocodeAddress(address: string): Promise<{ latitude: number; longitude: number }> {
  const strict = geocodeAddressSync(address);
  if (strict) return strict;
  return { ...MADRID_FALLBACK };
}
