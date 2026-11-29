/**
 * ════════════════════════════════════════════════════════════════════════════
 * SOVEREIGN AGENTIC ORCHESTRATOR — MOTOR DE LOS 5 MAMPAROS AGÉNTICOS
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): Gobernanza de 5 Mamparos para erradicar
 * totalmente el bot genérico, garantizar cotizaciones al céntimo y blindar la
 * confianza comercial.
 *
 * Flujo de ejecución:
 *   1. MAMPARO 2: Memoria de sesión KV sin amnesia (extractParamsFromText).
 *   2. MAMPARO 5: Panic button y escalado humano inmediato (<60s).
 *   3. MAMPARO 1: Enrutador de herramientas deterministas (MCP).
 *   4. MAMPARO 4: Protocolo HITL al proveedor (el último 10%).
 *   5. MAMPARO 3: Cortafuegos determinista anti-alucinación antes de emitir.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  getStorefrontData,
  checkCalendarAvailability,
  calculateSovereignQuote,
  createProposalLockDraft,
  type StorefrontDataResult,
  type CalendarAvailabilityResult,
  type SovereignQuoteBreakdown,
  type ProposalLockDraftResult,
} from './sovereign-agentic-tools';
import {
  getOrCreateLeadSession,
  extractParamsFromText,
  updateLeadSession,
  generateSessionHandoffToken,
  type LeadSessionData,
} from './lead-session-memory';
import {
  interceptAndValidateOutput,
  type FirewallCheckResult,
} from './anti-hallucination-firewall';
import {
  evaluateHitlQualification,
  dispatchHitlNotificationToProvider,
  type HitlEvaluationResult,
} from './hitl-provider-dispatcher';
import {
  evaluatePanicButton,
  type PanicButtonVerdict,
} from './panic-button-router';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

export interface SovereignAgentRequest {
  readonly message: string;
  readonly sessionId?: string;
  readonly waRef?: string;
  readonly providerSlug?: string;
  readonly pathname?: string;
  readonly history?: readonly { role: 'user' | 'assistant'; content: string }[];
  readonly forceTool?: 'storefront' | 'availability' | 'quote' | 'lock_draft';
}

export interface SovereignAgentResponse {
  readonly replyText: string;
  readonly sessionId: string;
  readonly agentState: 'ACTIVE' | 'MUTED_FOR_HUMAN';
  readonly session: LeadSessionData;
  readonly handoffToken: string;
  readonly executedTools: {
    readonly storefront?: StorefrontDataResult;
    readonly availability?: CalendarAvailabilityResult;
    readonly quote?: SovereignQuoteBreakdown;
    readonly lockDraft?: ProposalLockDraftResult;
  };
  readonly hitl: HitlEvaluationResult | null;
  readonly panicButton: PanicButtonVerdict | null;
  readonly firewall: FirewallCheckResult;
}

export async function processSovereignAgentTurn(
  request: SovereignAgentRequest,
): Promise<SovereignAgentResponse> {
  const sessionId = request.sessionId || request.waRef || `session-${Date.now()}`;
  let providerSlug = request.providerSlug;

  // Si no viene slug explícito, deducir de pathname
  if (!providerSlug && request.pathname) {
    if (request.pathname.includes('otzarreta') || request.pathname.includes('ezkertza')) {
      providerSlug = 'otzarreta';
    } else if (request.pathname.includes('artistas') || request.pathname.includes('solista')) {
      providerSlug = 'edwin-agudelo';
    }
  }

  // 1. MAMPARO 2: Obtener y actualizar sesión KV
  const initialSession = getOrCreateLeadSession(sessionId, providerSlug);
  const { updatedSession } = extractParamsFromText(request.message, initialSession);
  let session = updatedSession;

  // Actualizar providerSlug si se detecta
  if (providerSlug && !session.providerSlug) {
    session = updateLeadSession(session.sessionId, { providerSlug });
  }

  const effectiveSlug = session.providerSlug || providerSlug || 'edwin-agudelo';

  // 2. MAMPARO 5: Evaluar Panic Button / Desvío Humano Inmediato
  const panicVerdict = evaluatePanicButton({
    messageText: request.message,
    providerSlug: effectiveSlug,
    totalEur: session.targetBudgetCents ? session.targetBudgetCents / 100 : undefined,
    clarificationCount: session.clarificationCount,
  });

  if (panicVerdict.triggered) {
    session = updateLeadSession(session.sessionId, {
      agentState: 'MUTED_FOR_HUMAN',
    });

    const handoffToken = generateSessionHandoffToken(session);
    return {
      replyText: panicVerdict.replyText,
      sessionId: session.sessionId,
      agentState: 'MUTED_FOR_HUMAN',
      session,
      handoffToken,
      executedTools: {},
      hitl: null,
      panicButton: panicVerdict,
      firewall: {
        passed: true,
        sanitizedText: panicVerdict.replyText,
        detectedAmounts: [],
        unauthorizedAmounts: [],
        correctedReason: null,
      },
    };
  }

  // 3. MAMPARO 1: Tool-Calling Determinista
  const executedTools: SovereignAgentResponse['executedTools'] = {};
  const lowerMsg = request.message.toLowerCase();

  // Herramienta A: get_storefront_data
  const shouldRunStorefront =
    request.forceTool === 'storefront' ||
    effectiveSlug.includes('otzarreta') ||
    lowerMsg.includes('carta') ||
    lowerMsg.includes('menu') ||
    lowerMsg.includes('menú') ||
    lowerMsg.includes('aforo') ||
    lowerMsg.includes('parking') ||
    lowerMsg.includes('horario') ||
    lowerMsg.includes('finca') ||
    lowerMsg.includes('derio');

  let storefrontData: StorefrontDataResult | undefined;
  if (shouldRunStorefront) {
    storefrontData = getStorefrontData(effectiveSlug);
    (executedTools as any).storefront = storefrontData;
  }

  // Herramienta B: check_calendar_availability
  let calendarData: CalendarAvailabilityResult | undefined;
  if (session.eventDate || request.forceTool === 'availability') {
    const dateToCheck = session.eventDate || new Date().toISOString().slice(0, 10);
    calendarData = await checkCalendarAvailability({
      date: dateToCheck,
      providerId: effectiveSlug,
    });
    (executedTools as any).availability = calendarData;
  }

  // Herramienta C: calculate_sovereign_quote
  let quoteData: SovereignQuoteBreakdown | undefined;
  const isMariachiQuery =
    lowerMsg.includes('mariachi') ||
    lowerMsg.includes('agrupacion') ||
    lowerMsg.includes('agrupación') ||
    lowerMsg.includes('13 musicos') ||
    lowerMsg.includes('13 músicos');

  const isSolistaQuery =
    effectiveSlug.includes('edwin') ||
    effectiveSlug.includes('solista') ||
    lowerMsg.includes('solista') ||
    lowerMsg.includes('tenor');

  const isBanqueteQuery =
    effectiveSlug.includes('otzarreta') ||
    lowerMsg.includes('boda') ||
    lowerMsg.includes('banquete') ||
    lowerMsg.includes('comensales') ||
    lowerMsg.includes('comunión');

  if (isMariachiQuery) {
    // Caso Mariachi Barcelona / Agrupación 13 músicos
    const isNochevieja = lowerMsg.includes('31') || lowerMsg.includes('nochevieja') || session.eventDate?.includes('12-31');
    const closed5500 = lowerMsg.includes('5500') || lowerMsg.includes('5.500');

    quoteData = calculateSovereignQuote({
      serviceType: 'agrupacion',
      pax: session.pax || 700,
      format: 'agrupacion',
      musicians: 13,
      soundRider: 'line_array',
      distanceKm: 620, // Barcelona desde Hub
      endHour: 4.5,
      eventDate: isNochevieja ? '2026-12-31' : session.eventDate || '2026-12-31',
      closedTotalCents: closed5500 ? 550_000 : undefined,
    });
    (executedTools as any).quote = quoteData;
  } else if (isSolistaQuery) {
    // Caso Solista Edwin Agudelo
    const isEstandar = lowerMsg.includes('550') || lowerMsg.includes('estandar') || lowerMsg.includes('estándar') || lowerMsg.includes('line array');
    const distanceKm = lowerMsg.includes('100') ? 100 : 0;

    quoteData = calculateSovereignQuote({
      serviceType: 'solista',
      format: 'solista',
      pax: session.pax || 120,
      distanceKm,
      closedTotalCents: isEstandar ? 550_00 : (lowerMsg.includes('350') ? 350_00 : undefined),
    });
    (executedTools as any).quote = quoteData;
  } else if (isBanqueteQuery && session.pax) {
    // Caso Banquete Otzarreta
    let menuPriceEur = 155;
    if (session.selectedMenu?.includes('145')) menuPriceEur = 145;
    else if (session.selectedMenu?.includes('165')) menuPriceEur = 165;
    else if (session.selectedMenu?.includes('185')) menuPriceEur = 185;

    quoteData = calculateSovereignQuote({
      serviceType: 'catering_banquete',
      pax: session.pax,
      menuPriceEur,
    });
    (executedTools as any).quote = quoteData;
  }

  // 4. MAMPARO 4: Protocolo HITL al proveedor si se alcanza el 90%
  let hitlResult: HitlEvaluationResult | null = null;
  const is90Pct = evaluateHitlQualification({
    eventDate: session.eventDate,
    menuOrFormat: session.selectedMenu || (isMariachiQuery ? 'Mariachi 13 Músicos' : isSolistaQuery ? 'Solista de Gala' : storefrontData?.menus[1]?.name || 'Menú Asador 155 €'),
    pax: session.pax,
    totalEur: quoteData?.totalEur,
    clientName: 'Cliente Soberano',
    providerSlug: effectiveSlug,
  });

  if (is90Pct && quoteData) {
    hitlResult = await dispatchHitlNotificationToProvider({
      clientName: 'Cliente Soberano',
      eventDate: session.eventDate!,
      pax: session.pax!,
      menuOrFormat: session.selectedMenu || 'Menú Asador 155 €',
      totalEur: quoteData.totalEur,
      providerSlug: effectiveSlug,
    });
    session = updateLeadSession(session.sessionId, {
      hitlStatus: 'PENDING',
    });
  }

  // 5. Construcción de respuesta formateada
  let replyRaw = '';

  if (effectiveSlug.includes('otzarreta')) {
    if (storefrontData) {
      const menusList = storefrontData.menus
        .map((m) => `  · **${m.name}** (${m.priceEur.toFixed(2).replace('.', ',')} € + 10% IVA): ${m.note}`)
        .join('\n');

      replyRaw =
        `🏛️ **Restaurante Otzarreta (Caserío Ezkertza Berria · Derio)**\n` +
        `Especialidad: ${storefrontData.culinarySpecialty}\n\n` +
        `📋 **Menús Oficiales 2026/2027 (Eduardo Martínez):**\n` +
        `${menusList}\n\n` +
        `👥 **Aforo homologado:** ${storefrontData.capacity.label}.\n` +
        `🚗 **Aparcamiento privado:** ${storefrontData.parkingSpaces} plazas cerradas garantizadas.\n`;

      if (quoteData) {
        replyRaw +=
          `\n💰 **Cotización estimada (${session.pax} comensales):**\n` +
          `  · Subtotal banquete: ${(quoteData.subtotalCents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2 })} €\n` +
          `  · IVA (10% restauración): ${(quoteData.vatTotalCents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2 })} €\n` +
          `  · Total: ${quoteData.totalEur.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €\n` +
          `  · Fianza de reserva (Price-Lock 72h): ${quoteData.depositEur.toFixed(2)} €\n`;
      }

      if (hitlResult?.isQualified90Pct) {
        replyRaw +=
          `\n🔔 *Tu propuesta ha sido remitida a Eduardo Martínez (Dirección de Sala). En cuanto valide la disponibilidad del caserío para el ${session.eventDate}, se activará tu fianza de 100,00 € en pantalla.*`;
      }
    }
  } else if (isMariachiQuery && quoteData) {
    replyRaw =
      `🎺 **Agrupación Mariachi de Gala (13 Músicos) — Nochevieja Barcelona**\n` +
      `  · Cobertura: Columna Line Array homologada Ley 37/2003 (<75 dB)\n` +
      `  · Logística: 620 km desde Hub Méntrida + pernocta técnica de equipo\n` +
      `  · Fecha: ${session.eventDate || '31-Dic'}\n` +
      `  · Presupuesto cerrado: ${quoteData.totalEur.toLocaleString('es-ES', { minimumFractionDigits: 2 })} € (todo incluido con IVA)\n` +
      `  · Fianza de reserva: ${quoteData.depositEur.toFixed(2)} € (Price-Lock 72h)\n` +
      `  · Split Soberano: 80% Artistas (${(quoteData.split.artistaCents / 100).toFixed(2)} €) / 10% EAR OS (${(quoteData.split.earOsCents / 100).toFixed(2)} €) / 10% VIMUME (${(quoteData.split.vimumeCents / 100).toFixed(2)} €).`;
  } else if (isSolistaQuery && quoteData) {
    replyRaw =
      `🎤 **Edwin Agudelo — Solista de Gala & Tenor Lírico (Paciente Cero e78903)**\n` +
      `  · Tarifa base suelo canónico: 350,00 €\n` +
      `  · Tarifa de catálogo estándar: 550,00 € (con 100 km exentos desde Hub Méntrida)\n` +
      `  · Equipamiento: Sonorización Bose F1 Line Array (12 W/pax) + Microfonía Shure Axient\n` +
      `  · Cotización aplicada: ${quoteData.totalEur.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €\n` +
      `  · Fianza de reserva: ${quoteData.depositEur.toFixed(2)} € (Price-Lock 72h).`;
  } else {
    replyRaw =
      `Bienvenido al Servicio de Conserjería Soberana EAR OS. ` +
      `Gestionamos reservas directas con menús oficiales y artistas homologados con fianza única de 100,00 €. ` +
      `Centralita 24/7: ${CENTRALITA_EAR_OS}.`;
  }

  // 6. MAMPARO 3: Cortafuegos anti-alucinación
  const firewall = interceptAndValidateOutput(replyRaw, quoteData);
  const handoffToken = generateSessionHandoffToken(session);

  return {
    replyText: firewall.sanitizedText,
    sessionId: session.sessionId,
    agentState: session.agentState,
    session,
    handoffToken,
    executedTools,
    hitl: hitlResult,
    panicButton: null,
    firewall,
  };
}
