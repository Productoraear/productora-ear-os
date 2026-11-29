/**
 * ════════════════════════════════════════════════════════════════════════════
 * FORMATOS DE GRUPO Y MÚSICO ADICIONAL — MOTOR PURO (ENTEROS EN CÉNTIMOS)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): selector dinámico de formato (Solista, Dúo,
 * Trío, Cuarteto, Agrupación / Mariachi de 5 a 20 componentes) + contador de
 * músicos (`precio_por_musico_adicional`) con escalado degresivo y desglose
 * del Split Soberano 80/10/10.
 *
 * Reglas duras:
 *  1. CERO cifras nuevas donde ya existe ancla canónica. Solista (350,00 €),
 *     Trío, Quinteto y músico adicional se LEEN del núcleo `./logistics`, que a
 *     su vez deriva del SSOT sellado (`ear-os-ssot.ts`, INV-05/INV-10). Lo que
 *     no está canonizado (dúo, cuarteto, músicos 6..20, recargo de temporada
 *     pico, columna Line Array) se declara aquí con nombre propio como POLÍTICA
 *     TARIFARIA auditable, nunca como un número suelto en la UI.
 *  2. CERO coma flotante en dinero: todo entero en CÉNTIMOS. El reparto 80/10/10
 *     cierra por mayor resto (Hare-Niemeyer) para que la suma sea EXACTA.
 *  3. Determinista: sin `Math.random`, sin `Date.now`. Mismo input ⇒ mismo total
 *     y misma huella.
 *  4. Isomorfo: no importa `node:crypto`. La huella es FNV-1a y se llama
 *     `lineupFingerprint`, NO `sha256`: bautizar mal el algoritmo sería fachada.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  BASE_SOLISTA,
  DEPOSITO_STRIPE,
  GRUPO_MIN_MUSICOS,
  SPLIT_SOBERANO,
  SUPLEMENTO_MUSICO_ADICIONAL_EUR,
  SUPLEMENTO_QUINTETO,
  SUPLEMENTO_TRIO,
  computeSovereignLogistics,
  type SovereignLogistics,
} from './logistics';

/* ─────────────────────────────────────────────────────────────────────────────
 * 1 · FORMATOS
 * ───────────────────────────────────────────────────────────────────────────── */

export type GroupFormatId = 'solista' | 'duo' | 'trio' | 'cuarteto' | 'agrupacion';

export const GROUP_FORMAT_IDS: readonly GroupFormatId[] = Object.freeze([
  'solista',
  'duo',
  'trio',
  'cuarteto',
  'agrupacion',
]);

export interface GroupFormatSpec {
  readonly id: GroupFormatId;
  readonly label: string;
  readonly hint: string;
  /** Componentes mínimos del formato (Solista 1, Agrupación 5). */
  readonly minMusicians: number;
  readonly maxMusicians: number;
  /** `true` si su tarifa base está sellada en el núcleo canónico. */
  readonly canonical: boolean;
}

/** Techo operativo de una agrupación (la directiva fija 5 a 20 componentes). */
export const MAX_GROUP_MUSICIANS = 20;

export const GROUP_FORMATS: Readonly<Record<GroupFormatId, GroupFormatSpec>> = Object.freeze({
  solista: {
    id: 'solista',
    label: 'Solista',
    hint: 'Voz y guitarra. Base del SSOT (350,00 €).',
    minMusicians: 1,
    maxMusicians: 1,
    canonical: true,
  },
  duo: {
    id: 'duo',
    label: 'Dúo',
    hint: 'Dos voces o voz e instrumento. Tramos degresivos desde el solista.',
    minMusicians: 2,
    maxMusicians: 2,
    canonical: false,
  },
  trio: {
    id: 'trio',
    label: 'Trío',
    hint: 'Formato acústico de cóctel y ceremonia (suplemento canónico).',
    minMusicians: 3,
    maxMusicians: 3,
    canonical: true,
  },
  cuarteto: {
    id: 'cuarteto',
    label: 'Cuarteto',
    hint: 'Cuerda, metales o voces. Tramo degresivo entre trío y quinteto.',
    minMusicians: 4,
    maxMusicians: 4,
    canonical: false,
  },
  agrupacion: {
    id: 'agrupacion',
    label: 'Agrupación / Mariachi',
    hint: 'De 5 a 20 componentes con escalado degresivo por músico adicional.',
    minMusicians: GRUPO_MIN_MUSICOS,
    maxMusicians: MAX_GROUP_MUSICIANS,
    canonical: true,
  },
});

