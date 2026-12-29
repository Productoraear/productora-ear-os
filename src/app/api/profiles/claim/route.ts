import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { consumeRateLimit } from '@/lib/security/rateLimitGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'hotmail.com',
  'outlook.com',
  'yahoo.com',
  'yahoo.es',
  'icloud.com',
]);

const ClaimRequestSchema = z
  .object({
    code: z.string().trim().min(1).max(120).optional(),
    profileId: z.string().trim().min(1).max(120).optional(),
    slug: z.string().trim().min(1).max(160).optional(),
    contactName: z.string().trim().min(2).max(120).optional(),
    corporateEmail: z.string().trim().email().max(180).optional(),
    phone: z.string().trim().min(7).max(30).optional(),
    cifNif: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9-]{7,15}$/, 'CIF/NIF inválido')
      .optional(),
  })
  .strict()
  .refine((v) => Boolean(v.code || v.profileId || v.slug), {
    message: 'Debe indicar code, profileId o slug',
  });

type ClaimResponse = {
  ok: boolean;
  errorCode?: string;
  traceId: string;
  message: string;
  data?: {
    code: string | null;
    profileId: string | null;
    slug: string | null;
    moderationStatus: 'PENDING_ADMIN_MODERATION' | 'FAST_TRACK_VERIFICATION';
    requiresManualReview: boolean;
  };
};

function json(payload: ClaimResponse, status: number): NextResponse {
  return NextResponse.json(payload, { status });
}

export async function GET(): Promise<NextResponse> {
  return json(
    { ok: true, traceId: randomUUID(), message: 'Profile claim endpoint' },
    200
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  const guard = consumeRateLimit(ip);
  if (!guard.allowed) {
    return NextResponse.json(
      { ok: false, errorCode: 'RATE_LIMITED', traceId, message: 'Demasiadas peticiones. Inténtalo en unos segundos.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil(guard.retryAfterMs / 1000))),
          'Cache-Control': 'no-store',
        },
      }
    );
  }
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return json(
      { ok: false, errorCode: 'INVALID_JSON', traceId, message: 'Invalid JSON body' },
      400
    );
  }

  const parsed = ClaimRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return json(
      {
        ok: false,
        errorCode: 'INVALID_CLAIM_PAYLOAD',
        traceId,
        message: parsed.error.issues[0]?.message || 'Datos de reclamación inválidos',
      },
      400
    );
  }

  const { code, profileId, slug, corporateEmail, cifNif } = parsed.data;
  const emailDomain = corporateEmail?.split('@')[1]?.toLowerCase() ?? '';
  const hasCorporateEmail = Boolean(emailDomain && !FREE_EMAIL_DOMAINS.has(emailDomain));
  const requiresManualReview = !hasCorporateEmail || !cifNif;
  const moderationStatus = requiresManualReview
    ? 'PENDING_ADMIN_MODERATION'
    : 'FAST_TRACK_VERIFICATION';

  const n8nWebhook = process.env.N8N_MODERATION_WEBHOOK_URL?.trim();
  if (n8nWebhook) {
    void fetch(n8nWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'PROVIDER_CLAIM_MODERATION',
        traceId,
        profileId: profileId ?? slug ?? null,
        moderationStatus,
        hasCorporateEmail,
        hasCifNif: Boolean(cifNif),
      }),
      signal: AbortSignal.timeout(3000),
    }).catch(() => {
      // Non-blocking moderation dispatch
    });
  }

  console.info('[PROFILE_CLAIM]', { traceId, moderationStatus, hasCorporateEmail });

  return json(
    {
      ok: true,
      traceId,
      message:
        moderationStatus === 'FAST_TRACK_VERIFICATION'
          ? 'Solicitud de reclamación verificada y enviada a activación prioritaria.'
          : 'Solicitud de reclamación recibida en cola de moderación anti-fraude.',
      data: {
        code: code || null,
        profileId: profileId || null,
        slug: slug || null,
        moderationStatus,
        requiresManualReview,
      },
    },
    200
  );
}
