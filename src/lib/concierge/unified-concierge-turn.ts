import { prisma } from '@/lib/prisma';
import { searchCampusAssets } from '@/lib/campus/campus-catalog';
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

  const campusContextBlock = buildCampusConciergeSnippet(input.message);
  const systemPromptBlock = [
    buildRomuSystemPromptBlock({ analysis }),
    campusContextBlock,
  ]
    .filter(Boolean)
    .join('\n\n');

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

const CONCIERGE_THREADS_SLUG = '__concierge_threads__';

export function buildCampusConciergeSnippet(message: string): string {
  const hits = searchCampusAssets(message, 2);
  if (hits.length === 0) return '';
  const summary = hits
    .map((hit) => `- ${hit.titulo}: ${hit.resumenEjecutivo} (Guía disponible en /blog#${hit.slug})`)
    .join('\n');
  return `[GUÍAS EDITORIALES CAMPUS DISPONIBLES]\n${summary}`;
}

/**
 * Persistencia compartida Web <-> WhatsApp en PostgreSQL (`ProviderProfileField`)
 * manteniendo la caché en RAM sincronizada para baja latencia.
 */
export async function loadPersistentConciergeThread(threadKey: string): Promise<RomuHistoryTurn[]> {
  const normalized = normalizeWaPhoneKey(threadKey);
  if (!normalized) return [];
  const inRam = getWhatsAppThreadHistory(normalized);
  try {
    const row = await prisma.providerProfileField.findUnique({
      where: {
        uniq_provider_field: {
          providerSlug: CONCIERGE_THREADS_SLUG,
          fieldKey: `thread:${normalized.slice(0, 80)}`,
        },
      },
      select: { valueText: true, updatedAt: true },
    });
    if (!row || !row.valueText) return inRam;
    if (Date.now() - row.updatedAt.getTime() > WHATSAPP_THREAD_TTL_MS) {
      return [];
    }
    const parsed: unknown = JSON.parse(row.valueText);
    if (!Array.isArray(parsed)) return inRam;
    const dbTurns: RomuHistoryTurn[] = parsed
      .filter((entry): entry is RomuHistoryTurn => {
        if (typeof entry !== 'object' || entry === null) return false;
        const candidate = entry as Record<string, unknown>;
        return (
          (candidate.role === 'user' || candidate.role === 'assistant') &&
          typeof candidate.content === 'string'
        );
      })
      .slice(-CONCIERGE_MAX_HISTORY_TURNS);
    if (dbTurns.length > inRam.length) {
      waThreads.set(normalized, { turns: dbTurns, updatedAt: row.updatedAt.getTime() });
      return dbTurns;
    }
    return inRam.length > 0 ? inRam : dbTurns;
  } catch {
    return inRam;
  }
}

export async function appendPersistentConciergeTurn(
  threadKey: string,
  userMessage: string,
  assistantReply: string,
): Promise<RomuHistoryTurn[]> {
  const normalized = normalizeWaPhoneKey(threadKey);
  if (!normalized) return [];
  const existing = await loadPersistentConciergeThread(normalized);
  const next: RomuHistoryTurn[] = [
    ...existing,
    { role: 'user' as const, content: userMessage.slice(0, 1200) },
    { role: 'assistant' as const, content: assistantReply.slice(0, 1200) },
  ].slice(-CONCIERGE_MAX_HISTORY_TURNS);

  waThreads.set(normalized, { turns: next, updatedAt: Date.now() });

  try {
    await prisma.providerProfileField.upsert({
      where: {
        uniq_provider_field: {
          providerSlug: CONCIERGE_THREADS_SLUG,
          fieldKey: `thread:${normalized.slice(0, 80)}`,
        },
      },
      create: {
        providerSlug: CONCIERGE_THREADS_SLUG,
        fieldKey: `thread:${normalized.slice(0, 80)}`,
        valueText: JSON.stringify(next),
        category: 'concierge',
        updatedBy: 'concierge-unified',
      },
      update: {
        valueText: JSON.stringify(next),
        updatedBy: 'concierge-unified',
      },
    });
  } catch {
    // No bloquea respuesta si PostgreSQL estuviera temporalmente degradado
  }

  return next;
}

export async function clearPersistentConciergeThread(threadKey: string): Promise<void> {
  const normalized = normalizeWaPhoneKey(threadKey);
  clearWhatsAppThread(normalized);
  if (!normalized) return;
  try {
    await prisma.providerProfileField.deleteMany({
      where: {
        providerSlug: CONCIERGE_THREADS_SLUG,
        fieldKey: `thread:${normalized.slice(0, 80)}`,
      },
    });
  } catch {
    // Silencioso si no existía o degradado
  }
}
