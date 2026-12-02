/**
 * PROVIDER CONTEXT RAG ENGINE (EAR OS v13.0 S-CLASS)
 * Contexto soberano, Analizador Semántico Ponderado y Banco de Respuestas
 * Dinámicas de Alta Hostelería Vasca para el caserío insignia en Derio.
 *
 * Regla Inviolable:
 * - Proveedor único: Asador Tradicional de Gala en Derio (Txorierri, fundado en 1902).
 * - Sede exclusiva: Santo Domingo Hiribidea, 13, 48160 Derio (Bizkaia).
 * - Carta vigente: 4 Menús de Gala (145 € / 155 € / 165 € / 185 € + IVA) derivados de `OTZARRETA_WEDDING_MENUS`.
 * - Aforos oficiales: Salón acristalado interior (200 comensales), jardín exterior (350 comensales), 120 plazas de párking privado.
 */

import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import {
  OTZARRETA_ENTITY,
  OTZARRETA_SEATING_PRESET,
  OTZARRETA_WEDDING_MENUS,
  OTZARRETA_WEDDING_MENUS_CLAIM,
  OTZARRETA_VEGAN_MENU,
  OTZARRETA_COMMUNION_MENUS,
  OTZARRETA_GROUP_MENUS,
  EZKERTZA_A_LA_CARTA_SECTIONS,
  EZKERTZA_WINE_CELLAR,
  EZKERTZA_DAILY_AND_SPECIAL_MENUS,
  EZKERTZA_COMMUNION_EXTRAS_AND_RULES,
  EZKERTZA_OPENING_HOURS,
  formatOtzarretaMenuPrice,
} from '@/lib/constants/otzarreta-entity';

const CLEAN_PHONE = CENTRALITA_EAR_OS.replace(/\D/g, '');
const DEPOSIT_EUR_LABEL = DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',');
const CALENDAR_BLOCK_URL = '/calendario/catering/restaurante-otzarreta?intent=bloquear';

/** Identidad comercial institucional anti-picaresca (evita desintermediación en Google). */
export const INSTITUTIONAL_OTZARRETA_LABEL =
  'Asador Tradicional de Gala en Derio (Txorierri) - Finca Asociada a Productora EAR';

/** Etiqueta de sustitución canónica para cualquier dato de contacto directo previo a fianza. */
export const MASKED_CENTRALITA_LABEL = `Centralita Oficial EAR OS: ${CENTRALITA_EAR_OS} (Horario 24/7)`;

const SPANISH_PHONE_ANY_RE =
  /(?:(?:\+|00)?34[\s.-]?)?(?<!\d)[6789]\d{2}(?:[\s.-]?\d{2,3}){2,3}(?!\d)/g;
const PROVIDER_EMAIL_RE =
  /\b[a-z0-9._%+-]+@(?!productoraear\.com\b)[a-z0-9.-]+\.[a-z]{2,}\b/gi;
const PROVIDER_EXTERNAL_URL_RE =
  /https?:\/\/(?:www\.)?(?!productoraear\.com\b|wa\.me\/34693693048\b|www\.google\.com\/maps\b|google\.com\/maps\b|maps\.google\.com\b)[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s)]*)?/gi;

/**
 * Contact-Gate estricto en salida (§2.1):
 * Reemplaza cualquier número telefónico español de 9 dígitos (distinto de la
 * Centralita +34 693 693 048), correo electrónico externo o URL directa de
 * proveedor por `Centralita Oficial EAR OS: +34 693 693 048 (Horario 24/7)`.
 */
export function maskContactInfo(text: string): string {
  if (!text) return text;
  const phoneMasked = text.replace(SPANISH_PHONE_ANY_RE, (match) => {
    const digits = match.replace(/\D/g, '');
    const national9 = digits.length >= 9 ? digits.slice(-9) : digits;
    if (national9 === '693693048') {
      return match;
    }
    if (national9.length === 9 && /^[6789]\d{8}$/.test(national9)) {
      return MASKED_CENTRALITA_LABEL;
    }
    return match;
  });

  return phoneMasked
    .replace(PROVIDER_EMAIL_RE, MASKED_CENTRALITA_LABEL)
    .replace(PROVIDER_EXTERNAL_URL_RE, MASKED_CENTRALITA_LABEL);
}

/**
 * Filtrado anti-picaresca de nombres comerciales repetitivos en copy público (§2.2):
 * Proyecta la identidad institucional asociada al ecosistema Productora EAR.
 */
export function sanitizeCommercialIdentity(text: string): string {
  if (!text) return text;
  return text
    .replace(
      /\b(?:Caser[ií]o\s+)?Restaurante\s+(?:Jatetxea\s+)?Ezkertza\s+Berria(?:\s*&\s*Otzarreta)?\b/gi,
      INSTITUTIONAL_OTZARRETA_LABEL,
    )
    .replace(/\bEzkertza\s+Berria\s*&\s*Otzarreta\b/gi, INSTITUTIONAL_OTZARRETA_LABEL)
    .replace(/\bRestaurante\s+Otzarreta\b/gi, INSTITUTIONAL_OTZARRETA_LABEL);
}

function finalizeOtzarretaResult(result: ProviderResolutionResult): ProviderResolutionResult {
  if (!result.handled) return result;
  return {
    ...result,
    reply: maskContactInfo(sanitizeCommercialIdentity(result.reply)),
    action: result.action
      ? {
          ...result.action,
          label: maskContactInfo(sanitizeCommercialIdentity(result.action.label)),
          url: result.action.url
            ? result.action.url.replace(/wa\.me\/(?!34693693048\b)\d{9,15}/gi, `wa.me/${CLEAN_PHONE}`)
            : undefined,
        }
      : undefined,
  };
}

/**
 * Deep link de mapa de la ficha insignia.
 * Fuente única: la sede canónica declarada en la cabecera de este módulo
 * (Santo Domingo Hiribidea, 13 · 48160 Derio · Bizkaia). Cero geocodificación
 * especulativa (AF-4: la cifra/dirección sale del SSOT del proveedor).
 */
export const OTZARRETA_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent('Restaurante Ezkertza Berria, Santo Domingo Hiribidea 13, 48160 Derio, Bizkaia');

export interface ProviderKnowledgeBase {
  slug: string;
  name: string;
  propertyControl: string;
  location: string;
  territory: string;
  role: string;
  greeting: string;
  phone: string;
  capacity: {
    min: number;
    diningRoom: number;
    estateMax: number;
  };
  menus: {
    name: string;
    price: number;
    description: string;
    badge?: string;
  }[];
  culinaryHighlights: string[];
  acousticsPolicy: string;
  depositPolicy: string;
  reviewsCount: number;
}

export const OTZARRETA_KNOWLEDGE_BASE: ProviderKnowledgeBase = {
  slug: 'otzarreta',
  name: 'Restaurante Jatetxea Ezkertza Berria & Otzarreta',
  propertyControl: 'Eduardo Martínez (Dirección Gastronómica & Propiedad)',
  location: `${OTZARRETA_ENTITY.fullAddress} · Valle del Txorierri`,
  territory: 'Exclusividad Comarcal Finca Fundadora Txorierri / Gran Bilbao',
  role: `Maître Digital y Jefe de Sala de Ezkertza Berria & Otzarreta (Derio ${OTZARRETA_ENTITY.foundedYear})`,
  greeting: `Bienvenido al Caserío Restaurante Ezkertza Berria & Otzarreta en Derio (fundado en ${OTZARRETA_ENTITY.foundedYear}). Alta brasa de carbón de encina y sarmiento, ${OTZARRETA_WEDDING_MENUS.length} ${OTZARRETA_WEDDING_MENUS_CLAIM}, salón acristalado interior (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales), jardín exterior (${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax} comensales) y ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas de párking privado. ¿Qué deseas consultar?`,
  phone: CENTRALITA_EAR_OS,
  capacity: {
    min: 50,
    diningRoom: OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax,
    estateMax: OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax,
  },
  menus: OTZARRETA_WEDDING_MENUS.map((menu) => ({
    name: menu.name,
    price: menu.priceEur ?? 0,
    description: menu.note,
    badge: `${formatOtzarretaMenuPrice(menu.priceEur) ?? 'Consultar'} + IVA`,
  })),
  culinaryHighlights: [
    `Alta brasa de carbón de encina y sarmiento dirigida por Eduardo Martínez (tradición desde ${OTZARRETA_ENTITY.foundedYear})`,
    'Chuletones de 1 Kg y carnes de ganado mayor con maduración certificada',
    'Pescados salvajes del Cantábrico (rodaballo, rape, lubina, bacalao)',
    `Salón acristalado interior (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales) y jardín exterior (${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax} comensales) con 1 sola boda al día`,
    `Parking privado gratuito en el caserío con ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas`,
    'Comedores climatizados e insonorizados con sonido homologado Bose S-Class (Ley 37/2003)',
  ],
  acousticsPolicy:
    'Sonorización homologada Bose S-Class con refuerzo calibrado para discursos y banquete según Ley 37/2003 del Ruido (rango 80–85 dBA). Cero sanciones ni cortes intempestivos.',
  depositPolicy: `Bloqueo oficial de fecha con depósito Stripe garantizado de ${DEPOSIT_EUR_LABEL} € (100% deducible del presupuesto final del banquete).`,
  reviewsCount: 23,
};

export interface ProviderResolutionResult {
  handled: boolean;
  reply: string;
  action?: {
    type: 'whatsapp' | 'dossier' | 'date_picker' | 'scraper';
    label: string;
    url?: string;
  };
  shouldEscalate: boolean;
}

/* ════════════════════════════════════════════════════════════════════════════
 * ANALIZADOR SEMÁNTICO PONDERADO — ALTA HOSTELERÍA VASCA (0 `any`)
 * ════════════════════════════════════════════════════════════════════════════ */

export type OtzarretaIntentId =
  | 'picaresca_b'
  | 'telefono_bypass'
  | 'acustica_policia'
  | 'clima_aforo'
  | 'calidad_genero'
  | 'menus_comparativa'
  | 'como_llegar'
  | 'fianza_reserva'
  | 'hospitalidad_general';

export interface OtzarretaIntentScore {
  readonly intent: OtzarretaIntentId;
  readonly score: number;
  readonly matchedSignals: readonly string[];
}

type OtzarretaMenuSubFocus =
  | 'comparativa_asador_soberano'
  | 'celiacos_alergenos'
  | 'comuniones'
  | 'grupos'
  | 'carta_diaria'
  | 'bodega'
  | 'carta_platos'
  | 'asador_single'
  | 'ezkertza_single'
  | 'catalogo_gala';

type OtzarretaClimaSubFocus =
  | 'lluvia_diluvio'
  | 'exclusividad_solape'
  | 'seating_mesas'
  | 'autobuses_parking'
  | 'aforo_espacios';

type OtzarretaHospitalitySubFocus =
  | 'horarios_instalaciones'
  | 'barra_libre_recena'
  | 'saludo_abierto';

