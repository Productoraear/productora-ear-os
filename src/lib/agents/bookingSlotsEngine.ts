import { z } from 'zod';
import {
  CENTRALITA_EAR_OS,
  RESERVA_BLOQUEO_PCT,
  SAFE_LCSP_CEILING_EUR,
} from '@/lib/constants/ear-os-ssot';

export type BookingVertical = 'B2G' | 'BODAS' | 'CORPORATIVO' | 'GENERAL';
export type LeadTemperature = 'COLD' | 'WARM' | 'HOT';

export interface BookingSlots {
  currentPath: string;
  vertical: BookingVertical;
  leadTemp: LeadTemperature;
  eventType: string | null;
  city: string | null;
  date: string | null;
  guests: number | null;
  endTime: string | null;
  budgetEur: number | null;
  services: string[];
  explicitSolistaRequested?: boolean;
}

export interface GuidedActionCartItem {
  id: string;
  name: string;
  category: string;
  providerId?: string;
  providerSlug?: string;
  providerName?: string;
  unitPriceEur: number;
  depositPct: number;
  availabilityStatus: 'CONFIRMED' | 'PENDING_PROVIDER';
  description?: string;
}

export interface GuidedActionLink {
  label: string;
  href: string;
  kind: string;
  category?: string;
  cartItem?: GuidedActionCartItem;
}

export const BookingSlotsInputSchema = z
  .object({
    currentPath: z.string().max(180).optional(),
    vertical: z.enum(['B2G', 'BODAS', 'CORPORATIVO', 'GENERAL']).optional(),
    leadTemp: z.enum(['COLD', 'WARM', 'HOT']).optional(),
    eventType: z.string().max(80).nullable().optional(),
    city: z.string().max(80).nullable().optional(),
    date: z.string().max(40).nullable().optional(),
    guests: z.number().int().min(1).max(50000).nullable().optional(),
    endTime: z.string().max(16).nullable().optional(),
    budgetEur: z.number().min(0).max(500000).nullable().optional(),
    services: z.array(z.string().max(60)).max(12).optional(),
    explicitSolistaRequested: z.boolean().optional(),
  })
  .strict();

export type BookingSlotsInput = z.infer<typeof BookingSlotsInputSchema>;

const SPANISH_MONTHS: Record<string, string> = {
  enero: '01',
  febrero: '02',
  marzo: '03',
  abril: '04',
  mayo: '05',
  junio: '06',
  julio: '07',
  agosto: '08',
  septiembre: '09',
  setiembre: '09',
  octubre: '10',
  noviembre: '11',
  diciembre: '12',
};

const KNOWN_CITIES: ReadonlyArray<string> = [
  'Madrid', 'Toledo', 'Barcelona', 'Valencia', 'Sevilla', 'Málaga', 'Malaga',
  'Zaragoza', 'Bilbao', 'Alicante', 'Murcia', 'Córdoba', 'Cordoba', 'Granada',
  'Valladolid', 'Vigo', 'Gijón', 'Gijon', 'Vitoria', 'A Coruña', 'Coruña',
  'Elche', 'Oviedo', 'Badalona', 'Cartagena', 'Terrassa', 'Jerez', 'Sabadell',
  'Móstoles', 'Alcalá de Henares', 'Pamplona', 'Almería', 'Fuenlabrada',
  'Leganés', 'Donostia', 'San Sebastián', 'Getafe', 'Burgos', 'Albacete',
  'Santander', 'Castellón', 'Alcorcón', 'Logroño', 'Badajoz', 'Salamanca',
  'Huelva', 'Marbella', 'Lleida', 'Tarragona', 'León', 'Cádiz', 'Jaén',
  'Ourense', 'Lugo', 'Girona', 'Cáceres', 'Ávila', 'Avila', 'Segovia',
  'Guadalajara', 'Cuenca', 'Ciudad Real', 'Méntrida', 'Mentrida', 'Talavera',
  'Aranjuez', 'Illescas', 'Derio', 'Bizkaia', 'Vizcaya', 'Guipúzcoa', 'Álava',
];

