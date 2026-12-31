import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateSubrentalSchema,
  CrossTenantError,
  UpdateSubrentalSchema,
  createSubrentalForTenant,
  listSubrentalsByTenant,
  resolveAdminTenantId,
  searchPrivateProvidersForSubrental,
  updateSubrentalForTenant,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const providerSearch = url.searchParams.get('providerSearch');
  const category = url.searchParams.get('category') ?? undefined;

  try {
    if (providerSearch !== null) {
      const providers = await searchPrivateProvidersForSubrental(providerSearch, category);
      return NextResponse.json({ ok: true, providers });
    }

    const tenantId = await resolveAdminTenantId(request);
    const subrentals = await listSubrentalsByTenant(tenantId);
    return NextResponse.json({ ok: true, tenantId, subrentals });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_SUBRENTALS';
    return NextResponse.json({ ok: false, errorCode: 'SUBRENTALS_ERROR', message }, { status: 500 });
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

  const parsed = CreateSubrentalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const tenantId = await resolveAdminTenantId(request);
    const created = await createSubrentalForTenant(parsed.data, tenantId);
    return NextResponse.json({ ok: true, subrental: created }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_CREATING_SUBRENTAL';
    const status = message === 'EQUIPMENT_NOT_FOUND' ? 404 : 500;
    return NextResponse.json({ ok: false, errorCode: 'SUBRENTAL_CREATE_ERROR', message }, { status });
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

  const parsed = UpdateSubrentalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const tenantId = await resolveAdminTenantId(request);
    const updated = await updateSubrentalForTenant(parsed.data, tenantId);
    return NextResponse.json({ ok: true, subrental: updated });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_UPDATING_SUBRENTAL';
    const status = message === 'SUBRENTAL_NOT_FOUND' ? 404 : 500;
    return NextResponse.json({ ok: false, errorCode: 'SUBRENTAL_UPDATE_ERROR', message }, { status });
  }
}
