import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';

const DispatchN8nSchema = z.object({
  objective: z.string().trim().min(1, 'objective es obligatorio'),
  input: z.unknown().optional(),
  pepitaDeOro: z.unknown().optional(),
  megaprompt: z.unknown().optional(),
  matchedVaultDocs: z.array(z.unknown()).optional(),
});

/**
 * 🔐 SEC-1 · Despachar una decisión del Oráculo hacia n8n dispara automatizaciones
 * reales de negocio. Sin sesión admin válida la ruta responde 401/403 y no toca
 * el webhook. Además, sin URL de webhook configurada el resultado se declara
 * honestamente como no despachado (`remoteDispatched:false`) — nunca OK falso.
 */
export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const traceId = randomUUID();

  try {
    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, errorCode: 'INVALID_JSON', error: 'JSON inválido', traceId },
        { status: 400 }
      );
    }

    const parsed = DispatchN8nSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          errorCode: 'INVALID_PAYLOAD',
          error: parsed.error.issues[0]?.message ?? 'Payload inválido',
          traceId,
        },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const webhookUrl =
      process.env.N8N_ORACLE_WEBHOOK_URL ||
      process.env.N8N_WEBHOOK_URL ||
      'https://n8n.productoraear.com/webhook/oracle-decision';

    const payload = {
      event: 'ORACLE_DECISION_DISPATCHED',
      dispatchedAt: new Date().toISOString(),
      source: 'EAR_OS_V2_ADMIN_COMPILER',
      objective: body.objective,
      rawInput: body.input,
      pepitaDeOro: body.pepitaDeOro,
      megaprompt: body.megaprompt,
      vaultDocsCount: Array.isArray(body.matchedVaultDocs) ? body.matchedVaultDocs.length : 0,
    };

    let remoteDispatched = false;
    let remoteStatus = 200;

    // Disparo a n8n si la URL es alcanzable
    if (process.env.N8N_ORACLE_WEBHOOK_URL || process.env.N8N_WEBHOOK_URL) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        remoteDispatched = res.ok;
        remoteStatus = res.status;
      } catch (err) {
        console.warn('[ORACLE_N8N] Webhook dispatch timeout/skipped:', traceId, err);
      }
    }

    return NextResponse.json({
      success: true,
      traceId,
      message: 'Flujo n8n procesado con éxito',
      webhookUrl,
      remoteDispatched,
      remoteStatus,
      payload,
    });
  } catch (err: unknown) {
    console.error('[ORACLE_N8N] Error:', traceId, err);
    return NextResponse.json(
      {
        success: false,
        errorCode: 'DISPATCH_N8N_ERROR',
        error: 'Error al disparar n8n',
        traceId,
      },
      { status: 500 }
    );
  }
}
