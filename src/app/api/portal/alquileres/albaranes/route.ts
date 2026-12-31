import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/security/adminGuard';
import {
  CreateAlbaranSchema,
  CrossTenantError,
  UpdateAlbaranSchema,
  createAlbaran,
  listAlbaranesWithReservations,
  resolvePortalTenantForIdentity,
  updateAlbaranChecklistAndSignature,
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

    const albaranes = await listAlbaranesWithReservations(ctx.tenantId);
    return NextResponse.json({
      ok: true,
      organization: ctx.organization,
      role: ctx.role,
      albaranes,
      total: albaranes.length,
    });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_LISTING_PORTAL_ALBARANES';
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_ALBARANES_ERROR', message }, { status: 500 });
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

  const parsed = CreateAlbaranSchema.safeParse(body);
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

    const created = await createAlbaran(parsed.data, ctx.tenantId);
    return NextResponse.json({ ok: true, albaran: created }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_CREATING_PORTAL_ALBARAN';
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_ALBARAN_CREATE_ERROR', message }, { status: 500 });
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = UpdateAlbaranSchema.safeParse(body);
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

    const updated = await updateAlbaranChecklistAndSignature(parsed.data, auth.uid, ctx.tenantId);
    return NextResponse.json({ ok: true, albaran: updated });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_UPDATING_PORTAL_ALBARAN';
    const status = message === 'WAYBILL_NOT_FOUND' ? 404 : 500;
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_ALBARAN_UPDATE_ERROR', message }, { status });
  }
}
