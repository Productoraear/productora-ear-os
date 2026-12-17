import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR, VAT_RATE } from '@/lib/constants/ear-os-ssot';
import { evaluateIslandTerritory } from '@/lib/providers/islands-highticket-rules';
import { validateRealEventDate } from '@/lib/presupuesto/presupuesto-engine';
import { prisma } from '@/lib/prisma';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TurnkeyProviderInputSchema = z.object({
  slug: z.string().trim().min(1).max(160),
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80).default('servicios'),
  estimatedCents: z.number().int().nonnegative().optional(),
  hasVerifiedRate2025: z.boolean().optional().default(false),
});

const TurnkeyPackageSchema = z.object({
  clientName: z.string().trim().min(2, 'Nombre obligatorio').max(140),
  clientPhone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{9,20}$/, 'Teléfono válido obligatorio'),
  clientEmail: z.string().trim().email('Email inválido').max(160).optional(),
  eventDate: z.string().trim().min(8).max(32),
  province: z.string().trim().min(2).max(80),
  pax: z.coerce.number().int().min(1).max(20000),
  occasion: z.string().trim().min(2).max(80).default('Bodas'),
  fechaProvisional: z.boolean().optional().default(false),
  radioKm: z.coerce.number().int().min(3).max(100).optional().default(50),
  tramoPresupuesto: z.enum(['total', 'por_persona']).optional().default('total'),
  detalles: z
    .string()
    .trim()
    .min(20, 'Describe los detalles del evento con al menos 20 caracteres.')
    .max(1200)
    .optional(),
  notes: z.string().trim().max(1200).optional(),
  providers: z.array(TurnkeyProviderInputSchema).min(1).max(20),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const traceId = crypto.randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = TurnkeyPackageSchema.safeParse(rawBody);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error:
          parsed.error.issues[0]?.message ??
          'Faltan datos obligatorios para solicitar el Paquete Llave en Mano.',
        traceId,
      },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const dateCheck = validateRealEventDate(input.eventDate, false);
  if (!dateCheck.ok) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_EVENT_DATE',
        error: dateCheck.reason,
        traceId,
      },
      { status: 400 },
    );
  }

  const shareToken = crypto.randomBytes(24).toString('base64url');
  const proposalNumber = `EAR-KEY-${Date.now().toString(36).toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 72 * 3_600_000);
  const depositCents = Math.round(DEPOSITO_STRIPE_EUR * 100);
  const islandProtocol = evaluateIslandTerritory(input.province);

  const unpricedSlugs = input.providers
    .filter((p) => !p.hasVerifiedRate2025)
    .map((p) => p.slug);

  const baseCents = input.providers.reduce(
    (sum, p) =>
      sum +
      (typeof p.estimatedCents === 'number' && p.estimatedCents > 0
        ? Math.round(p.estimatedCents)
        : 0),
    0,
  );
  const taxCents = Math.round(baseCents * VAT_RATE);
  const totalCents = baseCents + taxCents;

  const proposalPayload = {
    version: 1,
    mode: 'TURNKEY_CLOSED_PACKAGE',
    shareToken,
    traceId,
    occasion: input.occasion,
    province: input.province,
    eventDate: dateCheck.isoDate,
    pax: input.pax,
    unpricedSlugs,
    islandProtocol,
    centralitaPhone: CENTRALITA_EAR_OS,
    depositCents,
    clientSummary: {
      name: input.clientName,
      notes: input.notes ?? null,
    },
    providers: input.providers,
  };

  try {
    const created = await prisma.proposal.create({
      data: {
        number: proposalNumber,
        token: shareToken,
        title: `Paquete Llave en Mano · ${input.province} (${dateCheck.isoDate})`,
        eventDate: new Date(`${dateCheck.isoDate}T12:00:00.000Z`),
        location: input.province,
        taxPct: Math.round(VAT_RATE * 100),
        baseCents,
        taxCents,
        totalCents,
        validDays: 3,
        validUntil: expiresAt,
        status: 'pendiente_verificacion_n8n',
        replyText: JSON.stringify(proposalPayload),
        lines: {
          create: input.providers.map((p, idx) => {
            const lineCents =
              typeof p.estimatedCents === 'number' && p.estimatedCents > 0
                ? Math.round(p.estimatedCents)
                : 0;
            return {
              chapter: p.category,
              description: p.name,
              unit: 'servicio',
              quantity: 1,
              priceCents: lineCents,
              totalCents: lineCents,
              isYellow: !p.hasVerifiedRate2025 || lineCents === 0,
              providerId: p.slug,
              order: idx,
            };
          }),
        },
      },
      select: { id: true, token: true, validUntil: true },
    });

    await prisma.proposalRequest.create({
      data: {
        clientName: input.clientName,
        phone: input.clientPhone,
        email: input.clientEmail ?? null,
        address: input.province,
        title: `Paquete Llave en Mano · ${input.province} (${dateCheck.isoDate})`,
        urgency: 'media',
        rawText: input.notes ?? `Solicitud para ${input.pax} PAX el ${dateCheck.isoDate}`,
        aiConcepts: JSON.stringify({
          unpricedSlugs,
          providers: input.providers,
        }),
        origin: 'cliente',
        status: 'pendiente',
        proposalId: created.id,
      },
    });

    fireAndForgetN8n('call-center-intake', {
      source: 'turnkey-closed-package',
      traceId,
      shareToken: created.token,
      shareUrl: `/presupuesto/compartido/${created.token}`,
      centralitaPhone: CENTRALITA_EAR_OS,
      eventDate: dateCheck.isoDate,
      province: input.province,
      pax: input.pax,
      occasion: input.occasion,
      clientName: input.clientName,
      clientPhone: input.clientPhone,
      unpricedSlugs,
      providers: input.providers.map((p) => ({
        slug: p.slug,
        name: p.name,
        category: p.category,
        hasVerifiedRate2025: p.hasVerifiedRate2025,
      })),
    });

    return NextResponse.json(
      {
        ok: true,
        traceId,
        shareToken: created.token,
        shareUrl: `/presupuesto/compartido/${created.token}`,
        expiresAt: created.validUntil?.toISOString() ?? expiresAt.toISOString(),
        centralitaPhone: CENTRALITA_EAR_OS,
        n8nDispatched: true,
        message: `Solicitud recibida. Nuestro equipo en Centralita (${CENTRALITA_EAR_OS}) recabará los precios reales y actualizará tu enlace compartible para abonar la fianza.`,
      },
      { status: 201 },
    );
  } catch (err: unknown) {
    console.error(
      '[TURNKEY_PACKAGE]',
      traceId,
      err instanceof Error ? err.message : 'UNKNOWN',
    );
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'SERVICE_UNAVAILABLE',
        error: `No se pudo registrar el paquete ahora. Contacta directamente en Centralita (${CENTRALITA_EAR_OS}).`,
        traceId,
      },
      { status: 503 },
    );
  }
}
