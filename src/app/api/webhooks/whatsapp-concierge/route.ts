/**
 * ════════════════════════════════════════════════════════════════════════════
 * ENDPOINT DE WEBHOOK WHATSAPP CONCIERGE (W55_T02 · 2026-11-11)
 * ════════════════════════════════════════════════════════════════════════════
 * GET  · handshake hub.mode / hub.verify_token
 * POST · mensajes de texto y clics de botón con desglose determinista
 *
 * La lógica vive en `@/lib/whatsapp/whatsapp-concierge` (motor puro, testable).
 * Ver `src/lib/whatsapp/whatsapp-concierge.ts` para el contrato completo.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { NextResponse } from 'next/server';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  appendPersistentConciergeTurn,
  clearPersistentConciergeThread,
  loadPersistentConciergeThread,
  runUnifiedConciergeTurn,
} from '@/lib/concierge/unified-concierge-turn';

import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
  acknowledgeAndPersistB2bLine,
  assertContractIssuable,
  failoverAndPersistB2bLine,
  findB2bLineByAckCodeOrOrder,
} from '@/lib/booking/b2b-orchestration';
import { dispatchToN8n } from '@/lib/services/n8n-dispatcher';
import {
  loadDefaultFichas,
  parseInboundEvent,
  parseProviderAckCommand,
  planConciergeReply,
  resolveMcpEndpointUrl,
  verifyWebhookSignature,
  verifyWebhookSubscription,
  type ConciergePlan,
} from '@/lib/whatsapp/whatsapp-concierge';
import {
  resolveAssistantCapabilitiesForRequest,
  type ResolvedAssistantTier,
} from '@/lib/assistant/capability-policy-server';
import type { AssistantCapabilityContract } from '@/lib/assistant/capability-policy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Techo de cuerpo aceptado. Un mensaje de WhatsApp no llega ni a 100 KB. */
export const MAX_BODY_BYTES: number = 64 * 1024;

const NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store, must-revalidate',
  'X-Robots-Tag': 'noindex',
};

/** Presupuesto del despacho a n8n: si tarda más, la DLQ cubre el fallo. */
const DISPATCH_BUDGET_MS: number = 6_000;

