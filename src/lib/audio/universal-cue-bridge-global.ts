/**
 * ════════════════════════════════════════════════════════════════════════════
 * UNIVERSAL CUE BRIDGE GLOBAL · EAR OS S-CLASS
 * ════════════════════════════════════════════════════════════════════════════
 * Decodificador universal de cabina DJ y generador de planillas oficiales
 * de derechos de autor para liquidación directa de regalías (sin intermediarios).
 *
 * Formatos de Cabina soportados:
 *   · Pioneer Rekordbox XML
 *   · Serato DJ History (CSV / Text)
 *   · Native Instruments Traktor NML
 *
 * Sociedades de Gestión Colectiva (PROs) homologadas:
 *   · ESPAÑA: SGAE / AIE
 *   · MÉXICO: SACM (Sociedad de Autores y Compositores de México)
 *   · COLOMBIA: SAYCO-ACINPRO
 *   · EE.UU.: ASCAP / BMI
 *
 * Sello criptográfico: Certificado de Ejecución con hash SHA-256 inmutable.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHash } from 'node:crypto';
import { type GlobalCountryCode, getTerritoryByCountry } from '@/lib/constants/global-ssot';

export type DjDeckFormat = 'REKORDBOX_XML' | 'SERATO_HISTORY' | 'TRAKTOR_NML';

export type CollectiveRightsSociety =
  | 'SGAE'
  | 'AIE'
  | 'SACM'
  | 'SAYCO_ACINPRO'
  | 'ASCAP'
  | 'BMI';

export interface ParsedTrackEntry {
  readonly position: number;
  readonly artist: string;
  readonly title: string;
  readonly durationSeconds?: number;
  readonly isrc?: string | null;
  readonly bpm?: number | null;
  readonly key?: string | null;
}

export interface RoyaltyCertificate {
  readonly certificateId: string;
  readonly countryCode: GlobalCountryCode;
  readonly targetedSociety: CollectiveRightsSociety;
  readonly societyName: string;
  readonly eventName: string;
  readonly venueName: string;
  readonly eventDate: string;
  readonly performerDjName: string;
  readonly trackCount: number;
  readonly totalDurationMinutes: number;
  readonly tracks: readonly ParsedTrackEntry[];
  readonly payloadSha256: string;
  readonly verificationUrl: string;
}

/** Mapa canónico de Sociedades de Gestión Colectiva por Territorio */
export const PRO_MAPPING: Record<GlobalCountryCode, readonly CollectiveRightsSociety[]> = {
  ES: ['SGAE', 'AIE'],
  MX: ['SACM'],
  CO: ['SAYCO_ACINPRO'],
  US: ['ASCAP', 'BMI'],
};

export const PRO_NAMES: Record<CollectiveRightsSociety, string> = {
  SGAE: 'Sociedad General de Autores y Editores (España)',
  AIE: 'Sociedad de Gestión de Artistas Intérpretes o Ejecutantes (España)',
  SACM: 'Sociedad de Autores y Compositores de México',
  SAYCO_ACINPRO: 'Sociedad de Autores y Compositores de Colombia / ACINPRO',
  ASCAP: 'American Society of Composers, Authors and Publishers (USA)',
  BMI: 'Broadcast Music, Inc. (USA)',
};

/**
 * Parsea el volcado de cabina DJ en formatos Rekordbox, Serato o Traktor.
 */
