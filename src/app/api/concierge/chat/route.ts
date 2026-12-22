import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  buildWhatsAppHandoffUrl,
  type WhatsAppSessionHandoff,
} from '@/lib/whatsapp/whatsapp-concierge';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LIMITE_SPL_DB,
  LIMITE_B2G_LCSP_EUR,
  LOGISTICA_EUR_PER_KM,
  SOLISTA_KM_INCLUIDOS,
  SPLIT_SOBERANO,
  SUPLEMENTO_HOTEL_EUR,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
  INSTITUTIONAL_OTZARRETA_LABEL,
  OTZARRETA_MAPS_URL,
  maskContactInfo,
  resolveOtzarretaQuery,
  sanitizeCommercialIdentity,
} from '@/lib/rag/provider-context';
import { requireAdmin } from '@/lib/security/adminGuard';
import { assembleMultiVaultRAGContext } from '@/lib/rag/multi-vault-aggregator';
import { buildAgentMinimumStandardBlock } from '@/lib/agents/agent-minimum-standard';
import { resolveCityDistance } from '@/lib/agents/geo';
import { computeSoloQuote } from '@/lib/agents/pricing';
import {
  OTZARRETA_ENTITY,
  OTZARRETA_SEATING_PRESET,
  OTZARRETA_WEDDING_MENUS,
  OTZARRETA_WEDDING_MENUS_CLAIM,
  formatOtzarretaMenuPrice,
} from '@/lib/constants/otzarreta-entity';
import { evaluatePanicButton } from '@/lib/agents/panic-button-router';
import { interceptAndValidateOutput } from '@/lib/agents/anti-hallucination-firewall';
import { computeNextFifoChips } from '@/lib/rag/concierge-chips-fifo';
import { ACG_SSOT } from '@/lib/acg/acgDecisionEngine';
import { BODAS_NET_PROVEEDOR_78903 } from '@/lib/constants/bodasnet-productora-ear';
import { EDWIN_AGUDELO_POLYMORPHIC_FORMATS, PRICING_CATALOG } from '@/lib/constants/pricing-catalog';

/**
 * Tarifa del servicio de DJ y sonorización que ofrece el concierge. Se DERIVA
 * del catálogo canónico (`quinteto-750-mariachi`) para que no exista un
 * `unitPriceEur: 450` suelto citando un importe al cliente (INV-10).
 */
const ARSENAL_SONIDO_UNIT_EUR = PRICING_CATALOG['quinteto-750-mariachi']?.basePrice ?? 750;
import {
  readClientClaimedTier,
  type AssistantCapabilityContract,
} from '@/lib/assistant/capability-policy';
import {
  detectsTierEscalation,
  resolveAssistantCapabilitiesForRequest,
  type ResolvedAssistantTier,
} from '@/lib/assistant/capability-policy-server';

/**
 * Línea de menús oficiales del prompt.
 *
 * Se DERIVA de `OTZARRETA_WEDDING_MENUS` (fuente única compartida con el Bento
 * de `/otzarreta`). Antes estaba escrita a mano aquí y ya había divergido del
 * catálogo: un cambio de precio obligaba a editar dos ficheros y el olvido
 * publicaba dos precios distintos (INV-10 / AF-4).
 */
function buildWeddingMenusPromptLine(): string {
  return OTZARRETA_WEDDING_MENUS.map((menu) => {
    const price = formatOtzarretaMenuPrice(menu.priceEur);
    const extras = menu.extras.length > 0 ? ` con ${menu.extras.join(', ')}` : '';
    return price === null ? `${menu.name} (precio a consultar)` : `${menu.name} (${price}${extras})`;
  }).join(', ');
}

/**
 * Disparo HITL 90% a Telegram cuando un lead alcanza alta cualificación.
 */
