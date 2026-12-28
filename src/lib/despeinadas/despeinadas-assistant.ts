/**
 * ASISTENTE DEDICADO · DESPEINADAS ESTILISTAS (MÉNTRIDA)
 * ────────────────────────────────────────────────────────────────────────────
 * Módulo aislado para la demo real de María Teresa Fernández (Tere).
 * No importa SSOT comercial ni menciona servicios ajenos al salón.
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

export interface DespeinadasAssistantResult {
  readonly reply: string;
  readonly intent: DespeinadasIntent;
  readonly needsTereConfirmation: boolean;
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

export function buildDespeinadasAssistantReply(params: {
  readonly message: string;
  readonly history?: ReadonlyArray<{ role: string; content: string }>;
}): DespeinadasAssistantResult {
  const message = params.message.trim();
  const q = message.toLowerCase();
  const combinedUserText = [
    ...(params.history ?? []).filter((t) => t.role === 'user').map((t) => t.content),
    message,
  ].join('\n');

  const isCombinedOrColorService =
    /\b(balayage|babylights|mechas?|tinte|colorimetr[ií]a?|ba[nñ]o\s+de\s+color|brillo|decolora|cortar|corte|peinar|peinado|alisado|recogido|tratamiento\s+(?:facial|corporal|capilar))\b/i.test(
      q,
    );
  const isNightOrOutOfHours =
    /\b(noche|nocturn[oa]|madrugada|21[:.]?\d{0,2}|22[:.]?\d{0,2}|23[:.]?\d{0,2}|domingo|20[:.]?45|21h|22h|despu[eé]s\s+de\s+las?\s+20|fuera\s+de\s+horario)\b/i.test(
      q,
    );
  const isAppointmentRequest =
    /\b(cita|reservar|reserva|agenda|hueco|turno|ap[uú]ntame|quiero\s+ir|pedir\s+hora|coger\s+hora)\b/i.test(
      q,
    ) || isNightOrOutOfHours;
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

  // 1. Servicios combinados / colorimetría / mechas (Regla de Oro: sin inventar precios ni duraciones)
  if (isCombinedOrColorService) {
    return {
      intent: 'combined_services',
      needsTereConfirmation: true,
      actionLinks: DEFAULT_ACTIONS,
      reply:
        `En **${DESPEINADAS_SALON_PROFILE.name}** trabajamos ${DESPEINADAS_SALON_PROFILE.specialtiesSummary}.\n\n` +
        `En servicios de color o combinados (como **Balayage**, **Babylights**, tinte, corte o peinado), **la duración y el presupuesto exacto dependen del diagnóstico previo de tu cabello** (largo, densidad, base y estado actual), por lo que no damos una cifra cerrada sin valorarlo.\n\n` +
        `${askForFieldsText} También puedes confirmar directamente con Tere en el **${DESPEINADAS_SALON_PROFILE.phoneDisplay}** (${DESPEINADAS_SALON_PROFILE.whatsappNote}).`,
    };
  }

  // 2. Solicitud de cita o franja nocturna / fuera de horario
  if (isAppointmentRequest) {
    const nightNotice = isNightOrOutOfHours
      ? `Ten en cuenta que nuestro horario habitual es **${DESPEINADAS_SALON_PROFILE.scheduleSummary}** Por la noche o fuera de horario no confirmamos citas automáticamente, pero puedo dejar tu petición anotada para que **Tere** valore disponibilidad o te proponga la alternativa más cercana.\n\n`
      : `Nuestro horario orientativo es **${DESPEINADAS_SALON_PROFILE.scheduleSummary}**\n\n`;
    return {
      intent: 'appointment_request',
      needsTereConfirmation: true,
      actionLinks: DEFAULT_ACTIONS,
      reply:
        `Estaremos encantadas de atenderte en **${DESPEINADAS_SALON_PROFILE.name}**.\n\n` +
        nightNotice +
        `${askForFieldsText} Para confirmación rápida, llama al **${DESPEINADAS_SALON_PROFILE.phoneDisplay}** (${DESPEINADAS_SALON_PROFILE.whatsappNote}).`,
    };
  }

  // 3. Consulta de horario
  if (isScheduleQuery) {
    return {
      intent: 'schedule',
      needsTereConfirmation: false,
      actionLinks: DEFAULT_ACTIONS,
      reply:
        `El horario orientativo de **${DESPEINADAS_SALON_PROFILE.name}** es:\n` +
        `• **Lunes, Miércoles, Jueves y Viernes:** 09:00–20:30\n` +
        `• **Sábados:** 09:00–14:00\n` +
        `• **Martes:** confirmar apertura bajo cita previa\n\n` +
        `Si quieres comprobar un hueco concreto o pedir cita con Tere, llámanos al **${DESPEINADAS_SALON_PROFILE.phoneDisplay}** o dime tu **día/franja preferida, nombre y teléfono**.`,
    };
  }

  // 4. Ubicación y teléfono
  if (isLocationOrContactQuery) {
    return {
      intent: 'location_contact',
      needsTereConfirmation: false,
      actionLinks: DEFAULT_ACTIONS,
      reply:
        `Estamos en **${DESPEINADAS_SALON_PROFILE.name}**\n` +
        `• **Dirección:** ${DESPEINADAS_SALON_PROFILE.address}\n` +
        `• **Teléfono:** **${DESPEINADAS_SALON_PROFILE.phoneDisplay}**\n` +
        `• **Horario orientativo:** ${DESPEINADAS_SALON_PROFILE.scheduleSummary}\n\n` +
        `¿Quieres dejar anotada una solicitud de cita con Tere?`,
    };
  }

  // 5. Bienvenida / consulta general
  return {
    intent: 'general_welcome',
    needsTereConfirmation: false,
    actionLinks: DEFAULT_ACTIONS,
    reply:
      `¡Hola! Soy el asistente de **${DESPEINADAS_SALON_PROFILE.name}** (${DESPEINADAS_SALON_PROFILE.address} · Tel. **${DESPEINADAS_SALON_PROFILE.phoneDisplay}**).\n\n` +
      `Realizamos ${DESPEINADAS_SALON_PROFILE.specialtiesSummary}. Nuestro horario orientativo es **Lunes, Miércoles, Jueves y Viernes de 09:00 a 20:30** y **Sábados de 09:00 a 14:00** (martes bajo cita previa).\n\n` +
      `Cuéntame qué servicio buscas o tu **día/franja preferida, nombre y teléfono** para pasarle el aviso a Tere.`,
  };
}
