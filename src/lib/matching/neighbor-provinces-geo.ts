export interface ProvinceGeoNode {
  slug: string;
  name: string;
  lat: number;
  lon: number;
  neighbors: readonly string[];
}

export const PROVINCES_52_NEIGHBORS: Readonly<Record<string, ProvinceGeoNode>> = {
  alava: { slug: 'alava', name: 'Álava', lat: 42.8467, lon: -2.6716, neighbors: ['bizkaia', 'gipuzkoa', 'navarra', 'la-rioja', 'burgos'] },
  albacete: { slug: 'albacete', name: 'Albacete', lat: 38.9943, lon: -1.8585, neighbors: ['cuenca', 'valencia', 'alicante', 'murcia', 'granada', 'jaen', 'ciudad-real'] },
  alicante: { slug: 'alicante', name: 'Alicante', lat: 38.3452, lon: -0.4810, neighbors: ['valencia', 'albacete', 'murcia'] },
  almeria: { slug: 'almeria', name: 'Almería', lat: 36.8340, lon: -2.4637, neighbors: ['granada', 'murcia'] },
  asturias: { slug: 'asturias', name: 'Asturias', lat: 43.3619, lon: -5.8494, neighbors: ['cantabria', 'leon', 'lugo'] },
  avila: { slug: 'avila', name: 'Ávila', lat: 40.6567, lon: -4.6812, neighbors: ['madrid', 'toledo', 'caceres', 'salamanca', 'valladolid', 'segovia'] },
  badajoz: { slug: 'badajoz', name: 'Badajoz', lat: 38.8794, lon: -6.9707, neighbors: ['caceres', 'toledo', 'ciudad-real', 'cordoba', 'sevilla', 'huelva'] },
  barcelona: { slug: 'barcelona', name: 'Barcelona', lat: 41.3874, lon: 2.1686, neighbors: ['girona', 'lleida', 'tarragona'] },
  bizkaia: { slug: 'bizkaia', name: 'Bizkaia', lat: 43.2630, lon: -2.9350, neighbors: ['gipuzkoa', 'alava', 'burgos', 'cantabria'] },
  burgos: { slug: 'burgos', name: 'Burgos', lat: 42.3440, lon: -3.6969, neighbors: ['cantabria', 'bizkaia', 'alava', 'la-rioja', 'soria', 'segovia', 'valladolid', 'palencia'] },
  caceres: { slug: 'caceres', name: 'Cáceres', lat: 39.4753, lon: -6.3724, neighbors: ['salamanca', 'avila', 'toledo', 'badajoz'] },
  cadiz: { slug: 'cadiz', name: 'Cádiz', lat: 36.5271, lon: -6.2886, neighbors: ['huelva', 'sevilla', 'malaga'] },
  cantabria: { slug: 'cantabria', name: 'Cantabria', lat: 43.4623, lon: -3.8099, neighbors: ['asturias', 'leon', 'palencia', 'burgos', 'bizkaia'] },
  castellon: { slug: 'castellon', name: 'Castellón', lat: 39.9864, lon: -0.0513, neighbors: ['tarragona', 'teruel', 'valencia'] },
  ceuta: { slug: 'ceuta', name: 'Ceuta', lat: 35.8894, lon: -5.3213, neighbors: ['cadiz', 'malaga'] },
  'ciudad-real': { slug: 'ciudad-real', name: 'Ciudad Real', lat: 38.9848, lon: -3.9274, neighbors: ['toledo', 'cuenca', 'albacete', 'jaen', 'cordoba', 'badajoz'] },
  cordoba: { slug: 'cordoba', name: 'Córdoba', lat: 37.8882, lon: -4.7794, neighbors: ['badajoz', 'ciudad-real', 'jaen', 'granada', 'malaga', 'sevilla'] },
  cuenca: { slug: 'cuenca', name: 'Cuenca', lat: 40.0704, lon: -2.1374, neighbors: ['guadalajara', 'teruel', 'valencia', 'albacete', 'ciudad-real', 'toledo', 'madrid'] },
  gipuzkoa: { slug: 'gipuzkoa', name: 'Gipuzkoa', lat: 43.3183, lon: -1.9812, neighbors: ['bizkaia', 'alava', 'navarra'] },
  girona: { slug: 'girona', name: 'Girona', lat: 41.9794, lon: 2.8214, neighbors: ['barcelona', 'lleida'] },
  granada: { slug: 'granada', name: 'Granada', lat: 37.1773, lon: -3.5986, neighbors: ['jaen', 'albacete', 'murcia', 'almeria', 'malaga', 'cordoba'] },
  guadalajara: { slug: 'guadalajara', name: 'Guadalajara', lat: 40.6324, lon: -3.1602, neighbors: ['segovia', 'soria', 'zaragoza', 'teruel', 'cuenca', 'madrid'] },
  huelva: { slug: 'huelva', name: 'Huelva', lat: 37.2614, lon: -6.9447, neighbors: ['badajoz', 'sevilla', 'cadiz'] },
  huesca: { slug: 'huesca', name: 'Huesca', lat: 42.1401, lon: -0.4089, neighbors: ['navarra', 'zaragoza', 'lleida'] },
  'illes-balears': { slug: 'illes-balears', name: 'Illes Balears', lat: 39.5696, lon: 2.6502, neighbors: ['barcelona', 'valencia'] },
  jaen: { slug: 'jaen', name: 'Jaén', lat: 37.7796, lon: -3.7849, neighbors: ['ciudad-real', 'albacete', 'granada', 'cordoba'] },
  'a-coruna': { slug: 'a-coruna', name: 'A Coruña', lat: 43.3623, lon: -8.4115, neighbors: ['lugo', 'pontevedra'] },
  'la-rioja': { slug: 'la-rioja', name: 'La Rioja', lat: 42.4627, lon: -2.4450, neighbors: ['alava', 'navarra', 'zaragoza', 'soria', 'burgos'] },
  'las-palmas': { slug: 'las-palmas', name: 'Las Palmas', lat: 28.1235, lon: -15.4363, neighbors: ['santa-cruz-de-tenerife'] },
  leon: { slug: 'leon', name: 'León', lat: 42.5987, lon: -5.5671, neighbors: ['asturias', 'cantabria', 'palencia', 'valladolid', 'zamora', 'ourense', 'lugo'] },
  lleida: { slug: 'lleida', name: 'Lleida', lat: 41.6176, lon: 0.6200, neighbors: ['huesca', 'zaragoza', 'tarragona', 'barcelona', 'girona'] },
  lugo: { slug: 'lugo', name: 'Lugo', lat: 43.0097, lon: -7.5568, neighbors: ['a-coruna', 'pontevedra', 'ourense', 'leon', 'asturias'] },
  madrid: { slug: 'madrid', name: 'Madrid', lat: 40.4168, lon: -3.7038, neighbors: ['segovia', 'guadalajara', 'cuenca', 'toledo', 'avila'] },
  malaga: { slug: 'malaga', name: 'Málaga', lat: 36.7213, lon: -4.4214, neighbors: ['cadiz', 'sevilla', 'cordoba', 'granada'] },
  melilla: { slug: 'melilla', name: 'Melilla', lat: 35.2923, lon: -2.9381, neighbors: ['malaga', 'almeria'] },
  murcia: { slug: 'murcia', name: 'Murcia', lat: 37.9922, lon: -1.1307, neighbors: ['albacete', 'alicante', 'almeria', 'granada'] },
  navarra: { slug: 'navarra', name: 'Navarra', lat: 42.8125, lon: -1.6458, neighbors: ['gipuzkoa', 'alava', 'la-rioja', 'zaragoza', 'huesca'] },
  ourense: { slug: 'ourense', name: 'Ourense', lat: 42.3358, lon: -7.8639, neighbors: ['pontevedra', 'lugo', 'leon', 'zamora'] },
  palencia: { slug: 'palencia', name: 'Palencia', lat: 42.0095, lon: -4.5288, neighbors: ['cantabria', 'burgos', 'valladolid', 'leon'] },
  pontevedra: { slug: 'pontevedra', name: 'Pontevedra', lat: 42.4310, lon: -8.6444, neighbors: ['a-coruna', 'lugo', 'ourense'] },
  salamanca: { slug: 'salamanca', name: 'Salamanca', lat: 40.9701, lon: -5.6635, neighbors: ['zamora', 'valladolid', 'avila', 'caceres'] },
  'santa-cruz-de-tenerife': { slug: 'santa-cruz-de-tenerife', name: 'Santa Cruz de Tenerife', lat: 28.4636, lon: -16.2518, neighbors: ['las-palmas'] },
  segovia: { slug: 'segovia', name: 'Segovia', lat: 40.9429, lon: -4.1088, neighbors: ['valladolid', 'burgos', 'soria', 'guadalajara', 'madrid', 'avila'] },
  sevilla: { slug: 'sevilla', name: 'Sevilla', lat: 37.3891, lon: -5.9845, neighbors: ['huelva', 'badajoz', 'cordoba', 'malaga', 'cadiz'] },
  soria: { slug: 'soria', name: 'Soria', lat: 41.7666, lon: -2.4790, neighbors: ['burgos', 'la-rioja', 'zaragoza', 'guadalajara', 'segovia'] },
  tarragona: { slug: 'tarragona', name: 'Tarragona', lat: 41.1189, lon: 1.2445, neighbors: ['lleida', 'barcelona', 'castellon', 'teruel', 'zaragoza'] },
  teruel: { slug: 'teruel', name: 'Teruel', lat: 40.3456, lon: -1.1065, neighbors: ['zaragoza', 'tarragona', 'castellon', 'valencia', 'cuenca', 'guadalajara'] },
  toledo: { slug: 'toledo', name: 'Toledo', lat: 39.8628, lon: -4.0273, neighbors: ['avila', 'madrid', 'cuenca', 'ciudad-real', 'badajoz', 'caceres'] },
  valencia: { slug: 'valencia', name: 'Valencia', lat: 39.4699, lon: -0.3763, neighbors: ['castellon', 'teruel', 'cuenca', 'albacete', 'alicante'] },
  valladolid: { slug: 'valladolid', name: 'Valladolid', lat: 41.6523, lon: -4.7245, neighbors: ['leon', 'palencia', 'burgos', 'segovia', 'avila', 'salamanca', 'zamora'] },
  zamora: { slug: 'zamora', name: 'Zamora', lat: 41.5035, lon: -5.7468, neighbors: ['leon', 'valladolid', 'salamanca', 'ourense'] },
  zaragoza: { slug: 'zaragoza', name: 'Zaragoza', lat: 41.6488, lon: -0.8891, neighbors: ['navarra', 'huesca', 'lleida', 'tarragona', 'teruel', 'guadalajara', 'soria', 'la-rioja'] },
};

