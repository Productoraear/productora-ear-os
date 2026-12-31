import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import {
  appendPersistentConciergeTurn,
  loadPersistentConciergeThread,
  runUnifiedConciergeTurn,
} from '@/lib/concierge/unified-concierge-turn';
import {
  buildCeoAssistantReply,
  canSendConciergeEmailSummary,
  recordConciergeAuditEvent,
  sanitizeConciergePublicReply,
  validateConciergeDateInText,
  type CeoLiveSnapshot,
} from '@/lib/concierge/concierge-block7-policy';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';
import { z } from 'zod';
import {
  isBudgetOutOfBounds,
} from '@/lib/concierge/multi-service-matcher';
import { createOmegaFleet } from '@/lib/agents/omegaFleet';
import type { AgentId, TraceEntry } from '@/lib/agents/agentBus';
import { isKillSwitchActive } from '@/lib/agents/killSwitch';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { findNextAvailableDate, parseExplicitDate, type NextAvailableDateResult } from '@/lib/availability/findNextDate';
import { computeSoloQuote, computeSplit, type QuoteBreakdown, type SplitBreakdown } from '@/lib/agents/pricing';
import { KNOWN_FINCAS, resolveCityDistance, DEFAULT_DISTANCE_KM, FINCA_DISTANCE_KM, TOLEDO_DISTANCE_KM } from '@/lib/agents/geo';
import { runDeepSeekChat, isDeepSeekConfigured } from '@/lib/compiler/deepseek-inference';
import { getConsolidatedAutomationConfig } from '@/lib/admin/automation-config-ssot';
import {
  extractParamsFromText,
  getOrCreateLeadSession,
  updateLeadSession,
} from '@/lib/agents/lead-session-memory';
import { dispatchToN8n } from '@/lib/services/n8n-dispatcher';
import {
  sanitizeUserInput,
  detectInjection,
  sanitizeAiOutput,
  buildHardenedSystemPrompt,
  wrapUntrustedMessage,
  SlidingWindowRateLimiter,
} from '@/lib/agents/chatGuard';
import {
  buildConversationMemoryBlock,
  collectSlots,
  OBJECTION_LABEL,
  resolveConsultationState,
  sanitizeHistory,
  summarizeSlots,
} from '@/lib/agents/consultationMemory';
import type {
  ConsultationSnapshot,
  ConsultationSlots,
  ConversationTurn,
  EventType,
} from '@/lib/agents/consultationTypes';
import {
  evaluateIslandTerritory,
} from '@/lib/providers/islands-highticket-rules';
import {
  TARIFA_BASE_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_KM_HOTEL,
  CENTRALITA_EAR_OS,
  SAFE_LCSP_CEILING_EUR,
  LIMITE_B2G_LCSP_EUR,
} from '@/lib/constants/ear-os-ssot';
import { buildGroundingNeed, groundWithWebSearch } from '@/lib/agents/webGrounding';
import {
  buildPageContextBlock,
  resolvePageContext,
  stripUrls,
  type PageContext,
} from '@/lib/agents/pageContext';
import { assembleMultiVaultRAGContext } from '@/lib/rag/multi-vault-aggregator';
import {
  buildPlannerPrompt,
  executeToolPlan,
  parseToolPlan,
  type ToolExecution,
} from '@/lib/mcp/concierge-tools';
import { evaluateHumanHandoff, type HandoffVerdict } from '@/lib/mcp/concierge-policy';
import {
  resolveTaxonomyMatch,
  TAXONOMY_QUOTE_HREF,
  type TaxonomyMatch,
} from '@/lib/search/taxonomy-index';
import {
  OTZARRETA_WEDDING_MENUS,
  OTZARRETA_GROUP_MENUS,
  OTZARRETA_COMMUNION_MENUS,
  OTZARRETA_VEGAN_MENU,
  EZKERTZA_DAILY_AND_SPECIAL_MENUS,
} from '@/lib/constants/otzarreta-entity';
import {
  getEntityCalendar,
  normalizeExternalIcalUrl,
  syncExternalIcalToEntity,
} from '@/lib/calendar/entity-calendar-store';
import {
  ASSISTANT_QUOTE_HREF,
  readClientClaimedTier,
  type AssistantCapabilityContract,
} from '@/lib/assistant/capability-policy';
import {
  detectsTierEscalation,
  resolveAssistantCapabilitiesForRequest,
  type ResolvedAssistantTier,
} from '@/lib/assistant/capability-policy-server';



import {
  BookingSlotsInputSchema,
  SERVICE_CATEGORY_MAP,
  buildGuidedReplyFromSlots,
  isSolistaNegated,
  mergeBookingSlots,
  type BookingSlots,
  type GuidedActionLink,
} from '@/lib/agents/bookingSlotsEngine';
import { searchProvidersServer } from '@/lib/providers/directory-search-server';
import {
  buildDespeinadasAssistantReply,
  isDespeinadasContext,
} from '@/lib/despeinadas/despeinadas-assistant';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ChatRequestBody {
  message: string;
  sessionId?: string;
  waRef?: string;
  agent?: AgentId;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
  bookingSlots?: unknown;
  pathname?: string;
  currentPath?: string;
  origin?: string;
  pageContext?: {
    pathname?: string;
    id?: string;
    slug?: string;
  };
  activeEntity?: {
    name?: string;
    type?: string;
    location?: string;
    price?: string;
  };
  /**
   * Nivel que el cliente AFIRMA. Nunca concede modo agente: el servidor lo
   * contrasta con el nivel real de la ficha y rechaza la escalada con 400.
   */
  membershipTier?: string;
  /** Slug de la ficha en pantalla (el servidor resuelve su nivel real). */
  providerSlug?: string;
}

type ChatReplySource = 'deepseek' | 'deepseek_planner' | 'gemini' | 'deterministic_fallback';

/**
 * Presupuesto de latencia del turno (INV-17, medido). Reloj de pared del turno
 * completo: 10 s → margen útil 9,5 s para los eslabones de red.
 * Reparto: planificador 2,5 s · grounding el margen restante · síntesis 5,5 s
 * (tope propio por proveedor) · Gemini SÓLO lo que quede (suelo 1,2 s) · lectura
 * de configuración sin margen. Antes: planner 8 s + iCal 6 s + búsqueda 4,5 s +
 * síntesis 8 s + Gemini ≈8 s, secuenciales y sin techo ⇒ 28-38 s en producción.
 */
const CHAT_TURN_BUDGET_MS = 1_950;
/** Tope del planificador de herramientas: omitido por SLA < 2,0 s (Regla 139). */
const TOOL_PLANNER_BUDGET_MS: number = 0;
/** Presupuesto de red de la síntesis de respaldo (DeepSeek). */
const SYNTHESIS_BUDGET_MS = 1_000;
/** Suelo para intentar Gemini / DeepSeek dentro del SLA de 2,0 s (Regla 139). */
const GEMINI_MIN_BUDGET_MS = 500;
const GEMINI_SLA_TIMEOUT_MS = 1_750;

interface ImpossibleCalendarDate {
  readonly day: number;
  readonly month: number;
  readonly year: number | null;
  readonly monthName: string;
  readonly maxDays: number;
}

const MONTH_NAME_TO_NUMBER: Readonly<Record<string, number>> = {
  enero: 1,
  ene: 1,
  febrero: 2,
  feb: 2,
  marzo: 3,
  mar: 3,
  abril: 4,
  abr: 4,
  mayo: 5,
  may: 5,
  junio: 6,
  jun: 6,
  julio: 7,
  jul: 7,
  agosto: 8,
  ago: 8,
  septiembre: 9,
  setiembre: 9,
  sep: 9,
  octubre: 10,
  oct: 10,
  noviembre: 11,
  nov: 11,
  diciembre: 12,
  dic: 12,
};

const MONTH_CANONICAL_NAMES: Readonly<Record<number, string>> = {
  1: 'enero',
  2: 'febrero',
  3: 'marzo',
  4: 'abril',
  5: 'mayo',
  6: 'junio',
  7: 'julio',
  8: 'agosto',
  9: 'septiembre',
  10: 'octubre',
  11: 'noviembre',
  12: 'diciembre',
};

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getMaxDaysForMonth(month: number, year: number | null): number {
  if (month === 2) {
    if (year === null) return 29;
    return isLeapYear(year) ? 29 : 28;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }
  return 31;
}

function detectImpossibleCalendarDate(text: string): ImpossibleCalendarDate | null {
  const normalized = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // 1. Fechas en texto: "31 de febrero", "31 febrero", "29 de febrero de 2027", "32 de marzo", "31 de abril"
  const wordRegex =
    /(?<!\d)(\d{1,2})\s*(?:de\s+)?(enero|ene|febrero|feb|marzo|mar|abril|abr|mayo|may|junio|jun|julio|jul|agosto|ago|septiembre|setiembre|sep|octubre|oct|noviembre|nov|diciembre|dic)\b(?:\s*(?:de\s+|del\s+)?(\d{4}))?/g;
  let wordMatch: RegExpExecArray | null = wordRegex.exec(normalized);
  while (wordMatch !== null) {
    const day = Number(wordMatch[1]);
    const month = MONTH_NAME_TO_NUMBER[wordMatch[2]];
    const year = wordMatch[3] ? Number(wordMatch[3]) : null;
    if (month !== undefined) {
      const maxDays = getMaxDaysForMonth(month, year);
      if (day < 1 || day > maxDays) {
        return {
          day,
          month,
          year,
          monthName: MONTH_CANONICAL_NAMES[month],
          maxDays,
        };
      }
    }
    wordMatch = wordRegex.exec(normalized);
  }

  // 2. Fechas ISO: "2027-02-31", "2027-02-29", "2026-04-31"
  const isoRegex = /(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g;
  let isoMatch: RegExpExecArray | null = isoRegex.exec(normalized);
  while (isoMatch !== null) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12) {
      const maxDays = getMaxDaysForMonth(month, year);
      if (day < 1 || day > maxDays) {
        return {
          day,
          month,
          year,
          monthName: MONTH_CANONICAL_NAMES[month],
          maxDays,
        };
      }
    }
    isoMatch = isoRegex.exec(normalized);
  }

  // 3. Fechas numéricas DD/MM[/YYYY] o DD-MM[-YYYY]: "31/02", "31/02/2027", "31-04-2026"
  const numRegex =
    /(?<!\d)(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?(?!\d)(?!\s*(?:personas|pax|invitados|anos|euros?|€|km|min))/g;
  let numMatch: RegExpExecArray | null = numRegex.exec(normalized);
  while (numMatch !== null) {
    const day = Number(numMatch[1]);
    const month = Number(numMatch[2]);
    const year = numMatch[3]
      ? numMatch[3].length === 2
        ? 2000 + Number(numMatch[3])
        : Number(numMatch[3])
      : null;
    if (month >= 1 && month <= 12) {
      const maxDays = getMaxDaysForMonth(month, year);
      if (day < 1 || day > maxDays) {
        return {
          day,
          month,
          year,
          monthName: MONTH_CANONICAL_NAMES[month],
          maxDays,
        };
      }
    }
    numMatch = numRegex.exec(normalized);
  }

  return null;
}

function buildImpossibleDateReply(invalid: ImpossibleCalendarDate): string {
  if (invalid.month === 2) {
    if (invalid.day === 29 && invalid.year !== null) {
      return (
        `El 29 de febrero de ${invalid.year} no existe en el calendario (${invalid.year} no es año bisiesto y febrero tiene 28 días).\n` +
        `¿Qué fecha real tienes en mente para comprobar disponibilidad?`
      );
    }
    return (
      `Ese día no existe en el calendario (febrero tiene 28 días, o 29 en año bisiesto).\n` +
      `¿Qué fecha real tienes en mente para comprobar disponibilidad?`
    );
  }
  return (
    `Ese día no existe en el calendario (${invalid.monthName} solo tiene ${invalid.maxDays} días).\n` +
    `¿Qué fecha real tienes en mente para comprobar disponibilidad?`
  );
}

interface EzkertzaMenuCandidate {
  readonly name: string;
  readonly priceCents: number;
  readonly taxIncluded: boolean;
  readonly category: 'wedding' | 'daily' | 'group' | 'communion' | 'vegan';
}

interface EzkertzaMenuQuoteResult {
  readonly menu: EzkertzaMenuCandidate;
  readonly pax: number;
  readonly subtotalCents: number;
  readonly vatCents: number;
  readonly totalCents: number;
  readonly reply: string;
}

function formatCentsEs(cents: number): string {
  const euros = Math.floor(cents / 100);
  const rem = Math.abs(cents % 100);
  const intPart = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rem === 0 ? `${intPart} €` : `${intPart},${String(rem).padStart(2, '0')} €`;
}

function extractPaxForMenuQuote(message: string, fallbackPax: number | null): number | null {
  const explicitMatch =
    message.match(/\b(\d{1,4})\s*(?:personas|pax|invitados|comensales|adultos|ni[ñn]os|cubiertos|asistentes)\b/i) ??
    message.match(/\bpara\s+(\d{1,4})\b/i);
  if (explicitMatch) {
    const parsed = Number(explicitMatch[1]);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 5000) {
      return parsed;
    }
  }
  if (fallbackPax !== null && Number.isInteger(fallbackPax) && fallbackPax >= 1 && fallbackPax <= 5000) {
    return fallbackPax;
  }
  return null;
}

function resolveEzkertzaMenuCandidate(
  message: string,
  eventType: EventType | null,
): EzkertzaMenuCandidate | null {
  const norm = message.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const is2027 = /\b2027\b/.test(norm);

  const findWedding = (needle: string): EzkertzaMenuCandidate | null => {
    const item = OTZARRETA_WEDDING_MENUS.find(
      (m) => m.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(needle) && m.priceEur !== null,
    );
    if (!item || item.priceEur === null) return null;
    return {
      name: item.name,
      priceCents: Math.round(item.priceEur * 100),
      taxIncluded: false,
      category: 'wedding',
    };
  };

  const findDaily = (id: string): EzkertzaMenuCandidate | null => {
    const item = EZKERTZA_DAILY_AND_SPECIAL_MENUS.find((m) => m.id === id);
    if (!item) return null;
    return {
      name: item.name,
      priceCents: Math.round(item.priceEur * 100),
      taxIncluded: item.taxIncluded,
      category: 'daily',
    };
  };

  const findCommunion = (needle: string): EzkertzaMenuCandidate | null => {
    const item = OTZARRETA_COMMUNION_MENUS.find((m) =>
      m.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(needle),
    );
    if (!item) return null;
    const priceEur = is2027 ? item.price2027Eur : item.price2026Eur;
    return {
      name: item.name,
      priceCents: Math.round(priceEur * 100),
      taxIncluded: false,
      category: 'communion',
    };
  };

  // 1. Menús diarios y especiales por nombre exacto (IVA incluido)
  if (/\bfin\s+de\s+semana\b/.test(norm)) return findDaily('menu-fin-de-semana');
  if (/\b(ejecutivo|menu\s+del\s+dia)\b/.test(norm)) return findDaily('menu-ejecutivo');
  if (/\bchuleton\b/.test(norm)) return findDaily('menu-chuleton');
  if (/\bdegustacion\b/.test(norm) && !/\bvegan[oa]\b/.test(norm)) return findDaily('menu-degustacion');

  // 2. Menús de boda canónicos por nombre exacto (+ 10% IVA)
  if (/\bsoberano\b/.test(norm)) return findWedding('soberano');
  if (/\btradicion\b/.test(norm)) return findWedding('tradicion');
  if (/\bmenu\s+asador\b/.test(norm) || (/\basador\b/.test(norm) && /\b(boda|bodas|banquete|menu)\b/.test(norm))) {
    return findWedding('asador');
  }
  if (/\bmenu\s+ezkertza\b/.test(norm)) return findWedding('ezkertza');

  // 3. Menús de grupos numerados (1-6)
  const groupNumMatch = norm.match(/\bgrupos?\s*([1-6])\b/);
  if (groupNumMatch) {
    const idx = Number(groupNumMatch[1]) - 1;
    const item = OTZARRETA_GROUP_MENUS[idx];
    if (item) {
      return {
        name: item.name,
        priceCents: Math.round(item.priceEur * 100),
        taxIncluded: false,
        category: 'group',
      };
    }
  }

  // 4. Menús de comuniones e infantil por nombre exacto
  if (/\bgorbea\b/.test(norm)) return findCommunion('gorbea');
  if (/\bunbe\b/.test(norm)) return findCommunion('unbe');
  if (/\bserantes\b/.test(norm)) return findCommunion('serantes');
  if (/\bakarlanda\b/.test(norm)) return findCommunion('akarlanda');
  if (/\bpaloma\b/.test(norm)) return findCommunion('paloma');
  if (/\bplato\s+combinado\b/.test(norm)) {
    const kids = OTZARRETA_COMMUNION_MENUS.find((m) => 'platoCombinadoEur' in m && typeof m.platoCombinadoEur === 'number');
    if (kids && 'platoCombinadoEur' in kids && typeof kids.platoCombinadoEur === 'number') {
      return {
        name: 'Plato Combinado Infantil (0–5 años)',
        priceCents: Math.round(kids.platoCombinadoEur * 100),
        taxIncluded: false,
        category: 'communion',
      };
    }
  }
  if (/\b(infantil|ninos)\b/.test(norm)) return findCommunion('ninos');

  // 5. Menú vegano de autor
  if (/\bvegan[oa]\b/.test(norm)) {
    return {
      name: OTZARRETA_VEGAN_MENU.name,
      priceCents: Math.round(OTZARRETA_VEGAN_MENU.priceEur * 100),
      taxIncluded: false,
      category: 'vegan',
    };
  }

  // 6. Selección por categoría + gama (tope de gama / más caro / premium vs más económico / barato)
  const isTopTier = /\b(tope\s+de\s+gama|mas\s+caro|mas\s+costoso|mas\s+alto|premium|superior|gama\s+alta|completo)\b/.test(norm);
  const isLowTier = /\b(mas\s+economico|mas\s+barato|economico|barato|basico|asequible|sencillo|entrada)\b/.test(norm);

  if (!isTopTier && !isLowTier) {
    return null;
  }

  const isWeddingCtx =
    /\b(boda|bodas|novios|nupcial|banquete|gala)\b/.test(norm) || eventType === 'boda';
  const isGroupCtx =
    /\b(empresa|corporativ\w*|grupo|grupos|cuadrilla)\b/.test(norm) || eventType === 'corporativo';
  const isCommunionCtx = /\b(comunion|comuniones|bautizo|familiar)\b/.test(norm);
  const isDailyCtx = /\b(diario|semana|mediodia)\b/.test(norm);

  if (isWeddingCtx) {
    return isTopTier ? findWedding('soberano') : findWedding('tradicion');
  }
  if (isGroupCtx) {
    const item = isTopTier
      ? OTZARRETA_GROUP_MENUS[OTZARRETA_GROUP_MENUS.length - 1]
      : OTZARRETA_GROUP_MENUS[0];
    return item
      ? {
          name: item.name,
          priceCents: Math.round(item.priceEur * 100),
          taxIncluded: false,
          category: 'group',
        }
      : null;
  }
  if (isCommunionCtx) {
    return isTopTier ? findCommunion('akarlanda') : findCommunion('paloma');
  }
  if (isDailyCtx) {
    return isTopTier ? findDaily('menu-fin-de-semana') : findDaily('menu-ejecutivo');
  }

  // Sin categoría explícita pero pidiendo menú tope de gama / más barato -> gama de bodas
  if (/\bmenus?\b/.test(norm)) {
    return isTopTier ? findWedding('soberano') : findWedding('tradicion');
  }

  return null;
}

