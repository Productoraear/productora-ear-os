import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import {
  buildStripeConnectManualCaptureParams,
  getProviderLeadCreditCost,
} from '@/lib/payments/stripe-connect-escrow';
import {
  authorizePortalProveedorApi,
  buildVideoEmbedUrl,
  loadProviderWorkspace,
  resolveWorkspaceVendorEntity,
} from '@/lib/portal/provider-workspace-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ActionSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('SEND_THREAD_REPLY'),
      providerSlug: z.string().trim().min(1).max(120),
      leadId: z.string().trim().min(1).max(120),
      body: z.string().trim().min(2).max(2000),
    })
    .strict(),
  z
    .object({
      action: z.literal('ACCEPT_HOLD_24H'),
      providerSlug: z.string().trim().min(1).max(120),
      leadId: z.string().trim().min(1).max(120),
    })
    .strict(),
  z
    .object({
      action: z.literal('TOPUP_AURA_CREDITS'),
      providerSlug: z.string().trim().min(1).max(120),
      credits: z.number().int().min(5).max(500),
      idempotencyKey: z.string().trim().min(6).max(120),
    })
    .strict(),
  z
    .object({
      action: z.literal('UNLOCK_LEAD_WITH_CREDITS'),
      providerSlug: z.string().trim().min(1).max(120),
      leadId: z.string().trim().min(1).max(120),
    })
    .strict(),
  z
    .object({
      action: z.literal('TOGGLE_PAUSED_VISIBILITY'),
      providerSlug: z.string().trim().min(1).max(120),
      paused: z.boolean(),
      reason: z.string().trim().max(300).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal('SAVE_VIDEO_EMBED'),
      providerSlug: z.string().trim().min(1).max(120),
      provider: z.enum(['youtube', 'vimeo']),
      videoId: z
        .string()
        .trim()
        .min(5)
        .max(40)
        .regex(/^[a-zA-Z0-9_-]+$/, 'Identificador de vídeo inválido.'),
      title: z.string().trim().min(2).max(140),
    })
    .strict(),
  z
    .object({
      action: z.literal('DELETE_VIDEO_EMBED'),
      providerSlug: z.string().trim().min(1).max(120),
      id: z.string().trim().min(1).max(120),
    })
    .strict(),
  z
    .object({
      action: z.literal('REGISTER_AFFILIATE'),
      providerSlug: z.string().trim().min(1).max(120),
    })
    .strict(),
  z
    .object({
      action: z.literal('REPLY_REVIEW'),
      providerSlug: z.string().trim().min(1).max(120),
      reviewId: z.string().trim().min(1).max(120),
      replyText: z.string().trim().min(2).max(1000),
    })
    .strict(),
]);

