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

const SPOKEN_DIGIT_WORDS: ReadonlySet<string> = new Set([
  'cero',
  'uno',
  'una',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'nueve',
]);

const OBFUSCATED_EMAIL_RE =
  /\b[A-Za-z0-9._%+-]{2,64}\s*(?:@|\(\s*arroba\s*\)|\[\s*arroba\s*\]|\barroba\b|\(\s*at\s*\)|\[\s*at\s*\])\s*[A-Za-z0-9.-]{2,64}\s*(?:\.|\(\s*punto\s*\)|\[\s*punto\s*\]|\bpunto\b|\(\s*dot\s*\)|\[\s*dot\s*\])\s*[A-Za-z]{2,12}\b/gi;

const SOCIAL_HANDLE_RE = /(?:^|\s)@([A-Za-z0-9_.-]{3,35})\b/g;

const EXTERNAL_BYPASS_URL_RE =
  /(?:https?:\/\/|www\.)(?!(?:[a-z0-9-]+\.)*productoraear\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[^\s"'<>)]*)?/gi;

const FORBIDDEN_INTERNAL_TERMS_RE =
  /\b(?:s-class|ssot|sha-256|pending_ack|w\/pax|otzarreta|bodas\.net|zankyou|celebrents|weddingwire)\b/gi;

function maskSpokenPhoneSequences(text: string): string {
  const tokens = text.split(/(\s+|[.,;!?()[\]{}"']+)/);
  const wordIndices: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const clean = tokens[i]
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (SPOKEN_DIGIT_WORDS.has(clean) || /^[0-9]{1,3}$/.test(clean)) {
      wordIndices.push(i);
    }
  }
  if (wordIndices.length < 7) return text;

  const masked = [...tokens];
  let runStart = -1;
  let runDigitCount = 0;

  const flushRun = (endTokenIdx: number) => {
    if (runStart !== -1 && runDigitCount >= 7) {
      for (let idx = runStart; idx <= endTokenIdx; idx++) {
        masked[idx] = idx === runStart ? `[Contacto protegido · Centralita ${CENTRALITA_EAR_OS}]` : '';
      }
    }
    runStart = -1;
    runDigitCount = 0;
  };

  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    if (!raw || /^\s+$/.test(raw) || /^[.,;:-]+$/.test(raw)) continue;
    const clean = raw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const isSpoken = SPOKEN_DIGIT_WORDS.has(clean);
    const isShortNum = /^[0-9]{1,3}$/.test(clean);
    if (isSpoken || isShortNum) {
      if (runStart === -1) runStart = i;
      runDigitCount += isSpoken ? 1 : clean.length;
    } else {
      flushRun(i - 1);
    }
  }
  flushRun(tokens.length - 1);

  return masked.join('').replace(/\s{2,}/g, ' ').trim();
}

export interface SanitizeFreeTextOptions {
  /** `true` para fichas pagadas con permiso de enlaces whitelisted o contacto desbloqueado. */
  readonly allowWhitelistedLinks?: boolean;
  /** `true` para enmascarar jerga interna y portales externos. */
  readonly stripInternalTerms?: boolean;
}

/**
 * Detector y sanitizador determinista anti-fuga para descripción, FAQs y mensajes
 * de fichas gratuitas (`DIRECTORY_UNCLAIMED`): bloquea teléfonos numéricos,
 * dígitos dictados en letra, emails normales u ofuscados ("arroba"), @handles
 * y URLs externas no autorizadas.
 */
export function sanitizeFreeTextContact(
  text: string | null | undefined,
  options: SanitizeFreeTextOptions = {},
): string {
  if (typeof text !== 'string' || text.length === 0) return '';

  let sanitized = maskContactInfo(sanitizeCommercialIdentity(text));

  sanitized = sanitized.replace(OBFUSCATED_EMAIL_RE, (match: string) => {
    const lower = match.toLowerCase();
    if (lower.includes('productoraear')) return match;
    return MASKED_EMAIL_TOKEN;
  });

  sanitized = maskSpokenPhoneSequences(sanitized);

  if (!options.allowWhitelistedLinks) {
    sanitized = sanitized.replace(EXTERNAL_BYPASS_URL_RE, MASKED_LINK_TOKEN);
    sanitized = sanitized.replace(SOCIAL_HANDLE_RE, (full, handle: string) => {
      if (handle.toLowerCase().includes('productoraear')) return full;
      return ` [Canal verificado EAR OS]`;
    });
  }

  if (options.stripInternalTerms !== false) {
    sanitized = sanitized.replace(FORBIDDEN_INTERNAL_TERMS_RE, '');
  }

  return sanitized.replace(/\s{2,}/g, ' ').trim();
}
