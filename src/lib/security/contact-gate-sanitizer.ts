/**
 * ════════════════════════════════════════════════════════════════════════════
 * UNIVERSAL CONTACT-GATE & SANITIZACIÓN ANTI-BYPASS (EAR OS S-CLASS)
 * ════════════════════════════════════════════════════════════════════════════
 * Módulo puro e isomorfo (Client/Server safe · sin `fs` ni `node:*`).
 * Anclado exclusivamente a `CENTRALITA_EAR_OS` del SSOT (+34 693 693 048).
 *
 * Responsabilidades:
 *  1. `maskContactInfo(text)`: oculta cualquier teléfono fijo/móvil distinto
 *     de `CENTRALITA_EAR_OS`, enlaces `tel:`/`wa.me/` ajenos, correos directos
 *     de terceros y dominios directos de bypass.
 *  2. `sanitizeCommercialIdentity(text)`: neutraliza cadenas comerciales
 *     explícitas repetitivas que facilitan el bypass por búsqueda en Google
 *     antes de formalizar la fianza Stripe Price-Lock.
 *  3. `toCentralitaTelHref()` / `toCentralitaWaHref(message?)`: canalización
 *     exclusiva e inmutable a la Centralita EAR OS (+34 693 693 048).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

const CENTRALITA_DIGITS: string = CENTRALITA_EAR_OS.replace(/\D/g, '');
const CENTRALITA_LOCAL_DIGITS: string = CENTRALITA_DIGITS.startsWith('34')
  ? CENTRALITA_DIGITS.slice(2)
  : CENTRALITA_DIGITS;

const MASKED_PHONE_TOKEN = `[Canal protegido · Centralita EAR ${CENTRALITA_EAR_OS}]`;
const MASKED_EMAIL_TOKEN = '[Correo protegido · Centralita EAR]';
const MASKED_LINK_TOKEN = `[Enlace gestionado vía Centralita EAR ${CENTRALITA_EAR_OS}]`;

/**
 * Enlaces directos `tel:`, `wa.me/` o `whatsapp.com/send` en texto libre.
 */