function json(body: Record<string, unknown>, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * Sobre de honestidad obligatorio en toda respuesta (AF-1). `probed:true`
 * porque la ruta se ha ejecutado de verdad; el motivo viaja en `detail`.
 */
function result(status: number, ok: boolean, detail: string, extra: Record<string, unknown>): NextResponse {
  return json(
    {
      ok,
      probed: true,
      source: 'live',
      mode: 'REAL',
      checkedAt: new Date().toISOString(),
      detail,
      ...extra,
    },
    status,
  );
}

/** Compara en tiempo constante sin filtrar longitudes (SEC-1). */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff: number = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Origen público del despliegue: cero host cableado (SEC-3). */
export function resolvePublicOrigin(request: Request): string {
  const configured: string | undefined = process.env.NEXT_PUBLIC_SITE_URL ?? process.env.NEXT_PUBLIC_BASE_URL;
  if (typeof configured === 'string' && configured.startsWith('http')) {
    return configured.replace(/\/+$/, '');
  }
  const url: URL = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

/**
 * GET · handshake de suscripción de Meta.
 * Devuelve el `challenge` en texto plano SÓLO si el token coincide.
 */
export function GET(request: Request): NextResponse {
  const url: URL = new URL(request.url);
  if (!url.searchParams.has('hub.mode') && !url.searchParams.has('hub.verify_token')) {
    return json(
      {
        ok: true,
        endpoint: 'whatsapp-concierge',
        configured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
      },
      200,
    );
  }
  const verdict = verifyWebhookSubscription(url.searchParams, process.env);

  if (!verdict.ok) {
    return result(verdict.status, false, verdict.reason, {
      endpoint: 'whatsapp-concierge',
      operation: 'verify',
    });
  }

  return new NextResponse(verdict.challenge, {
    status: 200,
    headers: { ...NO_STORE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

/** Resultado del despacho a n8n, ya normalizado (nunca indefinido). */
interface DispatchOutcome {
  readonly delivered: boolean;
  readonly lastError: string | null;
}

/**
 * Entrega el turno al workflow de n8n con presupuesto de tiempo. Si n8n no
 * contesta a tiempo, el evento sigue su curso en la DLQ del dispatcher: el
 * cliente ve que no se ha entregado, no una mentira verde (AF-5).
 */
async function deliverToN8n(payload: Record<string, unknown>): Promise<DispatchOutcome> {
  const timeout: Promise<DispatchOutcome> = new Promise((resolve) =>
    setTimeout(() => resolve({ delivered: false, lastError: 'DISPATCH_BUDGET_EXCEEDED' }), DISPATCH_BUDGET_MS),
  );
  const outcome = await Promise.race([dispatchToN8n('call-center-intake', payload), timeout]);
  return { delivered: outcome.delivered, lastError: outcome.lastError };
}

/**
 * POST · recepción de eventos.
 *
 * Dos orígenes legítimos:
 *   A) Meta directo  → firma HMAC obligatoria sobre el cuerpo crudo.
 *   B) n8n (lanzador)→ `Authorization: Bearer <WHATSAPP_WEBHOOK_TOKEN>`.
 * Sin ninguna de las dos credenciales la ruta responde 401/403 y no procesa.
 */
const DirectWhatsAppPayloadSchema = z.object({
  message: z.string().trim().min(1).max(2000).optional(),
  text: z.string().trim().min(1).max(2000).optional(),
  from: z.string().trim().min(3).max(64),
  artistSlug: z.string().trim().max(120).optional(),
  fichaSlug: z.string().trim().max(120).optional(),
  resetThread: z.boolean().optional(),
  pathname: z.string().trim().max(240).optional(),
});

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const rawBody: string = await request.text().catch((): string => '');

  if (rawBody.length === 0) {
    return result(400, false, 'cuerpo vacío.', { endpoint: 'whatsapp-concierge', traceId });
  }
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return result(413, false, 'cuerpo por encima del techo de 64 KB.', { endpoint: 'whatsapp-concierge', traceId });
  }

  const contentType: string | null = request.headers.get('content-type');
  if (contentType === null || !contentType.toLowerCase().includes('application/json')) {
    return result(415, false, 'Content-Type distinto de application/json.', {
      endpoint: 'whatsapp-concierge',
      traceId,
    });
  }

  const signature: string | null = request.headers.get('x-hub-signature-256');
  const bearer: string | null = request.headers.get('authorization');
  const launcherToken: string | undefined = process.env.WHATSAPP_WEBHOOK_TOKEN;

  let authenticatedBy: 'meta-signature' | 'n8n-bearer' | 'admin-session' | null = null;

  if (signature !== null) {
    const verdict = verifyWebhookSignature(rawBody, signature, process.env);
    if (!verdict.ok) {
      return result(verdict.status, false, verdict.reason, {
        endpoint: 'whatsapp-concierge',
        gate: 'signature',
        traceId,
      });
    }
    authenticatedBy = 'meta-signature';
  } else if (
    bearer !== null &&
    bearer.startsWith('Bearer ') &&
    typeof launcherToken === 'string' &&
    launcherToken.length >= 16 &&
    safeEqual(bearer.slice('Bearer '.length), launcherToken)
  ) {
    authenticatedBy = 'n8n-bearer';
  } else {
    const adminCheck = await requireAdmin(request);
    if (adminCheck.ok) {
      authenticatedBy = 'admin-session';
    } else {
      return result(
        401,
        false,
        'sin firma X-Hub-Signature-256, token de lanzador ni sesión administrativa válida.',
        { endpoint: 'whatsapp-concierge', gate: 'origin', traceId },
      );
    }
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody) as unknown;
  } catch {
    return result(400, false, 'JSON ilegible.', { endpoint: 'whatsapp-concierge', traceId });
  }

  const directParsed = DirectWhatsAppPayloadSchema.safeParse(payload);
  const directText = directParsed.success
    ? (directParsed.data.message ?? directParsed.data.text ?? '').trim()
    : '';
  const isDirectSimulator = directParsed.success && directText.length > 0;

  if (isDirectSimulator && directParsed.data.resetThread) {
    await clearPersistentConciergeThread(directParsed.data.from);
  }

  const parsed = isDirectSimulator
    ? null
    : parseInboundEvent(payload, process.env.WHATSAPP_WA_REF_SECRET);

  if (!isDirectSimulator && parsed && !parsed.ok) {
    // 200 para que Meta no reintente un evento que jamás vamos a entender.
    return result(200, true, `evento ignorado: ${parsed.reason}`, {
      endpoint: 'whatsapp-concierge',
      ignored: true,
      delivered: false,
      deadLettered: false,
      authenticatedBy,
      traceId,
    });
  }

  const now: number = Date.now();
  const inboundEvent = parsed && parsed.ok ? parsed.event : null;

  if (isDirectSimulator && directParsed.success) {
    const fromPhone = directParsed.data.from;
    const artistSlug = (directParsed.data.artistSlug || 'edwin-agudelo').toLowerCase();
    const targetPathname =
      directParsed.data.pathname ||
      (artistSlug === 'edwin-agudelo' ? '/artistas/edwin-agudelo' : `/proveedores/${artistSlug}`);
    const threadHistory = await loadPersistentConciergeThread(fromPhone);
    const unified = runUnifiedConciergeTurn({
      message: directText,
      history: threadHistory,
      pathname: targetPathname,
    });

    if (unified.dateValidationError) {
      return result(400, false, unified.dateValidationError, {
        endpoint: 'whatsapp-concierge',
        errorCode: 'INVALID_EVENT_DATE',
        replyText: unified.dateValidationError,
        stage: unified.stage,
        handoffToHuman: false,
        authenticatedBy,
        traceId,
      });
    }

    const replyText =
      unified.deterministicOutput?.reply ??
      unified.sanitizePublicText(
        `Perfecto, tomo nota de tu consulta sobre ${artistSlug}. Dinos provincia, fecha y número de invitados para concretar disponibilidad.`,
      );
    const updatedTurns = await appendPersistentConciergeTurn(fromPhone, directText, replyText);

    return result(200, true, 'turno conversacional unificado procesado.', {
      endpoint: 'whatsapp-concierge',
      authenticatedBy,
      traceId,
      stage: unified.stage,
      replyText,
      prefillUrl: unified.deterministicOutput?.prefillUrl ?? '/presupuesto?artista=edwin-agudelo',
      handoffToHuman: unified.handoffToHuman,
      historyTurns: updatedTurns.length,
      delivered: false,
      deadLettered: false,
    });
  }

  if (!inboundEvent) {
    return result(400, false, 'payload de WhatsApp sin mensaje utilizable.', {
      endpoint: 'whatsapp-concierge',
      errorCode: 'INVALID_PAYLOAD',
      traceId,
    });
  }

  const ackCmd = parseProviderAckCommand(inboundEvent.text);

  if (ackCmd !== null) {
      const matched = await findB2bLineByAckCodeOrOrder({
      ackCode: ackCmd.ackCode,
      waRef: inboundEvent.waRef,
      action: ackCmd.action,
    });

    if (matched && matched.order.id) {
      const orderId = matched.order.id;
      const lineId = matched.line.id;

      if (ackCmd.action === 'ACCEPT') {
        let updatedOrder: Awaited<ReturnType<typeof acknowledgeAndPersistB2bLine>> = null;
        try {
          updatedOrder = await acknowledgeAndPersistB2bLine({
            orderId,
            lineId,
            channel: 'WHATSAPP',
            command: inboundEvent.text,
          });
        } catch (ackErr) {
          const errMsg = ackErr instanceof Error ? ackErr.message : 'ACK_REJECTED';
          const locked = errMsg.includes('B2B_ORDER_LOCKED');
          const reason = locked ? 'ORDER_LOCKED' : 'ACK_REJECTED';
          const rejectReplyText = locked
            ? `El expediente ${orderId} ya se encuentra liquidado o emitido y no admite nuevos acuses. Centralita: ${CENTRALITA_EAR_OS}.`
            : `No se pudo procesar el acuse para ${lineId} (${orderId}): ${errMsg}. Centralita: ${CENTRALITA_EAR_OS}.`;
          const rejectSha = createHash('sha256').update(rejectReplyText, 'utf8').digest('hex');

          const dispatch: DispatchOutcome = await deliverToN8n({
            channel: 'whatsapp',
            leadId: inboundEvent.waRef,
            intent: 'b2b_provider_ack_rejected',
            orderId,
            lineId,
            reason,
            replyText: rejectReplyText,
            messageId: inboundEvent.messageId,
            createsStripeSession: false,
            timestamp: new Date(now).toISOString(),
          });

          return result(200, true, 'acuse rechazado por bloqueo de estado del expediente.', {
            endpoint: 'whatsapp-concierge',
            authenticatedBy,
            ackProcessed: false,
            reason,
            action: 'ACCEPT',
            orderId,
            lineId,
            allConfirmed: false,
            switchedProviderId: null,
            delivered: dispatch.delivered,
            deadLettered: !dispatch.delivered,
            lastError: dispatch.lastError,
            waRef: inboundEvent.waRef,
            messageId: inboundEvent.messageId,
            createsStripeSession: false,
            replyText: rejectReplyText,
            evidenceSha256: rejectSha,
          });
        }
        let allConfirmed = false;
        if (updatedOrder) {
          try {
            assertContractIssuable(updatedOrder);
            allConfirmed = true;
          } catch {
            allConfirmed = false;
          }
        }
        const replyText = allConfirmed
          ? `Acuse OK registrado para partida ${lineId} (${orderId}). Todas las partidas confirmadas; contrato y fianza habilitados. Centralita: ${CENTRALITA_EAR_OS}.`
          : `Acuse OK registrado para partida ${lineId} (${orderId}). Esperando confirmacion del resto de proveedores. Centralita: ${CENTRALITA_EAR_OS}.`;
        const evidenceSha256 = createHash('sha256').update(replyText, 'utf8').digest('hex');

        const dispatch: DispatchOutcome = await deliverToN8n({
          channel: 'whatsapp',
          leadId: inboundEvent.waRef,
          intent: 'b2b_provider_ack_ok',
          orderId,
          lineId,
          allConfirmed,
          replyText,
          messageId: inboundEvent.messageId,
          createsStripeSession: false,
          timestamp: new Date(now).toISOString(),
        });

        return result(200, true, 'acuse OK de proveedor procesado en 2PC.', {
          endpoint: 'whatsapp-concierge',
          authenticatedBy,
          ackProcessed: true,
          action: 'ACCEPT',
          orderId,
          lineId,
          allConfirmed,
          switchedProviderId: null,
          delivered: dispatch.delivered,
          deadLettered: !dispatch.delivered,
          lastError: dispatch.lastError,
          waRef: inboundEvent.waRef,
          messageId: inboundEvent.messageId,
          createsStripeSession: false,
          replyText,
          evidenceSha256,
        });
      }

      const failover = await failoverAndPersistB2bLine({
        orderId,
        lineId,
        reason: 'RECHAZO',
        actor: 'WHATSAPP',
      });

      const replyText = failover.switched
        ? `Rechazo registrado en ${lineId} (${orderId}). Buy Box conmutado automaticamente al proveedor ${failover.newProviderId}. Centralita: ${CENTRALITA_EAR_OS}.`
        : `Rechazo recibido en ${lineId} (${orderId}). Estado: ${failover.reason}. Centralita: ${CENTRALITA_EAR_OS}.`;
      const evidenceSha256 = createHash('sha256').update(replyText, 'utf8').digest('hex');

      const dispatch: DispatchOutcome = await deliverToN8n({
        channel: 'whatsapp',
        leadId: inboundEvent.waRef,
        intent: 'b2b_provider_rechazo_buybox',
        orderId,
        lineId,
        previousProviderId: failover.previousProviderId,
        switchedProviderId: failover.newProviderId,
        replyText,
        messageId: inboundEvent.messageId,
        createsStripeSession: false,
        timestamp: new Date(now).toISOString(),
      });

      return result(200, true, 'rechazo procesado con conmutacion Buy Box.', {
        endpoint: 'whatsapp-concierge',
        authenticatedBy,
        ackProcessed: true,
        action: 'REJECT',
        orderId,
        lineId,
        allConfirmed: false,
        switched: failover.switched,
        switchedProviderId: failover.newProviderId,
        delivered: dispatch.delivered,
        deadLettered: !dispatch.delivered,
        lastError: dispatch.lastError,
        waRef: inboundEvent.waRef,
        messageId: inboundEvent.messageId,
        createsStripeSession: false,
        replyText,
        evidenceSha256,
      });
    }

    const failureReason = ackCmd.ackCode === null ? 'ACK_CODE_REQUIRED' : 'ACK_CODE_NOT_FOUND';
    const ackReplyText =
      ackCmd.ackCode === null
        ? `Indica el codigo de partida junto a ${ackCmd.action === 'REJECT' ? 'RECHAZO' : 'OK'} (ej. "${ackCmd.action === 'REJECT' ? 'RECHAZO' : 'OK'} OK123456") porque no existe una unica partida pendiente univoca. Centralita: ${CENTRALITA_EAR_OS}.`
        : `Codigo ${ackCmd.ackCode} no encontrado o ya conmutado en el expediente. Centralita ${CENTRALITA_EAR_OS} coordina el servicio.`;
    const ackSha = createHash('sha256').update(ackReplyText, 'utf8').digest('hex');

    const dispatch: DispatchOutcome = await deliverToN8n({
      channel: 'whatsapp',
      leadId: inboundEvent.waRef,
      intent: ackCmd.action === 'ACCEPT' ? 'b2b_provider_ack_unmatched' : 'b2b_provider_reject_unmatched',
      reason: failureReason,
      replyText: ackReplyText,
      messageId: inboundEvent.messageId,
      createsStripeSession: false,
      timestamp: new Date(now).toISOString(),
    });

    return result(
      200,
      true,
      failureReason === 'ACK_CODE_REQUIRED'
        ? 'se requiere codigo de partida para resolver comando 2PC.'
        : 'codigo de partida no vigente o inexistente.',
      {
        endpoint: 'whatsapp-concierge',
        authenticatedBy,
        ackProcessed: false,
        reason: failureReason,
        action: ackCmd.action,
        orderId: null,
        lineId: null,
        allConfirmed: false,
        switchedProviderId: null,
        delivered: dispatch.delivered,
        deadLettered: !dispatch.delivered,
        lastError: dispatch.lastError,
        waRef: inboundEvent.waRef,
        messageId: inboundEvent.messageId,
        createsStripeSession: false,
        replyText: ackReplyText,
        evidenceSha256: ackSha,
      },
    );
  }

  // ── NIVEL DE LA FICHA: SE RESUELVE EN SERVIDOR, NUNCA DESDE EL PAYLOAD ────
  // El clic de botón puede transportar `ficha:<slug>`; se resuelve el nivel
  // real de esa ficha en el catálogo/PostgreSQL. Sin slug localizado, el turno
  // opera en modo informativo (fail-closed).
  const capabilities: {
    readonly contract: AssistantCapabilityContract;
    readonly resolution: ResolvedAssistantTier;
  } = await resolveAssistantCapabilitiesForRequest({
    providerSlug: inboundEvent.fichaSlug,
    clientBody: null,
  });

  const plan: ConciergePlan = planConciergeReply(inboundEvent, {
    entries: loadDefaultFichas(),
    now,
    membershipTier: capabilities.contract.tier,
  });

  const useUnifiedEdwinBrain =
    capabilities.contract.canTriggerProactiveAutomation && inboundEvent.kind === 'TEXT';
  const unifiedHistory = useUnifiedEdwinBrain
    ? await loadPersistentConciergeThread(inboundEvent.waRef)
    : [];
  const unifiedMetaTurn = useUnifiedEdwinBrain
    ? runUnifiedConciergeTurn({
        message: inboundEvent.text,
        history: unifiedHistory,
        pathname: '/artistas/edwin-agudelo',
      })
    : null;

  const finalReplyText =
    unifiedMetaTurn?.dateValidationError ??
    unifiedMetaTurn?.deterministicOutput?.reply ??
    plan.replyText;

  if (useUnifiedEdwinBrain && !unifiedMetaTurn?.dateValidationError) {
    await appendPersistentConciergeTurn(inboundEvent.waRef, inboundEvent.text, finalReplyText);
  }

  const origin: string = resolvePublicOrigin(request);
  const mcpEndpoint: string = resolveMcpEndpointUrl(origin);
  const priceLockUrl: string | null = plan.priceLockHref === null ? null : `${origin}${plan.priceLockHref}`;

  // ── AUTOMATIZACIONES PROACTIVAS: SOLO MODO OPERATIVO ──────────────────────
  // Una ficha sin reclamar no dispone de automatizaciones n8n. El turno se
  // responde igual (el cliente recibe su CTA), pero NO se dispara ningún
  // workflow proactivo ni se encola el lead en la flota.
  const dispatch: DispatchOutcome = capabilities.contract.canTriggerProactiveAutomation
    ? await deliverToN8n({
        channel: 'whatsapp',
        leadId: plan.waRef,
        intent: plan.intent.categoryHint === null ? 'whatsapp_concierge' : 'whatsapp_concierge_catalogado',
        surface: 'inline',
        origin: '/api/webhooks/whatsapp-concierge',
        timestamp: new Date(now).toISOString(),
        replyText: finalReplyText,
        messageId: plan.messageId,
        priceLockUrl,
        toolCalls: plan.toolCalls,
        mcpEndpoint,
        createsStripeSession: false,
        requiresHuman: unifiedMetaTurn ? unifiedMetaTurn.handoffToHuman : plan.requiresHuman,
      })
    : { delivered: false, lastError: 'PROACTIVE_AUTOMATION_NOT_INCLUDED_IN_CURRENT_PLAN' };

  return result(
    200,
    true,
    capabilities.contract.canTriggerProactiveAutomation
      ? dispatch.delivered
        ? 'evento procesado y entregado a n8n.'
        : 'evento procesado; la entrega queda en la DLQ.'
      : 'evento procesado en modo informativo: sin automatizacion proactiva.',
    {
      endpoint: 'whatsapp-concierge',
      authenticatedBy,
      traceId,
      stage: unifiedMetaTurn?.stage,
      prefillUrl: unifiedMetaTurn?.deterministicOutput?.prefillUrl,
      handoffToHuman: unifiedMetaTurn?.handoffToHuman,
      delivered: dispatch.delivered,
      deadLettered: capabilities.contract.canTriggerProactiveAutomation && !dispatch.delivered,
      lastError: dispatch.lastError,
      waRef: plan.waRef,
      messageId: plan.messageId,
      toolCalls: plan.toolCalls,
      mcpEndpoint,
      createsStripeSession: false,
      requiresHuman: unifiedMetaTurn ? unifiedMetaTurn.handoffToHuman : plan.requiresHuman,
      replyText: finalReplyText,
      evidenceSha256: plan.evidenceSha256,
      splitSumsToTotal: plan.splitReport === null ? null : plan.splitReport.splitSumsToTotal,
      capabilityMode: capabilities.contract.mode,
      membershipTier: plan.membershipTier,
      proactiveAutomation: capabilities.contract.canTriggerProactiveAutomation,
      cta: {
        label: plan.cta.label,
        quoteHref: plan.cta.quoteHref,
        whatsappHref: plan.cta.whatsappHref,
      },
    },
  );
}

/** SEC-1 default-deny: el webhook sólo habla GET y POST. */
export function PUT(): NextResponse {
  return json({ status: 'error', code: 'METHOD_NOT_ALLOWED' }, 405);
}

export const PATCH = PUT;
export const DELETE = PUT;
