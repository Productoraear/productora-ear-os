/**
 * ════════════════════════════════════════════════════════════════════════════
 * CONSTRUCTOR DEL ENLACE DE RESERVA CON PRICE-LOCK (CAPA PURA)
 * ════════════════════════════════════════════════════════════════════════════
 * El generador de WhatsApp del CEO enviaba `?formato=<NOMBRE COMERCIAL>`
 * (`Edwin Agudelo (Tenor Lírico)`, `Mariachi 'Imperial S-Class' (Quinteto)`…).
 * `readLandingAttribution` sólo homologa ids del SSOT, así que TODO enlace caía
 * al perfil por defecto y el cliente veía 350 € aunque el CEO hubiera cotizado
 * 1.300 €.
 *
 * Aquí se construye el query string con el ID del perfil (`landingFormatId`) y,
 * cuando el formato existe en el SSOT mariachi, también con su id canónico
 * (`formato`) para que la atribución de la landing quede registrada.
 *
 * Módulo isomorfo y sin dependencias de Node: lo usa un componente cliente.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { resolveSolistaFormat, type SClassArtistFormat } from './solista-pricing';

/** Origen canónico cuando no hay `window` (build estático, tests). */
export const RESERVA_SOLISTA_ORIGIN = 'https://productoraear.com';

export interface ReserveLinkInput {
  /** Id de perfil (`edwin-solista`) o id SSOT (`gala`). */
  readonly formato: string | null | undefined;
  /** Fecha del evento `YYYY-MM-DD` (se recorta a 10 caracteres). */
  readonly fecha: string;
  /** Origen absoluto (`https://productoraear.com`). Sin barra final. */
  readonly origin?: string;
  /** Referencia comercial (`wa_ceo`, `landing`…). Máx. 32 caracteres seguros. */
  readonly ref?: string;
}

export interface ReserveLink {
  readonly url: string;
  /** Query string con los parámetros homologados (`?fecha=…&formato=…`). */
  readonly query: string;
  /** Perfil resuelto, `null` si el id no pertenece al catálogo. */
  readonly formato: SClassArtistFormat | null;
}

/** Recorta `ref` a un token seguro: letras, dígitos, guion y guion bajo. */
function sanitizeRef(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  if (clean.length === 0 || clean.length > 32) return null;
  return /^[a-z0-9_-]+$/.test(clean) ? clean : null;
}

/** Normaliza la fecha: sólo se acepta `YYYY-MM-DD`; cualquier otra entra vacía. */
function sanitizeFecha(value: unknown): string {
  if (typeof value !== 'string') return '';
  const clean = value.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : '';
}

/**
 * Construye el enlace de `/reservar/solista` con el formato REAL.
 *
 * El id del perfil viaja como `landingFormatId` (parámetro que el configurador
 * consume y que la API de depósito acepta) y el id SSOT —si existe— como
 * `formato`, que es lo que homologa `readLandingAttribution`.
 */
export function buildReservaSolistaLink(input: ReserveLinkInput): ReserveLink {
  const perfiles = resolveSolistaFormat(input.formato);
  const base = (input.origin ?? RESERVA_SOLISTA_ORIGIN).replace(/\/+$/, '');
  const params = new URLSearchParams();

  const fecha = sanitizeFecha(input.fecha);
  if (fecha) params.set('fecha', fecha);

  if (perfiles) {
    if (perfiles.ssotFormatId !== null) params.set('formato', perfiles.ssotFormatId);
    params.set('landingFormatId', perfiles.id);
  }

  const ref = sanitizeRef(input.ref);
  if (ref) params.set('ref', ref);

  const query = `?${params.toString()}`;
  return { url: `${base}/reservar/solista${query}`, query, formato: perfiles };
}