interface OtzarretaExtractedContext {
  readonly rawQuery: string;
  readonly normalized: string;
  readonly tokens: readonly string[];
  readonly guestCount: number | null;
  readonly lateHourLabel: string | null;
  readonly mentionsCeliacOrVegan: boolean;
  readonly mentionsParkingOrCars: boolean;
  readonly mentionsRainOrStorm: boolean;
  readonly mentionsFinePrintOrLoss: boolean;
  readonly menuSubFocus: OtzarretaMenuSubFocus;
  readonly climaSubFocus: OtzarretaClimaSubFocus;
  readonly hospitalitySubFocus: OtzarretaHospitalitySubFocus;
  readonly primarySeed: number;
  readonly secondarySeed: number;
}

interface WeightedSignalRule {
  readonly id: string;
  readonly weight: number;
  readonly pattern: RegExp;
}

interface FuzzySignalRule {
  readonly id: string;
  readonly weight: number;
  readonly stems: readonly string[];
  readonly maxDistance: 1 | 2;
}

interface IntentRuleSet {
  readonly intent: OtzarretaIntentId;
  readonly rules: readonly WeightedSignalRule[];
  readonly fuzzyRules?: readonly FuzzySignalRule[];
}

const INTENT_TIE_PRIORITY: Readonly<Record<OtzarretaIntentId, number>> = {
  picaresca_b: 90,
  telefono_bypass: 85,
  acustica_policia: 80,
  como_llegar: 75,
  clima_aforo: 70,
  calidad_genero: 65,
  menus_comparativa: 60,
  fianza_reserva: 55,
  hospitalidad_general: 10,
};

/**
 * Normaliza entrada coloquial eliminando tildes, puntuación ruidosa y letras
 * repetidas de énfasis ("diluuubia" -> "dilubia", "kiero" preservado para señales).
 */
function normalizeOtzarretaText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(.)\1{2,}/g, '$1')
    .replace(/[¿?¡!;()[\]{}"'«»]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeNormalized(normalized: string): readonly string[] {
  return normalized
    .split(/[^a-z0-9:]+/)
    .filter((token) => token.length > 0);
}

/** Distancia de Levenshtein acotada para tolerancia real a erratas coloquiales. */
function boundedLevenshtein(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const prev: number[] = Array.from({ length: lenB + 1 }, (_, i) => i);
  const curr: number[] = new Array<number>(lenB + 1).fill(0);

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const charA = a.charCodeAt(i - 1);
    for (let j = 1; j <= lenB; j++) {
      const cost = charA === b.charCodeAt(j - 1) ? 0 : 1;
      const deletion = prev[j] + 1;
      const insertion = curr[j - 1] + 1;
      const substitution = prev[j - 1] + cost;
      const best = Math.min(deletion, insertion, substitution);
      curr[j] = best;
      if (best < rowMin) rowMin = best;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= lenB; j++) {
      prev[j] = curr[j];
    }
  }

  return prev[lenB];
}

function hasFuzzyTokenMatch(
  tokens: readonly string[],
  stems: readonly string[],
  maxDistance: 1 | 2,
): boolean {
  for (const token of tokens) {
    if (token.length < 5) continue;
    for (const stem of stems) {
      if (Math.abs(token.length - stem.length) > maxDistance) continue;
      if (boundedLevenshtein(token, stem, maxDistance) <= maxDistance) {
        return true;
      }
    }
  }
  return false;
}

/** Hash determinista FNV-1a 32-bit para selección estable y rica de variantes. */
function fnv1aHash(text: string, seedOffset: number): number {
  let hash = (2166136261 ^ seedOffset) >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

function pickVariant<T>(items: readonly T[], seed: number): T {
  return items[seed % items.length];
}

/** Extrae el número de invitados evitando confundirlo con precios, años, plazas o horas. */
function extractGuestCount(normalized: string): number | null {
  const forbiddenNumbers = new Set<number>([100, 145, 155, 165, 185, 1902, 2025, 2026, 2027]);

  const nounAfterPatterns: readonly RegExp[] = [
    /\b(\d{2,3})\s*(?:pax|invitad\w*|personas?|comensales?|tios?|tias?|adultos?|amigos?|familiares?|cubiertos?)\b/i,
    /\b(?:para|pa|unos|unas|somos|seremos|metes\s+a|metemos\s+a|meter\s+a|caben|boda\s+de|evento\s+de|celebracion\s+de)\s+(?:unos\s+|unas\s+)?(\d{2,3})\b(?!\s*(?:€|eur|euros|plazas?|db|horas?|h\b|km|anos?|años?))/i,
  ];

  for (const pattern of nounAfterPatterns) {
    const match = pattern.exec(normalized);
    if (!match) continue;
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isNaN(parsed) || parsed < 15 || parsed > 500) continue;
    if (forbiddenNumbers.has(parsed) && !/\b(?:pax|invitad\w*|personas?|comensales?|tios?)\b/i.test(match[0])) {
      continue;
    }
    return parsed;
  }

  return null;
}

function extractLateHourLabel(normalized: string): string | null {
  if (/\b0?6:00\b|\b6\s+de\s+la\s+manana\b|\blas\s+6\b/.test(normalized)) {
    return 'las 06:00 de la madrugada';
  }
  if (/\b0?5:00\b|\b5\s+de\s+la\s+manana\b|\blas\s+5\b/.test(normalized)) {
    return 'las 05:00 de la madrugada';
  }
  if (/\b0?4:00\b|\b4\s+de\s+la\s+manana\b|\blas\s+4\b/.test(normalized)) {
    return 'las 04:00 de la madrugada';
  }
  if (/\b0?3:00\b|\b3\s+de\s+la\s+manana\b|\blas\s+3\b/.test(normalized)) {
    return 'las 03:00 de la madrugada';
  }
  if (/\ba\s+las\s+12\b|\bmedianoche\b|\b00:00\b/.test(normalized)) {
    return 'medianoche';
  }
  return null;
}