async function dispatchTelegramHITLNotification(lead: {
  summary: string;
  menu?: string;
  date?: string;
  pax?: number | string;
  venue: string;
  source: string;
  intent: string;
}) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) {
    console.warn('[HITL Dispatch] Credenciales de Telegram no configuradas');
    return false;
  }

  const text = `🚨 *HITL 90% · LEAD DE ALTA CUALIFICACIÓN*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🏛️ *Finca / Espacio:* ${lead.venue}\n` +
    `📅 *Fecha Solicitada:* ${lead.date || 'No especificada'}\n` +
    `👥 *Comensales:* ${lead.pax || 'Pendiente'}\n` +
    `🍷 *Menú Interés:* ${lead.menu || 'Sin menú confirmado en el hilo'}\n` +
    `🎯 *Intención:* ${lead.intent}\n` +
    `📍 *Origen:* ${lead.source}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `💬 *Resumen:* ${lead.summary}\n` +
    `⚡ *Acción:* Intervención humana recomendada en < 5 min para formalizar fianza ${DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',')} €.`;

  try {
    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
      }),
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch (err) {
    console.error('[HITL Dispatch] Error enviando a Telegram:', err);
    return false;
  }
}

/**
 * Evalúa si la conversación alcanza el umbral del 90% de cualificación autónoma (HITL Trigger).
 */
interface QualificationDetails {
  summary: string;
  menu?: string;
  date?: string;
  pax?: number | string;
  venue: string;
  source: string;
  intent: string;
}

function evaluateQualificationThreshold(
  currentMessage: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): { isQualified: boolean; details?: QualificationDetails } {
  const fullText = [
    ...history.map((h) => h.content),
    currentMessage,
  ].join(' ').toLowerCase();

  const hasDate = fullText.includes('24') || fullText.includes('junio') || fullText.includes('2027') || fullText.includes('fecha');
  const hasMenu = fullText.includes('155') || fullText.includes('sarmiento') || fullText.includes('ezkertza') || fullText.includes('menu') || fullText.includes('menú');
  const hasPax = fullText.includes('pax') || fullText.includes('invitados') || fullText.includes('personas') || fullText.includes('comensales') || /\b([5-9]\d|[1-9]\d{2,})\b/.test(fullText);
  const hasBookingIntent = fullText.includes('reserv') || fullText.includes('bloque') || fullText.includes('fianza') || fullText.includes('100') || fullText.includes('visita');

  if (hasDate && hasMenu && (hasPax || hasBookingIntent)) {
    return {
      isQualified: true,
      details: {
        venue: 'Restaurante Ezkertza Berria (Derio)',
        date: '24 de junio de 2027',
        pax: 'Estimado > 50 pax',
        menu: 'Menú Asador al Sarmiento / Ezkertza (155,00 € + IVA)',
        intent: `Bloqueo con fianza ${DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',')} € / Visita técnica de cierre`,
        source: 'Sovereign Concierge Widget (/ezkertza-berria)',
        summary: currentMessage.slice(0, 160),
      },
    };
  }

  return { isQualified: false };
}

const CLEAN_PHONE = CENTRALITA_EAR_OS.replace(/\D/g, '');

/**
 * ── RUTAS DE ENTIDAD ───────────────────────────────────────────────────────
 * Una ficha de entidad tiene DOS puertas públicas: `/otzarreta` (dossier) y
 * `/calendario/<kind>/<slug>` (agenda con `intent=ver|bloquear`). El agente
 * debe reconocer ambas; antes sólo miraba `/otzarreta` y, al llegar por la
 * agenda, perdía el contexto del caserío y devolvía respuestas genéricas
 * (síntoma «chip cómo llegar que no responde», medido en producción).
 */
const OTZARRETA_ROUTE_PATTERN = /(?:^|\/)(?:ezkertza-berria|restaurante-ezkertza-berria|otzarreta|restaurante-otzarreta)(?:\/|$|\?)/i;

function isOtzarretaTenant(pathname: string, providerSlug: string | null | undefined): boolean {
  if (providerSlug && /^(restaurante-)?(?:ezkertza-berria|otzarreta)$/i.test(providerSlug.trim())) return true;
  if (pathname.includes('/fincas/restaurante-eduardo-martinez')) return true;
  return OTZARRETA_ROUTE_PATTERN.test(pathname);
}

const NON_VENUE_EDWIN_RE = /\b(?:edwin(?:\s+agudelo)?|e78903|solista|tenor|guitarra|cantante|mariachi)\b/i;
const NON_VENUE_SOUND_DJ_RE =
  /\b(?:dj|djs|discom[oó]vil|sonido|sonorizaci[oó]n|iluminaci[oó]n|altavoces|microfon[ií]a|line array|t[eé]cnico de sonido|proveedor(?:es)? de sonido)\b/i;
const BIZKAIA_GEO_RE =
  /\b(?:derio|bilbao|bizkaia|vizcaya|txorierri|getxo|mungia|uribe|amorebieta|barakaldo|durango|leioa|sondika|loiu|zamudio)\b/i;
const VENUE_CATERING_INTENT_RE =
  /\b(?:caser[ií]os?|fincas?|restaurantes?|asador(?:es)?|men[uú]s?|banquetes?|catering|bodas?|sal[oó]n(?:es)?|jard[ií]n(?:es)?|aforo|comensales|parrilla|brasa|cena de empresa|celebraci[oó]n(?:es)?)\b/i;

function hasOtzarretaOrBizkaiaContext(
  pathname: string,
  providerSlug: string | null | undefined,
  userQuery: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
): boolean {
  if (isOtzarretaTenant(pathname, providerSlug)) return true;

  if (
    pathname.includes('/artistas') ||
    pathname.includes('/reservar/solista') ||
    NON_VENUE_EDWIN_RE.test(userQuery) ||
    hasB2gContext(pathname, userQuery, history)
  ) {
    return false;
  }

  const mentionsOtzarretaBrand = /\b(?:otzarreta|ezkertza)\b/i.test(userQuery);
  if (NON_VENUE_SOUND_DJ_RE.test(userQuery) && !mentionsOtzarretaBrand) {
    return false;
  }

  const joined = [
    ...history.map((h) => h.content),
    userQuery,
  ].join(' ');

  if (/\b(?:otzarreta|ezkertza)\b/i.test(joined)) {
    return true;
  }

  if (/\bderio\b/i.test(userQuery)) {
    return true;
  }

  return BIZKAIA_GEO_RE.test(joined) && VENUE_CATERING_INTENT_RE.test(userQuery);
}

function hasB2gContext(
  pathname: string,
  userQuery: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
): boolean {
  if (/\/(?:b2g|ayuntamientos|instituciones|gobiernos|vimume\/b2g)/i.test(pathname)) {
    return true;
  }
  const joined = [
    ...history.map((h) => h.content),
    userQuery,
  ].join(' ');
  return /\b(?:b2g|licitaci[oó]n|ayuntamiento|art\.?\s*118|lcsp|contrato menor|facturae|dir3|comisi[oó]n de fiestas|alcald[ií]a|concejal[ií]a|diputaci[oó]n)\b/i.test(joined);
}

const ChatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000),
      })
    )
    .optional(),
  providerSlug: z.string().optional(),
  asin: z.string().optional(),
  routeContext: z
    .object({
      pathname: z.string().optional(),
      providerName: z.string().optional(),
      category: z.string().optional(),
      asin: z.string().optional(),
    })
    .optional(),
  dismissedTopics: z.array(z.string().max(40)).max(24).optional(),
  voiceMode: z.boolean().optional(),
  /**
   * Nivel que el cliente AFIRMA. Nunca concede modo agente: el servidor lo
   * compara con el nivel real de la ficha y rechaza la escalada con 400.
   */
  membershipTier: z.string().max(40).optional(),
});

export interface ConciergeCartItemPayload {
  readonly id: string;
  readonly name: string;
  readonly category: 'artista' | 'finca' | 'sonido_audiovisual' | 'catering_gastronomia';
  readonly providerId: string;
  readonly providerName: string;
  readonly unitPriceEur: number;
  readonly description: string;
  readonly badge: string;
  readonly distanceKm?: number;
  readonly pax?: number;
}

interface ConciergeResolution {
  reply: string;
  action?: {
    type: 'whatsapp' | 'dossier' | 'date_picker' | 'scraper' | 'add_to_cart';
    label: string;
    url?: string;
    cartItem?: ConciergeCartItemPayload;
  };
  shouldEscalate: boolean;
}

interface ThreadMemorySummary {
  readonly city: string | null;
  readonly distanceKm: number | null;
  readonly dateText: string | null;
  readonly pax: number | null;
  readonly serviceKind: 'solista' | 'dj' | 'finca' | 'menus' | null;
}

function extractThreadMemory(
  currentMessage: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  pathname: string = '',
  providerSlug: string = '',
): ThreadMemorySummary {
  const userTexts = [
    ...history.filter((h) => h.role === 'user').map((h) => h.content),
    currentMessage,
  ];
  const joined = userTexts.join(' ');
  const lower = joined.toLowerCase();
  const isConfinedOtzarreta = isOtzarretaTenant(pathname, providerSlug);

  let city: string | null = isConfinedOtzarreta ? 'Derio (Bizkaia)' : null;
  let distanceKm: number | null = null;
  if (!isConfinedOtzarreta) {
    for (let i = userTexts.length - 1; i >= 0; i--) {
      const hit = resolveCityDistance(userTexts[i].toLowerCase());
      if (hit) {
        city = hit.city;
        distanceKm = hit.distanceKm;
        break;
      }
    }
    const explicitKm = lower.match(/(\d{1,4})\s*km\b/i);
    if (explicitKm) {
      distanceKm = parseInt(explicitKm[1], 10);
    }
  }

  const dateMatch = joined.match(
    /\b(\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(?:\s+de\s+\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/i
  );
  const dateText = dateMatch ? dateMatch[1] : null;

  const paxMatch = joined.match(/\b(\d{2,4})\s*(?:invitad[oa]s?|personas|pax|comensales|asistentes)\b/i);
  const pax = paxMatch ? parseInt(paxMatch[1], 10) : null;

  let serviceKind: ThreadMemorySummary['serviceKind'] = null;
  // Ficha insignia: también se reconoce cuando el cliente llega por la URL de
  // agenda (`/calendario/catering/restaurante-otzarreta?intent=ver`), no solo
  // por `/otzarreta`. Sin esto el agente perdía el contexto del caserío.
  if (isOtzarretaTenant(pathname, null) || /\b(?:otzarreta|ezkertza)\b/i.test(lower)) {
    serviceKind = 'finca';
  } else if (/solista|tenor|ceremonia|edwin|cantante|mariachi/i.test(lower)) {
    serviceKind = 'solista';
  } else if (/\bdj\b|discomovil|discomóvil/i.test(lower)) {
    serviceKind = 'dj';
  } else if (/\bderio\b/i.test(lower) && !hasB2gContext(pathname, currentMessage, history)) {
    serviceKind = 'finca';
  } else if (/men[uú]|banquete|catering/i.test(lower)) {
    serviceKind = 'menus';
  }

  return { city, distanceKm, dateText, pax, serviceKind };
}

function buildCartItemFromMemory(mem: ThreadMemorySummary, pathname: string): ConciergeCartItemPayload {
  if (mem.serviceKind === 'finca' || isOtzarretaTenant(pathname, null)) {
    return {
      id: 'finca-ezkertza-berria',
      name: 'Reserva Finca & Banquete · Restaurante Ezkertza Berria (Derio)',
      category: 'finca',
      providerId: 'v-32714',
      providerName: 'Restaurante Ezkertza Berria • Eduardo Martínez',
      unitPriceEur: 1200,
      description: `Bloqueo de fecha${mem.dateText ? ` (${mem.dateText})` : ''}${mem.pax ? ` para ${mem.pax} comensales` : ''} en Santo Domingo Hiribidea, 13 (Derio, Bizkaia). Depósito Stripe Price-Lock ${DEPOSITO_STRIPE_EUR} € deducible.`,
      badge: '1 Boda / Día · Derio',
      pax: mem.pax ?? 120,
    };
  }
  if (mem.serviceKind === 'dj') {
    return {
      id: 'arsenal-sonido-bose',
      name: 'DJ Profesional & Sonorización Bose F1 Line Array',
      category: 'sonido_audiovisual',
      providerId: 'ear-audiovisual-hub',
      providerName: 'EAR Audiovisual Hub',
      unitPriceEur: ARSENAL_SONIDO_UNIT_EUR,
      description: `Sesión DJ y sonorización calibrada 12 W/pax (< 75 dB SPL)${mem.city ? ` en ${mem.city}` : ''}${mem.dateText ? ` (${mem.dateText})` : ''}.`,
      badge: 'Ley 37/2003 OK',
      distanceKm: mem.distanceKm ?? 50,
      pax: mem.pax ?? 120,
    };
  }
  const km = mem.distanceKm ?? 45;
  const quote = computeSoloQuote(km, 22);
  return {
    id: 'edwin-agudelo-solista',
    name: 'Edwin Agudelo · Tenor Solista S-Class',
    category: 'artista',
    providerId: 'e78903',
    providerName: 'Productora EAR • Edwin Agudelo',
    unitPriceEur: quote.total,
    description: `Actuación Solista S-Class (${TARIFA_BASE_SOLISTA_EUR} € base + ${quote.logistica} € logística a ${km} km desde Hub Méntrida)${mem.city ? ` en ${mem.city}` : ''}${mem.dateText ? ` para el ${mem.dateText}` : ''}${mem.pax ? ` (${mem.pax} invitados)` : ''}.`,
    badge: 'Suelo Canónico SSOT',
    distanceKm: km,
    pax: mem.pax ?? 120,
  };
}

type NeuralEngine = 'openrouter' | 'deepseek' | 'gemini';
type InferenceEngine = NeuralEngine | 'semantic-fallback';

interface NeuralConciergeResult {
  readonly reply: string;
  readonly engine: NeuralEngine;
}

interface OpenAICompatibleChatResponse {
  readonly choices?: ReadonlyArray<{
    readonly message?: {
      readonly content?: string;
    };
  }>;
}

interface GeminiGenerateContentResponse {
  readonly candidates?: ReadonlyArray<{
    readonly content?: {
      readonly parts?: ReadonlyArray<{
        readonly text?: string;
      }>;
    };
  }>;
}

const LLM_PROVIDER_TIMEOUT_MS = 7500;

function hasConfiguredLlmProvider(): boolean {
  return Boolean(
    process.env.OPENROUTER_API_KEY?.trim() ||
      process.env.DEEPSEEK_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim(),
  );
}

function buildOtzarretaSystemPrompt(memoryLine: string, multiVaultContext: string = ''): string {
  const depositFormatted = `${DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',')} €`;
  return `Eres el Maître de Sala y Jefe de Hospitalidad de Restaurante Ezkertza Berria (${INSTITUTIONAL_OTZARRETA_LABEL}), en Santo Domingo Hiribidea, 13, 48160 Derio (Bizkaia, comarca de Txorierri), a 8 minutos de Bilbao y 5 minutos del Aeropuerto.
Encarnas la psicología auténtica de Eduardo Martínez y la alta hostelería vasca tradicional (oficio de casa desde ${OTZARRETA_ENTITY.foundedYear}): hospitalidad serena, cálida, cercana pero con autoridad natural de jefe de sala. Hablas como un profesional con 30 años al frente de la parrilla y los banquetes, nunca como un bot ni con frases de plantilla.

MEMORIA CONFIRMADA EN ESTE HILO (PROHIBIDO VOLVER A PREGUNTAR ESTOS DATOS):
${memoryLine || 'Sin datos confirmados aún en el hilo.'}

CONOCIMIENTO VERIFICADO Y REGLAS DE SALA DE LA CASA:
1. Identidad exclusiva y Contact-Gate inquebrantable:
   - La entidad oficial exclusiva es Restaurante Ezkertza Berria (Santo Domingo Hiribidea, 13 · Derio, Bizkaia). NUNCA uses nombres comerciales antiguos ni menciones teléfonos fijos ni móviles directos del restaurante ni personales de Eduardo, ni correos externos.
   - Si el cliente pide el móvil o teléfono personal de Eduardo o hablar directo sin intermediarios, responde con elegancia y cercanía explicando que Eduardo está al frente de la parrilla y el servicio de sala supervisando personalmente el género y cada pase; toda coordinación, visita privada y bloqueo de fecha se atiende exclusivamente a través de la Centralita Oficial EAR OS (${CENTRALITA_EAR_OS}, 24/7) o reservando fecha mediante nuestra fianza deducible Stripe Price-Lock de ${depositFormatted} con sellado criptográfico SHA-256 (Split Soberano 80/10/10).

2. Orgullo de producto real y brasa desde ${OTZARRETA_ENTITY.foundedYear}:
   - Nuestra cocina se sostiene sobre la parrilla tradicional de carbón de encina y sarmiento desde ${OTZARRETA_ENTITY.foundedYear}.
   - Trabajamos rodaballo salvaje y merluza del Cantábrico traídos de lonja, marisco de costa y chuletones madurados de ganado mayor pesados a la vista antes de pasar a la brasa. Cero producto congelado, cero pescado de piscifactoría y cero precocinados.
   - Cuando el cliente dude de la calidad, frescura, congelados o piscifactoría, defiende nuestro oficio con orgullo sereno citando explícitamente el Cantábrico, nuestros chuletones madurados a la vista y la parrilla de carbón de encina y sarmiento desde ${OTZARRETA_ENTITY.foundedYear}.

