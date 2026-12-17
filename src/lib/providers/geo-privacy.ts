import { PROVINCES_52_NEIGHBORS, haversineKm, normalizeProvinceKey } from '@/lib/matching/neighbor-provinces-geo';

export interface PublicGeoProjection {
  readonly lat: number;
  readonly lng: number;
  readonly precision: 'MUNICIPAL_RADIUS' | 'EXACT';
  readonly publicRadiusKm: number;
  readonly label: string;
}

function deterministicHashFraction(seed: string, salt: number): number {
  let hash = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

/**
 * Calcula la distancia Haversine real en backend entre coordenadas exactas cuando
 * existan, cayendo al centroide provincial de las 52 provincias si faltan.
 */
export function computeBackendHaversineDistanceKm(params: {
  readonly originLat?: number | null;
  readonly originLng?: number | null;
  readonly originProvince?: string | null;
  readonly targetLat?: number | null;
  readonly targetLng?: number | null;
  readonly targetProvince: string;
}): number {
  const originProv = params.originProvince
    ? PROVINCES_52_NEIGHBORS[normalizeProvinceKey(params.originProvince)]
    : undefined;
  const targetProv =
    PROVINCES_52_NEIGHBORS[normalizeProvinceKey(params.targetProvince)] ??
    PROVINCES_52_NEIGHBORS.madrid;

  const lat1 =
    typeof params.originLat === 'number' && Number.isFinite(params.originLat)
      ? params.originLat
      : originProv?.lat ?? targetProv.lat;
  const lng1 =
    typeof params.originLng === 'number' && Number.isFinite(params.originLng)
      ? params.originLng
      : originProv?.lon ?? targetProv.lon;

  const lat2 =
    typeof params.targetLat === 'number' && Number.isFinite(params.targetLat)
      ? params.targetLat
      : targetProv.lat;
  const lng2 =
    typeof params.targetLng === 'number' && Number.isFinite(params.targetLng)
      ? params.targetLng
      : targetProv.lon;

  return haversineKm(lat1, lng1, lat2, lng2);
}

/**
 * En fichas gratuitas (`DIRECTORY_UNCLAIMED`) sin desbloqueo, proyecta un área
 * aproximada municipal (~2 km de radio) en lugar de coordenadas exactas.
 */
export function projectPublicGeoLocation(params: {
  readonly slug: string;
  readonly province?: string | null;
  readonly municipality?: string | null;
  readonly exactLat?: number | null;
  readonly exactLng?: number | null;
  readonly isFreeDirectory: boolean;
  readonly hasUnlockedContact?: boolean;
}): PublicGeoProjection {
  const provNode = params.province
    ? PROVINCES_52_NEIGHBORS[normalizeProvinceKey(params.province)]
    : undefined;
  const baseLat =
    typeof params.exactLat === 'number' && Number.isFinite(params.exactLat)
      ? params.exactLat
      : provNode?.lat ?? 40.4168;
  const baseLng =
    typeof params.exactLng === 'number' && Number.isFinite(params.exactLng)
      ? params.exactLng
      : provNode?.lon ?? -3.7038;

  const label = [params.municipality, params.province].filter(Boolean).join(' · ') || 'España';

  if (!params.isFreeDirectory || params.hasUnlockedContact) {
    return {
      lat: Number(baseLat.toFixed(5)),
      lng: Number(baseLng.toFixed(5)),
      precision: 'EXACT',
      publicRadiusKm: 0,
      label,
    };
  }

  // Radio municipal aproximado de ~2 km: desplazamiento determinista ~0.008–0.015 deg
  const angle = deterministicHashFraction(params.slug, 11) * Math.PI * 2;
  const radiusDeg = 0.008 + deterministicHashFraction(params.slug, 29) * 0.007;
  const approxLat = baseLat + Math.sin(angle) * radiusDeg;
  const approxLng = baseLng + Math.cos(angle) * radiusDeg;

  return {
    lat: Number(approxLat.toFixed(3)),
    lng: Number(approxLng.toFixed(3)),
    precision: 'MUNICIPAL_RADIUS',
    publicRadiusKm: 2,
    label: `${label} (zona aprox. 2 km)`,
  };
}
