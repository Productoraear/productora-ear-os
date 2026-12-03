/**
 * ════════════════════════════════════════════════════════════════════════════
 * SEATING PLANNER PRO — MOTOR CAD 2D S-CLASS (PURO, SIN DOM, SIN I/O)
 * ════════════════════════════════════════════════════════════════════════════
 * Skill rectora: `.antigravity/skills/marketing-leadmagnet-seating.md`
 *   · El plano organiza, NO cotiza (FASE 3.4). Cero importes aquí.
 *   · 6 capas CAD estrictas: floor -> structure -> furniture -> seating -> decor -> overhead.
 *   · 7 bibliotecas vectoriales (66 FixtureKind + 4 presets de mesas = 70 elementos vectoriales).
 *   · 7 pavimentos arquitectónicos (FloorMaterial) y ergonomía cenital 45 cm + 15 cm.
 *   · Historial Undo/Redo inmutable, snap 10/25/50/0 cm, pasillos < 60 cm,
 *     duplicación (Ctrl+D), rotación imantada 15°/45°/90° y bloqueo (`locked`).
 *
 * Leyes de implementación:
 *   1. Determinista: sin `Math.random`, sin `Date.now`.
 *   2. Cero `any`: todo tipado, cerrado y exhaustivo.
 *   3. TODA mutación es una función pura e idempotente de este módulo.
 * ════════════════════════════════════════════════════════════════════════════
 */

/** Tipologías admitidas por la skill (FASE 2 · segmentación). */
export type TableShape = 'round' | 'rectangular' | 'presidential';

/* ─────────────────────────────────────────────────────────────────────────────
 * 1 · CONTROL INDIVIDUAL DEL ELEMENTO (rotación, escala, plazas, snap)
 * ───────────────────────────────────────────────────────────────────────────── */

/** Pasos de rotación ofrecidos en la UI. El modelo admite giro libre 0–359. */
export const ROTATION_STEPS_DEG = Object.freeze([0, 45, 90, 135, 180, 225, 270, 315] as const);

/** Pasos de imantación angular CAD (15°, 45°, 90°). */
export type RotationSnapDeg = 15 | 45 | 90;
export const ROTATION_SNAP_OPTIONS_DEG: readonly RotationSnapDeg[] = Object.freeze([15, 45, 90]);

/** Opciones de cuadrícula milimétrica en centímetros (0 = movimiento libre). */
export type GridSnapCm = 0 | 10 | 25 | 50;
export const GRID_SNAP_OPTIONS_CM: readonly GridSnapCm[] = Object.freeze([10, 25, 50, 0]);

/** Escala mínima/máxima de una mesa (proporcional a su geometría nominal). */
export const MIN_ELEMENT_SCALE = 0.6;
export const MAX_ELEMENT_SCALE = 1.8;
export const ELEMENT_SCALE_STEP = 0.1;

/** Asientos por mesa: suelo legal de banquete y techo físico del tablero. */
export const MIN_TABLE_SEATS = 2;
export const MAX_TABLE_SEATS = 12;

/** Plazas admitidas: 2 a 12 en TODAS las tipologías. */
export function tableSeatRange(shape: TableShape): { readonly min: number; readonly max: number } {
  return { min: MIN_TABLE_SEATS, max: Math.min(MAX_TABLE_SEATS, MAX_SEATS_BY_SHAPE[shape]) };
}

/** Normaliza una rotación a un entero de 0–359 grados. */
export function normalizeRotation(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const wrapped = Math.round(deg) % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/** Imanta un ángulo al paso configurado (15°, 45° o 90°) y normaliza 0–359. */
export function snapRotationDeg(deg: number, stepDeg: RotationSnapDeg = 15): number {
  if (!Number.isFinite(deg)) return 0;
  const step = stepDeg === 90 ? 90 : stepDeg === 45 ? 45 : 15;
  return normalizeRotation(Math.round(deg / step) * step);
}

/** Imanta una coordenada en metros a la cuadrícula elegida (10/25/50 cm o libre 0). */
export function snapMeters(valueM: number, snapCm: GridSnapCm): number {
  if (!Number.isFinite(valueM)) return 0;
  const nonNegative = Math.max(0, valueM);
  if (snapCm <= 0) return round2(nonNegative);
  const stepM = snapCm / 100;
  return round2(Math.round(nonNegative / stepM) * stepM);
}

/** Acota la escala al rango operable y la redondea a 0,01 para no arrastrar flotantes. */
export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  const clamped = Math.min(MAX_ELEMENT_SCALE, Math.max(MIN_ELEMENT_SCALE, scale));
  return Math.round(clamped * 100) / 100;
}