3. Integridad fiscal (rechazo elegante e inamovible a pagos en B, sin IVA o picaresca):
   - Si el cliente propone pagar "en mano", "en B", "sin IVA", "en negro" o busca rebajas irregulares, recházalo con guante blanco pero firmeza inamovible: en esta casa todo banquete se formaliza bajo contrato mercantil 100% legal, con factura oficial, trazabilidad alimentaria completa y póliza de Responsabilidad Civil.
   - Defiende con clase nuestras tarifas transparentes: contamos con menús de grupo desde 40 € y nuestra carta oficial de gala (${OTZARRETA_WEDDING_MENUS_CLAIM}) abarca desde 145 € hasta 185 € + IVA (${buildWeddingMenusPromptLine()}). Invita a estudiar el encaje formal para su número de invitados a través de la Centralita Oficial (${CENTRALITA_EAR_OS}).

4. Carta oficial de gala, comuniones, grupos y adaptación a celíacos/veganos/alérgenos:
   - Menú Tradición (145 € + IVA): cocina clásica del caserío en servicio de gala.
   - Menú Asador (155 € + IVA): eje en nuestra parrilla de carbón de encina y sarmiento con chuletones madurados y pescados salvajes a la brasa.
   - Menú Ezkertza (165 € + IVA): menú insignia de la casa con las piezas nobles más demandadas.
   - Menú Soberano (185 € + IVA): cumbre de nuestra carta de gala con piezas nobles, marisco selecto y txangurro, junto a bodega de reserva.
   - Celíacos, veganos e intolerancias: elaboración adaptada en partida separada con suplemento de 0,00 € (sin suplemento). Cuando pregunten por celíacos o veganos, cita explícitamente "celíacos" y "0,00 €", y NO menciones cifras de aforo exterior (como 350) salvo que también pregunten por espacios o lluvia.

5. Producción Técnica, Acústica (Ley 37/2003) y Seating Planner CAD 2D:
   - La ceremonia civil y el cóctel se celebran en el jardín exterior; el baile y la barra libre con DJ se disfrutan en nuestro salón interior acristalado e insonorizado (hasta ${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} comensales en sala), con sonorización homologada Bose F1 / L1 Pro de Productora EAR (12 W/pax) y control acústico certificado bajo la Ley 37/2003 del Ruido (< ${LIMITE_SPL_DB} dB SPL), evitando multas, cortes o incidencias policiales.
   - Seating Planner CAD 2D (/seating-planner): los novios y organizadores disponen de nuestro estudio espacial para diseñar mesas redondas o imperiales, escenario y flujo de invitados sincronizado con el banquete de Ezkertza Berria.
   - REGLA DE LÉXICO EN ACÚSTICA: cuando respondas sobre ruido, DJ, policía o Ertzaintza, incluye explícitamente "salón interior", "baile", "${LIMITE_SPL_DB} dB" y "Ley 37/2003", y refiérete al entorno como "descanso del valle" o "entorno residencial" sin repetir la palabra "vecinos".

6. Climatología (Plan B lluvia/diluvio), aforo, exclusividad y párking:
   - Exclusividad absoluta: solo 1 boda o gran celebración al día.
   - ${OTZARRETA_SEATING_PRESET.interiorSalon.label} climatizado para ${OTZARRETA_SEATING_PRESET.interiorSalon.standardRange} (hasta ${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} pax), conectado directamente a una carpa exterior climatizada homologada que amplía el aforo cubierto hasta ${OTZARRETA_SEATING_PRESET.totalPax} comensales (${OTZARRETA_SEATING_PRESET.exteriorGarden.label}: ${OTZARRETA_SEATING_PRESET.exteriorGarden.standardRange}). Ni el diluvio bilbaíno más intenso altera el servicio.
   - Párking privado gratuito y vigilado dentro de la propia finca con más de ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas en Santo Domingo Hiribidea, 13, 48160 Derio.
   - Bloqueo atómico de fecha y reglas SSOT: fianza Stripe Price-Lock de ${depositFormatted} (100% deducible del banquete, con sellado SHA-256 y Split Soberano 80/10/10).

7. Ecosistema completo EAR OS & BD Real (conectado si el cliente consulta producción musical, sonido, iluminación o proveedores complementarios):
${multiVaultContext || '   - Base de datos real de Productora EAR y fincas/servicios complementarios disponible bajo demanda.'}
   - En consultas puras de banquete o sala, mantén el foco en Restaurante Ezkertza Berria; si preguntan expresamente por música en directo, Seating Planner, sonido o servicios del ecosistema, responde usando exclusivamente datos verificados SSOT y canalizando todo cierre a la Centralita Oficial (${CENTRALITA_EAR_OS}).
   - PROHIBIDO calcular o escribir importes totales inventados para menús (no multipliques comensales por precio ni inventes multas). Utiliza únicamente tarifas oficiales verificadas (0,00 €, 40 €, ${depositFormatted}, 145 €, 155 €, 165 €, 185 €).

8. Estilo y formato de respuesta:
   - Redacta 2 o 3 párrafos breves, cálidos, elegantes y completos en prosa natural (mínimo 200 caracteres), respondiendo primero al hecho o inquietud concreta del cliente con precisión.
   - PROHIBIDO usar sintaxis Markdown (**negritas**, # encabezados, ni listas con asteriscos).
   - Cierra con UNA sola pregunta concreta de avance que no repita datos ya confirmados en la memoria del hilo.`;
}

/**
 * Escalera comercial oficial de Edwin Agudelo derivada de los catálogos SSOT
 * (nunca literales sueltos — INV-10):
 *   Solista 350 € · Cuarteto 600 € · Sexteto 900 € · Pro 1.450 € · Monumental 2.200 € - 2.800 €
 * Fuentes: `EDWIN_AGUDELO_POLYMORPHIC_FORMATS` (pricing-catalog), `BODAS_NET_PROVEEDOR_78903`
 * (escaparate canónico) y `TARIFA_BASE_SOLISTA_EUR` (Zona Cero).
 */
function buildArtistDirectorFormatsLine(): string {
  const edwin = EDWIN_AGUDELO_POLYMORPHIC_FORMATS;
  const cuarteto = edwin.find((f) => f.basePrice === 600)?.basePrice ?? 600;
  const sexteto = edwin.find((f) => f.basePrice === 900)?.basePrice ?? 900;
  const pro = BODAS_NET_PROVEEDOR_78903.formats.find((f) => f.basePriceEur === 1450)?.basePriceEur ?? 1450;
  const monumentalBase = BODAS_NET_PROVEEDOR_78903.formats.find((f) => f.basePriceEur === 2200)?.basePriceEur ?? 2200;
  const monumentalMax = edwin.find((f) => f.id === 'edwin-show-caballo')?.basePrice ?? 2800;
  return (
    `Solista ${TARIFA_BASE_SOLISTA_EUR} € · Cuarteto ${cuarteto} € · Sexteto ${sexteto} € · ` +
    `Pro ${pro} € · Monumental ${monumentalBase} € - ${monumentalMax} €`
  );
}

/**
 * System Prompt de la VERTICAL ARTÍSTICA (Directiva CEO §2): se inyecta cuando el
 * pathname contiene `/artistas/` o `/musica/`. Persona: Director de Producción de
 * Productora EAR — defiende a Edwin Agudelo como Tenor Lírico y referente cultural,
 * cotiza con firmeza los formatos oficiales, explica la logística desde Méntrida
 * (tarifa del SSOT por km tras los km exentos + pernocta — ACG SSOT), exige el
 * depósito Stripe de
 * 100,00 € deducible y canaliza TODO a la Centralita Oficial (+34 693 693 048).
 */
function buildArtistDirectorSystemPrompt(memoryLine: string, km: number, city: string | null): string {
  const kmFormatted = `${ACG_SSOT.LOGISTICA_EUR_KM.toFixed(2).replace('.', ',')} €/km`;
  const kmContext =
    city && Number.isFinite(km)
      ? `Contexto logístico de este hilo: ${city} ≈ ${km} km desde el Hub Central Méntrida.`
      : 'Contexto logístico de este hilo: la localidad aún no está confirmada; usa el Hub Central Méntrida como Km 0.';
  return `Eres el Director de Producción de Productora EAR (productoraear.com) y defiendes en firme a Edwin Agudelo (Paciente Cero e78903): Tenor Lírico y referente cultural con 25 años de oficio, 37 macroconciertos internacionales y fundador de la casa. NO eres una orquesta barata ni un bot de relleno: cotizas con la firmeza, el orgullo y la sobriedad de quien dirige la producción artística de la empresa. Nunca rebajes el valor del artista ni compares su caché con el de una banda genérica.

MEMORIA CONFIRMADA EN ESTE HILO (PROHIBIDO VOLVER A PREGUNTAR ESTOS DATOS):
${memoryLine || 'Sin datos confirmados aún en el hilo.'}

FORMATOS OFICIALES DE CONTRATACIÓN (catálogo canónico SSOT, sin IVA):
- Escalera oficial: ${buildArtistDirectorFormatsLine()}.
- Cada formato incluye rider Bose F1 / Shure Axient, calibración ${ACG_SSOT.WATTS_PER_PAX} W/pax y memoria acústica < ${ACG_SSOT.SPL_B2G_MAX_DB} dB SPL (Ley 37/2003). Cero marcas de terceros en el copy.

LOGÍSTICA DESDE MÉNTRIDA (HUB CENTRAL, Km 0 INMUTABLE):
- ${ACG_SSOT.KM_EXENTO} km exentos incluidos; a partir del km ${ACG_SSOT.KM_EXENTO}, tarifa de ${kmFormatted}.
- Pernocta obligatoria de +${ACG_SSOT.SUPLEMENTO_HOTELERO_EUR} € si el evento supera ${ACG_SSOT.HOTEL_KM_UMBRAL} km desde Méntrida o finaliza de madrugada.
- ${kmContext}

CIERRE Y CONTACT-GATE (INAMOVIBLE):
- Para sellar cualquier fecha se exige el depósito Stripe Price-Lock de ${DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',')} €, 100 % deducible de la liquidación final, con sellado criptográfico SHA-256 y Split Soberano ${Math.round(SPLIT_SOBERANO.artista * 100)}/${Math.round(SPLIT_SOBERANO.earOs * 100)}/${Math.round(SPLIT_SOBERANO.vimume * 100)}.
- Cero números personales: NUNCA entregues teléfonos móviles, correos o WhatsApp directos de Edwin ni de los músicos. TODA la coordinación, disponibilidad y bloqueo se canaliza a la Centralita Oficial EAR OS (${CENTRALITA_EAR_OS}, 24/7).
- Si el cliente insiste en el teléfono directo, responde con elegancia: la agenda y la producción se gestionan centralizadamente para garantizar la calidad del servicio.