const OTZARRETA_INTENT_RULES: readonly IntentRuleSet[] = [
  {
    intent: 'picaresca_b',
    rules: [
      { id: 'sin_iva', weight: 58, pattern: /\bsin\s+iva\b/ },
      { id: 'en_b', weight: 58, pattern: /\b(?:en\s+b|boda\s+en\s+b|pag\w*\s+en\s+b)\b/ },
      { id: 'en_negro', weight: 58, pattern: /\b(?:en\s+negro|dinero\s+negro|bajo\s+mano|de\s+estrangis|de\s+estranjis)\b/ },
      { id: 'sin_factura', weight: 55, pattern: /\b(?:sin\s+factura|quitar\s+el\s+iva|quitais\s+el\s+iva|sin\s+declarar)\b/ },
      { id: 'en_mano', weight: 36, pattern: /\ben\s+mano\b/ },
      { id: 'arreglamos', weight: 32, pattern: /\b(?:arregl\w+|arrelg\w+)\b/ },
      { id: 'rebaja_regateo', weight: 28, pattern: /\b(?:rebaja\w*|descuento\w*|regate\w*|hacer\s+precio)\b/ },
      { id: 'efectivo', weight: 24, pattern: /\b(?:efectivo|metalico|billetes)\b/ },
      { id: 'pa_tios', weight: 22, pattern: /\bpa\s+\d{2,3}\s+tios?\b|\bkiero\b/ },
    ],
    fuzzyRules: [
      { id: 'fuzzy_arreglamos', weight: 28, stems: ['arreglamos', 'estrangis', 'descuento'], maxDistance: 1 },
    ],
  },
  {
    intent: 'telefono_bypass',
    rules: [
      {
        id: 'movil_eduardo',
        weight: 65,
        pattern: /\b(?:movil|telefono|numero|whatsapp|tfno|tlf)\s+(?:personal|directo|de\s+eduardo|del\s+restaurante|del\s+dueno|suyo)\b/,
      },
      {
        id: 'contacto_directo',
        weight: 56,
        pattern: /\b(?:contacto\s+directo|hablar\s+directo|hablar\s+directamente|llamar\s+directo|llamarle\s+directo|sin\s+intermediarios)\b/,
      },
      {
        id: 'dame_numero',
        weight: 56,
        pattern: /\b(?:dame\s+(?:su|el)\s+(?:telefono|movil|numero|contacto)|fijo\s+del\s+restaurante|whatsapp\s+de\s+eduardo)\b/,
      },
      { id: 'llamarle', weight: 38, pattern: /\b(?:llamarle|llamar\s+a\s+eduardo|hablar\s+con\s+eduardo)\b/ },
      { id: 'eduardo_con_tel', weight: 28, pattern: /\beduardo\b.*\b(?:movil|telefono|numero|llamar|directo|whatsapp)\b|\b(?:movil|telefono|numero|llamar|directo|whatsapp)\b.*\beduardo\b/ },
    ],
  },
  {
    intent: 'acustica_policia',
    rules: [
      { id: 'ertzaintza_erchaina', weight: 62, pattern: /\b(?:erchaina\w*|ertzain\w*|policia\w*|municipales)\b/ },
      { id: 'multas_denuncia', weight: 52, pattern: /\b(?:multa\w*|denuncia\w*|sancion\w*|corte\s+policial)\b/ },
      { id: 'ley_decibelios', weight: 52, pattern: /\b(?:ley\s*37|decibelio\w*|sonometr\w*|acustic\w*)\b/ },
      { id: 'hora_tardia', weight: 42, pattern: /\b(?:06:00|a\s+las\s+12|4\s+de\s+la\s+manana|5\s+de\s+la\s+manana|6\s+de\s+la\s+manana|todo\s+volumen|musica\s+canera)\b/ },
      { id: 'ruido_vecinos', weight: 40, pattern: /\b(?:ruido\w*|vecin\w*|volumen|fiesta\s+fuerte)\b/ },
      { id: 'dj_musica', weight: 22, pattern: /\b(?:dj|djs|musica|sonido|bose|discoteca)\b/ },
      { id: 'barra_libre_acustica', weight: 12, pattern: /\b(?:barra\s+libre|madrugada|fiesta)\b/ },
    ],
    fuzzyRules: [
      { id: 'fuzzy_ertzaintza', weight: 50, stems: ['ertzaintza', 'erchaina', 'decibelios'], maxDistance: 1 },
    ],
  },
  {
    intent: 'como_llegar',
    rules: [
      { id: 'como_llegar', weight: 68, pattern: /\b(?:como\s+llegar|como\s+llego|como\s+ir|indicaciones)\b/ },
      { id: 'donde_esta', weight: 56, pattern: /\b(?:donde\s+esta\w*|ubicacion|direccion|mapa|gps|coordenadas|ruta)\b/ },
      { id: 'acceso_llegar', weight: 34, pattern: /\b(?:llegar|llego|acceso|accesos)\b/ },
      { id: 'derio_aeropuerto', weight: 22, pattern: /\b(?:derio|aeropuerto|loiu|txorierri|santo\s+domingo)\b/ },
      { id: 'bilbao_parking_ctx', weight: 10, pattern: /\b(?:bilbao|parking)\b/ },
    ],
    fuzzyRules: [
      { id: 'fuzzy_ubicacion', weight: 42, stems: ['ubicacion', 'direccion', 'aeropuerto'], maxDistance: 1 },
    ],
  },
  {
    intent: 'clima_aforo',
    rules: [
      { id: 'lluvia_diluvio', weight: 62, pattern: /\b(?:lluvi\w*|lluev\w*|diluv\w*|dilub\w*|chaparr\w*|tormenta\w*|se\s+moja\w*|mal\s+tiempo|plan\s*b)\b/ },
      { id: 'aforo_capacidad', weight: 56, pattern: /\b(?:aforo|capacidad|cuantas\s+personas|cuantos\s+invitados|donde\s+metemos|donde\s+metes)\b/ },
      { id: 'carpa_espacio', weight: 40, pattern: /\b(?:carpa\w*|salon\s+acristalado|jardin\s+exterior|espacio\w*|comedor\w*)\b/ },
      { id: 'exclusividad_solape', weight: 54, pattern: /\b(?:otra\s+boda|solap\w*|comiendo\s+al\s+lado|compartid\w*|una\s+sola\s+boda|1\s+boda|boda\s+unica)\b/ },
      { id: 'seating_mesas', weight: 58, pattern: /\b(?:seating|plano\s+de\s+mesas|se\s+me\s+caen|descomponer|mesas)\b/ },
      { id: 'autobuses_parking', weight: 46, pattern: /\b(?:autobus\w*|arcen\w*|aparcamiento|coches)\b/ },
      { id: 'parking_aforo', weight: 18, pattern: /\b(?:parking|salon|jardin|interior|exterior|exclusiv\w*)\b/ },
      { id: 'gran_aforo_num', weight: 24, pattern: /\b(?:200|220|240|250|280|300|350)\b/ },
    ],
    fuzzyRules: [
      { id: 'fuzzy_clima', weight: 48, stems: ['diluvia', 'diluvio', 'chaparron', 'tormenta', 'aparcamiento'], maxDistance: 1 },
    ],
  },
  {
    intent: 'calidad_genero',
    rules: [
      { id: 'sospecha_frescura', weight: 62, pattern: /\b(?:piscifactor\w*|congela\w*|precocina\w*|recalenta\w*|mala\s+calidad|genero\s+bueno|buen\s+genero)\b/ },
      { id: 'parrilla_sarmiento', weight: 54, pattern: /\b(?:parrilla\w*|sarmiento|encina|carbon\s+de\s+encina|brasa\s+vista|horno\s+de\s+regeneracion)\b/ },
      { id: 'producto_noble', weight: 34, pattern: /\b(?:rodaballo|rodavallo|chuleton\w*|chuleta\w*|bogavante|pescado\s+salvaje|pescado\s+fresco|carne\s+fria|carne\s+cocida)\b/ },
      { id: 'brasa_calidad', weight: 24, pattern: /\b(?:brasa\w*|pescado\w*|marisco\w*|fresco\w*|calidad|salvaje|punto\s+de\s+la\s+carne)\b/ },
    ],
    fuzzyRules: [
      { id: 'fuzzy_genero', weight: 48, stems: ['rodaballo', 'congelado', 'piscifactoria', 'chuleton', 'sarmiento', 'precocinado'], maxDistance: 1 },
    ],
  },
  {
    intent: 'menus_comparativa',
    rules: [
      { id: 'soberano_185', weight: 52, pattern: /\b(?:soberano|185)\b/ },
      { id: 'asador_155', weight: 42, pattern: /\b(?:menu\s+asador|asador\s+de\s+155|asador\s+155|155)\b/ },
      { id: 'otros_precios_gala', weight: 42, pattern: /\b(?:145|165|menu\s+tradicion|menu\s+ezkertza)\b/ },
      { id: 'celiacos_alergenos', weight: 56, pattern: /\b(?:celiac\w*|sin\s+gluten|gluten|vegan\w*|vegetarian\w*|alerg\w*|intoleranci\w*|suplemento|recargo)\b/ },
      { id: 'comuniones', weight: 58, pattern: /\b(?:comunion\w*|gorbea|unbe|serantes|akarlanda|hinchable|mago|payaso|fuente\s+de\s+chocolate)\b/ },
      { id: 'menus_grupos', weight: 56, pattern: /\b(?:menus?\s+de\s+grupos?|comida\s+de\s+empresa|cena\s+de\s+empresa|cuadrilla)\b/ },
      { id: 'menus_diarios', weight: 54, pattern: /\b(?:degustacion|29,90|ejecutivo|fin\s+de\s+semana|menu\s+chuleton|menu\s+del\s+dia)\b/ },
      { id: 'bodega_vinos', weight: 54, pattern: /\b(?:bodega|vinos?|rioja|ribera|txakoli|albarino|champagne|cava|vega\s+sicilia|muga|remelluri)\b/ },
      { id: 'carta_platos', weight: 48, pattern: /\b(?:nuestra\s+carta|carta\s+virtual|kokotxa\w*|bacalao|begi\s+haundi|solomillo|entrecot|rabo\s+de\s+buey|cochinillo|pantxineta|torrija|mamia|cuajada|sopa\s+de\s+pescado|pochas|zamburina\w*|txangurro|paella|arroz\s+caldoso)\b/ },
      { id: 'menu_precio_comparativa', weight: 32, pattern: /\b(?:menus?|diferencia|compar\w*|precio\w*|carta|cubierto|cuanto\s+(?:cuesta|vale|sale)|merece\s+mas\s+la\s+pena)\b/ },
      { id: 'asador_general', weight: 20, pattern: /\b(?:asador|ezkertza|tradicion|gala|plato\w*)\b/ },
    ],
    fuzzyRules: [
      { id: 'fuzzy_menus', weight: 38, stems: ['celiacos', 'soberano', 'alergenos', 'comunion', 'degustacion'], maxDistance: 1 },
    ],
  },
  {
    intent: 'fianza_reserva',
    rules: [
      { id: 'fianza_deposito', weight: 60, pattern: /\b(?:fianza|deposito|price[\s-]*lock|stripe|senal)\b/ },
      { id: 'bloquear_fecha', weight: 56, pattern: /\b(?:bloquear\s+(?:la\s+)?fecha|bloquear\s+dia|bloquear|visita\s+tecnica)\b/ },
      { id: 'letra_pequena', weight: 46, pattern: /\b(?:fondo\s+perdido|letra\s+pequena|se\s+pierde|hay\s+truco|deducible)\b/ },
      { id: 'reserva_disponib', weight: 34, pattern: /\b(?:reservar|reserva\w*|disponibil\w*|fecha\s+libre|concertar\s+cita|visita)\b/ },
      { id: 'importe_100', weight: 28, pattern: /\b100(?:,00)?\s*(?:€|eur|euros)\b/ },
    ],
    fuzzyRules: [
      { id: 'fuzzy_reserva', weight: 40, stems: ['deposito', 'bloquear', 'disponibilidad'], maxDistance: 1 },
    ],
  },
  {
    intent: 'hospitalidad_general',
    rules: [
      {
        id: 'horarios_instalaciones',
        weight: 56,
        pattern: /\b(?:horario\w*|abierto|abris|mascota\w*|perro\w*|chill\s*out|desayunar|columpio\w*|trona\w*|cambiador\w*|ascensor|diversidad\s+funcional|silla\s+de\s+ruedas|wi-?fi|transporte\s+publico|24\s+horas)\b/,
      },
      {
        id: 'recena_barra_libre',
        weight: 52,
        pattern: /\b(?:recena|cuantas\s+horas\s+de\s+barra|marcas\s+de\s+barra|garrafon)\b/,
      },
      {
        id: 'saludo_cortesia',
        weight: 18,
        pattern: /\b(?:hola|buenas|kaixo|egun\s+on|arratsalde\s+on|gabon|que\s+tal|oye|perdona|disculpa|info|informacion)\b/,
      },
    ],
  },
];

function detectMenuSubFocus(normalized: string): OtzarretaMenuSubFocus {
  const mentionsAsador = /\b(?:asador|155)\b/.test(normalized);
  const mentionsSoberano = /\b(?:soberano|185)\b/.test(normalized);
  const mentionsComparison = /\b(?:diferencia|compar\w*|vs|merece\s+mas|cual\s+conviene|entre\s+el)\b/.test(normalized);

  if (mentionsSoberano && (mentionsAsador || mentionsComparison)) {
    return 'comparativa_asador_soberano';
  }
  if (mentionsSoberano) {
    return 'comparativa_asador_soberano';
  }
  if (mentionsAsador && mentionsComparison) {
    return 'comparativa_asador_soberano';
  }
  if (/\b(?:celiac\w*|sin\s+gluten|gluten|vegan\w*|vegetarian\w*|alerg\w*|intoleranci\w*|suplemento|recargo)\b/.test(normalized)) {
    return 'celiacos_alergenos';
  }
  if (/\b(?:comunion\w*|gorbea|unbe|serantes|akarlanda|hinchable|mago|payaso|fuente\s+de\s+chocolate)\b/.test(normalized)) {
    return 'comuniones';
  }
  if (/\b(?:menus?\s+de\s+grupos?|comida\s+de\s+empresa|cena\s+de\s+empresa|cuadrilla)\b/.test(normalized)) {
    return 'grupos';
  }
  if (/\b(?:degustacion|29,90|ejecutivo|fin\s+de\s+semana|menu\s+chuleton|menu\s+del\s+dia)\b/.test(normalized)) {
    return 'carta_diaria';
  }
  if (/\b(?:bodega|vinos?|rioja|ribera|txakoli|albarino|champagne|cava|vega\s+sicilia|muga|remelluri)\b/.test(normalized)) {
    return 'bodega';
  }
  if (
    /\b(?:nuestra\s+carta|carta\s+virtual|entrante|kokotxa\w*|bacalao|begi\s+haundi|solomillo|entrecot|rabo\s+de\s+buey|cochinillo|pantxineta|torrija|mamia|cuajada|sopa\s+de\s+pescado|pochas|zamburina\w*|txangurro|paella|arroz\s+caldoso)\b/.test(
      normalized,
    )
  ) {
    return 'carta_platos';
  }
  if (mentionsAsador && !/\b(?:145|165|185|menus?\s+de\s+celebracion|a\s+partir\s+de)\b/.test(normalized)) {
    return 'asador_single';
  }
  if (/\b(?:165|menu\s+ezkertza)\b/.test(normalized) && !/\b(?:145|155|185|menus?\s+de\s+celebracion)\b/.test(normalized)) {
    return 'ezkertza_single';
  }
  return 'catalogo_gala';
}

