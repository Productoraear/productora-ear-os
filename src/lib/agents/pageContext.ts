/**
 * ════════════════════════════════════════════════════════════════════════════
 * CONTEXTO DE PÁGINA — RESOLUCIÓN DE ENTIDAD EN PANTALLA (S-CLASS)
 * ════════════════════════════════════════════════════════════════════════════
 * Erradica la ceguera contextual del Concierge: cuando el cliente está en una
 * ficha (por ejemplo `/otzarreta`), el agente SÍ tiene datos verificados y no
 * puede responder "no tengo información de ese recinto".
 *
 * CANDADOS DE SEGURIDAD:
 *  1. NUNCA se hace fetch de la URL pegada por el cliente (cero SSRF). Solo se
 *     extrae la RUTA y se resuelve contra el registro canónico en memoria.
 *  2. Si la ruta no está registrada, el contexto es `none` y el prompt prohíbe
 *     inventar datos.
 *  3. Los teléfonos del recinto y del proveedor NO se exponen (doctrina
 *     anti-picaresca): se facilitan únicamente al confirmar.
 *  4. Los hechos del recinto provienen de `OTZARRETA_ENTITY` y `KNOWN_FINCAS`;
 *     los del proveedor, de `public/data/fichas/*.json` (generados por
 *     `scripts/build_provider_fichas.cjs` con `provenanceHash`). Cero
 *     duplicación de datos y cero invención.
 *  5. MÓDULO DE SERVIDOR: `fichaProvider` usa `node:fs`. Jamás importar desde
 *     un Client Component (el bundle del navegador no tiene sistema de ficheros).
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  EZKERTZA_DAILY_AND_SPECIAL_MENUS,
  EZKERTZA_OPENING_HOURS,
  OTZARRETA_COMMUNION_MENUS,
  OTZARRETA_ENTITY,
  OTZARRETA_GROUP_MENUS,
  OTZARRETA_WEDDING_MENUS,
} from '@/lib/constants/otzarreta-entity';
import { EZKERTZA_DERIO_VENUE } from '@/lib/constants/ezkertza-derio-venue';
import { KNOWN_FINCAS } from '@/lib/agents/geo';
import { resolveFichaFromUrlOrText, searchFichasInMemory } from '@/lib/providers/fichaProvider';
import { buildFichaFacts, buildFichaMissing, type ProviderFicha } from '@/lib/providers/providerFichaTypes';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

export type PageEntityKind = 'venue' | 'provider' | 'artist' | 'service' | 'none';

export type PageContextSource = 'pathname' | 'message-url' | 'none';

export interface PageContext {
  readonly kind: PageEntityKind;
  readonly id: string | null;
  readonly name: string;
  readonly municipality: string | null;
  readonly province: string | null;
  /**
   * Gremio/categoría REAL declarada por la fuente (p. ej. `catering` en la URL
   * del perfil del proveedor). `null` si la fuente no la declara: nunca se estima.
   * Es la clave para que el concierge no arrastre el sesgo del roster de artistas.
   */
  readonly category: string | null;
  /**
   * Kilómetros reales desde el Hub Méntrida. `null` = fuera de la matriz
   * conocida: se confirma con GPS/dirección fiscal, jamás se estima a ojo.
   */
  readonly distanceKmFromHub: number | null;
  /** Hechos verificados y publicables (sin datos personales ni teléfonos). */
  readonly facts: readonly string[];
  /** Datos que NO constan en origen y deben cerrarse en visita técnica. */
  readonly missing: readonly string[];
  /** Instrucción obligatoria para el modelo según el tipo de entidad. */
  readonly guidance: string;
  /** Ruta normalizada utilizada (sin host, sin query, sin hash). */
  readonly pathname: string | null;
  readonly source: PageContextSource;
}

const MAX_PATH_CHARS = 300;
const URL_RE: RegExp = /https?:\/\/[^\s<>"')]+/gi;

/** Normaliza una ruta o URL a un `pathname` interno seguro. Nunca fetch. */
export function normalizePathname(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value: string = raw.trim();
  if (value.length === 0 || value.length > 2048) return null;

  let path: string;
  if (/^https?:\/\//i.test(value)) {
    try {
      path = new URL(value).pathname;
    } catch {
      return null;
    }
  } else if (value.startsWith('/')) {
    path = value;
  } else {
    return null;
  }

  const withoutQuery: string = path.split('?')[0].split('#')[0];
  let decoded: string = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    decoded = withoutQuery;
  }

  const collapsed: string = `/${decoded.split('/').filter((part: string) => part.length > 0).join('/')}`
    .replace(/\/{2,}/g, '/')
    .toLowerCase();

  return collapsed.length > 1 && collapsed.length <= MAX_PATH_CHARS ? collapsed : '/';
}

