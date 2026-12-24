import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Esquema estricto de intención de lead (cero PII: sin teléfonos, emails ni nombres).
 */
const LeadIntentSchema = z
  .object({
    event: z.string().trim().min(2).max(64).regex(/^[a-zA-Z0-9_.-]+$/),
    url: z.string().trim().min(1).max(200).regex(/^\/[A-Za-z0-9\-._~/%]*$/).optional(),
    channel: z.enum(['whatsapp', 'call', 'form', 'nav']).optional(),
    intent: z.string().trim().min(2).max(80).regex(/^[a-zA-Z0-9_.-]+$/).optional(),
    surface: z.enum(['floating_cta', 'mobile_dock', 'inline']).optional(),
    origin: z.string().trim().min(1).max(180).regex(/^\/[A-Za-z0-9\-._~/%]*$/).optional(),
  })
  .strict();

export async function POST(req: Request): Promise<NextResponse> {
  const traceId = `li_${crypto.randomBytes(6).toString('hex')}`;
  const rawBody: unknown = await req.json().catch(() => null);
  const parsed = LeadIntentSchema.safeParse(rawBody);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_LEAD_INTENT_PAYLOAD',
        traceId,
      },
      { status: 400 },
    );
  }

  console.log('[EAR OS TELEMETRY] Lead Intent:', {
    traceId,
    event: parsed.data.event,
    channel: parsed.data.channel ?? null,
    intent: parsed.data.intent ?? null,
    surface: parsed.data.surface ?? null,
    origin: parsed.data.origin ?? parsed.data.url ?? '/',
    timestamp: new Date().toISOString(),
  });

  return NextResponse.json({
    ok: true,
    status: 'RECORDED',
    traceId,
  });
}