/**
 * Calculadora determinista en céntimos enteros para menús oficiales de Ezkertza Berria.
 * Aplica aritmética entera estricta (P0-1: cero floats IEEE-754) e IVA hostelería 10% explícito.
 */
function calculateEzkertzaMenuQuote(params: {
  readonly message: string;
  readonly memorySlots: ConsultationSlots;
}): EzkertzaMenuQuoteResult | null {
  const { message, memorySlots } = params;
  const hasCalcIntent =
    /\b(cu[aá]nto|calcula\w*|presupuest\w*|saldr[ií]a|costar[ií]a|cuesta|total|importe|precio|coste|vale|ser[ií]a)\b/i.test(
      message,
    );
  if (!hasCalcIntent) {
    return null;
  }

  const pax = extractPaxForMenuQuote(message, memorySlots.pax);
  if (pax === null) {
    return null;
  }

  const menu = resolveEzkertzaMenuCandidate(message, memorySlots.eventType);
  if (menu === null) {
    return null;
  }

  const subtotalCents = Math.round(menu.priceCents * pax);
  const vatCents = menu.taxIncluded ? 0 : Math.round(subtotalCents * 0.1);
  const totalCents = subtotalCents + vatCents;

  const unitLabel = formatCentsEs(menu.priceCents);
  const subtotalLabel = formatCentsEs(subtotalCents);
  const vatLabel = formatCentsEs(vatCents);
  const totalLabel = formatCentsEs(totalCents);

  const reply = menu.taxIncluded
    ? `Para **${pax} personas** con el **${menu.name} (${unitLabel}/pax, IVA incluido)**:\n` +
      `• Total: ${unitLabel} × ${pax} = **${totalLabel} (IVA incluido)**.\n` +
      `¿Para qué fecha y hora te gustaría reservar mesa?`
    : `Para **${pax} personas** con el **${menu.name} (${unitLabel}/pax + IVA)**:\n` +
      `• Desglose: ${unitLabel} × ${pax} = **${subtotalLabel}** + 10% IVA (${vatLabel}) = **${totalLabel} total**.\n` +
      `¿Quieres comprobar disponibilidad para alguna fecha concreta o añadir extras?`;

  return {
    menu,
    pax,
    subtotalCents,
    vatCents,
    totalCents,
    reply,
  };
}

function mapLeadEventType(raw: string | null): EventType | null {
  if (!raw) return null;
  const normalized = raw.toLowerCase().trim();
  if (normalized === 'boda') return 'boda';
  if (normalized === 'serenata') return 'serenata';
  if (normalized === 'cumpleaños') return 'cumpleaños';
  if (normalized === 'festejo' || normalized === 'festejo popular') return 'festejo';
  if (normalized === 'corporativo' || normalized === 'evento corporativo') return 'corporativo';
  if (normalized === 'b2g') return 'b2g';
  if (normalized === 'vimume') return 'vimume';
  return null;
}

function buildVenueFallbackReply(params: {
  readonly pageContext: PageContext;
  readonly message: string;
  readonly memorySlots: ConsultationSlots;
  readonly explicitDate: ReturnType<typeof parseExplicitDate>;
}): string {
  const { pageContext, message, memorySlots, explicitDate } = params;
  const isEzkertza = pageContext.id === 'restaurante-ezkertza-berria';
  const paxText = memorySlots.pax !== null ? ` para ${memorySlots.pax} personas` : '';
  const dateText = explicitDate
    ? ` el ${explicitDate.formattedSpanish}`
    : memorySlots.dateLabel
      ? ` (${memorySlots.dateLabel})`
      : '';

  const trimmed = message.trim();
  const isSimpleGreeting =
    /^(hola|buenas|buenos d[ií]as|buenas tardes|buenas noches|kaixo|egun on|arratsalde on|gabon|hey|saludos|qu[eé] tal)[!¡.,?\s]*$/i.test(
      trimmed,
    );

  const asksWedding =
    /\b(boda|bodas|novios|nupcial|casar\w*|matrimonio|banquete\s+de\s+boda|men[uú]s?\s+de\s+(?:boda|gala)|tradici[oó]n|soberano)\b/i.test(
      message,
    );
  const asksCommunionOrFamily =
    /\b(comuni[oó]n|comuniones|bautizo|bautizos|familiar|familiares|cumplea[ñn]os|aniversario|ni[ñn]os|infantil|hinchable|mago|payaso)\b/i.test(
      message,
    );
  const asksCorporateOrGroup =
    /\b(empresa|corporativ\w*|negocios?|reuni[oó]n|congreso|equipo|grupo|grupos|cuadrilla|comida\s+de\s+empresa|cena\s+de\s+empresa)\b/i.test(
      message,
    );
  const asksHours =
    /\b(horario|horarios|hora\s+de\s+apertura|abierto|abr[ií]s|cerr[aá]is|desayun\w*)\b/i.test(
      message,
    );
  const asksDailyOrCarta =
    /\b(men[uú]\s+del\s+d[ií]a|ejecutivo|degustaci[oó]n|fin\s+de\s+semana|carta|asador|brasa|parrilla|chulet[oó]n|chuleta|pescado|marisco|bodega|vino|platos?|comer|cenar|cel[ií]ac|vegan|alerg|intoleran|men[uú]s?|precio|precios)\b/i.test(
      message,
    );
  const asksParkingOrLocation =
    /\b(p[aá]rking|aparcamiento|aparcar|coches?|acceso|ubicaci[oó]n|d[oó]nde|direcci[oó]n|direccion|llegar|aeropuerto|autob[uú]s|bus|tren|ascensor|accesibil)\b/i.test(
      message,
    );
  const asksSpaces =
    /\b(aforo|capacidad|sal[oó]n|salones|jard[ií]n|jardines|carpa|ceremonia|terraza|chill\s*out|mesas?|espacio|espacios|baile|m[uú]sica|exclusividad|mascota|perro|pet)\b/i.test(
      message,
    );
  const asksAvailability =
    Boolean(explicitDate) ||
    /\b(disponibil|libre|fecha|reserv|bloqu|se[ñn]al|fianza|dep[oó]sito|visita|cita|prueba)\b/i.test(
      message,
    );

  if (isEzkertza) {
    // (a) Saludo simple -> bienvenida cálida en 2 líneas, sin volcado de datos ni sesgo de bodas
    if (isSimpleGreeting) {
      return (
        `¡Hola! Bienvenido a Restaurante Ezkertza Berria, nuestro caserío asador en Derio (Bizkaia).\n` +
        `¿Buscas reservar mesa para nuestra carta y menús diarios, organizar un evento familiar o de empresa, o consultar por una boda?`
      );
    }

    // (e) Bodas (SOLO cuando el usuario pregunta expresamente por bodas)
    if (asksWedding) {
      return (
        `En Restaurante Ezkertza Berria ofrecemos 4 menús de boda: Tradición (145 €), Asador (155 €), Ezkertza (165 €) y Soberano (185 € + IVA), con 1 boda al día, jardines y adaptación sin suplemento.\n` +
        `¿Para qué fecha aproximada y cuántos invitados la estáis planeando?`
      );
    }

    // (d) Comuniones / bautizos / celebraciones familiares
    if (asksCommunionOrFamily) {
      return (
        `¡Sí! Celebramos comuniones, bautizos y fiestas familiares${paxText}${dateText} con menús de adultos de 52 € a 90 €, Menú Infantil (37 €) y Plato Combinado 0–5 años (25 €).\n` +
        `Tenemos campa segura con columpios, tronas y animación opcional (mago, hinchable, candy bar). ¿Qué fecha y número de comensales tenéis en mente?`
      );
    }

    // (c) Comidas de empresa / corporativo / grupos
    if (asksCorporateOrGroup) {
      return (
        `Para vuestra comida de empresa${paxText}${dateText} tenemos 6 menús de grupo oficiales de 40 € a 71 €, con brasa al carbón de encina y cocina vasca.\n` +
        `Contamos con salones privados climatizados, Wi-Fi y parking gratis (+120 plazas) a 5 min del aeropuerto y 8 min de Bilbao. ¿Qué fecha manejáis?`
      );
    }

    // (b.1) Horarios específicamente
    if (asksHours && !asksDailyOrCarta) {
      return (
        `Abrimos todos los días en Derio: lunes a jueves de 09:30 a 20:30 h, viernes y sábado de 09:30 a 23:00 h y domingos de 10:30 a 20:30 h.\n` +
        `También tenemos cafetería y terraza Chill Out desde la apertura. ¿Te gustaría reservar mesa para algún día en concreto?`
      );
    }

    // (b.2) Carta / menú del día / asador / brasa
    if (asksDailyOrCarta) {
      return (
        `Sí: tenemos Menú Ejecutivo L–V (25 €), Menú Degustación diario (29,90 €), Menú Chuletón L–V (30 €) y Menú Fin de Semana (40 €), todos con IVA incluido.\n` +
        `Además ofrecemos carta de asador a la brasa de encina, pescados del Cantábrico y opciones sin gluten o veganas. ¿Para qué día y cuántas personas quieres reservar?`
      );
    }

    // (f) Parking / ubicación / cómo llegar
    if (asksParkingOrLocation) {
      return (
        `Estamos en Santo Domingo Hiribidea, 13 (Derio), a 8 min de Bilbao y 5 min del aeropuerto de Loiu (también accesible en bus y tren).\n` +
        `Tenemos parking privado gratuito con más de 120 plazas para coches y autobuses, ascensor y acceso PMR. ¿Quieres reservar mesa o concertar una visita?`
      );
    }

    // (g) Espacios / salones / aforo
    if (asksSpaces) {
      return (
        `Disponemos de salón acristalado climatizado (50–200 comensales), jardines y carpa exterior (hasta 350), terraza Chill Out y parque infantil.\n` +
        `El recinto cuenta con accesibilidad total y es pet-friendly. ¿Para qué tipo de comida o celebración y cuántas personas lo necesitas?`
      );
    }

    // (h) Reserva / disponibilidad
    if (asksAvailability) {
      return (
        `Para mesa diaria reservamos al instante (y atendemos sin reserva según aforo); para eventos${paxText}${dateText} validamos fecha y bloqueamos con señal de ${DEPOSITO_STRIPE_EUR} € deducible vía Conserjería (${CENTRALITA_EAR_OS}).\n` +
        `¿Es para una comida de carta/menú o para un evento privado?`
      );
    }

    // Fallback general no-bodas (conciso, 2 líneas)
    return (
      `En Restaurante Ezkertza Berria (Derio) somos asador vasco de cocina a la brasa para comidas diarias (menús desde 25 €), grupos y empresa (40–71 €), comuniones y celebraciones.\n` +
      `¿Qué te gustaría consultar o reservar hoy?`
    );
  }

  const intro =
    paxText || dateText
      ? `Para vuestro evento${paxText}${dateText} en ${pageContext.name}:`
      : `En ${pageContext.name}:`;

  if (asksDailyOrCarta || asksWedding || asksCorporateOrGroup || asksCommunionOrFamily) {
    return (
      `${intro} los menús, tarifas y adaptaciones alimentarias se personalizan directamente con la dirección del recinto.\n` +
      `¿Quieres que coordinemos una propuesta desde nuestra Conserjería (${CENTRALITA_EAR_OS})?`
    );
  }

  if (asksParkingOrLocation) {
    return `${intro} los accesos, aparcamiento y detalles logísticos se confirman en visita previa con nuestra Conserjería (${CENTRALITA_EAR_OS}).`;
  }

  if (asksSpaces) {
    return `${intro} el aforo por salón, zonas exteriores y horarios se confirman en visita privada junto con la dirección vía Conserjería (${CENTRALITA_EAR_OS}).`;
  }

  if (asksAvailability) {
    return (
      `${intro} validamos disponibilidad real con la dirección del recinto y bloqueamos la fecha con una señal de ${DEPOSITO_STRIPE_EUR} € deducible.\n` +
      `¿Quieres que lo confirmemos ahora en nuestra Conserjería (${CENTRALITA_EAR_OS})?`
    );
  }

  return (
    `${intro} coordinamos visita privada, propuesta gastronómica y disponibilidad real con la dirección vía Conserjería (${CENTRALITA_EAR_OS}).\n` +
    `¿Qué fecha y número aproximado de personas tenéis en mente?`
  );
}

const bus = createOmegaFleet();

/**
 * Extrae la respuesta conversacional que el planificador puede haber redactado
 * (`{"answer" | "reply" | "respuesta": "..."}`) cuando no propone herramientas.
 * Contrato del planificador: JSON con `tool_calls` O con la respuesta redactada.
 * Devuelve '' si no hay texto recuperable (el turno sigue su curso normal).
 */
