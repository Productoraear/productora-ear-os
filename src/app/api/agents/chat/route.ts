import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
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
  TARIFA_BASE_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_KM_HOTEL,
  CENTRALITA_EAR_OS,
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



export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ChatRequestBody {
  message: string;
  sessionId?: string;
  waRef?: string;
  agent?: AgentId;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  pathname?: string;
  origin?: string;
  activeEntity?: {
    name?: string;
    type?: string;
    location?: string;
    price?: string;
  };
}

type ChatReplySource = 'deepseek' | 'gemini' | 'deterministic_fallback';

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
  const paxText = memorySlots.pax !== null ? ` para ${memorySlots.pax} invitados` : '';
  const dateText = explicitDate
    ? ` el ${explicitDate.formattedSpanish}`
    : memorySlots.dateLabel
      ? ` (${memorySlots.dateLabel})`
      : '';
  const intro =
    paxText || dateText
      ? `Para vuestra celebración${paxText}${dateText} en ${pageContext.name}:`
      : `En ${pageContext.name}:`;

  const asksMenus =
    /\b(men[uú]s?|carta|comida|cena|platos?|gastronom[ií]a|brasa|parrilla|precio|precios|coste|cel[ií]ac|vegan|alerg|intoleran|catering|banquete)\b/i.test(
      message,
    );
  const asksParking =
    /\b(p[aá]rking|aparcamiento|aparcar|coches?|acceso|ubicaci[oó]n|d[oó]nde|direcci[oó]n|direccion|llegar|aeropuerto|autob[uú]s|bus|ascensor|accesibil)\b/i.test(
      message,
    );
  const asksSpaces =
    /\b(aforo|capacidad|sal[oó]n|salones|jard[ií]n|jardines|carpa|ceremonia|terraza|mesas?|espacio|espacios|baile|m[uú]sica|exclusividad|ni[ñn]os|infantil)\b/i.test(
      message,
    );
  const asksAvailability =
    Boolean(explicitDate) ||
    /\b(disponibil|libre|fecha|reserv|bloqu|se[ñn]al|fianza|dep[oó]sito|visita|cita|prueba)\b/i.test(
      message,
    );

  if (asksMenus) {
    if (isEzkertza) {
      return (
        `${intro}\n\n` +
        `Contamos con cuatro propuestas de boda elaboradas en nuestra cocina de brasa al carbón de encina y sarmiento bajo la dirección de Eduardo Martínez: ` +
        `Menú Tradición (145 € + IVA), Menú Asador (155 € + IVA), Menú Ezkertza (165 € + IVA) y Menú Soberano (185 € + IVA), además de menús de grupo desde 40 €. ` +
        `Adaptamos opciones para celíacos, veganos o cualquier intolerancia sin suplemento.\n\n` +
        `Si lo deseas, concertamos una visita privada y prueba de menú a través de nuestra Conserjería (${CENTRALITA_EAR_OS}).`
      );
    }
    return (
      `${intro}\n\n` +
      `Los menús, tarifas y adaptaciones alimentarias se personalizan en visita privada y prueba de menú directamente con la dirección del recinto. ` +
      `Podemos coordinarlo hoy mismo desde nuestra Conserjería (${CENTRALITA_EAR_OS}).`
    );
  }

  if (asksParking) {
    if (isEzkertza) {
      return (
        `${intro}\n\n` +
        `Disponemos de parking privado cerrado y gratuito con más de 120 plazas dentro del propio recinto, con acceso cómodo para turismos y autobuses. ` +
        `Estamos en Santo Domingo Hiribidea, 13 (Derio, Bizkaia), a 8 minutos de Bilbao y 5 minutos del aeropuerto de Loiu, y el caserío cuenta con ascensor y accesos completamente adaptados para personas con movilidad reducida.\n\n` +
        `¿Quieres que revisemos la disponibilidad de tu fecha o concertemos una visita?`
      );
    }
    return (
      `${intro}\n\n` +
      `Los accesos, zonas de aparcamiento y detalles logísticos del recinto se confirman en la visita previa con nuestra Conserjería (${CENTRALITA_EAR_OS}).`
    );
  }

  if (asksSpaces) {
    if (isEzkertza) {
      return (
        `${intro}\n\n` +
        `Celebramos una única boda al día con exclusividad total. El salón acristalado climatizado acoge de 50 a 200 comensales, y junto con los jardines para ceremonia civil, la zona chill out y la carpa exterior climatizada llegamos hasta 350 comensales. ` +
        `También disponemos de parque infantil con columpios y planificador interactivo de mesas para organizar a vuestros invitados.\n\n` +
        `¿Te gustaría consultar los menús o comprobar disponibilidad para una fecha concreta?`
      );
    }
    return (
      `${intro}\n\n` +
      `El aforo por salón, las zonas exteriores y los horarios se confirman en visita privada junto con la dirección del espacio. ` +
      `Puedes coordinar la visita desde nuestra Conserjería (${CENTRALITA_EAR_OS}).`
    );
  }

  if (asksAvailability) {
    if (isEzkertza) {
      return (
        `${intro}\n\n` +
        `Verificamos la disponibilidad real en la agenda de Eduardo Martínez y, si encaja con vuestra fecha, concertamos una visita privada al caserío en Derio con prueba de menú. ` +
        `La exclusividad del día se reserva con una señal de ${DEPOSITO_STRIPE_EUR} €, 100% deducible de la liquidación final del banquete.\n\n` +
        `¿Quieres que te confirmemos disponibilidad ahora por nuestra Conserjería (${CENTRALITA_EAR_OS}) o prefieres conocer primero los menús y espacios?`
      );
    }
    return (
      `${intro}\n\n` +
      `Validamos la disponibilidad real con la dirección del recinto y bloqueamos la fecha con una señal de ${DEPOSITO_STRIPE_EUR} € (100% deducible). ` +
      `¿Quieres que lo confirmemos por nuestra Conserjería (${CENTRALITA_EAR_OS})?`
    );
  }

  if (isEzkertza) {
    return (
      `${intro}\n\n` +
      `Somos un caserío vasco con cocina de brasa al carbón de encina y sarmiento en Derio (a 8 min de Bilbao), con exclusividad de una boda al día, salón acristalado de 50 a 200 comensales (hasta 350 con jardines y carpa), más de 120 plazas de parking privado y menús de gala desde 145 € + IVA.\n\n` +
      `¿Qué te gustaría consultar primero: menús, espacios, parking o disponibilidad para tu fecha?`
    );
  }

  return (
    `${intro}\n\n` +
    `Coordinamos visita privada, propuesta gastronómica y disponibilidad real directamente con la dirección del recinto a través de nuestra Conserjería (${CENTRALITA_EAR_OS}). ` +
    `¿Qué fecha y número aproximado de invitados tenéis en mente?`
  );
}