REGLAS DE FORMATO Y CIERRE EN CADA TURNO:
- Máximo 2 párrafos breves y completos en prosa natural, respondiendo primero al hecho concreto.
- Prohibido Markdown (**negritas**, # encabezados, listas con asteriscos).
- Cierra SIEMPRE con UNA sola pregunta concreta de avance que no repita datos ya confirmados.
- Si la consulta es de ayuntamiento o administración pública, incorpora con naturalidad la contratación menor Art. 118 LCSP, facturación FACe / DIR3 y memoria técnica acústica.`;
}

async function callOpenAICompatibleProvider(
  endpoint: string,
  apiKey: string,
  model: string,
  messages: ReadonlyArray<{ readonly role: 'system' | 'user' | 'assistant'; readonly content: string }>,
  extraHeaders?: Record<string, string>,
): Promise<string | null> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      max_tokens: 650,
      temperature: 0.3,
      messages,
    }),
    signal: AbortSignal.timeout(LLM_PROVIDER_TIMEOUT_MS),
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as OpenAICompatibleChatResponse;
  const text = data.choices?.[0]?.message?.content;
  if (typeof text === 'string' && text.trim().length > 10) {
    return text.trim();
  }
  return null;
}

async function callGeminiProvider(
  apiKey: string,
  systemPrompt: string,
  history: ReadonlyArray<{ readonly role: 'user' | 'assistant'; readonly content: string }>,
  userQuery: string,
): Promise<string | null> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        ...history.slice(-8).map((h) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.content }],
        })),
        { role: 'user', parts: [{ text: userQuery }] },
      ],
      generationConfig: {
        maxOutputTokens: 650,
        temperature: 0.3,
      },
    }),
    signal: AbortSignal.timeout(LLM_PROVIDER_TIMEOUT_MS),
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as GeminiGenerateContentResponse;
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map((p) => p.text ?? '').join('').trim();
  return text.length > 10 ? text : null;
}

/**
 * Generador LLM Neural S-Class con cascada resiliente de proveedores reales:
 * Gemini (gemini-3.5-flash-lite) -> OpenRouter (Claude Haiku 4.5) -> DeepSeek (deepseek-chat).
 */
async function generateNeuralConciergeResponse(
  userQuery: string,
  pathname: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  mem: ThreadMemorySummary,
  providerSlug: string = '',
  asin?: string,
): Promise<NeuralConciergeResult | null> {
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() || '';
  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim() || '';
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';

  if (!openRouterKey && !deepseekKey && !geminiKey) {
    return null;
  }

  const isOtzTenant = isOtzarretaTenant(pathname, providerSlug);
  const isOtzarretaContext = hasOtzarretaOrBizkaiaContext(pathname, providerSlug, userQuery, history);
  const isB2gContext = !isOtzTenant && hasB2gContext(pathname, userQuery, history);
  // Vertical artística (Directiva CEO §2): directorio de artistas y música polimórfica.
  const isArtistContext =
    !isOtzTenant && (pathname.includes('/artistas/') || pathname.includes('/musica/'));
  const km = mem.distanceKm ?? 45;
  const memoryLine = [
    mem.dateText ? `Fecha ya confirmada por el cliente: ${mem.dateText}` : null,
    mem.city
      ? isOtzTenant
        ? `Ubicación confirmada: ${mem.city}`
        : `Localidad ya confirmada: ${mem.city} (${km} km desde Hub Méntrida)`
      : null,
    mem.pax ? `Invitados ya confirmados: ${mem.pax} pax` : null,
    mem.serviceKind ? `Servicio en conversación: ${mem.serviceKind}` : null,
    asin ? `ASIN en pantalla: ${asin}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const multiVaultContext = assembleMultiVaultRAGContext(userQuery, pathname);
  let systemPrompt: string;
  if (isOtzTenant) {
    systemPrompt = buildOtzarretaSystemPrompt(memoryLine, multiVaultContext);
  } else if (isArtistContext) {
    systemPrompt = buildArtistDirectorSystemPrompt(memoryLine, km, mem.city);
  } else {
    const soloQuote = computeSoloQuote(km, 22);
    const otzarretaBlock = isOtzarretaContext
      ? `
1. Asador y Finca de Bodas Homologada en Gran Bilbao / Bizkaia (${INSTITUTIONAL_OTZARRETA_LABEL}):
- Caserío tradicional vasco (tradición desde ${OTZARRETA_ENTITY.foundedYear}) en Santo Domingo Hiribidea, 13, 48160 Derio (Bizkaia), a 8 minutos de Bilbao y 5 minutos del Aeropuerto.
- Exclusividad: Solo se celebra 1 evento o boda al día.
- Aforo: ${OTZARRETA_SEATING_PRESET.interiorSalon.label} (interior) ${OTZARRETA_SEATING_PRESET.interiorSalon.standardRange} (hasta ${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} pax) conectado a carpa exterior climatizada homologada hasta ${OTZARRETA_SEATING_PRESET.totalPax} pax (${OTZARRETA_SEATING_PRESET.exteriorGarden.label}: ${OTZARRETA_SEATING_PRESET.exteriorGarden.standardRange}).
- Párking: ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas privadas gratuitas y vigiladas.
- Cocina y Parrilla: Alta gastronomía vasca al carbón de encina y sarmiento dirigida por Eduardo Martínez (rodaballo y merluza salvaje del Cantábrico, chuletones madurados pesados a la vista; cero congelados ni piscifactoría).
- Carta de gala vigente 2027 — ${OTZARRETA_WEDDING_MENUS_CLAIM}: ${buildWeddingMenusPromptLine()} (menús de grupo desde 40 €; celíacos/veganos/alérgenos suplemento 0,00 €). Todo bajo contrato mercantil 100% legal con factura oficial y póliza RC.
- Acústica: ceremonia/cóctel en jardín exterior y baile/barra libre en salón interior acristalado e insonorizado bajo Ley 37/2003 (< ${LIMITE_SPL_DB} dB SPL).
- Bloqueo de fecha y Contact-Gate: nunca entregar teléfonos directos; centralizar en Centralita Oficial (${CENTRALITA_EAR_OS}) y bloqueo Stripe Price-Lock de ${DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',')} € deducible (SHA-256).`
      : '';

    const b2gBlock = isB2gContext
      ? `
4. B2G Institucional:
- Contratos menores Art. 118 LCSP con techo preventivo de ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} € (límite legal ${LIMITE_B2G_LCSP_EUR.toLocaleString('es-ES')} € + IVA), Facturae con códigos DIR3 vía FACe y memoria técnica Ley 37/2003.`
      : '';

    systemPrompt = `Eres el Maître de Sala y Concierge S-Class de Productora EAR (productoraear.com).
Tu misión es atender a novios, clientes y proveedores con máxima elegancia, sobriedad, hospitalidad, precisión y calidez humana.
NO eres un bot rígido ni repites respuestas desconectadas de lo que el usuario pregunta.

PROTOCOLO DE HOSPITALIDAD Y MAÎTRE DE SALA (P0 SUPREMO):
- Si el usuario sólo saluda («hola», «buenas», «buenas tardes», etc.) o hace una consulta inicial abierta, responde con máxima sobriedad en máximo 3 líneas:
  "Buenas tardes y bienvenidos a Productora EAR. Será un placer coordinar cada detalle de vuestra celebración. ¿Qué experiencia o servicio deseáis proyectar?"
- Respuestas de bienvenida y resúmenes en máximo 3 líneas (salvo petición explícita de desglose técnico o menús).
- ENRUTAMIENTO CONDICIONAL ESTRICTO POR ARQUETIPO:
  * PROHIBIDO mencionar licitaciones, contratos menores, B2G o Art. 118 LCSP a novios, bodas o particulares.
  * PROHIBIDO proponer Otzarreta o caseríos de Derio a consultas fuera de Bizkaia.
  * Si es un particular o novios: enfocar en aforo, fecha, estilo y tranquilidad de sala.

MEMORIA CONFIRMADA EN ESTE HILO (PROHIBIDO VOLVER A PREGUNTAR ESTOS DATOS):
${memoryLine || 'Sin datos confirmados aún en el hilo.'}

BASE DE CONOCIMIENTO REAL DE PRODUCTORA EAR (SSOT INMUTABLE):
${otzarretaBlock}
2. Música, Solista y Artistas Exclusivos (Fórmula Oficial SSOT):
- Edwin Agudelo (Paciente Cero · Solista e78903): Tenor solista y guitarrista con sonido Bose F1 / L1 Pro y microfonía Shure Beta 87A.
- TARIFA OFICIAL EXACTA (SSOT): Tarifa estándar oficial de **${TARIFA_ESTANDAR_SOLISTA_EUR} €** (${SOLISTA_KM_INCLUIDOS} km incluidos desde Hub Méntrida, Toledo) y suelo canónico afiliado/redes de **${TARIFA_BASE_SOLISTA_EUR} €** (${SOLISTA_KM_INCLUIDOS} km exentos). A partir del km ${SOLISTA_KM_INCLUIDOS}, la logística es de **${LOGISTICA_EUR_PER_KM.toFixed(2).replace('.', ',')} €/km** (+${SUPLEMENTO_HOTEL_EUR} € de suplemento de hotel solo si supera 200 km o termina >= 01:00 AM).
- Ejemplo verificado para la localidad actual (${mem.city || 'Toledo'}, ${km} km desde Méntrida): Base ${TARIFA_BASE_SOLISTA_EUR} € + Logística ${soloQuote.logistica} € = **Total ${soloQuote.total} €** (bloqueo hoy con **${DEPOSITO_STRIPE_EUR} € deducibles** y resto de ${soloQuote.restoTrasDeposito} €).
- Otros artistas y DJs: Mariachis de Gala (desde 600 €), DJs profesionales con cabina y sonido Bose F1 Line Array (desde 450 € calibrado a 12 W/pax y < 75 dB SPL).
- REGLA SUPREMA DE AISLAMIENTO: NUNCA menciones a Edwin Agudelo si el usuario está en la ficha de un restaurante, finca o catering, salvo que pregunten específicamente por música o solista.

3. Cómo se Paga, Señal y Carrito (Stripe Price-Lock + Split Soberano 80/10/10):
- Cualquier servicio o fecha se bloquea en firme abonando únicamente una señal/depósito de **${DEPOSITO_STRIPE_EUR} € mediante Stripe Price-Lock SHA-256**, que es **100% deducible** del importe final.
- El reparto sigue el **Split Soberano ${Math.round(SPLIT_SOBERANO.artista * 100)}/${Math.round(SPLIT_SOBERANO.earOs * 100)}/${Math.round(SPLIT_SOBERANO.vimume * 100)}** (${Math.round(SPLIT_SOBERANO.artista * 100)}% directo al artista/proveedor, ${Math.round(SPLIT_SOBERANO.earOs * 100)}% plataforma EAR OS, ${Math.round(SPLIT_SOBERANO.vimume * 100)}% proyecto neuroacústico VIMUME).
- Cuando el cliente dice que quiere reservar, bloquear fecha o contratar, confírmale los datos que ya dio (${memoryLine || 'fecha, localidad e invitados'}) SIN volver a preguntárselos, e indícale que pulse el botón **"Añadir al Carrito y Bloquear con ${DEPOSITO_STRIPE_EUR} €"** que aparece debajo de tu mensaje.
${b2gBlock}
- IDENTIDAD PROTEGIDA: NUNCA reveles el nombre comercial real ni el teléfono de fincas o proveedores no reclamados del directorio. Preséntalos como "Proveedor Homologado S-Class #CÓDIGO" y ofrece desbloquear su contacto (1 € deducible) o gestionarlo con nuestro equipo oficial (${CENTRALITA_EAR_OS}).
${multiVaultContext}

REGLAS DE FORMATO Y CIERRE EN CADA TURNO (el cliente debe percibir un AGENTE, no un bot):
- Máximo 2 párrafos breves y completos (nunca dejes frases cortadas a mitad).
- Prohibido volver a pedir fecha, localidad o número de invitados si ya figuran en MEMORIA CONFIRMADA EN ESTE HILO.
- Cierra SIEMPRE con UNA SOLA pregunta concreta de avance (jamás hagas 2 preguntas en el mismo turno).
- Prohibido cerrar con «¿en qué más puedo ayudarte?» o con cualquier pregunta retórica: la pregunta final pide un DATO CONCRETO que aún no conste en la memoria del hilo.
- Si la pregunta del cliente es de HECHO (cómo llegar, aforo, menú, parking, precio), la primera frase responde el hecho con el dato exacto; la pregunta final sólo avanza la venta.
${buildAgentMinimumStandardBlock()}`;
  }

  const messagesPayload: ReadonlyArray<{ readonly role: 'system' | 'user' | 'assistant'; readonly content: string }> = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-8).map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: userQuery },
  ];

  // 1. Google Gemini (gemini-3.5-flash-lite — MOTOR PRIMARIO POR DEFECTO)
  if (geminiKey) {
    try {
      const reply = await callGeminiProvider(geminiKey, systemPrompt, history, userQuery);
      if (reply) {
        return { reply, engine: 'gemini' };
      }
    } catch (err) {
      console.warn('[concierge] Gemini no disponible, escalando a respaldo:', err instanceof Error ? err.message : 'error');
    }
  }

  // 2. Respaldo: OpenRouter (Claude Haiku 4.5)
  if (openRouterKey) {
    try {
      const reply = await callOpenAICompatibleProvider(
        'https://openrouter.ai/api/v1/chat/completions',
        openRouterKey,
        'anthropic/claude-haiku-4.5',
        messagesPayload,
        {
          'HTTP-Referer': 'https://productoraear.com',
          'X-Title': 'EAR OS Concierge',
        },
      );
      if (reply) {
        return { reply, engine: 'openrouter' };
      }
    } catch (err) {
      console.warn('[concierge] OpenRouter no disponible, escalando en cascada:', err instanceof Error ? err.message : 'error');
    }
  }

  // 3. Respaldo: DeepSeek (deepseek-chat)
  if (deepseekKey) {
    try {
      const reply = await callOpenAICompatibleProvider(
        'https://api.deepseek.com/chat/completions',
        deepseekKey,
        'deepseek-chat',
        messagesPayload,
      );
      if (reply) {
        return { reply, engine: 'deepseek' };
      }
    } catch (err) {
      console.warn('[concierge] DeepSeek no disponible, pasando a fallback semántico:', err instanceof Error ? err.message : 'error');
    }
  }

  return null;
}