/** Céntimos de las anclas canónicas (derivadas del núcleo, no re-tecleadas). */
export const GROUP_BASE_CENTS: Readonly<Record<'solista' | 'trio' | 'agrupacion', number>> = Object.freeze(
  {
    solista: BASE_SOLISTA * 100,
    trio: (BASE_SOLISTA + SUPLEMENTO_TRIO) * 100,
    agrupacion: (BASE_SOLISTA + SUPLEMENTO_QUINTETO) * 100,
  },
);
/* ─────────────────────────────────────────────────────────────────────────────
 * 2 · PRECIO POR MÚSICO ADICIONAL (ESCALADO DEGRESIVO)
 * ───────────────────────────────────────────────────────────────────────────── */

/** Un tramo de escalado: posiciones de músico y porcentaje del suplemento. */
export interface AdditionalMusicianTier {
  /** Última posición del músico que entra en este tramo (incluida). */
  readonly upTo: number;
  /** Porcentaje entero del suplemento canónico que se cobra en el tramo. */
  readonly pct: number;
  readonly label: string;
}

/**
 * POLÍTICA TARIFARIA DECLARADA (no canonizada en el SSOT sellado): a partir del
 * segundo músico el importe adicional es degresivo porque el coste marginal baja
 * (un solo transporte, una sola prueba de sonido, un solo técnico).
 */
export const ADDITIONAL_MUSICIAN_TIERS: readonly AdditionalMusicianTier[] = Object.freeze([
  { upTo: 3, pct: 100, label: 'Entrada de sección' },
  { upTo: 6, pct: 75, label: 'Ampliación de sección' },
  { upTo: 12, pct: 60, label: 'Formación de gala' },
  { upTo: MAX_GROUP_MUSICIANS, pct: 50, label: 'Gran agrupación' },
]);

/**
 * `precio_por_musico_adicional`: céntimos del músico en la posición indicada.
 * Determinista y entero: el porcentaje se aplica sobre el suplemento canónico.
 */
export function precioPorMusicoAdicionalCents(position: number): number {
  const full = SUPLEMENTO_MUSICO_ADICIONAL_EUR * 100;
  const clamped = Math.min(MAX_GROUP_MUSICIANS, Math.max(2, Math.trunc(position)));
  const tier = ADDITIONAL_MUSICIAN_TIERS.find((candidate) => clamped <= candidate.upTo);
  if (tier === undefined) return full;
  return Math.round((full * tier.pct) / 100);
}

/** Céntimos acumulados por todos los músicos POR ENCIMA del primero. */
export function musiciansBeyondFirstCents(musicians: number): number {
  const total = Math.min(MAX_GROUP_MUSICIANS, Math.max(1, Math.trunc(musicians)));
  let cents = 0;
  for (let position = 2; position <= total; position += 1) {
    cents += precioPorMusicoAdicionalCents(position);
  }
  return cents;
}

/** Tramo concreto en el que cae la posición indicada (para rotular el contador). */
export function tierForPosition(position: number): AdditionalMusicianTier {
  const clamped = Math.min(MAX_GROUP_MUSICIANS, Math.max(2, Math.trunc(position)));
  return (
    ADDITIONAL_MUSICIAN_TIERS.find((candidate) => clamped <= candidate.upTo) ??
    ADDITIONAL_MUSICIAN_TIERS[ADDITIONAL_MUSICIAN_TIERS.length - 1]!
  );
}

/** Un tramo con los músicos que caen dentro y su importe (unitario × cantidad). */
export interface MusicianTierBucket {
  readonly tier: AdditionalMusicianTier;
  readonly musicians: number;
  readonly unitCents: number;
  readonly amountCents: number;
}