const SERVICE_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: 'DJ', regex: /\b(dj|djs|discom[oó]vil|pinchadiscos)\b/i },
  { label: 'Música', regex: /\b(m[uú]sica|mariachi|mariachis|solista|grupo|orquesta|cantante|banda|serenata)\b/i },
  { label: 'Fotografía', regex: /\b(foto|fotograf[ií]a|fot[oó]grafo|v[ií]deo|vide[oó]grafo|reportaje)\b/i },
  { label: 'Sonido', regex: /\b(sonido|altavoces|equipo\s+de\s+sonido|iluminaci[oó]n|escenario|microfon[ií]a)\b/i },
  { label: 'Finca', regex: /\b(finca|sal[oó]n|restaurante|espacio|recinto|hacienda|palacio)\b/i },
  { label: 'Catering', regex: /\b(catering|banquete|men[uú]|paella|brasas|cocktail|c[oó]ctel)\b/i },
  { label: 'Coordinación', regex: /\b(coordinaci[oó]n|wedding\s+planner|producci[oó]n\s+integral|organizar)\b/i },
];

export const SERVICE_CATEGORY_MAP: Record<string, { slug: string; label: string; cartCategory: string }> = {
  Fotografía: { slug: 'fotografia', label: 'Fotografía', cartCategory: 'fotografia_video' },
  Finca: { slug: 'fincas', label: 'Fincas y espacios', cartCategory: 'finca' },
  DJ: { slug: 'dj', label: 'DJs', cartCategory: 'sonido_audiovisual' },
  Catering: { slug: 'catering', label: 'Catering', cartCategory: 'catering_gastronomia' },
  Sonido: { slug: 'sonido', label: 'Sonido e iluminación', cartCategory: 'sonido_audiovisual' },
  Música: { slug: 'musica', label: 'Música en directo', cartCategory: 'artista' },
  Coordinación: { slug: 'wedding-planner', label: 'Coordinación', cartCategory: 'coordinador_boda' },
};

const EXPLICIT_SOLISTA_REGEX = /\b(solista|edwin|agudelo|tenor|cantante\s+solista)\b/i;

export const SOLISTA_NEGATION_REGEX =
  /\b(?:no\s+(?:quiero|busco|necesito|deseo|me\s+interesa|pongas|incluyas|sugieras)|sin|excepto|menos|nada\s+de|descarta(?:r|ndo)?)\s+(?:(?:un|una|el|la|al|a|los|las)\s+)*(?:solistas?|edwin(?:\s+agudelo)?|agudelo|cantante\s+solista|tenor)\b/i;

const MUSIC_NEGATION_REGEX =
  /\b(?:no\s+(?:quiero|busco|necesito|deseo|me\s+interesa|pongas|incluyas|sugieras)|sin|excepto|menos|nada\s+de|descarta(?:r|ndo)?)\s+(?:(?:un|una|el|la|al|a|los|las)\s+)*(?:m[uú]sica(?:\s+en\s+(?:directo|vivo))?|solistas?|edwin(?:\s+agudelo)?|agudelo|cantante\s+solista|tenor|mariachis?)\b/gi;

export function isSolistaNegated(text: string): boolean {
  return SOLISTA_NEGATION_REGEX.test(text);
}

function stripNegatedClauses(text: string): string {
  return text.replace(MUSIC_NEGATION_REGEX, ' ');
}

