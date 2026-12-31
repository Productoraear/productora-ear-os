import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
import {
  CreateUnavailabilitySchema,
  SpacesStockDomainError,
  UpdateUnavailabilityStateSchema,
  createUnavailability,
  getResourceCalendarOverview,
  updateUnavailabilityState,
} from '@/modules/rental-erp/spaces-stock-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  if (err instanceof SpacesStockDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  const message = err instanceof Error ? err.message : 'CALENDAR_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'CALENDAR_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    const overview = await getResourceCalendarOverview(tenantId);
    return NextResponse.json({ ok: true, ...overview });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }
  try {
    const tenantId = await resolveAdminTenantId(request);
    const body = (raw ?? {}) as Record<string, unknown>;
    const parsed = CreateUnavailabilitySchema.safeParse(body.data ?? raw);
    if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    const item = await createUnavailability(parsed.data, tenantId);
    return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }
  try {
    const tenantId = await resolveAdminTenantId(request);
    const body = (raw ?? {}) as Record<string, unknown>;
    const parsed = UpdateUnavailabilityStateSchema.safeParse(body.data ?? raw);
    if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    const item = await updateUnavailabilityState(parsed.data, tenantId);
    return NextResponse.json({ ok: true, tenantId, item });
  } catch (err) {
    return handleError(err);
  }
}