/**
 * Desglose por tramos del escalado. Cumple SIEMPRE
 * `Σ amountCents === musiciansBeyondFirstCents(musicians)`: es la identidad que
 * el arnés verifica para que el contador no pueda mentir sobre lo que cobra.
 */
export function musicianTierBuckets(musicians: number): readonly MusicianTierBucket[] {
  const total = Math.min(MAX_GROUP_MUSICIANS, Math.max(1, Math.trunc(musicians)));
  const buckets: MusicianTierBucket[] = [];
  let from = 2;
  for (const tier of ADDITIONAL_MUSICIAN_TIERS) {
    const to = Math.min(total, tier.upTo);
    const count = to - from + 1;
    if (count > 0) {
      const unitCents = Math.round((SUPLEMENTO_MUSICO_ADICIONAL_EUR * 100 * tier.pct) / 100);
      buckets.push({ tier, musicians: count, unitCents, amountCents: unitCents * count });
    }
    from = tier.upTo + 1;
    if (from > total) break;
  }
  return buckets;
}

/** Acota el número de músicos al rango del formato. */
export function clampMusicians(format: GroupFormatId, musicians: number): number {
  const spec = GROUP_FORMATS[format];
  if (!Number.isFinite(musicians)) return spec.minMusicians;
  return Math.min(spec.maxMusicians, Math.max(spec.minMusicians, Math.trunc(musicians)));
}

/**
 * Tarifa base del formato para un número de componentes:
 *  · Anclas canónicas respetadas (Solista 350,00 €, Trío, Agrupación ≥ Quinteto).
 *  · Fuera de ancla, escalado degresivo desde el suelo del SSOT.
 *  · La agrupación NUNCA cotiza por debajo del quinteto canónico (750,00 €).
 */