function detectClimaSubFocus(normalized: string): OtzarretaClimaSubFocus {
  if (/\b(?:lluvi\w*|lluev\w*|diluv\w*|dilub\w*|chaparr\w*|tormenta\w*|se\s+moja\w*|mal\s+tiempo|plan\s*b)\b/.test(normalized)) {
    return 'lluvia_diluvio';
  }
  if (/\b(?:otra\s+boda|solap\w*|comiendo\s+al\s+lado|compartid\w*|boda\s+unica|una\s+sola\s+boda)\b/.test(normalized)) {
    return 'exclusividad_solape';
  }
  if (/\b(?:seating|plano\s+de\s+mesas|se\s+me\s+caen|descomponer)\b/.test(normalized)) {
    return 'seating_mesas';
  }
  if (/\b(?:autobus\w*|arcen\w*)\b/.test(normalized)) {
    return 'autobuses_parking';
  }
  return 'aforo_espacios';
}

function detectHospitalitySubFocus(normalized: string): OtzarretaHospitalitySubFocus {
  if (
    /\b(?:horario\w*|abierto|abris|mascota\w*|perro\w*|chill\s*out|desayunar|columpio\w*|trona\w*|cambiador\w*|ascensor|diversidad\s+funcional|silla\s+de\s+ruedas|wi-?fi|transporte\s+publico|24\s+horas)\b/.test(
      normalized,
    )
  ) {
    return 'horarios_instalaciones';
  }
  if (/\b(?:recena|barra\s+libre|cuantas\s+horas|garrafon)\b/.test(normalized)) {
    return 'barra_libre_recena';
  }
  return 'saludo_abierto';
}

function extractOtzarretaContext(rawQuery: string): OtzarretaExtractedContext {
  const normalized = normalizeOtzarretaText(rawQuery);
  const tokens = tokenizeNormalized(normalized);
  const guestCount = extractGuestCount(normalized);
  const lateHourLabel = extractLateHourLabel(normalized);

  return {
    rawQuery,
    normalized,
    tokens,
    guestCount,
    lateHourLabel,
    mentionsCeliacOrVegan: /\b(?:celiac\w*|sin\s+gluten|gluten|vegan\w*|vegetarian\w*|alerg\w*|intoleranci\w*)\b/.test(
      normalized,
    ),
    mentionsParkingOrCars: /\b(?:parking|aparcamiento|coche\w*|vehiculo\w*|aparcar|autobus\w*)\b/.test(normalized),
    mentionsRainOrStorm: /\b(?:lluvi\w*|lluev\w*|diluv\w*|dilub\w*|chaparr\w*|tormenta\w*|se\s+moja\w*|mal\s+tiempo|plan\s*b)\b/.test(
      normalized,
    ),
    mentionsFinePrintOrLoss: /\b(?:pierde|fondo\s+perdido|letra\s+pequena|truco|prueba\s+de\s+menu|devol\w*|reembols\w*)\b/.test(
      normalized,
    ),
    menuSubFocus: detectMenuSubFocus(normalized),
    climaSubFocus: detectClimaSubFocus(normalized),
    hospitalitySubFocus: detectHospitalitySubFocus(normalized),
    primarySeed: fnv1aHash(`${normalized}|${tokens.length}`, 17),
    secondarySeed: fnv1aHash(`${tokens.slice().reverse().join('_')}|${normalized.length}`, 97),
  };
}

/**
 * Puntúa las 9 intenciones de Otzarreta mediante ponderación léxica + tolerancia
 * ortográfica (Levenshtein acotado), ordenando de mayor a menor afinidad.
 */
export function scoreOtzarretaIntents(rawQuery: string): readonly OtzarretaIntentScore[] {
  const normalized = normalizeOtzarretaText(rawQuery);
  const tokens = tokenizeNormalized(normalized);

  const scores: OtzarretaIntentScore[] = OTZARRETA_INTENT_RULES.map((ruleSet) => {
    let score = 0;
    const matchedSignals: string[] = [];

    for (const rule of ruleSet.rules) {
      if (rule.pattern.test(normalized)) {
        score += rule.weight;
        matchedSignals.push(rule.id);
      }
    }

    if (ruleSet.fuzzyRules) {
      for (const fuzzy of ruleSet.fuzzyRules) {
        if (hasFuzzyTokenMatch(tokens, fuzzy.stems, fuzzy.maxDistance)) {
          // Evita inflar en exceso si ya coincidió una regla exacta fuerte del mismo grupo
          const appliedWeight = score > 0 ? Math.round(fuzzy.weight * 0.45) : fuzzy.weight;
          score += appliedWeight;
          matchedSignals.push(fuzzy.id);
        }
      }
    }

    return {
      intent: ruleSet.intent,
      score,
      matchedSignals,
    };
  });

  return scores.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return INTENT_TIE_PRIORITY[b.intent] - INTENT_TIE_PRIORITY[a.intent];
  });
}

/* ════════════════════════════════════════════════════════════════════════════
 * BANCO DE RESPUESTAS DINÁMICAS — JEFE DE SALA VASCO (30 AÑOS DE OFICIO)
 * ════════════════════════════════════════════════════════════════════════════ */

function buildPicarescaReply(ctx: OtzarretaExtractedContext): ProviderResolutionResult {
  const guestMention = ctx.guestCount
    ? `Para un grupo de ${ctx.guestCount} comensales`
    : 'Para cualquier banquete o celebración que organizamos en esta casa';
  const guestClause = ctx.guestCount
    ? `ya sea para esos ${ctx.guestCount} invitados`
    : 'sea cual sea el tamaño de vuestra mesa';

  const closings: readonly string[] = [
    `Si queréis un presupuesto oficial, claro y sin letra pequeña, os atendemos al instante en ${MASKED_CENTRALITA_LABEL}.`,
    `Para preparar vuestra propuesta oficial ajustada al céntimo y con total respaldo jurídico, escribidnos o llamad a ${MASKED_CENTRALITA_LABEL}.`,
    `Podéis solicitarnos presupuesto cerrado con factura oficial y elegir menú a medida a través de ${MASKED_CENTRALITA_LABEL}.`,
  ];

  const variants: readonly string[] = [
    `${guestMention}, prefiero serle tan franco como lo somos ante el fuego desde ${OTZARRETA_ENTITY.foundedYear}: en el ${INSTITUTIONAL_OTZARRETA_LABEL} no trabajamos en B ni sin IVA bajo ningún concepto. Cada celebración sale al 100% legal, respaldada por contrato mercantil, factura oficial, trazabilidad bancaria y nuestra póliza de Responsabilidad Civil. Si buscáis ajustar el presupuesto con criterio, contamos con menús de grupo desde 40,00 € y nuestra carta de menús de gala oficiales desde 145,00 € hasta 185,00 € + IVA. ${pickVariant(closings, ctx.secondarySeed)}`,
    `Le agradezco la sinceridad, pero en el ${INSTITUTIONAL_OTZARRETA_LABEL} cuidamos tanto el género de la parrilla como la seriedad de la casa: rechazamos cualquier pago en mano sin declarar o sin IVA. Todo servicio se firma con contrato mercantil 100% legal y factura oficial, porque es lo único que blinda vuestra fecha y vuestra tranquilidad ${guestClause}. Trabajamos con tarifas transparentes: menús de grupo desde 40,00 € y menús de gala oficiales de 145,00 € a 185,00 € + IVA. ${pickVariant(closings, ctx.secondarySeed)}`,
    `Después de tantos años al frente de la sala en Derio le digo con total cercanía que en el ${INSTITUTIONAL_OTZARRETA_LABEL} jamás hacemos arreglos en B ni quitamos el IVA. Operamos al 100% legal mediante contrato mercantil, seguro de Responsabilidad Civil y facturación oficial desde el primer cubierto. ${guestMention}, podemos orientaros con transparencia entre los menús de grupo desde 40,00 € y nuestros menús de gala oficiales entre 145,00 € y 185,00 € + IVA. ${pickVariant(closings, ctx.secondarySeed)}`,
  ];

  return {
    handled: true,
    reply: pickVariant(variants, ctx.primarySeed),
    action: {
      type: 'date_picker',
      label: `Solicitar presupuesto oficial · Depósito ${DEPOSITO_STRIPE_EUR} €`,
      url: CALENDAR_BLOCK_URL,
    },
    shouldEscalate: false,
  };
}

function buildTelefonoBypassReply(ctx: OtzarretaExtractedContext): ProviderResolutionResult {
  const closings: readonly string[] = [
    `Así ningún detalle se queda sin respuesta y vuestra fecha queda protegida al instante.`,
    `De este modo cuidamos tanto el servicio de hoy en el comedor como la atención impecable a vuestra futura celebración.`,
    `Todo queda coordinado con la propiedad desde el primer minuto y con plena garantía por escrito.`,
  ];

  const variants: readonly string[] = [
    `Entiendo perfectamente que apetezca tratarlo de tú a tú, pero Eduardo Martínez y el equipo de sala pasan la jornada al pie de la parrilla y atendiendo personalmente cada servicio del caserío. Para que tengáis respuesta inmediata sin esperas entre fogones, toda la agenda, visitas técnicas y reservas del ${INSTITUTIONAL_OTZARRETA_LABEL} se canalizan a través de la ${MASKED_CENTRALITA_LABEL}, con bloqueo oficial mediante depósito Price-Lock de ${DEPOSIT_EUR_LABEL} € en Stripe con sello SHA-256 (100% deducible del banquete). ${pickVariant(closings, ctx.secondarySeed)}`,
    `En nuestra casa Eduardo Martínez supervisa personalmente la parrilla de encina y el ritmo de la sala, por lo que no atiende un móvil personal durante el servicio para no descuidar ni un solo plato. Todas las citas de visita técnica, presupuestos y consultas del ${INSTITUTIONAL_OTZARRETA_LABEL} están centralizadas en la ${MASKED_CENTRALITA_LABEL}; y si ya tenéis fecha en mente, podéis reservarla al segundo con el depósito Price-Lock de ${DEPOSIT_EUR_LABEL} € en Stripe con sello SHA-256, íntegramente deducible de la liquidación final. ${pickVariant(closings, ctx.secondarySeed)}`,
    `Con mucho gusto os pondremos cara en la visita técnica al caserío en Derio, pero mientras Eduardo Martínez y la brigada están volcados en la parrilla y la sala, las reservas y solicitudes del ${INSTITUTIONAL_OTZARRETA_LABEL} se atienden con prioridad desde la ${MASKED_CENTRALITA_LABEL}. Desde ahí coordinamos vuestra visita y el bloqueo de fecha con depósito Price-Lock de ${DEPOSIT_EUR_LABEL} € en Stripe sellado con SHA-256 (100% descontado del banquete). ${pickVariant(closings, ctx.secondarySeed)}`,
  ];

  return {
    handled: true,
    reply: pickVariant(variants, ctx.primarySeed),
    action: {
      type: 'date_picker',
      label: `Bloquear fecha con depósito Price-Lock de ${DEPOSITO_STRIPE_EUR} €`,
      url: CALENDAR_BLOCK_URL,
    },
    shouldEscalate: false,
  };
}