/** Extrae la ruta de la primera URL pegada en el mensaje (sin abrirla). */
export function extractPathFromMessage(message: unknown): string | null {
  if (typeof message !== 'string') return null;
  const match: RegExpMatchArray | null = message.match(URL_RE);
  if (match === null || match.length === 0) return null;
  return normalizePathname(match[0]);
}

/** Sustituye URLs por un marcador antes de analizar inyección/SSRF. */
export function stripUrls(message: string): string {
  return message.replace(URL_RE, ' [url] ');
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function humanizeSlug(slug: string): string {
  return slug
    .split('-')
    .filter((part: string) => part.length > 0)
    .map((part: string) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Gremio REAL del proveedor, extraído del primer segmento de su URL de perfil
 * (`https://www.<portal>/catering/<slug>--e<id>` → `catering`). Cero estimación:
 * si la URL no declara segmento de gremio, devuelve `null`.
 */
function deriveCategoryFromProfileUrl(profileUrl: string): string | null {
  try {
    const segments: string[] = new URL(profileUrl).pathname
      .split('/')
      .filter((segment: string) => segment.length > 0);
    if (segments.length === 0) return null;
    const raw: string = decodeURIComponent(segments[0]).replace(/[-_]+/g, ' ').trim();
    return raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

/** Ficha verificada e integral del restaurante que aparece en `/ezkertza-berria`. */
function buildOtzarretaContext(pathname: string): PageContext {
  const venues = OTZARRETA_ENTITY.affiliatedVenues;
  const derioVenue = venues[0];

  const hoursLabel = EZKERTZA_OPENING_HOURS.map((h) => `${h.days}: ${h.hours}`).join(' · ');
  const dailyMenusLabel = EZKERTZA_DAILY_AND_SPECIAL_MENUS.map(
    (m) => `${m.name} (${String(m.priceEur).replace('.', ',')} € IVA incl., ${m.schedule.toLowerCase()})`,
  ).join(' · ');
  const groupPrices = OTZARRETA_GROUP_MENUS.map((m) => m.priceEur);
  const groupMin = Math.min(...groupPrices);
  const groupMax = Math.max(...groupPrices);
  const communionAdultPrices = OTZARRETA_COMMUNION_MENUS.filter((m) => !m.name.toLowerCase().includes('niñ')).map(
    (m) => m.price2026Eur,
  );
  const communionMin = Math.min(...communionAdultPrices);
  const communionMax = Math.max(...communionAdultPrices);
  const weddingMenusLabel = OTZARRETA_WEDDING_MENUS.map(
    (m) => `${m.name} (${m.priceEur ?? 0} € + IVA)`,
  ).join(', ');

  const facts: string[] = [];
  if (derioVenue) {
    facts.push(
      `Restaurante y caserío asador Ezkertza Berria (Santo Domingo Hiribidea, 13 · 48160 Derio, Bizkaia · a 8 min de Bilbao y 5 min del aeropuerto de Loiu; valoración ${EZKERTZA_DERIO_VENUE.rating.toFixed(1).replace('.', ',')}/5 en ${EZKERTZA_DERIO_VENUE.reviewCount} reseñas). Tradición vasca desde ${OTZARRETA_ENTITY.foundedYear}, cocina de brasa al carbón de encina y sarmiento dirigida por Eduardo Martínez.`,
    );
  }
  facts.push(
    `Horarios (abiertos todos los días): ${hoursLabel}. Cafetería y terraza Chill Out desde apertura; se puede comer a diario sin reserva si hay disponibilidad.`,
    `Restaurante diario, asador y carta: ${dailyMenusLabel}. Carta de entrantes, mariscos, arroces por encargo, pescados salvajes del Cantábrico (rodaballo, lubina, rape, merluza, bacalao), carnes a la brasa (chuleta gallega 45 €/kg, chuletón 45 días 65 €/kg, solomillo, entrecot), postres caseros (8 €) y bodega. Opciones sin gluten/celíacos y menú vegano.`,
    `Comidas de empresa y grupos (8 a 50+ comensales): ${OTZARRETA_GROUP_MENUS.length} menús oficiales de ${groupMin} € a ${groupMax} €, salones climatizados, Wi-Fi gratuito y parking privado gratuito a 5 min del aeropuerto.`,
    `Comuniones, bautizos y celebraciones familiares: menús de adultos de ${communionMin} € a ${communionMax} € (Paloma, Gorbea, Unbe, Serantes, Akarlanda), Menú Infantil (37 €) y Plato Combinado 0–5 años (25 €). Campa con columpios, tronas, cambiadores y animación opcional (mago, hinchable, candy bar).`,
    `Bodas (SOLO citar si preguntan por bodas): ${weddingMenusLabel}; 1 boda al día en exclusiva, jardines con carpa para ceremonia civil, Seating Planner (/seating-planner) y 3% descuento para novios.`,
    `Espacios, parking y accesibilidad: salón acristalado (50–200 comensales), jardines y carpa (hasta ${derioVenue?.capacityPax ?? 350} comensales), más de ${OTZARRETA_ENTITY.parkingSpaces} plazas de parking privado gratuito (coches y autobuses), ascensor PMR y recinto pet-friendly.`,
    `Reservas: mesa diaria o eventos a través de Conserjería (${CENTRALITA_EAR_OS}); en eventos y celebraciones se valida fecha, se concierta visita y se bloquea con señal de ${DEPOSITO_STRIPE_EUR} € (100% deducible).`,
  );

  return {
    kind: 'venue',
    id: 'restaurante-ezkertza-berria',
    name: 'Restaurante Ezkertza Berria',
    municipality: 'Derio',
    province: 'Bizkaia',
    category: 'restaurantes',
    distanceKmFromHub: null,
    facts,
    missing: [
      'disponibilidad real de la fecha solicitada',
      'distribución exacta de salón para el grupo',
      'hora límite de música aplicable en evento privado',
    ],
    guidance:
      'Atiendes en Restaurante Ezkertza Berria (Derio, Bizkaia): restaurante diario de carta y asador, comidas de empresa/grupos, comuniones/celebraciones familiares Y bodas. NO eres solo un salón de bodas. BREVEDAD ESTRICTA: responde SOLO a lo que pregunta el cliente en 2–4 líneas breves (máx. ~350 caracteres) y máximo 1 pregunta natural de seguimiento. PROHIBIDO mencionar bodas o precios de boda (145–185 €) si el cliente no pregunta por bodas. Nunca sueltes listas largas ni datos no pedidos (parking, aforos) en un saludo simple. Canaliza reservas a Conserjería (+34 693 693 048) sin exponer teléfonos directos del restaurante.',
    pathname,
    source: 'pathname',
  };
}

function buildVenueFromKnownFinca(name: string, pathname: string, source: PageContextSource): PageContext {
  return {
    kind: 'venue',
    id: `finca-${slugify(name)}`,
    name,
    municipality: null,
    province: null,
    category: 'fincas',
    distanceKmFromHub: null,
    facts: [
      `${name} pertenece a la red de recintos homologados S-Class de Productora EAR.`,
      'La visita técnica valida aforo real, acometida eléctrica, horario límite y rider acústico.',
    ],
    missing: ['aforo real', 'horario límite de música', 'condiciones de exclusividad', 'disponibilidad de fecha'],
    guidance:
      'Recinto homologado de la red. Confirma con la dirección los datos no publicados; no inventes cifras ni prometas viabilidad acústica sin visita técnica.',
    pathname,
    source,
  };
}

/**
 * Ficha real de un proveedor (marketplace absorbido): grounding extremo.
 * Los hechos nacen de `public/data/fichas/*.json` con `provenanceHash`; el
 * teléfono nunca se escribe en el prompt (fail-closed en `buildFichaFacts`).
 */
function buildProviderContext(ficha: ProviderFicha, pathname: string, source: PageContextSource): PageContext {
  return {
    kind: 'provider',
    id: ficha.key,
    name: ficha.name,
    municipality: ficha.municipality.length > 0 ? ficha.municipality : null,
    province: ficha.province.length > 0 ? ficha.province : null,
    // Gremio REAL del proveedor: campo de la ficha o segmento de su URL de perfil.
    category: ficha.category.trim().length > 0 ? ficha.category.trim() : deriveCategoryFromProfileUrl(ficha.profileUrl),
    // El origen fiscal del proveedor se confirma con su dirección: nunca se estima.
    distanceKmFromHub: null,
    facts: buildFichaFacts(ficha),
    missing: buildFichaMissing(ficha),
    guidance:
      'Estás ante la ficha REAL de un proveedor del directorio. Usa sus datos verificados con naturalidad. No inventes aforo, disponibilidad, horarios ni condiciones que no figuren en los hechos. No publiques teléfonos ni emails directos del proveedor: se entregan al confirmar la reserva con la coordinación integral y seguro incluido.',
    pathname,
    source,
  };
}

function resolveByPathname(pathname: string, source: PageContextSource): PageContext | null {
  // 1. Grupo hostelero Otzarreta / Ezkertza Berria (ficha curada con provenance).
  if (
    pathname === '/ezkertza-berria' ||
    pathname.startsWith('/ezkertza-berria/') ||
    pathname.includes('ezkertza') ||
    pathname.includes('otzarreta') ||
    pathname === '/fincas/restaurante-eduardo-martinez' ||
    pathname.startsWith('/fincas/restaurante-eduardo-martinez/')
  ) {
    return { ...buildOtzarretaContext(pathname), source };
  }

  // 2. Red de fincas homologadas: /fincas/<slug>
  if (pathname.startsWith('/fincas')) {
    const slug: string = pathname.replace(/^\/fincas\/?/, '');
    const match: string | undefined = KNOWN_FINCAS.find((finca: string) => slugify(finca) === slug);
    if (match !== undefined) return buildVenueFromKnownFinca(match, pathname, source);
  }

  // 3. Perfil de artista: /artistas/<slug>
  if (pathname.startsWith('/artistas')) {
    const slug: string = pathname.replace(/^\/artistas\/?/, '');
    if (slug.length > 0) {
      const name: string = /edwin-agudelo/.test(slug) ? 'Edwin Agudelo' : humanizeSlug(slug);
      return {
        kind: 'artist',
        id: `artist-${slug}`,
        name,
        municipality: null,
        province: null,
        category: 'música en directo',
        distanceKmFromHub: null,
        facts: [
          `${name} forma parte del roster oficial de Productora EAR.`,
          `Tarifa base del solista: ${TARIFA_BASE_SOLISTA_EUR} €. Depósito de bloqueo: ${DEPOSITO_STRIPE_EUR} € (100% deducible).`,
        ],
        missing: ['disponibilidad de la fecha', 'formato definitivo'],
        guidance:
          'Ficha de artista del roster. Usa la tarifa SSOT y ofrece bloqueo con depósito; no inventes cachés ni condiciones no publicadas.',
        pathname,
        source,
      };
    }
  }

  // 4. Terminal de reserva: /reservar/solista
  if (pathname.startsWith('/reservar')) {
    return {
      kind: 'service',
      id: 'reserva-solista',
      name: 'Reserva del Solista Edwin Agudelo',
      municipality: null,
      province: null,
      category: 'música en directo',
      distanceKmFromHub: null,
      facts: [
        `Tarifa base: ${TARIFA_BASE_SOLISTA_EUR} €.`,
        `Logística: primeros ${LOGISTICA_KM_EXENTOS} km incluidos desde el Hub Méntrida; después ${LOGISTICA_EUR_PER_KM.toFixed(2).replace('.', ',')} €/km.`,
        `Depósito de bloqueo: ${DEPOSITO_STRIPE_EUR} €, 100% deducible del total.`,
      ],
      missing: ['fecha', 'localidad del evento', 'número de invitados'],
      guidance:
        'Terminal de reserva. Pide los datos que falten de uno en uno y ofrece el bloqueo con depósito; usa siempre las cifras del SSOT.',
      pathname,
      source,
    };
  }

  // 5. Ficha de proveedor del marketplace: /proveedores/<slug> y URLs --e<id>
  if (pathname.startsWith('/proveedores') || /--e\d{3,}/.test(pathname)) {
    const ficha: ProviderFicha | null = resolveFichaFromUrlOrText(pathname);
    if (ficha !== null) return buildProviderContext(ficha, pathname, source);
  }

  return null;
}

/**
 * Resuelve la entidad en pantalla a partir del `pathname` del cliente, de una
 * URL pegada en el mensaje (`fromMessage`) o de la búsqueda semántica en memoria
 * cuando el usuario pregunta por un recinto/municipio desde una ruta genérica.
 */
export function resolvePageContext(input: { pathname?: unknown; message?: unknown }): PageContext {
  const fromBody: string | null = normalizePathname(input.pathname);
  const fromMessage: string | null = extractPathFromMessage(input.message);

  // Si el usuario pegó explícitamente una URL en el chat, esa URL tiene prioridad.
  if (fromMessage !== null && fromMessage !== '/') {
    const resolvedFromMsg: PageContext | null = resolveByPathname(fromMessage, 'message-url');
    if (resolvedFromMsg !== null) return resolvedFromMsg;
  }

  if (fromBody !== null) {
    const resolvedFromBody: PageContext | null = resolveByPathname(fromBody, 'pathname');
    if (resolvedFromBody !== null) return resolvedFromBody;
  }

  const pathname: string | null = fromBody ?? fromMessage;
  const source: PageContextSource =
    fromBody !== null ? 'pathname' : fromMessage !== null ? 'message-url' : 'none';

  // Búsqueda inteligente en memoria cuando no estamos en una ficha fija pero el
  // cliente pregunta por un restaurante, finca o proveedor concreto o por zona.
  const rawMessage: string = typeof input.message === 'string' ? input.message.trim() : '';
  if (rawMessage.length >= 3) {
    const lowerMsg: string = rawMessage
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    // 1. Mención directa a Otzarreta / Ezkertza / Derio / Txorierri / Mungia / Uribe Kosta
    //    o consulta de restaurante/finca en Bizkaia / Bilbao.
    //    No capturar búsquedas de otros gremios ("fotografo para boda en Bilbao") salvo
    //    mención explícita de recinto o marca Otzarreta/Ezkertza.
    const explicitBrandMatch: boolean = /\b(otzarreta|ezkertza)\b/.test(lowerMsg);
    const explicitVenueNoun: boolean =
      /\b(finca|fincas|restaurante|restaurantes|resturante|banquete|banquetes|caserio|caserios|asador|asadores|salon|salones|catering)\b/.test(
        lowerMsg,
      );
    const asksForNonVenueService: boolean =
      /\b(fotografo|fotografos|fotografia|videografo|videografos|videografia|fotomaton|fotomatones|floristeria|floristerias|florista|flores|peluqueria|maquillaje|maquilladora|vestido|vestidos|traje|trajes|joyeria|invitaciones|wedding\s*planner|limusina|limusinas|autobus|autobuses|dj|djs|discomovil|mariachi|mariachis|orquesta|violinista|musico|musicos|musica)\b/.test(
        lowerMsg,
      );
    const matchesBasqueGeoOrIntent: boolean =
      /\b(derio|txorierri|loiu|sondika|zamudio|lezama|larrabetzu|mungia|uribe\s*kosta|sopela|plentzia|gorliz)\b/.test(lowerMsg) ||
      (/\b(bizkaia|vizcaya|bilbao|getxo|barakaldo|galdakao|basauri|erandio|durango|amorebieta|portugalete|santurtzi)\b/.test(lowerMsg) &&
        /\b(finca|fincas|restaurante|restaurantes|resturante|banquete|banquetes|cena|menu|menus|boda|bodas|evento|eventos|caserio|caserios|comida|comidas|comunion|comuniones|celebracion|celebraciones|catering|asador|salon|salones|invitados|comensales|alquilar|contratar)\b/.test(
          lowerMsg,
        ));
    const mentionsFlagshipBasque: boolean =
      explicitBrandMatch || (matchesBasqueGeoOrIntent && (!asksForNonVenueService || explicitVenueNoun));

    if (mentionsFlagshipBasque) {
      return {
        ...buildOtzarretaContext(pathname ?? '/ezkertza-berria'),
        source: fromMessage !== null ? 'message-url' : source,
      };
    }

    // 2. Búsqueda de fichas verificadas en memoria por municipio, provincia o nombre.
    //    Solo se activa con un SUSTANTIVO de recinto/proveedor explícito. Términos
    //    genéricos de servicio ("música", "gala", "evento", "proveedor") NO bastan:
    //    emparejaban "gala corporativa" con "Gala Peluquería" (incoherencia de intención).
    const asksForProviderOrVenue: boolean =
      /\b(restaurante|restaurantes|resturante|finca|fincas|catering|fotografo|fotografos|fotografia|videografo|videografos|floristeria|floristerias|salon|salones|bodega|hotel|masia|casona|pazo|castillo)\b/.test(
        lowerMsg,
      );
    if (asksForProviderOrVenue) {
      const matches: readonly ProviderFicha[] = searchFichasInMemory(rawMessage, 3);
      if (matches.length > 0) {
        const primary: ProviderFicha = matches[0];
        const baseCtx: PageContext = buildProviderContext(primary, pathname ?? `/proveedores/${primary.slug}`, source);
        const isSingleProviderPage = Boolean(pathname && pathname.startsWith('/proveedores/'));
        if (matches.length === 1 || isSingleProviderPage) return baseCtx;
        const extraFacts: string[] = matches.slice(1).map((item: ProviderFicha) => {
          const loc: string = [item.municipality, item.province].filter(Boolean).join(', ');
          const price: string = item.priceEur !== null ? ` · desde ${item.priceEur} €` : item.priceRange ? ` · ${item.priceRange}` : '';
          return `Alternativa verificada en la zona: ${item.name} (${item.category || 'eventos'}${loc ? ` · ${loc}` : ''}${price}).`;
        });
        return {
          ...baseCtx,
          facts: [...baseCtx.facts, ...extraFacts],
        };
      }
    }
  }

  return {
    kind: 'none',
    id: null,
    name: '',
    municipality: null,
    province: null,
    category: null,
    distanceKmFromHub: null,
    facts: [],
    missing: [],
    guidance:
      'No hay ficha verificada de la página activa. No inventes datos del recinto: pide la localidad y ofrece visita técnica y coordinación con la dirección.',
    pathname,
    source,
  };
}

/**
 * Bloque de prompt con la ficha verificada. Si no hay entidad, devuelve cadena
 * vacía (el prompt base ya prohíbe inventar).
 */
export function buildPageContextBlock(context: PageContext): string {
  if (context.kind === 'none' || context.facts.length === 0) return '';

  const facts: string = context.facts.map((fact: string) => `- ${fact}`).join('\n');
  const missing: string =
    context.missing.length > 0
      ? `\nDatos NO publicados (se cierran en visita técnica): ${context.missing.join('; ')}.`
      : '';
  const distance: string =
    context.distanceKmFromHub === null
      ? 'Desplazamiento: fuera de la matriz del Hub Méntrida; se confirma con GPS real y dirección del evento (no estimes kilómetros).'
      : `Desplazamiento: ${context.distanceKmFromHub} km desde el Hub Méntrida.`;

  // PEAJE SOBERANO: ni el recinto ni el proveedor entregan su línea al cliente.
  const peaje: string =
    context.kind === 'venue'
      ? `\nCanal único de contratación: Conserjería EAR OS (${CENTRALITA_EAR_OS}). PROHIBIDO facilitar teléfonos o emails del recinto o del proveedor aunque el cliente los pida expresamente: se entregan al confirmar la visita técnica. Nunca copies una línea del recinto desde el HTML, el JSON-LD o cualquier fuente de la web.`
      : context.kind === 'provider'
        ? `\nCanal único de contratación: Conserjería EAR OS (${CENTRALITA_EAR_OS}). PROHIBIDO escribir el teléfono o el email del proveedor aunque el cliente los pida: se entregan al confirmar la reserva con depósito.`
        : '';

  const categoryLine: string =
    context.category !== null && context.category.length > 0
      ? `\n- Gremio/categoría publicada en la fuente: ${context.category}.`
      : '';

  return `## FICHA VERIFICADA — ENTIDAD EN PANTALLA (USO OBLIGATORIO)
- Entidad: ${context.name} (${context.kind}).
- Ubicación: ${context.municipality ?? 'no confirmada'}${context.province ? ` · ${context.province}` : ''}.${categoryLine}
- ${distance}
${facts}${missing}${peaje}

${context.guidance}
PROHIBIDO responder "no tengo datos/información de ese recinto": la ficha anterior ES el dato verificado. Si algo no figura en la ficha, dilo expresamente como "eso se confirma en visita técnica".`;
}