export function formatBaseCents(format: GroupFormatId, musicians: number): number {
  const count = clampMusicians(format, musicians);
  if (format === 'solista') return GROUP_BASE_CENTS.solista;
  const degressive = BASE_SOLISTA * 100 + musiciansBeyondFirstCents(count);
  if (format === 'trio') return Math.max(GROUP_BASE_CENTS.trio, degressive);
  if (format === 'agrupacion') return Math.max(GROUP_BASE_CENTS.agrupacion, degressive);
  return degressive;
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 3 · RIDER DE SONIDO Y TEMPORADA PICO (POLÍTICA TARIFARIA DECLARADA)
 * ───────────────────────────────────────────────────────────────────────────── */

/**
 * Rider de sonido del formato. `line_array` es la columna para macrodiscotecas y
 * festivales (>200 pax o exterior) exigida por la Ley 37/2003 (INV-13): no es un
 * adorno de catálogo, es el sistema que sostiene la presión sonora con limitador.
 */
export type GroupSoundRider = 'standard' | 'bose_f1_elite' | 'line_array';

export const GROUP_RIDER_CENTS: Readonly<Record<GroupSoundRider, number>> = Object.freeze({
  standard: 0,
  bose_f1_elite: 150 * 100,
  line_array: 450 * 100,
});

export const GROUP_RIDER_LABEL: Readonly<Record<GroupSoundRider, string>> = Object.freeze({
  standard: 'PA portátil (equipo del formato)',
  bose_f1_elite: 'Bose F1 812 + microfonía de gala',
  line_array: 'Columna Line Array + limitador < 75 dB (Ley 37/2003)',
});

/** Recargo de temporada pico declarado (Nochevieja / Navidad / Reyes). */
export const PEAK_SEASON_SURCHARGE_PCT = 40;

/** Fechas de temporada pico en formato `MM-DD` (determinista, sin `Date`). */
export const PEAK_SEASON_DATES: readonly string[] = Object.freeze([
  '12-24',
  '12-25',
  '12-31',
  '01-01',
  '01-05',
  '01-06',
]);

/** `true` si la fecha ISO (`YYYY-MM-DD`) cae en temporada pico. */
export function isPeakSeasonDate(isoDate: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (match === null) return false;
  return PEAK_SEASON_DATES.includes(`${match[2]}-${match[3]}`);
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 4 · REPARTO 80/10/10 EN CÉNTIMOS ENTEROS (MAYOR RESTO · HARE-NIEMEYER)
 * ───────────────────────────────────────────────────────────────────────────── */

export interface SovereignCentsSplit {
  readonly artistaCents: number;
  readonly earOsCents: number;
  readonly vimumeCents: number;
  readonly algorithm: 'HARE_NIEMEYER_INTEGER_CENTS';
}

/**
 * Reparte un total entero en la proporción del Split Soberano garantizando
 * `artista + earOs + vimume === total`. Sin `Math.round` suelto: suelo entero más
 * mayor resto, que es lo que impide que un céntimo se evapore o se duplique.
 */
export function splitSovereignCents(totalCents: number): SovereignCentsSplit {
  const total = Math.max(0, Math.trunc(totalCents));
  const ratios = [SPLIT_SOBERANO.artist, SPLIT_SOBERANO.earOs, SPLIT_SOBERANO.vimume];
  const quotas = ratios.map((ratio) => total * ratio);
  const floors = quotas.map((quota) => Math.floor(quota));
  let remaining = total - floors.reduce((acc, value) => acc + value, 0);
  const order = quotas
    .map((quota, index) => ({ index, remainder: quota - Math.floor(quota) }))
    .sort((left, right) => right.remainder - left.remainder || left.index - right.index);
  for (const entry of order) {
    if (remaining <= 0) break;
    floors[entry.index] += 1;
    remaining -= 1;
  }
  return {
    artistaCents: floors[0] ?? 0,
    earOsCents: floors[1] ?? 0,
    vimumeCents: floors[2] ?? 0,
    algorithm: 'HARE_NIEMEYER_INTEGER_CENTS',
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 5 · VALORACIÓN COMPLETA DE LA FORMACIÓN
 * ───────────────────────────────────────────────────────────────────────────── */

export interface GroupLineupInput {
  readonly format: GroupFormatId;
  readonly musicians: number;
  readonly soundRider?: GroupSoundRider;
  readonly distanceKm?: number;
  /** Hora de fin en formato 24 h (3.5 = 03:30). Activa el suplemento hotelero. */
  readonly endHour?: number;
  readonly franchiseKm?: number;
  /** Fecha ISO del evento; si cae en temporada pico se aplica el recargo. */
  readonly eventDate?: string;
  /** Recargo de temporada explícito en puntos enteros (si no, el declarado). */
  readonly seasonSurchargePct?: number;
  /**
   * Presupuesto CERRADO del CEO. Si llega, el total se respeta al céntimo y la
   * diferencia con la tarifa de lista se declara en su propia línea (nunca se
   * ajusta en silencio ni se oculta un redondeo).
   */
  readonly closedTotalCents?: number;
}

export interface GroupLineupLine {
  readonly key:
    | 'musicians-base'
    | 'musicians-additional'
    | 'sound-rider'
    | 'travel'
    | 'hotel'
    | 'peak-season'
    | 'closed-budget-adjustment';
  readonly label: string;
  readonly unitCents: number;
  readonly quantity: number;
  readonly amountCents: number;
}

export interface GroupLineupValuation {
  readonly format: GroupFormatId;
  readonly musicians: number;
  readonly lines: readonly GroupLineupLine[];
  /** Suma de líneas = tarifa de lista (antes de ajuste a presupuesto cerrado). */
  readonly listSubtotalCents: number;
  readonly totalCents: number;
  readonly closedTotalCents: number | null;
  readonly closedBudgetDeltaCents: number;
  readonly depositCents: number;
  readonly balanceCents: number;
  readonly split: SovereignCentsSplit;
  readonly logistics: SovereignLogistics;
  readonly seasonSurchargePct: number;
  readonly lineupFingerprint: string;
  /** Avisos que el operador debe ver (nunca maquillados). */
  readonly warnings: readonly string[];
}

/** FNV-1a de 32 bits con avalancha final. Síncrono y sin `node:crypto`. */
function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x21f0aaad) >>> 0;
  hash ^= hash >>> 15;
  return hash >>> 0;
}

/** Formato monetario español. Sólo presentación: cero aritmética de dinero. */
export function formatCentsEs(cents: number): string {
  return new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/**
 * Huella determinista de la formación (FNV-1a, NO criptográfica).
 * Sirve para idempotencia y para el sello de la ruta de cobro: dos cotizaciones
 * idénticas comparten huella; cambiar músicos, rider o total la cambia. Se firma
 * sobre los IMPORTES, no sobre la geometría del catálogo.
 */
export function lineupFingerprint(valuation: {
  readonly format: GroupFormatId;
  readonly musicians: number;
  readonly totalCents: number;
  readonly lines: readonly GroupLineupLine[];
}): string {
  const canonical = [
    valuation.format,
    String(valuation.musicians),
    String(valuation.totalCents),
    valuation.lines.map((line) => `${line.key}:${line.quantity}:${line.amountCents}`).join(','),
  ].join('|');
  return `${fnv1a32(canonical, 0x811c9dc5).toString(36)}${fnv1a32(canonical, 0x01000193).toString(36)}`;
}

/** Porcentaje de temporada pico efectivo (explícito manda; si no, la fecha). */
export function resolveSeasonSurchargePct(input: GroupLineupInput): number {
  if (typeof input.seasonSurchargePct === 'number' && Number.isFinite(input.seasonSurchargePct)) {
    return Math.max(0, Math.min(200, Math.trunc(input.seasonSurchargePct)));
  }
  return input.eventDate !== undefined && isPeakSeasonDate(input.eventDate)
    ? PEAK_SEASON_SURCHARGE_PCT
    : 0;
}

export function closedBudgetAdjustmentLabel(deltaCents: number): string {
  return deltaCents > 0
    ? `Ampliación de alcance para cuadrar el presupuesto cerrado (+${formatCentsEs(deltaCents)} €)`
    : `Descuento de cierre para cuadrar el presupuesto cerrado (${formatCentsEs(deltaCents)} €)`;
}

/** Avisos deterministas del expediente. Ninguno se oculta en la UI. */
export function buildLineupWarnings(input: {
  readonly closedTotalCents: number | null;
  readonly closedBudgetDeltaCents: number;
  readonly listSubtotalCents: number;
  readonly depositCents: number;
  readonly totalCents: number;
  readonly musicians: number;
}): readonly string[] {
  const warnings: string[] = [];
  if (input.closedBudgetDeltaCents < 0) {
    warnings.push(
      `PRESUPUESTO_CERRADO_POR_DEBAJO_DE_TARIFA: lista ${formatCentsEs(
        input.listSubtotalCents,
      )} € frente a cierre ${formatCentsEs(input.totalCents)} €.`,
    );
  }
  if (input.closedTotalCents !== null && input.closedBudgetDeltaCents > 0) {
    warnings.push(
      `PRESUPUESTO_CERRADO_POR_ENCIMA_DE_TARIFA: ${formatCentsEs(
        input.closedBudgetDeltaCents,
      )} € de alcance extra declarados como línea, no absorbidos.`,
    );
  }
  if (input.totalCents > 0 && input.depositCents >= input.totalCents) {
    warnings.push('DEPOSITO_ACOTADO_AL_TOTAL: la fecha no puede retener más que el importe total.');
  }
  if (input.musicians >= MAX_GROUP_MUSICIANS) {
    warnings.push('FORMACION_EN_TOPE: 20 componentes es el máximo operativo de una agrupación.');
  }
  return warnings;
}

/**
 * Valora una formación completa: caché base + escalado degresivo por músico
 * adicional + rider de sonido + logística (franquicia y pernocta) + temporada
 * pico, todo en céntimos enteros.
 *
 * Presupuesto cerrado: si llega un total fijado, ESE total manda y la diferencia
 * con la tarifa de lista se declara en su propia línea. Nunca se recorta en
 * silencio (la doctrina prohíbe el recorte que oculta, AGENTS.md §1.2).
 */
export function valuateGroupLineup(input: GroupLineupInput): GroupLineupValuation {
  const format = input.format;
  const musicians = clampMusicians(format, input.musicians);
  const rider: GroupSoundRider = input.soundRider ?? 'standard';
  const logistics = computeSovereignLogistics(input.distanceKm ?? 0, input.endHour, {
    franchiseKm: input.franchiseKm,
  });

  const lines: GroupLineupLine[] = [];
  const baseCents = formatBaseCents(format, musicians);
  lines.push({
    key: 'musicians-base',
    label: `${GROUP_FORMATS[format].label} · base de formato`,
    unitCents: baseCents,
    quantity: 1,
    amountCents: baseCents,
  });

  let additionalCents = 0;
  for (const bucket of musicianTierBuckets(musicians)) {
    additionalCents += bucket.amountCents;
    lines.push({
      key: 'musicians-additional',
      label: `${bucket.tier.label} (${bucket.tier.pct} % del suplemento canónico)`,
      unitCents: bucket.unitCents,
      quantity: bucket.musicians,
      amountCents: bucket.amountCents,
    });
  }

  const riderCents = GROUP_RIDER_CENTS[rider];
  if (riderCents > 0) {
    lines.push({
      key: 'sound-rider',
      label: GROUP_RIDER_LABEL[rider],
      unitCents: riderCents,
      quantity: 1,
      amountCents: riderCents,
    });
  }

  const travelCents = Math.round(logistics.travelCost * 100);
  if (travelCents > 0) {
    lines.push({
      key: 'travel',
      label: `Desplazamiento · ${logistics.billableKm} km facturables (franquicia ${logistics.franchiseKm} km)`,
      unitCents: travelCents,
      quantity: 1,
      amountCents: travelCents,
    });
  }

  const hotelCents = Math.round(logistics.hotelSupplement * 100);
  if (hotelCents > 0) {
    lines.push({
      key: 'hotel',
      label: 'Pernocta del equipo (cierre posterior a las 03:00 o distancia sobre 200 km)',
      unitCents: hotelCents,
      quantity: 1,
      amountCents: hotelCents,
    });
  }

  const performanceCents = baseCents + additionalCents + riderCents;
  const seasonSurchargePct = resolveSeasonSurchargePct(input);
  const seasonCents = Math.round((performanceCents * seasonSurchargePct) / 100);
  if (seasonCents > 0) {
    lines.push({
      key: 'peak-season',
      label: `Recargo de temporada pico (${seasonSurchargePct} % sobre la actuación)`,
      unitCents: seasonCents,
      quantity: 1,
      amountCents: seasonCents,
    });
  }

  const listSubtotalCents = lines.reduce((acc, line) => acc + line.amountCents, 0);
  const closedTotalCents =
    typeof input.closedTotalCents === 'number' &&
    Number.isInteger(input.closedTotalCents) &&
    input.closedTotalCents > 0
      ? input.closedTotalCents
      : null;
  const closedBudgetDeltaCents = closedTotalCents === null ? 0 : closedTotalCents - listSubtotalCents;

  if (closedTotalCents !== null && closedBudgetDeltaCents !== 0) {
    lines.push({
      key: 'closed-budget-adjustment',
      label: closedBudgetAdjustmentLabel(closedBudgetDeltaCents),
      unitCents: closedBudgetDeltaCents,
      quantity: 1,
      amountCents: closedBudgetDeltaCents,
    });
  }

  const totalCents = closedTotalCents ?? listSubtotalCents;
  const depositCents = Math.min(DEPOSITO_STRIPE * 100, Math.max(0, totalCents));

  return {
    format,
    musicians,
    lines,
    listSubtotalCents,
    totalCents,
    closedTotalCents,
    closedBudgetDeltaCents,
    depositCents,
    balanceCents: Math.max(0, totalCents - depositCents),
    split: splitSovereignCents(totalCents),
    logistics,
    seasonSurchargePct,
    lineupFingerprint: lineupFingerprint({ format, musicians, totalCents, lines }),
    warnings: buildLineupWarnings({
      closedTotalCents,
      closedBudgetDeltaCents,
      listSubtotalCents,
      depositCents,
      totalCents,
      musicians,
    }),
  };
}