/** Acota los asientos al rango del elemento. Nunca deja la mesa sin plazas. */
export function clampSeats(shape: TableShape, seats: number): number {
  const range = tableSeatRange(shape);
  if (!Number.isFinite(seats)) return range.min;
  return Math.min(range.max, Math.max(range.min, Math.trunc(seats)));
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 2 · INVITADOS, ETIQUETAS Y DIETAS
 * ───────────────────────────────────────────────────────────────────────────── */

/** Vocabulario cerrado de etiquetas (un solo acento de color por categoría). */
export type GuestTag = 'novia' | 'novio' | 'amigos' | 'ninos' | 'vip';

export const GUEST_TAGS: readonly GuestTag[] = Object.freeze(['novia', 'novio', 'amigos', 'ninos', 'vip']);

export interface GuestTagStyle {
  readonly label: string;
  readonly hex: string;
}

export const GUEST_TAG_STYLE: Readonly<Record<GuestTag, GuestTagStyle>> = Object.freeze({
  novia: { label: 'Novia', hex: '#f4a1c0' },
  novio: { label: 'Novio', hex: '#7fb2ff' },
  amigos: { label: 'Amigos', hex: '#00E5FF' },
  ninos: { label: 'Niños', hex: '#57d99a' },
  vip: { label: 'VIP / Familia directa', hex: '#ecb613' },
});

/** Estado RSVP de un invitado. `pending` = invitado sin confirmar. */
export type RsvpState = 'pending' | 'confirmed';

export type DietaryTag =
  | 'celiaco'
  | 'vegano'
  | 'vegetariano'
  | 'sin-lactosa'
  | 'alergia-marisco'
  | 'alergia-frutos-secos'
  | 'embarazada'
  | 'infantil'
  | 'otro';

export const DIETARY_TAGS: readonly DietaryTag[] = Object.freeze([
  'celiaco',
  'vegano',
  'vegetariano',
  'sin-lactosa',
  'alergia-marisco',
  'alergia-frutos-secos',
  'embarazada',
  'infantil',
  'otro',
]);

/** Suplemento por gestión de menús especiales y alérgenos: 0 céntimos (incluido). */
export const DIETARY_SUPPLEMENT_CENTS = 0;
export const DIETARY_SUPPLEMENT_LABEL = '0,00 €';

export interface DietaryTagInfo {
  readonly label: string;
  readonly badge: string;
}

export const DIETARY_INFO: Readonly<Record<DietaryTag, DietaryTagInfo>> = Object.freeze({
  celiaco: { label: 'Celíaco (Sin Gluten)', badge: 'GF' },
  vegano: { label: 'Vegano', badge: 'VG' },
  vegetariano: { label: 'Vegetariano', badge: 'VT' },
  'sin-lactosa': { label: 'Sin Lactosa', badge: 'LF' },
  'alergia-marisco': { label: 'Alergia Marisco', badge: 'MS' },
  'alergia-frutos-secos': { label: 'Frutos Secos', badge: 'FS' },
  embarazada: { label: 'Embarazada / Inmuno', badge: 'EM' },
  infantil: { label: 'Menú Infantil', badge: 'INF' },
  otro: { label: 'Otra Intolerancia', badge: 'OTR' },
});

export interface SeatingGuest {
  readonly id: string;
  readonly name: string;
  readonly tag: GuestTag;
  readonly rsvp: RsvpState;
  readonly tableId: string | null;
  readonly seatIndex: number | null;
  readonly dietary?: readonly DietaryTag[];
  readonly dietaryNotes?: string;
}

/** `true` si el invitado ya está sentado en una mesa concreta. */
export function isGuestSeated(guest: SeatingGuest): boolean {
  return guest.tableId !== null && guest.seatIndex !== null;
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 3 · 6 CAPAS CAD, PAVIMENTOS, SILLERÍA Y 7 BIBLIOTECAS VECTORIALES (66 FIXTURES)
 * ───────────────────────────────────────────────────────────────────────────── */

/** 7 pavimentos arquitectónicos seleccionables para el lienzo CAD. */
export type FloorMaterial =
  | 'obsidian-cad'
  | 'oak-deck'
  | 'walnut-deck'
  | 'lawn-grass'
  | 'microcement'
  | 'wedding-carpet'
  | 'caserio-stone';

export interface FloorMaterialSpec {
  readonly id: FloorMaterial;
  readonly label: string;
  readonly baseHex: string;
  readonly accentHex: string;
  readonly strokeHex: string;
}

export const FLOOR_MATERIALS: readonly FloorMaterial[] = Object.freeze([
  'obsidian-cad',
  'oak-deck',
  'walnut-deck',
  'lawn-grass',
  'microcement',
  'wedding-carpet',
  'caserio-stone',
]);

export const FLOOR_MATERIAL_SPECS: Readonly<Record<FloorMaterial, FloorMaterialSpec>> = Object.freeze({
  'obsidian-cad': {
    id: 'obsidian-cad',
    label: 'Obsidiana CAD',
    baseHex: '#07070a',
    accentHex: '#13131b',
    strokeHex: '#252534',
  },
  'oak-deck': {
    id: 'oak-deck',
    label: 'Tarima de Roble',
    baseHex: '#3b2b1d',
    accentHex: '#4f3a27',
    strokeHex: '#241910',
  },
  'walnut-deck': {
    id: 'walnut-deck',
    label: 'Tarima de Nogal',
    baseHex: '#261a14',
    accentHex: '#37261d',
    strokeHex: '#170f0b',
  },
  'lawn-grass': {
    id: 'lawn-grass',
    label: 'Césped Jardín',
    baseHex: '#16281b',
    accentHex: '#1e3625',
    strokeHex: '#0f1c13',
  },
  microcement: {
    id: 'microcement',
    label: 'Microcemento',
    baseHex: '#2a2b30',
    accentHex: '#383a41',
    strokeHex: '#1d1e22',
  },
  'wedding-carpet': {
    id: 'wedding-carpet',
    label: 'Moqueta Nupcial',
    baseHex: '#2d1c24',
    accentHex: '#412834',
    strokeHex: '#1d1117',
  },
  'caserio-stone': {
    id: 'caserio-stone',
    label: 'Piedra de Caserío',
    baseHex: '#2d2b27',
    accentHex: '#3e3b35',
    strokeHex: '#1f1d1a',
  },
});

export function isFloorMaterial(value: unknown): value is FloorMaterial {
  return typeof value === 'string' && (FLOOR_MATERIALS as readonly string[]).includes(value);
}

/** Las 6 capas estrictas del plano CAD 2D. */
export type CanvasLayer = 'floor' | 'structure' | 'furniture' | 'seating' | 'decor' | 'overhead';

export const LAYER_ORDER: readonly CanvasLayer[] = Object.freeze([
  'floor',
  'structure',
  'furniture',
  'seating',
  'decor',
  'overhead',
]);

export const LAYER_LABEL: Readonly<Record<CanvasLayer, string>> = Object.freeze({
  floor: 'Suelo',
  structure: 'Estructura',
  furniture: 'Mobiliario',
  seating: 'Sillería',
  decor: 'Decoración',
  overhead: 'Aéreo',
});

export function isCanvasLayer(value: unknown): value is CanvasLayer {
  return typeof value === 'string' && (LAYER_ORDER as readonly string[]).includes(value);
}

/** Estilos de sillería aplicables a mesas de banquete. */
export type ChairStyle = 'chiavari' | 'crossback' | 'tiffany' | 'medallion' | 'rustic-bench';

export const CHAIR_STYLES: readonly ChairStyle[] = Object.freeze([
  'chiavari',
  'crossback',
  'tiffany',
  'medallion',
  'rustic-bench',
]);

export const CHAIR_STYLE_LABEL: Readonly<Record<ChairStyle, string>> = Object.freeze({
  chiavari: 'Chiavari',
  crossback: 'Crossback',
  tiffany: 'Tiffany',
  medallion: 'Medallón',
  'rustic-bench': 'Banco rústico',
});

export function isChairStyle(value: unknown): value is ChairStyle {
  return typeof value === 'string' && (CHAIR_STYLES as readonly string[]).includes(value);
}

/** Las 7 bibliotecas vectoriales del panel lateral tabulado. */
export type DecorCategory =
  | 'arquitectura'
  | 'mesas'
  | 'silleria'
  | 'ceremonia'
  | 'wow'
  | 'iluminacion'
  | 'paisajismo';

export const DECOR_CATEGORIES: readonly DecorCategory[] = Object.freeze([
  'arquitectura',
  'mesas',
  'silleria',
  'ceremonia',
  'wow',
  'iluminacion',
  'paisajismo',
]);

/** Presets directos de mesas de banquete en la biblioteca "Mesas & Banquete". */
export type TablePresetId = 'round-150' | 'round-180' | 'round-200' | 'imperial-200x100';

export interface TablePresetSpec {
  readonly id: TablePresetId;
  readonly label: string;
  readonly shape: TableShape;
  readonly seats: number;
  readonly scale: number;
  readonly diameterCm?: number;
  readonly widthM: number;
  readonly heightM: number;
  readonly heightCm: number;
}

export const TABLE_PRESETS: readonly TablePresetSpec[] = Object.freeze([
  {
    id: 'round-150',
    label: 'Redonda Ø150 cm',
    shape: 'round',
    seats: 8,
    scale: 0.83,
    diameterCm: 150,
    widthM: 1.5,
    heightM: 1.5,
    heightCm: 76,
  },
  {
    id: 'round-180',
    label: 'Redonda Ø180 cm',
    shape: 'round',
    seats: 10,
    scale: 1.0,
    diameterCm: 180,
    widthM: 1.8,
    heightM: 1.8,
    heightCm: 76,
  },
  {
    id: 'round-200',
    label: 'Redonda Ø200 cm',
    shape: 'round',
    seats: 12,
    scale: 1.11,
    diameterCm: 200,
    widthM: 2.0,
    heightM: 2.0,
    heightCm: 76,
  },
  {
    id: 'imperial-200x100',
    label: 'Imperial 200×100 cm',
    shape: 'rectangular',
    seats: 8,
    scale: 0.83,
    widthM: 2.0,
    heightM: 1.0,
    heightCm: 76,
  },
]);

export type FixtureKind =
  // Clásicos históricos (índices 0..3 fijos para retrocompatibilidad #plan=)
  | 'dancefloor'
  | 'cakeTable'
  | 'bar'
  | 'stage'
  // Compatibilidad catálogo base
  | 'tent-3x3'
  | 'tent-6x6'
  | 'chillout-sofa'
  | 'aisle-carpet'
  | 'centerpiece'
  | 'string-lights'
  // 1 · Arquitectura
  | 'bedouin-10x15'
  | 'bedouin-15x20'
  | 'tent-gable'
  | 'pergola'
  | 'wall'
  | 'pillar-round'
  | 'pillar-square'
  | 'door-swing'
  | 'stairs'
  | 'stage-modular'
  // 2 · Mesas & Banquete (objetos especiales)
  | 'u-table'
  | 'oval-presidential'
  | 'cocktail-table'
  | 'bar-curved'
  | 'mobile-bar'
  // 3 · Sillería (piezas vectoriales insertables)
  | 'chair-chiavari'
  | 'chair-crossback'
  | 'chair-tiffany'
  | 'chair-medallion'
  | 'bench-rustic'
  // 4 · Ceremonia & Flores
  | 'arch-circle'
  | 'arch-hexagonal'
  | 'arch-canopy'
  | 'arch-floral'
  | 'aisle-white'
  | 'aisle-jute'
  | 'aisle-persian'
  | 'pedestal'
  | 'lectern'
  | 'centerpiece-low'
  | 'candelabra-tall'
  // 5 · Puntos WOW
  | 'photocall'
  | 'photobooth-360'
  | 'cake-table'
  | 'candy-bar'
  | 'jamon-corner'
  | 'cheese-buffet'
  | 'glitter-bar'
  | 'guestbook-table'
  // 6 · Iluminación & Sonido
  | 'string-lights-zigzag'
  | 'led-uplight'
  | 'lighting-truss'
  | 'hanging-lamps'
  | 'wood-light-post'
  | 'stage-dj'
  // 7 · Paisajismo & Chill-out
  | 'sofa-chester'
  | 'sofa-pallet'
  | 'coffee-table'
  | 'olive-tree'
  | 'hedge-planter'
  // Vanguardia §2.B (índices 60..65 fijos al final de FIXTURE_KINDS)
  | 'tent-transparent'
  | 'entry-portico'
  | 'masonry-wall'
  | 'stone-column'
  | 'moving-head'
  | 'esparto-pouf';

/** Los 4 objetos clásicos conservan índices 0..3 para retrocompatibilidad `#plan=`. */
export const CLASSIC_FIXTURE_KINDS: readonly FixtureKind[] = Object.freeze([
  'dancefloor',
  'cakeTable',
  'bar',
  'stage',
]);

/** Objetos de compatibilidad extendida (índices 4..9). */
export const COMPAT_FIXTURE_KINDS: readonly FixtureKind[] = Object.freeze([
  'tent-3x3',
  'tent-6x6',
  'chillout-sofa',
  'aisle-carpet',
  'centerpiece',
  'string-lights',
]);

export interface DecorCategorySpec {
  readonly id: DecorCategory;
  readonly label: string;
  readonly items: readonly FixtureKind[];
}

export const DECOR_PALETTE_CATALOG: readonly DecorCategorySpec[] = Object.freeze<readonly DecorCategorySpec[]>([
  {
    id: 'arquitectura',
    label: 'Arquitectura',
    items: Object.freeze<readonly FixtureKind[]>([
      'bedouin-10x15',
      'bedouin-15x20',
      'tent-gable',
      'pergola',
      'wall',
      'pillar-round',
      'pillar-square',
      'door-swing',
      'stairs',
      'stage-modular',
      'tent-transparent',
      'entry-portico',
      'masonry-wall',
      'stone-column',
    ]),
  },
  {
    id: 'mesas',
    label: 'Mesas y Banquete',
    items: Object.freeze<readonly FixtureKind[]>([
      'u-table',
      'oval-presidential',
      'cocktail-table',
      'bar-curved',
      'mobile-bar',
    ]),
  },
  {
    id: 'silleria',
    label: 'Sillería',
    items: Object.freeze<readonly FixtureKind[]>([
      'chair-chiavari',
      'chair-crossback',
      'chair-tiffany',
      'chair-medallion',
      'bench-rustic',
    ]),
  },
  {
    id: 'ceremonia',
    label: 'Ceremonia y Flores',
    items: Object.freeze<readonly FixtureKind[]>([
      'arch-circle',
      'arch-hexagonal',
      'arch-canopy',
      'arch-floral',
      'aisle-white',
      'aisle-jute',
      'aisle-persian',
      'pedestal',
      'lectern',
      'centerpiece-low',
      'candelabra-tall',
    ]),
  },
  {
    id: 'wow',
    label: 'Puntos WOW',
    items: Object.freeze<readonly FixtureKind[]>([
      'photocall',
      'photobooth-360',
      'cake-table',
      'candy-bar',
      'jamon-corner',
      'cheese-buffet',
      'glitter-bar',
      'guestbook-table',
    ]),
  },
  {
    id: 'iluminacion',
    label: 'Iluminación y Sonido',
    items: Object.freeze<readonly FixtureKind[]>([
      'string-lights-zigzag',
      'led-uplight',
      'lighting-truss',
      'hanging-lamps',
      'wood-light-post',
      'stage-dj',
      'moving-head',
    ]),
  },
  {
    id: 'paisajismo',
    label: 'Paisajismo y Chill-out',
    items: Object.freeze<readonly FixtureKind[]>([
      'sofa-chester',
      'sofa-pallet',
      'coffee-table',
      'olive-tree',
      'hedge-planter',
      'esparto-pouf',
    ]),
  },
]);

/** 6 elementos vectoriales vanguardistas añadidos al final (índices 60..65) para no desplazar `#plan=`. */
export const VANGUARD_FIXTURE_KINDS: readonly FixtureKind[] = Object.freeze([
  'tent-transparent',
  'entry-portico',
  'masonry-wall',
  'stone-column',
  'moving-head',
  'esparto-pouf',
]);

const VANGUARD_FIXTURE_SET = new Set<FixtureKind>(VANGUARD_FIXTURE_KINDS);

/** Los 56 objetos vectoriales de las 7 bibliotecas del panel lateral. */
export const DECOR_FIXTURE_KINDS: readonly FixtureKind[] = Object.freeze(
  DECOR_PALETTE_CATALOG.flatMap((category) => category.items),
);

const LEGACY_DECOR_FIXTURE_KINDS: readonly FixtureKind[] = Object.freeze(
  DECOR_FIXTURE_KINDS.filter((kind) => !VANGUARD_FIXTURE_SET.has(kind)),
);

/** Registro completo y ordenado (66 `FixtureKind` en total; 0..59 fijos, 60..65 nuevos al final). */
export const FIXTURE_KINDS: readonly FixtureKind[] = Object.freeze([
  ...CLASSIC_FIXTURE_KINDS,
  ...COMPAT_FIXTURE_KINDS,
  ...LEGACY_DECOR_FIXTURE_KINDS,
  ...VANGUARD_FIXTURE_KINDS,
]);

export interface FixtureSpec {
  readonly label: string;
  /** Huella nominal en metros, ya SIN rotar. */
  readonly width: number;
  readonly height: number;
  /** Altura física real en centímetros (para alzado, volúmenes y auditoría). */
  readonly heightCm: number;
  /** Capa por defecto en el orden CAD de 6 capas. */
  readonly defaultLayer: CanvasLayer;
  /** Biblioteca del panel lateral. */
  readonly category?: DecorCategory;
  /** Si actúa como obstáculo físico de paso a nivel de suelo (auditoría de pasillos). */
  readonly blocksCorridor?: boolean;
}

export const FIXTURE_SPEC: Readonly<Record<FixtureKind, FixtureSpec>> = Object.freeze({
  // Clásicos (0..3)
  dancefloor: { label: 'Pista de baile', width: 5.0, height: 4.0, heightCm: 2, defaultLayer: 'floor', blocksCorridor: false },
  cakeTable: { label: 'Mesa de tarta / regalos', width: 2.0, height: 1.0, heightCm: 80, defaultLayer: 'decor', blocksCorridor: true },
  bar: { label: 'Barra / cóctel', width: 3.0, height: 1.0, heightCm: 110, defaultLayer: 'furniture', blocksCorridor: true },
  stage: { label: 'Escenario / música en vivo', width: 5.0, height: 2.4, heightCm: 60, defaultLayer: 'structure', blocksCorridor: true },

  // Compatibilidad (4..9)
  'tent-3x3': { label: 'Carpa 3×3 m', width: 3.0, height: 3.0, heightCm: 310, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: false },
  'tent-6x6': { label: 'Carpa 6×6 m', width: 6.0, height: 6.0, heightCm: 360, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: false },
  'chillout-sofa': { label: 'Sofá chill-out', width: 2.4, height: 1.0, heightCm: 75, defaultLayer: 'furniture', category: 'paisajismo', blocksCorridor: true },
  'aisle-carpet': { label: 'Alfombra de pasillo', width: 1.8, height: 7.0, heightCm: 1, defaultLayer: 'floor', category: 'ceremonia', blocksCorridor: false },
  centerpiece: { label: 'Centro de mesa', width: 0.6, height: 0.6, heightCm: 30, defaultLayer: 'decor', category: 'ceremonia', blocksCorridor: false },
  'string-lights': { label: 'Postes de guirnaldas', width: 5.0, height: 0.9, heightCm: 320, defaultLayer: 'overhead', category: 'iluminacion', blocksCorridor: false },

  // 1 · Arquitectura (10)
  'bedouin-10x15': { label: 'Carpa beduina 10×15 m', width: 10.0, height: 15.0, heightCm: 420, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: false },
  'bedouin-15x20': { label: 'Carpa beduina 15×20 m', width: 15.0, height: 20.0, heightCm: 480, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: false },
  'tent-gable': { label: 'Carpa dos aguas', width: 8.0, height: 6.0, heightCm: 380, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: false },
  pergola: { label: 'Pérgola', width: 4.0, height: 4.0, heightCm: 290, defaultLayer: 'overhead', category: 'arquitectura', blocksCorridor: false },
  wall: { label: 'Muro estructural', width: 4.0, height: 0.3, heightCm: 300, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: true },
  'pillar-round': { label: 'Pilar redondo', width: 0.6, height: 0.6, heightCm: 320, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: true },
  'pillar-square': { label: 'Pilar cuadrado', width: 0.6, height: 0.6, heightCm: 320, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: true },
  'door-swing': { label: 'Puerta con arco', width: 1.2, height: 1.2, heightCm: 220, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: true },
  stairs: { label: 'Escaleras', width: 2.4, height: 1.4, heightCm: 120, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: true },
  'stage-modular': { label: 'Tarima modular', width: 4.0, height: 3.0, heightCm: 50, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: true },

  // 2 · Mesas & Banquete (5 fixtures especiales + 4 presets de mesa)
  'u-table': { label: 'Mesa en U', width: 5.0, height: 3.4, heightCm: 76, defaultLayer: 'seating', category: 'mesas', blocksCorridor: true },
  'oval-presidential': { label: 'Presidencial ovalada', width: 4.6, height: 1.2, heightCm: 76, defaultLayer: 'seating', category: 'mesas', blocksCorridor: true },
  'cocktail-table': { label: 'Mesa alta cóctel', width: 0.8, height: 0.8, heightCm: 110, defaultLayer: 'furniture', category: 'mesas', blocksCorridor: true },
  'bar-curved': { label: 'Barra modular curva', width: 3.2, height: 1.4, heightCm: 110, defaultLayer: 'furniture', category: 'mesas', blocksCorridor: true },
  'mobile-bar': { label: 'Barra recta móvil', width: 2.4, height: 0.9, heightCm: 110, defaultLayer: 'furniture', category: 'mesas', blocksCorridor: true },

  // 3 · Sillería (5)
  'chair-chiavari': { label: 'Silla Chiavari', width: 0.5, height: 0.5, heightCm: 92, defaultLayer: 'seating', category: 'silleria', blocksCorridor: false },
  'chair-crossback': { label: 'Silla Crossback', width: 0.5, height: 0.5, heightCm: 89, defaultLayer: 'seating', category: 'silleria', blocksCorridor: false },
  'chair-tiffany': { label: 'Silla Tiffany', width: 0.5, height: 0.5, heightCm: 92, defaultLayer: 'seating', category: 'silleria', blocksCorridor: false },
  'chair-medallion': { label: 'Silla Medallón', width: 0.55, height: 0.55, heightCm: 96, defaultLayer: 'seating', category: 'silleria', blocksCorridor: false },
  'bench-rustic': { label: 'Banco rústico', width: 2.0, height: 0.5, heightCm: 46, defaultLayer: 'seating', category: 'silleria', blocksCorridor: true },

  // 4 · Ceremonia & Flores (11)
  'arch-circle': { label: 'Arco nupcial circular', width: 2.4, height: 0.9, heightCm: 250, defaultLayer: 'decor', category: 'ceremonia', blocksCorridor: true },
  'arch-hexagonal': { label: 'Arco hexagonal', width: 2.5, height: 0.9, heightCm: 260, defaultLayer: 'decor', category: 'ceremonia', blocksCorridor: true },
  'arch-canopy': { label: 'Arco canopy floral', width: 2.8, height: 1.6, heightCm: 270, defaultLayer: 'decor', category: 'ceremonia', blocksCorridor: false },
  'arch-floral': { label: 'Arco de flores clásico', width: 2.6, height: 0.9, heightCm: 250, defaultLayer: 'decor', category: 'ceremonia', blocksCorridor: true },
  'aisle-white': { label: 'Alfombra blanca', width: 1.8, height: 7.0, heightCm: 1, defaultLayer: 'floor', category: 'ceremonia', blocksCorridor: false },
  'aisle-jute': { label: 'Alfombra de yute', width: 1.8, height: 7.0, heightCm: 1, defaultLayer: 'floor', category: 'ceremonia', blocksCorridor: false },
  'aisle-persian': { label: 'Alfombra persa', width: 1.8, height: 7.0, heightCm: 2, defaultLayer: 'floor', category: 'ceremonia', blocksCorridor: false },
  pedestal: { label: 'Peana floral', width: 0.5, height: 0.5, heightCm: 100, defaultLayer: 'decor', category: 'ceremonia', blocksCorridor: true },
  lectern: { label: 'Atril de ceremonia', width: 0.9, height: 0.8, heightCm: 115, defaultLayer: 'decor', category: 'ceremonia', blocksCorridor: true },
  'centerpiece-low': { label: 'Centro de mesa bajo', width: 0.6, height: 0.6, heightCm: 25, defaultLayer: 'decor', category: 'ceremonia', blocksCorridor: false },
  'candelabra-tall': { label: 'Candelabro alto', width: 0.5, height: 0.5, heightCm: 85, defaultLayer: 'decor', category: 'ceremonia', blocksCorridor: false },

  // 5 · Puntos WOW (8)
  photocall: { label: 'Photocall 3×2,4 m', width: 3.0, height: 1.0, heightCm: 240, defaultLayer: 'decor', category: 'wow', blocksCorridor: true },
  'photobooth-360': { label: 'Plataforma vídeo 360°', width: 2.2, height: 2.2, heightCm: 180, defaultLayer: 'decor', category: 'wow', blocksCorridor: true },
  'cake-table': { label: 'Mesa tarta nupcial', width: 1.8, height: 1.0, heightCm: 85, defaultLayer: 'decor', category: 'wow', blocksCorridor: true },
  'candy-bar': { label: 'Candy bar', width: 2.2, height: 0.9, heightCm: 95, defaultLayer: 'decor', category: 'wow', blocksCorridor: true },
  'jamon-corner': { label: 'Rincón corte de jamón', width: 2.0, height: 1.0, heightCm: 105, defaultLayer: 'decor', category: 'wow', blocksCorridor: true },
  'cheese-buffet': { label: 'Buffet de quesos', width: 2.2, height: 1.0, heightCm: 90, defaultLayer: 'decor', category: 'wow', blocksCorridor: true },
  'glitter-bar': { label: 'Glitter bar', width: 1.8, height: 0.9, heightCm: 95, defaultLayer: 'decor', category: 'wow', blocksCorridor: true },
  'guestbook-table': { label: 'Mesa de firmas', width: 1.5, height: 0.8, heightCm: 78, defaultLayer: 'decor', category: 'wow', blocksCorridor: true },

  // 6 · Iluminación & Sonido (6)
  'string-lights-zigzag': { label: 'Guirnaldas zig-zag', width: 6.0, height: 2.0, heightCm: 340, defaultLayer: 'overhead', category: 'iluminacion', blocksCorridor: false },
  'led-uplight': { label: 'Foco LED uplighting', width: 0.4, height: 0.4, heightCm: 35, defaultLayer: 'overhead', category: 'iluminacion', blocksCorridor: false },
  'lighting-truss': { label: 'Truss DJ cuadrado', width: 4.5, height: 0.9, heightCm: 360, defaultLayer: 'overhead', category: 'iluminacion', blocksCorridor: false },
  'hanging-lamps': { label: 'Lámparas colgadas', width: 3.0, height: 1.2, heightCm: 290, defaultLayer: 'overhead', category: 'iluminacion', blocksCorridor: false },
  'wood-light-post': { label: 'Poste madera luz ext.', width: 0.6, height: 0.6, heightCm: 300, defaultLayer: 'overhead', category: 'iluminacion', blocksCorridor: false },
  'stage-dj': { label: 'Tarima música / DJ', width: 4.0, height: 2.2, heightCm: 60, defaultLayer: 'structure', category: 'iluminacion', blocksCorridor: true },

  // 7 · Paisajismo & Chill-out (6)
  'sofa-chester': { label: 'Sofá Chester', width: 2.3, height: 1.0, heightCm: 78, defaultLayer: 'furniture', category: 'paisajismo', blocksCorridor: true },
  'sofa-pallet': { label: 'Sofá de palets', width: 2.2, height: 1.0, heightCm: 70, defaultLayer: 'furniture', category: 'paisajismo', blocksCorridor: true },
  'coffee-table': { label: 'Mesa de centro baja', width: 1.2, height: 0.7, heightCm: 42, defaultLayer: 'furniture', category: 'paisajismo', blocksCorridor: true },
  'olive-tree': { label: 'Olivo en maceta', width: 1.0, height: 1.0, heightCm: 210, defaultLayer: 'furniture', category: 'paisajismo', blocksCorridor: true },
  'hedge-planter': { label: 'Jardinera de seto', width: 1.8, height: 0.5, heightCm: 140, defaultLayer: 'furniture', category: 'paisajismo', blocksCorridor: true },

  // Vanguardia §2.B (índices 60..65)
  'tent-transparent': { label: 'Carpa transparente dos aguas', width: 10.0, height: 8.0, heightCm: 420, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: false },
  'entry-portico': { label: 'Pórtico de entrada ceremonial', width: 3.6, height: 1.4, heightCm: 320, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: false },
  'masonry-wall': { label: 'Muro de mampostería', width: 4.0, height: 0.45, heightCm: 280, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: true },
  'stone-column': { label: 'Columna de sillería', width: 0.7, height: 0.7, heightCm: 350, defaultLayer: 'structure', category: 'arquitectura', blocksCorridor: true },
  'moving-head': { label: 'Cabeza móvil LED', width: 0.5, height: 0.5, heightCm: 320, defaultLayer: 'overhead', category: 'iluminacion', blocksCorridor: false },
  'esparto-pouf': { label: 'Puf de esparto trenzado', width: 0.65, height: 0.65, heightCm: 42, defaultLayer: 'furniture', category: 'paisajismo', blocksCorridor: true },
});

/** Zonas espaciales del recinto para clasificación de mesas y montaje. */
export type SeatingZone = 'interior' | 'exterior' | 'terraza' | 'jardin' | 'pista';

/** Un objeto de mobiliario/arquitectura/decoración: mismas coordenadas que una mesa. */
export interface SeatingFixture {
  readonly id: string;
  readonly kind: FixtureKind;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly scale: number;
  readonly zone?: SeatingZone;
  readonly layer?: CanvasLayer;
  readonly zOrder?: number;
  readonly heightCm?: number;
  readonly locked?: boolean;
}

/** Ancho ergonómico estándar de silla cenital en metros (45 cm). */
export const ERGONOMIC_SEAT_WIDTH_M = 0.45;
/** Margen ergonómico de holgura lateral entre sillas en metros (15 cm). */
export const ERGONOMIC_SEAT_CLEARANCE_M = 0.15;
/** Ancho de servicio por comensal en metros (estándar de banquete: 45 cm + 15 cm). */
export const GUEST_PITCH_M = 0.6;

/** Capacidad máxima por tipología (2 a 12 en todas las tipologías). */
export const MAX_SEATS_BY_SHAPE: Readonly<Record<TableShape, number>> = Object.freeze({
  round: MAX_TABLE_SEATS,
  rectangular: MAX_TABLE_SEATS,
  presidential: MAX_TABLE_SEATS,
});

/** Dimensiones nominales en metros: `width` × `height` del rectángulo del plano. */
export const TABLE_METRICS: Readonly<Record<TableShape, { readonly width: number; readonly height: number }>> =
  Object.freeze({
    round: { width: 1.8, height: 1.8 },
    rectangular: { width: 2.4, height: 0.9 },
    presidential: { width: 4.8, height: 0.9 },
  });

export interface SeatingTable {
  readonly id: string;
  readonly label: string;
  readonly shape: TableShape;
  readonly seats: number;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly scale: number;
  readonly zone?: SeatingZone;
  readonly layer?: CanvasLayer;
  readonly zOrder?: number;
  readonly locked?: boolean;
  readonly chairStyle?: ChairStyle;
  readonly diameterCm?: number;
}

export interface SeatingPlan {
  readonly version: 1;
  readonly eventName: string;
  readonly pax: number;
  readonly venueCapacity: number;
  readonly roomDimensions?: { readonly widthM: number; readonly lengthM: number };
  readonly floorMaterial?: FloorMaterial;
  readonly tables: readonly SeatingTable[];
  readonly fixtures: readonly SeatingFixture[];
  readonly guests: readonly SeatingGuest[];
}

export type SeatingErrorCode =
  | 'INVALID_PAX'
  | 'INVALID_SEATS'
  | 'DUPLICATE_TABLE_ID'
  | 'PLAN_OVERFLOW'
  | 'UNKNOWN_SCHEMA';

export class SeatingPlanError extends Error {
  readonly code: SeatingErrorCode;

  constructor(code: SeatingErrorCode, message: string) {
    super(`[SeatingPlan/${code}] ${message}`);
    this.name = 'SeatingPlanError';
    this.code = code;
  }
}

/** Asientos que caben en una mesa según su tipología y sus metros útiles. */
export function seatCapacity(shape: TableShape): number {
  const metrics = TABLE_METRICS[shape];
  const range = tableSeatRange(shape);
  const seats =
    shape === 'round'
      ? Math.floor((Math.PI * metrics.width) / GUEST_PITCH_M)
      : Math.floor(metrics.width / GUEST_PITCH_M) * 2 + 2;
  return Math.min(range.max, Math.max(range.min, seats));
}

export function buildDefaultPlan(input: {
  readonly pax: number;
  readonly venueCapacity?: number;
  readonly eventName?: string;
  readonly shape?: TableShape;
}): SeatingPlan {
  const pax = Math.trunc(input.pax);
  if (!Number.isFinite(pax) || pax < 1) {
    throw new SeatingPlanError('INVALID_PAX', `aforo no válido: ${String(input.pax)}`);
  }

  const shape: TableShape = input.shape ?? 'round';
  const seatsPerTable = seatCapacity(shape);
  const tableCount = Math.ceil(pax / seatsPerTable);

  const tables: SeatingTable[] = [];
  const columns = Math.min(4, tableCount);
  for (let index = 0; index < tableCount; index += 1) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    tables.push({
      id: `mesa-${index + 1}`,
      label: shape === 'presidential' && index === 0 ? 'Mesa presidencial' : `Mesa ${index + 1}`,
      shape,
      seats: seatsPerTable,
      x: round2(1.5 + column * 3.2),
      y: round2(1.5 + row * 3.2),
      rotation: 0,
      scale: 1,
    });
  }

  return Object.freeze({
    version: 1 as const,
    eventName: (input.eventName ?? '').slice(0, 80),
    pax,
    venueCapacity: Math.max(0, Math.trunc(input.venueCapacity ?? 0)),
    tables: Object.freeze(tables),
    fixtures: Object.freeze([] as SeatingFixture[]),
    guests: Object.freeze([] as SeatingGuest[]),
  });
}

export function totalSeats(plan: SeatingPlan): number {
  return plan.tables.reduce((acc, table) => acc + table.seats, 0);
}

export interface PlanValidation {
  readonly ok: boolean;
  readonly seats: number;
  readonly missingSeats: number;
  readonly exceedsVenue: boolean;
  readonly overflow: number;
  readonly unseatedGuests: number;
}

export function validatePlan(plan: SeatingPlan): PlanValidation {
  const seats = totalSeats(plan);
  const exceedsVenue = plan.venueCapacity > 0 && seats > plan.venueCapacity;
  const tally = tallyGuests(plan);
  return {
    ok: seats >= plan.pax && !exceedsVenue && tally.listed <= seats,
    seats,
    missingSeats: Math.max(0, plan.pax - seats),
    exceedsVenue,
    overflow: exceedsVenue ? seats - plan.venueCapacity : 0,
    unseatedGuests: tally.listed - tally.seated,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 4 · CONTADOR DE AFORO EN VIVO
 * ───────────────────────────────────────────────────────────────────────────── */

export interface GuestTally {
  readonly listed: number;
  readonly seated: number;
  readonly confirmed: number;
  readonly confirmedSeated: number;
  readonly freeSeats: number;
}

export function tallyGuests(plan: SeatingPlan): GuestTally {
  let seated = 0;
  let confirmed = 0;
  let confirmedSeated = 0;
  for (const guest of plan.guests) {
    const isSeated = isGuestSeated(guest);
    if (isSeated) seated += 1;
    if (guest.rsvp === 'confirmed') {
      confirmed += 1;
      if (isSeated) confirmedSeated += 1;
    }
  }
  const seats = totalSeats(plan);
  return {
    listed: plan.guests.length,
    seated,
    confirmed,
    confirmedSeated,
    freeSeats: Math.max(0, seats - seated),
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 5 · MOTOR DE MUTACIÓN (PURO · INMUTABLE · IDEMPOTENTE · RESPETA `locked`)
 * ───────────────────────────────────────────────────────────────────────────── */

function mapTables(plan: SeatingPlan, mutate: (table: SeatingTable) => SeatingTable): SeatingPlan {
  let changed = false;
  const tables = plan.tables.map((table) => {
    const next = mutate(table);
    if (next !== table) changed = true;
    return next;
  });
  return changed ? { ...plan, tables } : plan;
}

export function isElementLocked(element: SeatingTable | SeatingFixture): boolean {
  return element.locked === true;
}

/** Cambia el pavimento arquitectónico del lienzo CAD (idempotente). */
export function setFloorMaterial(plan: SeatingPlan, material: FloorMaterial): SeatingPlan {
  if (!isFloorMaterial(material)) return plan;
  const current: FloorMaterial = plan.floorMaterial ?? 'obsidian-cad';
  if (current === material) return plan;
  return { ...plan, floorMaterial: material };
}

/** Mueve una mesa u objeto (bloqueado ⇒ no se mueve; idempotente). */
export function moveElement(plan: SeatingPlan, id: string, x: number, y: number): SeatingPlan {
  const nx = round2(Math.max(0, x));
  const ny = round2(Math.max(0, y));
  const table = plan.tables.find((candidate) => candidate.id === id);
  if (table !== undefined) {
    if (table.locked === true || (table.x === nx && table.y === ny)) return plan;
    return mapTables(plan, (candidate) => (candidate.id === id ? { ...candidate, x: nx, y: ny } : candidate));
  }
  let changed = false;
  const fixtures = plan.fixtures.map((fixture) => {
    if (fixture.id !== id || fixture.locked === true || (fixture.x === nx && fixture.y === ny)) return fixture;
    changed = true;
    return { ...fixture, x: nx, y: ny };
  });
  return changed ? { ...plan, fixtures } : plan;
}

/** Desplaza un conjunto de elementos seleccionados respetando `locked` y `snapCm`. */
export function moveMultipleElements(
  plan: SeatingPlan,
  ids: readonly string[],
  dxM: number,
  dyM: number,
  snapCm: GridSnapCm = 0,
): SeatingPlan {
  if (ids.length === 0 || (dxM === 0 && dyM === 0)) return plan;
  const idSet = new Set(ids);
  let next = plan;
  for (const table of plan.tables) {
    if (idSet.has(table.id) && table.locked !== true) {
      next = moveElement(next, table.id, snapMeters(table.x + dxM, snapCm), snapMeters(table.y + dyM, snapCm));
    }
  }
  for (const fixture of plan.fixtures) {
    if (idSet.has(fixture.id) && fixture.locked !== true) {
      next = moveElement(next, fixture.id, snapMeters(fixture.x + dxM, snapCm), snapMeters(fixture.y + dyM, snapCm));
    }
  }
  return next;
}

/** Rota una mesa u objeto a `deg` grados (normalizado 0–359; respeta `locked`). */
export function rotateElement(plan: SeatingPlan, id: string, deg: number): SeatingPlan {
  const rotation = normalizeRotation(deg);
  const table = plan.tables.find((candidate) => candidate.id === id);
  if (table !== undefined) {
    if (table.locked === true || table.rotation === rotation) return plan;
    return mapTables(plan, (candidate) => (candidate.id === id ? { ...candidate, rotation } : candidate));
  }
  let changed = false;
  const fixtures = plan.fixtures.map((fixture) => {
    if (fixture.id !== id || fixture.locked === true || fixture.rotation === rotation) return fixture;
    changed = true;
    return { ...fixture, rotation };
  });
  return changed ? { ...plan, fixtures } : plan;
}

/** Escala una mesa u objeto (0,60–1,80; respeta `locked`). */
export function scaleElement(plan: SeatingPlan, id: string, scale: number): SeatingPlan {
  const next = clampScale(scale);
  const table = plan.tables.find((candidate) => candidate.id === id);
  if (table !== undefined) {
    if (table.locked === true || table.scale === next) return plan;
    return mapTables(plan, (candidate) => (candidate.id === id ? { ...candidate, scale: next } : candidate));
  }
  let changed = false;
  const fixtures = plan.fixtures.map((fixture) => {
    if (fixture.id !== id || fixture.locked === true || fixture.scale === next) return fixture;
    changed = true;
    return { ...fixture, scale: next };
  });
  return changed ? { ...plan, fixtures } : plan;
}

export function setTableSeats(plan: SeatingPlan, id: string, seats: number): SeatingPlan {
  const table = plan.tables.find((candidate) => candidate.id === id);
  if (table === undefined) return plan;
  const nextSeats = clampSeats(table.shape, seats);
  if (nextSeats === table.seats) return plan;

  const tables = plan.tables.map((candidate) =>
    candidate.id === id ? { ...candidate, seats: nextSeats } : candidate,
  );
  const guests = plan.guests.map((guest) =>
    guest.tableId === id && guest.seatIndex !== null && guest.seatIndex >= nextSeats
      ? { ...guest, tableId: null, seatIndex: null }
      : guest,
  );
  return { ...plan, tables, guests };
}

export function nudgeTableSeats(plan: SeatingPlan, id: string, delta: number): SeatingPlan {
  const table = plan.tables.find((candidate) => candidate.id === id);
  if (table === undefined) return plan;
  return setTableSeats(plan, id, table.seats + Math.trunc(delta));
}

export function setTableShape(plan: SeatingPlan, id: string, shape: TableShape): SeatingPlan {
  const table = plan.tables.find((candidate) => candidate.id === id);
  if (table === undefined || table.shape === shape) return plan;
  const seats = clampSeats(shape, table.seats);
  const tables = plan.tables.map((candidate) =>
    candidate.id === id ? { ...candidate, shape, seats } : candidate,
  );
  const guests = plan.guests.map((guest) =>
    guest.tableId === id && guest.seatIndex !== null && guest.seatIndex >= seats
      ? { ...guest, tableId: null, seatIndex: null }
      : guest,
  );
  return { ...plan, tables, guests };
}

export function setTableChairStyle(plan: SeatingPlan, id: string, style: ChairStyle): SeatingPlan {
  if (!isChairStyle(style)) return plan;
  const table = plan.tables.find((candidate) => candidate.id === id);
  if (table === undefined || table.chairStyle === style) return plan;
  return mapTables(plan, (candidate) => (candidate.id === id ? { ...candidate, chairStyle: style } : candidate));
}

export function renameTable(plan: SeatingPlan, id: string, label: string): SeatingPlan {
  const clean = label.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (clean.length === 0) return plan;
  const table = plan.tables.find((candidate) => candidate.id === id);
  if (table === undefined || table.label === clean) return plan;
  return mapTables(plan, (candidate) => (candidate.id === id ? { ...candidate, label: clean } : candidate));
}

const NEW_TABLE_GAP_M = 3.2;

function nextTableNumber(plan: SeatingPlan): number {
  const taken = new Set(plan.tables.map((table) => table.id));
  let candidate = plan.tables.length + 1;
  while (taken.has(`mesa-${candidate}`)) candidate += 1;
  return candidate;
}

function nextFixtureNumber(plan: SeatingPlan): number {
  const taken = new Set(plan.fixtures.map((fixture) => fixture.id));
  let candidate = plan.fixtures.length + 1;
  while (taken.has(`mobiliario-${candidate}`)) candidate += 1;
  return candidate;
}

export function addTable(plan: SeatingPlan, shape: TableShape): SeatingPlan {
  const index = nextTableNumber(plan);
  const slots = plan.tables.length;
  const next: SeatingTable = {
    id: `mesa-${index}`,
    label: shape === 'presidential' ? `Presidencial ${index}` : `Mesa ${index}`,
    shape,
    seats: seatCapacity(shape),
    x: round2(1.5 + (slots % 4) * NEW_TABLE_GAP_M),
    y: round2(1.5 + Math.floor(slots / 4) * NEW_TABLE_GAP_M),
    rotation: 0,
    scale: 1,
  };
  return { ...plan, tables: [...plan.tables, next] };
}

/** Inserta una mesa preconfigurada (Ø150/180/200 cm o Imperial 200×100 cm). */
export function addPresetTable(
  plan: SeatingPlan,
  presetId: TablePresetId,
  chairStyle?: ChairStyle,
): SeatingPlan {
  const preset = TABLE_PRESETS.find((candidate) => candidate.id === presetId);
  if (preset === undefined) return plan;
  const index = nextTableNumber(plan);
  const slots = plan.tables.length;
  const next: SeatingTable = {
    id: `mesa-${index}`,
    label: `${preset.label} #${index}`.slice(0, 40),
    shape: preset.shape,
    seats: clampSeats(preset.shape, preset.seats),
    x: round2(1.5 + (slots % 4) * NEW_TABLE_GAP_M),
    y: round2(1.5 + Math.floor(slots / 4) * NEW_TABLE_GAP_M),
    rotation: 0,
    scale: clampScale(preset.scale),
    layer: 'seating',
    ...(preset.diameterCm !== undefined ? { diameterCm: preset.diameterCm } : {}),
    ...(chairStyle !== undefined && isChairStyle(chairStyle) ? { chairStyle } : {}),
  };
  return { ...plan, tables: [...plan.tables, next] };
}

export function removeTable(plan: SeatingPlan, id: string): SeatingPlan {
  if (!plan.tables.some((table) => table.id === id)) return plan;
  return {
    ...plan,
    tables: plan.tables.filter((table) => table.id !== id),
    guests: plan.guests.map((guest) =>
      guest.tableId === id ? { ...guest, tableId: null, seatIndex: null } : guest,
    ),
  };
}

export function addFixture(plan: SeatingPlan, kind: FixtureKind): SeatingPlan {
  const index = nextFixtureNumber(plan);
  const spec = FIXTURE_SPEC[kind];
  const slots = plan.fixtures.length;
  const next: SeatingFixture = {
    id: `mobiliario-${index}`,
    kind,
    label: spec.label,
    x: round2(1.5 + (slots % 3) * 6),
    y: round2(1.5 + Math.floor(slots / 3) * 5),
    rotation: 0,
    scale: 1,
    layer: spec.defaultLayer,
    heightCm: spec.heightCm,
  };
  return { ...plan, fixtures: [...plan.fixtures, next] };
}

export function removeFixture(plan: SeatingPlan, id: string): SeatingPlan {
  if (!plan.fixtures.some((fixture) => fixture.id === id)) return plan;
  return { ...plan, fixtures: plan.fixtures.filter((fixture) => fixture.id !== id) };
}

/** Elimina todos los elementos seleccionados (mesas y fixtures) en un único paso. */
export function removeElements(plan: SeatingPlan, ids: readonly string[]): SeatingPlan {
  if (ids.length === 0) return plan;
  const idSet = new Set(ids);
  const tables = plan.tables.filter((table) => !idSet.has(table.id) || table.locked === true);
  const fixtures = plan.fixtures.filter((fixture) => !idSet.has(fixture.id) || fixture.locked === true);
  if (tables.length === plan.tables.length && fixtures.length === plan.fixtures.length) return plan;
  const removedTableIds = new Set(
    plan.tables.filter((table) => idSet.has(table.id) && table.locked !== true).map((table) => table.id),
  );
  const guests =
    removedTableIds.size > 0
      ? plan.guests.map((guest) =>
          guest.tableId !== null && removedTableIds.has(guest.tableId)
            ? { ...guest, tableId: null, seatIndex: null }
            : guest,
        )
      : plan.guests;
  return { ...plan, tables, fixtures, guests };
}

/**
 * Duplicación rápida (`Ctrl+D` / `Alt+Arrastrar`).
 * Clona cada mesa o fixture seleccionado con id determinista único y desplazamiento
 * `offsetM`, desbloqueado para que el usuario pueda arrastrar la copia al instante.
 */
export function duplicateSelection(
  plan: SeatingPlan,
  ids: readonly string[],
  offsetM = 0.6,
): { readonly plan: SeatingPlan; readonly duplicatedIds: readonly string[] } {
  if (ids.length === 0) return { plan, duplicatedIds: [] };
  const idSet = new Set(ids);
  const shift = Number.isFinite(offsetM) ? round2(Math.max(0, offsetM)) : 0.6;
  const newTables: SeatingTable[] = [...plan.tables];
  const newFixtures: SeatingFixture[] = [...plan.fixtures];
  const duplicatedIds: string[] = [];

  let nextT = nextTableNumber(plan);
  const takenTables = new Set(plan.tables.map((t) => t.id));
  for (const table of plan.tables) {
    if (!idSet.has(table.id)) continue;
    while (takenTables.has(`mesa-${nextT}`)) nextT += 1;
    const id = `mesa-${nextT}`;
    takenTables.add(id);
    nextT += 1;
    newTables.push({
      ...table,
      id,
      label: `${table.label} copia`.slice(0, 40),
      x: round2(table.x + shift),
      y: round2(table.y + shift),
      locked: false,
    });
    duplicatedIds.push(id);
  }

  let nextF = nextFixtureNumber(plan);
  const takenFixtures = new Set(plan.fixtures.map((f) => f.id));
  for (const fixture of plan.fixtures) {
    if (!idSet.has(fixture.id)) continue;
    while (takenFixtures.has(`mobiliario-${nextF}`)) nextF += 1;
    const id = `mobiliario-${nextF}`;
    takenFixtures.add(id);
    nextF += 1;
    newFixtures.push({
      ...fixture,
      id,
      x: round2(fixture.x + shift),
      y: round2(fixture.y + shift),
      locked: false,
    });
    duplicatedIds.push(id);
  }

  if (duplicatedIds.length === 0) return { plan, duplicatedIds: [] };
  return {
    plan: { ...plan, tables: newTables, fixtures: newFixtures },
    duplicatedIds,
  };
}

const MAX_GUEST_NAME = 40;
const MAX_GUESTS = 500;

function nextGuestId(plan: SeatingPlan): string {
  const taken = new Set(plan.guests.map((guest) => guest.id));
  let index = plan.guests.length + 1;
  while (taken.has(`invitado-${index}`)) index += 1;
  return `invitado-${index}`;
}

export function addGuest(
  plan: SeatingPlan,
  input: {
    readonly name: string;
    readonly tag: GuestTag;
    readonly rsvp?: RsvpState;
    readonly dietary?: readonly DietaryTag[];
    readonly dietaryNotes?: string;
  },
): SeatingPlan {
  const name = input.name.replace(/\s+/g, ' ').trim().slice(0, MAX_GUEST_NAME);
  if (name.length === 0 || plan.guests.length >= MAX_GUESTS) return plan;
  if (plan.guests.some((guest) => guest.name.toLowerCase() === name.toLowerCase())) return plan;
  const sanitizedDietary =
    input.dietary !== undefined
      ? Array.from(new Set(input.dietary.filter((tag) => isDietaryTag(tag))))
      : undefined;
  const sanitizedNotes =
    input.dietaryNotes !== undefined ? input.dietaryNotes.replace(/\s+/g, ' ').trim().slice(0, 120) : undefined;
  const next: SeatingGuest = {
    id: nextGuestId(plan),
    name,
    tag: input.tag,
    rsvp: input.rsvp ?? 'pending',
    tableId: null,
    seatIndex: null,
    ...(sanitizedDietary !== undefined && sanitizedDietary.length > 0 ? { dietary: sanitizedDietary } : {}),
    ...(sanitizedNotes !== undefined && sanitizedNotes.length > 0 ? { dietaryNotes: sanitizedNotes } : {}),
  };
  return { ...plan, guests: [...plan.guests, next] };
}

export function removeGuest(plan: SeatingPlan, id: string): SeatingPlan {
  if (!plan.guests.some((guest) => guest.id === id)) return plan;
  return { ...plan, guests: plan.guests.filter((guest) => guest.id !== id) };
}

export function updateGuest(
  plan: SeatingPlan,
  id: string,
  patch: {
    readonly tag?: GuestTag;
    readonly rsvp?: RsvpState;
    readonly dietary?: readonly DietaryTag[];
    readonly dietaryNotes?: string;
  },
): SeatingPlan {
  const guest = plan.guests.find((candidate) => candidate.id === id);
  if (guest === undefined) return plan;
  const tag = patch.tag ?? guest.tag;
  const rsvp = patch.rsvp ?? guest.rsvp;
  const dietary =
    patch.dietary !== undefined
      ? Array.from(new Set(patch.dietary.filter((item) => isDietaryTag(item))))
      : guest.dietary;
  const dietaryNotes =
    patch.dietaryNotes !== undefined
      ? patch.dietaryNotes.replace(/\s+/g, ' ').trim().slice(0, 120)
      : guest.dietaryNotes;
  const sameDietary =
    dietary === guest.dietary ||
    (dietary !== undefined &&
      guest.dietary !== undefined &&
      dietary.length === guest.dietary.length &&
      dietary.every((item, index) => item === guest.dietary?.[index]));
  if (tag === guest.tag && rsvp === guest.rsvp && sameDietary && dietaryNotes === guest.dietaryNotes) {
    return plan;
  }
  return {
    ...plan,
    guests: plan.guests.map((candidate) =>
      candidate.id === id
        ? {
            ...candidate,
            tag,
            rsvp,
            ...(dietary !== undefined && dietary.length > 0 ? { dietary } : { dietary: undefined }),
            ...(dietaryNotes !== undefined && dietaryNotes.length > 0
              ? { dietaryNotes }
              : { dietaryNotes: undefined }),
          }
        : candidate,
    ),
  };
}

export function seatGuest(plan: SeatingPlan, guestId: string, tableId: string, seatIndex: number): SeatingPlan {
  const guest = plan.guests.find((candidate) => candidate.id === guestId);
  const table = plan.tables.find((candidate) => candidate.id === tableId);
  if (guest === undefined || table === undefined) return plan;
  if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= table.seats) return plan;
  if (guest.tableId === tableId && guest.seatIndex === seatIndex) return plan;

  const guests = plan.guests.map((candidate) => {
    if (candidate.id === guestId) return { ...candidate, tableId, seatIndex };
    if (candidate.tableId === tableId && candidate.seatIndex === seatIndex) {
      return { ...candidate, tableId: null, seatIndex: null };
    }
    return candidate;
  });
  return { ...plan, guests };
}

export function unseatGuest(plan: SeatingPlan, guestId: string): SeatingPlan {
  const guest = plan.guests.find((candidate) => candidate.id === guestId);
  if (guest === undefined || !isGuestSeated(guest)) return plan;
  return {
    ...plan,
    guests: plan.guests.map((candidate) =>
      candidate.id === guestId ? { ...candidate, tableId: null, seatIndex: null } : candidate,
    ),
  };
}

export function autoSeatGuests(plan: SeatingPlan): SeatingPlan {
  const taken = new Map<string, Set<number>>();
  for (const guest of plan.guests) {
    if (guest.tableId !== null && guest.seatIndex !== null) {
      const bucket = taken.get(guest.tableId) ?? new Set<number>();
      bucket.add(guest.seatIndex);
      taken.set(guest.tableId, bucket);
    }
  }

  const pending = plan.guests.filter((guest) => !isGuestSeated(guest));
  if (pending.length === 0) return plan;

  const placement = new Map<string, { readonly tableId: string; readonly seatIndex: number }>();
  for (const guest of pending) {
    for (const table of plan.tables) {
      const bucket = taken.get(table.id) ?? new Set<number>();
      let free = -1;
      for (let seat = 0; seat < table.seats; seat += 1) {
        if (!bucket.has(seat)) {
          free = seat;
          break;
        }
      }
      if (free >= 0) {
        bucket.add(free);
        taken.set(table.id, bucket);
        placement.set(guest.id, { tableId: table.id, seatIndex: free });
        break;
      }
    }
  }
  if (placement.size === 0) return plan;

  return {
    ...plan,
    guests: plan.guests.map((guest) => {
      const spot = placement.get(guest.id);
      return spot === undefined ? guest : { ...guest, tableId: spot.tableId, seatIndex: spot.seatIndex };
    }),
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 6 · CONSULTAS DE PRESENTACIÓN (geometría, pasillos < 60 cm, dietas, sillas)
 * ───────────────────────────────────────────────────────────────────────────── */

export function effectiveMetrics(table: SeatingTable): { readonly width: number; readonly height: number } {
  const metrics = TABLE_METRICS[table.shape];
  return { width: round2(metrics.width * table.scale), height: round2(metrics.height * table.scale) };
}

export function fixtureMetrics(fixture: SeatingFixture): { readonly width: number; readonly height: number } {
  const spec = FIXTURE_SPEC[fixture.kind];
  return { width: round2(spec.width * fixture.scale), height: round2(spec.height * fixture.scale) };
}

export function resolveFixtureHeightCm(fixture: SeatingFixture): number {
  if (fixture.heightCm !== undefined && Number.isFinite(fixture.heightCm) && fixture.heightCm >= 0) {
    return Math.round(fixture.heightCm);
  }
  return FIXTURE_SPEC[fixture.kind].heightCm;
}

export function rotatedBounds(
  metrics: { readonly width: number; readonly height: number },
  rotationDeg: number,
): { readonly width: number; readonly height: number } {
  const radians = (normalizeRotation(rotationDeg) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  return {
    width: round2(metrics.width * cos + metrics.height * sin),
    height: round2(metrics.width * sin + metrics.height * cos),
  };
}

/** Pasillo mínimo libre exigido entre mesas y obstáculos físicos (60 cm). */
export const MIN_CORRIDOR_CM = 60;

export interface CorridorClearanceWarning {
  readonly aId: string;
  readonly aLabel: string;
  readonly bId: string;
  readonly bLabel: string;
  readonly distanceCm: number;
  readonly midX: number;
  readonly midY: number;
}

export interface CorridorAuditResult {
  readonly ok: boolean;
  readonly minClearanceCm: number | null;
  readonly thresholdCm: number;
  readonly checkedPairs: number;
  readonly warnings: readonly CorridorClearanceWarning[];
}

interface ObstacleBox {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function centeredBox(
  id: string,
  label: string,
  x: number,
  y: number,
  nominal: { readonly width: number; readonly height: number },
  rotationDeg: number,
): ObstacleBox {
  const bounds = rotatedBounds(nominal, rotationDeg);
  const cx = x + nominal.width / 2;
  const cy = y + nominal.height / 2;
  return {
    id,
    label,
    x: cx - bounds.width / 2,
    y: cy - bounds.height / 2,
    width: bounds.width,
    height: bounds.height,
  };
}

function boxClearanceM(a: ObstacleBox, b: ObstacleBox): number {
  const dx = Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width), 0);
  const dy = Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height), 0);
  if (dx === 0 && dy === 0) return 0;
  return Math.hypot(dx, dy);
}

/**
 * Audita las distancias libres entre todas las mesas y obstáculos físicos
 * (muros, pilares, barras, sofás, escenarios, puntos WOW...). Excluye capas
 * transitables (`floor`, `overhead`) y centros sobre mesa.
 */
export function auditCorridorClearances(
  plan: SeatingPlan,
  minClearanceCm = MIN_CORRIDOR_CM,
): CorridorAuditResult {
  const threshold = Math.max(1, Math.round(minClearanceCm));
  const boxes: ObstacleBox[] = [];

  for (const table of plan.tables) {
    const layer = resolveElementLayer(table);
    if (layer === 'floor' || layer === 'overhead') continue;
    boxes.push(centeredBox(table.id, table.label, table.x, table.y, effectiveMetrics(table), table.rotation));
  }
  for (const fixture of plan.fixtures) {
    const layer = resolveElementLayer(fixture);
    const spec = FIXTURE_SPEC[fixture.kind];
    if (layer === 'floor' || layer === 'overhead' || spec.blocksCorridor === false) continue;
    boxes.push(centeredBox(fixture.id, fixture.label, fixture.x, fixture.y, fixtureMetrics(fixture), fixture.rotation));
  }

  const warnings: CorridorClearanceWarning[] = [];
  let minCm = Number.POSITIVE_INFINITY;
  let checkedPairs = 0;

  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const left = boxes[i]!;
      const right = boxes[j]!;
      const distCm = Math.round(boxClearanceM(left, right) * 100);
      checkedPairs += 1;
      if (distCm < minCm) minCm = distCm;
      if (distCm < threshold) {
        warnings.push({
          aId: left.id,
          aLabel: left.label,
          bId: right.id,
          bLabel: right.label,
          distanceCm: distCm,
          midX: round2((left.x + left.width / 2 + right.x + right.width / 2) / 2),
          midY: round2((left.y + left.height / 2 + right.y + right.height / 2) / 2),
        });
      }
    }
  }

  return {
    ok: warnings.length === 0,
    minClearanceCm: Number.isFinite(minCm) ? minCm : null,
    thresholdCm: threshold,
    checkedPairs,
    warnings,
  };
}

export function guestAtSeat(plan: SeatingPlan, tableId: string, seatIndex: number): SeatingGuest | null {
  return plan.guests.find((guest) => guest.tableId === tableId && guest.seatIndex === seatIndex) ?? null;
}

export function guestsOfTable(plan: SeatingPlan, tableId: string): readonly SeatingGuest[] {
  return plan.guests
    .filter((guest) => guest.tableId === tableId && guest.seatIndex !== null)
    .sort((left, right) => (left.seatIndex ?? 0) - (right.seatIndex ?? 0));
}

export function unseatedGuests(plan: SeatingPlan): readonly SeatingGuest[] {
  return plan.guests.filter((guest) => !isGuestSeated(guest));
}

export function isDietaryTag(candidate: unknown): candidate is DietaryTag {
  return typeof candidate === 'string' && DIETARY_TAGS.includes(candidate as DietaryTag);
}

export function tallyDietary(plan: SeatingPlan): Record<DietaryTag, number> {
  const result: Record<DietaryTag, number> = {
    celiaco: 0,
    vegano: 0,
    vegetariano: 0,
    'sin-lactosa': 0,
    'alergia-marisco': 0,
    'alergia-frutos-secos': 0,
    embarazada: 0,
    infantil: 0,
    otro: 0,
  };
  for (const guest of plan.guests) {
    if (guest.dietary && Array.isArray(guest.dietary)) {
      for (const tag of guest.dietary) {
        if (isDietaryTag(tag)) {
          result[tag] += 1;
        }
      }
    }
  }
  return result;
}

export function tallyDietaryByTable(plan: SeatingPlan): Record<string, Record<DietaryTag, number>> {
  const byTable: Record<string, Record<DietaryTag, number>> = {};
  for (const table of plan.tables) {
    byTable[table.id] = {
      celiaco: 0,
      vegano: 0,
      vegetariano: 0,
      'sin-lactosa': 0,
      'alergia-marisco': 0,
      'alergia-frutos-secos': 0,
      embarazada: 0,
      infantil: 0,
      otro: 0,
    };
  }
  for (const guest of plan.guests) {
    if (guest.tableId && byTable[guest.tableId] && guest.dietary && Array.isArray(guest.dietary)) {
      const tableRecord = byTable[guest.tableId];
      if (tableRecord) {
        for (const tag of guest.dietary) {
          if (isDietaryTag(tag)) {
            tableRecord[tag] += 1;
          }
        }
      }
    }
  }
  return byTable;
}

export interface SeatPoint {
  readonly cx: number;
  readonly cy: number;
}

export function computeSeatPositions(
  shape: TableShape,
  seats: number,
  width: number,
  height: number,
  seatGap = 11,
): readonly SeatPoint[] {
  const clamped = Math.max(0, Math.trunc(seats));
  if (clamped <= 0) return [];
  const halfW = width / 2;
  const halfH = height / 2;

  if (shape === 'round') {
    const radius = halfW + seatGap;
    return Array.from({ length: clamped }, (_unused, index) => {
      const angle = (index / clamped) * Math.PI * 2 - Math.PI / 2;
      return {
        cx: round2(halfW + Math.cos(angle) * radius),
        cy: round2(halfH + Math.sin(angle) * radius),
      };
    });
  }

  const perSide = Math.max(1, Math.ceil((clamped - 2) / 2));
  const remaining = clamped - perSide * 2;
  const hasHead = remaining >= 1;
  const hasFoot = remaining >= 2;
  const points: SeatPoint[] = [];
  for (let index = 0; index < perSide; index += 1) {
    const x = round2(((index + 0.5) / perSide) * width);
    points.push({ cx: x, cy: round2(-seatGap) });
    points.push({ cx: x, cy: round2(height + seatGap) });
  }
  if (hasHead) points.push({ cx: round2(-seatGap), cy: round2(halfH) });
  if (hasFoot) points.push({ cx: round2(width + seatGap), cy: round2(halfH) });
  return points.slice(0, clamped);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 7 · SISTEMA DE 6 CAPAS CAD, BLOQUEO (`locked`) Y ORDEN Z DETERMINISTA
 * ───────────────────────────────────────────────────────────────────────────── */

export type ElementSelectionRef = string | { readonly id: string };

function resolveSelectionId(selection: ElementSelectionRef): string {
  return typeof selection === 'string' ? selection : selection.id;
}

/** Resuelve la capa efectiva de una mesa (`seating`) o fixture (`defaultLayer`). */
export function resolveElementLayer(element: SeatingTable | SeatingFixture): CanvasLayer {
  if (element.layer !== undefined && isCanvasLayer(element.layer)) {
    return element.layer;
  }
  if ('kind' in element) {
    return FIXTURE_SPEC[element.kind].defaultLayer;
  }
  return 'seating';
}

export function layerRank(layer: CanvasLayer): number {
  return LAYER_ORDER.indexOf(layer);
}

export type RenderableElement =
  | {
      readonly kind: 'table';
      readonly id: string;
      readonly layer: CanvasLayer;
      readonly zOrder: number;
      readonly index: number;
      readonly element: SeatingTable;
    }
  | {
      readonly kind: 'fixture';
      readonly id: string;
      readonly layer: CanvasLayer;
      readonly zOrder: number;
      readonly index: number;
      readonly element: SeatingFixture;
    };

/**
 * Ordena todos los elementos pintables respetando estrictamente las 6 capas:
 *   `floor` < `structure` < `furniture` < `seating` < `decor` < `overhead`.
 */
export function sortRenderablesByLayer(plan: SeatingPlan): readonly RenderableElement[] {
  const renderables: RenderableElement[] = [
    ...plan.fixtures.map((fixture, index) => ({
      kind: 'fixture' as const,
      id: fixture.id,
      layer: resolveElementLayer(fixture),
      zOrder: Number.isFinite(fixture.zOrder) ? Math.trunc(fixture.zOrder ?? 0) : 0,
      index,
      element: fixture,
    })),
    ...plan.tables.map((table, index) => ({
      kind: 'table' as const,
      id: table.id,
      layer: resolveElementLayer(table),
      zOrder: Number.isFinite(table.zOrder) ? Math.trunc(table.zOrder ?? 0) : 0,
      index,
      element: table,
    })),
  ];

  return renderables.sort((left, right) => {
    const layerDiff = layerRank(left.layer) - layerRank(right.layer);
    if (layerDiff !== 0) return layerDiff;
    const zDiff = left.zOrder - right.zOrder;
    if (zDiff !== 0) return zDiff;
    if (left.kind !== right.kind) return left.kind === 'fixture' ? -1 : 1;
    return left.index - right.index;
  });
}

function findElementById(plan: SeatingPlan, id: string): SeatingTable | SeatingFixture | undefined {
  return (
    plan.tables.find((table) => table.id === id) ??
    plan.fixtures.find((fixture) => fixture.id === id)
  );
}

function patchElementMeta(
  plan: SeatingPlan,
  id: string,
  patch: { readonly layer?: CanvasLayer; readonly zOrder?: number; readonly locked?: boolean },
): SeatingPlan {
  if (plan.tables.some((table) => table.id === id)) {
    return mapTables(plan, (table) => (table.id === id ? { ...table, ...patch } : table));
  }
  let changed = false;
  const fixtures = plan.fixtures.map((fixture) => {
    if (fixture.id !== id) return fixture;
    changed = true;
    return { ...fixture, ...patch };
  });
  return changed ? { ...plan, fixtures } : plan;
}

export function setElementLayer(
  plan: SeatingPlan,
  selection: ElementSelectionRef,
  layer: CanvasLayer,
): SeatingPlan {
  if (!isCanvasLayer(layer)) return plan;
  const id = resolveSelectionId(selection);
  const target = findElementById(plan, id);
  if (target === undefined) return plan;
  if (resolveElementLayer(target) === layer && target.layer === layer) return plan;
  return patchElementMeta(plan, id, { layer, zOrder: 0 });
}

export function setElementLocked(
  plan: SeatingPlan,
  selection: ElementSelectionRef,
  locked: boolean,
): SeatingPlan {
  const id = resolveSelectionId(selection);
  const target = findElementById(plan, id);
  if (target === undefined) return plan;
  if ((target.locked === true) === locked) return plan;
  return patchElementMeta(plan, id, { locked });
}

export function toggleElementLocked(plan: SeatingPlan, selection: ElementSelectionRef): SeatingPlan {
  const id = resolveSelectionId(selection);
  const target = findElementById(plan, id);
  if (target === undefined) return plan;
  return setElementLocked(plan, id, target.locked !== true);
}

export function bringElementToFront(plan: SeatingPlan, selection: ElementSelectionRef): SeatingPlan {
  const id = resolveSelectionId(selection);
  const target = findElementById(plan, id);
  if (target === undefined) return plan;
  const targetLayer = resolveElementLayer(target);
  const peers = sortRenderablesByLayer(plan).filter(
    (entry) => entry.layer === targetLayer && entry.id !== id,
  );
  if (peers.length === 0) return plan;
  const maxPeerZ = peers.reduce((acc, entry) => Math.max(acc, entry.zOrder), Number.NEGATIVE_INFINITY);
  const currentZ = Number.isFinite(target.zOrder) ? Math.trunc(target.zOrder ?? 0) : 0;
  if (currentZ > maxPeerZ) return plan;
  return patchElementMeta(plan, id, { zOrder: maxPeerZ + 1 });
}

export function sendElementToBack(plan: SeatingPlan, selection: ElementSelectionRef): SeatingPlan {
  const id = resolveSelectionId(selection);
  const target = findElementById(plan, id);
  if (target === undefined) return plan;
  const targetLayer = resolveElementLayer(target);
  const peers = sortRenderablesByLayer(plan).filter(
    (entry) => entry.layer === targetLayer && entry.id !== id,
  );
  if (peers.length === 0) return plan;
  const minPeerZ = peers.reduce((acc, entry) => Math.min(acc, entry.zOrder), Number.POSITIVE_INFINITY);
  const currentZ = Number.isFinite(target.zOrder) ? Math.trunc(target.zOrder ?? 0) : 0;
  if (currentZ < minPeerZ) return plan;
  return patchElementMeta(plan, id, { zOrder: minPeerZ - 1 });
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 8 · MOTOR DE DESHACER / REHACER (UNDO / REDO INMUTABLE)
 * ───────────────────────────────────────────────────────────────────────────── */

export interface SeatingHistoryState {
  readonly past: readonly SeatingPlan[];
  readonly present: SeatingPlan;
  readonly future: readonly SeatingPlan[];
}

export const DEFAULT_HISTORY_MAX_DEPTH = 60;

export function createSeatingHistory(initial: SeatingPlan): SeatingHistoryState {
  return {
    past: [],
    present: initial,
    future: [],
  };
}

export function pushHistoryState(
  history: SeatingHistoryState,
  next: SeatingPlan,
  maxDepth = DEFAULT_HISTORY_MAX_DEPTH,
): SeatingHistoryState {
  if (next === history.present) return history;
  const limit = Math.max(1, Math.trunc(maxDepth));
  const combined = [...history.past, history.present];
  const past = combined.length > limit ? combined.slice(combined.length - limit) : combined;
  return {
    past,
    present: next,
    future: [],
  };
}

export function undoHistory(history: SeatingHistoryState): SeatingHistoryState {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1]!;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoHistory(history: SeatingHistoryState): SeatingHistoryState {
  if (history.future.length === 0) return history;
  const next = history.future[0]!;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

export function canUndo(history: SeatingHistoryState): boolean {
  return history.past.length > 0;
}

export function canRedo(history: SeatingHistoryState): boolean {
  return history.future.length > 0;
}
