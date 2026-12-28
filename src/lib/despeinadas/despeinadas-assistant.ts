import {
  OFFICIAL_SERVICES,
  type DespeinadasServiceItem,
} from '@/components/despeinadas/despeinadas-catalog';

/**
 * ASISTENTE DEDICADO · DESPEINADAS ESTILISTAS (MÉNTRIDA)
 * ────────────────────────────────────────────────────────────────────────────
 * Módulo aislado para la demo real de María Teresa Fernández (Tere).
 * No importa SSOT comercial ni menciona servicios ajenos al salón.
 * Lee directamente los 85 servicios oficiales de `OFFICIAL_SERVICES`.
 */

export const DESPEINADAS_SALON_PROFILE = {
  name: 'Despeinadas Estilistas',
  owner: 'María Teresa Fernández (Tere)',
  address: 'Avda. Félix Arranz, 12–13, 45930 Méntrida (Toledo)',
  phoneDisplay: '925 573 340',
  phoneHref: 'tel:+34925573340',
  whatsappNote: 'confirmación directa con Tere por teléfono o WhatsApp',
  scheduleSummary:
    'Lunes, Miércoles, Jueves y Viernes de 09:00 a 20:30 · Sábados de 09:00 a 14:00 (martes: confirmar apertura bajo cita previa en el 925 573 340).',
  specialtiesSummary:
    'peluquería unisex, colorimetría, mechas Balayage, Babylights, baños de color y brillo, cortes (mujer, caballero y niños) y tratamientos faciales y corporales',
} as const;

export type DespeinadasIntent =
  | 'combined_services'
  | 'appointment_request'
  | 'schedule'
  | 'location_contact'
  | 'general_welcome';

export interface DespeinadasActionLink {
  readonly label: string;
  readonly href: string;
  readonly kind: 'phone';
}

export interface DespeinadasCalendarSnapshot {
  readonly blockedDates: readonly string[];
  readonly confirmedDates: readonly string[];
  readonly reservedSlots: Readonly<Record<string, readonly string[]>>;
}

export interface DespeinadasAssistantResult {
  readonly reply: string;
  readonly intent: DespeinadasIntent;
  readonly needsTereConfirmation: boolean;
  readonly calendarConnected: boolean;
  readonly queriedDateIso?: string | null;
  readonly actionLinks: readonly DespeinadasActionLink[];
}

export interface DespeinadasContextInput {
  readonly pathname?: string | null;
  readonly currentPath?: string | null;
  readonly providerSlug?: string | null;
  readonly referer?: string | null;
  readonly pageContext?: {
    readonly pathname?: unknown;
    readonly id?: unknown;
    readonly slug?: unknown;
  } | null;
}

function normalizePath(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return new URL(trimmed).pathname.toLowerCase();
    }
  } catch {
    // Ignore malformed URL and fall back to string prefix check.
  }
  return trimmed.toLowerCase();
}

function matchesDespeinadasSlug(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const s = raw.trim().toLowerCase();
  return s === 'despeinadas' || s === 'despeinadas-estilistas';
}

export function isDespeinadasContext(input: DespeinadasContextInput): boolean {
  const candidates = [
    normalizePath(input.pathname),
    normalizePath(input.currentPath),
    normalizePath(input.pageContext?.pathname),
    normalizePath(input.referer),
  ];
  if (candidates.some((p) => p === '/despeinadas' || p.startsWith('/despeinadas/'))) {
    return true;
  }
  return (
    matchesDespeinadasSlug(input.providerSlug) ||
    matchesDespeinadasSlug(input.pageContext?.id) ||
    matchesDespeinadasSlug(input.pageContext?.slug)
  );
}

const DEFAULT_ACTIONS: readonly DespeinadasActionLink[] = [
  {
    label: 'Llamar a Despeinadas Estilistas (925 573 340)',
    href: DESPEINADAS_SALON_PROFILE.phoneHref,
    kind: 'phone',
  },
];

function extractMissingBookingFields(text: string): string[] {
  const missing: string[] = [];
  const hasPhone = /(?:\+?\d[\d\s-]{7,13}\d)/.test(text);
  const hasName = /\b(?:me\s+llamo|soy)\s+[a-záéíóúñ]{2,}/i.test(text);
  const hasDayOrSlot =
    /\b(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|hoy|ma[nñ]ana|pasado\s+ma[nñ]ana|por\s+la\s+ma[nñ]ana|por\s+la\s+tarde|tarde|noche|\d{1,2}[:.]\d{2}|\d{1,2}\s+de\s+[a-záéíóú]+)\b/i.test(
      text,
    );
  if (!hasDayOrSlot) missing.push('día y franja horaria preferida');
  if (!hasName) missing.push('tu nombre');
  if (!hasPhone) missing.push('tu teléfono de contacto');
  return missing;
}