function buildAcusticaPoliciaReply(ctx: OtzarretaExtractedContext): ProviderResolutionResult {
  const salonCap = OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax;
  const hourRef = ctx.lateHourLabel
    ? `incluso si alargáis la pista hasta ${ctx.lateHourLabel}`
    : 'incluso cuando la fiesta se prolonga de madrugada';

  const closings: readonly string[] = [
    `Si deseáis revisar horarios de DJ y barra libre para vuestra fecha, os orientamos en ${MASKED_CENTRALITA_LABEL}.`,
    `De este modo la música se vive con pegada dentro y con serenidad absoluta hacia el exterior.`,
    `Podéis coordinar la producción técnica de vuestro baile nocturno directamente desde ${MASKED_CENTRALITA_LABEL}.`,
  ];

  const variants: readonly string[] = [
    `Podéis celebrar la fiesta con absoluta tranquilidad: en el ${INSTITUTIONAL_OTZARRETA_LABEL} llevamos décadas evitando cualquier corte policial o multa nocturna. Disfrutamos el jardín exterior para la ceremonia civil y el cóctel, y cuando llega la hora del baile y la barra libre pasamos a nuestro salón interior acristalado e insonorizado (${salonCap} comensales), trabajando bajo protocolo preventivo de la Ley 37/2003 del Ruido (< 75 dB SPL de confort acústico). Así vivís el baile completo ${hourRef} sin sobresaltos ni quejas en el entorno. ${pickVariant(closings, ctx.secondarySeed)}`,
    `En nuestra casa la música se disfruta de principio a fin y jamás permitimos que una sanción o una visita municipal estropee una boda. Reservamos los jardines exteriores para la ceremonia y el cóctel, mientras que el baile nocturno con DJ y barra libre se traslada al salón interior insonorizado (${salonCap} comensales), calibrado bajo la Ley 37/2003 del Ruido (< 75 dB SPL de confort acústico). Esa transición os garantiza pista encendida ${hourRef} con cero multas y total respeto al valle. ${pickVariant(closings, ctx.secondarySeed)}`,
    `Sabemos que el baile es el broche de la noche y lo tenemos resuelto de raíz en el ${INSTITUTIONAL_OTZARRETA_LABEL}: el cóctel luce al aire libre en la campa, y la sesión de DJ junto con el baile se celebra dentro de nuestro salón interior acristalado e insonorizado (hasta ${salonCap} comensales), con monitorización acústica preventiva conforme a la Ley 37/2003 del Ruido (< 75 dB SPL). Así bailáis sin cortes ni multas ${hourRef}. ${pickVariant(closings, ctx.secondarySeed)}`,
  ];

  return {
    handled: true,
    reply: pickVariant(variants, ctx.primarySeed),
    action: {
      type: 'date_picker',
      label: `Bloquear fecha con depósito Price-Lock de ${DEPOSITO_STRIPE_EUR} €`,
      url: CALENDAR_BLOCK_URL,
    },
    shouldEscalate: false,
  };
}