export function normalizeProvinceKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/vizcaya/g, 'bizkaia')
    .replace(/guipuzcoa/g, 'gipuzkoa')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.sqrt(a)));
}

/**
 * Ranking bayesiano ponderado de reseñas externas (Bodas.net, Google, Trustpilot).
 * Exime explícitamente a `edwin-agudelo`.
 */
export function computeBayesianReviewScore(
  rating: number,
  reviewCount: number,
  slug?: string
): number {
  if (slug === 'edwin-agudelo') {
    return 5.0;
  }
  const priorMean = 4.2;
  const minWeight = 8;
  const safeRating = Math.min(5, Math.max(0, Number.isFinite(rating) ? rating : priorMean));
  const safeCount = Math.max(0, Number.isFinite(reviewCount) ? reviewCount : 0);
  const score = (safeCount * safeRating + minWeight * priorMean) / (safeCount + minWeight);
  return Math.round(score * 100) / 100;
}

export interface NeighborCandidateInput {
  slug: string;
  name: string;
  province: string;
  rating?: number;
  reviewCount?: number;
}

export interface NeighborMatchResult<T extends NeighborCandidateInput> {
  candidate: T;
  distanceKm: number;
  provinceName: string;
  bayesianScore: number;
  notice: string;
}

export function findBestNeighborProvinceCandidate<T extends NeighborCandidateInput>(
  requestedProvince: string,
  candidates: readonly T[]
): NeighborMatchResult<T> | null {
  const reqKey = normalizeProvinceKey(requestedProvince);
  const reqNode = PROVINCES_52_NEIGHBORS[reqKey];
  if (!reqNode) return null;

  const scored: NeighborMatchResult<T>[] = [];
  for (const item of candidates) {
    if (item.slug === 'edwin-agudelo') continue;
    const itemKey = normalizeProvinceKey(item.province);
    if (!reqNode.neighbors.includes(itemKey)) continue;
    const itemNode = PROVINCES_52_NEIGHBORS[itemKey];
    if (!itemNode) continue;

    const distanceKm = haversineKm(reqNode.lat, reqNode.lon, itemNode.lat, itemNode.lon);
    const bayesianScore = computeBayesianReviewScore(
      item.rating ?? 4.5,
      item.reviewCount ?? 0,
      item.slug
    );
    scored.push({
      candidate: item,
      distanceKm,
      provinceName: itemNode.name,
      bayesianScore,
      notice: `El proveedor compatible más cercano está a ${distanceKm} km (${itemNode.name})`,
    });
  }

  if (scored.length === 0) return null;

  scored.sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    return b.bayesianScore - a.bayesianScore;
  });

  return scored[0];
}
