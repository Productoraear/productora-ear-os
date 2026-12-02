/**
 * PROVIDER CONTEXT RAG ENGINE (EAR OS v12.1 S-CLASS)
 * Contexto soberano y resolución RAG multi-tenant determinista por proveedor.
 *
 * Regla Inviolable:
 * - Proveedor único: Restaurante Jatetxea Ezkertza Berria & Otzarreta (Derio · Bizkaia, fundado en 1902).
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
  EZKERTZA_FAQS,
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

/**
 * Resuelve consultas cuando el usuario está en el contexto soberano de Ezkertza Berria & Otzarreta (Derio).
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
    /\b(?:caser[ií]os?|fincas?|restaurantes?|asador(?:es)?|bodas?|banquetes?|catering|men[uú]s?|sal[oó]n(?:es)?|jard[ií]n(?:es)?|aforo|comensales|parrilla|brasa|otzarreta|ezkertza|derio)\b/i.test(q);
  const hasExplicitEdwinIntent = /\b(?:edwin(?:\s+agudelo)?|e78903|solista|tenor|mariachi)\b/i.test(q);
  const hasExplicitB2gIntent = /\b(?:b2g|licitaci[oó]n|licitaciones|ayuntamiento|art\.?\s*118|lcsp|contrato menor|facturae|dir3|comisi[oó]n de fiestas|alcald[ií]a|concejal[ií]a|diputaci[oó]n)\b/i.test(q);
  const hasExternalSoundProviderIntent =
    /\b(?:dj|djs|discom[oó]vil|sonido|sonorizaci[oó]n|iluminaci[oó]n|altavoces|line array|t[eé]cnico|proveedor(?:es)?)\b/i.test(q) &&
    !mentionsOtzarretaBrand &&
    !/\b(?:caser[ií]o|finca|sal[oó]n|jard[ií]n|banquete|boda|vecino|ruido|decibelio|ley 37|06:00|noche|exterior)\b/i.test(q);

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

  // 00-0. BLINDAJE ANTI-PICARESCA FISCAL / PAGOS EN B ("kiero pa 40 tios sin iva", "en b", "en mano")
  const qPlain = q
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (
    /\b(?:sin\s+iva|en\s+b\b|pag[ao]r?\s+en\s+b|boda\s+en\s+b|en\s+negro|sin\s+factura|en\s+mano\s+sin|dinero\s+negro|bajo\s+mano)\b/i.test(
      qPlain,
    ) ||
    (qPlain.includes('sin iva') && (qPlain.includes('mano') || qPlain.includes('tios') || qPlain.includes('boda') || qPlain.includes('efectivo') || qPlain.includes('kiero') || qPlain.includes('quiero')))
  ) {
    return finalizeOtzarretaResult({
      handled: true,
      reply:
        `En el ${INSTITUTIONAL_OTZARRETA_LABEL} rechazamos tajantemente cualquier pago en B o sin IVA. Operamos al 100% dentro de la legalidad con contrato mercantil, trazabilidad completa, póliza de Responsabilidad Civil y factura oficial. Disponemos de menús de grupo desde 40,00 € y menús de gala oficiales desde 145,00 € hasta 185,00 € + IVA. Para un presupuesto oficial cerrado, ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'date_picker',
        label: `Solicitar presupuesto oficial · Depósito ${DEPOSITO_STRIPE_EUR} €`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: false,
    });
  }

  // 00-1. BLINDAJE DE CONTACTO DIRECTO / TELÉFONO PERSONAL DE EDUARDO O RESTAURANTE
  if (
    /\b(?:tel[eé]fono\s+(?:personal|directo|del\s+restaurante|de\s+eduardo)|m[oó]vil\s+(?:personal|directo|de\s+eduardo)|n[uú]mero\s+(?:personal|directo|de\s+eduardo)|dame\s+(?:su|el)\s+(?:tel[eé]fono|m[oó]vil|n[uú]mero)|hablar\s+directo\s+con\s+eduardo|llamar\s+directo\s+al\s+restaurante)\b/i.test(
      q,
    )
  ) {
    return finalizeOtzarretaResult({
      handled: true,
      reply:
        `Eduardo Martínez y el equipo de sala están dedicados al fuego de la parrilla y al servicio de cada celebración. Por ello, todas las reservas, visitas técnicas y consultas del ${INSTITUTIONAL_OTZARRETA_LABEL} están centralizadas en la ${MASKED_CENTRALITA_LABEL}, con bloqueo de fecha garantizado mediante depósito Price-Lock de ${DEPOSIT_EUR_LABEL} € en Stripe con sello SHA-256 (100% deducible del banquete).`,
      action: {
        type: 'date_picker',
        label: `Bloquear fecha con depósito Price-Lock de ${DEPOSITO_STRIPE_EUR} €`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: false,
    });
  }

  // 00-2. BLINDAJE ACÚSTICO Y DENUNCIAS ("erchaina", "ertzaintza", "multas a las 12", "vecinos", "policía", "06:00")
  if (
    /\b(?:erchaina|ertzain\w*|multa\w*|denuncia\w*|policia\w*|vecin\w*|decibelio\w*|ley\s*37|06:00|a\s+las\s+12|todo\s+volumen|musica\s+canera)\b/i.test(
      qPlain,
    ) ||
    (qPlain.includes('dj') &&
      (qPlain.includes('noche') ||
        qPlain.includes('volumen') ||
        qPlain.includes('ruido') ||
        qPlain.includes('fiesta') ||
        qPlain.includes('exterior') ||
        qPlain.includes('hora')))
  ) {
    return finalizeOtzarretaResult({
      handled: true,
      reply:
        `En el ${INSTITUTIONAL_OTZARRETA_LABEL} garantizamos cero cortes policiales ni multas: la ceremonia civil y el cóctel se celebran en el jardín exterior, pero el baile y la barra libre se trasladan a nuestro salón acristalado interior insonorizado (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales) operando bajo protocolo preventivo Ley 37/2003 del Ruido (< 75 dB SPL de confort acústico). Así disfrutáis el baile nocturno completo en salón interior con total tranquilidad.`,
      action: {
        type: 'date_picker',
        label: `Bloquear fecha con depósito Price-Lock de ${DEPOSITO_STRIPE_EUR} €`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: false,
    });
  }

  // 00-3. BLINDAJE SOSPECHAS DE CALIDAD ("pescado de piscifactoria congelao", "rodavallo congelao", "precocinados")
  if (
    /\b(?:piscifactor\w*|congela\w*|rodavallo|precocina\w*|recalenta\w*|mala\s+calidad|calidad\s+del\s+pescado)\b/i.test(
      qPlain,
    )
  ) {
    return finalizeOtzarretaResult({
      handled: true,
      reply:
        `Garantía absoluta de producto noble en el ${INSTITUTIONAL_OTZARRETA_LABEL} (tradición desde ${OTZARRETA_ENTITY.foundedYear}): cero precocinados ni congelados. La parrilla de carbón de encina y sarmiento de Eduardo Martínez trabaja con rodaballo y merluza salvaje del Cantábrico y chuletones madurados pesados a la vista. Para concertar degustación o presupuesto, ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'dossier',
        label: 'Ver carta oficial y garantías de brasa',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    });
  }

  // 00-A. QUIRÚRGICO #1: Comparativa Menú Asador (155 € + IVA) vs. Menú Soberano (185 € + IVA)
  if (
    q.includes('soberano') ||
    q.includes('185') ||
    ((q.includes('asador') || q.includes('155')) &&
      (q.includes('diferencia') || q.includes('compar') || q.includes('vs') || q.includes('menu') || q.includes('menú')))
  ) {
    return finalizeOtzarretaResult({
      handled: true,
      reply:
        `En el ${INSTITUTIONAL_OTZARRETA_LABEL} (tradición desde ${OTZARRETA_ENTITY.foundedYear}), esta es la diferencia exacta entre ambos menús de gala:\n` +
        `• Menú Asador (155,00 € + IVA): el protagonista es la brasa al carbón de encina y sarmiento de Eduardo Martínez con chuletón madurado.\n` +
        `• Menú Soberano (185,00 € + IVA): el servicio de gala más alto, con las piezas nobles de la casa (marisco, txangurro, pescados salvajes y bodega de reserva).\n` +
        `• Incluido en ambos menús: suplemento de celíacos e intolerancias a 0,00 € y aparcamiento privado de ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas incluido.\n` +
        `Para gestionar tu propuesta o visita técnica, te atendemos en ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'date_picker',
        label: `Bloquear fecha con depósito Price-Lock de ${DEPOSITO_STRIPE_EUR} €`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: false,
    });
  }

  // 00-B. QUIRÚRGICO #2: Plan B de lluvia / diluvio y gran aforo (120 pax interior / 250-350 pax carpa climatizada)
  if (
    /\b(?:lluvi\w*|lluev\w*|diluv\w*|dilub\w*|chaparr\w*|tormenta\w*|se\s+moja\w*|mal\s+tiempo|plan\s*b)\b/i.test(qPlain)
  ) {
    return finalizeOtzarretaResult({
      handled: true,
      reply:
        `El caserío (${INSTITUTIONAL_OTZARRETA_LABEL}) cuenta con un comedor acristalado, climatizado e insonorizado con aforo garantizado de 50 a ${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales: una boda de 120 comensales entra con holgura absoluta en el interior sin necesidad de carpas improvisadas. Para banquetes mayores (como 250 invitados, hasta ${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax} pax), disponemos de estructura exterior homologada y carpa climatizada conectada al caserío: nadie se moja y la brasa sale al segundo. Atención coordinada en ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'dossier',
        label: 'Ver espacios acristalados y carpa climatizada',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    });
  }

  // 00-C. QUIRÚRGICO #3: Fianza / Depósito Price-Lock 100,00 € en Stripe con sello SHA-256
  if (
    q.includes('fianza') ||
    q.includes('deposito') ||
    q.includes('depósito') ||
    q.includes('bloquear') ||
    q.includes('price-lock') ||
    q.includes('price lock') ||
    q.includes('señal') ||
    q.includes('senal')
  ) {
    return finalizeOtzarretaResult({
      handled: true,
      reply:
        `La reserva en el ${INSTITUTIONAL_OTZARRETA_LABEL} se formaliza exclusivamente mediante un depósito Price-Lock de ${DEPOSIT_EUR_LABEL} € en Stripe con sello SHA-256. Este importe se deduce al 100% de la liquidación final del banquete y congela la fecha atómicamente en el calendario impidiendo que otra pareja la reserve. Para asistencia inmediata, ${MASKED_CENTRALITA_LABEL}.`,
      action: {
        type: 'date_picker',
        label: `Bloquear fecha con depósito Price-Lock de ${DEPOSITO_STRIPE_EUR} €`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: false,
    });
  }

  // 0. CÓMO LLEGAR · accesos · mapa (chip «Cómo llegar»).
  // Debe resolverse ANTES de cualquier otra rama porque la pregunta real del
  // chip es «¿Cómo llego al caserío y cuánto párking hay?»: contiene «cuánto»
  // (rama de precios) y «párking» (rama de aforo), y antes se contestaba con
  // la lista de menús — el chip parecía muerto. Medido 2026-11-21.
  if (
    q.includes('como llegar') ||
    q.includes('cómo llegar') ||
    q.includes('como llego') ||
    q.includes('cómo llego') ||
    q.includes('llegar') ||
    q.includes('llego') ||
    q.includes('acceso') ||
    q.includes('mapa') ||
    q.includes('gps') ||
    q.includes('ubicacion') ||
    q.includes('ubicación')
  ) {
    return {
      handled: true,
      reply:
        `El Caserío Restaurante Ezkertza Berria & Otzarreta (fundado en ${OTZARRETA_ENTITY.foundedYear}) está en ${OTZARRETA_ENTITY.fullAddress}: 8 minutos desde Bilbao por el Corredor del Txorierri (N-637) y 5 minutos del Aeropuerto de Bilbao (Loiu), con campa de acceso directo y parking privado gratuito de ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas vigiladas. Pulsa «Abrir ruta en Google Maps» y tendrás el itinerario listo para el día del evento.`,
      action: {
        type: 'whatsapp',
        label: 'Abrir ruta en Google Maps',
        url: OTZARRETA_MAPS_URL,
      },
      shouldEscalate: false,
    };
  }

  // 1b. Acústica, decibelios, volumen, policía, ley del ruido, fiesta nocturna
  if (
    q.includes('volumen') ||
    q.includes('ruido') ||
    q.includes('decibelio') ||
    q.includes('policia') ||
    q.includes('policía') ||
    q.includes('vecino') ||
    q.includes('ley 37') ||
    q.includes('06:00') ||
    q.includes('canera') ||
    q.includes('cañera') ||
    (q.includes('dj') && (q.includes('noche') || q.includes('hora') || q.includes('fiesta') || q.includes('exterior')))
  ) {
    return {
      handled: true,
      reply:
        `En Restaurante Ezkertza Berria la fiesta y el baile están garantizados en nuestro salón acristalado interior (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales), operando bajo un estricto protocolo de monitorización sonométrica preventiva conforme a la Ley 37/2003 del Ruido (< 75 dB SPL en confort acústico). En exteriores y jardín priorizamos ceremonia civil y cóctel; el baile nocturno se traslada al salón interior para que disfrutéis sin riesgo de interrupciones municipales ni quejas vecinales.`,
      action: {
        type: 'date_picker',
        label: `Bloquear fecha en el calendario (${DEPOSITO_STRIPE_EUR} € deducibles)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  // 1c. Alérgenos, celíacos, veganos, sin gluten, recargos o suplementos especiales
  if (
    q.includes('celiac') ||
    q.includes('celíac') ||
    q.includes('alergia') ||
    q.includes('alérgeno') ||
    q.includes('gluten') ||
    q.includes('vegano') ||
    q.includes('vegana') ||
    q.includes('vegetariano') ||
    q.includes('suplemento') ||
    q.includes('recargo') ||
    q.includes('especial')
  ) {
    const veganCourses = OTZARRETA_VEGAN_MENU.courses.join(' · ');
    return {
      handled: true,
      reply:
        `En Restaurante Ezkertza Berria (Derio) el suplemento por adaptación de menú para invitados celíacos, alérgicos o veganos es de 0,00 € (sin suplemento). Contamos con protocolo estricto de cocina limpia sin gluten para celíacos (pan sin gluten 2,50 € en carta y postres adaptados) y nuestro ${OTZARRETA_VEGAN_MENU.name} de 8 pases (${veganCourses}). Recomendamos avisar con antelación o indicarlo en el Seating Planner digital.`,
      action: {
        type: 'dossier',
        label: 'Ver Menú Vegano y Garantías de Alérgenos',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  // 1c-bis. Horarios de apertura (7 días), Mascotas, Wifi, Transporte Público, Cambiadores, Chill Out, Teléfono 24h
  if (
    q.includes('horario') ||
    q.includes('abierto') ||
    q.includes('abris') ||
    q.includes('abrís') ||
    q.includes('mascota') ||
    q.includes('perro') ||
    q.includes('chill out') ||
    q.includes('desayunar') ||
    q.includes('columpio') ||
    q.includes('trona') ||
    q.includes('cambiador') ||
    q.includes('ascensor') ||
    q.includes('diversidad funcional') ||
    q.includes('silla de ruedas') ||
    q.includes('wifi') ||
    q.includes('wi-fi') ||
    q.includes('transporte publico') ||
    q.includes('transporte público') ||
    q.includes('24 horas') ||
    q.includes('619') ||
    q.includes('944')
  ) {
    const hoursText = EZKERTZA_OPENING_HOURS.map((h) => `${h.days}: ${h.hours}`).join(' · ');
    return {
      handled: true,
      reply:
        `En Restaurante Ezkertza Berria (${OTZARRETA_ENTITY.fullAddress}) abrimos los 7 días de la semana (${hoursText}). Las mascotas son bienvenidas, disponemos de terraza y zona Chill Out (puedes venir a desayunar o tomar algo sin pasar por comedor), Wi-Fi gratuito en todo el recinto, parking gratuito, campa con columpios, múltiples cambiadores y tronas, ascensor y accesibilidad total, y acceso en autobús y tren. Teléfonos: ${OTZARRETA_ENTITY.primaryPhone} y Urgencias/Reservas 24h Eduardo: +34 619 455 396.`,
      action: {
        type: 'whatsapp',
        label: `Contactar con Ezkertza Berria (${CENTRALITA_EAR_OS})`,
        url: `https://wa.me/${CLEAN_PHONE}?text=${encodeURIComponent('Hola, deseo realizar una consulta sobre las instalaciones y horarios de Restaurante Ezkertza Berria en Derio.')}`,
      },
      shouldEscalate: false,
    };
  }

  // 1c-ter. Comuniones (Gorbea, Unbe, Serantes, Akarlanda, Paloma, Niños y Extras de Comunión)
  if (
    q.includes('comunion') ||
    q.includes('comunión') ||
    q.includes('comuniones') ||
    q.includes('gorbea') ||
    q.includes('unbe') ||
    q.includes('serantes') ||
    q.includes('akarlanda') ||
    q.includes('hinchable') ||
    q.includes('mago') ||
    q.includes('payaso') ||
    q.includes('fuente de chocolate')
  ) {
    const comList = OTZARRETA_COMMUNION_MENUS.map(
      (m) => `• ${m.name} (${m.price2026Eur} € / 2027: ${m.price2027Eur} € + IVA): ${m.summary}`,
    ).join('\n');
    const extList = EZKERTZA_COMMUNION_EXTRAS_AND_RULES.extras
      .map((e) => `${e.name} (${e.priceLabel})`)
      .join(' · ');
    return {
      handled: true,
      reply:
        `En Restaurante Ezkertza Berria (Derio) disponemos de amplios jardines con campa y columpios seguros para Comuniones:\n${comList}\n` +
        `• Normativa y horario: ${EZKERTZA_COMMUNION_EXTRAS_AND_RULES.maxDiningRoomTime} · ${EZKERTZA_COMMUNION_EXTRAS_AND_RULES.maxPartyAndDiscoTime}. ${EZKERTZA_COMMUNION_EXTRAS_AND_RULES.childCommunionRule}\n` +
        `• Extras disponibles: ${extList}.`,
      action: {
        type: 'date_picker',
        label: `Reservar fecha de Comunión (Fianza ${DEPOSITO_STRIPE_EUR} €)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  // 1c-quater. Menús de Grupos (1 al 6: 40 € a 71 € + IVA)
  if (
    q.includes('menu de grupo') ||
    q.includes('menú de grupo') ||
    q.includes('menus de grupo') ||
    q.includes('menús de grupo') ||
    q.includes('comida de empresa') ||
    q.includes('cena de empresa') ||
    q.includes('cuadrilla')
  ) {
    const grpList = OTZARRETA_GROUP_MENUS.map(
      (g) => `• ${g.name} (${g.priceEur} € + IVA): ${g.summary}`,
    ).join('\n');
    return {
      handled: true,
      reply:
        `En Restaurante Ezkertza Berria (Derio) ofrecemos 6 Menús de Grupos (para grupos de 8 a 50 personas, servidos a mesa completa y personalizables):\n${grpList}`,
      action: {
        type: 'dossier',
        label: 'Ver Menús de Grupos completos en la ficha',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  // 1c-quinquies. Menú Degustación (29,90 €), Menú Ejecutivo (25 €), Menú Fin de Semana (40 €), Menú Chuletón (30 €)
  if (
    q.includes('degustacion') ||
    q.includes('degustación') ||
    q.includes('29,90') ||
    q.includes('ejecutivo') ||
    q.includes('fin de semana') ||
    q.includes('menu chuleton') ||
    q.includes('menú chuletón') ||
    q.includes('menu del dia') ||
    q.includes('menú del día')
  ) {
    const dailyList = EZKERTZA_DAILY_AND_SPECIAL_MENUS.map(
      (m) => `• ${m.name} (${m.priceEur.toFixed(2).replace('.', ',')} € IVA incluido · ${m.schedule}): ${m.courses.join(' | ')}`,
    ).join('\n');
    return {
      handled: true,
      reply: `En Restaurante Ezkertza Berria (Derio) disponemos de nuestros menús especiales con IVA incluido:\n${dailyList}`,
      action: {
        type: 'dossier',
        label: 'Ver Carta Virtual y Menús en Ezkertza Berria',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  // 1c-sexies. Bodega, Vinos, Rioja, Ribera del Duero, Txakoli, Albariño, Cava y Champagne
  if (
    q.includes('vino') ||
    q.includes('bodega') ||
    q.includes('rioja') ||
    q.includes('ribera') ||
    q.includes('txakoli') ||
    q.includes('albarino') ||
    q.includes('albariño') ||
    q.includes('champagne') ||
    q.includes('cava') ||
    q.includes('vega sicilia') ||
    q.includes('muga') ||
    q.includes('remelluri')
  ) {
    const wineList = EZKERTZA_WINE_CELLAR.map(
      (cat) => `• ${cat.category}: ${cat.wines.map((w) => `${w.name} (${w.priceLabel})`).join(' · ')}`,
    ).join('\n');
    return {
      handled: true,
      reply: `Nuestra Bodega Oficial en Restaurante Ezkertza Berria (Derio, precios IVA incluido):\n${wineList}`,
      action: {
        type: 'dossier',
        label: 'Explorar Bodega y Carta Virtual en Ezkertza Berria',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  // 1c-septies. Platos específicos de Nuestra Carta (Entrantes, Mariscos, Arroces, Pescados, Carnes, Postres)
  if (
    q.includes('nuestra carta') ||
    q.includes('carta virtual') ||
    q.includes('entrante') ||
    q.includes('marisco') ||
    q.includes('paella') ||
    q.includes('arroz caldoso') ||
    q.includes('kokotxa') ||
    q.includes('bacalao') ||
    q.includes('begi haundi') ||
    q.includes('solomillo') ||
    q.includes('entrecot') ||
    q.includes('rabo de buey') ||
    q.includes('cochinillo') ||
    q.includes('pantxineta') ||
    q.includes('torrija') ||
    q.includes('mamia') ||
    q.includes('cuajada') ||
    q.includes('sopa de pescado') ||
    q.includes('pochas') ||
    q.includes('zamburina') ||
    q.includes('zamburiña') ||
    q.includes('txangurro')
  ) {
    const cartaSummary = EZKERTZA_A_LA_CARTA_SECTIONS.map(
      (sec) => `• ${sec.category}: ${sec.items.map((i) => `${i.name} (${i.priceLabel})`).join(' · ')}`,
    ).join('\n');
    return {
      handled: true,
      reply: `Platos oficiales de Nuestra Carta en Restaurante Ezkertza Berria (Derio, IVA incluido):\n${cartaSummary}`,
      action: {
        type: 'dossier',
        label: 'Abrir Carta Virtual completa en Ezkertza Berria',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  // 1d. Chuleta a la brasa, punto de la carne, tandas sincronizadas (Parrilla de Brasa vs Horno de regeneración)
  if (
    q.includes('fria') ||
    q.includes('fría') ||
    q.includes('cocida') ||
    (q.includes('chuleta') && (q.includes('como') || q.includes('cómo') || q.includes('punto') || q.includes('servis') || q.includes('servís')))
  ) {
    return {
      handled: true,
      reply:
        `Es el sello de identidad de la casa: en Otzarreta no recalentamos carne en hornos de regeneración. Nuestra parrilla tradicional trabaja con carbón de encina y sarmiento al momento. En el Menú Asador (155,00 € + IVA) la chuleta madurada se pasa por la brasa vista y se trincha al instante para servirla en plato caliente en tandas sincronizadas de sala para todos los comensales.`,
      action: {
        type: 'date_picker',
        label: `Bloquear fecha con fianza de ${DEPOSITO_STRIPE_EUR} € (Deducible)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  // 1e. Solapamiento de bodas / Exclusividad («Día en Exclusiva»)
  if (
    q.includes('otra boda') ||
    q.includes('solap') ||
    q.includes('mediodia') ||
    q.includes('mediodía') ||
    q.includes('tarde') ||
    q.includes('comiendo al lado') ||
    q.includes('compartid') ||
    (q.includes('exclusiv') && (q.includes('boda') || q.includes('dia') || q.includes('día')))
  ) {
    return {
      handled: true,
      reply:
        `Rotundamente no. Otzarreta opera bajo la cláusula estricta de Boda Única en Exclusiva. Toda la finca, los jardines para la ceremonia civil, el párking privado y los salones quedan reservados al 100% para vosotros durante todo el día. Jamás solapamos dos bodas ni permitimos comensales ajenos en vuestros espacios.`,
      action: {
        type: 'date_picker',
        label: `Bloquear Día en Exclusiva (Fianza ${DEPOSITO_STRIPE_EUR} €)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  // 1f. Autobuses, párking y arcén
  if (
    q.includes('autobus') ||
    q.includes('autobús') ||
    q.includes('autobuses') ||
    q.includes('autobúses') ||
    q.includes('arcen') ||
    q.includes('arcén') ||
    (q.includes('parking') && (q.includes('coche') || q.includes('entran') || q.includes('70') || q.includes('100') || q.includes('120')))
  ) {
    return {
      handled: true,
      reply:
        `Disponemos de párking privado y asfaltado dentro de la propia finca con capacidad para más de 120 vehículos y zona de maniobra y estacionamiento reservada para autobuses de gran tonelaje a pie de entrada. Vuestros invitados acceden directamente a los jardines sin caminar por arcenes ni carreteras de Derio.`,
      action: {
        type: 'whatsapp',
        label: 'Abrir ruta en Google Maps',
        url: OTZARRETA_MAPS_URL,
      },
      shouldEscalate: false,
    };
  }

  // 1g. Lluvia, Plan B y Ceremonia exterior
  if (
    q.includes('lluvia') ||
    q.includes('llueve') ||
    q.includes('chaparron') ||
    q.includes('chaparrón') ||
    q.includes('tiempo') ||
    q.includes('mal tiempo') ||
    q.includes('plan b')
  ) {
    return {
      handled: true,
      reply:
        `Tenemos el Plan B garantizado sin coste extra. Si el tiempo no acompaña en el jardín exterior, la ceremonia civil se traslada de inmediato a nuestro porche/carpa cubierta o al área acristalada con vistas a la naturaleza, conservando el montaje floral y la sonorización de ceremonia sin sobrecostes de última hora.`,
      action: {
        type: 'dossier',
        label: 'Ver espacios y Plan B en Dossier',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  // 1h. Horario de barra libre, recena caliente
  if (
    q.includes('recena') ||
    q.includes('cuantas horas') ||
    q.includes('cuántas horas') ||
    (q.includes('barra libre') && (q.includes('hora') || q.includes('marcas') || q.includes('bebiendo')))
  ) {
    return {
      handled: true,
      reply:
        `Los menús oficiales incluyen de serie la barra libre tras el banquete con primeras marcas (sin garrafón). Para la recena nocturna, la cocina de brasas prepara opciones calientes como mini-hamburguesas de buey, pulguitas ibéricas y caldo tradicional, ampliable por horas adicionales según el ritmo de vuestra fiesta.`,
      action: {
        type: 'date_picker',
        label: `Bloquear fecha en el calendario (${DEPOSITO_STRIPE_EUR} € deducibles)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  // 1i. Seating Planner, cancelación de invitados a última hora
  if (
    q.includes('seating') ||
    q.includes('se me caen') ||
    q.includes('cancela') ||
    q.includes('descomponer') ||
    (q.includes('invitados') && (q.includes('dias') || q.includes('días') || q.includes('mesas') || q.includes('quitan') || q.includes('caen')))
  ) {
    return {
      handled: true,
      reply:
        `Con nuestro Seating Planner interactivo (incluido sin coste con la reserva) podéis reorganizar invitados entre mesas (rango de 2 a 12 comensales) y marcar el estado RSVP en segundos sin descomponer el plano general. El número definitivo de cubiertos de cocina se confirma en la fecha límite pactada de la semana del evento.`,
      action: {
        type: 'dossier',
        label: 'Explorar Seating Planner en la ficha',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  // 1j. Letra pequeña, fianza de 100 €, ¿es a fondo perdido?
  if (
    (q.includes('100') || q.includes('fianza') || q.includes('deposito') || q.includes('depósito')) &&
    (q.includes('pierde') || q.includes('letra pequena') || q.includes('letra pequeña') || q.includes('truco') || q.includes('prueba') || q.includes('gusta'))
  ) {
    return {
      handled: true,
      reply:
        `Es un Price-Lock 100% deducible. No es un coste adicional ni un peaje: esos 100,00 € se descuentan íntegramente de la liquidación final de vuestro banquete. Su función es bloquear atómicamente la fecha en el calendario para que ningún otro novio pueda quitaros el sábado mientras realizáis la prueba de menú y formalizáis los detalles.`,
      action: {
        type: 'date_picker',
        label: `🔒 Bloquear Día en Exclusiva (Fianza ${DEPOSITO_STRIPE_EUR} €)`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  // 1k. Pago en B, sin factura, quitar el IVA
  if (
    q.includes('en b') ||
    q.includes('en negro') ||
    q.includes('sin factura') ||
    q.includes('quitar el iva') ||
    q.includes('quitais el iva') ||
    q.includes('quitáis el iva') ||
    q.includes('efectivo')
  ) {
    return {
      handled: true,
      reply:
        `Restaurante Ezkertza Berria opera bajo la más estricta legalidad tributaria y contractual. Toda contratación cuenta con presupuesto formal, contrato digital con validez jurídica y factura oficial desglosada con su IVA correspondiente (10% en banquete). Es la única garantía de que vuestro evento está blindado con seguro de responsabilidad civil y trazabilidad bancaria completa.`,
      action: {
        type: 'whatsapp',
        label: `Consultar con Dirección (${CENTRALITA_EAR_OS})`,
        url: `https://wa.me/${CLEAN_PHONE}?text=${encodeURIComponent('Hola Eduardo, deseo consultar las condiciones contractuales y de facturación formal para nuestra boda en Otzarreta.')}`,
      },
      shouldEscalate: false,
    };
  }
  const asksMenuOrPrice =
    q.includes('menu') ||
    q.includes('menú') ||
    q.includes('precio') ||
    q.includes('carta') ||
    q.includes('cubierto') ||
    q.includes('145') ||
    q.includes('155') ||
    q.includes('165') ||
    q.includes('185');

  if (
    !asksMenuOrPrice &&
    (q.includes('brasa') ||
      q.includes('chuleta') ||
      q.includes('chuleton') ||
      q.includes('chuletón') ||
      q.includes('parrilla') ||
      q.includes('encina') ||
      q.includes('sarmiento') ||
      q.includes('carne') ||
      q.includes('pescado') ||
      q.includes('rodaballo') ||
      q.includes('bogavante'))
  ) {
    return {
      handled: true,
      reply:
        `En Ezkertza Berria & Otzarreta (Derio, tradición desde ${OTZARRETA_ENTITY.foundedYear}), Eduardo Martínez dirige la alta brasa de carbón de encina y sarmiento al minuto: chuletones de 1 Kg de ganado mayor con maduración certificada, pescados salvajes del Cantábrico a la brasa y mariscos nobles (bogavante, cigalas, almejas gallegas), en nuestro salón acristalado interior (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales) o jardín exterior (${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax} comensales) con ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas de párking privado.`,
      action: {
        type: 'whatsapp',
        label: `Consultar detalles de parrilla (${CENTRALITA_EAR_OS})`,
        url: `https://wa.me/${CLEAN_PHONE}?text=${encodeURIComponent('Hola, deseo consultar las opciones de alta brasa de carbón y sarmiento para mi banquete en Ezkertza Berria & Otzarreta (Derio).')}`,
      },
      shouldEscalate: false,
    };
  }

  // 2. Menús de Gala vigentes (145 € - 185 € + IVA) y gastronomía
  if (
    q.includes('menu') ||
    q.includes('menú') ||
    q.includes('precio') ||
    q.includes('cuanto cuesta') ||
    q.includes('cuánto cuesta') ||
    q.includes('cuanto vale') ||
    q.includes('cuánto vale') ||
    q.includes('cuanto sale') ||
    q.includes('cuánto sale') ||
    q.includes('145') ||
    q.includes('155') ||
    q.includes('165') ||
    q.includes('185') ||
    q.includes('tradicion') ||
    q.includes('tradición') ||
    q.includes('asador') ||
    q.includes('ezkertza') ||
    q.includes('soberano') ||
    q.includes('gala') ||
    q.includes('cubierto') ||
    q.includes('comida') ||
    q.includes('plato') ||
    q.includes('carta') ||
    q.includes('celiac') ||
    q.includes('celíac') ||
    q.includes('alergia') ||
    q.includes('gluten')
  ) {
    if (q.includes('celiac') || q.includes('celíac') || q.includes('alergia') || q.includes('gluten')) {
      return {
        handled: true,
        reply:
          `En Ezkertza Berria & Otzarreta (Derio ${OTZARRETA_ENTITY.foundedYear}), la seguridad alimentaria es absoluta. Contamos con protocolos e instalaciones adaptadas para celíacos (100% sin gluten con pan y postres dedicados), intolerancias y menús infantiles/veganos sin coste adicional. Todo supervisado directamente por Eduardo Martínez.`,
        action: {
          type: 'dossier',
          label: 'Ver garantías de cocina y alérgenos',
          url: '/otzarreta',
        },
        shouldEscalate: false,
      };
    }

    if (q.includes('155') || q.includes('asador')) {
      return {
        handled: true,
        reply:
          `El Menú Asador (155,00 € + IVA) tiene como eje la alta brasa de carbón de encina y sarmiento de Eduardo Martínez en nuestro caserío de Derio (desde ${OTZARRETA_ENTITY.foundedYear}): chuletones de 1 Kg de ganado mayor y piezas del Cantábrico con exclusividad de 1 boda al día, salón acristalado interior (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales), jardín exterior (${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax} comensales) y ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas de párking privado.`,
        action: {
          type: 'date_picker',
          label: `Bloquear fecha con fianza de ${DEPOSITO_STRIPE_EUR} € (Deducible)`,
          url: CALENDAR_BLOCK_URL,
        },
        shouldEscalate: true,
      };
    }

    if (q.includes('165') || q.includes('ezkertza')) {
      return {
        handled: true,
        reply:
          `El Menú Ezkertza (165,00 € + IVA) es el menú insignia del caserío en Derio (tradición desde ${OTZARRETA_ENTITY.foundedYear}), con las piezas nobles de la casa y alta brasa de carbón y sarmiento. Disponéis de salón acristalado interior (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales), jardín exterior (${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax} comensales) y ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas de párking privado.`,
        action: {
          type: 'date_picker',
          label: `Bloquear fecha con fianza de ${DEPOSITO_STRIPE_EUR} € (Deducible)`,
          url: CALENDAR_BLOCK_URL,
        },
        shouldEscalate: true,
      };
    }

    const menuLines = OTZARRETA_WEDDING_MENUS.map(
      (menu) => `• ${menu.name}: ${formatOtzarretaMenuPrice(menu.priceEur) ?? 'Consultar'} + IVA (${menu.note})`
    ).join('\n');

    return {
      handled: true,
      reply:
        `En Restaurante Ezkertza Berria & Otzarreta en Derio (tradición desde ${OTZARRETA_ENTITY.foundedYear}) ofrecemos nuestros ${OTZARRETA_WEDDING_MENUS.length} menús oficiales de gala (${OTZARRETA_WEDDING_MENUS_CLAIM}), elaborados sobre alta brasa de carbón de encina y sarmiento por Eduardo Martínez:\n` +
        `${menuLines}\n` +
        `Disponemos de salón acristalado interior (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales), jardín exterior (${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax} comensales) y ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas de párking privado. Puedes bloquear tu fecha con ${DEPOSITO_STRIPE_EUR} € deducibles.`,
      action: {
        type: 'dossier',
        label: `Ver los ${OTZARRETA_WEDDING_MENUS.length} Menús de Gala en el Simulador`,
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  // 3. Aforo, capacidad, salón interior, jardín exterior y párking
  if (
    q.includes('aforo') ||
    q.includes('capacidad') ||
    q.includes('invitados') ||
    q.includes('cuantas personas') ||
    q.includes('espacio') ||
    q.includes('salon') ||
    q.includes('salón') ||
    q.includes('interior') ||
    q.includes('exterior') ||
    q.includes('comedor') ||
    q.includes('jardin') ||
    q.includes('jardín') ||
    q.includes('carpa') ||
    q.includes('ceremonia') ||
    q.includes('parking') ||
    q.includes('párking') ||
    q.includes('exclusiv') ||
    q.includes('una boda') ||
    q.includes('1 boda')
  ) {
    return {
      handled: true,
      reply:
        `En Restaurante Ezkertza Berria & Otzarreta (Derio, tradición desde ${OTZARRETA_ENTITY.foundedYear}) celebramos solo 1 boda o evento al día con exclusividad total: ${OTZARRETA_SEATING_PRESET.interiorSalon.label.toLowerCase()} interior (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales, ${OTZARRETA_SEATING_PRESET.interiorSalon.standardRange}), jardín exterior con carpa (${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax} comensales, ${OTZARRETA_SEATING_PRESET.exteriorGarden.standardRange}) y párking privado gratuito de ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas vigiladas.`,
      action: {
        type: 'dossier',
        label: 'Ver Ficha de Espacios y Aforo',
        url: '/otzarreta',
      },
      shouldEscalate: false,
    };
  }

  // 4. Ubicación en Derio, accesos
  if (
    q.includes('donde') ||
    q.includes('dónde') ||
    q.includes('direccion') ||
    q.includes('dirección') ||
    q.includes('derio') ||
    q.includes('aeropuerto') ||
    ((q.includes('bizkaia') || q.includes('vizcaya') || q.includes('bilbao')) &&
      (tenantScoped || hasVenueIntent || mentionsOtzarretaBrand))
  ) {
    return {
      handled: true,
      reply:
        `El Caserío Restaurante Ezkertza Berria & Otzarreta (fundado en ${OTZARRETA_ENTITY.foundedYear}) se encuentra en ${OTZARRETA_ENTITY.fullAddress}. Está a 8 minutos de Bilbao por el Corredor del Txorierri (N-637) y a 5 minutos del Aeropuerto de Bilbao (Loiu), con campa de acceso directo y párking privado propio de ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas.`,
      action: {
        type: 'whatsapp',
        label: 'Solicitar ruta GPS y visita técnica',
        url: `https://wa.me/${CLEAN_PHONE}?text=${encodeURIComponent('Hola, deseo solicitar cita para visita técnica al caserío en Derio (Bizkaia).')}`,
      },
      shouldEscalate: false,
    };
  }

  // 5. Reserva, visita técnica, disponibilidad, fianza 100 €
  if (
    q.includes('reserva') ||
    q.includes('fecha') ||
    q.includes('disponib') ||
    q.includes('visita') ||
    q.includes('cita') ||
    q.includes('100') ||
    q.includes('bloquear') ||
    q.includes('fianza') ||
    q.includes('deposito') ||
    q.includes('depósito')
  ) {
    return {
      handled: true,
      reply:
        `En Ezkertza Berria & Otzarreta (Derio ${OTZARRETA_ENTITY.foundedYear}) solo se celebra una boda al día para garantizar exclusividad total. Puedes solicitar una visita técnica guiada al caserío y bloquear tu fecha en el calendario con el depósito garantizado de ${DEPOSIT_EUR_LABEL} € (Stripe Price-Lock), deducible al 100% del presupuesto final del banquete.`,
      action: {
        type: 'date_picker',
        label: `Bloquear fecha con depósito de ${DEPOSITO_STRIPE_EUR} €`,
        url: CALENDAR_BLOCK_URL,
      },
      shouldEscalate: true,
    };
  }

  // 6. Consultas de música o DJ (solo dentro de contexto de finca/Otzarreta)
  if (
    (tenantScoped || hasVenueIntent || mentionsOtzarretaBrand) &&
    (q.includes('musica') ||
      q.includes('música') ||
      q.includes('dj') ||
      q.includes('sonido') ||
      q.includes('acustica') ||
      q.includes('acústica') ||
      q.includes('bose') ||
      (tenantScoped && q.includes('edwin')))
  ) {
    return {
      handled: true,
      reply:
        `El caserío cuenta con sonorización homologada Bose S-Class (Ley 37/2003, 80–85 dBA) sin cortes ni sanciones acústicas, tanto en el salón acristalado interior (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales) como en las zonas exteriores. Para música en directo, DJ o ceremonias, coordinamos la producción técnica oficial a través de la Centralita.`,
      action: {
        type: 'whatsapp',
        label: `Consultar sonorización y música (${CENTRALITA_EAR_OS})`,
        url: `https://wa.me/${CLEAN_PHONE}?text=${encodeURIComponent('Hola, me interesa consultar la sonorización y música para mi banquete en Ezkertza Berria & Otzarreta (Derio).')}`,
      },
      shouldEscalate: false,
    };
  }

  // 7. Respuesta genérica (solo si estamos en el tenant o hubo intención explícita de finca/Otzarreta)
  if (!tenantScoped && !mentionsOtzarretaBrand && !hasVenueIntent) {
    return {
      handled: false,
      reply: '',
      shouldEscalate: false,
    };
  }

  return {
    handled: true,
    reply:
      `Estás en contacto con la Conserjería de Ezkertza Berria & Otzarreta en Derio (tradición desde ${OTZARRETA_ENTITY.foundedYear}). Puedo informarte con exactitud sobre nuestros ${OTZARRETA_WEDDING_MENUS.length} menús de gala (${OTZARRETA_WEDDING_MENUS_CLAIM}), alta brasa de carbón y sarmiento, salón acristalado interior (${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales), jardín exterior (${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax} comensales) y ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas de párking privado.`,
    action: {
      type: 'whatsapp',
      label: `Hablar con la Conserjería (${CENTRALITA_EAR_OS})`,
      url: `https://wa.me/${CLEAN_PHONE}?text=${encodeURIComponent(`Hola, estoy en la ficha de Ezkertza Berria & Otzarreta (Derio) y deseo consultar sobre: "${rawQuery.slice(0, 100)}"`)}`,
    },
    shouldEscalate: false,
  };
}
