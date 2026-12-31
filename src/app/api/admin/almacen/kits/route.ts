import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateKitSchema,
  CrossTenantError,
  createKit,
  deleteKit,
  listKitsWithAvailability,
  resolveAdminTenantId,
} from '@/modules/rental-erp';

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
    const tenantId = await resolveAdminTenantId(request);
    const { startsAt, endsAt } = resolveWindow(new URL(request.url));
    const kits = await listKitsWithAvailability(startsAt, endsAt, tenantId);
    return NextResponse.json({
      ok: true,
      tenantId,
      windowStart: startsAt.toISOString(),
      windowEnd: endsAt.toISOString(),
      kits,
    });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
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
    const tenantId = await resolveAdminTenantId(request);
    const kit = await createKit(parsed.data, tenantId);
    return NextResponse.json({ ok: true, tenantId, kit }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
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
    const tenantId = await resolveAdminTenantId(request);
    await deleteKit(parsed.data.id, tenantId);
    return NextResponse.json({ ok: true, tenantId, deletedId: parsed.data.id });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_DELETING_KIT';
    const status = message === 'KIT_NOT_FOUND' ? 404 : 500;
    return NextResponse.json({ ok: false, errorCode: 'KIT_DELETE_ERROR', message }, { status });
  }
}
