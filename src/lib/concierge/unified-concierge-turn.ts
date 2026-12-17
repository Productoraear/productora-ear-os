import {
  buildRomuDeterministicReply,
  buildRomuSystemPromptBlock,
  type RomuAnalysis,
  type RomuDeterministicOutput,
  type RomuHistoryTurn,
} from '@/lib/concierge/romu-sales-framework';
import {
  CONCIERGE_MAX_HISTORY_TURNS,
  sanitizeConciergePublicReply,
  validateConciergeDateInText,
} from '@/lib/concierge/concierge-block7-policy';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

export type UnifiedFunnelStage =
  | 'DISCOVERY'
  | 'PITCH_3_PILARES'
  | 'OBJECTION'
  | 'ISLANDS_CONSULT'
  | 'HANDOFF';

export interface UnifiedConciergeTurnInput {
  readonly message: string;
  readonly history: readonly RomuHistoryTurn[];
  readonly pathname: string;
  readonly isEzkertzaFicha?: boolean;
}

export interface UnifiedConciergeTurnResult {
  readonly dateValidationError: string | null;
  readonly analysis: RomuAnalysis;
  readonly stage: UnifiedFunnelStage;
  readonly deterministicOutput: RomuDeterministicOutput | null;
  readonly systemPromptBlock: string;
  readonly handoffToHuman: boolean;
  readonly sanitizePublicText: (rawText: string) => string;
}

const HUMAN_HANDOFF_INTENT_REGEX =
  /\b(pagar|pago|reservar\s+ya|bloquear\s+fecha|contratar\s+ya|hablar\s+con\s+(?:un\s+)?(?:humano|persona|alguien|edwin|centralita)|ll[aá]mame|tel[eé]fono|whatsapp\s+directo)\b/i;

/**
 * Orquestador único compartido entre Web (`/api/chat/concierge`, `/api/agents/chat`)
 * y WhatsApp (`/api/webhooks/whatsapp-concierge`).
 */
export function runUnifiedConciergeTurn(
  input: UnifiedConciergeTurnInput,
): UnifiedConciergeTurnResult {
  const dateCheck = validateConciergeDateInText(input.message);
  const { analysis, output } = buildRomuDeterministicReply({
    message: input.message,
    history: input.history,
    pathname: input.pathname,
  });

  const handoffToHuman =
    analysis.stage === 'ISLANDS_CONSULT' ||
    HUMAN_HANDOFF_INTENT_REGEX.test(input.message);

  let deterministicOutput = output;
  if (handoffToHuman && analysis.stage !== 'ISLANDS_CONSULT' && analysis.isEdwinRoute) {
    const cleanDigits = CENTRALITA_EAR_OS.replace(/\D/g, '');
    deterministicOutput = {
      reply: [
        'Perfecto, pasamos tu solicitud con nuestro equipo de contratación para confirmar agenda y emitir el enlace de bloqueo seguro (100 € deducibles).',
        `Atención directa en Centralita Oficial: ${CENTRALITA_EAR_OS}.`,
        'Si prefieres avanzar ya con el desglose cerrado, puedes abrir el configurador con Edwin preseleccionado.',
      ].join('\n'),
      suggestedAction: {
        label: `Hablar con Contratación (${CENTRALITA_EAR_OS})`,
        href: `https://wa.me/${cleanDigits}`,
      },
      prefillUrl: '/presupuesto?artista=edwin-agudelo',
      quickOptions: output?.quickOptions,
    };
  }

  const stage: UnifiedFunnelStage = handoffToHuman && analysis.stage !== 'ISLANDS_CONSULT'
    ? 'HANDOFF'
    : analysis.stage;

  const systemPromptBlock = buildRomuSystemPromptBlock({ analysis });

  const sanitizePublicText = (rawText: string): string =>
    sanitizeConciergePublicReply(rawText, {
      isEzkertzaFicha: Boolean(input.isEzkertzaFicha),
    });

  return {
    dateValidationError: dateCheck.valid ? null : dateCheck.reason,
    analysis,
    stage,
    deterministicOutput: deterministicOutput
      ? {
          ...deterministicOutput,
          reply: sanitizePublicText(deterministicOutput.reply),
        }
      : null,
    systemPromptBlock,
    handoffToHuman,
    sanitizePublicText,
  };
}

/* ── Memoria conversacional por teléfono WhatsApp (últimos 8 turnos + TTL) ─ */

interface WhatsAppThreadEntry {
  turns: RomuHistoryTurn[];
  updatedAt: number;
}

const WHATSAPP_THREAD_TTL_MS = 2 * 60 * 60 * 1000; // 2 horas
const globalForWaThreads = globalThis as typeof globalThis & {
  __earWaConciergeThreads?: Map<string, WhatsAppThreadEntry>;
};

const waThreads: Map<string, WhatsAppThreadEntry> =
  globalForWaThreads.__earWaConciergeThreads ?? new Map<string, WhatsAppThreadEntry>();
globalForWaThreads.__earWaConciergeThreads = waThreads;

function normalizeWaPhoneKey(from: string): string {
  const digits = from.replace(/\D/g, '');
  return digits.length > 0 ? digits : from.trim().toLowerCase();
}

export function getWhatsAppThreadHistory(from: string): RomuHistoryTurn[] {
  const key = normalizeWaPhoneKey(from);
  const entry = waThreads.get(key);
  if (!entry) return [];
  if (Date.now() - entry.updatedAt > WHATSAPP_THREAD_TTL_MS) {
    waThreads.delete(key);
    return [];
  }
  return entry.turns.slice(-CONCIERGE_MAX_HISTORY_TURNS);
}

export function appendWhatsAppThreadTurn(
  from: string,
  userMessage: string,
  assistantReply: string,
): RomuHistoryTurn[] {
  const key = normalizeWaPhoneKey(from);
  const current = getWhatsAppThreadHistory(key);
  const next: RomuHistoryTurn[] = [
    ...current,
    { role: 'user' as const, content: userMessage.slice(0, 1200) },
    { role: 'assistant' as const, content: assistantReply.slice(0, 1200) },
  ].slice(-CONCIERGE_MAX_HISTORY_TURNS);

  waThreads.set(key, { turns: next, updatedAt: Date.now() });
  return next;
}

export function clearWhatsAppThread(from: string): void {
  waThreads.delete(normalizeWaPhoneKey(from));
}
