/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · VALIDADORES DE IDENTIFICADORES DEL CATÁLOGO (W53_T17)
 * ════════════════════════════════════════════════════════════════════════════
 * ISRC (CC-XXX-YY-NNNNN) y UPC-12 / EAN-13 con dígito de control.
 *
 * Módulo PURO a propósito:
 *   · CERO imports y CERO I/O (sin red, sin Prisma, sin reloj): cualquier
 *     boundary (ruta API, formulario) usa los MISMOS validadores, sin bifurcar
 *     reglas de negocio (SEC-4).
 *   · Sintaxis 100 % borrable por Node (type stripping, Node >= 24): el arnés
 *     falsable scripts/verify_career_identifiers.ts lo importa directamente
 *     con `node`, sin paso de compilación previo.
 *
 * Cero `any`. Dinero y códigos SIEMPRE normalizados a mayúsculas/sin guiones.
 * ════════════════════════════════════════════════════════════════════════════
 */

/**
 * Formato canónico del ISRC: 2 letras de país + 3 caracteres alfanuméricos de
 * registrante + 2 dígitos de año + 5 dígitos de designación (12 caracteres).
 */
export const ISRC_PATTERN = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;

/** Longitud exacta del ISRC normalizado (sin guiones ni espacios). */
export const ISRC_LENGTH = 12 as const;

/**
 * Normaliza un ISRC: recorta, sube a mayúsculas y valida la longitud exacta.
 * Devuelve `null` si la forma es inaceptable (no se lanza: los validadores son
 * totales y el boundary decide el error HTTP).
 */
export function normalizeIsrc(raw: string): string | null {
  const trimmed = raw.trim().toUpperCase();
  return trimmed.length === ISRC_LENGTH ? trimmed : null;
}

/** Valida un ISRC contra el patrón canónico CC-XXX-YY-NNNNN. */
export function isValidIsrc(raw: string): boolean {
  const normalized = normalizeIsrc(raw);
  return normalized !== null && ISRC_PATTERN.test(normalized);
}

/**
 * Normaliza un código de catálogo (UPC-12 o EAN-13): elimina guiones y
 * espacios (los separadores de presentación no forman parte del código).
 * Devuelve `null` si no es una secuencia de 12 o 13 dígitos.
 */
export function normalizeCatalogCode(raw: string): string | null {
  const digitsOnly = raw.replace(/[\s-]/g, '');
  return /^\d{12,13}$/.test(digitsOnly) ? digitsOnly : null;
}

/**
 * Dígito de control módulo 10 sobre el cuerpo (longitud-1) con pesos alternos.
 * `weights[0]` se aplica a la posición 1 del cuerpo, `weights[1]` a la 2, etc.
 */
function computeCheckDigit(body: string, weights: readonly number[]): number {
  let sum = 0;
  for (let index = 0; index < body.length; index += 1) {
    const digit = Number(body[index]);
    if (!Number.isInteger(digit)) return -1;
    sum += digit * weights[index % weights.length];
  }
  return (10 - (sum % 10)) % 10;
}

/** UPC-A (12 dígitos): cuerpo de 11 + dígito de control, pesos 3/1 (pos. 1 = 3). */
export function isValidUpc12(raw: string): boolean {
  const normalized = normalizeCatalogCode(raw);
  if (normalized === null || normalized.length !== 12) return false;
  const body = normalized.slice(0, 11);
  const check = Number(normalized[11]);
  return Number.isInteger(check) && computeCheckDigit(body, [3, 1]) === check;
}

/** EAN-13 (13 dígitos): cuerpo de 12 + dígito de control, pesos 1/3 (pos. 1 = 1). */
export function isValidEan13(raw: string): boolean {
  const normalized = normalizeCatalogCode(raw);
  if (normalized === null || normalized.length !== 13) return false;
  const body = normalized.slice(0, 12);
  const check = Number(normalized[12]);
  return Number.isInteger(check) && computeCheckDigit(body, [1, 3]) === check;
}

/** UPC-12 o EAN-13 con dígito de control válido (según su longitud). */
export function isValidCatalogCode(raw: string): boolean {
  const normalized = normalizeCatalogCode(raw);
  if (normalized === null) return false;
  return normalized.length === 12 ? isValidUpc12(normalized) : isValidEan13(normalized);
}
