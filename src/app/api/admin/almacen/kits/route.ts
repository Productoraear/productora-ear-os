import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateKitSchema,
  createKit,
  listKitsWithAvailability,
} from '@/lib/inventory/almacen-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const DeleteKitQuerySchema = z.object({ id: z.string().trim().min(1).max(120) }).strict();

function resolveWindow(url: URL): { startsAt: Date; endsAt: Date } {
  const s = url.searchParams.get('startsAt');
  const e = url.searchParams.get('endsAt');
  const now = new Date();
  const startsAt = s ? new Date(s) : now;
  const endsAt = e ? new Date(e) : new Date(now.getTime() + 7 * 86_400_000);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    return { startsAt: now, endsAt: new Date(now.getTime() + 7 * 86_400_000) };
  }
  return { startsAt, endsAt };
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { startsAt, endsAt } = resolveWindow(new URL(request.url));
    const kits = await listKitsWithAvailability(startsAt, endsAt);
    return NextResponse.json({
      ok: true,
      windowStart: startsAt.toISOString(),
      windowEnd: endsAt.toISOString(),
      kits,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_LISTING_KITS';
    return NextResponse.json({ ok: false, errorCode: 'KITS_ERROR', message }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = CreateKitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const kit = await createKit(parsed.data);
    return NextResponse.json({ ok: true, kit }, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KIT_CODE' }, { status: 409 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_CREATING_KIT';
    return NextResponse.json({ ok: false, errorCode: 'KIT_CREATE_ERROR', message }, { status: 500 });
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const parsed = DeleteKitQuerySchema.safeParse({ id: url.searchParams.get('id') ?? '' });
  if (!parsed.success) {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_ID' }, { status: 400 });
  }

  try {
    await prisma.equipmentKit.delete({ where: { id: parsed.data.id } });
    return NextResponse.json({ ok: true, deletedId: parsed.data.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_DELETING_KIT';
    return NextResponse.json({ ok: false, errorCode: 'KIT_DELETE_ERROR', message }, { status: 500 });
  }
}
