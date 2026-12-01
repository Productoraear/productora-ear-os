// src/lib/constants/pricing-catalog.ts

import {
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import type {
  ArtistCanonicalSubcategory,
  MacroVertical,
} from '@/lib/taxonomy/universal-taxonomy-router';

export interface FormatPricing {
  id: string;
  name: string;
  basePrice: number;
  priceRangeMaxEur?: number;
  depositEur?: number;
  duration: string;
  members: number;
  description: string;
  category: 'SOLISTA' | 'CAMARA' | 'ENSAMBLE' | 'ESPECIALIDAD' | 'TECNICA' | 'B2G';
  artistSubcategory?: ArtistCanonicalSubcategory;
  supportedVerticals?: readonly MacroVertical[];
  rider: string;
  wattsPerPax: number;
  minGrossMargin: number;
  split: {
    artist: number;
    platform: number;
    vimume: number;
  };
}

const CANONICAL_SPLIT = {
  artist: SPLIT_SOBERANO.artista,
  platform: SPLIT_SOBERANO.earOs,
  vimume: SPLIT_SOBERANO.vimume,
} as const;

const ALL_FIVE_VERTICALS: readonly MacroVertical[] = [
  'bodas',
  'empresas',
  'gobiernos',
  'familia',
  'arsenal',
] as const;

export const SCLASS_ROSTER_14_FORMATS: FormatPricing[] = [
  {
    id: 'solista-edwin-agudelo',
    name: 'Show Solista Premium (Edwin Agudelo)',
    basePrice: TARIFA_ESTANDAR_SOLISTA_EUR,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: '60 min (2 salidas de 30 min)',
    members: 1,
    description: `Cantante y compositor en directo con pistas profesionales de máxima calidad y sonido Bose 2.000W. Tarifa estándar mínima de ${TARIFA_ESTANDAR_SOLISTA_EUR} € con ${SOLISTA_KM_INCLUIDOS} km incluidos. Incluye pack experiencial de complementos: photocall temático con sombreros charros, sesión de fotos de recuerdo en las mesas, ramo de flores de cortesía y dedicatoria personalizada.`,
    category: 'SOLISTA',
    artistSubcategory: 'solistas',
    supportedVerticals: ALL_FIVE_VERTICALS,
    rider: 'Bose F1 Model 812 / Bose S1 Pro (2.000W) + Shure Beta 87A + Pistas Master',
    wattsPerPax: WATTS_PER_PAX,
    minGrossMargin: 0.62,
    split: { ...CANONICAL_SPLIT },
  },
  {
    id: 'grupo-6-mariachi',
    name: 'Show Cuarteto / Agrupación Mariachi de Gala',
    basePrice: 600,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: '60 minutos continuos',
    members: 4,
    description: 'Edwin Agudelo acompañado de músicos titulares en vivo (trompeta, vihuela, guitarrón, violín). Sonido acústico y amplificado profesional en directo.',
    category: 'ENSAMBLE',
    artistSubcategory: 'mariachis',
    supportedVerticals: ALL_FIVE_VERTICALS,
    rider: 'Line Array Bose F1 Model 812 + Microfonía Shure + Mezcla Digital',
    wattsPerPax: WATTS_PER_PAX,
    minGrossMargin: 0.58,
    split: { ...CANONICAL_SPLIT },
  },
  {
    id: 'quinteto-750-mariachi',
    name: 'Show Quinteto Imperial de Gala (5 Músicos)',
    basePrice: 750,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: '60 minutos de gala',
    members: 5,
    description: 'Quinteto canónico de gala bajo dirección de Edwin Agudelo: 2 trompetas/violín, vihuela, guitarrón y voz tenor solista para cóctel nupcial, empresas y ayuntamientos.',
    category: 'ENSAMBLE',
    artistSubcategory: 'mariachis',
    supportedVerticals: ALL_FIVE_VERTICALS,
    rider: 'Bose F1 Model 812 + Microfonía Shure Axient + Consola Digital XR18',
    wattsPerPax: WATTS_PER_PAX,
    minGrossMargin: 0.58,
    split: { ...CANONICAL_SPLIT },
  },
  {
    id: 'grupo-9-mariachi-pro',
    name: 'Show Ensamble Profesional (9 Músicos)',
    basePrice: 900,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: '60 minutos de gala',
    members: 9,
    description: 'Formato profesional completo: Edwin Agudelo junto a 8 músicos de conservatorio y gira (sección ampliada de metales y cuerdas) con grabación multipista.',
    category: 'ENSAMBLE',
    artistSubcategory: 'mariachis',
    supportedVerticals: ALL_FIVE_VERTICALS,
    rider: 'Bose F1 Model 812 dual + Subwoofer F1 + XR18 Midas + Microfonía Shure',
    wattsPerPax: 14,
    minGrossMargin: 0.58,
    split: { ...CANONICAL_SPLIT },
  },
  {
    id: 'grupo-13-mariachi-premium',
    name: 'Show Gran Ensamble Monumental (13 Músicos)',
    basePrice: 1300,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: '60 min (2 salidas de 30 min)',
    members: 13,
    description: 'El máximo estándar de la música mexicana en España: Edwin Agudelo + 12 músicos en escena. Dos salidas de 30 minutos para adaptarse al protocolo nupcial, corporativo o institucional.',
    category: 'ENSAMBLE',
    artistSubcategory: 'orquestas',
    supportedVerticals: ALL_FIVE_VERTICALS,
    rider: 'Sistema PA Line Array Bose F1 dual + Consola Digital + Monitoreo In-Ear',
    wattsPerPax: 18,
    minGrossMargin: 0.58,
    split: { ...CANONICAL_SPLIT },
  },
];

/**
 * Los 6 escalones polimórficos canónicos de Edwin Agudelo (Paciente Cero `e78903`)
 * proyectables en las 5 macro-verticales sin colisiones ni precios huérfanos (§3 Directiva Omega):
 *   1. Solista Base / Serenata : 350 € (`TARIFA_BASE_SOLISTA_EUR`)
 *   2. Cuarteto de Gala        : 600 €
 *   3. Quinteto Imperial       : 750 €
 *   4. Ensamble Profesional    : 900 €
 *   5. Monumental S-Class      : 1.300 €
 *   6. Show Ecuestre a Caballo : 2.800 € – 5.500 €
 */
export const EDWIN_AGUDELO_POLYMORPHIC_FORMATS: readonly FormatPricing[] = Object.freeze([
  {
    id: 'edwin-solista-350',
    name: 'Solista Tenor & Serenata de Gala (Edwin Agudelo)',
    basePrice: TARIFA_BASE_SOLISTA_EUR,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: '45–60 min en riguroso directo',
    members: 1,
    description: 'Voz tenor solista de gala (Edwin Agudelo) con sonido Bose F1, photocall con sombreros charros y ramo de flores de cortesía.',
    category: 'SOLISTA',
    artistSubcategory: 'solistas',
    supportedVerticals: ALL_FIVE_VERTICALS,
    rider: 'Bose F1 Model 812 (12 W/pax) + Shure Axient Digital + Pistas Master',
    wattsPerPax: WATTS_PER_PAX,
    minGrossMargin: 0.62,
    split: { ...CANONICAL_SPLIT },
  },
  SCLASS_ROSTER_14_FORMATS[1], // Cuarteto 600 €
  SCLASS_ROSTER_14_FORMATS[2], // Quinteto 750 €
  SCLASS_ROSTER_14_FORMATS[3], // Ensamble 900 €
  SCLASS_ROSTER_14_FORMATS[4], // Monumental 1.300 €
  {
    id: 'edwin-show-caballo',
    name: 'Show Ecuestre de Alta Escuela a Caballo (Edwin Agudelo)',
    basePrice: 2800,
    priceRangeMaxEur: 5500,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: '75–90 min (Espectáculo Ecuestre + Gala Musical)',
    members: 8,
    description: 'Espectáculo ecuestre de alta escuela con caballos domados en pista, voz en vivo de Edwin Agudelo, mariachi de gala, seguro RC y logística veterinaria.',
    category: 'ESPECIALIDAD',
    artistSubcategory: 'shows-ecuestres',
    supportedVerticals: ['bodas', 'empresas', 'gobiernos', 'familia'],
    rider: 'PA Line Array Bose F1 dual + Microfonía RF Shure Axient de diadema/mano + Perímetro Ecuestre',
    wattsPerPax: 18,
    minGrossMargin: 0.58,
    split: { ...CANONICAL_SPLIT },
  },
]);

export const PRICING_CATALOG: Record<string, FormatPricing> = {
  ...Object.fromEntries(SCLASS_ROSTER_14_FORMATS.map((f) => [f.id, f])),
  ...Object.fromEntries(EDWIN_AGUDELO_POLYMORPHIC_FORMATS.map((f) => [f.id, f])),
  // Alias directos de compatibilidad con BookingCalculator y MultiPricer
  solista: SCLASS_ROSTER_14_FORMATS[0],
  'solista-350': EDWIN_AGUDELO_POLYMORPHIC_FORMATS[0],
  'clasico-esencial': SCLASS_ROSTER_14_FORMATS[0],
  'grupo-6': SCLASS_ROSTER_14_FORMATS[1],
  'cuarteto-imperial': SCLASS_ROSTER_14_FORMATS[1],
  'quinteto-gala-mariachi': SCLASS_ROSTER_14_FORMATS[2],
  'quinteto-honor': SCLASS_ROSTER_14_FORMATS[2],
  'grupo-9': SCLASS_ROSTER_14_FORMATS[3],
  'grupo-13': SCLASS_ROSTER_14_FORMATS[4],
  'gran-ensamble': SCLASS_ROSTER_14_FORMATS[4],
  'premium-gala': SCLASS_ROSTER_14_FORMATS[4],
  'show-caballo': EDWIN_AGUDELO_POLYMORPHIC_FORMATS[5],
  'sinfonico-royal': {
    id: 'sinfonico-royal',
    name: 'Gran Concierto S-Class Royal',
    basePrice: 1800,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: 'Espectáculo Completo',
    members: 12,
    description: 'Sinfónica del Colibrí, grabación 4K e ingeniero sónico dedicado.',
    category: 'ENSAMBLE',
    artistSubcategory: 'orquestas',
    supportedVerticals: ALL_FIVE_VERTICALS,
    rider: 'Doble Columna Bose F1 + Microfonía Shure Axient RF',
    wattsPerPax: 18,
    minGrossMargin: 0.58,
    split: { ...CANONICAL_SPLIT },
  },
  'octeto-magistral': {
    id: 'octeto-magistral',
    name: 'Octeto Magistral de Gran Gala',
    basePrice: 2400,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: 'Espectáculo Completo',
    members: 8,
    description: 'Formación Ampliada de Cuerdas & Viento (8 Integrantes)',
    category: 'ENSAMBLE',
    artistSubcategory: 'cuartetos-cuerda',
    supportedVerticals: ALL_FIVE_VERTICALS,
    rider: 'Sistema Bose F1 + Consola Behringer XR18',
    wattsPerPax: 18,
    minGrossMargin: 0.58,
    split: { ...CANONICAL_SPLIT },
  },
  'banda-monumental': {
    id: 'banda-monumental',
    name: 'Banda Monumental',
    basePrice: 4500,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: 'Espectáculo Completo',
    members: 16,
    description: 'Espectáculo Audiovisual Masivo (12-16 Artistas)',
    category: 'ENSAMBLE',
    artistSubcategory: 'orquestas',
    supportedVerticals: ALL_FIVE_VERTICALS,
    rider: 'Line Array Bose F1 Model 812 + Subwoofers duales 18" + Iluminación DMX',
    wattsPerPax: 20,
    minGrossMargin: 0.58,
    split: { ...CANONICAL_SPLIT },
  },
  'boda-diamond': {
    id: 'boda-diamond',
    name: 'Boda S-Class Diamond 360',
    basePrice: 3800,
    depositEur: DEPOSITO_STRIPE_EUR,
    duration: 'Jornada Completa 360 (Ceremonia, Cóctel y Baile)',
    members: 5,
    description: 'Sonorización integral de 3 espacios a 12-18 W/pax con actuación central de Edwin Agudelo y discomóvil Bose F1.',
    category: 'ESPECIALIDAD',
    artistSubcategory: 'djs',
    supportedVerticals: ['bodas', 'empresas', 'arsenal'],
    rider: 'Triple zona Bose F1 + Shure Axient RF + XR18 + Robótica DMX',
    wattsPerPax: 18,
    minGrossMargin: 0.58,
    split: { ...CANONICAL_SPLIT },
  },
};

/**
 * Proyecta los formatos canónicos de Edwin Agudelo compatibles con la Macro-Vertical
 * solicitada, garantizando 0 precios huérfanos y Split 80/10/10 intacto.
 */
export function projectEdwinFormatsByVertical(
  vertical: MacroVertical,
): readonly FormatPricing[] {
  return EDWIN_AGUDELO_POLYMORPHIC_FORMATS.filter((fmt) =>
    (fmt.supportedVerticals ?? ALL_FIVE_VERTICALS).includes(vertical),
  );
}
