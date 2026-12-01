/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS — ROSTER SOBERANO DE ARTISTAS DIAMANTE ROJO (POLIMÓRFICO N-VERTICALES)
 * ════════════════════════════════════════════════════════════════════════════
 * Catálogo canónico para productoraear.com, artistaseuropa.com y /artistas.
 * Extraído fuera de archivos 'use client' para compatibilidad total con RSC / SSR.
 */

import {
  DEPOSITO_STRIPE_EUR,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
  EDWIN_AGUDELO_POLYMORPHIC_FORMATS,
  type FormatPricing,
} from '@/lib/constants/pricing-catalog';
import {
  buildArtistTaxonomyNode,
  type ArtistCanonicalSubcategory,
  type ArtistTaxonomyNode,
  type MacroVertical,
} from '@/lib/taxonomy/universal-taxonomy-router';

export type SovereignArtistId =
  | 'edwin-agudelo'
  | 'trio-aurora'
  | 'cuarteto-ebano'
  | 'gran-orquesta-tropical';

export interface SovereignArtistItem {
  readonly id: SovereignArtistId;
  readonly name: string;
  readonly role: string;
  readonly basePrice: number;
  readonly depositEur: number;
  readonly split: {
    readonly artista: number;
    readonly earOs: number;
    readonly vimume: number;
  };
  readonly canonicalSubcategory: ArtistCanonicalSubcategory;
  readonly supportedVerticals: readonly MacroVertical[];
  readonly formats?: readonly FormatPricing[];
  readonly rating: number;
  readonly reviews: number;
  readonly genres: readonly string[];
  readonly signature: string;
  readonly image: string;
  readonly audioSample: string;
  readonly verified: boolean;
}

export const SOVEREIGN_ARTISTS_ROSTER: readonly SovereignArtistItem[] = [
  {
    id: 'edwin-agudelo',
    name: 'Edwin Agudelo',
    role: 'Tenor lírico y popular · Tenor #1 del catálogo',
    basePrice: TARIFA_BASE_SOLISTA_EUR,
    depositEur: DEPOSITO_STRIPE_EUR,
    split: SPLIT_SOBERANO,
    canonicalSubcategory: 'solistas',
    supportedVerticals: ['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal'],
    formats: EDWIN_AGUDELO_POLYMORPHIC_FORMATS,
    rating: 5,
    reviews: 128,
    genres: ['Rancheras de gala', 'Boleros S-Class', 'Baladas'],
    signature:
      '25 años de oficio en escena, 37 macroconciertos internacionales y fundador de Productora EAR y VIMUME.',
    image: 'https://productoraear.com/images/brand/ear_logo_official_diamond.png',
    audioSample: '/audio/edwin-agudelo-sample.mp3',
    verified: true,
  },
  {
    id: 'trio-aurora',
    name: 'Trío Aurora',
    role: 'Ensemble de cuerda y voz · Gala nupcial',
    basePrice: 600,
    depositEur: DEPOSITO_STRIPE_EUR,
    split: SPLIT_SOBERANO,
    canonicalSubcategory: 'cuartetos-cuerda',
    supportedVerticals: ['bodas', 'empresas', 'gobiernos', 'familia'],
    rating: 4.9,
    reviews: 74,
    genres: ['Clásico de gala', 'Cóctel', 'Ceremonial'],
    signature:
      'Armonía de cuerdas y voz para ceremonias, cócteles y recepciones de alta exigencia acústica.',
    image: 'https://productoraear.com/images/brand/ear_logo_official_diamond.png',
    audioSample: '/audio/trio-aurora-sample.mp3',
    verified: true,
  },
  {
    id: 'cuarteto-ebano',
    name: 'Cuarteto Ébano',
    role: 'Formación de viento-madera y percusión',
    basePrice: 900,
    depositEur: DEPOSITO_STRIPE_EUR,
    split: SPLIT_SOBERANO,
    canonicalSubcategory: 'cuartetos-cuerda',
    supportedVerticals: ['bodas', 'empresas', 'gobiernos', 'familia'],
    rating: 4.8,
    reviews: 51,
    genres: ['Jazz selecto', 'Soul', 'Versiones orquestadas'],
    signature:
      'Timbre aterciopelado para veladas corporativas, embajadas y celebraciones íntimas S-Class.',
    image: 'https://productoraear.com/images/brand/ear_logo_official_diamond.png',
    audioSample: '/audio/cuarteto-ebano-sample.mp3',
    verified: true,
  },
  {
    id: 'gran-orquesta-tropical',
    name: 'Gran Orquesta Tropical Latina',
    role: '13 Músicos en riguroso directo · Sección completa de metales y percusión',
    basePrice: 3800,
    depositEur: DEPOSITO_STRIPE_EUR,
    split: SPLIT_SOBERANO,
    canonicalSubcategory: 'orquestas',
    supportedVerticals: ['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal'],
    rating: 5,
    reviews: 62,
    genres: ['Cumbia', 'Salsa', 'Merengue', 'Verbena & Fiestas Patronales'],
    signature:
      'Espectáculo monumental para verbenas, festivales de verano y ferias municipales con sonido Line Array e iluminación propia.',
    image: 'https://productoraear.com/images/brand/ear_logo_official_diamond.png',
    audioSample: '/audio/orquesta-tropical-sample.mp3',
    verified: true,
  },
];

export function getSovereignArtistBySlug(slug: string): SovereignArtistItem | null {
  const clean = slug.trim().toLowerCase();
  if (clean === 'e78903' || clean === 'productora-ear') {
    return SOVEREIGN_ARTISTS_ROSTER[0];
  }
  return SOVEREIGN_ARTISTS_ROSTER.find((item) => item.id === clean) ?? null;
}

export function projectRosterArtistToVertical(
  artistOrSlug: SovereignArtistItem | string,
  vertical: MacroVertical,
  province: string,
): {
  readonly artist: SovereignArtistItem;
  readonly taxonomyNode: ArtistTaxonomyNode;
  readonly activeFormats: readonly FormatPricing[];
} {
  const artist =
    typeof artistOrSlug === 'string'
      ? getSovereignArtistBySlug(artistOrSlug) ?? SOVEREIGN_ARTISTS_ROSTER[0]
      : artistOrSlug;

  const taxonomyNode = buildArtistTaxonomyNode({
    vertical,
    subcategory: artist.canonicalSubcategory,
    province,
    artistSlug: artist.id,
    artistName: artist.name,
  });

  const activeFormats = (artist.formats ?? []).filter((fmt) =>
    (fmt.supportedVerticals ?? artist.supportedVerticals).includes(vertical),
  );

  return {
    artist,
    taxonomyNode,
    activeFormats,
  };
}