export function resolveVerticalFromPathAndText(
  pathname: string,
  allUserText: string
): BookingVertical {
  const path = (pathname || '/').toLowerCase();
  if (path.startsWith('/b2g') || path.startsWith('/ayuntamientos') || path.startsWith('/gobiernos') || path.startsWith('/licitaciones')) {
    return 'B2G';
  }
  if (path.startsWith('/bodas')) {
    return 'BODAS';
  }
  if (/\b(ayuntamiento|concejal[ií]a|licitaci[oó]n|contrato\s+menor|dir3|face|fiestas\s+patronales|diputaci[oó]n|p[uú]blico|institucional)\b/i.test(allUserText)) {
    return 'B2G';
  }
  if (/\b(boda|bodas|novios|ceremonia|banquete|nupcial)\b/i.test(allUserText)) {
    return 'BODAS';
  }
  if (/\b(empresa|corporativo|corporativa|congreso|convenci[oó]n|gala\s+de\s+empresa|team\s+building)\b/i.test(allUserText)) {
    return 'CORPORATIVO';
  }
  return 'GENERAL';
}

function extractEventType(text: string): string | null {
  if (/\b(boda|bodas|nupcial)\b/i.test(text)) return 'Boda';
  if (/\b(ayuntamiento|fiestas\s+patronales|acto\s+municipal|festejo\s+municipal)\b/i.test(text)) return 'Evento institucional';
  if (/\b(empresa|corporativo|congreso|convenci[oó]n|gala\s+corporativa)\b/i.test(text)) return 'Evento corporativo';
  if (/\b(cumplea[nñ]os)\b/i.test(text)) return 'Cumpleaños';
  if (/\b(aniversario|bodas\s+de\s+oro|bodas\s+de\s+plata)\b/i.test(text)) return 'Aniversario';
  if (/\b(serenata|sorpresa)\b/i.test(text)) return 'Serenata / Sorpresa';
  if (/\b(comuni[oó]n|bautizo)\b/i.test(text)) return 'Celebración familiar';
  return null;
}

function extractCity(text: string): string | null {
  for (const city of KNOWN_CITIES) {
    const escaped = city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`(?:^|[^\\p{L}])${escaped}(?:$|[^\\p{L}])`, 'iu');
    if (rx.test(text)) {
      if (city === 'Malaga') return 'Málaga';
      if (city === 'Cordoba') return 'Córdoba';
      if (city === 'Gijon') return 'Gijón';
      if (city === 'Avila') return 'Ávila';
      if (city === 'Mentrida') return 'Méntrida';
      return city;
    }
  }
  return null;
}

