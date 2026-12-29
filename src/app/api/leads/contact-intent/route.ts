import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { calculateLeadScore } from '@/lib/scoring/leadScoreEngine';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ContactIntentSchema = z
  .object({
    leadId: z.string().trim().min(1).max(80).optional(),
    channel: z.enum(['call', 'whatsapp', 'email', 'form']).default('form'),
    intent: z.string().trim().min(1).max(80).default('contact_spector'),
    surface: z.string().trim().min(1).max(60).optional(),
    phone: z.string().trim().min(6).max(32).optional(),
    origin: z.string().trim().min(1).max(200).default('/contacto'),
    timestamp: z.string().trim().min(1).max(64).optional(),
    metadata: z
      .object({
        nombre: z.string().trim().max(120).optional(),
        email: z.string().trim().max(160).optional(),
        presupuesto: z.string().trim().max(80).optional(),
        mensaje: z.string().trim().max(2000).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export async function POST(request: NextRequest): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_JSON', error: 'Invalid JSON body' },
      { status: 400 },
    );
  }

  const parsed = ContactIntentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const hasContactSignal = Boolean(
    data.phone || data.metadata?.email || data.metadata?.nombre || data.metadata?.mensaje,
  );
  if (!hasContactSignal) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'MISSING_CONTACT_SIGNAL',
        error: 'At least one contact field is required',
      },
      { status: 400 },
    );
  }

  const leadId = data.leadId ?? `lead_${Date.now().toString(36)}`;
  const receivedAt = new Date().toISOString();

  const budgetNumeric = (() => {
    const raw = data.metadata?.presupuesto;
    if (!raw) return undefined;
    const digits = Number(raw.replace(/[^\d.,]/g, '').replace(',', '.'));
    return Number.isFinite(digits) && digits > 0 ? digits : undefined;
  })();

  const scoreResult = calculateLeadScore({
    email: data.metadata?.email,
    phone: data.phone,
    name: data.metadata?.nombre,
    budgetEur: budgetNumeric,
    notes: data.metadata?.mensaje,
  });

  // Despacho asíncrono no bloqueante (persistido en PostgreSQL n8n_outbox_events si n8n falla).
  // Cero PII en logs ni en payload del evento de cola.
  fireAndForgetN8n('call-center-intake', {
    kind: 'contact_intent',
    leadId,
    channel: data.channel,
    intent: data.intent,
    surface: data.surface ?? 'inline',
    origin: data.origin,
    leadScore: scoreResult.score,
    tier: scoreResult.tier,
    receivedAt,
  });

  return NextResponse.json(
    {
      ok: true,
      leadId,
      leadScore: scoreResult.score,
      tier: scoreResult.tier,
      receivedAt,
    },
    { status: 200 },
  );
}