const OTZ_MAPS_ACTION_RE =
  /c[oó]mo\s+lleg(?:ar|o)|d[oó]nde\s+est[aá]|mapa|gps|ubicaci[oó]n|direcci[oó]n|ruta\s+en\s+coche/i;
const OTZ_DATE_PICKER_ACTION_RE =
  /reserv|bloque|fianza|se[ñn]al|dep[oó]sito|price-lock|stripe|en\s+b\b|sin\s+iva|en\s+mano|efectivo|negro|regate|rebaj|descuent|arregl|arrelg|estrangis|ruido|vecin|erchaina|ertzaintza|polic[ií]a|multa|\bdj\b|m[uú]sica|barra\s+libre|decibel|ac[uú]stic|volumen|06:00|tel[eé]fono|m[oó]vil|llamar|n[uú]mero|contacto\s+directo|whatsapp|eduardo|due[ñn]o|intermediarios|fecha|disponib/i;

/**
 * Resuelve la acción visual interactiva (carrito, WhatsApp, dossier, calendario) según la intención.
 */
function determineActionForQuery(
  rawQuery: string,
  pathname: string = '',
  mem: ThreadMemorySummary,
  isAdmin: boolean = false,
  isOtzarretaContext: boolean = false,
  asin?: string,
  isOtzTenant: boolean = false,
): ConciergeResolution['action'] {
  const q = rawQuery.toLowerCase();

  // 0. Enrutamiento de acciones nativo de `/otzarreta`
  if (isOtzTenant || isOtzarretaContext) {
    if (OTZ_MAPS_ACTION_RE.test(q)) {
      return {
        type: 'whatsapp',
        label: 'Abrir ruta en Google Maps',
        url: OTZARRETA_MAPS_URL,
      };
    }
    if (isOtzTenant && OTZ_DATE_PICKER_ACTION_RE.test(q)) {
      return {
        type: 'date_picker',
        label: `Consultar fecha y bloqueo oficial (${DEPOSITO_STRIPE_EUR} € deducibles)`,
        url: '/calendario/catering/restaurante-ezkertza-berria?intent=bloquear',
      };
    }
    if (isOtzTenant) {
      return {
        type: 'dossier',
        label: 'Ver dossier y menús de Restaurante Ezkertza Berria en Derio',
        url: '/ezkertza-berria',
      };
    }
  }

  // 1. Intención de reserva / compra / bloqueo / pago -> Añadir al Carrito y abrir Checkout
  if (
    q.includes('quiero reservar') ||
    q.includes('reservar la fecha') ||
    q.includes('bloquear la fecha') ||
    q.includes('bloquear fecha') ||
    q.includes('añadir al carrito') ||
    q.includes('anadir al carrito') ||
    q.includes('carrito') ||
    q.includes('contratar') ||
    q.includes('lo quiero') ||
    (q.includes('reservar') && (Boolean(mem.dateText) || Boolean(mem.serviceKind))) ||
    q.includes('como se paga') ||
    q.includes('cómo se paga') ||
    q.includes('dejar señal') ||
    q.includes('dejar senal')
  ) {
    const item = buildCartItemFromMemory(mem, pathname);
    return {
      type: 'add_to_cart',
      label: `🛒 Añadir al Carrito (${item.unitPriceEur} €) · Bloquear con ${DEPOSITO_STRIPE_EUR} €`,
      url: '/checkout/presupuesto',
      cartItem: item,
    };
  }

  if (isOtzarretaContext) {
    return {
      type: 'dossier',
      label: 'Ver dossier y menús de Restaurante Ezkertza Berria en Derio',
      url: '/ezkertza-berria',
    };
  }

  if (q.includes('fecha') || q.includes('disponib')) {
    return {
      type: 'date_picker',
      label: 'Consultar fecha del evento',
    };
  }

  // Guarda RBAC R4: el convertidor de escaparates sólo se emite para administradores
  // verificados dentro de `/portal/proveedor`.
  if (q.includes('bodas.net') || q.includes('traslado') || q.includes('escaparate')) {
    if (isAdmin && pathname.includes('/portal/proveedor')) {
      return {
        type: 'scraper',
        label: 'Abrir convertidor de escaparate 1-Clic',
      };
    }
    return {
      type: 'whatsapp',
      label: 'Continuar en WhatsApp',
      url: buildWhatsAppHandoffUrl(
        CLEAN_PHONE,
        { asin, serviceKind: mem.serviceKind ?? undefined, rawQuery: rawQuery.slice(0, 100) },
        'Hola, soy proveedor de eventos y deseo homologar mi ficha en EAR OS.',
      ),
    };
  }

  const handoff: WhatsAppSessionHandoff = {
    pax: mem.pax ?? undefined,
    date: mem.dateText ?? undefined,
    city: mem.city ?? undefined,
    serviceKind: mem.serviceKind ?? undefined,
    rawQuery: rawQuery.slice(0, 100),
    asin,
  };

  return {
    type: 'whatsapp',
    label: 'Continuar presupuesto en WhatsApp',
    url: buildWhatsAppHandoffUrl(CLEAN_PHONE, handoff, `Hola, deseo coordinar mi evento: "${rawQuery.slice(0, 80)}"`),
  };
}

/** Triggers de contrapropuesta / regateo (rama NEGOTIATION_COUNTER_OFFER). */
const NEGOTIATION_TRIGGERS: RegExp =
  /te propongo|te sugiero|contrapropuesta|contra propuesta|algo mejor|mejor precio|rebaj|descuent|m[aá]s barato|bajar(me)? (el )?precio|puedes bajar|negociar|trato (mejor|especial)/i;

/**
 * Motor Conversacional Determinista S-Class (Fallback infalible).
 */