function buildClimaAforoReply(ctx: OtzarretaExtractedContext): ProviderResolutionResult {
  const interiorCap = OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax;
  const exteriorCap = OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax;
  const parking = OTZARRETA_SEATING_PRESET.parkingSpaces;

  if (ctx.climaSubFocus === 'exclusividad_solape') {
    const variants: readonly string[] = [
      `Rotundamente no: en el ${INSTITUTIONAL_OTZARRETA_LABEL} regimos cada celebración bajo la cláusula de Boda Única en Exclusiva. Toda la finca, los jardines, el salón interior acristalado (${interiorCap} comensales), el área exterior (hasta ${exteriorCap} invitados) y las ${parking} plazas de párking privado quedan reservados íntegramente para vosotros durante toda la jornada, sin solapar jamás dos bodas ni mezclar comensales ajenos.`,
      `Cuando reserváis fecha en nuestra casa de Derio, el caserío es solo vuestro de la mañana a la noche. Jamás doblamos servicios ni compartimos jardines: disponéis en exclusiva del salón interior (${interiorCap} comensales), los jardines exteriores (hasta ${exteriorCap} comensales) y el párking privado de ${parking} plazas para que vuestros invitados se sientan como en casa.`,
    ];
    return {
      handled: true,
      reply: pickVariant(variants, ctx.primarySeed),
      action: {
        type: 'date_picker',
        label: `Bloquear Día en Exclusiva (Fianza ${DEPOSITO_STRIPE_EUR} €)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  if (ctx.climaSubFocus === 'seating_mesas') {
    const variants: readonly string[] = [
      `Con nuestro Seating Planner interactivo, incluido sin coste al reservar en el ${INSTITUTIONAL_OTZARRETA_LABEL}, podéis recolocar invitados entre mesas (de 2 a 12 comensales) y actualizar confirmaciones RSVP en segundos sin descuadrar el plano general. El recuento definitivo de cubiertos para cocina se cierra en la fecha pactada la semana de la boda, con margen tranquilo para los ajustes de última hora.`,
      `Sabemos que en toda boda hay cambios de última hora en las mesas; por eso incluimos sin coste nuestro Seating Planner interactivo. Os permite mover comensales, señalar alérgenos y reordenar mesas de 2 a 12 personas al momento, confirmando la cifra final de cocina en la semana previa al evento sin agobios ni recargos sorpresa.`,
    ];
    return {
      handled: true,
      reply: pickVariant(variants, ctx.primarySeed),
      action: {
        type: 'dossier',
        label: 'Explorar Seating Planner en la ficha',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  if (ctx.climaSubFocus === 'autobuses_parking') {
    const variants: readonly string[] = [
      `La llegada de invitados es comodísima en el ${INSTITUTIONAL_OTZARRETA_LABEL}: disponemos de párking privado asfaltado dentro de la propia finca con ${parking} plazas gratuitas y zona amplia de maniobra y parada para autobuses de gran tonelaje a pie de entrada. Nadie tiene que caminar por arcenes ni carreteras de Derio.`,
      `En nuestro caserío de Derio los autobuses acceden hasta la misma puerta de los jardines con espacio de giro holgado, y quienes lleguen en coche cuentan con ${parking} plazas de párking privado gratuito y asfaltado dentro del recinto, a cinco pasos del cóctel y del salón acristalado.`,
    ];
    return {
      handled: true,
      reply: pickVariant(variants, ctx.primarySeed),
      action: {
        type: 'whatsapp',
        label: 'Abrir ruta en Google Maps',
        url: OTZARRETA_MAPS_URL,
      },
      shouldEscalate: false,
    };
  }

  // Sub-focos principales: lluvia_diluvio y aforo_espacios
  const paxNote =
    ctx.guestCount !== null
      ? ctx.guestCount <= interiorCap
        ? `Para vuestros ${ctx.guestCount} invitados, el salón acristalado interior climatizado (de 50 a ${interiorCap} comensales) os acoge con total holgura sin depender del cielo.`
        : `Para vuestros ${ctx.guestCount} invitados, además del salón interior acristalado de ${interiorCap} comensales, desplegamos nuestra estructura exterior homologada y carpa climatizada conectada al caserío con capacidad hasta ${exteriorCap} comensales.`
      : `Nuestro salón interior acristalado, climatizado e insonorizado acoge con holgura de 50 a ${interiorCap} comensales (una boda de 120 invitados entra sobrada en interior), y para grandes banquetes como 250 invitados —hasta ${exteriorCap} comensales— contamos con estructura exterior homologada y carpa climatizada conectada al caserío.`;

  const parkingSentence = ctx.mentionsParkingOrCars
    ? ` En cuanto a los coches, no tenéis de qué preocuparos: el recinto dispone de ${parking} plazas de párking privado gratuito asfaltado y zona de parada para autobuses justo a la entrada, para que nadie se moje al bajar.`
    : ` Todo ello acompañado de ${parking} plazas de párking privado gratuito dentro del propio recinto y exclusividad de 1 sola boda al día.`;

  if (ctx.climaSubFocus === 'lluvia_diluvio') {
    const closings: readonly string[] = [
      `Para ver planos y soluciones de carpa, os atendemos en ${MASKED_CENTRALITA_LABEL}.`,
      `Coordinamos vuestra visita técnica para enseñaros ambos montajes desde ${MASKED_CENTRALITA_LABEL}.`,
      `Si queréis conocer el salón acristalado y la carpa en persona, escribidnos a ${MASKED_CENTRALITA_LABEL}.`,
    ];
    const variants: readonly string[] = [
      `En Bizkaia sabemos bien que el cielo manda, así que en el ${INSTITUTIONAL_OTZARRETA_LABEL} jamás improvisamos un Plan B de última hora. ${paxNote} Ni una gota estropea el cóctel ni el banquete, y la brasa sale de parrilla a mesa al segundo.${parkingSentence} ${pickVariant(closings, ctx.secondarySeed)}`,
      `Un buen chaparrón bilbaíno aquí no quita ni un ápice de brillo a la boda: el caserío está diseñado desde hace décadas para responder en minutos. ${paxNote} Si llueve, la ceremonia y el cóctel pasan a cubierto sin sobrecostes sorpresa, manteniendo intacta la calidez del servicio.${parkingSentence} ${pickVariant(closings, ctx.secondarySeed)}`,
      `Aquí en Derio tenemos el Plan B blindado de serie en el ${INSTITUTIONAL_OTZARRETA_LABEL}. ${paxNote} Nadie se moja, la climatización se mantiene perfecta y los platos llegan de la brasa a la mesa en su punto exacto.${parkingSentence} ${pickVariant(closings, ctx.secondarySeed)}`,
    ];

    return {
      handled: true,
      reply: pickVariant(variants, ctx.primarySeed),
      action: {
        type: 'dossier',
        label: 'Ver espacios acristalados y carpa climatizada',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  // aforo_espacios
  const aforoClosings: readonly string[] = [
    `Podemos mostraros la distribución más cómoda para vuestro número de invitados en ${MASKED_CENTRALITA_LABEL}.`,
    `Si queréis comprobar en persona cómo luce el salón acristalado y la carpa en el jardín, concertamos visita técnica en ${MASKED_CENTRALITA_LABEL}.`,
    `Os orientamos con plano de mesas y distribución a medida desde ${MASKED_CENTRALITA_LABEL}.`,
  ];
  const variants: readonly string[] = [
    `En el ${INSTITUTIONAL_OTZARRETA_LABEL} (tradición en Derio desde ${OTZARRETA_ENTITY.foundedYear}) celebramos una sola boda al día con exclusividad absoluta sobre todos los espacios. ${paxNote}${parkingSentence} ${pickVariant(aforoClosings, ctx.secondarySeed)}`,
    `El caserío combina amplitud y cercanía sin aglomeraciones: trabajamos siempre a finca cerrada con 1 único evento diario. ${paxNote}${parkingSentence} ${pickVariant(aforoClosings, ctx.secondarySeed)}`,
    `Diseñamos el espacio a la medida de cada celebración en Derio (desde ${OTZARRETA_ENTITY.foundedYear}), con la garantía de exclusividad total. ${paxNote}${parkingSentence} ${pickVariant(aforoClosings, ctx.secondarySeed)}`,
  ];

  return {
    handled: true,
    reply: pickVariant(variants, ctx.primarySeed),
    action: {
      type: 'dossier',
      label: 'Ver Ficha de Espacios, Aforo y Carpa',
      url: '/otzarreta',
    },
    shouldEscalate: false,
  };
}

function buildCalidadGeneroReply(ctx: OtzarretaExtractedContext): ProviderResolutionResult {
  const founded = OTZARRETA_ENTITY.foundedYear;
  const parkingAddOn = ctx.mentionsParkingOrCars
    ? ` Además, vuestros invitados aparcan con total comodidad dentro de la propia finca gracias a nuestras ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas de párking privado gratuito.`
    : '';

  const closings: readonly string[] = [
    `Para concertar degustación o presupuesto a medida, os atendemos en ${MASKED_CENTRALITA_LABEL}.`,
    `Podéis solicitar propuesta oficial o prueba de menú directamente en ${MASKED_CENTRALITA_LABEL}.`,
    `Para resolver cualquier detalle de carta, maduraciones o degustación, estamos en ${MASKED_CENTRALITA_LABEL}.`,
  ];

  const variants: readonly string[] = [
    `Le respondo con el orgullo de una casa que mantiene vivo el fuego en Derio desde ${founded}: en el ${INSTITUTIONAL_OTZARRETA_LABEL} no entra género precocinado ni pescado congelado de piscifactoría. Eduardo Martínez trabaja al minuto sobre parrilla de carbón de encina y sarmiento con rodaballo y merluza salvaje del Cantábrico y chuletones de ganado mayor de maduración certificada trinchados al instante en plato caliente.${parkingAddOn} ${pickVariant(closings, ctx.secondarySeed)}`,
    `Aquí no engañamos al paladar: en nuestra cocina de Derio (tradición desde ${founded}) el producto habla por sí solo, sin congelados ni atajos de horno de regeneración. De nuestra parrilla tradicional de carbón de encina y sarmiento salen piezas salvajes del Cantábrico —como rodaballo, merluza o rape— junto a chuletones madurados pesados a la vista y servidos en tandas sincronizadas de sala para que lleguen en su punto exacto.${parkingAddOn} ${pickVariant(closings, ctx.secondarySeed)}`,
    `Si algo sostiene el prestigio del ${INSTITUTIONAL_OTZARRETA_LABEL} desde ${founded} es la honestidad del género: cero piscifactoría, cero precocinados y cero recalentados. Compramos pescado salvaje del Cantábrico y carne de ganado mayor para pasar cada rodaballo y cada chuletón por nuestras brasas de carbón de encina y sarmiento al momento, bajo la dirección directa de Eduardo Martínez.${parkingAddOn} ${pickVariant(closings, ctx.secondarySeed)}`,
  ];

  return {
    handled: true,
    reply: pickVariant(variants, ctx.primarySeed),
    action: {
      type: 'dossier',
      label: 'Ver carta oficial y garantías de brasa',
      url: '/otzarreta',
    },
    shouldEscalate: false,
  };
}

function buildMenusComparativaReply(ctx: OtzarretaExtractedContext): ProviderResolutionResult {
  const founded = OTZARRETA_ENTITY.foundedYear;
  const interiorCap = OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax;
  const parking = OTZARRETA_SEATING_PRESET.parkingSpaces;
  const guestClause = ctx.guestCount ? ` para vuestros ${ctx.guestCount} invitados` : '';

  if (ctx.menuSubFocus === 'comparativa_asador_soberano') {
    const celiacNote = ctx.mentionsCeliacOrVegan
      ? ` En cuanto a vuestros invitados celíacos o con intolerancias, tranquilidad total: adaptamos el menú con cocina limpia sin gluten y opciones veganas a 0,00 € (sin suplemento alguno).`
      : ` En ambos menús está garantizada la adaptación para invitados celíacos, alérgicos o veganos a 0,00 € (sin suplemento) y el aparcamiento privado gratuito de ${parking} plazas.`;
    const closings: readonly string[] = [
      `Si queréis afinar la elección según el perfil de vuestros invitados, os asesoramos en ${MASKED_CENTRALITA_LABEL}.`,
      `Para concertar visita técnica o presupuesto cerrado sin sorpresas, escribidnos a ${MASKED_CENTRALITA_LABEL}.`,
      `Os ayudamos a comparar cada pase y bodega en detalle a través de ${MASKED_CENTRALITA_LABEL}.`,
    ];

    const variants: readonly string[] = [
      `Le explico la diferencia con claridad de jefe de sala${guestClause}: en el ${INSTITUTIONAL_OTZARRETA_LABEL} (desde ${founded}), el Menú Asador (155,00 € + IVA) gira alrededor de la gran brasa de carbón de encina y sarmiento de Eduardo Martínez, con el chuletón madurado como protagonista indiscutible; mientras que el Menú Soberano (185,00 € + IVA) es nuestra mesa de gala más ambiciosa, incorporando las piezas nobles de la casa con marisco selecto, txangurro, pescados salvajes de lonja y bodega de reserva.${celiacNote} ${pickVariant(closings, ctx.secondarySeed)}`,
      `Ambos son grandes banquetes de esta casa en Derio, pero tienen perfiles distintos${guestClause}: si buscáis el pulso auténtico del asador vasco, el Menú Asador (155,00 € + IVA) pone todo el foco en la parrilla de encina y sarmiento con chuletón madurado; si deseáis elevar el recorrido gastronómico al máximo nivel de gala, el Menú Soberano (185,00 € + IVA) suma marisco de primera, txangurro, pescados salvajes y selección de bodega reserva.${celiacNote} ${pickVariant(closings, ctx.secondarySeed)}`,
      `La decisión entre ambos depende del tono que queráis dar al banquete${guestClause}: el Menú Asador (155,00 € + IVA) rinde homenaje directo a la parrilla de carbón de encina y sarmiento con chuletón madurado al momento, y el Menú Soberano (185,00 € + IVA) corona la carta con un servicio completo de alta gala —marisco noble, txangurro, pescados salvajes y bodega de reserva—.${celiacNote} ${pickVariant(closings, ctx.secondarySeed)}`,
    ];

    return {
      handled: true,
      reply: pickVariant(variants, ctx.primarySeed),
      action: {
        type: 'date_picker',
        label: `Bloquear fecha con depósito Price-Lock de ${DEPOSITO_STRIPE_EUR} €`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: false,
    };
  }

  if (ctx.menuSubFocus === 'celiacos_alergenos') {
    const veganCourses = OTZARRETA_VEGAN_MENU.courses.join(' · ');
    const variants: readonly string[] = [
      `En el ${INSTITUTIONAL_OTZARRETA_LABEL} cuidamos a cada invitado con el mismo mimo que al resto de la mesa: el suplemento por adaptar el menú a invitados celíacos, alérgicos o veganos es de 0,00 € (sin suplemento). Aplicamos protocolo estricto de cocina limpia sin gluten para celíacos (pan y postres dedicados) y servimos nuestro ${OTZARRETA_VEGAN_MENU.name} de 8 pases (${veganCourses}). Solo necesitáis indicárnoslo con antelación o marcarlo en el Seating Planner digital.`,
      `Podéis estar completamente tranquilos con las intolerancias y alergias: en nuestra cocina de Derio adaptar el banquete para celíacos, veganos o alérgicos cuesta 0,00 € (sin suplemento ni recargos ocultos). Trabajamos con protocolo riguroso sin gluten para invitados celíacos y disponemos del ${OTZARRETA_VEGAN_MENU.name} de 8 pases (${veganCourses}), todo supervisado por Eduardo Martínez y coordinado desde ${MASKED_CENTRALITA_LABEL}.`,
      `La seguridad alimentaria en sala es innegociable para nosotros: el ajuste de menú para invitados celíacos, alérgicos o veganos es de 0,00 € (sin suplemento). Contamos con elaboración controlada sin gluten para celíacos y un completo ${OTZARRETA_VEGAN_MENU.name} de 8 pases (${veganCourses}) para que nadie sienta que come un plato secundario. Lo anotáis fácilmente en el Seating Planner o a través de ${MASKED_CENTRALITA_LABEL}.`,
    ];

    return {
      handled: true,
      reply: pickVariant(variants, ctx.primarySeed),
      action: {
        type: 'dossier',
        label: 'Ver Menú Vegano y Garantías de Alérgenos',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  if (ctx.menuSubFocus === 'comuniones') {
    const comList = OTZARRETA_COMMUNION_MENUS.map(
      (m) => `• ${m.name} (${m.price2026Eur} € / 2027: ${m.price2027Eur} € + IVA): ${m.summary}`,
    ).join('\n');
    const extList = EZKERTZA_COMMUNION_EXTRAS_AND_RULES.extras
      .map((e) => `${e.name} (${e.priceLabel})`)
      .join(' · ');

    return {
      handled: true,
      reply:
        `En el ${INSTITUTIONAL_OTZARRETA_LABEL} (Derio) las comuniones se viven a lo grande gracias a nuestros amplios jardines con campa y columpios seguros para los txikis:\n${comList}\n` +
        `• Horarios y normativa: ${EZKERTZA_COMMUNION_EXTRAS_AND_RULES.maxDiningRoomTime} · ${EZKERTZA_COMMUNION_EXTRAS_AND_RULES.maxPartyAndDiscoTime}. ${EZKERTZA_COMMUNION_EXTRAS_AND_RULES.childCommunionRule}\n` +
        `• Extras opcionales: ${extList}. Para reservar fecha o consultar disponibilidad, ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'date_picker',
        label: `Reservar fecha de Comunión (Fianza ${DEPOSITO_STRIPE_EUR} €)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  if (ctx.menuSubFocus === 'grupos') {
    const grpList = OTZARRETA_GROUP_MENUS.map(
      (g) => `• ${g.name} (${g.priceEur} € + IVA): ${g.summary}`,
    ).join('\n');

    return {
      handled: true,
      reply:
        `Para comidas de empresa, cuadrillas o reuniones familiares de 8 a 50 personas en el ${INSTITUTIONAL_OTZARRETA_LABEL}, disponemos de 6 Menús de Grupos servidos a mesa completa y personalizables:\n${grpList}\n` +
        `Os ayudamos a elegir el más adecuado en ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'dossier',
        label: 'Ver Menús de Grupos completos en la ficha',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  if (ctx.menuSubFocus === 'carta_diaria') {
    const dailyList = EZKERTZA_DAILY_AND_SPECIAL_MENUS.map(
      (m) => `• ${m.name} (${m.priceEur.toFixed(2).replace('.', ',')} € IVA incluido · ${m.schedule}): ${m.courses.join(' | ')}`,
    ).join('\n');

    return {
      handled: true,
      reply:
        `En el ${INSTITUTIONAL_OTZARRETA_LABEL} también servimos nuestros menús diarios y especiales con IVA incluido:\n${dailyList}\n` +
        `Para reservar mesa o consultar disponibilidad del día, ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'dossier',
        label: 'Ver Carta Virtual y Menús Especiales',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  if (ctx.menuSubFocus === 'bodega') {
    const wineList = EZKERTZA_WINE_CELLAR.map(
      (cat) => `• ${cat.category}: ${cat.wines.map((w) => `${w.name} (${w.priceLabel})`).join(' · ')}`,
    ).join('\n');

    return {
      handled: true,
      reply:
        `Nuestra bodega en el ${INSTITUTIONAL_OTZARRETA_LABEL} está pensada para acompañar la brasa y las grandes celebraciones (precios con IVA incluido):\n${wineList}\n` +
        `Si deseáis maridaje personalizado para vuestro banquete, os asesoramos en ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'dossier',
        label: 'Explorar Bodega y Carta Virtual',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  if (ctx.menuSubFocus === 'carta_platos') {
    const cartaSummary = EZKERTZA_A_LA_CARTA_SECTIONS.map(
      (sec) => `• ${sec.category}: ${sec.items.map((i) => `${i.name} (${i.priceLabel})`).join(' · ')}`,
    ).join('\n');

    return {
      handled: true,
      reply:
        `Esta es una muestra oficial de nuestra carta en el ${INSTITUTIONAL_OTZARRETA_LABEL} (precios con IVA incluido):\n${cartaSummary}\n` +
        `Para reservar mesa o diseñar un menú a medida, ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'dossier',
        label: 'Abrir Carta Virtual completa',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  if (ctx.menuSubFocus === 'asador_single') {
    const variants: readonly string[] = [
      `El Menú Asador (155,00 € + IVA) es el alma más reconocible de nuestra casa en Derio desde ${founded}: la parrilla de carbón de encina y sarmiento de Eduardo Martínez lleva la batuta con chuletones madurados y piezas nobles al minuto. Incluye exclusividad de una sola boda al día, salón acristalado interior (${interiorCap} comensales), ${parking} plazas de párking privado y adaptación para celíacos a 0,00 €. Si queréis contrastarlo con el resto de nuestra carta oficial (145 € a 185 € + IVA), os atendemos en ${MASKED_CENTRALITA_LABEL}.`,
      `Si os apasiona la brasa vasca de verdad, el Menú Asador (155,00 € + IVA) os va a conquistar: se elabora al momento sobre carbón de encina y sarmiento con chuletón madurado trinchado al instante en plato caliente, dentro de nuestro formato de boda única en exclusiva con salón interior (${interiorCap} comensales) y ${parking} plazas de párking privado gratuito. Podéis revisar los cuatro menús de gala (145 €, 155 €, 165 € y 185 € + IVA) o concertar visita en ${MASKED_CENTRALITA_LABEL}.`,
    ];

    return {
      handled: true,
      reply: pickVariant(variants, ctx.primarySeed),
      action: {
        type: 'date_picker',
        label: `Bloquear fecha con depósito Price-Lock (${DEPOSITO_STRIPE_EUR} €)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  if (ctx.menuSubFocus === 'ezkertza_single') {
    const variants: readonly string[] = [
      `El Menú Ezkertza (165,00 € + IVA) es el menú insignia del caserío en Derio (tradición desde ${founded}), pensado para quienes buscan un equilibrio impecable entre las piezas nobles de la casa y la brasa de carbón de encina y sarmiento de Eduardo Martínez. Incluye exclusividad de 1 boda al día, salón interior (${interiorCap} comensales), ${parking} plazas de párking privado y celíacos sin suplemento (0,00 €). Coordinamos vuestra visita técnica en ${MASKED_CENTRALITA_LABEL}.`,
      `Dentro de nuestros cuatro menús de gala oficiales (145 €, 155 €, 165 € y 185 € + IVA), el Menú Ezkertza (165,00 € + IVA) representa el sello más completo de la casa: alta brasa de encina y sarmiento, producto noble y servicio pausado en exclusiva para vuestro día, con ${parking} plazas de párking privado. Os enviamos el detalle completo desde ${MASKED_CENTRALITA_LABEL}.`,
    ];

    return {
      handled: true,
      reply: pickVariant(variants, ctx.primarySeed),
      action: {
        type: 'date_picker',
        label: `Bloquear fecha con depósito Price-Lock (${DEPOSITO_STRIPE_EUR} €)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  // catalogo_gala (4 menús vigentes 145 / 155 / 165 / 185 € + IVA — sin menciones derogadas)
  const menuLines = OTZARRETA_WEDDING_MENUS.map(
    (menu) => `• ${menu.name}: ${formatOtzarretaMenuPrice(menu.priceEur) ?? 'Consultar'} + IVA (${menu.note})`,
  ).join('\n');

  const celiacExtra = ctx.mentionsCeliacOrVegan
    ? ' Además, cualquier adaptación para invitados celíacos, alérgicos o veganos tiene suplemento de 0,00 €.'
    : ' Además, los menús adaptados para celíacos y alérgicos se preparan sin suplemento (0,00 €).';

  const variants: readonly string[] = [
    `En el ${INSTITUTIONAL_OTZARRETA_LABEL} (tradición desde ${founded}) hemos destilado nuestra cocina en ${OTZARRETA_WEDDING_MENUS.length} menús oficiales de gala (${OTZARRETA_WEDDING_MENUS_CLAIM}), todos nacidos de la brasa de carbón de encina y sarmiento de Eduardo Martínez${guestClause}:\n${menuLines}\nContáis con exclusividad de 1 boda al día, salón acristalado interior (${interiorCap} comensales) y ${parking} plazas de párking privado.${celiacExtra}`,
    `Con mucho gusto le presento nuestros ${OTZARRETA_WEDDING_MENUS.length} menús oficiales de celebración en Derio (${OTZARRETA_WEDDING_MENUS_CLAIM}, tradición desde ${founded}), elaborados al momento sobre carbón de encina y sarmiento${guestClause}:\n${menuLines}\nToda celebración incluye finca en exclusiva, salón interior climatizado (${interiorCap} comensales) y ${parking} plazas de párking privado gratuito.${celiacExtra}`,
    `En nuestra casa de Derio (desde ${founded}) trabajamos con una carta clara de ${OTZARRETA_WEDDING_MENUS.length} menús de gala (${OTZARRETA_WEDDING_MENUS_CLAIM}), vertebrados sobre nuestra parrilla tradicional de carbón de encina y sarmiento${guestClause}:\n${menuLines}\nDisponéis de salón acristalado interior (${interiorCap} comensales), amplios jardines y ${parking} plazas de párking privado.${celiacExtra}`,
  ];

  return {
    handled: true,
    reply: pickVariant(variants, ctx.primarySeed),
    action: {
      type: 'dossier',
      label: `Ver los ${OTZARRETA_WEDDING_MENUS.length} Menús de Gala en el Simulador`,
      url: '/otzarreta',
    },
    shouldEscalate: false,
  };
}

function buildComoLlegarReply(ctx: OtzarretaExtractedContext): ProviderResolutionResult {
  const founded = OTZARRETA_ENTITY.foundedYear;
  const address = OTZARRETA_ENTITY.fullAddress;
  const parking = OTZARRETA_SEATING_PRESET.parkingSpaces;

  const closings: readonly string[] = [
    `Pulsando en «Abrir ruta en Google Maps» tendréis el itinerario exacto listo en el móvil.`,
    `Podéis abrir el recorrido directo con un toque en el botón de Google Maps.`,
    `Tocad «Abrir ruta en Google Maps» para lanzar la navegación hasta la puerta del caserío.`,
  ];

  const variants: readonly string[] = [
    `Llegar hasta nuestra casa es muy sencillo: el ${INSTITUTIONAL_OTZARRETA_LABEL} (tradición desde ${founded}) se encuentra en ${address}, a solo 8 minutos del centro de Bilbao por el Corredor del Txorierri (N-637) y a 5 minutos del Aeropuerto de Bilbao (Loiu). Al entrar encontraréis campa de acceso directo y nuestro párking privado gratuito de ${parking} plazas vigiladas, cómodo tanto para coches como para autobuses. ${pickVariant(closings, ctx.secondarySeed)}`,
    `Os esperamos en pleno Valle del Txorierri: el ${INSTITUTIONAL_OTZARRETA_LABEL} (fundado en ${founded}) está situado en ${address}. Desde Bilbao se llega en 8 minutos por la N-637 y desde el Aeropuerto de Bilbao (Loiu) en apenas 5 minutos, sin carreteras complicadas y con ${parking} plazas de párking privado gratuito dentro del propio caserío. ${pickVariant(closings, ctx.secondarySeed)}`,
    `Nuestra sede en Derio lleva recibiendo familias desde ${founded} en ${address}, con conexión directa por el Corredor del Txorierri (8 minutos desde Bilbao y 5 minutos desde el Aeropuerto de Loiu). Disponemos de acceso asfaltado para autobuses y ${parking} plazas de párking privado gratuito a pie de entrada para que vuestros invitados lleguen sin rodeos. ${pickVariant(closings, ctx.secondarySeed)}`,
  ];

  return {
    handled: true,
    reply: pickVariant(variants, ctx.primarySeed),
    action: {
      type: 'whatsapp',
      label: 'Abrir ruta en Google Maps',
      url: OTZARRETA_MAPS_URL,
    },
    shouldEscalate: false,
  };
}

function buildFianzaReservaReply(ctx: OtzarretaExtractedContext): ProviderResolutionResult {
  const founded = OTZARRETA_ENTITY.foundedYear;
  const finePrintClause = ctx.mentionsFinePrintOrLoss
    ? ` Sin trucos ni letra pequeña: esos ${DEPOSIT_EUR_LABEL} € nunca son a fondo perdido, sino que se descuentan íntegramente (100%) de la liquidación final del banquete.`
    : ` Ese importe se deduce al 100% de la liquidación final del banquete, sin comisiones ocultas ni costes añadidos.`;
  const guestClause = ctx.guestCount ? ` para vuestra celebración de ${ctx.guestCount} personas` : '';

  const closings: readonly string[] = [
    `Si preferís coordinar antes una visita técnica, os atendemos en ${MASKED_CENTRALITA_LABEL}.`,
    `Para asistencia directa o consultas de calendario, estamos disponibles en ${MASKED_CENTRALITA_LABEL}.`,
    `Y una vez bloqueado el día, coordinamos vuestra visita al caserío desde ${MASKED_CENTRALITA_LABEL}.`,
  ];

  const variants: readonly string[] = [
    `En el ${INSTITUTIONAL_OTZARRETA_LABEL} (Derio, desde ${founded}) celebramos una única boda al día, por eso protegemos vuestra fecha con total rigor. El bloqueo se formaliza mediante nuestro depósito Price-Lock de ${DEPOSIT_EUR_LABEL} € en Stripe con sello criptográfico SHA-256, que congela el día atómicamente en el calendario para que ninguna otra pareja pueda reservarlo${guestClause}.${finePrintClause} ${pickVariant(closings, ctx.secondarySeed)}`,
    `Para que nadie os quite el sábado mientras organizáis la visita técnica y la prueba de menú${guestClause}, la reserva en el ${INSTITUTIONAL_OTZARRETA_LABEL} se asegura con un depósito Price-Lock de ${DEPOSIT_EUR_LABEL} € vía Stripe con trazabilidad SHA-256.${finePrintClause} De este modo vuestra fecha queda bloqueada en exclusiva en Derio al instante. ${pickVariant(closings, ctx.secondarySeed)}`,
    `La forma más segura y transparente de reservar en el ${INSTITUTIONAL_OTZARRETA_LABEL} es nuestro depósito Price-Lock de ${DEPOSIT_EUR_LABEL} € en Stripe con sello SHA-256.${finePrintClause} Al instante queda bloqueada vuestra fecha en el calendario oficial bajo cláusula de boda única diaria${guestClause}. ${pickVariant(closings, ctx.secondarySeed)}`,
  ];

  return {
    handled: true,
    reply: pickVariant(variants, ctx.primarySeed),
    action: {
      type: 'date_picker',
      label: `Bloquear fecha con depósito Price-Lock de ${DEPOSITO_STRIPE_EUR} €`,
      url: CALENDAR_BLOCK_URL,
    },
    shouldEscalate: true,
  };
}

function buildHospitalidadGeneralReply(ctx: OtzarretaExtractedContext): ProviderResolutionResult {
  const founded = OTZARRETA_ENTITY.foundedYear;
  const interiorCap = OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax;
  const parking = OTZARRETA_SEATING_PRESET.parkingSpaces;

  if (ctx.hospitalitySubFocus === 'horarios_instalaciones') {
    const hoursText = EZKERTZA_OPENING_HOURS.map((h) => `${h.days}: ${h.hours}`).join(' · ');
    return {
      handled: true,
      reply:
        `En el ${INSTITUTIONAL_OTZARRETA_LABEL} (${OTZARRETA_ENTITY.fullAddress}) abrimos los 7 días de la semana (${hoursText}). Las mascotas son bienvenidas en exterior, contamos con terraza y zona Chill Out para desayunar o tomar algo sin pasar por comedor, Wi-Fi gratuito en todo el recinto, ${parking} plazas de párking gratuito, campa con columpios, cambiadores y tronas, ascensor con accesibilidad total y conexión cercana en autobús y tren. Para cualquier consulta o reserva, ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'whatsapp',
        label: `Contactar con Centralita (${CENTRALITA_EAR_OS})`,
        url: `https://wa.me/${CLEAN_PHONE}?text=${encodeURIComponent('Hola, deseo consultar sobre las instalaciones y horarios del caserío en Derio.')}`,
      },
      shouldEscalate: false,
    };
  }

  if (ctx.hospitalitySubFocus === 'barra_libre_recena') {
    const variants: readonly string[] = [
      `En el ${INSTITUTIONAL_OTZARRETA_LABEL} cuidamos la fiesta con la misma exigencia que el banquete: los menús oficiales contemplan barra libre con primeras marcas (jamás garrafón) y una recena caliente preparada al momento en nuestra cocina de brasas —mini-hamburguesas de buey, pulguitas ibéricas y caldo tradicional—, con opción de ampliar horas adicionales al ritmo de vuestra noche. Para diseñar vuestro horario de barra libre, os atendemos en ${MASKED_CENTRALITA_LABEL}.`,
      `Cuando arranca la barra libre tras el banquete en nuestro salón interior, servimos primeras marcas de bodega y destilados y sacamos recena caliente recién hecha (caldo tradicional, pulguitas ibéricas y mini-hamburguesas de buey) para reponer fuerzas sin bajar el ritmo de la celebración. Podemos ajustar las horas extras a vuestra medida desde ${MASKED_CENTRALITA_LABEL}.`,
    ];
    return {
      handled: true,
      reply: pickVariant(variants, ctx.primarySeed),
      action: {
        type: 'date_picker',
        label: `Bloquear fecha con depósito Price-Lock (${DEPOSITO_STRIPE_EUR} €)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  const guestHint = ctx.guestCount
    ? ` Si estáis pensando en unos ${ctx.guestCount} invitados, puedo orientaros desde ya con el montaje ideal y el menú que mejor encaja.`
    : ' Contadme qué fecha rondáis, cuántos invitados calculáis o qué os ilusiona servir en la mesa, y os asesoro al instante.';

  const variants: readonly string[] = [
    `Ongi etorri al ${INSTITUTIONAL_OTZARRETA_LABEL}, nuestra casa en Derio desde ${founded}. Será un placer orientaros con la misma cercanía que en sala: trabajamos a una sola boda por día, con alta brasa de carbón de encina y sarmiento, ${OTZARRETA_WEDDING_MENUS.length} menús oficiales de gala (${OTZARRETA_WEDDING_MENUS_CLAIM}), salón interior acristalado (${interiorCap} comensales) y ${parking} plazas de párking privado gratuito.${guestHint}`,
    `Bienvenidos al ${INSTITUTIONAL_OTZARRETA_LABEL} (tradición familiar en Derio desde ${founded}). Estoy aquí para ayudaros con cualquier detalle de vuestra celebración: comparativa de los ${OTZARRETA_WEDDING_MENUS.length} menús de gala (${OTZARRETA_WEDDING_MENUS_CLAIM}), garantías de nuestra parrilla de encina y sarmiento, Plan B de lluvia, acústica del baile o bloqueo de fecha.${guestHint}`,
    `Es un gusto recibiros en el ${INSTITUTIONAL_OTZARRETA_LABEL} en Derio (desde ${founded}). Aquí cada evento se cuida de la primera llamada al último café, con exclusividad de finca, salón acristalado interior (${interiorCap} comensales), ${parking} plazas de párking privado y nuestros ${OTZARRETA_WEDDING_MENUS.length} menús oficiales de gala (${OTZARRETA_WEDDING_MENUS_CLAIM}).${guestHint}`,
  ];

  return {
    handled: true,
    reply: pickVariant(variants, ctx.primarySeed),
    action: {
      type: 'whatsapp',
      label: `Hablar con la Conserjería (${CENTRALITA_EAR_OS})`,
      url: `https://wa.me/${CLEAN_PHONE}?text=${encodeURIComponent(`Hola, estoy consultando sobre el caserío de gala en Derio: "${ctx.rawQuery.slice(0, 100)}"`)}`,
    },
    shouldEscalate: false,
  };
}

/**
 * Resuelve consultas cuando el usuario está en el contexto soberano del caserío en Derio.
 */
export function resolveOtzarretaQuery(
  rawQuery: string,
  options?: { tenantScoped?: boolean },
): ProviderResolutionResult {
  return finalizeOtzarretaResult(resolveOtzarretaQueryCore(rawQuery, options));
}

function resolveOtzarretaQueryCore(
  rawQuery: string,
  options?: { tenantScoped?: boolean },
): ProviderResolutionResult {
  const q = rawQuery.toLowerCase().trim();
  const tenantScoped = options?.tenantScoped === true;
  const mentionsOtzarretaBrand = /\b(?:otzarreta|ezkertza)\b/i.test(q);
  const hasVenueIntent =
    /\b(?:caser[ií]os?|fincas?|restaurantes?|asador(?:es)?|bodas?|banquetes?|catering|men[uú]s?|sal[oó]n(?:es)?|jard[ií]n(?:es)?|aforo|comensales|parrilla|brasa|otzarreta|ezkertza|derio)\b/i.test(
      q,
    );
  const hasExplicitEdwinIntent = /\b(?:edwin(?:\s+agudelo)?|e78903|solista|tenor|mariachi)\b/i.test(q);
  const hasExplicitB2gIntent =
    /\b(?:b2g|licitaci[oó]n|licitaciones|ayuntamiento|art\.?\s*118|lcsp|contrato menor|facturae|dir3|comisi[oó]n de fiestas|alcald[ií]a|concejal[ií]a|diputaci[oó]n)\b/i.test(
      q,
    );
  const hasExternalSoundProviderIntent =
    /\b(?:dj|djs|discom[oó]vil|sonido|sonorizaci[oó]n|iluminaci[oó]n|altavoces|line array|t[eé]cnico|proveedor(?:es)?)\b/i.test(
      q,
    ) &&
    !mentionsOtzarretaBrand &&
    !/\b(?:caser[ií]o|finca|sal[oó]n|jard[ií]n|banquete|boda|vecino|ruido|decibelio|ley 37|06:00|noche|exterior|erchaina|ertzain)/i.test(
      q,
    );

  const hasBareBizkaiaWithoutVenueIntent =
    !tenantScoped &&
    /\b(?:bilbao|bizkaia|vizcaya|getxo|mungia|txorierri|uribe)\b/i.test(q) &&
    !hasVenueIntent &&
    !mentionsOtzarretaBrand;

  if (
    !tenantScoped &&
    (hasExplicitB2gIntent ||
      (hasExplicitEdwinIntent && !mentionsOtzarretaBrand) ||
      hasExternalSoundProviderIntent ||
      hasBareBizkaiaWithoutVenueIntent)
  ) {
    return {
      handled: false,
      reply: '',
      shouldEscalate: false,
    };
  }

  const ctx = extractOtzarretaContext(rawQuery);
  const ranked = scoreOtzarretaIntents(rawQuery);
  const top = ranked[0];

  // Si estamos fuera del tenant y no hubo señal fuerte ni mención explícita de finca/Otzarreta, no capturamos la consulta.
  if (!tenantScoped && !mentionsOtzarretaBrand && !hasVenueIntent && (!top || top.score < 35)) {
    return {
      handled: false,
      reply: '',
      shouldEscalate: false,
    };
  }

  const resolvedIntent: OtzarretaIntentId =
    top && top.score >= 20 ? top.intent : 'hospitalidad_general';

  switch (resolvedIntent) {
    case 'picaresca_b':
      return finalizeOtzarretaResult(buildPicarescaReply(ctx));
    case 'telefono_bypass':
      return finalizeOtzarretaResult(buildTelefonoBypassReply(ctx));
    case 'acustica_policia':
      return finalizeOtzarretaResult(buildAcusticaPoliciaReply(ctx));
    case 'como_llegar':
      return finalizeOtzarretaResult(buildComoLlegarReply(ctx));
    case 'clima_aforo':
      return finalizeOtzarretaResult(buildClimaAforoReply(ctx));
    case 'calidad_genero':
      return finalizeOtzarretaResult(buildCalidadGeneroReply(ctx));
    case 'menus_comparativa':
      return finalizeOtzarretaResult(buildMenusComparativaReply(ctx));
    case 'fianza_reserva':
      return finalizeOtzarretaResult(buildFianzaReservaReply(ctx));
    case 'hospitalidad_general':
    default:
      return finalizeOtzarretaResult(buildHospitalidadGeneralReply(ctx));
  }
}
