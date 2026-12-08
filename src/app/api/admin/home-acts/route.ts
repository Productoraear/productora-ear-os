import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { listHomeActs, upsertHomeAct } from '@/lib/home-acts/home-acts-store';
import { requireAdmin } from '@/lib/security/adminGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PatchHomeActSchema = z.object({
  id: z.string().trim().min(1).max(120),
  imageUrl: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine(
      (val) => val.startsWith('/') || val.startsWith('https://'),
      'imageUrl debe comenzar por / o https://',
    ),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const snapshot = await listHomeActs();
  return NextResponse.json({ ok: true, ...snapshot });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = PatchHomeActSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Payload inválido para actualizar imagen del acto.' },
      { status: 400 },
    );
  }

  const current = await listHomeActs();
  const target = current.acts.find((act) => act.id === parsed.data.id);
  if (!target) {
    return NextResponse.json(
      { ok: false, error: 'Acto no encontrado en el catálogo.' },
      { status: 404 },
    );
  }

  const snapshot = await upsertHomeAct({
    id: target.id,
    orderIndex: target.orderIndex,
    verticalKey: target.verticalKey,
    title: target.title,
    subtitle: target.subtitle,
    badgeText: target.badgeText,
    imageUrl: parsed.data.imageUrl,
    destinationUrl: target.destinationUrl,
    kpiMetrics: target.kpiMetrics,
    isActive: target.isActive,
  });

  revalidatePath('/');
  const updated = snapshot.acts.find((act) => act.id === target.id) ?? null;
  return NextResponse.json({ ok: true, act: updated, snapshot });
}