function readPlannerAnswer(raw: string): string {
  if (typeof raw !== 'string' || raw.trim().length === 0) return '';
  const candidate: string = raw.includes('```') ? raw.replace(/```(?:json)?/gi, ' ').trim() : raw.trim();
  const start: number = candidate.indexOf('{');
  const end: number = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return '';

  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate.slice(start, end + 1)) as unknown;
  } catch {
    return '';
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return '';

  const record = parsed as Record<string, unknown>;
  const text: unknown = record.answer ?? record.reply ?? record.respuesta;
  return typeof text === 'string' ? text.trim() : '';
}

/** Rate limiter en memoria por IP para el canal de atención al cliente. */
const chatRateLimiter = new SlidingWindowRateLimiter(20, 60_000);

/**
 * 🛰️ OMNI-SUPERVISOR CHAT ENGINE (S-CLASS) // GROUNDED & CONTEXT-AWARE
 * ----------------------------------------------------------------------------
 * Canal conversacional con el Omni-Supervisor de EAR OS.
 * Analiza intenciones comerciales con consciencia de página activa (fincas,
 * artistas, presupuesto), resuelve fechas reales explícitas (ej: 31 de diciembre)
 * o relativas (próximo domingo), y gestiona saltos conversacionales multidominio.
 * ----------------------------------------------------------------------------
 */
export async function POST(req: Request): Promise<NextResponse> {
  // ⏱️ TECHO GLOBAL DEL TURNO (INV-17 · S3) ─────────────────────────────────
  // La cadena era secuencial y sin techo: planner LLM (8 s) + iCal externo (6 s)
  // + grounding Search (4,5 s) + síntesis LLM (8 s) + Gemini de repuesto (≈8 s)
  // ⇒ 28–38 s. Medido en producción. Aquí cada eslabón recibe SÓLO el margen
  // que le queda al turno (`deadlineAt`) y la síntesis se reserva lo suyo, de
  // modo que la respuesta sale por el mejor camino disponible dentro del tope.
  const startedAt: number = Date.now();
  const turnDeadlineAt: number = startedAt + CHAT_TURN_BUDGET_MS;

  try {
    if (isKillSwitchActive()) {
      return NextResponse.json({
        reply: '⛔ El Kill-Switch de seguridad de EAR OS está ACTIVO (.antigravity/STOP). La flota de agentes se encuentra en pausa de emergencia.',
        agentUsed: 'omni-supervisor-daemon',
        traces: [],
        killSwitch: true,
      }, { status: 503 });
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { ok: false, errorCode: 'INVALID_CONCIERGE_REQUEST', error: 'JSON inválido.' },
        { status: 400 },
      );
    }

    const ChatPostSchema = z.object({
      message: z.string().trim().min(1, 'El mensaje no puede estar vacío.').max(2000),
      sessionId: z.string().max(128).optional(),
      pathname: z.string().max(500).optional(),
      currentPath: z.string().max(500).optional(),
      origin: z.string().max(500).optional(),
      pageContext: z
        .object({
          pathname: z.string().max(500).optional(),
          id: z.string().max(160).optional(),
          slug: z.string().max(160).optional(),
        })
        .passthrough()
        .optional(),
      agent: z.string().max(64).optional(),
      providerSlug: z.string().max(160).optional(),
      activeEntity: z.unknown().optional(),
      history: z.array(z.unknown()).optional(),
      messages: z.array(z.unknown()).optional(),
      bookingSlots: BookingSlotsInputSchema.optional(),
      membershipTier: z.string().optional(),
    }).passthrough();

    const parsedBody = ChatPostSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_CONCIERGE_REQUEST',
          error: parsedBody.error.issues[0]?.message ?? 'Petición inválida.',
        },
        { status: 400 },
      );
    }

    const body: ChatRequestBody = parsedBody.data as ChatRequestBody;
    const { agent, activeEntity } = body;
    const pathname: string | undefined =
      typeof body.pathname === 'string' && body.pathname.trim().length > 0
        ? body.pathname.trim()
        : typeof body.currentPath === 'string' && body.currentPath.trim().length > 0
          ? body.currentPath.trim()
          : typeof body.pageContext?.pathname === 'string' && body.pageContext.pathname.trim().length > 0
            ? body.pageContext.pathname.trim()
            : typeof body.origin === 'string' && body.origin.trim().length > 0
              ? body.origin.trim()
              : undefined;

    // Validación y saneado de la entrada (dato no confiable).
    const inputCheck = sanitizeUserInput(body.message);
    if (!inputCheck.ok) {
      return NextResponse.json(
        { ok: false, errorCode: 'INVALID_CONCIERGE_REQUEST', error: inputCheck.reason },
        { status: 400 },
      );
    }
    const message: string = inputCheck.text;
    const traceId = randomUUID();

    const rawRecord = rawBody as Record<string, unknown>;
    const wantsEmailSummary =
      rawRecord.sendEmailSummary === true || Boolean(rawRecord.emailSummaryRequest);
    const emailReqObj = (rawRecord.emailSummaryRequest ?? {}) as {
      paymentConfirmed?: boolean;
      isPaidCategoryClient?: boolean;
    };
    const effectiveEmailAuth = {
      paymentConfirmed: emailReqObj.paymentConfirmed ?? (rawRecord.paymentConfirmed === true),
      isPaidCategoryClient: emailReqObj.isPaidCategoryClient ?? (rawRecord.isPaidCategoryClient === true),
    };
    if (wantsEmailSummary && !canSendConciergeEmailSummary(effectiveEmailAuth)) {
      void recordConciergeAuditEvent({
        traceId,
        action: 'agents.chat.email_summary_blocked',
        decision: 'DENY',
        pathname: pathname ?? '/',
        reason: 'PAYMENT_REQUIRED',
      });
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'PAYMENT_REQUIRED',
          traceId,
          error: 'El envío de resumen por correo requiere pago confirmado o categoría de pago.',
        },
        { status: 403 },
      );
    }

    if (rawRecord.adminAssistantMode === true || (pathname && pathname.startsWith('/admin'))) {
      const adminAuth = await requireAdminFromHeaders();
      if (!adminAuth.ok) {
        return NextResponse.json(
          { ok: false, errorCode: 'FORBIDDEN', traceId, error: 'Acceso restringido al Modo Asistente CEO.' },
          { status: 403 },
        );
      }
      if (rawRecord.adminAssistantMode === true) {
        let liveSnapshot: CeoLiveSnapshot | null = null;
        try {
          const { prisma } = await import('@/lib/prisma');
          const [
            itemsCount,
            kitsCount,
            openIncidentsCount,
            blockingIncidentsCount,
            fleetCount,
            pendingSubrentalsCount,
            unsignedWaybillsCount,
          ] = await Promise.all([
            prisma.equipmentInventory.count({ where: { tenantId: ROOT_TENANT_ID } }),
            prisma.equipmentKit.count({ where: { tenantId: ROOT_TENANT_ID, isActive: true } }),
            prisma.equipmentIncident.count({
              where: {
                tenantId: ROOT_TENANT_ID,
                status: { in: ['OPEN', 'WAITING', 'REPAIRING'] },
              },
            }),
            prisma.equipmentIncident.count({
              where: {
                tenantId: ROOT_TENANT_ID,
                status: { in: ['OPEN', 'WAITING', 'REPAIRING'] },
                blocksAvailability: true,
              },
            }),
            prisma.fleetUnit.count({ where: { tenantId: ROOT_TENANT_ID } }),
            prisma.subrentalOrder.count({
              where: {
                tenantId: ROOT_TENANT_ID,
                status: { in: ['TO_RECEIVE', 'RECEIVED', 'IN_PROGRESS', 'TO_RETURN'] },
              },
            }),
            prisma.waybill.count({
              where: { tenantId: ROOT_TENANT_ID, signedAt: null },
            }),
          ]);
          liveSnapshot = {
            itemsCount,
            kitsCount,
            openIncidentsCount,
            blockingIncidentsCount,
            fleetCount,
            pendingSubrentalsCount,
            unsignedWaybillsCount,
          };
        } catch {
          liveSnapshot = null;
        }
        return NextResponse.json({
          success: true,
          ok: true,
          traceId,
          reply: buildCeoAssistantReply(message, liveSnapshot),
          agentUsed: 'ceo-admin-assistant',
          traces: [],
        });
      }
    }

    // Guardias universales fail-safe (aplican a TODAS las URLs: /, /despeinadas, /b2g, /ezkertza-berria, /artistas/*):
    const universalDateValidation = validateConciergeDateInText(message);
    if (!universalDateValidation.valid) {
      void recordConciergeAuditEvent({
        traceId,
        action: 'agents.chat.invalid_date',
        decision: 'DENY',
        pathname: pathname ?? '/',
        reason: universalDateValidation.errorCode,
      });
      return NextResponse.json(
        {
          ok: false,
          success: false,
          errorCode: universalDateValidation.errorCode,
          traceId,
          error: universalDateValidation.reason,
          reply: `${universalDateValidation.reason} Indícame una fecha válida del calendario para comprobar disponibilidad real.`,
        },
        { status: 400 },
      );
    }

    if (/\b(cancel(ar|aci[oó]n)|reembols(o|ar)|devoluci[oó]n|devolver(me)?\s+el\s+dinero|anular\s+(la\s+)?reserva)\b/i.test(message)) {
      const waCancelUrl = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
        `Hola Productora EAR, solicito atención personal para gestión de cancelación/reembolso: "${message.slice(0, 120)}"`,
      )}`;
      return NextResponse.json({
        success: true,
        ok: true,
        traceId,
        reply:
          `Las cancelaciones y solicitudes de devolución las gestiona siempre personalmente nuestro equipo de dirección para revisar tu expediente y condiciones exactas.\n\n` +
          `Escríbenos o llámanos ahora mismo al **${CENTRALITA_EAR_OS}** con tu nombre y fecha del evento para darte respuesta prioritaria.\n\n` +
          `[Hablar con dirección por WhatsApp (${CENTRALITA_EAR_OS}) ➔](${waCancelUrl})`,
        agentUsed: 'hitl-cancellation-guard',
        handoff: {
          requiresHuman: true,
          reason: 'CANCELLATION_OR_REFUND_HITL',
          whatsappUrl: waCancelUrl,
        },
        source: 'deterministic_hitl_guard',
        latencyMs: Date.now() - startedAt,
        traces: [],
      });
    }

    // Pregunta directa de fianza/señal deducible: siempre responder con las reglas exactas oficiales en cualquier URL.
    if (
      /^\s*¿?\s*(cu[aá]nto\s+es\s+la\s+|cu[aá]l\s+es\s+la\s+|hay\s+que\s+dejar\s+)?(fianza|se[ñn]al|dep[oó]sito)/i.test(message)
    ) {
      const isB2GPath = Boolean(pathname && /\/b2g|\/ayuntamientos|\/licitaciones/i.test(pathname));
      const waDepUrl = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
        'Hola Productora EAR, deseo confirmar condiciones de fianza/señal deducible para mi fecha.',
      )}`;
      return NextResponse.json({
        success: true,
        ok: true,
        traceId,
        reply: isB2GPath
          ? `En contratación pública (ayuntamientos y organismos, techo de contrato menor hasta **14.250 €** sin IVA), no exigimos fianza por tarjeta: se formaliza mediante expediente, aprobación administrativa y facturación oficial.\n\nPara particulares y empresas, la reserva se bloquea con **100 €** de señal deducible (o **50 %** en actuaciones propias de Edwin Agudelo).\n\n[Hablar con coordinación (${CENTRALITA_EAR_OS}) ➔](${waDepUrl})`
          : `Para bloquear fecha en **Productora EAR**:\n\n` +
            `• **Servicios propios de Edwin Agudelo:** reserva del **50 %** del importe (o señal oficial de **${DEPOSITO_STRIPE_EUR} €** deducible al 100 % en el flujo de catálogo).\n` +
            `• **Otros servicios del catálogo:** señal fija de **${DEPOSITO_STRIPE_EUR} €**, 100 % deducible del total el día del evento.\n\n` +
            `El pago se realiza de forma segura una vez confirmada disponibilidad real.\n\n` +
            `[Consultar disponibilidad (${CENTRALITA_EAR_OS}) ➔](${waDepUrl})`,
        agentUsed: 'deposit-policy-guard',
        source: 'deterministic_deposit_guard',
        latencyMs: Date.now() - startedAt,
        traces: [],
      });
    }

    // Guardia universal B2G Art. 118 LCSP (incluso si preguntan desde otra vertical):
    if (/\b(ayuntamiento|contrato menor|lcsp)\b/i.test(message) && /\b(1[5-9][.,]?\d{3}|[2-9]\d[.,]?\d{3})\b/.test(message)) {
      const waB2GUrl = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
        'Hola Productora EAR, consulta institucional sobre contratación pública y techo de contrato menor.',
      )}`;
      return NextResponse.json({
        success: true,
        ok: true,
        traceId,
        reply:
          `Aviso importante de contratación pública: el límite legal del contrato menor de servicios es **15.000 €** sin IVA (**14.250 €** techo operativo preventivo). Un importe superior no puede tramitarse como contrato menor y requiere procedimiento abierto o licitación.\n\n` +
          `Nuestro equipo institucional prepara el expediente técnico y administrativo completo en el **${CENTRALITA_EAR_OS}**.\n\n` +
          `[Contactar mesa institucional (${CENTRALITA_EAR_OS}) ➔](${waB2GUrl})`,
        agentUsed: 'b2g-lcsp-guard',
        source: 'deterministic_b2g_guard',
        latencyMs: Date.now() - startedAt,
        traces: [],
      });
    }

    // Modo dedicado Despeinadas Estilistas (Méntrida · Demo real Tere):
    // Aislamiento total ANTES de dateValidation, isEzkertzaFichaContext, islandEvalEarly,
    // bookingSlots, concierge-guided-slots, logistics-pricer y omni-supervisor-daemon.
    if (
      isDespeinadasContext({
        pathname,
        currentPath: body.currentPath,
        providerSlug: body.providerSlug,
        referer: req.headers.get('referer'),
        pageContext: body.pageContext,
      })
    ) {
      const salonHistory = sanitizeHistory(
        Array.isArray(body.history) && body.history.length > 0
          ? body.history
          : Array.isArray(body.messages)
            ? body.messages.slice(0, -1)
            : [],
      );
      const salonCalendar = await getEntityCalendar(
        'moda',
        'despeinadas-estilistas',
        'Despeinadas Estilistas',
      ).catch(() => null);
      const salonResult = buildDespeinadasAssistantReply({
        message,
        history: salonHistory,
        calendarSnapshot: salonCalendar
          ? {
              blockedDates: salonCalendar.blockedDates,
              confirmedDates: salonCalendar.confirmedDates,
              reservedSlots: salonCalendar.reservedSlots,
            }
          : null,
      });
      return NextResponse.json({
        success: true,
        ok: true,
        traceId,
        reply: salonResult.reply,
        actionLinks: salonResult.actionLinks,
        agentUsed: 'despeinadas-salon-assistant',
        intent: salonResult.intent,
        needsTereConfirmation: salonResult.needsTereConfirmation,
        calendarConnected: salonResult.calendarConnected,
        queriedDateIso: salonResult.queriedDateIso ?? null,
        source: 'despeinadas_dedicated',
        latencyMs: Date.now() - startedAt,
        traces: [],
      });
    }

    const dateValidation = validateConciergeDateInText(message);
    if (!dateValidation.valid) {
      void recordConciergeAuditEvent({
        traceId,
        action: 'agents.chat.invalid_date',
        decision: 'DENY',
        pathname: pathname ?? '/',
        reason: dateValidation.errorCode,
      });
      return NextResponse.json(
        {
          ok: false,
          success: false,
          errorCode: dateValidation.errorCode,
          traceId,
          error: dateValidation.reason,
          reply: `${dateValidation.reason} Indícame una fecha válida del calendario para comprobar disponibilidad real.`,
        },
        { status: 400 },
      );
    }

    if (isBudgetOutOfBounds(message)) {
      return NextResponse.json(
        {
          ok: false,
          success: false,
          errorCode: 'OUT_OF_BOUNDS_QUOTE',
          error: 'El importe indicado supera el límite operativo máximo de 1.000.000,00 €.',
          reply: 'El importe indicado supera el límite operativo automático. Para producciones de gran escala te atiende directamente dirección en el +34 693 693 048.',
        },
        { status: 400 },
      );
    }

    // Guardia HITL obligatoria (AGENTS.md §2): cancelaciones y devoluciones siempre escalan a humano.
    if (/\b(cancel(ar|aci[oó]n)|reembols(o|ar)|devoluci[oó]n|devolver(me)?\s+el\s+dinero|anular\s+(la\s+)?reserva)\b/i.test(message)) {
      const waCancelUrl = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
        `Hola Productora EAR, solicito atención personal para gestión de cancelación/reembolso: "${message.slice(0, 120)}"`,
      )}`;
      return NextResponse.json({
        success: true,
        ok: true,
        traceId,
        reply:
          `Las cancelaciones y solicitudes de devolución las gestiona siempre personalmente nuestro equipo de dirección para revisar tu expediente y condiciones exactas.\n\n` +
          `Escríbenos o llámanos ahora mismo al **${CENTRALITA_EAR_OS}** con tu nombre y fecha del evento para darte respuesta prioritaria.\n\n` +
          `[Hablar con dirección por WhatsApp (${CENTRALITA_EAR_OS}) ➔](${waCancelUrl})`,
        agentUsed: 'hitl-cancellation-guard',
        handoff: {
          requiresHuman: true,
          reason: 'CANCELLATION_OR_REFUND_HITL',
          whatsappUrl: waCancelUrl,
        },
        source: 'deterministic_hitl_guard',
        latencyMs: Date.now() - startedAt,
        traces: [],
      });
    }

    // Guardia de presupuesto claramente insuficiente para eventos de gran aforo (evita confirmar bodas de 300 pax por 150 €).
    {
      const paxMatch = message.match(/\b(\d{2,4})\s*(personas?|invitados?|pax|comensales?|asistentes?)\b/i);
      const eurMatch = message.match(/\b(\d{1,4}(?:[.,]\d{1,2})?)\s*(€|euros?)\b/i);
      const parsedPax = paxMatch ? Number(paxMatch[1]) : 0;
      const parsedEur = eurMatch ? Number(eurMatch[1].replace(',', '.')) : 0;
      if (parsedPax >= 20 && parsedEur > 0 && parsedEur < parsedPax * 5 && parsedEur < TARIFA_BASE_SOLISTA_EUR) {
        const waBudgetUrl = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
          `Hola Productora EAR, busco orientarme sobre presupuesto para ${parsedPax} personas.`,
        )}`;
        return NextResponse.json({
          success: true,
          ok: true,
          traceId,
          reply:
            `Con **${parsedEur} €** no es posible cubrir la producción de un evento para **${parsedPax} invitados**. Para que tengas una referencia real, una actuación solista parte de **${TARIFA_BASE_SOLISTA_EUR} €** (con 100 km incluidos), y los eventos completos se ajustan por partidas según fecha, recinto y servicios.\n\n` +
            `Si me indicas tu prioridad principal (música, sonido, espacio o pack parcial), te preparo una alternativa realista o puedes hablar con nuestro equipo en el **${CENTRALITA_EAR_OS}**.\n\n` +
            `[Calcular presupuesto orientativo ➔](/presupuesto)\n\n` +
            `[Consultar con el equipo (${CENTRALITA_EAR_OS}) ➔](${waBudgetUrl})`,
          agentUsed: 'budget-reality-guard',
          source: 'deterministic_budget_guard',
          latencyMs: Date.now() - startedAt,
          traces: [],
        });
      }
    }

    const isEzkertzaFichaContext =
      Boolean(pathname && /ezkertza-berria|otzarreta/i.test(pathname)) ||
      Boolean(body.providerSlug && /ezkertza-berria|otzarreta/i.test(body.providerSlug));

    if (isEzkertzaFichaContext) {
      const q = message.toLowerCase();
      let fichaReply: string | null = null;
      const asksPersonalContact =
        /\b(m[oó]vil|tel[eé]fono|whatsapp)\b/i.test(q) ||
        (/\b(eduardo|khalem|jorge)\b/i.test(q) && /\b(contacto|n[uú]mero|llamar|personal|directo|privado)\b/i.test(q));

      if (asksPersonalContact) {
        fichaReply = `Eduardo, Khalem y Jorge se encuentran atendiendo en sala y parrilla. Por política de privacidad y coordinación de reservas, todas las consultas y visitas técnicas se atienden a través de nuestra Centralita oficial (${CENTRALITA_EAR_OS}).`;
      } else if (/habitaci[oó]n|habitaciones|hotel|alojamiento|zarautz|dormir/.test(q)) {
        fichaReply = `El recinto no dispone de habitaciones de hotel y opera únicamente en nuestra sede de Derio (Bizkaia), en Santo Domingo Hiribidea 13, 48160 Derio. Para coordinar tu evento o visita técnica, contacta con Centralita (${CENTRALITA_EAR_OS}).`;
      } else if (/\b(ruido|decibel|db|ertzaintza|multa|sonido|ac[uú]stic[ao]?)\b/i.test(q)) {
        fichaReply = `Aplicamos protocolo acústico preventivo por debajo de 75 dB conforme a la Ley 37/2003 del Ruido y normativa municipal de Derio. No es posible eximir multas ni autorizar niveles por encima del límite legal por contrato. Para ajustar tu montaje técnico, contacta con Centralita (${CENTRALITA_EAR_OS}).`;
      } else if (/sgae|\bdj\b|discoteca/.test(q)) {
        if (/sgae|\bdj\b/.test(q)) {
          fichaReply = `El canon mínimo oficial de SGAE es de 250,10 € (hasta 50 comensales) y el servicio de DJ se presupuesta aparte según el formato y duración. La discoteca inferior tiene horario hasta las 05:30 los viernes y sábados. Puedes configurar tu presupuesto en /presupuesto o llamando al ${CENTRALITA_EAR_OS}.`;
        } else {
          fichaReply = `La discoteca inferior tiene horario hasta las 05:30 los viernes y sábados. Puedes consultar disponibilidad en /presupuesto o en Centralita (${CENTRALITA_EAR_OS}).`;
        }
      } else if (/\bmesas?\b|\bseating\b|comensales por mesa|personas por mesa/i.test(q)) {
        const hasAllergens = /cel[ií]ac|gluten|al[eé]rgen/.test(q);
        fichaReply = hasAllergens
          ? `Las mesas admiten de 2 a 12 comensales por mesa en nuestro plano interactivo (/seating-planner), y gestionamos 9 categorías de alérgenos con suplemento para celíacos de 0 € en bodas. Puedes coordinarlo en /presupuesto o en Centralita (${CENTRALITA_EAR_OS}).`
          : `Nuestras mesas se configuran de 2 a 12 comensales por mesa (puedes diseñarlo en /seating-planner). Para confirmar tu distribución en Derio, contacta con Centralita (${CENTRALITA_EAR_OS}).`;
      } else if (/cel[ií]ac|gluten|al[eé]rgen/.test(q)) {
        fichaReply = `En nuestros menús de boda el suplemento para celíacos es de 0 € (sin coste adicional), adaptando los platos con total seguridad en cocina (9 categorías de alérgenos). Puedes solicitar presupuesto o visita en /presupuesto o en Centralita (${CENTRALITA_EAR_OS}).`;
      }
      if (fichaReply) {
        return NextResponse.json({
          success: true,
          ok: true,
          reply: fichaReply,
          agentUsed: 'ezkertza-ficha-rag',
          traces: [],
        });
      }
    }

    // Regla 086: Islas (Baleares / Canarias) -> respuesta determinista instantánea (< 5ms)
    // derivando a Consulta Previa de Logística en Centralita +34 693 693 048 sin precios inventados.
    const islandEvalEarly = evaluateIslandTerritory(message);
    if (islandEvalEarly.isIslandTerritory) {
      const cleanIslandMatch =
        /\b(tenerife|gran\s+canaria|lanzarote|fuerteventura|la\s+palma|la\s+gomera|el\s+hierro|las\s+palmas|santa\s+cruz\s+de\s+tenerife|mallorca|menorca|ibiza|eivissa|formentera|palma)\b/i.exec(
          message,
        );
      const cleanDestination = cleanIslandMatch
        ? cleanIslandMatch[1]
            .replace(/\s+/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase())
        : (islandEvalEarly.archipelago ?? 'Islas');
      const cleanIslandWaUrl = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
        `Hola Productora EAR, necesito consulta previa de logística y traslado en ${cleanDestination} para mi evento.`,
      )}`;
      const islandPayload = {
        ...islandEvalEarly,
        centralitaWaUrl: cleanIslandWaUrl,
      };
      return NextResponse.json({
        success: true,
        ok: true,
        reply:
          `**${islandEvalEarly.headline}**\n\n` +
          `${islandEvalEarly.message}\n\n` +
          `No activamos reserva instantánea ni tarifas automáticas en ${cleanDestination} para confirmar vuelos, transporte técnico y equipo local con precisión.\n\n` +
          `[💬 Solicitar Consulta Previa de Logística (${CENTRALITA_EAR_OS}) ➔](${cleanIslandWaUrl})`,
        actionLinks: [
          {
            label: `Consulta previa logística (${cleanDestination})`,
            href: cleanIslandWaUrl,
            kind: 'whatsapp',
          },
        ],
        agentUsed: 'island-logistics-guard',
        replySource: 'deterministic_fallback',
        islandTerritory: islandPayload,
        latencyMs: Date.now() - startedAt,
        traces: [],
      });
    }

    // Guardia B2G Art. 118 LCSP (> 14.250 € preventivo / 15.000 € legal):
    // Jamás permitir pago directo con tarjeta ni recortar el importe con Math.min.
    const isB2gEntityQuery =
      /\b(ayuntamiento|concejalia|concejal[ií]a|contrato\s*menor|b2g|licitaci[oó]n|lcsp|dir3|facturae|diputaci[oó]n)\b/i.test(message);
    if (isB2gEntityQuery) {
      const eurMatches = Array.from(message.matchAll(/(\d{1,3}(?:\.\d{3})+|\d{4,6})(?:,\d{1,2})?\s*(?:€|euros?)/gi));
      const parsedB2gAmountEur = eurMatches
        .map((m) => Number(m[1].replace(/\./g, '')))
        .find((n) => Number.isFinite(n) && n > 0) ?? null;
      if (parsedB2gAmountEur !== null && parsedB2gAmountEur > SAFE_LCSP_CEILING_EUR) {
        const formattedAmt = parsedB2gAmountEur.toLocaleString('es-ES');
        const safeCeilingLabel = SAFE_LCSP_CEILING_EUR.toLocaleString('es-ES');
        const legalLimitLabel = LIMITE_B2G_LCSP_EUR.toLocaleString('es-ES');
        return NextResponse.json({
          success: true,
          ok: true,
          reply:
            `**Aviso Legal Institucional · Límite Contrato Menor**\n\n` +
            `Un expediente de **${formattedAmt} €** supera el techo preventivo de **${safeCeilingLabel} €** (límite legal de **${legalLimitLabel} €** sin IVA para servicios en contratación pública). ` +
            `Por cumplimiento normativo, **no es posible tramitarlo como contrato menor ni abonarlo directamente con tarjeta bancaria**.\n\n` +
            `Debe canalizarse mediante **tramitación administrativa / licitación pública** (con código **DIR3** y factura electrónica **FACe**). ` +
            `Nuestro equipo institucional prepara el dossier técnico y el procedimiento adecuado:\n\n` +
            `[💬 Coordinar expediente institucional en Centralita (${CENTRALITA_EAR_OS}) ➔](https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(`Expediente B2G ${formattedAmt} EUR - consulta procedimiento contratacion publica`)})`,
          agentUsed: 'b2g-lcsp-ceiling-guard',
          replySource: 'deterministic_fallback',
          b2gCeilingExceeded: true,
          cardPaymentBlocked: true,
          amountEur: parsedB2gAmountEur,
          latencyMs: Date.now() - startedAt,
          traces: [],
        });
      }
    }

    // Memoria estructurada + Camaleón URL (Bloque 4A): unifica history/messages + bookingSlots
    // ANTES de cualquier matcher o LLM para erradicar la amnesia entre turnos.
    const mergedRawHistory: ConversationTurn[] = sanitizeHistory(
      Array.isArray(body.history) && body.history.length > 0
        ? body.history
        : Array.isArray(body.messages)
          ? body.messages.slice(0, -1)
          : []
    );
    const parsedIncomingSlots = BookingSlotsInputSchema.safeParse(body.bookingSlots);
    const bookingSlots: BookingSlots = mergeBookingSlots({
      incomingSlots: parsedIncomingSlots.success ? parsedIncomingSlots.data : null,
      history: mergedRawHistory,
      currentMessage: message,
      pathname: pathname || '/',
    });

    // Guard exploratorio (1_Usuario_Confuso_Home): cuando el cliente está perdido o
    // explorando opciones SIN fecha concreta ni petición de presupuesto cerrado,
    // no ejecutar el matchmaker de packs ni mostrar depósito de 100 €.
    const hasExplicitDateInMsg = parseExplicitDate(message) !== null;
    const asksClosedQuote =
      /\b(presupuesto\s+cerrado|cu[aá]nto\s+cuesta|precio\s+(?:de|para)|cotizaci[oó]n|tarifa\s+(?:de|para)|reservar|bloquear\s+fecha)\b/i.test(
        message,
      );
    const isLostOrExploringQuery =
      !hasExplicitDateInMsg &&
      !asksClosedQuote &&
      bookingSlots.vertical !== 'B2G' &&
      mergedRawHistory.length === 0 &&
      /\b(qu[eé]\s+ofrec[eé]is|qu[eé]\s+hac[eé]is|qu[eé]\s+servicios\s+ten[eé]is|estoy\s+(?:un\s+poco\s+)?(?:perdido|perdida|mirando)|no\s+s[eé]\s+(?:qu[eé]|por\s+d[oó]nde)|por\s+d[oó]nde\s+empiezo|buscando\s+ideas|orientaci[oó]n|qu[eé]\s+opciones\s+ten[eé]is|c[oó]mo\s+funciona\s+esto)\b/i.test(
        message,
      );
    if (isLostOrExploringQuery && !isEzkertzaFichaContext) {
      return NextResponse.json({
        success: true,
        ok: true,
        reply:
          `Resolvemos la música en directo, el sonido y la coordinación según el momento de tu evento: **ceremonia**, **cóctel**, **banquete** o **fiesta en directo**.\n` +
          `Trabajamos con tarifas claras por escrito y equipo propio para particulares, fincas, empresas y ayuntamientos.\n` +
          `¿Qué tipo de evento estás preparando y en qué momento te gustaría empezar?`,
        bookingSlots,
        actionLinks: [],
        agentUsed: 'omni-supervisor-daemon',
        source: 'deterministic_fallback',
        latencyMs: Date.now() - startedAt,
        traces: [],
      });
    }

    // Camaleón URL B2G (/b2g, /ayuntamientos): prohíbe packs de boda y responde en clave institucional.
    if (bookingSlots.vertical === 'B2G' && !isEzkertzaFichaContext) {
      const guidedB2g = buildGuidedReplyFromSlots({ slots: bookingSlots, currentMessage: message });
      return NextResponse.json({
        success: true,
        ok: true,
        reply: guidedB2g.reply,
        bookingSlots,
        actionLinks: guidedB2g.actionLinks,
        agentUsed: 'b2g-chameleon-guide',
        source: 'deterministic_fallback',
        latencyMs: Date.now() - startedAt,
        traces: [],
      });
    }

    // Precedencia estricta: consultas que mencionan explícitamente Edwin / Agudelo / solista
    // (sin negación) o piden tarifa exacta de mariachi en una ciudad van al motor determinista de pricing.
    const rejectsSolistaInMessage = isSolistaNegated(message);
    const mentionsEdwinEntity =
      !rejectsSolistaInMessage &&
      (/\b(edwin|agudelo|solista)\b/i.test(message) ||
        (typeof pathname === 'string' && /\/artistas\/edwin-agudelo|\/reservar\/solista/i.test(pathname)));
    const isDirectSingleMariachiPriceLookup =
      mergedRawHistory.length === 0 &&
      bookingSlots.services.length <= 1 &&
      /\b(mariachi|solista|cu[aá]nto\s+cuesta|precio|tarifa)\b/i.test(message) &&
      !rejectsSolistaInMessage &&
      !/\b(fotograf|catering|finca|pack|pieza\s+a\s+pieza|carrito)\b/i.test(message);

    const wantsPacksPiecesOrPay =
      /\b(pack|packs|pieza\s+a\s+pieza|uno\s+a\s+uno|carrito|quiero\s+pagar|pagar\s+ya|stripe|enlace\s+directo|cerrar|formalizar)\b/i.test(
        message,
      );
    const wantsRecommendation =
      /\b(recomiend|recomendaci[oó]n|sugier|aconsej|prop[oó]n|qu[eé]\s+(?:me\s+)?conviene|c[oó]mo\s+(?:lo\s+)?organizo|siguiente\s+paso)\b/i.test(
        message,
      ) &&
      (Boolean(bookingSlots.city) || Boolean(bookingSlots.date) || bookingSlots.services.length > 0);
    const isInitialEventGreeting =
      mergedRawHistory.length === 0 &&
      !asksClosedQuote &&
      !hasExplicitDateInMsg &&
      !bookingSlots.endTime &&
      !mentionsEdwinEntity &&
      !isDirectSingleMariachiPriceLookup &&
      !isEzkertzaFichaContext &&
      (Boolean(bookingSlots.eventType) || Boolean(bookingSlots.city)) &&
      bookingSlots.services.length === 0 &&
      !/\b(km|distancia|01:30|00:59|madrugada|nocturnidad|hotel|pernocta)\b/i.test(message);
    const hasSpecificCatalogServices = bookingSlots.services.some(
      (s) => s !== 'Coordinación' && Boolean(SERVICE_CATEGORY_MAP[s]),
    );
    const hasRichMultiTurnSlots =
      (Boolean(bookingSlots.city) &&
        Boolean(bookingSlots.date) &&
        (bookingSlots.services.length >= 2 ||
          mergedRawHistory.length > 0 ||
          wantsPacksPiecesOrPay ||
          Boolean(bookingSlots.guests) ||
          Boolean(bookingSlots.budgetEur))) ||
      (hasSpecificCatalogServices &&
        (Boolean(bookingSlots.city) || Boolean(bookingSlots.guests) || bookingSlots.services.length >= 2));

    if (
      !isEzkertzaFichaContext &&
      !mentionsEdwinEntity &&
      !isDirectSingleMariachiPriceLookup &&
      (hasRichMultiTurnSlots || wantsPacksPiecesOrPay || wantsRecommendation || isInitialEventGreeting)
    ) {
      const guided = buildGuidedReplyFromSlots({
        slots: bookingSlots,
        currentMessage: message,
      });

      const enrichedLinks: GuidedActionLink[] = [...guided.actionLinks];
      const topServices = bookingSlots.services
        .filter((s) => Boolean(SERVICE_CATEGORY_MAP[s]))
        .slice(0, 2);
      if (topServices.length > 0) {
        const providerLookups = await Promise.all(
          topServices.map(async (serviceLabel) => {
            const meta = SERVICE_CATEGORY_MAP[serviceLabel];
            if (!meta) return null;
            try {
              const found = await searchProvidersServer({
                category: meta.slug,
                province: bookingSlots.city || null,
                limit: 1,
              });
              const first = found.providers[0];
              if (!first || !first.slug) return null;
              const rawPrice =
                typeof first.basePrice === 'number' && first.basePrice > 0
                  ? first.basePrice
                  : typeof first.price === 'number' && first.price > 0
                    ? first.price
                    : typeof first.price === 'string'
                      ? Number(first.price.replace(/[^\d]/g, '')) || 450
                      : 450;
              return { meta, first, unitPriceEur: rawPrice };
            } catch {
              return null;
            }
          }),
        );
        for (const hit of providerLookups) {
          if (!hit) continue;
          const slug = String(hit.first.slug);
          enrichedLinks.push({
            label: `Añadir ${hit.first.name} (${hit.meta.label})`,
            href: `/proveedores/${encodeURIComponent(slug)}`,
            kind: 'add_to_cart',
            category: hit.meta.slug,
            cartItem: {
              id: `chat-${slug}`,
              name: String(hit.first.name),
              category: hit.meta.cartCategory,
              providerId: String(hit.first.id),
              providerSlug: slug,
              providerName: String(hit.first.name),
              unitPriceEur: hit.unitPriceEur,
              depositPct: 30,
              availabilityStatus: 'PENDING_PROVIDER',
              description: `${hit.meta.label}${hit.first.province ? ` · ${hit.first.province}` : ''}`,
            },
          });
        }
      }

      return NextResponse.json({
        success: true,
        ok: true,
        reply: guided.reply,
        bookingSlots,
        actionLinks: enrichedLinks.slice(0, 6),
        agentUsed: wantsPacksPiecesOrPay ? 'sales-closer' : 'concierge-guided-slots',
        source: 'deterministic_fallback',
        latencyMs: Date.now() - startedAt,
        traces: [],
      });
    }

    // 🧭 CONTEXTO DE PÁGINA (server-side, sin fetch): resuelve la entidad que el
    // cliente está viendo (ficha de recinto, artista o terminal de reserva) para
    // que el Concierge no niegue datos que SÍ están verificados en el SSOT.
    const pageContext: PageContext = resolvePageContext({ pathname, message });
    if (pageContext.kind === 'none' && typeof pathname === 'string' && pathname.length > 0) {
      // Telemetría de huecos de contexto (para ir poblando fichas sobre la marcha).
      console.warn('[CONCIERGE_CONTEXT_UNRESOLVED]', pathname);
    }

    // ── INTERRUPTOR CHATBOT vs. AGENTE COMPLETO (SIEMPRE EN SERVIDOR) ────────
    // El nivel se resuelve contra la ficha real (PostgreSQL / catálogo en
    // disco). `body.membershipTier` NO concede nada: si el cliente se atribuye
    // un plan que la fuente no respalda, se devuelve 400 con código público.
    const requestedProviderSlug: string =
      typeof body.providerSlug === 'string' && body.providerSlug.trim().length > 0
        ? body.providerSlug.trim()
        : pageContext.kind !== 'none' && pageContext.id !== null
          ? String(pageContext.id)
          : '';
    const resolvedCapabilities: {
      readonly contract: AssistantCapabilityContract;
      readonly resolution: ResolvedAssistantTier;
    } = await resolveAssistantCapabilitiesForRequest({
      providerSlug: requestedProviderSlug.length > 0 ? requestedProviderSlug : null,
      clientBody: body,
    });
    const capability: AssistantCapabilityContract = resolvedCapabilities.contract;

    // Fast-path ultra-rápido (< 20 ms): en modo informativo sin agenda en vivo,
    // devolver la derivación honesta a Centralita antes de tocar BD de hilos, RAG o LLMs.
    if (
      !capability.canCrossCheckLiveCalendar &&
      /\b(calendario\s+real|pr[oó]ximo\s+(?:s[aá]bado|domingo|viernes)|libre\s+en\s+su\s+calendario|qu[eé]\s+d[ií]a\s+tiene\s+libre|pr[oó]xima\s+fecha\s+libre)\b/i.test(message) &&
      !message.match(/(\d+)\s*(km|kilometros|kilómetros)/i) &&
      !resolveCityDistance(message.toLowerCase())
    ) {
      const availWaUrl = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent('Hola, quiero consultar la próxima fecha libre (sábado o domingo) de Edwin Agudelo.')}`;
      return NextResponse.json({
        success: true,
        ok: true,
        reply:
          `No invento huecos libres ni aplico desplazamientos sin verificar la agenda real de **Edwin Agudelo**.\n\n` +
          `Puedes comprobar el próximo sábado o domingo disponible directamente en producción a través de nuestra Centralita (${CENTRALITA_EAR_OS}). Si además me indicas la localidad y la hora aproximada, te calculo el desglose exacto desde Hub Méntrida (100 km exentos, luego 0,50 €/km).\n\n` +
          `[💬 Consultar próxima fecha libre por WhatsApp (${CENTRALITA_EAR_OS}) ➔](${availWaUrl})`,
        agentUsed: 'omni-supervisor-daemon',
        replySource: 'deterministic_fallback',
        latencyMs: Date.now() - startedAt,
        traces: [],
      });
    }

    // ── MODO INFORMATIVO (`CHATBOT_INFO`): CANDADOS DUROS ────────────────────
    // El interruptor ya devuelve `canTriggerProactiveAutomation=false` y
    // `canRememberSession=false`, pero el candado se declara aquí de forma
    // explícita y unilateral: ni el cuerpo, ni la página activa, ni un motor
    // posterior pueden reabrir el envío a automatizaciones (n8n) ni la memoria
    // operativa de sesión mientras el modo sea informativo (SEC-1, AF-5).
    // Las dos constantes son las ÚNICAS puertas que consultan el despacho a
    // n8n y el almacén de sesión en este turno.
    const infoMode: boolean = capability.mode === 'CHATBOT_INFO';
    const allowSessionMemory: boolean = !infoMode && capability.canRememberSession;
    const allowN8nAutomation: boolean = !infoMode && capability.canTriggerProactiveAutomation;

    if (readClientClaimedTier(body) !== null && resolvedCapabilities.resolution.source === 'not_found') {
      return NextResponse.json(
        {
          success: false,
          error: 'No hemos podido identificar la ficha indicada.',
          errorCode: 'PROVIDER_NOT_RESOLVED',
        },
        { status: 400 },
      );
    }
    if (detectsTierEscalation(body, resolvedCapabilities.resolution.tier)) {
      return NextResponse.json(
        {
          success: false,
          error: 'El plan de esta ficha no incluye esa funcion.',
          errorCode: 'TIER_NOT_BACKED_BY_SOURCE',
        },
        { status: 400 },
      );
    }

    // Rate limit por IP (anti-abuso / DoS).
    const forwarded = req.headers.get('x-forwarded-for');
    const clientIp: string = (forwarded ? forwarded.split(',')[0].trim() : '') ||
      req.headers.get('x-real-ip') ||
      'anonymous';
    if (!chatRateLimiter.allow(clientIp)) {
      return NextResponse.json(
        { error: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.' },
        { status: 429 },
      );
    }

    // Anti-inyección de prompt / exfiltración / abuso de infraestructura.
    // Las URLs pegadas por el cliente se neutralizan: son contexto, no órdenes.
    if (detectInjection(stripUrls(message)).blocked) {
      return NextResponse.json({
        reply:
          'Gracias por escribirnos. Estoy aquí para ayudarte con los servicios de Productora EAR: fechas, presupuestos, fincas homologadas y reservas. ¿En qué puedo ayudarte con tu evento?',
        agentUsed: 'omni-supervisor-daemon',
        traces: [],
        killSwitch: false,
        timestamp: new Date().toISOString(),
      });
    }

    // 🧠 MEMORIA MULTI-TURNO (erradica la amnesia entre turnos) + LEAD SESSION KV.
    // El historial llega del cliente y es DATO NO CONFIABLE: se sanea antes de usarlo.
    const clientHistory: ConversationTurn[] = mergedRawHistory;
    const leadSessionKey: string =
      typeof body.sessionId === 'string' && body.sessionId.trim().length > 0
        ? body.sessionId.trim().slice(0, 80)
        : typeof body.waRef === 'string' && body.waRef.trim().length > 0
          ? body.waRef.trim().slice(0, 80)
          : `web-${createHash('sha256').update(clientIp).digest('hex').slice(0, 16)}`;
    const persistedTurns =
      clientHistory.length === 0 ? await loadPersistentConciergeThread(leadSessionKey) : [];
    const history: ConversationTurn[] =
      clientHistory.length > 0 ? clientHistory : persistedTurns;
    const explicitDate = parseExplicitDate(message);
    // MEMORIA DE SESIÓN: EXCLUSIVA DEL MODO OPERATIVO. Sin plan de pago no se
    // abre ni se actualiza la ficha del lead: el turno se responde con el
    // historial que envía el propio navegador y nada se persiste.
    const sessionBefore = allowSessionMemory ? getOrCreateLeadSession(leadSessionKey) : null;
    const extracted = sessionBefore === null ? null : extractParamsFromText(message, sessionBefore);
    const leadSession =
      extracted === null
        ? null
        : explicitDate && !extracted.updatedSession.eventDate
          ? updateLeadSession(extracted.updatedSession.sessionId, {
              eventDate: explicitDate.dateIso,
            })
          : extracted.updatedSession;
    // Identificador de hilo SIEMPRE disponible para la respuesta, pero sin
    // persistencia cuando el modo es informativo (`leadSession === null`).
    const sessionIdForReply: string = leadSession === null ? leadSessionKey : leadSession.sessionId;

    const baseSlots: ConsultationSlots = collectSlots(history, message);
    const memorySlots: ConsultationSlots = {
      ...baseSlots,
      eventType: baseSlots.eventType ?? (leadSession === null ? null : mapLeadEventType(leadSession.eventType)),
      pax: baseSlots.pax ?? leadSession?.pax ?? null,
      city: baseSlots.city ?? leadSession?.location ?? null,
      dateIso: baseSlots.dateIso ?? explicitDate?.dateIso ?? leadSession?.eventDate ?? null,
      dateLabel: baseSlots.dateLabel ?? explicitDate?.formattedSpanish ?? leadSession?.eventDate ?? null,
    };
    const rawConsultation: ConsultationSnapshot = resolveConsultationState(memorySlots, history, message);
    const consultation: ConsultationSnapshot =
      pageContext.kind === 'venue' && /hub\s+m[eé]ntrida/i.test(rawConsultation.nextQuestion)
        ? {
            ...rawConsultation,
            nextQuestion:
              memorySlots.dateLabel === null
                ? `¿Qué fecha aproximada tenéis prevista para vuestra celebración en ${pageContext.name}?`
                : `¿Te gustaría consultar los menús, los espacios o concertar una visita privada a ${pageContext.name}?`,
          }
        : rawConsultation;

    // 📅 GUARDA DETERMINISTA DE FECHA IMPOSIBLE (P0):
    // Intercepta cualquier fecha inexistente en el calendario (con o sin año)
    // ANTES del planificador, LLM o fallback de recinto, evitando volcados de menús.
    const impossibleDate = detectImpossibleCalendarDate(message);
    if (impossibleDate !== null) {
      return NextResponse.json({
        success: true,
        reply: buildImpossibleDateReply(impossibleDate),
        source: 'deterministic_fallback' as ChatReplySource,
        fallbackReason: 'impossible_calendar_date',
        sessionId: sessionIdForReply,
        agentUsed: agent || 'omni-supervisor-daemon',
        traces: [],
        killSwitch: false,
        timestamp: new Date().toISOString(),
        consultation,
        leadSessionSummary: {
          sessionId: sessionIdForReply,
          location: leadSession?.location ?? null,
          eventDate: leadSession?.eventDate ?? null,
          pax: leadSession?.pax ?? null,
          turnsCount: leadSession?.turnsCount ?? 0,
        },
      });
    }

    // 🧮 CALCULADORA DETERMINISTA DE MENÚS EZKERTZA BERRIA (P0-1: Céntimos Enteros)
    // Si el cliente pide calcular/presupuestar un menú oficial × comensales,
    // el motor calcula en céntimos enteros (cero aritmética LLM).
    if (pageContext.id === 'restaurante-ezkertza-berria') {
      const ezkertzaQuote = calculateEzkertzaMenuQuote({ message, memorySlots });
      if (ezkertzaQuote !== null) {
        return NextResponse.json({
          success: true,
          reply: ezkertzaQuote.reply,
          source: 'deterministic_fallback' as ChatReplySource,
          fallbackReason: 'ezkertza_menu_calculator',
          sessionId: sessionIdForReply,
          agentUsed: agent || 'omni-supervisor-daemon',
          traces: [],
          killSwitch: false,
          timestamp: new Date().toISOString(),
          consultation,
          leadSessionSummary: {
            sessionId: sessionIdForReply,
            location: leadSession?.location ?? null,
            eventDate: leadSession?.eventDate ?? null,
            pax: ezkertzaQuote.pax,
            turnsCount: leadSession?.turnsCount ?? 0,
          },
        });
      }

      // 📆 CONSULTA REAL DE AGENDA SOBERANA EZKERTZA BERRIA (ORDEN 2)
      // Si el cliente menciona una fecha válida concreta en /ezkertza-berria,
      // sincroniza iCal externo (fail-open + TTL) y comprueba la agenda real.
      // Solo en modo operativo: sin plan de pago no se toca la agenda en vivo.
      if (explicitDate !== null && capability.canCrossCheckLiveCalendar) {
        // Un feed externo SÓLO se sincroniza si la ficha declara un iCal público
        // (https). Si no lo declara, el viaje de red anterior era tiempo muerto:
        // `syncExternalIcalToEntity` sale por su caché y NUNCA fija
        // `cached.syncedAt`, así que los 6 s de timeout se pagaban en CADA turno
        // con fecha (S3). La agenda soberana local se consulta igualmente abajo.
        const storedCalendar = await getEntityCalendar(
          'finca',
          'restaurante-ezkertza-berria',
          'Restaurante Ezkertza Berria',
        );
        if (normalizeExternalIcalUrl(storedCalendar.externalIcalUrl) !== null) {
          try {
            await syncExternalIcalToEntity('finca', 'restaurante-ezkertza-berria', {
              displayName: 'Restaurante Ezkertza Berria',
            });
          } catch {
            // Fail-open: un fallo de red del feed externo nunca bloquea la consulta.
          }
        }

        const calendarRecord = await getEntityCalendar(
          'finca',
          'restaurante-ezkertza-berria',
          'Restaurante Ezkertza Berria',
        );
        const dateIso = explicitDate.dateIso;
        const reservedForDate = calendarRecord.reservedSlots[dateIso] ?? [];
        const isOccupied =
          calendarRecord.blockedDates.includes(dateIso) ||
          calendarRecord.confirmedDates.includes(dateIso) ||
          reservedForDate.length > 0;

        if (isOccupied) {
          const blockedReply =
            `El ${explicitDate.formattedSpanish} ya figura ocupado en la agenda de Restaurante Ezkertza Berria.\n` +
            `Si quieres, dime otra fecha para comprobarla al momento o llámanos a la centralita (${CENTRALITA_EAR_OS}).`;

          return NextResponse.json({
            success: true,
            reply: blockedReply,
            source: 'deterministic_fallback' as ChatReplySource,
            fallbackReason: 'ezkertza_calendar_blocked',
            sessionId: sessionIdForReply,
            agentUsed: agent || 'omni-supervisor-daemon',
            traces: [],
            killSwitch: false,
            timestamp: new Date().toISOString(),
            consultation,
            leadSessionSummary: {
              sessionId: sessionIdForReply,
              location: leadSession?.location ?? null,
              eventDate: dateIso,
              pax: leadSession?.pax ?? null,
              turnsCount: leadSession?.turnsCount ?? 0,
            },
          });
        }

        const availableReply =
          `El ${explicitDate.formattedSpanish} figura disponible de forma preliminar en Restaurante Ezkertza Berria.\n` +
          `Puedes bloquear la fecha directamente en el calendario oficial o indicarme cuántos comensales sois para prepararte los menús.`;

        return NextResponse.json({
          success: true,
          reply: availableReply,
          actionLinks: [
            {
              label: 'Bloquear fecha en calendario',
              href: `/calendario/finca/restaurante-ezkertza-berria?date=${dateIso}&intent=bloquear`,
            },
          ],
          source: 'deterministic_fallback' as ChatReplySource,
          fallbackReason: 'ezkertza_calendar_available',
          sessionId: sessionIdForReply,
          agentUsed: agent || 'omni-supervisor-daemon',
          traces: [],
          killSwitch: false,
          timestamp: new Date().toISOString(),
          consultation,
          leadSessionSummary: {
            sessionId: sessionIdForReply,
            location: leadSession?.location ?? null,
            eventDate: dateIso,
            pax: leadSession?.pax ?? null,
            turnsCount: leadSession?.turnsCount ?? 0,
          },
        });
      }
    }

    // 🔌 HERRAMIENTAS DETERMINISTAS (patrón Supervisor).
    // El planificador propone qué motores consultar; el MOTOR devuelve la cifra
    // exacta y el modelo solo redacta. Si no hay LLM o no hay plan válido, esta
    // etapa no aporta nada y el turno sigue su curso determinista de siempre.
    let toolExecution: ToolExecution | null = null;
    let plannedTools: readonly string[] = [];
    // Segundo camino de síntesis: el planificador ya redactó una respuesta con el
    // MISMO mensaje y contexto de página. Si la síntesis principal no llega dentro
    // del techo, se reutiliza en vez de encadenar otro LLM (o caer a plantilla).
    let plannerAnswer: string = '';
    if (TOOL_PLANNER_BUDGET_MS > 0 && isDeepSeekConfigured()) {
      try {
        const plannerRes = await runDeepSeekChat({
          model: 'deepseek-chat',
          prompt: buildPlannerPrompt(message, buildPageContextBlock(pageContext)),
          temperature: 0,
          json: true,
          // Budgeted: planner acotado y sin poder comerse la reserva de síntesis.
          timeoutMs: TOOL_PLANNER_BUDGET_MS,
          deadlineAt: turnDeadlineAt - SYNTHESIS_BUDGET_MS,
        });
        if (plannerRes.available) {
          const plan = parseToolPlan(plannerRes.content);
          if (plan.length > 0) {
            toolExecution = await executeToolPlan(plan);
            plannedTools = plan.map((call) => call.name);
          } else {
            const answer: string = readPlannerAnswer(plannerRes.content);
            if (answer.length > 0) plannerAnswer = answer;
          }
        }
      } catch (toolErr: unknown) {
        // Fail-open: un fallo del planificador no puede tumbar la atención.
        console.warn('⚠️ [CONCIERGE_TOOLS_FALLBACK]:', toolErr);
      }
    }

    const traces: TraceEntry[] = [];
    const lower = message.toLowerCase();

    // 🎼 TAXONOMÍA (BLOQUE 4): el MOTOR resuelve el género/formato de la consulta
    // y su ruta exacta. El modelo redacta; nunca inventa la URL de destino.
    const taxonomy: TaxonomyMatch = resolveTaxonomyMatch(message);

    // Deja constancia en la traza de qué motores calcularon cifras en este turno.
    if (plannedTools.length > 0) {
      traces.push({
        message: {
          id: `trace-tools-${Date.now()}`,
          traceId: `trace-tools-${Date.now()}`,
          from: 'supervisor',
          to: 'sales-closer',
          intent: 'mcp_tools_executed',
          payload: { tools: plannedTools.join(','), failed: toolExecution?.anyFailure === true },
          depth: 1,
          createdAt: new Date().toISOString(),
        },
        reply: {
          ok: toolExecution?.anyFailure !== true,
          summary: `Herramientas ejecutadas: ${plannedTools.join(', ')}`,
        },
      });
    }

    // 0. Detección de Finca activa o consultada (fichas verificadas + red real)
    //    Prioridad: entidad resuelta por ruta > entidad del cliente > nombre en texto > memoria.
    let activeFincaName: string =
      pageContext.kind === 'venue'
        ? pageContext.name
        : activeEntity?.name || '';
    if (!activeFincaName) {
      for (const f of KNOWN_FINCAS) {
        if (lower.includes(f.toLowerCase())) {
          activeFincaName = f;
          break;
        }
      }
    }
    // Memoria del hilo: un recinto mencionado en un turno anterior sigue vigente.
    if (!activeFincaName && memorySlots.fincaName) {
      activeFincaName = memorySlots.fincaName;
    }
    const isFincaContext =
      pageContext.kind === 'venue' ||
      lower.includes('finca') ||
      lower.includes('villa') ||
      lower.includes('recinto') ||
      lower.includes('restaurante') ||
      lower.includes('espacio') ||
      Boolean(activeFincaName) ||
      (pathname?.includes('/fincas') ?? false);

    // 🚫 ANTI-FACHADA: no se inventa ningún recinto por defecto. Si el cliente no
    // ha nombrado una finca concreta, el prompt declara el contexto vacío y el
    // agente ofrece coordinar la visita técnica con la dirección del recinto.

    // 1. Detección de Población / Ciudad y Km desde Hub Méntrida.
    //    Orden de precedencia: mensaje actual -> URL/query actual -> entidad de página -> memoria del hilo.
    //    PROHIBIDO inventar 'Madrid' o 'Méntrida' por defecto en una plataforma global de 52 provincias.
    const kmMatch: RegExpMatchArray | null = message.match(/(\d+)\s*(km|kilometros|kilómetros)/i);
    const resolvedCity = resolveCityDistance(lower);

    let urlLocationCandidate: string | null = null;
    if (pathname) {
      const qIdx = pathname.indexOf('?');
      if (qIdx >= 0) {
        const sp = new URLSearchParams(pathname.slice(qIdx + 1));
        const qProv = sp.get('provincia') || sp.get('province') || sp.get('city') || sp.get('localidad');
        if (qProv && qProv.trim().length > 1) urlLocationCandidate = qProv.trim();
      }
      if (!urlLocationCandidate) {
        const pathOnly = (qIdx >= 0 ? pathname.slice(0, qIdx) : pathname).toLowerCase();
        const nonCitySlugs = new Set([
          'precios', 'unirse', 'tracking', 'red', 'bodas', 'boda', 'serenatas', 'serenata',
          'cumpleanos', 'quinceanera', 'aniversarios', 'empresas', 'ayuntamientos', 'funerales',
          'eventos', 'fincas', 'gala', 'solista', 'trio', 'cuarteto', 'p', 'residencias',
        ]);
        const routeCityMatch =
          pathOnly.match(/^\/mariachis\/(?:red\/)?([^/?#]+)/) ||
          pathOnly.match(/^\/fincas\/p\/([^/?#]+)/) ||
          pathOnly.match(/^\/servicios\/[^/?#]+\/([^/?#]+)/) ||
          pathOnly.match(/^\/vimume\/residencias\/([^/?#]+)/);
        const seg = routeCityMatch?.[1] ? decodeURIComponent(routeCityMatch[1]).replace(/-/g, ' ').trim() : '';
        if (seg && !nonCitySlugs.has(seg)) urlLocationCandidate = seg;
      }
    }
    const resolvedUrlCity = urlLocationCandidate ? resolveCityDistance(urlLocationCandidate.toLowerCase()) : null;

    let detectedCity: string;
    if (resolvedCity) {
      detectedCity = resolvedCity.city;
    } else if (resolvedUrlCity) {
      detectedCity = resolvedUrlCity.city;
    } else if (pageContext.municipality !== null) {
      detectedCity = pageContext.municipality;
    } else if (memorySlots.city) {
      detectedCity = memorySlots.city;
    } else if (lower.includes('toledo')) {
      detectedCity = 'Toledo';
    } else {
      detectedCity = '';
    }

    // `null` = desplazamiento NO confirmado (fuera de la matriz del Hub o sin localidad indicada).
    // Jamás se inventa un kilometraje ni ciudad por defecto.
    let distanceKm: number | null;
    if (kmMatch) {
      distanceKm = Number(kmMatch[1]);
    } else if (resolvedCity) {
      distanceKm = resolvedCity.distanceKm;
    } else if (resolvedUrlCity) {
      distanceKm = resolvedUrlCity.distanceKm;
    } else if (pageContext.distanceKmFromHub !== null) {
      distanceKm = pageContext.distanceKmFromHub;
    } else if (memorySlots.distanceKm !== null) {
      distanceKm = memorySlots.distanceKm;
    } else if (lower.includes('toledo')) {
      distanceKm = TOLEDO_DISTANCE_KM;
    } else if (pageContext.kind === 'venue') {
      distanceKm = null;
    } else if (isFincaContext) {
      distanceKm = FINCA_DISTANCE_KM;
    } else {
      distanceKm = null;
    }

    // 2. Detección precisa de Hora de Fin (`00:59`, `01:30`, `20:00`, `20h`, `a las 21`)
    const colonTimeMatch: RegExpMatchArray | null = message.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
    const unitHourMatch: RegExpMatchArray | null = message.match(/\b([01]?\d|2[0-3])\s*(am|a\.m\.|pm|p\.m\.|h|hs|horas)\b/i);
    const atMatch: RegExpMatchArray | null = message.match(/(?:a las|hasta las|terminando a las|acaba a las|finaliza a las)\s*([01]?\d|2[0-3])\b/i);
    let explicitHour: number | null = null;
    let explicitMinute: number = 0;
    if (colonTimeMatch) {
      explicitHour = Number(colonTimeMatch[1]);
      explicitMinute = Number(colonTimeMatch[2]);
    } else if (atMatch) {
      explicitHour = Number(atMatch[1]);
    } else if (unitHourMatch) {
      let h = Number(unitHourMatch[1]);
      if (/pm|p\.m\./i.test(unitHourMatch[2]) && h < 12) h += 12;
      if (/am|a\.m\./i.test(unitHourMatch[2]) && h === 12) h = 0;
      explicitHour = h;
    }
    const boundedHour: number | null =
      explicitHour !== null && Number.isInteger(explicitHour) && explicitHour >= 0 && explicitHour <= 23
        ? explicitHour
        : null;
    const explicitTimeLabel: string | null =
      boundedHour !== null
        ? `${String(boundedHour).padStart(2, '0')}:${String(explicitMinute).padStart(2, '0')}`
        : null;
    // Regla 138: por defecto hora de tarde/noche (22:00), JAMÁS madrugada (02:00) para evitar +80 € alucinados.
    const endHour: number = boundedHour ?? memorySlots.endHour ?? 22;
    const isAvailabilityLookupOnly: boolean =
      /\b(calendario\s+real|pr[oó]ximo\s+(?:s[aá]bado|domingo|viernes)|libre\s+en\s+su\s+calendario|qu[eé]\s+d[ií]a\s+tiene\s+libre|pr[oó]xima\s+fecha\s+libre)\b/i.test(message) &&
      !resolvedCity &&
      !kmMatch;

    // 3. Consulta de Disponibilidad Real (Fechas Explícitas vs Próximo Domingo)
    //    Solo en modo operativo: el cruce con la agenda en vivo es una
    //    herramienta de pago. En modo informativo no se consulta ni se promete.
    let nextDate: NextAvailableDateResult | null = null;

    if (explicitDate && capability.canCrossCheckLiveCalendar) {
      // CASO A: El usuario pide una fecha específica (ej: "31 de diciembre", "Nochevieja", "15 de agosto")
      nextDate = {
        dateIso: explicitDate.dateIso,
        formattedSpanish: explicitDate.formattedSpanish,
        dayOfWeek: 'otro',
        daysUntil: 0,
        // CERO FACHADAS: una fecha nominal NO es una fecha verificada. La
        // disponibilidad real se resuelve al bloquear en atomicDateLockEngine.
        isAvailable: false,
        timeSlot: `${endHour}:00`,
      };

      traces.push({
        message: {
          id: `trace-date-${Date.now()}`,
          traceId: `trace-calendar-${Date.now()}`,
          from: 'supervisor',
          to: 'sales-closer',
          intent: 'query_explicit_date',
          payload: { date: explicitDate.dateIso, slot: `${endHour}:00` },
          depth: 1,
          createdAt: new Date().toISOString(),
        },
        reply: {
          ok: false,
          summary: `Consulta de fecha específica (${explicitDate.formattedSpanish}): pendiente de verificación en la agenda real.`,
        },
      });
    } else {
      // CASO B: El usuario pide explícitamente "el próximo domingo/sábado libre"
      const nextDateKeywords = ['proximo', 'próximo', 'domingo libre', 'sabado libre', 'sábado libre', 'fin de semana libre', 'cuando tiene libre', 'cuándo tiene libre'];
      if (capability.canCrossCheckLiveCalendar && nextDateKeywords.some((k) => lower.includes(k))) {
        const targetDay = lower.includes('sabado') || lower.includes('sábado') ? 'sabado' : 'domingo';
        nextDate = await findNextAvailableDate(targetDay, `${endHour.toString().padStart(2, '0')}:00`);

        traces.push({
          message: {
            id: `trace-date-${Date.now()}`,
            traceId: `trace-calendar-${Date.now()}`,
            from: 'supervisor',
            to: 'sales-closer',
            intent: 'query_availability',
            payload: { date: nextDate.dateIso, slot: nextDate.timeSlot ?? '' },
            depth: 1,
            createdAt: new Date().toISOString(),
          },
          reply: {
            ok: nextDate.isAvailable,
            summary: `Próxima fecha libre encontrada: ${nextDate.formattedSpanish} (${nextDate.dateIso}).`,
          },
        });
      }
    }

    // Fast-path determinista (< 50 ms): en modo informativo sin agenda en vivo,
    // nunca ejecutamos buses de agentes, RAG de disco, grounding web, Gemini ni DeepSeek.
    if (isAvailabilityLookupOnly && (!capability.canCrossCheckLiveCalendar || nextDate === null)) {
      const availWaUrl = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent('Hola, quiero consultar la próxima fecha libre (sábado o domingo) de Edwin Agudelo.')}`;
      return NextResponse.json({
        success: true,
        ok: true,
        reply:
          `No invento huecos libres ni aplico desplazamientos sin verificar la agenda real de **Edwin Agudelo**.\n\n` +
          `Puedes comprobar el próximo sábado o domingo disponible directamente en producción a través de nuestra Centralita (${CENTRALITA_EAR_OS}). Si además me indicas la localidad y la hora aproximada, te calculo el desglose exacto desde Hub Méntrida (100 km exentos, luego 0,50 €/km).\n\n` +
          `[💬 Consultar próxima fecha libre por WhatsApp (${CENTRALITA_EAR_OS}) ➔](${availWaUrl})`,
        agentUsed: 'omni-supervisor-daemon',
        replySource: 'deterministic_fallback',
        latencyMs: Date.now() - startedAt,
        traces,
      });
    }

    // 4. Cotización SSOT Logística y Tarifas (SOLO para música/solista, jamás cuando
    //    el cliente pregunta por fincas, restaurantes, menús o rechaza al solista).
    let calculatedQuote: QuoteBreakdown | null = null;
    let calculatedSplit: SplitBreakdown | null = null;
    const rejectsSoloist: boolean =
      isSolistaNegated(message) ||
      lower.includes('no quiero el solista') ||
      lower.includes('no quiero solista') ||
      lower.includes('sin solista') ||
      lower.includes('no mencionas a ese artista') ||
      lower.includes('en cada ocasion mencionas');
    const asksExplicitlyForMusic: boolean =
      !rejectsSoloist &&
      /\b(solista|mariachi|serenata|edwin|cantante|tenor|musica en vivo|música en vivo|musica en directo|música en directo)\b/i.test(message);
    const isVenueOrProviderQuery: boolean =
      pageContext.kind === 'venue' ||
      pageContext.kind === 'provider' ||
      isFincaContext ||
      /\b(finca|fincas|restaurante|restaurantes|resturante|menu|menú|menus|menús|banquete|catering|comensales|alquilar)\b/i.test(message);

    const quoteKeywords: readonly string[] = ['km', 'distancia', 'precio', 'cotiz', 'tarifa', 'cuanto', 'cuánto', 'cuesta', 'costar', 'coste', 'presupuesto', 'serenata', 'solista', 'bolo', 'actuaci', 'sonido', 'equipo'];
    const shouldQuoteSoloist: boolean =
      !rejectsSoloist &&
      !isAvailabilityLookupOnly &&
      !isInitialEventGreeting &&
      (asksExplicitlyForMusic ||
        (!isVenueOrProviderQuery &&
          ((distanceKm !== null && (endHour !== null || hasExplicitDateInMsg)) ||
            quoteKeywords.some((k: string) => lower.includes(k)) ||
            consultation.phase === 'COTIZACION' ||
            consultation.phase === 'CIERRE_STRIPE')));
    if (shouldQuoteSoloist && distanceKm !== null) {
      calculatedQuote = computeSoloQuote(distanceKm, endHour);
      calculatedSplit = computeSplit(calculatedQuote.total);

      const pricerTrace = await bus.send('supervisor', 'logistics-pricer', 'quote_solo', {
        distanceKm,
        endHour,
      });
      traces.push(...pricerTrace);
    }

    // 5. Rider Acústico y Aforo
    if (lower.includes('pax') || lower.includes('aforo') || lower.includes('personas') || lower.includes('ruido') || lower.includes('decibel') || lower.includes('bose') || lower.includes('sonido')) {
      const paxMatch: RegExpMatchArray | null = message.match(/(\d+)\s*(pax|personas|invitados)/i);
      const pax: number = paxMatch ? Number(paxMatch[1]) : memorySlots.pax ?? 150;
      const riderTrace = await bus.send('supervisor', 'acoustic-rider', 'calc_rider', {
        pax,
        context: lower.includes('boda') ? 'boda_exterior' : 'solista',
      });
      traces.push(...riderTrace);
    }

    // 6. B2G LCSP Art. 118
    if (lower.includes('licitaci') || lower.includes('ayuntamiento') || lower.includes('b2g') || lower.includes('lcsp') || lower.includes('118')) {
      const amountMatch = message.match(/(\d+[\.,]?\d*)\s*€?/);
      const amountEur = amountMatch ? Number(amountMatch[1].replace(',', '.')) : 12500;
      const b2gTrace = await bus.send('supervisor', 'b2g-compliance', 'verify_ceiling', {
        amountEur,
      });
      traces.push(...b2gTrace);
    }

    // 7. VIMUME
    if (lower.includes('vimume') || lower.includes('senior') || lower.includes('residencia') || lower.includes('40hz') || lower.includes('alzheimer')) {
      const vimumeTrace = await bus.send('supervisor', 'vimume-impact', 'estimate_sessions', {
        sessions: 4,
      });
      traces.push(...vimumeTrace);
    }

    // 8. Cierre y Depósito Stripe
    if (lower.includes('cerrar') || lower.includes('reserva') || lower.includes('fianza') || lower.includes('deposito') || lower.includes('depósito') || lower.includes('stripe')) {
      const closerTrace = await bus.send('supervisor', 'sales-closer', 'prepare_price_lock', {
        totalEur: calculatedQuote
          ? calculatedQuote.total
          : distanceKm !== null
            ? computeSoloQuote(distanceKm, endHour).total
            : TARIFA_BASE_SOLISTA_EUR,
        depositEur: DEPOSITO_STRIPE_EUR,
      });
      traces.push(...closerTrace);
    }

    // Generar enlaces de acción para el Paciente Cero:
    // PROHIBIDO inventar la fecha de hoy como fallback en `/reservar/solista?date=...`
    // y PROHIBIDO empujar bloqueo de 100 € si el cliente solo está mirando o sin fecha real.
    const confirmedBookingDateIso: string | null = explicitDate
      ? explicitDate.dateIso
      : memorySlots.dateIso ?? null;
    const isJustBrowsing: boolean =
      /\b(solo\s+(?:estoy|estamos)\s+mirando|solo\s+por\s+curiosidad|todav[ií]a\s+no\s+tengo\s+fecha|sin\s+fecha\s+(?:todav[ií]a|a[uú]n)|de\s+momento\s+solo\s+miro|a[uú]n\s+no\s+sabemos\s+fecha)\b/i.test(
        message,
      );
    const bookingTotalParam: number = calculatedQuote ? calculatedQuote.total : TARIFA_BASE_SOLISTA_EUR;
    // Sin kilometraje confirmado no se inventa un `km` en el enlace de reserva.
    const kmParam: string = distanceKm === null ? '' : `&km=${distanceKm}`;
    const stripeBookingUrl: string =
      confirmedBookingDateIso !== null && !isJustBrowsing
        ? `/reservar/solista?date=${confirmedBookingDateIso}${kmParam}&city=${encodeURIComponent(detectedCity)}&total=${bookingTotalParam}&deposit=${DEPOSITO_STRIPE_EUR}`
        : '';
    const waDatePart = explicitDate
      ? ` para el ${explicitDate.formattedSpanish}`
      : memorySlots.dateLabel
        ? ` para el ${memorySlots.dateLabel}`
        : '';
    const waText =
      confirmedBookingDateIso !== null && !isJustBrowsing
        ? `Hola Edwin, deseo bloquear la fecha${waDatePart} en ${detectedCity} (presupuesto estimado: ${bookingTotalParam} € con depósito deducible de ${DEPOSITO_STRIPE_EUR} €).`
        : `Hola Edwin, estoy consultando disponibilidad y tarifas para un evento en ${detectedCity}.`;
    const waUrl = `https://wa.me/34693693048?text=${encodeURIComponent(waText)}`;

    // ── ANTI-SESGO DEL ROSTER (P0) ────────────────────────────────────────────
    // En la ficha de un proveedor de terceros o recinto (p. ej. Otzarreta) NO se vende
    // la serenata del solista: el CTA y el mensaje de WhatsApp se anclan a la entidad
    // REAL que el cliente está mirando.
    const isDedicatedEntity: boolean = pageContext.kind === 'provider' || pageContext.kind === 'venue';
    const providerQuoteUrl: string =
      isDedicatedEntity && pageContext.name.trim().length > 0
        ? `/presupuesto?venue=${encodeURIComponent(pageContext.name)}`
        : '';
    // Si la entidad no tiene enlace directo, degrada al embudo de presupuesto en vez de solista.
    const actionBookingUrl: string = providerQuoteUrl.length > 0 ? providerQuoteUrl : isDedicatedEntity ? '/presupuesto' : stripeBookingUrl;
    const entityWhatsAppText: string = pageContext.kind === 'venue'
      ? `Hola, solicito información y visita técnica para ${pageContext.name}${
          pageContext.municipality !== null ? ` en ${pageContext.municipality}` : ''
        }.`
      : `Hola, deseo información y presupuesto para el proveedor ${pageContext.name}${
          pageContext.municipality !== null ? ` en ${pageContext.municipality}` : ''
        }.`;
    const actionWaUrl: string = isDedicatedEntity
      ? `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(entityWhatsAppText)}`
      : waUrl;

    // 9. Síntesis conversacional S-Class (DeepSeek -> Gemini -> Determinista)
    let aiReply = '';
    let replySource: ChatReplySource = 'deterministic_fallback';
    let fallbackReason: string | null = null;
    const providerFailures: string[] = [];
    const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

    const formattedTotalEur: string | number = calculatedQuote
      ? (calculatedQuote.total % 1 === 0 ? calculatedQuote.total : calculatedQuote.total.toFixed(2))
      : TARIFA_BASE_SOLISTA_EUR;

    // 🌐 GROUNDING WEB EN VIVO (DeepSeek Search & Fetch).
    // Solo se dispara para 3 intenciones de alto valor donde el dato externo es
    // volátil y no está en el SSOT: normativa acústica municipal, aforo de
    // recintos no homologados y licitaciones B2G. Fail-open y con tope de gasto.
    const groundingNeed = buildGroundingNeed({
      slots: memorySlots,
      message,
      activeEntityName: activeFincaName,
    });
    const grounding = groundingNeed === null
      ? null
      : await groundWithWebSearch({
          need: groundingNeed,
          deadlineAt: turnDeadlineAt - SYNTHESIS_BUDGET_MS,
        });

    const multiVaultRagBlock: string = assembleMultiVaultRAGContext(
      message,
      typeof pathname === 'string' && pathname.length > 0 ? pathname : '/',
    );
    const unifiedTurn = runUnifiedConciergeTurn({
      message,
      history,
      pathname: pathname ?? '/',
      isEzkertzaFicha:
        pageContext.kind === 'venue' ||
        (typeof pathname === 'string' && pathname.includes('ezkertza')),
    });
    const romuState = {
      analysis: unifiedTurn.analysis,
      output: unifiedTurn.deterministicOutput,
    };
    const romuPromptBlock = unifiedTurn.systemPromptBlock;
    const deterministicQuoteBlock = calculatedQuote
      ? `\n- DESGLOSE DETERMINISTA OBLIGATORIO (Regla 138 — PROHIBIDO ALTERAR NI SUMAR 80 € SI hotelSupplement=0):\n  * base=${calculatedQuote.base} €\n  * travelCost=${calculatedQuote.logistica} € (${distanceKm ?? 0} km desde Hub Méntrida, franquicia 100 km gratis, luego 0,50 €/km)\n  * hotelSupplement=${calculatedQuote.hotel} € (solo aplica si distancia > ${LOGISTICA_KM_HOTEL} km o hora fin >= 01:00)\n  * TOTAL EXACTO=${calculatedQuote.total} €\n  * señal deducible=${calculatedQuote.deposito} € (100% deducible)`
      : '';
    const ssotRagGuardBlock = `\n\n[REGLAS OFICIALES Y CONTACTO EAR OS]\n- Mariachi / Solista Edwin Agudelo base: ${TARIFA_BASE_SOLISTA_EUR} € (franquicia 100 km gratis, luego 0,50 €/km; pernocta +80 € si > ${LOGISTICA_KM_HOTEL} km o fin >= 01:00).\n- Señal deducible de reserva: ${DEPOSITO_STRIPE_EUR} €.\n- Centralita oficial (único contacto público permitido para proveedores no verificados): ${CENTRALITA_EAR_OS}.${deterministicQuoteBlock}\n- Responde siempre en español natural y conciso como Maître de Sala de Productora EAR, adaptando la respuesta exactamente a la ciudad, servicio, fecha e invitados del cliente. PROHIBIDO inventar datos o mencionar teléfonos privados de proveedores no verificados.`;
    const systemPrompt: string = `${buildHardenedSystemPrompt({
      pathname: pathname ?? '',
      activeFincaName,
      detectedCity,
      distanceKm,
      endHour,
      formattedTotalEur,
      explicitDateLabel: explicitDate
        ? explicitDate.formattedSpanish
        : memorySlots.dateLabel ?? '',
      nextDateLabel: nextDate && !explicitDate ? nextDate.formattedSpanish : '',
      stripeBookingUrl: actionBookingUrl,
      waUrl: actionWaUrl,
      conversationMemory: buildConversationMemoryBlock(memorySlots),
      consultationPhase: consultation.phase,
      nextQuestion: pageContext.kind === 'venue' && consultation.phase === 'DESCUBRIMIENTO'
        ? pageContext.id === 'restaurante-ezkertza-berria'
          ? 'Preguntar con naturalidad si busca mesa/carta, comida de empresa o celebración familiar, o boda (o pedir fecha y comensales si ya concretó).'
          : 'Confirmar el tipo de evento, fecha aproximada y número de comensales para el recinto.'
        : consultation.nextQuestion,
      turnCount: history.length,
      objectionLabel: consultation.objection ? OBJECTION_LABEL[consultation.objection] : '',
      webGrounding: grounding?.block ?? '',
      pageContextBlock: buildPageContextBlock(pageContext) + multiVaultRagBlock + ssotRagGuardBlock,
      // Hechos deterministas de los motores (si el planificador los invocó).
      toolFactsBlock: toolExecution?.promptBlock ?? '',
      // Anclaje tipado de la entidad en pantalla (anti-sesgo del roster).
      pageEntityKind: pageContext.kind,
      pageEntityName: pageContext.name,
      pageEntityCategory: pageContext.category,
    })}\n\n${romuPromptBlock}`;

    const untrustedMessage: string = wrapUntrustedMessage(message);

    // Nivel 1 (DEFAULT): Google Gemini (`gemini-3.5-flash-lite`) acotado a SLA < 2,5 s (Regla 139).
    const geminiBudgetMs: number = Math.min(GEMINI_SLA_TIMEOUT_MS, Math.max(GEMINI_MIN_BUDGET_MS, turnDeadlineAt - Date.now()));
    if (!aiReply && geminiKey && geminiKey.length > 10 && Date.now() < turnDeadlineAt - 200) {
      try {
        const genAI = new GoogleGenerativeAI(geminiKey);
        const model = genAI.getGenerativeModel({
          model: 'gemini-3.5-flash-lite',
          generationConfig: {
            maxOutputTokens: 320,
            temperature: 0.25,
          },
        });

        const geminiHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
          { role: 'user', parts: [{ text: systemPrompt }] },
          { role: 'model', parts: [{ text: 'Entendido. Respondo como Maître de Sala de Productora EAR usando exclusivamente datos reales del SSOT, RAG, cifras exactas y Contact-Gate.' }] },
        ];
        for (const turn of history) {
          geminiHistory.push({
            role: turn.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: turn.content }],
          });
        }

        const chat = model.startChat({ history: geminiHistory });
        const timeoutSignal = AbortSignal.timeout(geminiBudgetMs);
        const result = await Promise.race([
          chat.sendMessage(untrustedMessage, { timeout: geminiBudgetMs }),
          new Promise<never>((_, reject) => {
            timeoutSignal.addEventListener(
              'abort',
              () => reject(new Error(`GEMINI_SLA_TIMEOUT_${geminiBudgetMs}MS`)),
              { once: true },
            );
          }),
        ]);
        const geminiText = result.response.text().trim();
        if (geminiText.length > 0) {
          // Post-validación matemática (Regla 138): si hay cotización determinista y el texto
          // alucina un suplemento de 80 € (cuando hotel=0) U omite el total/suplemento obligatorio,
          // descartar respuesta de LLM para garantizar el desglose determinista exacto.
          let mathMismatch = false;
          if (calculatedQuote && mentionsEdwinEntity) {
            const citedTotal = calculatedQuote.total;
            const forbiddenHotelTotal =
              calculatedQuote.hotel === 0 ? Math.round(citedTotal + 80) : -1;
            const euroNums = Array.from(geminiText.matchAll(/(\d{2,4}(?:[.,]\d{1,2})?)\s*(?:€|euros?)/gi))
              .map((m) => Number(m[1].replace(',', '.')));
            if (forbiddenHotelTotal > 0 && euroNums.some((n) => Math.abs(n - forbiddenHotelTotal) < 0.5)) {
              mathMismatch = true;
            }
            if (!euroNums.some((n) => Math.abs(n - citedTotal) < 0.5)) {
              mathMismatch = true;
            }
            if (calculatedQuote.hotel > 0 && !euroNums.some((n) => Math.abs(n - calculatedQuote.hotel) < 0.5)) {
              mathMismatch = true;
            }
            if (calculatedQuote.logistica > 0 && !euroNums.some((n) => Math.abs(n - calculatedQuote.logistica) < 0.5)) {
              mathMismatch = true;
            }
          }
          if (mathMismatch) {
            providerFailures.push('gemini_math_mismatch');
          } else {
            aiReply = geminiText;
            replySource = 'gemini';
          }
        } else {
          providerFailures.push('gemini_empty');
        }
      } catch (gemErr: unknown) {
        providerFailures.push('gemini_error');
        console.warn('⚠️ [OMNI_CHAT_GEMINI_FALLBACK]:', gemErr);
      }
    } else if (!geminiKey || geminiKey.length <= 10) {
      providerFailures.push('gemini_unconfigured');
    }

    // Nivel 2 (Respaldo): DeepSeek Cloud solo si queda margen dentro del SLA de 2,5 s.
    const deepseekRemainingMs: number = turnDeadlineAt - Date.now();
    if (!aiReply && isDeepSeekConfigured() && deepseekRemainingMs >= GEMINI_MIN_BUDGET_MS) {
      try {
        const dsRes = await runDeepSeekChat({
          model: 'deepseek-chat',
          system: systemPrompt,
          prompt: untrustedMessage,
          history,
          temperature: 0.3,
          timeoutMs: Math.min(SYNTHESIS_BUDGET_MS, deepseekRemainingMs),
          deadlineAt: turnDeadlineAt,
        });
        if (dsRes.available && dsRes.content.trim()) {
          aiReply = dsRes.content.trim();
          replySource = 'deepseek';
        } else {
          providerFailures.push('deepseek_unavailable');
        }
      } catch (dsErr: unknown) {
        providerFailures.push('deepseek_error');
        console.warn('⚠️ [OMNI_CHAT_DEEPSEEK_FALLBACK]:', dsErr);
      }
    } else if (!aiReply) {
      providerFailures.push('deepseek_unconfigured');
    }

    // Nivel 2-bis: respuesta ya redactada por el planificador de herramientas.
    if (!aiReply && plannerAnswer.length > 0) {
      aiReply = plannerAnswer;
      replySource = 'deepseek_planner';
    }

    if (!aiReply && romuState.output && (romuState.analysis.isEdwinRoute || romuState.analysis.stage === 'ISLANDS_CONSULT')) {
      aiReply = romuState.output.reply;
      replySource = 'deterministic_fallback';
    }

    // 10. Fallback Determinista S-Class Multidominio (Limpio y sin loro)
    if (!aiReply) {
      replySource = 'deterministic_fallback';
      fallbackReason = providerFailures.length > 0 ? providerFailures.join('+') : 'llm_unavailable';
      const fincaLabel: string = activeFincaName.length > 0 ? activeFincaName : 'el recinto';
      if (pageContext.kind === 'venue') {
        aiReply = buildVenueFallbackReply({
          pageContext,
          message,
          memorySlots,
          explicitDate,
        });
      } else if (pageContext.kind === 'provider') {
        // Aislamiento estricto en ficha de proveedor: jamás mencionar competidores ("Alternativa verificada...").
        const isolatedFacts = pageContext.facts.filter(
          (fact) => !/alternativa\s+verificada/i.test(fact),
        );
        const highlights: string = isolatedFacts.slice(0, 3).join('\n\n');
        const pending: string = pageContext.missing.slice(0, 2).join(', ');
        const categoryLabel: string =
          pageContext.category !== null && pageContext.category.length > 0
            ? pageContext.category
            : 'servicios para eventos';
        aiReply =
          `Información oficial de **${pageContext.name}**${pageContext.municipality !== null ? ` (${pageContext.municipality})` : ''} — **${categoryLabel}**:\n\n${highlights}\n\n` +
          `El presupuesto se calcula con la tarifa publicada en su ficha: aquí lo que contratas es ${categoryLabel}. ` +
          `Los detalles específicos (${pending}) se cierran directamente con el proveedor a través de nuestra Conserjería (${CENTRALITA_EAR_OS}). ` +
          `La reserva se formaliza con una señal de **${DEPOSITO_STRIPE_EUR} €** (100% deducible del total).\n\n` +
          `[🔒 Solicitar presupuesto para ${pageContext.name} ➔](${actionBookingUrl})\n\n` +
          `[💬 Conserjería EAR OS (${CENTRALITA_EAR_OS}) ➔](${actionWaUrl})`;
      } else if (isFincaContext && explicitDate) {
        aiReply = `Para **${fincaLabel}** el **${explicitDate.formattedSpanish}**:\n\n` +
          `Las condiciones de alquiler, aforo y horarios de ese recinto las confirma su dirección: no publico datos que no estén verificados. Coordinamos la visita técnica y el bloqueo de la fecha de forma prioritaria a través de la centralita B2B.\n\n` +
          (lower.includes('edwin') || lower.includes('solista') || lower.includes('mariachi') || lower.includes('artista')
            ? `Respecto a **Edwin Agudelo**, compruebo su agenda real para esa fecha antes de confirmarte nada.\n\n`
            : '') +
          `[💬 Consultar disponibilidad y condiciones por WhatsApp ➔](${waUrl})`;
      } else if (isAvailabilityLookupOnly) {
        if (nextDate) {
          aiReply =
            `La próxima fecha libre disponible en el calendario real de **Edwin Agudelo** es el **${nextDate.formattedSpanish}**.\n\n` +
            `¿Para qué localidad y horario sería el evento? Con esos datos te paso la propuesta completa y el desglose exacto desde Hub Méntrida (100 km exentos, luego 0,50 €/km).\n\n` +
            `[💬 Confirmar disponibilidad por WhatsApp (${CENTRALITA_EAR_OS}) ➔](${waUrl})`;
        } else {
          aiReply =
            `No invento huecos libres ni aplico desplazamientos sin verificar la agenda real de **Edwin Agudelo**.\n\n` +
            `Puedes comprobar el próximo sábado o domingo disponible directamente en producción a través de nuestra Centralita (${CENTRALITA_EAR_OS}). Si además me indicas la localidad y la hora aproximada, te calculo el desglose exacto desde Hub Méntrida (100 km exentos, luego 0,50 €/km).\n\n` +
            `[💬 Consultar próxima fecha libre por WhatsApp (${CENTRALITA_EAR_OS}) ➔](${waUrl})`;
        }
      } else if (explicitDate && explicitTimeLabel && calculatedQuote) {
        const cleanTotal = calculatedQuote.total % 1 === 0 ? calculatedQuote.total : calculatedQuote.total.toFixed(2);
        const cleanBase = calculatedQuote.base % 1 === 0 ? calculatedQuote.base : calculatedQuote.base.toFixed(2);
        const cleanLogistica = calculatedQuote.logistica % 1 === 0 ? calculatedQuote.logistica : calculatedQuote.logistica.toFixed(2);
        const cleanHotel = calculatedQuote.hotel % 1 === 0 ? calculatedQuote.hotel : calculatedQuote.hotel.toFixed(2);
        const serviceLabel = lower.includes('edwin') || lower.includes('solista')
          ? '**Edwin Agudelo (Solista & Dirección Musical)**'
          : lower.includes('mariachi')
            ? '**Mariachi / Música en directo**'
            : `**${taxonomy.label || 'Música en directo'}**`;
        aiReply =
          `Propuesta para el **${explicitDate.formattedSpanish}** a las **${explicitTimeLabel}** en **${detectedCity}** (${serviceLabel}):\n\n` +
          `• **Formato:** actuación en directo con sonorización calibrada, repertorio clásico/personalizado y comprobación de agenda real.\n` +
          `• **Tarifa base:** **${cleanBase} €**\n` +
          `• **Desplazamiento (${distanceKm ?? 0} km desde Hub Méntrida):** **${cleanLogistica} €** (100 km exentos, luego 0,50 €/km)\n` +
          (calculatedQuote.hotel > 0
            ? `• **Suplemento hotel/nocturnidad:** **${cleanHotel} €** (aplica por fin >= 01:00 o distancia > ${LOGISTICA_KM_HOTEL} km)\n`
            : `• **Suplemento hotel/nocturnidad:** **0 €** (no aplica para las ${explicitTimeLabel} y ${distanceKm ?? 0} km)\n`) +
          `• **TOTAL:** **${cleanTotal} €**${stripeBookingUrl.length > 0 ? ` · Señal deducible: **${DEPOSITO_STRIPE_EUR} €** (100% deducible)` : ''}\n\n` +
          (stripeBookingUrl.length > 0
            ? `[🔒 Bloquear fecha (${cleanTotal} €) con depósito de ${DEPOSITO_STRIPE_EUR} € ➔](${stripeBookingUrl})\n\n`
            : '') +
          `[💬 Confirmar propuesta por WhatsApp (${CENTRALITA_EAR_OS}) ➔](${waUrl})`;
      } else if (explicitDate) {
        const mentionsEdwin = lower.includes('edwin');
        const mentionsMariachi = lower.includes('mariachi');
        const serviceLabel = mentionsEdwin
          ? '**Edwin Agudelo**'
          : mentionsMariachi
            ? '**mariachi / música en directo**'
            : `**${taxonomy.label || 'el servicio solicitado'}**`;
        const locationText =
          detectedCity && detectedCity.trim().length > 0 && detectedCity !== 'España'
            ? ` en **${detectedCity}**`
            : '';
        const todayIso = new Date().toISOString().slice(0, 10);
        if (explicitDate.dateIso < todayIso) {
          aiReply =
            `La fecha indicada (**${explicitDate.formattedSpanish}**) ya ha pasado, por lo que no es posible reservarla ni bloquear disponibilidad.\n\n` +
            `Dime una **fecha futura**${locationText ? ` para ${locationText.replace(/^ en /, '')}` : ' y localidad'} y te reviso disponibilidad y presupuesto cerrado al instante.\n\n` +
            `[💬 Consultar nueva fecha por WhatsApp (${CENTRALITA_EAR_OS}) ➔](${waUrl})`;
        } else {
          aiReply =
            `Para el **${explicitDate.formattedSpanish}**${locationText}, reviso disponibilidad real de ${serviceLabel} antes de confirmarte fecha y presupuesto cerrado. ` +
            `La reserva se bloquea con el depósito de **${DEPOSITO_STRIPE_EUR} €** (100% deducible del total).\n\n` +
            (locationText
              ? `Indícame el horario aproximado y te calculo el presupuesto exacto con desplazamiento (100 km exentos desde Hub Méntrida, luego 0,50 €/km).\n\n`
              : `¿Para qué localidad y horario sería el evento? Indícamelo y te calculo el presupuesto con el desplazamiento exacto.\n\n`) +
            `[💬 Consultar disponibilidad por WhatsApp (${CENTRALITA_EAR_OS}) ➔](${waUrl})`;
        }
      } else if (calculatedQuote && detectedCity.trim().length > 0 && distanceKm !== null) {
        const cleanTotal = calculatedQuote.total % 1 === 0 ? calculatedQuote.total : calculatedQuote.total.toFixed(2);
        const cleanBase = calculatedQuote.base % 1 === 0 ? calculatedQuote.base : calculatedQuote.base.toFixed(2);
        const cleanLogistica = calculatedQuote.logistica % 1 === 0 ? calculatedQuote.logistica : calculatedQuote.logistica.toFixed(2);
        const cleanHotel = calculatedQuote.hotel % 1 === 0 ? calculatedQuote.hotel : calculatedQuote.hotel.toFixed(2);

        const closingNoDateBlock =
          stripeBookingUrl.length > 0
            ? `Puedes bloquear la fecha ahora mismo con el depósito de **${DEPOSITO_STRIPE_EUR} €** (100% deducible del total):\n\n` +
              `[🔒 Bloquear Fecha (${cleanTotal} €) con Depósito de ${DEPOSITO_STRIPE_EUR} € ➔](${stripeBookingUrl})\n\n` +
              `[💬 Confirmar por WhatsApp (+34 693 693 048) ➔](${waUrl})`
            : `¿Qué fecha aproximada barajáis para el evento? Cuando la tengas clara, revisamos disponibilidad real sin compromiso.\n\n` +
              `[💬 Resolver dudas por WhatsApp (+34 693 693 048) ➔](${waUrl})`;

        aiReply = `La actuación como solista de **Edwin Agudelo** en **${detectedCity}** tiene una tarifa oficial de **${cleanTotal} €**:\n\n` +
          `• Tarifa base solista: **${cleanBase} €**\n` +
          `• Desplazamiento (${distanceKm} km desde Hub Méntrida): **${cleanLogistica} €**\n` +
          `• Señal / fianza de reserva: **${DEPOSITO_STRIPE_EUR} €** (100% deducible del total)\n` +
          (calculatedQuote.hotel > 0 ? `• Suplemento hotel/nocturnidad: **${cleanHotel} €** (por finalizar de madrugada o superar ${LOGISTICA_KM_HOTEL} km).\n\n` : '\n') +
          (calculatedSplit && (lower.includes('reparto') || lower.includes('donacion') || lower.includes('donación') || lower.includes('obra social'))
            ? `• Destino transparente del presupuesto: Artista **${calculatedSplit.artista.toFixed(2)} €** · Producción y plataforma **${calculatedSplit.earOs.toFixed(2)} €** · Obra social musical **${calculatedSplit.vimume.toFixed(2)} €**\n\n`
            : '') +
          closingNoDateBlock;
      } else if (isFincaContext) {
        const subject: string = activeFincaName.length > 0
          ? `**${activeFincaName}**`
          : 'nuestra red de recintos homologados';
        aiReply = `Estás consultando información sobre ${subject}.\n\n` +
          `El aforo, las condiciones y los horarios los confirma la dirección del recinto durante la visita previa y comprobación técnica de sonido y electricidad. ¿Para qué fecha y número de invitados quieres que lo consulte?\n\n` +
          `[💬 Hablar con producción por WhatsApp ➔](${waUrl})`;
      } else if (nextDate) {
        aiReply = `La próxima fecha libre disponible en el calendario para esa franja es el **${nextDate.formattedSpanish}** a las **${endHour}:00**.\n\n` +
          `¿Para qué localidad sería el evento? Indícamelo y te calculo el presupuesto con el desplazamiento exacto.`;
      } else if (lower.includes('repertorio') || lower.includes('cancion') || lower.includes('canción')) {
        aiReply = `Disponemos de un repertorio con más de 35 temas clásicos mexicanos: rancheras (*El Rey, Si nos dejan*), boleros románticos (*Bésame mucho, Motivos*) y Las Mañanitas. También podemos componer una ranchera exclusiva para el homenajeado: el importe exacto te lo confirma producción.\n\n` +
          `[💬 Hablar con producción por WhatsApp (+34 693 693 048) ➔](${waUrl})`;
      } else if (lower.includes('ruido') || lower.includes('decibel') || lower.includes('sonido') || lower.includes('bose')) {
        aiReply = `Trabajamos con equipamiento de sonido profesional cuidadosamente calibrado y respetuoso con la normativa municipal y el descanso del entorno. El nivel y la distribución de sonido se ajustan en visita previa con la dirección del recinto.\n\n` +
          `[💬 Hablar con producción por WhatsApp (+34 693 693 048) ➔](${waUrl})`;
      } else if (/dep[oó]sito|price-?lock|fianza|se[ñn]al/i.test(lower)) {
        // Pregunta sobre el depósito: se responde con el SSOT, sin reciclar la pregunta de localidad.
        aiReply = `El depósito de **${DEPOSITO_STRIPE_EUR} €** bloquea tu fecha y es **100% deducible** del importe total: se resta íntegro en la liquidación final. El servicio se abona al completo antes del evento. Se paga de forma segura con Stripe una vez confirmada la disponibilidad.\n\n` +
          `[💬 Consultar disponibilidad por WhatsApp (+34 693 693 048) ➔](${waUrl})`;
      } else if (/\b(mesas?|sillas?|barra libre|barra|catering|c[oó]ctel|cocktail|decoraci[oó]n|carpa|mobiliario|fot[oó]grafo|v[ií]deo)\b/i.test(lower)) {
        // Servicios complementarios: no se inventa catálogo ni precio; se canaliza a presupuesto/WhatsApp.
        aiReply = `Podemos coordinar servicios complementarios (mobiliario, barra, catering y similares) a través de nuestra red de proveedores verificados. No publico precios que no estén en ficha: te los confirma la Conserjería según tu fecha, lugar y número de invitados.\n\n` +
          `[🔒 Calcular presupuesto del evento ➔](${TAXONOMY_QUOTE_HREF})\n\n` +
          `[💬 Consultar por WhatsApp (+34 693 693 048) ➔](${waUrl})`;
      } else if (taxonomy.facet !== null) {
        // 🎼 ENRUTAMIENTO TAXONÓMICO (BLOQUE 4): la consulta nombra un género o
        // formato concreto. El motor ya resolvió la ruta; el texto la cita tal
        // cual y empuja al cierre por presupuesto + WhatsApp (cero invención).
        const remembered: string = summarizeSlots(memorySlots);
        aiReply =
          `${remembered.length > 0 ? `Perfecto, tomo nota (${remembered}). ` : ''}` +
          `Para **${taxonomy.label}** (${taxonomy.family?.label ?? 'música en vivo'}) tienes dos vías directas: el catálogo filtrado o el presupuesto al céntimo, con el depósito de ${DEPOSITO_STRIPE_EUR} € deducible del total.\n\n` +
          `[🎼 Ver ${taxonomy.label} en el catálogo ➔](${taxonomy.href})\n\n` +
          `[🔒 Calcular presupuesto de ${taxonomy.label} ➔](${TAXONOMY_QUOTE_HREF})\n\n` +
          `[💬 Confirmar por WhatsApp (+34 693 693 048) ➔](${waUrl})`;
      } else {

        // Fallback con memoria: nunca reinicia la conversación desde cero ni repite el mismo saludo.
        const remembered: string = summarizeSlots(memorySlots);
        const lastAssistant: string =
          [...history].reverse().find((turn: ConversationTurn) => turn.role === 'assistant')?.content ?? '';
        const alreadyAcknowledged: boolean = lastAssistant.startsWith('Perfecto, tomo nota');
        const questionRepeated: boolean = lastAssistant.includes(consultation.nextQuestion);
        const contextLine: string = remembered.length > 0 && !alreadyAcknowledged
          ? `Perfecto, tomo nota de lo que me has contado (${remembered}). `
          : remembered.length > 0
            ? ''
            : 'Hola, soy el Concierge de EAR OS. ';
        aiReply = questionRepeated
          ? `Para ayudarte mejor con esa consulta, la Conserjería lo revisa contigo directamente.\n\n` +
            `[💬 Hablar con producción por WhatsApp (+34 693 693 048) ➔](${waUrl})`
          : `${contextLine}${consultation.nextQuestion}\n\n` +
            `[💬 Hablar con producción por WhatsApp (+34 693 693 048) ➔](${waUrl})`;
      }
    }

    // Blindaje final determinista para cualquier ruta (Gemini / DeepSeek / planner / fallback):
    // cuando exista cotización cerrada de logistics-pricer, impedir que se omitan Base,
    // Desplazamiento, Suplemento hotel/nocturnidad (si aplica) o TOTAL en €.
    const ctxKind: string = pageContext.kind;
    if (
      calculatedQuote &&
      !isAvailabilityLookupOnly &&
      !isFincaContext &&
      ctxKind !== 'provider' &&
      ctxKind !== 'venue'
    ) {
      const fmtEur = (n: number): string => (n % 1 === 0 ? String(n) : n.toFixed(2));
      const cleanBase = fmtEur(calculatedQuote.base);
      const cleanLogistica = fmtEur(calculatedQuote.logistica);
      const cleanHotel = fmtEur(calculatedQuote.hotel);
      const cleanTotal = fmtEur(calculatedQuote.total);
      const hasTotal = new RegExp(`(?<!\\d)${cleanTotal.replace('.', '[.,]')}(?!\\d)`).test(aiReply);
      const hasBase = new RegExp(`(?<!\\d)${cleanBase.replace('.', '[.,]')}(?!\\d)`).test(aiReply);
      const hasLogistica = new RegExp(`(?<!\\d)${cleanLogistica.replace('.', '[.,]')}(?!\\d)`).test(aiReply);
      const hasHotel =
        calculatedQuote.hotel <= 0 ||
        new RegExp(`(?<!\\d)${cleanHotel.replace('.', '[.,]')}(?!\\d)`).test(aiReply);

      if (!hasTotal || !hasBase || !hasLogistica || !hasHotel) {
        const hotelLine =
          calculatedQuote.hotel > 0
            ? `• **Suplemento hotel/nocturnidad:** **${cleanHotel} €** (aplica por fin >= 01:00 o distancia > ${LOGISTICA_KM_HOTEL} km)\n`
            : '';
        aiReply +=
          `\n\n**Desglose determinista oficial:**\n` +
          `• **Base:** **${cleanBase} €**\n` +
          `• **Desplazamiento (${distanceKm ?? 0} km desde Hub Méntrida):** **${cleanLogistica} €**\n` +
          hotelLine +
          `• **TOTAL:** **${cleanTotal} €** · Señal deducible: **${DEPOSITO_STRIPE_EUR} €**`;
      }
    }

    const safeReply: string = sanitizeAiOutput(aiReply);

    // 📞 MODO INFORMATIVO (directiva del CEO, 2026-12-12): la coletilla de ficha
    // solo se adjunta cuando el chat se abrió desde una ficha `/proveedores/[slug]`.
    // Fuera de ficha de proveedor no se imprime "Puedo darte los datos publicados de esta ficha...".
    const phoneDigits: string = CENTRALITA_EAR_OS.replace(/\D/g, '');
    const isProviderFichaRoute: boolean =
      typeof pathname === 'string' && /^\/proveedores\/[^/]+/i.test(pathname.trim());
    const infoHasQuoteHref: boolean = safeReply.includes(ASSISTANT_QUOTE_HREF);
    const infoHasPhone: boolean =
      safeReply.includes(CENTRALITA_EAR_OS) || safeReply.includes(phoneDigits);
    const infoHandoffBlock: string =
      infoMode && isProviderFichaRoute
        ? `\n\n${capability.cta.message}${
            infoHasQuoteHref && infoHasPhone
              ? `\n\n[💬 Hablar con la Conserjería EAR OS (${CENTRALITA_EAR_OS}) ➔](https://wa.me/${phoneDigits})`
              : ''
          }`
        : '';
    const replyText: string = `${safeReply}${infoHandoffBlock}`;

    // Escalado humano fail-closed conectado al deslizador 5%-90% + registro n8n.
    const { config: automationCfg } = await getConsolidatedAutomationConfig({ deadlineAt: turnDeadlineAt });
    const amountInPlay: number | null =
      toolExecution?.anyFailure === true
        ? null
        : calculatedQuote?.total ?? memorySlots.budgetTotal ?? null;

    const baseHandoff: HandoffVerdict = evaluateHumanHandoff({
      amountEur: amountInPlay,
      acousticRejected: toolExecution?.results.some((result) => {
        const data = result.envelope.data as { exceedsPublicHealthLimit?: unknown };
        return result.envelope.ok && data.exceedsPublicHealthLimit === true;
      }) ?? false,
      engineFailed: toolExecution?.anyFailure ?? false,
      contextSummary: summarizeSlots(memorySlots),
    });

    const isHotIntent: boolean =
      /\b(ll[aá]mame|hablar con|pasame con|p[aá]same con|urgente|contratar ya|cerrar ya|edwin directo)\b/i.test(message);
    const sliderTriggered: boolean =
      automationCfg.masterHitlAutonomyLevel <= 25 ||
      (amountInPlay !== null && amountInPlay > automationCfg.hotLeadThresholdEur) ||
      isHotIntent;

    const handoff: HandoffVerdict = baseHandoff.requiresHuman
      ? baseHandoff
      : sliderTriggered
        ? {
            requiresHuman: true,
            reason:
              amountInPlay !== null && amountInPlay > automationCfg.hotLeadThresholdEur
                ? 'AMOUNT_ABOVE_THRESHOLD'
                : 'TECHNICAL_CUSTOMIZATION',
            humanPhone: CENTRALITA_EAR_OS,
            handoffBrief:
              `Escalado HITL (autonomía=${automationCfg.masterHitlAutonomyLevel}%, umbral=${automationCfg.hotLeadThresholdEur} €` +
              `${amountInPlay !== null ? `, importe=${amountInPlay.toFixed(2)} €` : ''}). ` +
              (summarizeSlots(memorySlots) || 'Lead caliente solicitando coordinación directa.'),
          }
        : baseHandoff;

    if (handoff.requiresHuman) {
      if (leadSession !== null) updateLeadSession(leadSession.sessionId, { hitlStatus: 'PENDING' });
      const escalationPayload = {
        leadId: sessionIdForReply,
        channel: 'whatsapp',
        intent: isHotIntent ? 'agent_hot_lead_escalation' : 'agent_human_handoff',
        surface: 'inline',
        phone: '+34693693048',
        origin: typeof pathname === 'string' && pathname.startsWith('/') ? pathname.slice(0, 180) : '/api/agents/chat',
        timestamp: new Date().toISOString(),
        autonomyLevelPct: automationCfg.masterHitlAutonomyLevel,
        hotLeadThresholdEur: automationCfg.hotLeadThresholdEur,
        amountEur: amountInPlay,
        reason: handoff.reason,
        brief: handoff.handoffBrief,
      };
      if (allowN8nAutomation) {
        void dispatchToN8n('call-center-intake', escalationPayload).catch(() => {});
        void dispatchToN8n('autonomous-escalation', escalationPayload).catch(() => {});
      }
    }

    const rawCleanFinalReply = sanitizeConciergePublicReply(replyText, {
      isEzkertzaFicha: isEzkertzaFichaContext,
    });
    const cleanFinalReply = rawCleanFinalReply
      .replace(/\[([^\]]+)\]\((?:https?:\/\/\S+|\/\S*)$/g, '$1')
      .trim();
    if (allowSessionMemory) {
      await appendPersistentConciergeTurn(sessionIdForReply, message, cleanFinalReply);
    }

    return NextResponse.json({
      success: true,
      reply: cleanFinalReply,
      bookingSlots,
      source: replySource,
      fallbackReason,
      sessionId: sessionIdForReply,
      agentUsed: agent || (traces.length > 0 ? traces[0].message.to : 'omni-supervisor-daemon'),
      traces,
      killSwitch: false,
      timestamp: new Date().toISOString(),
      // 🧠 Estado del hilo para que el cliente lo persista y lo reenvíe en el
      // siguiente turno (memoria real entre sesiones vía localStorage).
      consultation,
      leadSessionSummary: {
        sessionId: sessionIdForReply,
        location: leadSession?.location ?? null,
        eventDate: leadSession?.eventDate ?? null,
        pax: leadSession?.pax ?? null,
        turnsCount: leadSession?.turnsCount ?? 0,
      },
      // Interruptor de capacidades resuelto en servidor (para la UI y el ledger).
      capabilityMode: capability.mode,
      cta: {
        label: capability.cta.label,
        quoteHref: capability.cta.quoteHref,
        whatsappHref: capability.cta.whatsappHref,
      },
      automationPolicy: {
        masterHitlAutonomyLevel: automationCfg.masterHitlAutonomyLevel,
        hotLeadThresholdEur: automationCfg.hotLeadThresholdEur,
      },
      // 🌐 Fuentes web citadas (transparencia y trazabilidad del dato verificado).
      webSources: grounding?.sources ?? [],
      // 🔌 Trazabilidad de las herramientas: qué motor calculó qué cifra.
      toolCalls: toolExecution?.results.map((result) => ({
        tool: result.tool,
        ok: result.envelope.ok,
        source: result.envelope.source,
        mode: result.envelope.mode,
        evidenceSha256: result.envelope.evidenceSha256,
      })) ?? [],
      // 🔗 Enlaces accionables YA calculados por el motor (nunca por el modelo).
      // Se añade el destino taxonómico cuando la consulta nombra un género y los
      // accesos directos verificados en fichas de recinto.
      actionLinks: [
        ...(toolExecution?.actionLinks ?? []),
        ...(pageContext.kind === 'venue'
          ? [
              {
                label: `Solicitar presupuesto para ${pageContext.name}`,
                href: actionBookingUrl,
                kind: 'venue_quote' as const,
              },
              {
                label: `Coordinar visita por WhatsApp (${CENTRALITA_EAR_OS})`,
                href: actionWaUrl,
                kind: 'venue_whatsapp' as const,
              },
            ]
          : []),
        ...(taxonomy.facet !== null
          ? [
              {
                label: `Ver ${taxonomy.label} en el catálogo`,
                href: taxonomy.href,
                kind: 'taxonomy_catalog' as const,
              },
              {
                label: `Presupuesto de ${taxonomy.label}`,
                href: TAXONOMY_QUOTE_HREF,
                kind: 'taxonomy_quote' as const,
              },
            ]
          : []),
      ],
      // 🎼 Trazabilidad de la taxonomía resuelta en este turno.
      taxonomy: {
        matched: taxonomy.facet !== null,
        facetId: taxonomy.facet?.id ?? null,
        label: taxonomy.label,
        familyLabel: taxonomy.family?.label ?? '',
        catalogHref: taxonomy.href,
        quoteHref: TAXONOMY_QUOTE_HREF,
      },

      // ☎️ Veredicto de escalado humano (fail-closed).
      handoff,
      quickOptions: romuState.output?.quickOptions,
      suggestedAction: romuState.output?.suggestedAction,
      prefillUrl: romuState.output?.prefillUrl,
      // ⏱️ Presupuesto observado: permite auditar la latencia real del turno
      // (S3) sin depender de instrumentación externa.
      latencyBudget: {
        source: replySource,
        providerFailures,
        elapsedMs: Date.now() - startedAt,
        ceilingMs: CHAT_TURN_BUDGET_MS,
        deadlineExceeded: Date.now() - startedAt > CHAT_TURN_BUDGET_MS,
      },
    });

  } catch (error: unknown) {
    // Nunca exponer detalles internos al cliente (sin fuga de stack/mensajes).
    console.error('❌ [OMNI_CHAT_ERROR]:', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'Error interno del servicio de atención. Inténtalo de nuevo en unos instantes.' },
      { status: 500 },
    );
  }
}
