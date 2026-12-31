import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireUser } from '@/lib/security/adminGuard';
import {
  CreateInventoryItemSchema,
  CrossTenantError,
  createInventoryItem,
  listInventoryWithMetrics,
  resolvePortalTenantForIdentity,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'TENANT_MEMBERSHIP_REQUIRED',
          message: 'Tu cuenta aún no tiene una organización activa asignada.',
        },
        { status: 403 },
      );
    }

    const items = await listInventoryWithMetrics(ctx.tenantId);
    return NextResponse.json({
      ok: true,
      organization: ctx.organization,
      role: ctx.role,
      items,
      total: items.length,
    });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_LISTING_PORTAL_ITEMS';
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_ITEMS_ERROR', message }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = CreateInventoryItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'TENANT_MEMBERSHIP_REQUIRED',
          message: 'Tu cuenta aún no tiene una organización activa asignada.',
        },
        { status: 403 },
      );
    }

    const created = await createInventoryItem(parsed.data, ctx.tenantId);
    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json(
        { ok: false, errorCode: 'DUPLICATE_KEY', message: 'Ya existe un equipo con ese número de serie, SKU o QR.' },
        { status: 409 },
      );
    }
    const message = err instanceof Error ? err.message : 'ERROR_CREATING_PORTAL_ITEM';
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_ITEM_CREATE_ERROR', message }, { status: 500 });
  }
}