const bus = createOmegaFleet();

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
  try {
    if (isKillSwitchActive()) {
      return NextResponse.json({
        reply: '⛔ El Kill-Switch de seguridad de EAR OS está ACTIVO (.antigravity/STOP). La flota de agentes se encuentra en pausa de emergencia.',
        agentUsed: 'omni-supervisor-daemon',
        traces: [],
        killSwitch: true,
      }, { status: 503 });
    }

    const rawBody: unknown = await req.json();
    const body: ChatRequestBody = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as ChatRequestBody;
    const { agent, activeEntity } = body;
    const pathname: string | undefined =
      typeof body.pathname === 'string' && body.pathname.trim().length > 0
        ? body.pathname.trim()
        : typeof body.origin === 'string' && body.origin.trim().length > 0
          ? body.origin.trim()
          : undefined;

    // Validación y saneado de la entrada (dato no confiable).
    const inputCheck = sanitizeUserInput(body.message);
    if (!inputCheck.ok) {
      return NextResponse.json({ error: inputCheck.reason }, { status: 400 });
    }
    const message: string = inputCheck.text;

    // 🧭 CONTEXTO DE PÁGINA (server-side, sin fetch): resuelve la entidad que el
    // cliente está viendo (ficha de recinto, artista o terminal de reserva) para
    // que el Concierge no niegue datos que SÍ están verificados en el SSOT.
    const pageContext: PageContext = resolvePageContext({ pathname, message });
    if (pageContext.kind === 'none' && typeof pathname === 'string' && pathname.length > 0) {
      // Telemetría de huecos de contexto (para ir poblando fichas sobre la marcha).
      console.warn('[CONCIERGE_CONTEXT_UNRESOLVED]', pathname);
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
    const history: ConversationTurn[] = sanitizeHistory(body.history);
    const leadSessionKey: string =
      typeof body.sessionId === 'string' && body.sessionId.trim().length > 0
        ? body.sessionId.trim().slice(0, 80)
        : typeof body.waRef === 'string' && body.waRef.trim().length > 0
          ? body.waRef.trim().slice(0, 80)
          : `web-${createHash('sha256').update(clientIp).digest('hex').slice(0, 16)}`;
    const explicitDate = parseExplicitDate(message);
    const sessionBefore = getOrCreateLeadSession(leadSessionKey);
    const extracted = extractParamsFromText(message, sessionBefore);
    const leadSession =
      explicitDate && !extracted.updatedSession.eventDate
        ? updateLeadSession(extracted.updatedSession.sessionId, {
            eventDate: explicitDate.dateIso,
          })
        : extracted.updatedSession;

    const baseSlots: ConsultationSlots = collectSlots(history, message);
    const memorySlots: ConsultationSlots = {
      ...baseSlots,
      eventType: baseSlots.eventType ?? mapLeadEventType(leadSession.eventType),
      pax: baseSlots.pax ?? leadSession.pax ?? null,
      city: baseSlots.city ?? leadSession.location ?? null,
      dateIso: baseSlots.dateIso ?? explicitDate?.dateIso ?? leadSession.eventDate ?? null,
      dateLabel: baseSlots.dateLabel ?? explicitDate?.formattedSpanish ?? leadSession.eventDate ?? null,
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

    // 🔌 HERRAMIENTAS DETERMINISTAS (patrón Supervisor).
    // El planificador propone qué motores consultar; el MOTOR devuelve la cifra
    // exacta y el modelo solo redacta. Si no hay LLM o no hay plan válido, esta
    // etapa no aporta nada y el turno sigue su curso determinista de siempre.
    let toolExecution: ToolExecution | null = null;
    let plannedTools: readonly string[] = [];
    if (isDeepSeekConfigured()) {
      try {
        const plannerRes = await runDeepSeekChat({
          model: 'deepseek-chat',
          prompt: buildPlannerPrompt(message, buildPageContextBlock(pageContext)),
          temperature: 0,
          json: true,
        });
        if (plannerRes.available) {
          const plan = parseToolPlan(plannerRes.content);
          if (plan.length > 0) {
            toolExecution = await executeToolPlan(plan);
            plannedTools = plan.map((call) => call.name);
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
    //    Orden de precedencia: mensaje actual -> memoria del hilo -> heurística.
    const kmMatch: RegExpMatchArray | null = message.match(/(\d+)\s*(km|kilometros|kilómetros)/i);
    const resolvedCity = resolveCityDistance(lower);

    let detectedCity: string;
    if (resolvedCity) {
      detectedCity = resolvedCity.city;
    } else if (pageContext.municipality !== null) {
      detectedCity = pageContext.municipality;
    } else if (memorySlots.city) {
      detectedCity = memorySlots.city;
    } else if (lower.includes('toledo')) {
      detectedCity = 'Toledo';
    } else {
      detectedCity = 'Méntrida';
    }

    // `null` = desplazamiento NO confirmado (fuera de la matriz del Hub).
    // Jamás se inventa un kilometraje: ni 0 km ni los 58 km por defecto.
    let distanceKm: number | null;
    if (kmMatch) {
      distanceKm = Number(kmMatch[1]);
    } else if (resolvedCity) {
      distanceKm = resolvedCity.distanceKm;
    } else if (pageContext.distanceKmFromHub !== null) {
      distanceKm = pageContext.distanceKmFromHub;
    } else if (memorySlots.distanceKm !== null) {
      // Provenance: la localidad viene de un turno anterior y así consta en el
      // bloque de memoria del prompt (ciudad + km), de modo que el modelo puede
      // recalcular si el cliente corrige el destino.
      distanceKm = memorySlots.distanceKm;
    } else if (lower.includes('toledo')) {
      distanceKm = TOLEDO_DISTANCE_KM;
    } else if (pageContext.kind === 'venue') {
      distanceKm = null;
    } else if (isFincaContext) {
      distanceKm = FINCA_DISTANCE_KM;
    } else {
      distanceKm = DEFAULT_DISTANCE_KM;
    }

    // 2. Detección de Hora de Fin / Madrugada (mensaje actual -> memoria -> 2:00)
    const hourMatch: RegExpMatchArray | null = message.match(/(\d{1,2})(?::\d{2})?\s*(am|a\.m\.|h|horas)?\b/i);
    const atMatch: RegExpMatchArray | null = message.match(/(?:a las|hasta las|terminando a las)\s*(\d{1,2})/i);
    const explicitHour: number | null = atMatch
      ? Number(atMatch[1])
      : hourMatch && /:\d{2}|am|h/i.test(hourMatch[0])
        ? Number(hourMatch[1])
        : null;
    const boundedHour: number | null =
      explicitHour !== null && Number.isInteger(explicitHour) && explicitHour >= 0 && explicitHour <= 23
        ? explicitHour
        : null;
    const endHour: number = boundedHour ?? memorySlots.endHour ?? 2;

    // 3. Consulta de Disponibilidad Real (Fechas Explícitas vs Próximo Domingo)
    let nextDate: NextAvailableDateResult | null = null;

    if (explicitDate) {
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
      if (nextDateKeywords.some((k) => lower.includes(k))) {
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

    // 4. Cotización SSOT Logística y Tarifas (SOLO para música/solista, jamás cuando
    //    el cliente pregunta por fincas, restaurantes, menús o rechaza al solista).
    let calculatedQuote: QuoteBreakdown | null = null;
    let calculatedSplit: SplitBreakdown | null = null;
    const rejectsSoloist: boolean =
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

    const quoteKeywords: readonly string[] = ['km', 'distancia', 'toledo', 'precio', 'cotiz', 'tarifa', 'cuanto', 'cuánto', 'cuesta', 'costar', 'coste', 'presupuesto', 'serenata', 'solista', 'bolo', 'actuaci', 'sonido', 'equipo'];
    const shouldQuoteSoloist: boolean =
      !rejectsSoloist &&
      (asksExplicitlyForMusic ||
        (!isVenueOrProviderQuery &&
          (quoteKeywords.some((k: string) => lower.includes(k)) ||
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

    // Generar enlaces de acción para el Paciente Cero
    const bookingDateParam: string = nextDate
      ? nextDate.dateIso
      : memorySlots.dateIso ?? new Date().toISOString().slice(0, 10);
    const bookingTotalParam: number = calculatedQuote ? calculatedQuote.total : TARIFA_BASE_SOLISTA_EUR;
    // Sin kilometraje confirmado no se inventa un `km` en el enlace de reserva.
    const kmParam: string = distanceKm === null ? '' : `&km=${distanceKm}`;
    const stripeBookingUrl = `/reservar/solista?date=${bookingDateParam}${kmParam}&city=${encodeURIComponent(detectedCity)}&total=${bookingTotalParam}&deposit=${DEPOSITO_STRIPE_EUR}`;
    const waText = `Hola Edwin, deseo bloquear la fecha para el ${nextDate ? nextDate.formattedSpanish : memorySlots.dateLabel ?? 'evento'} en ${detectedCity} (presupuesto estimado: ${bookingTotalParam} € con depósito deducible de ${DEPOSITO_STRIPE_EUR} €).`;
    const waUrl = `https://wa.me/34693693048?text=${encodeURIComponent(waText)}`;

    // ── ANTI-SESGO DEL ROSTER (P0) ────────────────────────────────────────────
    // En la ficha de un proveedor de terceros o recinto (p. ej. Otzarreta) NO se vende
    // la serenata del solista: el CTA y el mensaje de WhatsApp se anclan a la entidad
    // REAL que el cliente está mirando.
    const isDedicatedEntity: boolean = pageContext.kind === 'provider' || pageContext.kind === 'venue';
    const providerQuoteUrl: string =
      isDedicatedEntity && pageContext.name.trim().length > 0
        ? `/checkout/presupuesto?venue=${encodeURIComponent(pageContext.name)}`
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
      : await groundWithWebSearch({ need: groundingNeed });

    const multiVaultRagBlock: string =
      pageContext.kind === 'venue' || (typeof pathname === 'string' && pathname.includes('ezkertza'))
        ? assembleMultiVaultRAGContext(message, typeof pathname === 'string' ? pathname : '/ezkertza-berria')
        : '';
    const systemPrompt: string = buildHardenedSystemPrompt({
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
        ? 'Confirmar la fecha de la boda y el número de invitados para el recinto.'
        : consultation.nextQuestion,
      turnCount: history.length,
      objectionLabel: consultation.objection ? OBJECTION_LABEL[consultation.objection] : '',
      webGrounding: grounding?.block ?? '',
      pageContextBlock: buildPageContextBlock(pageContext) + multiVaultRagBlock,
      // Hechos deterministas de los motores (si el planificador los invocó).
      toolFactsBlock: toolExecution?.promptBlock ?? '',
      // Anclaje tipado de la entidad en pantalla (anti-sesgo del roster).
      pageEntityKind: pageContext.kind,
      pageEntityName: pageContext.name,
      pageEntityCategory: pageContext.category,
    });

    const untrustedMessage: string = wrapUntrustedMessage(message);

    // Nivel 1: DeepSeek Cloud (Máxima inteligencia analítica y comprensión semántica del español)
    if (isDeepSeekConfigured()) {
      try {
        const dsRes = await runDeepSeekChat({
          model: 'deepseek-chat',
          system: systemPrompt,
          prompt: untrustedMessage,
          history,
          temperature: 0.3,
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
    } else {
      providerFailures.push('deepseek_unconfigured');
    }

    // Nivel 2: Google Gemini Flash si DeepSeek no responde o no tiene clave
    if (!aiReply && geminiKey && geminiKey.length > 10) {
      try {
        const genAI = new GoogleGenerativeAI(geminiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-flash-latest' });

        // Gemini usa roles 'user' | 'model': el system prompt viaja como primer turno
        // y el historial real del hilo se reconstruye para no perder el contexto.
        const geminiHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
          { role: 'user', parts: [{ text: systemPrompt }] },
          { role: 'model', parts: [{ text: 'Entendido. Aplico la doctrina consultiva de EAR OS y la memoria del hilo al pie de la letra.' }] },
        ];
        for (const turn of history) {
          geminiHistory.push({
            role: turn.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: turn.content }],
          });
        }

        const chat = model.startChat({ history: geminiHistory });
        const result = await chat.sendMessage(untrustedMessage);
        const geminiText = result.response.text().trim();
        if (geminiText.length > 0) {
          aiReply = geminiText;
          replySource = 'gemini';
        } else {
          providerFailures.push('gemini_empty');
        }
      } catch (geminiErr: unknown) {
        providerFailures.push('gemini_error');
        console.warn('⚠️ [OMNI_CHAT_GEMINI_FALLBACK]:', geminiErr);
      }
    } else if (!aiReply) {
      providerFailures.push('gemini_unconfigured');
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
        const highlights: string = pageContext.facts.slice(0, 3).join('\n\n');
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
      } else if (explicitDate) {
        aiReply = `Para el **${explicitDate.formattedSpanish}**, compruebo la agenda real de **Edwin Agudelo** antes de afirmar disponibilidad: el bloqueo definitivo se hace con el depósito de ${DEPOSITO_STRIPE_EUR} € (100% deducible).\n\n` +
          `¿Para qué localidad y horario sería el evento? Indícamelo y te calculo el presupuesto con el desplazamiento exacto.\n\n` +
          `[💬 Consultar por WhatsApp Oficial (+34 693 693 048) ➔](${waUrl})`;
      } else if (calculatedQuote) {
        const cleanTotal = calculatedQuote.total % 1 === 0 ? calculatedQuote.total : calculatedQuote.total.toFixed(2);
        const cleanBase = calculatedQuote.base % 1 === 0 ? calculatedQuote.base : calculatedQuote.base.toFixed(2);
        const cleanLogistica = calculatedQuote.logistica % 1 === 0 ? calculatedQuote.logistica : calculatedQuote.logistica.toFixed(2);
        const cleanHotel = calculatedQuote.hotel % 1 === 0 ? calculatedQuote.hotel : calculatedQuote.hotel.toFixed(2);

        aiReply = `La serenata como solista de **Edwin Agudelo** en **${detectedCity}** tiene un coste total de **${cleanTotal} €**:\n\n` +
          `• Tarifa base solista: **${cleanBase} €**\n` +
          `• Desplazamiento (${distanceKm} km desde Hub Méntrida): **${cleanLogistica} €**\n` +
          (calculatedQuote.hotel > 0 ? `• Suplemento hotel/nocturnidad: **${cleanHotel} €** (por finalizar de madrugada o superar ${LOGISTICA_KM_HOTEL} km).\n\n` : '\n') +
          (calculatedSplit && (lower.includes('reparto') || lower.includes('donacion') || lower.includes('donación') || lower.includes('obra social'))
            ? `• Destino transparente del presupuesto: Artista **${calculatedSplit.artista.toFixed(2)} €** · Producción y plataforma **${calculatedSplit.earOs.toFixed(2)} €** · Obra social musical **${calculatedSplit.vimume.toFixed(2)} €**\n\n`
            : '') +
          (nextDate ? `La fecha libre más próxima en el calendario es el **${nextDate.formattedSpanish}** a las **${endHour}:00**.\n\n` : '') +
          `Puedes bloquear la fecha ahora mismo con el depósito de ${DEPOSITO_STRIPE_EUR} € (100% deducible del total):\n\n` +
          `[🔒 Bloquear Fecha (${cleanTotal} €) con Depósito de ${DEPOSITO_STRIPE_EUR} € ➔](${stripeBookingUrl})\n\n` +
          `[💬 Confirmar por WhatsApp (+34 693 693 048) ➔](${waUrl})`;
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

    const safeReply: string = sanitizeAiOutput(aiReply);

    // Escalado humano fail-closed conectado al deslizador 5%-90% + registro n8n.
    const { config: automationCfg } = await getConsolidatedAutomationConfig();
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
      updateLeadSession(leadSession.sessionId, { hitlStatus: 'PENDING' });
      const escalationPayload = {
        leadId: leadSession.sessionId,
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
      void dispatchToN8n('call-center-intake', escalationPayload).catch(() => {});
      void dispatchToN8n('autonomous-escalation', escalationPayload).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      reply: safeReply,
      source: replySource,
      fallbackReason,
      sessionId: leadSession.sessionId,
      agentUsed: agent || (traces.length > 0 ? traces[0].message.to : 'omni-supervisor-daemon'),
      traces,
      killSwitch: false,
      timestamp: new Date().toISOString(),
      // 🧠 Estado del hilo para que el cliente lo persista y lo reenvíe en el
      // siguiente turno (memoria real entre sesiones vía localStorage).
      consultation,
      leadSessionSummary: {
        sessionId: leadSession.sessionId,
        location: leadSession.location,
        eventDate: leadSession.eventDate,
        pax: leadSession.pax,
        turnsCount: leadSession.turnsCount,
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
