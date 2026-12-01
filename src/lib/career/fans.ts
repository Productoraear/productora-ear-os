/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · AGREGACIÓN DEL DEPARTAMENTO AUDIENCIA / FANS (W53_T18)
 * ════════════════════════════════════════════════════════════════════════════
 * Módulo PURO (sin Prisma, sin red, sin reloj): recibe filas ya leídas y
 * devuelve desgloses deterministas. Sin `any`, strict.
 *
 * Reglas NO negociables:
 *   1. CERO INVENTIVA: país, ciudad, consentimiento y origen se leen de las
 *      columnas REALES del modelo `FanContact`. Campos que el modelo no captura
 *      (edad, género, renta) se declaran ausentes: jamás se estiman (AF-2).
 *   2. RGPD (Ley 3/2018 / GDPR): el único segmento accionable es el de filas
 *      con `consent: "granted"`. `unknown` y `revoked` nunca entran en un
 *      segmento de campaña; el corte `segmentable` NUNCA mezcla filas sin
 *      consentimiento (SEC-1 aplicado a datos personales).
 *   3. DETERMINISMO: mismas filas → mismos desgloses y mismo orden (locale-free
 *      en las claves de orden). Cero `Math.random()`.
 *   4. Orden estable: recuento descendente y, a empate, clave ascendente.
 * ════════════════════════════════════════════════════════════════════════════
 */

/** Consentimiento declarado en el schema (`CareerFanConsent`). */
export type FanConsent = 'unknown' | 'granted' | 'revoked';

/** Subconjunto de `FanContact` que el departamento consume (espejo del select). */
export interface FanContactRow {
  readonly displayName: string | null;
  readonly email: string | null;
  readonly country: string;
  readonly city: string | null;
  readonly consent: FanConsent;
  readonly source: string;
  readonly tags: unknown;
  readonly lastSeenAt: Date | null;
  readonly createdAt: Date;
}

/** Elemento de un desglose de recuento: clave + filas que la cumplen. */
export interface CountedItem {
  readonly key: string;
  readonly count: number;
}

/** Desglose demográfico REAL derivado de las columnas rellenadas. */
export interface FanDemographics {
  readonly total: number;
  readonly withCountry: number;
  /** Países por recuento (ISO 3166-1 alfa-2 reales, nunca inventados). */
  readonly countries: readonly CountedItem[];
  readonly withCity: number;
  /** Top de ciudades por recuento (hasta 8). */
  readonly topCities: readonly CountedItem[];
}

/** Segmentación básica del departamento, con corte RGPD explícito. */
export interface FanSegments {
  readonly total: number;
  /** Origen del alta (whatsapp | web | gig | csv | manual) por recuento. */
  readonly bySource: readonly CountedItem[];
  readonly byConsent: Readonly<Record<FanConsent, number>>;
  /** Filas con consentimiento `granted`: ÚNICO segmento accionable. */
  readonly segmentable: number;
  /** Filas sin consentimiento validado: no se pueden contactar. */
  readonly nonSegmentable: number;
}

/** Guarda de dominio: un string del schema se acota antes de usarse en UI. */
export function isFanConsent(value: string): value is FanConsent {
  return value === 'unknown' || value === 'granted' || value === 'revoked';
}

/** Guarda de `tags` (Json en BD): solo arrays de string, lo demás se descarta. */
export function safeTags(tags: unknown): readonly string[] {
  if (!Array.isArray(tags)) return [];
  return tags.filter((tag): tag is string => typeof tag === 'string');
}

/** Etiqueta de presentación de un país: mapa estático, con código como fallback. */
const COUNTRY_LABELS: Readonly<Record<string, string>> = {
  ES: 'España',
  AR: 'Argentina',
  MX: 'México',
  CO: 'Colombia',
  CL: 'Chile',
  PE: 'Perú',
  US: 'Estados Unidos',
  GB: 'Reino Unido',
  FR: 'Francia',
  DE: 'Alemania',
  IT: 'Italia',
  PT: 'Portugal',
  DO: 'República Dominicana',
  VE: 'Venezuela',
  EC: 'Ecuador',
  BO: 'Bolivia',
  UY: 'Uruguay',
  PY: 'Paraguay',
  BR: 'Brasil',
  CU: 'Cuba',
};

export function countryLabel(code: string): string {
  return COUNTRY_LABELS[code.toUpperCase()] ?? code.toUpperCase();
}

function sortCounted(entries: readonly (readonly [string, number])[]): CountedItem[] {
  return entries
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/** Recuentos de países y ciudades sobre el total de filas. Total y determinista. */
export function demographicsOf(rows: readonly FanContactRow[]): FanDemographics {
  const countryCounts = new Map<string, number>();
  let withCountry = 0;
  for (const row of rows) {
    const code = row.country.trim().toUpperCase();
    if (code === '') continue;
    withCountry += 1;
    countryCounts.set(code, (countryCounts.get(code) ?? 0) + 1);
  }

  const cityCounts = new Map<string, number>();
  let withCity = 0;
  for (const row of rows) {
    const name = row.city?.trim();
    if (name === undefined || name === '') continue;
    withCity += 1;
    cityCounts.set(name, (cityCounts.get(name) ?? 0) + 1);
  }

  return {
    total: rows.length,
    withCountry,
    countries: sortCounted([...countryCounts.entries()]),
    withCity,
    topCities: sortCounted([...cityCounts.entries()]).slice(0, 8),
  };
}

/** Segmentación básica: origen + consentimiento, con corte RGPD explícito. */
export function segmentFans(rows: readonly FanContactRow[]): FanSegments {
  const bySourceMap = new Map<string, number>();
  const byConsent: Record<FanConsent, number> = { unknown: 0, granted: 0, revoked: 0 };

  for (const row of rows) {
    const source = row.source.trim() === '' ? 'manual' : row.source.trim();
    bySourceMap.set(source, (bySourceMap.get(source) ?? 0) + 1);
    byConsent[row.consent] += 1;
  }

  return {
    total: rows.length,
    bySource: sortCounted([...bySourceMap.entries()]),
    byConsent,
    segmentable: byConsent.granted,
    nonSegmentable: byConsent.unknown + byConsent.revoked,
  };
}