export function parseDjSessionPlaylist(content: string, format: DjDeckFormat): ParsedTrackEntry[] {
  const tracks: ParsedTrackEntry[] = [];

  if (format === 'REKORDBOX_XML') {
    // Regex tolerante a atributos XML de Rekordbox
    const trackRegex = /<TRACK\b[^>]*\bArtist="([^"]*)"[^>]*\bName="([^"]*)"[^>]*>/gi;
    let match: RegExpExecArray | null;
    let pos = 1;
    while ((match = trackRegex.exec(content)) !== null) {
      tracks.push({
        position: pos++,
        artist: match[1].trim() || 'Artista Desconocido',
        title: match[2].trim() || 'Pista Desconocida',
      });
    }
    // Fallback para atributos invertidos
    if (tracks.length === 0) {
      const altRegex = /<TRACK\b[^>]*\bName="([^"]*)"[^>]*\bArtist="([^"]*)"[^>]*>/gi;
      pos = 1;
      while ((match = altRegex.exec(content)) !== null) {
        tracks.push({
          position: pos++,
          artist: match[2].trim() || 'Artista Desconocido',
          title: match[1].trim() || 'Pista Desconocida',
        });
      }
    }
  } else if (format === 'TRAKTOR_NML') {
    const entryRegex = /<ENTRY\b[^>]*\bARTIST="([^"]*)"[^>]*\bTITLE="([^"]*)"[^>]*>/gi;
    let match: RegExpExecArray | null;
    let pos = 1;
    while ((match = entryRegex.exec(content)) !== null) {
      tracks.push({
        position: pos++,
        artist: match[1].trim() || 'Artista Desconocido',
        title: match[2].trim() || 'Pista Desconocida',
      });
    }
  } else if (format === 'SERATO_HISTORY') {
    // Parser de líneas CSV o de log de Serato
    const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let pos = 1;
    for (const line of lines) {
      if (line.toLowerCase().startsWith('artist') || line.toLowerCase().startsWith('index')) continue;
      // Formato CSV "Artist","Title" o Artist - Title
      if (line.includes(' - ')) {
        const parts = line.split(' - ');
        tracks.push({
          position: pos++,
          artist: parts[0].trim(),
          title: parts.slice(1).join(' - ').trim(),
        });
      } else if (line.includes(',')) {
        const parts = line.split(',').map((p) => p.replace(/^"|"$/g, '').trim());
        if (parts.length >= 2) {
          tracks.push({
            position: pos++,
            artist: parts[0],
            title: parts[1],
          });
        }
      }
    }
  }

  return tracks;
}

export interface GenerateRoyaltyCertificateInput {
  readonly countryCode: GlobalCountryCode;
  readonly preferredSociety?: CollectiveRightsSociety;
  readonly eventName: string;
  readonly venueName: string;
  readonly eventDate: string;
  readonly performerDjName: string;
  readonly sessionRawContent: string;
  readonly deckFormat: DjDeckFormat;
}

/**
 * Genera el Certificado Oficial de Ejecución de Obra sellado criptográficamente con SHA-256.
 */
export function generateRoyaltyCertificate(input: GenerateRoyaltyCertificateInput): RoyaltyCertificate {
  const territory = getTerritoryByCountry(input.countryCode);
  const allowedSocieties = PRO_MAPPING[territory.countryCode];
  const targetedSociety: CollectiveRightsSociety =
    input.preferredSociety && allowedSocieties.includes(input.preferredSociety)
      ? input.preferredSociety
      : allowedSocieties[0];

  const tracks = parseDjSessionPlaylist(input.sessionRawContent, input.deckFormat);
  const trackCount = tracks.length;
  const totalDurationMinutes = Math.round(trackCount * 3.5); // 3.5 min promedio por track

  const certificateId = `ROY-${territory.countryCode}-${Date.now().toString().slice(-8)}`;

  const canonicalPayload = {
    certificateId,
    countryCode: territory.countryCode,
    targetedSociety,
    societyName: PRO_NAMES[targetedSociety],
    eventName: input.eventName,
    venueName: input.venueName,
    eventDate: input.eventDate,
    performerDjName: input.performerDjName,
    trackCount,
    tracks,
  };

  const payloadSha256 = createHash('sha256')
    .update(JSON.stringify(canonicalPayload))
    .digest('hex');

  const verificationUrl = `https://productoraear.com/verify/royalty?id=${certificateId}&sha=${payloadSha256.slice(0, 16)}`;

  return {
    certificateId,
    countryCode: territory.countryCode,
    targetedSociety,
    societyName: PRO_NAMES[targetedSociety],
    eventName: input.eventName,
    venueName: input.venueName,
    eventDate: input.eventDate,
    performerDjName: input.performerDjName,
    trackCount,
    totalDurationMinutes,
    tracks,
    payloadSha256,
    verificationUrl,
  };
}