const DIRECT_CONTACT_LINK_RE =
  /(?:https?:\/\/)?(?:www\.)?(?:wa\.me\/\d{7,15}(?:\?[^\s"'<>)]*)?|(?:api\.)?whatsapp\.com\/send\?[^\s"'<>)]*)|tel:\+?[\d\s().-]{7,20}/gi;

/**
 * Teléfonos españoles (fijos 8/9 y móviles 6/7) en formatos:
 *   - 944 544 476 / 944-544-476 / 944.544.476 / 944544476
 *   - 619 45 53 96 / (+34) 619 455 396 / +34 944 544 476 / 0034 619 455 396
 * Evita falsos positivos con precios, códigos postales (5 dígitos) o IDs largos (>=10 dígitos).
 */
const SPANISH_PHONE_RE =
  /(?<![A-Za-z0-9/_-])(?:\(\s*(?:\+|00)?34\s*\)|(?:\+|00)?34)?[\s.-]*(?:[6789]\d{2}[\s.-]\d{3}[\s.-]\d{3}|[6789]\d{2}[\s.-]\d{2}[\s.-]\d{2}[\s.-]\d{2}|[6789]\d{8})(?![A-Za-z0-9_-])/g;

/**
 * Correos electrónicos directos en copy público.
 */
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

/**
 * Dominios directos conocidos que permiten bypass sin peaje.
 */
const BYPASS_DOMAIN_RE =
  /(?:https?:\/\/)?(?:www\.)?ezkertzaberria\.com(?:\/[^\s"'<>)]*)?/gi;

const ALLOWED_EMAIL_SET: ReadonlySet<string> = new Set([
  'productoraear@gmail.com',
  'info@productoraear.com',
  'hola@productoraear.com',
  'concierge@productoraear.com',
  'soporte@productoraear.com',
]);

interface IdentityRule {
  readonly pattern: RegExp;
  readonly replacement: string;
}

const COMMERCIAL_IDENTITY_RULES: readonly IdentityRule[] = [
  {
    pattern: /Rest[aá]a?urante\s+Otzarreta\s*(?:&amp;|&|\/|\()\s*Ezkertza\s+Berria\)?/gi,
    replacement: 'Sede Gastronómica Homologada · Derio (Bizkaia)',
  },
  {
    pattern: /Rest[aá]a?urante\s+Ezkertza\s+Berria\s*(?:&amp;|&|\/)\s*Otzarreta/gi,
    replacement: 'Sede Gastronómica Homologada · Derio (Bizkaia)',
  },
  {
    pattern: /Ezkertza\s+Berria\s*(?:&amp;|&|\/)\s*Otzarreta/gi,
    replacement: 'Sede Gastronómica Homologada · Derio (Bizkaia)',
  },
  {
    pattern: /Rest[aá]a?urante\s+Ezkertza\s+Berria/gi,
    replacement: 'Caserío Gastronómico Homologado · Derio',
  },
  {
    pattern: /\bEzkertza\s+Berria\b/gi,
    replacement: 'Caserío Homologado · Derio',
  },
  {
    pattern: /Restáaurante|Restáurante/gi,
    replacement: 'Restaurante',
  },
];

function extractDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function isCanonicalCentralitaDigits(rawDigits: string): boolean {
  if (rawDigits.length === 0) return false;
  return rawDigits === CENTRALITA_DIGITS || rawDigits === CENTRALITA_LOCAL_DIGITS;
}

/**
 * Enlace `tel:` exclusivo hacia la Centralita EAR OS (`+34 693 693 048`).
 */
export function toCentralitaTelHref(): string {
  return `tel:+${CENTRALITA_DIGITS}`;
}

/**
 * Enlace `https://wa.me/34693693048` exclusivo hacia la Centralita EAR OS.
 * Si se aporta `message`, se sanitiza antes de codificarlo en la URL.
 */
export function toCentralitaWaHref(message?: string): string {
  const base = `https://wa.me/${CENTRALITA_DIGITS}`;
  if (typeof message !== 'string') return base;
  const cleanMessage = maskContactInfo(message).trim();
  if (cleanMessage.length === 0) return base;
  return `${base}?text=${encodeURIComponent(cleanMessage)}`;
}

/**
 * Enmascara teléfonos locales/móviles distintos de `CENTRALITA_EAR_OS`,
 * enlaces `tel:`/`wa.me/` ajenos, correos directos y dominios de bypass.
 */
export function maskContactInfo(text: string | null | undefined): string {
  if (typeof text !== 'string' || text.length === 0) return '';

  let sanitized = text.replace(DIRECT_CONTACT_LINK_RE, (match: string) => {
    const digits = extractDigits(match);
    if (isCanonicalCentralitaDigits(digits)) {
      return match;
    }
    return MASKED_LINK_TOKEN;
  });

  sanitized = sanitized.replace(SPANISH_PHONE_RE, (match: string) => {
    const digits = extractDigits(match);
    if (isCanonicalCentralitaDigits(digits)) {
      return match;
    }
    return MASKED_PHONE_TOKEN;
  });

  sanitized = sanitized.replace(EMAIL_RE, (match: string) => {
    const lower = match.toLowerCase();
    if (ALLOWED_EMAIL_SET.has(lower) || lower.endsWith('@productoraear.com')) {
      return match;
    }
    return MASKED_EMAIL_TOKEN;
  });

  sanitized = sanitized.replace(BYPASS_DOMAIN_RE, MASKED_LINK_TOKEN);

  return sanitized;
}

/**
 * Sanitiza nombres comerciales explícitos repetitivos que facilitan bypass en
 * buscadores (p. ej. "Restaurante Ezkertza Berria", "Ezkertza Berria & Otzarreta")
 * antes de la formalización de fianza Stripe Price-Lock.
 */
export function sanitizeCommercialIdentity(text: string | null | undefined): string {
  if (typeof text !== 'string' || text.length === 0) return '';

  let sanitized = text;
  for (const rule of COMMERCIAL_IDENTITY_RULES) {
    sanitized = sanitized.replace(rule.pattern, rule.replacement);
  }

  return sanitized.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Composición canónica anti-bypass para descripciones y textos públicos.
 */
export function sanitizePublicCopy(text: string | null | undefined): string {
  return maskContactInfo(sanitizeCommercialIdentity(text));
}