const SPANISH_MONTHS: Readonly<Record<string, number>> = {
  enero: 0,
  febrero: 1,
  marzo: 2,
  abril: 3,
  mayo: 4,
  junio: 5,
  julio: 6,
  agosto: 7,
  septiembre: 8,
  setiembre: 8,
  octubre: 9,
  noviembre: 10,
  diciembre: 11,
};

const WEEKDAY_MAP: Readonly<Record<string, number>> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

function toIsoLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoLocal(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function buildHalfHourSlots(startHour: number, startMin: number, endHour: number, endMin: number, stepMin = 30): string[] {
  const out: string[] = [];
  let cur = startHour * 60 + startMin;
  const end = endHour * 60 + endMin;
  while (cur <= end) {
    out.push(`${String(Math.floor(cur / 60)).padStart(2, '0')}:${String(cur % 60).padStart(2, '0')}`);
    cur += stepMin;
  }
  return out;
}

function getBaseSlotsForDate(iso: string): { slots: string[]; closed: boolean; tuesdayPending: boolean } {
  const dt = parseIsoLocal(iso);
  if (!dt) return { slots: [], closed: true, tuesdayPending: false };
  const dow = dt.getDay();
  if (dow === 0) return { slots: [], closed: true, tuesdayPending: false };
  if (dow === 6) return { slots: buildHalfHourSlots(9, 0, 13, 30, 30), closed: false, tuesdayPending: false };
  if (dow === 2) return { slots: [], closed: true, tuesdayPending: false };
  return { slots: buildHalfHourSlots(9, 0, 20, 0, 30), closed: false, tuesdayPending: false };
}

function resolveRequestedDateIso(text: string): string | null {
  const normalized = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const isoMatch = /\b(202[6-9]|203\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/.exec(normalized);
  if (isoMatch) return isoMatch[0];

  const dmyMatch = /\b(0?[1-9]|[12]\d|3[01])[\/.-](0?[1-9]|1[0-2])[\/.-](202[6-9]|203\d)\b/.exec(normalized);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;

  const now = new Date();
  now.setHours(12, 0, 0, 0);

  // Fechas en español tipo "5 de enero" o "15 de agosto de 2027"
  const esMatch = /\b(0?[1-9]|[12]\d|3[01])\s+de\s+([a-z]+)(?:\s+(?:de|del)\s+(202[6-9]|203\d))?\b/.exec(normalized);
  if (esMatch) {
    const monthIndex = SPANISH_MONTHS[esMatch[2]];
    if (monthIndex !== undefined) {
      const day = Number(esMatch[1]);
      let year = esMatch[3] ? Number(esMatch[3]) : now.getFullYear();
      const candidate = new Date(year, monthIndex, day, 12, 0, 0);
      if (!esMatch[3] && candidate < now) {
        year += 1;
      }
      const resolved = new Date(year, monthIndex, day, 12, 0, 0);
      if (resolved.getMonth() === monthIndex && resolved.getDate() === day) {
        return toIsoLocal(resolved);
      }
    }
  }

  // Quitar expresiones horarias ("por la mañana", "a la mañana", "de la mañana") antes de buscar "mañana" (= día siguiente)
  const withoutDayPart = normalized.replace(/\b(?:por|a|en|de)\s+la\s+manana\b/g, ' ');

  if (/\bpasado\s+manana\b/.test(withoutDayPart)) {
    now.setDate(now.getDate() + 2);
    return toIsoLocal(now);
  }
  if (/\bmanana\b/.test(withoutDayPart)) {
    now.setDate(now.getDate() + 1);
    return toIsoLocal(now);
  }
  if (/\bhoy\b/.test(withoutDayPart)) {
    return toIsoLocal(now);
  }
  for (const [name, targetDow] of Object.entries(WEEKDAY_MAP)) {
    if (new RegExp(`\\b${name}\\b`).test(withoutDayPart)) {
      const diff = (targetDow - now.getDay() + 7) % 7 || 7;
      now.setDate(now.getDate() + diff);
      return toIsoLocal(now);
    }
  }
  return null;
}

function resolveRequestedTimeSlot(text: string): string | null {
  const m = /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(text);
  if (!m) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s@]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatServicePrice(item: DespeinadasServiceItem): string {
  if (item.priceCents === null) return 'Consultar';
  const euros = item.priceCents / 100;
  const formatted = Number.isInteger(euros)
    ? `${euros} €`
    : `${euros.toFixed(2).replace('.', ',')} €`;
  return item.isFrom ? `desde ${formatted}` : formatted;
}

const SERVICE_KEYWORD_MATCHERS: ReadonlyArray<{ id: string; regex: RegExp }> = [
  { id: 'corte-senora', regex: /\bcorte\s+(?:de\s+)?(?:senora|mujer|chica)\b/ },
  { id: 'corte-hombre-barba', regex: /\b(?:corte|cortar).{0,20}\bbarba\b|\bbarba\b/ },
  { id: 'corte-hombre-disenos', regex: /\bcorte.{0,20}\bdisenos?\b/ },
  { id: 'corte-hombre', regex: /\bcorte\s+(?:de\s+)?(?:hombre|caballero|chico)\b/ },
  { id: 'corte-nino-diseno', regex: /\bcorte.{0,15}\bnin[oa@]\b.{0,15}\bdisenos?\b/ },
  { id: 'corte-nino', regex: /\bcorte\s+(?:de\s+)?nin[oa@s]?\b/ },
  { id: 'mechas-balayage', regex: /\bbalayage|babylights?\b/ },
  { id: 'mechas-larga', regex: /\bmechas?.{0,15}larg[ao]\b/ },
  { id: 'mechas-media', regex: /\bmechas?.{0,15}media\b/ },
  { id: 'mechas-corto', regex: /\bmechas?.{0,15}cort[ao]\b/ },
  { id: 'mechas-zona', regex: /\bmechas?\b/ },
  { id: 'tinte-raiz-normal', regex: /\btinte\s+raiz\b/ },
  { id: 'tinte-media', regex: /\btinte\s+media\b/ },
  { id: 'tinte-larga', regex: /\btinte.{0,15}larg[ao]\b/ },
  { id: 'tinte-completo-corto', regex: /\btinte\b/ },
  { id: 'tinte-sin-amoniaco', regex: /\bsin\s+amoniaco\b/ },
  { id: 'cap-alisados', regex: /\balisados?\b/ },
  { id: 'cap-botox', regex: /\bbotox\s+capilar\b/ },
  { id: 'cap-blindaje', regex: /\bblindaje\b/ },
  { id: 'cap-hidratacion', regex: /\bhidratacion\b/ },
  { id: 'novia-prueba', regex: /\bprueba\s+(?:de\s+)?novia\b/ },
  { id: 'novia-recogidos', regex: /\bnovia\b/ },
  { id: 'semirecogidos', regex: /\bsemirecogidos?\b/ },
  { id: 'recogidos', regex: /\brecogidos?\b/ },
  { id: 'trenzas', regex: /\btrenzas?\b/ },
  { id: 'corp-maderoterapia', regex: /\bmaderoterapia\b/ },
  { id: 'corp-radiofrecuencia', regex: /\bradiofrecuencia\b/ },
  { id: 'corp-cavitacion', regex: /\bcavitacion\b/ },
  { id: 'corp-drenaje', regex: /\bdrenaje\b/ },
  { id: 'fac-dermapen', regex: /\bdermapen\b/ },
  { id: 'fac-cutis', regex: /\blimpieza\s+(?:de\s+)?cutis\b/ },
  { id: 'est-spa-pedicura', regex: /\bspa\s+pedicura\b/ },
  { id: 'est-pedicura', regex: /\bpedicura\b/ },
  { id: 'est-manicura', regex: /\bmanicura|unas\b/ },
  { id: 'est-maquillaje', regex: /\bmaquillaje\b/ },
  { id: 'est-ext-pestanas', regex: /\bextension(?:es)?\s+(?:de\s+)?pestanas?\b/ },
  { id: 'est-lifting-pestanas', regex: /\blifting\s+(?:de\s+)?pestanas?\b/ },
  { id: 'est-tinte-pestanas', regex: /\btinte\s+(?:de\s+)?pestanas?\b/ },
  { id: 'est-dep-cejas', regex: /\bcejas?\b/ },
  { id: 'est-microblading', regex: /\bmicroblading\b/ },
  { id: 'est-micropigmentacion', regex: /\bmicropigmentacion\b/ },
  { id: 'rel-silla', regex: /\bsilla\s+(?:de\s+)?masajes?\b/ },
  { id: 'rel-sonido', regex: /\bterapia\s+(?:de\s+)?sonido\b/ },
  { id: 'otr-laser', regex: /\blaser\b/ },
  { id: 'otr-cera', regex: /\bcera\b/ },
  { id: 'otr-tatuajes', regex: /\btatuajes?\b/ },
  { id: 'otr-piercing', regex: /\bpiercings?\b/ },
  { id: 'otr-gemas', regex: /\bgemas?\s+dentales?\b/ },
];

function matchOfficialServices(text: string): DespeinadasServiceItem[] {
  const norm = normalizeSearchText(text);
  const matchedIds: string[] = [];
  const seen = new Set<string>();

  for (const m of SERVICE_KEYWORD_MATCHERS) {
    if (m.regex.test(norm) && !seen.has(m.id)) {
      // Avoid adding generic 'mechas-zona' when a more specific mecha item already matched
      if (m.id === 'mechas-zona' && [...seen].some((id) => id.startsWith('mechas-'))) continue;
      if (m.id === 'tinte-completo-corto' && [...seen].some((id) => id.startsWith('tinte-'))) continue;
      if (m.id === 'recogidos' && seen.has('semirecogidos')) continue;
      seen.add(m.id);
      matchedIds.push(m.id);
    }
  }

  // Fallback para "cortar" / "corte" genérico: mostrar tarifas oficiales de corte unisex
  if (matchedIds.length === 0 && /\b(cortar|corte|pelo)\b/.test(norm)) {
    return OFFICIAL_SERVICES.filter((s) => s.id === 'corte-senora' || s.id === 'corte-hombre' || s.id === 'corte-nino');
  }

  return matchedIds
    .map((id) => OFFICIAL_SERVICES.find((s) => s.id === id))
    .filter((s): s is DespeinadasServiceItem => Boolean(s))
    .slice(0, 5);
}

function formatDateSpanish(iso: string): string {
  const dt = parseIsoLocal(iso);
  if (!dt) return iso;
  const formatted = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function buildCalendarAvailabilityNote(
  dateIso: string,
  requestedTime: string | null,
  calendar?: DespeinadasCalendarSnapshot | null,
): string | null {
  if (!calendar) return null;
  const base = getBaseSlotsForDate(dateIso);
  const label = `${formatDateSpanish(dateIso)} (${dateIso})`;
  if (base.closed) {
    const dow = parseIsoLocal(dateIso)?.getDay();
    const dayName = dow === 2 ? 'martes' : 'domingo';
    let next = dateIso;
    for (let i = 1; i <= 7; i += 1) {
      const d = parseIsoLocal(dateIso);
      if (!d) break;
      d.setDate(d.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (!getBaseSlotsForDate(iso).closed && !calendar.blockedDates.includes(iso)) {
        next = iso;
        break;
      }
    }
    const nextLabel = next !== dateIso ? ` El siguiente día de apertura es el **${formatDateSpanish(next)} (${next})**.` : '';
    return `El **${label}** es ${dayName}: los martes y domingos el salón permanece cerrado.${nextLabel}`;
  }
  if (calendar.blockedDates.includes(dateIso)) {
    return `Según el calendario en vivo de Despeinadas, el **${label}** figura como **bloqueado / completo**.`;
  }
  const taken = new Set(calendar.reservedSlots[dateIso] ?? []);
  const freeSlots = base.slots.filter((s) => !taken.has(s));
  if (freeSlots.length === 0) {
    return `Según el calendario en vivo, el **${label}** no tiene huecos libres ahora mismo.`;
  }
  const sample = freeSlots.slice(0, 8).join(', ');
  if (requestedTime) {
    if (taken.has(requestedTime)) {
      return `En el calendario en vivo, el **${label} a las ${requestedTime}** ya está **ocupado**. Huecos libres ese día: **${sample}**${freeSlots.length > 8 ? '…' : ''}.`;
    }
    if (base.slots.includes(requestedTime)) {
      return `En el calendario en vivo, el **${label} a las ${requestedTime}** aparece **libre**${base.tuesdayPending ? ' (martes sujeto a confirmación con Tere)' : ''}.`;
    }
  }
  return `Huecos libres en el calendario en vivo para el **${label}**: **${sample}**${freeSlots.length > 8 ? '…' : ''}${base.tuesdayPending ? ' (martes bajo confirmación previa con Tere)' : ''}.`;
}

export function buildDespeinadasAssistantReply(params: {
  readonly message: string;
  readonly history?: ReadonlyArray<{ role: string; content: string }>;
  readonly calendarSnapshot?: DespeinadasCalendarSnapshot | null;
}): DespeinadasAssistantResult {
  const message = params.message.trim();
  const q = message.toLowerCase();
  const combinedUserText = [
    ...(params.history ?? []).filter((t) => t.role === 'user').map((t) => t.content),
    message,
  ].join('\n');
  const calendarConnected = Boolean(params.calendarSnapshot);
  const queriedDateIso = resolveRequestedDateIso(message) ?? resolveRequestedDateIso(combinedUserText);
  const requestedTime = resolveRequestedTimeSlot(message);
  const calendarNote = queriedDateIso
    ? buildCalendarAvailabilityNote(queriedDateIso, requestedTime, params.calendarSnapshot)
    : null;
  const calendarBlock = calendarNote ? `\n\n📅 ${calendarNote}` : '';

  const hasColorOrComplexService =
    /\b(balayage|babylights|mechas?|tinte|colorimetr[ií]a?|ba[nñ]o\s+de\s+color|brillo|decolora|alisado|recogido|tratamiento\s+(?:facial|corporal|capilar))\b/i.test(
      q,
    );
  const hasMultipleServices =
    hasColorOrComplexService && /\b(y|con|\+)\s*(?:cortar|corte|peinar|peinado|tinte|mechas?|cejas?|manicura)\b/i.test(q);
  const isCombinedOrColorService = hasColorOrComplexService || hasMultipleServices;
  const isNightOrOutOfHours =
    /\b(noche|nocturn[oa]|madrugada|21[:.]?\d{0,2}|22[:.]?\d{0,2}|23[:.]?\d{0,2}|domingo|20[:.]?45|21h|22h|despu[eé]s\s+de\s+las?\s+20|fuera\s+de\s+horario)\b/i.test(
      q,
    );
  const isSimpleServiceOrBooking =
    /\b(cortar|corte|peinar|peinado|brushing|barba|cejas|manicura|pedicura|flequillo|lavar)\b/i.test(q);
  const isAppointmentRequest =
    /\b(cita|reservar|reserva|agenda|hueco|turno|ap[uú]ntame|quiero\s+ir|pedir\s+hora|coger\s+hora)\b/i.test(
      q,
    ) ||
    isNightOrOutOfHours ||
    isSimpleServiceOrBooking ||
    Boolean(queriedDateIso && requestedTime);
  const isScheduleQuery =
    /\b(horario|horarios|abierto|abierta|abren|abr[ií]s|cerrado|cierre|martes|s[aá]bado|a\s+qu[eé]\s+hora|hasta\s+qu[eé]\s+hora)\b/i.test(
      q,
    );
  const isLocationOrContactQuery =
    /\b(d[oó]nde|direcci[oó]n|ubicaci[oó]n|calle|avda|avenida|llegar|mapa|tel[eé]fono|contacto|m[eé]ntrida|n[uú]mero|llamar|whatsapp)\b/i.test(
      q,
    );

  const missingFields = extractMissingBookingFields(combinedUserText);
  const askForFieldsText =
    missingFields.length > 0
      ? `Para pasarle el aviso a **Tere** y que te confirme el hueco, indícame por favor: **${missingFields.join(', ')}**.`
      : 'Perfecto, con esos datos **Tere** revisará la agenda y te confirmará la cita directamente.';

  const matchedServices = matchOfficialServices(message);
  const catalogBlock =
    matchedServices.length > 0
      ? `\n\nTarifas oficiales del salón:\n${matchedServices.map((s) => `• **${s.label}:** ${formatServicePrice(s)}`).join('\n')}`
      : '';
  const hasFromService = matchedServices.some((s) => s.isFrom || s.category === 'Tinte y Mechas' || s.id === 'cap-alisados');

  // 1. Servicios combinados / colorimetría / mechas (tarifa oficial + aviso de diagnóstico)
  if (isCombinedOrColorService) {
    return {
      intent: 'combined_services',
      needsTereConfirmation: true,
      calendarConnected,
      queriedDateIso,
      actionLinks: DEFAULT_ACTIONS,
      reply:
        `En **${DESPEINADAS_SALON_PROFILE.name}** trabajamos ${DESPEINADAS_SALON_PROFILE.specialtiesSummary}.${catalogBlock}\n\n` +
        `En servicios de color o combinados (como **Balayage**, **Babylights**, tinte, alisados o corte + color), **la duración y el presupuesto exacto dependen del diagnóstico previo de tu cabello** (largo, densidad, base y estado actual).${calendarBlock}\n\n` +
        `${askForFieldsText} También puedes confirmar directamente con Tere en el **${DESPEINADAS_SALON_PROFILE.phoneDisplay}** (${DESPEINADAS_SALON_PROFILE.whatsappNote}).`,
    };
  }

  // 2. Solicitud de cita, servicio simple o franja nocturna / fuera de horario
  if (isAppointmentRequest || matchedServices.length > 0) {
    const nightNotice = isNightOrOutOfHours
      ? `Ten en cuenta que nuestro horario habitual es **${DESPEINADAS_SALON_PROFILE.scheduleSummary}** Por la noche o fuera de horario no confirmamos citas automáticamente, pero puedo dejar tu petición anotada para que **Tere** valore disponibilidad o te proponga la alternativa más cercana.\n\n`
      : `Nuestro horario orientativo es **${DESPEINADAS_SALON_PROFILE.scheduleSummary}**\n\n`;
    const fromNote = hasFromService
      ? '\n*El precio final exacto se confirma tras valorar el cabello o la zona en el salón.*\n'
      : '';
    return {
      intent: 'appointment_request',
      needsTereConfirmation: true,
      calendarConnected,
      queriedDateIso,
      actionLinks: DEFAULT_ACTIONS,
      reply:
        `Estaremos encantadas de atenderte en **${DESPEINADAS_SALON_PROFILE.name}**.${catalogBlock}${fromNote}\n\n` +
        nightNotice +
        `${calendarNote ? `📅 ${calendarNote}\n\n` : ''}` +
        `${askForFieldsText} Para confirmación rápida, llama al **${DESPEINADAS_SALON_PROFILE.phoneDisplay}** (${DESPEINADAS_SALON_PROFILE.whatsappNote}).`,
    };
  }

  // 3. Consulta de horario
  if (isScheduleQuery) {
    return {
      intent: 'schedule',
      needsTereConfirmation: false,
      calendarConnected,
      queriedDateIso,
      actionLinks: DEFAULT_ACTIONS,
      reply:
        `El horario orientativo de **${DESPEINADAS_SALON_PROFILE.name}** es:\n` +
        `• **Lunes, Miércoles, Jueves y Viernes:** 09:00–20:30\n` +
        `• **Sábados:** 09:00–14:00\n` +
        `• **Martes y domingos:** cerrado${calendarBlock}\n\n` +
        `Si quieres comprobar un hueco concreto o pedir cita con Tere, llámanos al **${DESPEINADAS_SALON_PROFILE.phoneDisplay}** o dime tu **día/franja preferida, nombre y teléfono**.`,
    };
  }

  // 4. Ubicación y teléfono
  if (isLocationOrContactQuery) {
    return {
      intent: 'location_contact',
      needsTereConfirmation: false,
      calendarConnected,
      queriedDateIso,
      actionLinks: DEFAULT_ACTIONS,
      reply:
        `Estamos en **${DESPEINADAS_SALON_PROFILE.name}**\n` +
        `• **Dirección:** ${DESPEINADAS_SALON_PROFILE.address}\n` +
        `• **Teléfono:** **${DESPEINADAS_SALON_PROFILE.phoneDisplay}**\n` +
        `• **Horario orientativo:** ${DESPEINADAS_SALON_PROFILE.scheduleSummary}${calendarBlock}\n\n` +
        `¿Quieres dejar anotada una solicitud de cita con Tere?`,
    };
  }

  // 5. Bienvenida / consulta general
  return {
    intent: 'general_welcome',
    needsTereConfirmation: false,
    calendarConnected,
    queriedDateIso,
    actionLinks: DEFAULT_ACTIONS,
    reply:
      `¡Hola! Soy el asistente de **${DESPEINADAS_SALON_PROFILE.name}** (${DESPEINADAS_SALON_PROFILE.address} · Tel. **${DESPEINADAS_SALON_PROFILE.phoneDisplay}**).\n\n` +
      `Realizamos ${DESPEINADAS_SALON_PROFILE.specialtiesSummary}. Nuestro horario orientativo es **Lunes, Miércoles, Jueves y Viernes de 09:00 a 20:30** y **Sábados de 09:00 a 14:00** (martes bajo cita previa).${calendarBlock}\n\n` +
      `Cuéntame qué servicio buscas o tu **día/franja preferida, nombre y teléfono** para pasarle el aviso a Tere.`,
  };
}