function apiError(
  status: 400 | 401 | 404 | 409 | 503,
  errorCode: string,
  error: string,
  traceId: string,
): NextResponse {
  return NextResponse.json(
    { ok: false, errorCode, error, traceId },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const auth = await authorizePortalProveedorApi(request);
  if (!auth.ok) {
    return apiError(401, 'UNAUTHORIZED', 'Sesión de proveedor requerida.', traceId);
  }

  const slug = new URL(request.url).searchParams.get('slug')?.trim() || 'eduardo-martinez';
  try {
    const workspace = await loadProviderWorkspace(slug);
    return NextResponse.json(
      { ok: true, traceId, workspace },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return apiError(503, 'SERVICE_UNAVAILABLE', 'No se pudo cargar el portal del proveedor.', traceId);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const auth = await authorizePortalProveedorApi(request);
  if (!auth.ok) {
    return apiError(401, 'UNAUTHORIZED', 'Sesión de proveedor requerida.', traceId);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, 'INVALID_PAYLOAD', 'Cuerpo JSON inválido.', traceId);
  }

  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      'INVALID_PAYLOAD',
      parsed.error.issues[0]?.message ?? 'Parámetros inválidos en el portal.',
      traceId,
    );
  }

  const input = parsed.data;
  const cleanSlug = input.providerSlug.toLowerCase();

  try {
    const entity = await resolveWorkspaceVendorEntity(cleanSlug);

    if (input.action === 'SEND_THREAD_REPLY') {
      const lead = await prisma.vendorLead.findFirst({
        where: { id: input.leadId, vendorId: entity.vendorId },
      });
      if (!lead) {
        return apiError(404, 'LEAD_NOT_FOUND', 'Solicitud no encontrada en tu buzón.', traceId);
      }
      await prisma.vendorThread.create({
        data: {
          leadId: lead.id,
          sender: 'VENDOR',
          body: input.body,
        },
      });
    } else if (input.action === 'ACCEPT_HOLD_24H') {
      const lead = await prisma.vendorLead.findFirst({
        where: { id: input.leadId, vendorId: entity.vendorId },
      });
      if (!lead) {
        return apiError(404, 'LEAD_NOT_FOUND', 'Solicitud no encontrada en tu buzón.', traceId);
      }
      const meta = await prisma.providerMarketplaceMeta.findUnique({
        where: { providerSlug: cleanSlug },
        select: { stripeConnectAccountId: true },
      });
      const depositCents = Math.round(DEPOSITO_STRIPE_EUR * 100);
      const connectParams = buildStripeConnectManualCaptureParams({
        connectedAccountId: meta?.stripeConnectAccountId,
        depositCents,
        applicationFeeCents: entity.tier === 'SOVEREIGN_FOUNDER' ? 0 : 1000,
        transferGroup: `hold_${lead.id}`,
      });

      await prisma.$transaction(async (tx) => {
        await tx.vendorLead.update({
          where: { id: lead.id },
          data: { status: 'ACCEPTED' },
        });
        await tx.vendorThread.create({
          data: {
            leadId: lead.id,
            sender: 'SYSTEM',
            body: `Retención 24 h aceptada (${connectParams.capture_method} vía Stripe Connect · ref ${connectParams.transfer_group}).`,
          },
        });
      });
    } else if (input.action === 'TOPUP_AURA_CREDITS') {
      const refId = `topup:${cleanSlug}:${input.idempotencyKey}`;
      await prisma.$transaction(async (tx) => {
        const acct = await tx.providerLeadCreditAccount.upsert({
          where: { providerSlug: cleanSlug },
          create: {
            providerSlug: cleanSlug,
            creditsBalance: input.credits,
            totalPurchased: input.credits,
          },
          update: {
            creditsBalance: { increment: input.credits },
            totalPurchased: { increment: input.credits },
          },
        });
        await tx.providerLeadCreditEntry.upsert({
          where: { referenceId: refId },
          create: {
            accountId: acct.id,
            deltaCredits: input.credits,
            vertical: entity.vertical,
            reason: `TOPUP_PACK_${input.credits}`,
            referenceId: refId,
          },
          update: {},
        });
      });
    } else if (input.action === 'UNLOCK_LEAD_WITH_CREDITS') {
      const cost = getProviderLeadCreditCost(entity.vertical);
      const refId = `unlock:${cleanSlug}:${input.leadId}`;
      const outcome = await prisma.$transaction(async (tx) => {
        const existing = await tx.providerLeadCreditEntry.findUnique({
          where: { referenceId: refId },
        });
        if (existing) return { ok: true as const };

        const acct = await tx.providerLeadCreditAccount.findUnique({
          where: { providerSlug: cleanSlug },
        });
        if (!acct || acct.creditsBalance < cost) {
          return { ok: false as const, needed: cost, available: acct?.creditsBalance ?? 0 };
        }
        await tx.providerLeadCreditAccount.update({
          where: { id: acct.id },
          data: {
            creditsBalance: { decrement: cost },
            totalSpent: { increment: cost },
          },
        });
        await tx.providerLeadCreditEntry.create({
          data: {
            accountId: acct.id,
            deltaCredits: -cost,
            vertical: entity.vertical,
            reason: `UNLOCK:${input.leadId}`,
            leadRef: input.leadId,
            referenceId: refId,
          },
        });
        return { ok: true as const };
      });
      if (!outcome.ok) {
        return apiError(
          409,
          'INSUFFICIENT_AURA_CREDITS',
          `Créditos insuficientes (${outcome.available}/${outcome.needed} créditos de proveedor).`,
          traceId,
        );
      }
    } else if (input.action === 'TOGGLE_PAUSED_VISIBILITY') {
      await prisma.$transaction(async (tx) => {
        await tx.providerMarketplaceMeta.upsert({
          where: { providerSlug: cleanSlug },
          create: {
            providerSlug: cleanSlug,
            canonicalVertical: entity.vertical,
            membershipTier: entity.tier,
            pausedVisibility: input.paused,
          },
          update: {
            pausedVisibility: input.paused,
          },
        });
        if (input.reason !== undefined) {
          await tx.providerProfileField.upsert({
            where: { uniq_provider_field: { providerSlug: cleanSlug, fieldKey: 'pause_reason' } },
            create: {
              providerSlug: cleanSlug,
              fieldKey: 'pause_reason',
              valueText: input.reason,
              updatedBy: 'provider',
            },
            update: { valueText: input.reason, updatedBy: 'provider' },
          });
        }
      });
    } else if (input.action === 'SAVE_VIDEO_EMBED' || input.action === 'DELETE_VIDEO_EMBED') {
      const existing = await prisma.providerProfileField.findUnique({
        where: { uniq_provider_field: { providerSlug: cleanSlug, fieldKey: 'video_embeds_json' } },
      });
      let current: Array<{
        id: string;
        provider: 'youtube' | 'vimeo';
        videoId: string;
        title: string;
        embedUrl: string;
      }> = [];
      try {
        const parsedArr = existing?.valueText ? (JSON.parse(existing.valueText) as unknown) : [];
        if (Array.isArray(parsedArr)) current = parsedArr as typeof current;
      } catch {
        current = [];
      }
      const next =
        input.action === 'SAVE_VIDEO_EMBED'
          ? [
              ...current.filter((v) => v.videoId !== input.videoId),
              {
                id: randomUUID(),
                provider: input.provider,
                videoId: input.videoId,
                title: input.title,
                embedUrl: buildVideoEmbedUrl(input.provider, input.videoId),
              },
            ].slice(0, 12)
          : current.filter((v) => v.id !== input.id);

      await prisma.providerProfileField.upsert({
        where: { uniq_provider_field: { providerSlug: cleanSlug, fieldKey: 'video_embeds_json' } },
        create: {
          providerSlug: cleanSlug,
          fieldKey: 'video_embeds_json',
          valueText: JSON.stringify(next),
          updatedBy: 'provider',
        },
        update: { valueText: JSON.stringify(next), updatedBy: 'provider' },
      });
    } else if (input.action === 'REGISTER_AFFILIATE') {
      const vendor = await prisma.vendorProfile.findUnique({
        where: { id: entity.vendorId },
        select: { userId: true },
      });
      if (vendor?.userId) {
        const code = `EAR-${cleanSlug.slice(0, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`;
        await prisma.affiliateProfile.upsert({
          where: { userId: vendor.userId },
          create: {
            userId: vendor.userId,
            affiliateCode: code,
            companyName: entity.businessName,
            commissionRate: 5.0,
            isActive: true,
          },
          update: {
            commissionRate: 5.0,
            isActive: true,
          },
        });
      }
    } else if (input.action === 'REPLY_REVIEW') {
      const field = await prisma.providerProfileField.findUnique({
        where: { uniq_provider_field: { providerSlug: cleanSlug, fieldKey: 'reviews_verified_json' } },
      });
      const current = field?.valueText ? (JSON.parse(field.valueText) as Array<Record<string, unknown>>) : [];
      const updated = current.map((r) =>
        r.id === input.reviewId ? { ...r, replyText: input.replyText } : r,
      );
      await prisma.providerProfileField.upsert({
        where: { uniq_provider_field: { providerSlug: cleanSlug, fieldKey: 'reviews_verified_json' } },
        create: {
          providerSlug: cleanSlug,
          fieldKey: 'reviews_verified_json',
          valueText: JSON.stringify(updated),
          updatedBy: 'provider',
        },
        update: { valueText: JSON.stringify(updated), updatedBy: 'provider' },
      });
    }

    const workspace = await loadProviderWorkspace(cleanSlug);
    return NextResponse.json(
      { ok: true, traceId, workspace },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err: unknown) {
    console.error('[portal.proveedor.workspace] Error:', traceId, err instanceof Error ? err.message : 'UNKNOWN');
    return apiError(503, 'SERVICE_UNAVAILABLE', 'Error al actualizar el portal del proveedor.', traceId);
  }
}
