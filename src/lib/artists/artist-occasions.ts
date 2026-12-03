/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARTIST-OCCASIONS — REGISTRO CANÓNICO DE OCASIONES DEL DIRECTORIO DE ARTISTAS
 * ════════════════════════════════════════════════════════════════════════════
 * Fuente única para la plantilla multi-ocasión `/[ocasion]/musica/...` (Directiva
 * CEO §1): la MISMA plantilla de alta fidelidad resuelve el storefront en:
 *   · /bodas/musica/{prov}/{genero}/edwin-agudelo
 *   · /ayuntamientos/musica/{prov}/{genero}/edwin-agudelo  (B2G · Art. 118 LCSP · FACe)
 *   · /aniversarios/musica/{prov}/{genero}/edwin-agudelo
 *   · /cumpleanos/musica/{prov}/{genero}/edwin-agudelo
 *   · /residencias-vimume/musica/{prov}/{genero}/edwin-agudelo  (Protocolo 40 Hz)
 * El copy de cabecera se adapta por ocasión. Este módulo es CAPA PURA (sin React,
 * sin red) para que lo consuman páginas Server Component y metadatos.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  slugifyTaxonomySegment,
  type MacroVertical,
} from '@/lib/taxonomy/universal-taxonomy-router';

export const ARTIST_OCCASIONS = [
  'bodas',
  'ayuntamientos',
  'aniversarios',
  'cumpleanos',
  'residencias-vimume',
  'corporativo',
  'fiestas-patronales',
] as const;

export type ArtistOccasion = (typeof ARTIST_OCCASIONS)[number];

export interface OccasionProfile {
  /** Macro-vertical taxonómica anfitriona (labels + breadcrumbs + Schema.org). */
  readonly vertical: MacroVertical;
  /** Etiqueta comercial de la ocasión para H1 / títulos de índice. */
  readonly label: string;
  /** Frase de audiencia para el hero (copy adaptado). */
  readonly heroLine: string;
  /** Insignia superior del hero del storefront. */
  readonly badge: string;
  /** Preposición comercial usada en títulos ("para Bodas en"...). */
  readonly titlePreposition: string;
}

export const OCCASION_PROFILES: Readonly<Record<ArtistOccasion, OccasionProfile>> = Object.freeze({
  bodas: {
    vertical: 'bodas',
    label: 'Bodas & Enlaces de Gala',
    heroLine: 'despacho geodésico',
    badge: 'Paciente Cero e78903 · Artista Soberano del Directorio Global',
    titlePreposition: 'para Bodas en',
  },
  ayuntamientos: {
    vertical: 'gobiernos',
    label: 'Ayuntamientos & Contratación Pública',
    heroLine: 'Contratación Pública Art. 118 LCSP',
    badge: 'Expediente Art. 118 LCSP · Facturación FACe / DIR3 · Memoria acústica < 75 dB SPL',
    titlePreposition: 'para Ayuntamientos en',
  },
  aniversarios: {
    vertical: 'familia',
    label: 'Aniversarios & Bodas de Oro/Plata',
    heroLine: 'serenata de homenaje',
    badge: 'Paciente Cero e78903 · Serenata de Aniversario con Dedicatoria en Vivo',
    titlePreposition: 'para Aniversarios en',
  },
  cumpleanos: {
    vertical: 'familia',
    label: 'Cumpleaños & Celebraciones Privadas',
    heroLine: 'fiesta privada con repertorio a medida',
    badge: 'Paciente Cero e78903 · Celebración Privada con Repertorio Canónico',
    titlePreposition: 'para Cumpleaños en',
  },
  'residencias-vimume': {
    vertical: 'familia',
    label: 'Residencias & Centros de Mayores · VIMUME',
    heroLine: 'protocolo de estimulación cognitiva neuroacústica 40 Hz',
    badge: 'VIMUME · Protocolo de Estimulación Cognitiva Neuroacústica 40 Hz (bienestar, no tratamiento médico)',
    titlePreposition: 'para Residencias VIMUME en',
  },
  corporativo: {
    vertical: 'empresas',
    label: 'Corporativo & Eventos de Empresa',
    heroLine: 'impacto escénico para eventos corporativos',
    badge: 'Paciente Cero e78903 · Eventos Corporativos con Repertorio de Gala',
    titlePreposition: 'para Corporativo en',
  },
  'fiestas-patronales': {
    vertical: 'gobiernos',
    label: 'Fiestas Patronales & Festejos Populares',
    heroLine: 'festejo popular con memoria acústica < 75 dB SPL',
    badge: 'Expediente Art. 118 LCSP · Festejos Populares · Memoria acústica < 75 dB SPL',
    titlePreposition: 'para Fiestas Patronales en',
  },
});

export function isArtistOccasion(value: unknown): value is ArtistOccasion {
  return typeof value === 'string' && (ARTIST_OCCASIONS as readonly string[]).includes(value);
}

export function resolveOccasion(raw: string): ArtistOccasion | null {
  const clean = slugifyTaxonomySegment(raw);
  return isArtistOccasion(clean) ? clean : null;
}