function extractIsoDate(text: string): string | null {
  const isoMatch = /\b(202[6-9]|203\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/.exec(text);
  if (isoMatch) return isoMatch[0];

  const dmyMatch = /\b(0?[1-9]|[12]\d|3[01])[\/.-](0?[1-9]|1[0-2])[\/.-](202[6-9]|203\d)\b/.exec(text);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, '0');
    const mm = dmyMatch[2].padStart(2, '0');
    return `${dmyMatch[3]}-${mm}-${dd}`;
  }

  const esMatch = /\b(0?[1-9]|[12]\d|3[01])\s+de\s+([a-záéíóú]+)(?:\s+(?:de|del)\s+(202[6-9]|203\d))?\b/i.exec(text);
  if (esMatch) {
    const monthKey = esMatch[2].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const mm = SPANISH_MONTHS[monthKey];
    if (mm) {
      const dd = esMatch[1].padStart(2, '0');
      const yyyy = esMatch[3] || String(new Date().getUTCFullYear() + 1);
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  return null;
}

function extractGuests(text: string): number | null {
  const m = /\b(\d{1,5})\s*(?:invitados?|personas?|pax|asistentes?|comensales?)\b/i.exec(text);
  if (m) {
    const n = Number.parseInt(m[1], 10);
    if (Number.isFinite(n) && n > 0 && n <= 50000) return n;
  }
  const m2 = /\b(?:para|unas?|unos|aforo\s+de)\s+(\d{2,5})\b/i.exec(text);
  if (m2) {
    const n = Number.parseInt(m2[1], 10);
    if (Number.isFinite(n) && n >= 10 && n <= 50000 && !(n >= 2024 && n <= 2035)) return n;
  }
  return null;
}

function extractEndTime(text: string): string | null {
  const hhmm = /\b([01]?\d|2[0-3]):([0-5]\d)\s*(?:h|hs|am|pm)?\b/i.exec(text);
  if (hhmm) {
    let h = Number.parseInt(hhmm[1], 10);
    const min = hhmm[2];
    if (/pm\b/i.test(hhmm[0]) && h < 12) h += 12;
    if (/am\b/i.test(hhmm[0]) && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${min}`;
  }
  const hastaLas = /\bhasta\s+las?\s+([01]?\d|2[0-3])(?:\s*(?:am|pm|de\s+la\s+madrugada|de\s+la\s+noche))?\b/i.exec(text);
  if (hastaLas) {
    const h = Number.parseInt(hastaLas[1], 10);
    return `${String(h).padStart(2, '0')}:00`;
  }
  return null;
}

function extractBudgetEur(text: string): number | null {
  const euroMatch = /\b(\d{1,3}(?:[.,]\d{3})+|\d{3,6})\s*(?:€|\beurs?\b|\beuros?\b)/i.exec(text);
  if (euroMatch) {
    const normalized = euroMatch[1].replace(/\./g, '').replace(/,/g, '');
    const n = Number.parseInt(normalized, 10);
    if (Number.isFinite(n) && n >= 50 && n <= 500000) return n;
  }
  const budgetWord = /\bpresupuesto(?:\s+(?:medio|aprox|aproximado|de|sobre|unos?))*\s+(\d{1,3}(?:[.,]\d{3})+|\d{3,6})\b/i.exec(text);
  if (budgetWord) {
    const normalized = budgetWord[1].replace(/\./g, '').replace(/,/g, '');
    const n = Number.parseInt(normalized, 10);
    if (Number.isFinite(n) && n >= 50 && n <= 500000) return n;
  }
  return null;
}

function extractServices(text: string): string[] {
  const found: string[] = [];
  for (const item of SERVICE_PATTERNS) {
    if (item.regex.test(text) && !found.includes(item.label)) {
      found.push(item.label);
    }
  }
  return found;
}

const SERVICE_CANONICAL_ALIASES: Record<string, string> = {
  dj: 'DJ',
  djs: 'DJ',
  musica: 'Música',
  'musica en directo': 'Música',
  fotografia: 'Fotografía',
  foto: 'Fotografía',
  fotografo: 'Fotografía',
  video: 'Fotografía',
  videografo: 'Fotografía',
  sonido: 'Sonido',
  iluminacion: 'Sonido',
  finca: 'Finca',
  fincas: 'Finca',
  salon: 'Finca',
  restaurante: 'Finca',
  espacio: 'Finca',
  catering: 'Catering',
  banquete: 'Catering',
  coordinacion: 'Coordinación',
  'wedding planner': 'Coordinación',
};

function normalizeServiceKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function normalizeServiceLabel(raw: string): string {
  const key = normalizeServiceKey(raw);
  return SERVICE_CANONICAL_ALIASES[key] ?? raw.trim();
}

export function dedupeServices(list: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const canonical = normalizeServiceLabel(item);
    const key = normalizeServiceKey(canonical);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(canonical);
  }
  return result;
}

export function mergeBookingSlots(params: {
  incomingSlots?: BookingSlotsInput | null;
  history: ReadonlyArray<{ role: 'user' | 'assistant'; content: string }>;
  currentMessage: string;
  pathname: string;
}): BookingSlots {
  const userTexts = [
    ...params.history.filter((t) => t.role === 'user').map((t) => t.content),
    params.currentMessage,
  ];
  const combined = userTexts.join('\n');
  const incoming = params.incomingSlots ?? {};

  const currentPath =
    (typeof params.pathname === 'string' && params.pathname.trim()) ||
    incoming.currentPath ||
    '/';

  let eventType = incoming.eventType ?? null;
  let city = incoming.city ?? null;
  let date = incoming.date ?? null;
  let guests = incoming.guests ?? null;
  let endTime = incoming.endTime ?? null;
  let budgetEur = incoming.budgetEur ?? null;
  let explicitSolistaRequested = Boolean(incoming.explicitSolistaRequested);
  const serviceList: string[] = dedupeServices(incoming.services ?? []);

  for (const txt of userTexts) {
    eventType = extractEventType(txt) ?? eventType;
    city = extractCity(txt) ?? city;
    date = extractIsoDate(txt) ?? date;
    guests = extractGuests(txt) ?? guests;
    endTime = extractEndTime(txt) ?? endTime;
    budgetEur = extractBudgetEur(txt) ?? budgetEur;
    const negatedHere = isSolistaNegated(txt);
    const cleanTxt = stripNegatedClauses(txt);
    const cleanServices = dedupeServices(extractServices(cleanTxt));
    if (negatedHere) {
      explicitSolistaRequested = false;
      if (!cleanServices.includes('Música')) {
        for (let i = serviceList.length - 1; i >= 0; i -= 1) {
          if (normalizeServiceKey(serviceList[i]) === 'musica') {
            serviceList.splice(i, 1);
          }
        }
      }
    } else if (EXPLICIT_SOLISTA_REGEX.test(cleanTxt)) {
      explicitSolistaRequested = true;
    }
    for (const s of cleanServices) {
      serviceList.push(s);
    }
  }
  const uniqueServices = dedupeServices(serviceList);

  const vertical: BookingVertical =
    currentPath.toLowerCase().startsWith('/b2g') || currentPath.toLowerCase().startsWith('/ayuntamientos')
      ? 'B2G'
      : resolveVerticalFromPathAndText(currentPath, combined);

  if (vertical === 'B2G' && !eventType) {
    eventType = 'Evento institucional';
  }
  if (vertical === 'BODAS' && !eventType) {
    eventType = 'Boda';
  }

  const wantsPayOrBook = /\b(pagar|quiero\s+pagar|stripe|carrito|cerrar|reservar\s+ya|enlace\s+directo|formalizar|bloquear)\b/i.test(
    params.currentMessage
  );
  const filledCount = [eventType, city, date, guests, endTime, budgetEur, uniqueServices.length > 0 ? 's' : null].filter(Boolean).length;
  const leadTemp: LeadTemperature =
    wantsPayOrBook || (Boolean(city) && Boolean(date) && filledCount >= 4)
      ? 'HOT'
      : filledCount >= 2
        ? 'WARM'
        : 'COLD';

  return {
    currentPath,
    vertical,
    leadTemp,
    eventType,
    city,
    date,
    guests,
    endTime,
    budgetEur,
    services: uniqueServices,
    explicitSolistaRequested,
  };
}

export function buildNextStepQuestion(slots: BookingSlots): string | null {
  if (slots.vertical === 'B2G') {
    if (!slots.city) return '¿Para qué ayuntamiento o localidad se planifica el acto?';
    if (!slots.date) return '¿Qué fecha aproximada tenéis prevista para la programación?';
    if (!slots.guests) return '¿Qué aforo estimado y tipo de espacio (plaza, teatro o recinto cerrado) prevéis?';
    if (!slots.budgetEur) return '¿Qué presupuesto orientativo manejáis para esta contratación?';
    return null;
  }

  if (!slots.eventType) return '¿Qué tipo de evento estás organizando (boda, celebración familiar o evento de empresa)?';
  if (!slots.city && !slots.date) return '¿En qué localidad o provincia será y qué fecha aproximada barajáis?';
  if (!slots.city) return '¿En qué localidad o provincia se celebrará el evento?';
  if (!slots.date) return '¿Qué fecha aproximada tenéis prevista?';
  if (slots.services.length === 0 && !slots.budgetEur) {
    return '¿Qué servicios necesitas (música en directo, fotografía, sonido, finca) o qué presupuesto aproximado tienes en mente?';
  }
  if (!slots.guests && !slots.endTime) {
    return '¿Para cuántos invitados aproximadamente sería y hasta qué hora tenéis previsto cerrar?';
  }
  if (!slots.guests) {
    return '¿Para cuántos invitados aproximadamente sería el evento?';
  }
  if (!slots.endTime && !slots.budgetEur) {
    return '¿Hasta qué hora aproximada tenéis previsto cerrar y qué presupuesto orientativo manejáis?';
  }
  if (!slots.endTime) {
    return '¿Hasta qué hora aproximada tenéis previsto cerrar el evento?';
  }
  if (!slots.budgetEur) {
    return '¿Qué presupuesto orientativo manejáis para encajar las opciones?';
  }
  return null;
}

export function buildContextualActionLinks(slots: BookingSlots): GuidedActionLink[] {
  const links: GuidedActionLink[] = [];

  if (slots.vertical === 'B2G') {
    const qs = new URLSearchParams({ vertical: 'ayuntamientos' });
    if (slots.city) qs.set('provincia', slots.city);
    if (slots.date) qs.set('fecha', slots.date);
    if (slots.guests) qs.set('pax', String(slots.guests));
    links.push({
      label: 'Solicitar propuesta institucional',
      href: `/presupuesto?${qs.toString()}`,
      kind: 'b2g_quote',
    });
    links.push({
      label: 'Ver expediente y cobertura municipal',
      href: '/b2g',
      kind: 'b2g_portal',
    });
    return links;
  }

  const mappedServices = slots.services
    .map((s) => ({ raw: s, meta: SERVICE_CATEGORY_MAP[s] }))
    .filter((entry): entry is { raw: string; meta: { slug: string; label: string; cartCategory: string } } => Boolean(entry.meta));

  // Enlaces dinámicos por categoría pedida (cero sesgo a /reservar/solista)
  for (const { meta } of mappedServices.slice(0, 3)) {
    const provQs = new URLSearchParams();
    if (slots.city) provQs.set('provincia', slots.city);
    provQs.set('categoria', meta.slug);
    links.push({
      label: slots.city ? `Ver ${meta.label} en ${slots.city}` : `Ver ${meta.label}`,
      href: `/proveedores?${provQs.toString()}`,
      kind: 'category_catalog',
      category: meta.slug,
    });
  }

  const budgetQs = new URLSearchParams();
  if (slots.city) budgetQs.set('provincia', slots.city);
  if (slots.date) budgetQs.set('fecha', slots.date);
  if (slots.guests) budgetQs.set('pax', String(slots.guests));
  if (slots.eventType) budgetQs.set('evento', slots.eventType.toLowerCase());
  if (mappedServices.length > 0) {
    budgetQs.set('servicios', mappedServices.map((m) => m.meta.slug).join(','));
  }
  const budgetHref = budgetQs.toString() ? `/presupuesto?${budgetQs.toString()}` : '/presupuesto';

  links.push({
    label: slots.city ? `Configurar pack completo en ${slots.city}` : 'Configurar pack completo',
    href: budgetHref,
    kind: 'pack_configurator',
  });

  if (mappedServices.length === 0) {
    const provQs = new URLSearchParams();
    if (slots.city) provQs.set('provincia', slots.city);
    links.push({
      label: slots.city ? `Elegir servicios pieza a pieza en ${slots.city}` : 'Elegir servicios pieza a pieza',
      href: provQs.toString() ? `/proveedores?${provQs.toString()}` : '/proveedores',
      kind: 'piece_by_piece',
    });
  }

  // PROHIBIDO devolver /reservar/solista salvo que el cliente solicite explícitamente un solista o a Edwin Agudelo
  if (slots.explicitSolistaRequested === true) {
    const solQs = new URLSearchParams();
    if (slots.date) solQs.set('date', slots.date);
    if (slots.city) solQs.set('city', slots.city);
    links.push({
      label: slots.date ? `Reservar solista Edwin Agudelo (${slots.date})` : 'Reservar solista Edwin Agudelo',
      href: solQs.toString() ? `/reservar/solista?${solQs.toString()}` : '/reservar/solista',
      kind: 'direct_booking',
    });
  }

  return links;
}

export function buildSlotsSummaryLine(slots: BookingSlots): string {
  const parts: string[] = [];
  if (slots.eventType) parts.push(slots.eventType);
  if (slots.city) parts.push(slots.city);
  if (slots.date) parts.push(slots.date);
  if (slots.guests) parts.push(`${slots.guests} invitados`);
  if (slots.endTime) parts.push(`cierre ${slots.endTime}`);
  if (slots.budgetEur) parts.push(`presupuesto ~${slots.budgetEur.toLocaleString('es-ES')} €`);
  const cleanServices = dedupeServices(slots.services);
  if (cleanServices.length > 0) parts.push(`servicios: ${cleanServices.join(', ')}`);
  return parts.join(' · ');
}

export function buildGuidedReplyFromSlots(params: {
  slots: BookingSlots;
  currentMessage: string;
}): { reply: string; actionLinks: GuidedActionLink[] } {
  const { slots, currentMessage } = params;
  const summary = buildSlotsSummaryLine(slots);
  const actionLinks = buildContextualActionLinks(slots);
  const nextQuestion = buildNextStepQuestion(slots);

  if (slots.vertical === 'B2G') {
    const head = summary
      ? `Datos registrados para tu expediente institucional (${summary}).`
      : 'Atención técnica e institucional para ayuntamientos y administraciones públicas.';
    const body =
      `Preparamos presupuesto cerrado por escrito (techo de contratación directa hasta ${SAFE_LCSP_CEILING_EUR.toLocaleString('es-ES')} €) con equipo técnico propio, documentación fiscal y coordinación con el recinto.`;
    const tail = nextQuestion
      ? nextQuestion
      : `Ya tienes los accesos listos abajo para configurar el expediente o hablar directamente con nuestra Centralita (${CENTRALITA_EAR_OS}).`;
    return {
      reply: `${head}\n\n${body}\n\n${tail}`,
      actionLinks,
    };
  }

  const asksPacksOrPieces = /\b(pack|packs|pieza\s+a\s+pieza|uno\s+a\s+uno|carrito|a[nñ]ad|opciones)\b/i.test(currentMessage);
  const asksPay = /\b(pagar|quiero\s+pagar|stripe|enlace\s+directo|cerrar|formalizar|reservar\s+ya)\b/i.test(currentMessage);
  const depositPctLabel = Math.round(RESERVA_BLOQUEO_PCT * 100);

  if (asksPay) {
    const servicesLabel = slots.services.join(' + ') || 'servicios seleccionados';
    const reply = slots.explicitSolistaRequested
      ? `Tengo todos los datos anotados (${summary}).\n\n` +
        `Tienes dos caminos inmediatos para formalizarlo ahora mismo:\n` +
        `• **Reserva directa de solista Edwin Agudelo (señal del ${depositPctLabel} % deducible)** usando el botón de reserva con tu fecha ya preseleccionada.\n` +
        `• **Carrito mixto o pack coordinado** (${servicesLabel}) para combinar servicios confirmados (pago inmediato) y pendientes (respuesta garantizada en menos de 2 horas).\n\n` +
        `Si prefieres validación humana inmediata antes de pagar, nuestra Centralita (${CENTRALITA_EAR_OS}) te atiende al instante.`
      : `Tengo todos los datos anotados (${summary}).\n\n` +
        `Puedes añadir cada servicio (${servicesLabel}) a tu evento y formalizar en un solo paso:\n` +
        `• **Servicios confirmados:** se pagan ahora con reserva inmediata.\n` +
        `• **Servicios pendientes de disponibilidad:** entran en cola rápida (respuesta garantizada en menos de 2 horas) sin cobro por adelantado hasta confirmación.\n\n` +
        `Usa los botones de abajo para ir directo a cada categoría o al configurador de pack. Centralita: ${CENTRALITA_EAR_OS}.`;
    return { reply, actionLinks };
  }

  if (asksPacksOrPieces) {
    const reply =
      `Con tus datos guardados (${summary}), puedes avanzar de dos formas sin empezar de cero:\n` +
      `1. **Pack coordinado** (combinando ${slots.services.join(' + ') || 'los servicios que necesites'} bajo un mismo presupuesto ajustado a tu horquilla).\n` +
      `2. **Selección pieza a pieza** en nuestro catálogo filtrado${slots.city ? ` para ${slots.city}` : ''}, añadiendo cada proveedor a tu evento.\n\n` +
      `Usa los botones de abajo para abrir directamente cada categoría solicitada.`;
    return { reply, actionLinks };
  }

  const asksRecommendation =
    /\b(recomiend|recomendaci[oó]n|sugier|aconsej|prop[oó]n|qu[eé]\s+(?:me\s+)?conviene|c[oó]mo\s+(?:lo\s+)?organizo|siguiente\s+paso|qu[eé]\s+hago)\b/i.test(
      currentMessage,
    );
  const uniqueServices = dedupeServices(slots.services);
  const hasCompleteBrief = Boolean(
    slots.eventType &&
      slots.city &&
      slots.date &&
      (slots.guests || slots.budgetEur) &&
      uniqueServices.length > 0,
  );

  if (asksRecommendation || hasCompleteBrief) {
    const budgetLink =
      actionLinks.find((l) => l.kind === 'pack_configurator')?.href || '/presupuesto';
    const orderWeight: Record<string, number> = {
      Finca: 1,
      Catering: 2,
      Música: 3,
      DJ: 4,
      Sonido: 5,
      Fotografía: 6,
      Coordinación: 7,
    };
    const ordered = [...uniqueServices].sort(
      (a, b) => (orderWeight[a] ?? 9) - (orderWeight[b] ?? 9),
    );
    const stepDescriptions: Record<string, string> = {
      Finca: 'Primero confirma espacio y disponibilidad de fecha (marca horarios, aforo y montaje).',
      Catering: 'Ajusta menú, alérgenos y tiempos de servicio sobre la fecha del espacio.',
      Música: 'Coordina la música en directo según momento (ceremonia, cóctel o fiesta).',
      DJ: 'Define franja de fiesta y equipo necesario para cerrar con energía.',
      Sonido: 'Dimensiona microfonía y equipo técnico según el espacio y los invitados.',
      Fotografía: 'Bloquea cobertura fotográfica/vídeo desde preparativos hasta fiesta.',
      Coordinación: 'Unifica cronograma y proveedores bajo un solo responsable.',
    };
    const stepsLines =
      ordered.length > 0
        ? ordered
            .map(
              (s, idx) =>
                `${idx + 1}. **${s}:** ${stepDescriptions[s] ?? `Selecciona proveedor de ${s.toLowerCase()} disponible para tu fecha.`}`,
            )
            .join('\n')
        : '1. **Espacio y fecha:** asegura primero la finca o recinto.\n2. **Producción y servicios:** añade música, fotografía o sonido a tu evento según tu prioridad.';
    const followUp = nextQuestion
      ? `\n\nPara afinar aún más el cálculo: ${nextQuestion}`
      : `\n\nPuedes abrir las categorías de abajo para añadir proveedores a **Tu Evento** o cerrar el presupuesto estimado directamente.`;

    return {
      reply:
        `Con lo que me has contado (${summary}), te recomiendo este orden para cerrar sin solapes:\n` +
        `${stepsLines}\n\n` +
        `Tienes tu borrador listo para revisar en **[Configurar presupuesto](${budgetLink})**.${followUp}`,
      actionLinks,
    };
  }

  const reply = nextQuestion
    ? `Perfecto, ya tengo anotado: ${summary}.\n\n${nextQuestion}`
    : `Perfecto, ya tengo el expediente completo (${summary}).\n\nPuedes abrir ahora tu configurador de pack, elegir proveedores pieza a pieza o pasar directo a la reserva con los botones de abajo.`;

  return { reply, actionLinks };
}
