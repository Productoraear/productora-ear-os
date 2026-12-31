import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateAlbaranSchema,
  CrossTenantError,
  UpdateAlbaranSchema,
  createAlbaran,
  listAlbaranesWithReservations,
  resolveAdminTenantId,
  updateAlbaranChecklistAndSignature,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const waybills = await listAlbaranesWithReservations(tenantId);
    return NextResponse.json({ ok: true, tenantId, waybills, total: waybills.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_LISTING_ALBARANES';
    return NextResponse.json({ ok: false, errorCode: 'ALBARANES_ERROR', message }, { status: 500 });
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

  const parsed = CreateAlbaranSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
  }

  try {
    const tenantId = await resolveAdminTenantId(request);
    const created = await createAlbaran(parsed.data, tenantId);
    return NextResponse.json({ ok: true, waybill: created }, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_REFERENCE' }, { status: 409 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_CREATING_ALBARAN';
    return NextResponse.json({ ok: false, errorCode: 'ALBARAN_CREATE_ERROR', message }, { status: 500 });
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = UpdateAlbaranSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
  }

  try {
    const tenantId = await resolveAdminTenantId(request);
    const updated = await updateAlbaranChecklistAndSignature(parsed.data, auth.uid, tenantId);
    return NextResponse.json({ ok: true, waybill: updated });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_UPDATING_ALBARAN';
    const status = message === 'WAYBILL_NOT_FOUND' ? 404 : 500;
    return NextResponse.json({ ok: false, errorCode: message }, { status });
  }
}