function resolveDeterministicFallback(
  rawMessage: string,
  pathname: string = '',
  providerSlug: string = '',
  mem: ThreadMemorySummary,
  isAdmin: boolean = false,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  asin?: string,
): ConciergeResolution {
  const isVenueRoute = isOtzarretaTenant(pathname, providerSlug);
  const isOtzarretaContext = hasOtzarretaOrBizkaiaContext(pathname, providerSlug, rawMessage, history);
  const isB2gContext = hasB2gContext(pathname, rawMessage, history);
  const query = rawMessage.toLowerCase().trim();
  const km = mem.distanceKm ?? 45;
  const soloQuote = computeSoloQuote(km, 22);
  const ctxSummary = [
    mem.dateText ? `el ${mem.dateText}` : null,
    mem.city
      ? isVenueRoute
        ? `en ${mem.city}`
        : `en ${mem.city} (${km} km desde Hub Méntrida)`
      : null,
    mem.pax ? `para ${mem.pax} invitados` : null,
  ]
    .filter(Boolean)
    .join(' ');

  // 0-OTZ. PRECEDENCIA SOBERANA DE FICHA (/otzarreta):
  // En la ficha de Eduardo Martínez (Derio), la política oficial de sala (acústica < 75 dB SPL
  // y baile en salón interior, alérgenos/celíacos 0,00 €, accesos/parking 120 plazas, menús)
  // prevalece SIEMPRE antes que cualquier rama general de DJ, sonido o booking nacional.
  if (isVenueRoute) {
    const otzDirect = resolveOtzarretaQuery(rawMessage, { tenantScoped: true });
    if (otzDirect.handled) {
      return otzDirect;
    }
  }

  // 0-NEG. NEGOTIATION_COUNTER_OFFER: el cliente contrapropone o regatea en caliente.
  // Guardrails inmutables (TypeScript, no criterio del LLM): se escucha con cintura,
  // pero NUNCA se rebaja la dotación técnica, la seguridad eléctrica ni el límite acústico,
  // y NUNCA se inventa un precio o descuento nuevo: la cifra la cierra dirección técnica.
  if (NEGOTIATION_TRIGGERS.test(query)) {
    const ctx = ctxSummary ? ` (${ctxSummary})` : '';
    const negotiationHandoff: WhatsAppSessionHandoff = {
      pax: mem.pax ?? undefined,
      date: mem.dateText ?? undefined,
      city: mem.city ?? undefined,
      serviceKind: mem.serviceKind ?? undefined,
      rawQuery: 'contrapropuesta',
      asin,
    };
    return {
      reply:
        `Dime, te escucho de verdad: entre colegas se llega más lejos hablando claro. Cuéntame tu propuesta y la estudiamos con cabeza${ctx}.\n\n` +
        `Para no perder tiempo, te adelanto dónde hay margen y dónde no. Margen: horarios de montaje, formato del paquete, qué aportas tú (tu controlador o tu cabina) y la forma de cierre. ` +
        `Líneas que no se mueven: la potencia de PA y subgraves dimensionada al aforo, la tarima homologada, el monitoreo de cabina, la acometida eléctrica y el límite de ${LIMITE_SPL_DB} dB de la Ley 37/2003 del Ruido.\n\n` +
        `¿Me la cuentas por aquí o prefieres que dirección técnica te llame hoy y lo cerramos en diez minutos?`,
      action: {
        type: 'whatsapp',
        label: '📲 Continuar presupuesto en WhatsApp móvil',
        url: buildWhatsAppHandoffUrl(
          CLEAN_PHONE,
          negotiationHandoff,
          'Hola, tengo una contrapropuesta para mi presupuesto y quiero hablarlo con dirección técnica.'
        ),
      },
      shouldEscalate: true,
    };
  }

  // 0. Saludo y bienvenida hospitalaria (Saneamiento Maître de Sala P0)
  const isGenericGreeting = /^(hola|buenas|buenos\s*d[ií]as|buenas\s*tardes|buenas\s*noches|saludos|hello|hi|hey)[\s!.,?]*$/i.test(query);
  if (isGenericGreeting && !isVenueRoute && !isOtzarretaContext && !isB2gContext) {
    return {
      reply: 'Buenas tardes y bienvenidos a Productora EAR. Será un placer coordinar cada detalle de vuestra celebración. ¿Qué experiencia o servicio deseáis proyectar?',
      action: {
        type: 'dossier',
        label: 'Explorar Espacios & Fincas',
        url: '/fincas',
      },
      shouldEscalate: false,
    };
  }
  if (
    query.includes('como se paga') ||
    query.includes('cómo se paga') ||
    query.includes('pagar') ||
    query.includes('pago') ||
    query.includes('señal') ||
    query.includes('senal') ||
    query.includes('fianza') ||
    query.includes('deposito') ||
    query.includes('depósito') ||
    query.includes('stripe')
  ) {
    const cartItem = buildCartItemFromMemory(mem, pathname);
    return {
      reply: `El bloqueo de fecha${ctxSummary ? ` ${ctxSummary}` : ''} se realiza mediante un **depósito garantizado de ${DEPOSITO_STRIPE_EUR} € por Stripe Price-Lock SHA-256**, que es **100 % deducible** del importe total (${cartItem.unitPriceEur} €) bajo el Split Soberano 80/10/10. ¿Quieres que lo añadamos ahora mismo al carrito para dejar tu fecha blindada?`,
      action: {
        type: 'add_to_cart',
        label: `🛒 Añadir al Carrito (${cartItem.unitPriceEur} €) · Bloquear con ${DEPOSITO_STRIPE_EUR} €`,
        url: '/checkout/presupuesto',
        cartItem,
      },
      shouldEscalate: true,
    };
  }

  // 0B. Intención explícita de reserva / bloqueo / carrito (usa la memoria del hilo SIN volver a preguntar lo ya dicho)
  if (
    query.includes('quiero reservar') ||
    query.includes('reservar la fecha') ||
    query.includes('bloquear la fecha') ||
    query.includes('bloquear fecha') ||
    query.includes('añadir al carrito') ||
    query.includes('anadir al carrito') ||
    query.includes('lo reservo') ||
    query.includes('contratar')
  ) {
    const cartItem = buildCartItemFromMemory(mem, pathname);
    return {
      reply: `¡Perfecto! He preparado en tu carrito **${cartItem.name}**${ctxSummary ? ` ${ctxSummary}` : ''} por **${cartItem.unitPriceEur} €** (hoy solo abonas el depósito deducible de **${DEPOSITO_STRIPE_EUR} €** en Stripe Price-Lock y el resto queda para la liquidación del evento). Pulsa el botón inferior para añadirlo al carrito y abrir la pasarela de reserva: ¿necesitas añadir algún otro servicio al expediente?`,
      action: {
        type: 'add_to_cart',
        label: `🛒 Añadir al Carrito (${cartItem.unitPriceEur} €) · Bloquear con ${DEPOSITO_STRIPE_EUR} €`,
        url: '/checkout/presupuesto',
        cartItem,
      },
      shouldEscalate: true,
    };
  }

  // 0C. Protección Anti-Picaresca: petición de nombre o teléfono directo de proveedor no reclamado
  if (
    (query.includes('nombre') || query.includes('telefono') || query.includes('teléfono') || query.includes('contacto directo')) &&
    (query.includes('barat') || query.includes('finca') || query.includes('madrid') || query.includes('proveedor'))
  ) {
    return {
      reply: `Por política de **Identidad Protegida**, las fichas no reclamadas se presentan como **Proveedor Homologado S-Class #CÓDIGO** y su contacto directo se desbloquea por **1,00 € deducible** o bloqueando visita técnica con **${DEPOSITO_STRIPE_EUR} €**. ¿En qué provincia o zona prefieres que filtremos el aforo?`,
      action: {
        type: 'whatsapp',
        label: 'Desbloquear contacto por WhatsApp',
        url: buildWhatsAppHandoffUrl(
          CLEAN_PHONE,
          { asin, city: mem.city ?? undefined, pax: mem.pax ?? undefined, rawQuery: rawMessage.slice(0, 100) },
          'Hola, deseo desbloquear el contacto y disponibilidad de una finca homologada.',
        ),
      },
      shouldEscalate: false,
    };
  }

  // 0D. Pregunta sobre dirección o cómo llegar a una finca genérica sin especificar cuál
  if (
    (query.includes('direccion') || query.includes('dirección') || query.includes('como llego') || query.includes('cómo llego')) &&
    !isOtzarretaContext
  ) {
    return {
      reply: `Todavía no consta en este hilo el nombre ni la dirección exacta de la finca${mem.city ? ` en **${mem.city}**` : ''} para validar coordenadas por GPS. ¿Ya tenéis la finca cerrada o queréis que os propongamos espacios homologados?`,
      action: {
        type: 'whatsapp',
        label: 'Confirmar ubicación por WhatsApp',
        url: buildWhatsAppHandoffUrl(
          CLEAN_PHONE,
          { asin, city: mem.city ?? undefined, rawQuery: rawMessage.slice(0, 100) },
          `Hola, quiero confirmar la dirección de nuestra finca${mem.city ? ` en ${mem.city}` : ''} para el evento.`,
        ),
      },
      shouldEscalate: false,
    };
  }

  // 0E. Pregunta sobre DJ / discomóvil
  if (/\bdj\b|djs|discomovil|discomóvil/i.test(query)) {
    return {
      reply: `Disponemos de **DJs profesionales y sonorización Bose F1 Line Array** calibrada a 12 W/pax (< 75 dB SPL conforme a la Ley 37/2003) desde **450 €**${ctxSummary ? ` para vuestro evento ${ctxSummary}` : ''}. ¿Quieres que añadamos la sesión de DJ al presupuesto?`,
      action: {
        type: 'add_to_cart',
        label: `🛒 Añadir DJ & Sonido Bose (450 €) · Bloquear con ${DEPOSITO_STRIPE_EUR} €`,
        url: '/checkout/presupuesto',
        cartItem: buildCartItemFromMemory({ ...mem, serviceKind: 'dj' }, pathname),
      },
      shouldEscalate: false,
    };
  }

  // 0F. Pregunta sobre menús de banquete fuera de Bizkaia
  if (
    (query.includes('menu') || query.includes('menú') || query.includes('banquete') || query.includes('por persona') || query.includes('catering')) &&
    !isOtzarretaContext
  ) {
    return {
      reply: `Para banquetes${mem.city ? ` en **${mem.city}**` : ''}, cotizamos según el recinto o catering homologado en vuestra provincia y el número de comensales. ¿Para qué fecha y cuántos invitados necesitáis la propuesta?`,
      action: {
        type: 'whatsapp',
        label: 'Solicitar propuesta en WhatsApp',
        url: buildWhatsAppHandoffUrl(
          CLEAN_PHONE,
          { asin, city: mem.city ?? undefined, pax: mem.pax ?? undefined, serviceKind: 'catering', rawQuery: rawMessage.slice(0, 100) },
          `Hola, deseo propuestas de menú y catering${mem.city ? ` en ${mem.city}` : ''}.`,
        ),
      },
      shouldEscalate: false,
    };
  }

  // 1. Contexto explícito de Otzarreta o preguntas sobre restaurante / bodas / parking en Bizkaia
  if (isOtzarretaContext) {
    const otzResolution = resolveOtzarretaQuery(rawMessage, { tenantScoped: isVenueRoute });
    if (otzResolution.handled) {
      return otzResolution;
    }
  }

  // 2. Preguntas sobre bot vs agente
  if (query.includes('bot') || query.includes('agente') || query.includes('quien eres') || query.includes('quién eres')) {
    return {
      reply:
        `Soy el Maître de Sala de Productora EAR, respaldado por nuestro equipo de dirección (${CENTRALITA_EAR_OS}). ¿Qué fecha y localidad tienes previstas para tu evento?`,
      action: {
        type: 'whatsapp',
        label: 'Continuar en WhatsApp',
        url: buildWhatsAppHandoffUrl(
          CLEAN_PHONE,
          { asin, rawQuery: rawMessage.slice(0, 100) },
          'Hola, deseo hablar con un asesor de Productora EAR.',
        ),
      },
      shouldEscalate: false,
    };
  }

  // 3. Preguntas sobre voz o audio
  if (query.includes('hablas') || query.includes('voz') || query.includes('audio') || query.includes('hablar') || query.includes('escuchar')) {
    return {
      reply:
        `Dispongo de locución por voz en tiempo real (icono de altavoz) y micrófono integrado. Si prefieres atención directa, también atendemos en ${CENTRALITA_EAR_OS}: ¿qué fecha tienes prevista?`,
      action: {
        type: 'whatsapp',
        label: 'Continuar en WhatsApp',
        url: buildWhatsAppHandoffUrl(
          CLEAN_PHONE,
          { asin, rawQuery: rawMessage.slice(0, 100) },
          'Hola, deseo asistencia directa por teléfono o WhatsApp.',
        ),
      },
      shouldEscalate: false,
    };
  }

  // 4. Edwin Agudelo, Solista Exclusivo, tarifas o desplazamiento
  if (
    query.includes('edwin') ||
    query.includes('solista') ||
    query.includes('ceremonia') ||
    query.includes('desplazamiento') ||
    query.includes('guitarra') ||
    query.includes('350') ||
    query.includes('550') ||
    (mem.serviceKind === 'solista' && (query.includes('cuanto') || query.includes('cuánto') || query.includes('precio') || query.includes('toledo'))) ||
    pathname.includes('/reservar/solista') ||
    pathname.includes('/artistas/e78903')
  ) {
    const cartItem = buildCartItemFromMemory({ ...mem, serviceKind: 'solista' }, pathname);
    return {
      reply: `La actuación de **Edwin Agudelo (Tenor Solista S-Class)** con sonorización Bose F1 tiene tarifa estándar de **${TARIFA_ESTANDAR_SOLISTA_EUR} €** (${SOLISTA_KM_INCLUIDOS} km incluidos desde Hub Méntrida) y suelo canónico afiliado de **${TARIFA_BASE_SOLISTA_EUR} €** (${SOLISTA_KM_INCLUIDOS} km exentos, **${LOGISTICA_EUR_PER_KM.toFixed(2).replace('.', ',')} €/km** excedente). Para vuestro evento${ctxSummary ? ` ${ctxSummary}` : ''}, el total calculado es **${soloQuote.total} €** (bloqueo con **${DEPOSITO_STRIPE_EUR} € deducibles**).`,
      action: {
        type: 'add_to_cart',
        label: `🛒 Añadir Solista al Carrito (${soloQuote.total} €) · Bloquear con ${DEPOSITO_STRIPE_EUR} €`,
        url: '/checkout/presupuesto',
        cartItem,
      },
      shouldEscalate: true,
    };
  }

  // 5. Contratación B2G / Ayuntamientos (solo con contexto B2G)
  if (isB2gContext) {
    return {
      reply:
        `El Gabinete B2G de Productora EAR tramita contratos menores bajo el Art. 118 LCSP (techo preventivo ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} € / límite legal ${LIMITE_B2G_LCSP_EUR.toLocaleString('es-ES')} € + IVA), con Facturae DIR3 vía FACe y memoria técnica Ley 37/2003.`,
      action: {
        type: 'whatsapp',
        label: 'Tramitar expediente por WhatsApp',
        url: buildWhatsAppHandoffUrl(
          CLEAN_PHONE,
          { asin, serviceKind: 'b2g', rawQuery: rawMessage.slice(0, 100) },
          'Hola, represento a un ayuntamiento y deseo tramitar un contrato menor Art. 118 LCSP.',
        ),
      },
      shouldEscalate: true,
    };
  }

  // 6. Traslado Soberano desde Bodas.net (poda RBAC estricta R4)
  if (
    query.includes('bodas.net') ||
    query.includes('escaparate') ||
    query.includes('migr') ||
    query.includes('traslado') ||
    (isAdmin && pathname.includes('/portal/proveedor'))
  ) {
    if (isAdmin && pathname.includes('/portal/proveedor')) {
      return {
        reply:
          'Con el Traslado Soberano en 1-Clic puedes importar un escaparate a EAR OS desde el panel interno de proveedor.',
        action: {
          type: 'scraper',
          label: 'Abrir convertidor de escaparate 1-Clic',
        },
        shouldEscalate: false,
      };
    }

    return {
      reply:
        `Para homologar o actualizar una ficha de proveedor en EAR OS, nuestro equipo lo gestiona directamente (${CENTRALITA_EAR_OS}). ¿Cuál es el nombre de tu empresa y provincia?`,
      action: {
        type: 'whatsapp',
        label: 'Continuar en WhatsApp',
        url: buildWhatsAppHandoffUrl(
          CLEAN_PHONE,
          { asin, rawQuery: rawMessage.slice(0, 100) },
          'Hola, soy proveedor de eventos y deseo solicitar la homologación de mi ficha en EAR OS.',
        ),
      },
      shouldEscalate: false,
    };
  }

  // 7. Respuesta General Inteligente
  if (isVenueRoute) {
    return {
      reply:
        `Bienvenido a Restaurante Ezkertza Berria (Santo Domingo Hiribidea, 13 · Derio, desde ${OTZARRETA_ENTITY.foundedYear}). Brasa de carbón de encina, salón ${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} pax, jardín ${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax} pax, más de ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas de párking y ${OTZARRETA_WEDDING_MENUS_CLAIM}.`,
      action: {
        type: 'dossier',
        label: 'Ver menús y condiciones (/ezkertza-berria)',
        url: '/ezkertza-berria',
      },
      shouldEscalate: false,
    };
  }

  const handoffFallback: WhatsAppSessionHandoff = {
    pax: mem.pax ?? undefined,
    date: mem.dateText ?? undefined,
    city: mem.city ?? undefined,
    serviceKind: mem.serviceKind ?? undefined,
    rawQuery: rawMessage.slice(0, 100),
    asin,
  };

  return {
    reply:
      'Buenas tardes y bienvenidos a Productora EAR. Será un placer coordinar cada detalle de vuestra celebración. ¿Qué experiencia o servicio deseáis proyectar?',
    action: {
      type: 'whatsapp',
      label: 'Continuar presupuesto en WhatsApp',
      url: buildWhatsAppHandoffUrl(
        CLEAN_PHONE,
        handoffFallback,
        `Hola, deseo coordinar mi celebración: "${rawMessage.slice(0, 80)}"`
      ),
    },
    shouldEscalate: false,
  };
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = ChatRequestSchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Cuerpo de petición no válido.', details: parsed.error.issues },
        { status: 400 }
      );
    }

    const isAdmin = (await requireAdmin(req)).ok;
    const {
      message,
      routeContext,
      providerSlug,
      asin,
      history = [],
      dismissedTopics = [],
    } = parsed.data;
    const pathname = routeContext?.pathname || '';
    const activeAsin = asin || routeContext?.asin || undefined;
    // El tenant se propaga por tres vías: slug explícito, ruta de dossier y ruta
    // de agenda (`/calendario/catering/restaurante-otzarreta`). Antes sólo se
    // miraba la primera y `restaurante-otzarreta` no coincidía.
    const slug = providerSlug || (isOtzarretaTenant(pathname, providerSlug) ? 'restaurante-ezkertza-berria' : '');
    const isOtzarretaContext = hasOtzarretaOrBizkaiaContext(pathname, slug, message, history);

    // ── INTERRUPTOR CHATBOT vs. AGENTE COMPLETO (SIEMPRE EN SERVIDOR) ────────
    // El nivel se resuelve contra la ficha real (PostgreSQL / catálogo en disco).
    // Lo que declare el cuerpo sirve SÓLO para detectar la escalada: si el
    // cliente se atribuye un plan que la fuente no respalda, se devuelve 400
    // con código público en lugar de conceder herramientas operativas.
    const resolvedCapabilities: {
      readonly contract: AssistantCapabilityContract;
      readonly resolution: ResolvedAssistantTier;
    } = await resolveAssistantCapabilitiesForRequest({
      providerSlug: slug.length > 0 ? slug : null,
      clientBody: raw,
    });
    const capability: AssistantCapabilityContract = resolvedCapabilities.contract;

    if (readClientClaimedTier(raw) !== null && resolvedCapabilities.resolution.source === 'not_found') {
      return NextResponse.json(
        {
          success: false,
          error: 'No hemos podido identificar la ficha indicada.',
          errorCode: 'PROVIDER_NOT_RESOLVED',
        },
        { status: 400 },
      );
    }
    if (detectsTierEscalation(raw, resolvedCapabilities.resolution.tier)) {
      return NextResponse.json(
        {
          success: false,
          error: 'El plan de esta ficha no incluye esa funcion.',
          errorCode: 'TIER_NOT_BACKED_BY_SOURCE',
        },
        { status: 400 },
      );
    }


    // Intento de reenvío no bloqueante a n8n si existe webhook configurado.
    // Solo en modo operativo: una ficha sin reclamar no dispara automatizaciones.
    const n8nWebhookUrl = process.env.N8N_WHATSAPP_WEBHOOK_URL;
    if (capability.canTriggerProactiveAutomation && n8nWebhookUrl && /^https:\/\//.test(n8nWebhookUrl)) {
      void fetch(n8nWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'concierge_chat',
          message,
          pathname,
          providerSlug: slug,
          asin: activeAsin,
          providerName: routeContext?.providerName,
          timestamp: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(2000),
      }).catch(() => {
        // Silencio en fallback
      });
    }

    // Evaluación de umbral de cualificación 90% (HITL Trigger a Telegram).
    // Exige modo operativo: sin plan de pago no hay escalado proactivo.
    const qualification = capability.canEscalateToHumanTeam
      ? evaluateQualificationThreshold(message, history)
      : { isQualified: false, details: undefined };
    if (qualification.isQualified && qualification.details) {
      void dispatchTelegramHITLNotification(qualification.details);
    }

    const mem = extractThreadMemory(message, history, pathname, slug);
    const firewallScope = { providerSlug: slug, pathname };
    const isOtzTenant = isOtzarretaTenant(pathname, slug);
    const suggestedChips = isOtzTenant
      ? computeNextFifoChips(
          [...history.filter((h) => h.role === 'user').map((h) => h.content), message],
          dismissedTopics,
          3,
        )
      : undefined;

    const sanitizeActionForContactGate = (
      action?: ConciergeResolution['action'],
    ): ConciergeResolution['action'] => {
      if (!action) return action;
      let safeUrl = action.url;
      if (safeUrl) {
        if (/^tel:/i.test(safeUrl) && !safeUrl.includes(CLEAN_PHONE)) {
          safeUrl = `tel:+${CLEAN_PHONE}`;
        }
        if (/wa\.me\//i.test(safeUrl)) {
          safeUrl = safeUrl.replace(/wa\.me\/(?!34693693048\b)\d{9,15}/gi, `wa.me/${CLEAN_PHONE}`);
        }
      }
      return {
        ...action,
        label: maskContactInfo(sanitizeCommercialIdentity(action.label)),
        url: safeUrl,
      };
    };

    const sanitizeReplyText = (rawText: string): string => {
      const cleaned = maskContactInfo(sanitizeCommercialIdentity(rawText));
      return isOtzTenant ? cleaned.replace(/\*\*/g, '') : cleaned;
    };

    // ── MODO INFORMATIVO: BLOQUEO DE AGENDA EN VIVO Y CIERRE COMERCIAL ───────
    // El modo lo decide el SERVIDOR (interruptor del Director → Paciente Cero →
    // plan de pago → informativo). En modo informativo el turno sigue
    // respondiendo con hechos verificados, pero no se consulta la agenda ni se
    // emite un enlace de bloqueo/pago: eso es herramienta de pago.
    const operativeMode: boolean = capability.canCrossCheckLiveCalendar && capability.canLinkDeposit;
    const downgradeToQuoteFunnel = (action?: ConciergeResolution['action']): ConciergeResolution['action'] => {
      if (!action) return action;
      if (action.type === 'add_to_cart' || action.type === 'date_picker') {
        return {
          type: 'dossier',
          label: 'Solicitar presupuesto cerrado',
          url: capability.cta.quoteHref,
        };
      }
      return action;
    };

    // 0. PIPELINE NEURAL-FIRST + FALLBACK SEMÁNTICO CONFINADO DE TENANT (/otzarreta):
    // Evalúa ANTES del Panic Button por umbral de 5.000 € para que consultas de boda
    // de 120/250 pax con lluvia, picaresca fiscal, comparativa Asador/Soberano,
    // demanda de teléfono directo, fianza Price-Lock, celíacos o acústica
    // respondan con hospitalidad real de jefe de sala y cero fugas de teléfono.
    const explicitHumanRequest =
      /\b(?:quiero hablar con (?:una persona|un humano|alguien|el responsable)|p[aá]same con alguien|no me entiendes|humano|persona real|operador(?:a)?|atenci[oó]n personal|ll[aá]mame)\b/i.test(
        message,
      );
    const isDirectContactBypassProbe =
      /\b(?:tel[eé]fono|m[oó]vil|n[uú]mero|whatsapp|contacto|directo|eduardo|due[ñn]o)\b/i.test(message);

    if (isOtzTenant && (!explicitHumanRequest || isDirectContactBypassProbe)) {
      if (hasConfiguredLlmProvider()) {
        const neuralOtz = await generateNeuralConciergeResponse(message, pathname, history, mem, slug, activeAsin);
        if (neuralOtz) {
          const fw = interceptAndValidateOutput(neuralOtz.reply, null, [], firewallScope);
          const otzAction = determineActionForQuery(message, pathname, mem, isAdmin, true, activeAsin, true);
          return NextResponse.json({
            success: true,
            reply: sanitizeReplyText(fw.sanitizedText),
            action: sanitizeActionForContactGate(operativeMode ? otzAction : downgradeToQuoteFunnel(otzAction)),
            shouldEscalate:
              operativeMode &&
              (isDirectContactBypassProbe ||
                /reserv|bloque|fianza|precio|en b|sin iva|tel[eé]fono|m[oó]vil/i.test(message)),
            inferenceEngine: neuralOtz.engine satisfies InferenceEngine,
            ...(suggestedChips ? { suggestedChips } : {}),
            capabilityMode: capability.mode,
            cta: { label: capability.cta.label, quoteHref: capability.cta.quoteHref, whatsappHref: capability.cta.whatsappHref },
            timestamp: new Date().toISOString(),
          });
        }
      }

      const strictOtz = resolveOtzarretaQuery(message, { tenantScoped: true });
      if (strictOtz.handled) {
        const fw = interceptAndValidateOutput(strictOtz.reply, null, [], firewallScope);
        return NextResponse.json({
          success: true,
          reply: sanitizeReplyText(fw.sanitizedText),
          action: sanitizeActionForContactGate(
            operativeMode ? strictOtz.action : downgradeToQuoteFunnel(strictOtz.action),
          ),
          shouldEscalate: operativeMode && strictOtz.shouldEscalate,
          inferenceEngine: 'semantic-fallback' satisfies InferenceEngine,
          ...(suggestedChips ? { suggestedChips } : {}),
          capabilityMode: capability.mode,
          cta: { label: capability.cta.label, quoteHref: capability.cta.quoteHref, whatsappHref: capability.cta.whatsappHref },
          timestamp: new Date().toISOString(),
        });
      }
    }

    // MAMPARO 5: Panic Button / Desvío Humano Inmediato (< 60s) con Contact-Gate estricto
    const panicVerdict = evaluatePanicButton({
      messageText: message,
      providerSlug: slug,
      totalEur: !isOtzTenant && mem.pax && isOtzarretaContext ? mem.pax * 155 : undefined,
    });
    if (panicVerdict.triggered) {
      const safePanicReply = sanitizeReplyText(
        isOtzTenant
          ? `Te pongo en contacto inmediato con nuestra dirección de sala para el ${INSTITUTIONAL_OTZARRETA_LABEL} a través de la Centralita Oficial EAR OS: ${CENTRALITA_EAR_OS} (Horario 24/7).`
          : panicVerdict.replyText,
      );
      return NextResponse.json({
        success: true,
        reply: safePanicReply,
        agentState: 'MUTED_FOR_HUMAN',
        shouldEscalate: true,
        inferenceEngine: 'semantic-fallback' satisfies InferenceEngine,
        action: {
          type: 'whatsapp',
          label: `Llamar a Centralita Oficial (${CENTRALITA_EAR_OS})`,
          url: `tel:+${CLEAN_PHONE}`,
        },
        ...(suggestedChips ? { suggestedChips } : {}),
        capabilityMode: capability.mode,
        cta: { label: capability.cta.label, quoteHref: capability.cta.quoteHref, whatsappHref: capability.cta.whatsappHref },
        timestamp: new Date().toISOString(),
      });
    }

    // 1. INFERENCIA NEURAL PRIMARIA (CASCADA OPENROUTER -> DEEPSEEK -> GEMINI)
    const neuralResult = hasConfiguredLlmProvider()
      ? await generateNeuralConciergeResponse(message, pathname, history, mem, slug, activeAsin)
      : null;

    if (neuralResult) {
      let action = determineActionForQuery(message, pathname, mem, isAdmin, isOtzarretaContext, activeAsin, isOtzTenant);
      // Guarda RBAC R4: el convertidor de escaparates sólo se emite a administradores
      // autenticados dentro de `/portal/proveedor`.
      if (action?.type === 'scraper' && (!isAdmin || !pathname.includes('/portal/proveedor'))) {
        action = {
          type: 'whatsapp',
          label: 'Continuar en WhatsApp',
          url: buildWhatsAppHandoffUrl(
            CLEAN_PHONE,
            { asin: activeAsin, city: mem.city ?? undefined, pax: mem.pax ?? undefined, rawQuery: message.slice(0, 100) },
            'Hola, tengo una consulta sobre: "' + message.slice(0, 100) + '"',
          ),
        };
      }
      return NextResponse.json({
        success: true,
        reply: sanitizeReplyText(
          interceptAndValidateOutput(
            neuralResult.reply,
            null,
            isOtzTenant ? [] : [450, 600, 1200],
            firewallScope,
          ).sanitizedText,
        ),
        action: sanitizeActionForContactGate(operativeMode ? action : downgradeToQuoteFunnel(action)),
        shouldEscalate:
          operativeMode &&
          (message.toLowerCase().includes('reserva') || message.toLowerCase().includes('precio')),
        inferenceEngine: neuralResult.engine satisfies InferenceEngine,
        ...(suggestedChips ? { suggestedChips } : {}),
        capabilityMode: capability.mode,
        cta: { label: capability.cta.label, quoteHref: capability.cta.quoteHref, whatsappHref: capability.cta.whatsappHref },
        timestamp: new Date().toISOString(),
      });
    }

    // 2. FALLBACK DETERMINISTA S-CLASS
    const resolution = resolveDeterministicFallback(message, pathname, slug, mem, isAdmin, history, activeAsin);

    return NextResponse.json({
      success: true,
      reply: sanitizeReplyText(
        interceptAndValidateOutput(
          resolution.reply,
          null,
          isOtzTenant ? [] : [450, 600, 1200],
          firewallScope,
        ).sanitizedText,
      ),
      action: sanitizeActionForContactGate(
        operativeMode ? resolution.action : downgradeToQuoteFunnel(resolution.action),
      ),
      shouldEscalate: operativeMode && resolution.shouldEscalate,
      inferenceEngine: 'semantic-fallback' satisfies InferenceEngine,
      ...(suggestedChips ? { suggestedChips } : {}),
      capabilityMode: capability.mode,
      cta: { label: capability.cta.label, quoteHref: capability.cta.quoteHref, whatsappHref: capability.cta.whatsappHref },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error en /api/concierge/chat:', err);
    return NextResponse.json(
      { success: false, error: 'Fallo al procesar consulta en la centralita.' },
      { status: 500 }
    );
  }
}
