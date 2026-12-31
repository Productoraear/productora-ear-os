import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/security/adminGuard';
import { CrossTenantError, resolvePortalTenantForIdentity } from '@/modules/rental-erp/tenant-context';
import { getPortalConfig } from '@/modules/rental-erp/portal-config-service';
import {
  CloseCashSessionSchema,
  OpenCashSessionSchema,
  RepairsTreasuryDomainError,
  closeCashSession,
  getTreasuryAdvancedOverview,
  openCashSession,
} from '@/modules/rental-erp/repairs-treasury-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  if (err instanceof RepairsTreasuryDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  return NextResponse.json({ ok: false, errorCode: 'PORTAL_TREASURY_ERROR' }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Facturas) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    return NextResponse.json({ ok: true, ...(await getTreasuryAdvancedOverview(ctx.tenantId)) });
  } catch (err) { return handleError(err); }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 }); }
  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Facturas) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    const body = (raw ?? {}) as Record<string, unknown>;
    const parsed = OpenCashSessionSchema.safeParse(body.data ?? raw);
    if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item: await openCashSession(parsed.data, ctx.tenantId, auth.email) }, { status: 201 });
  } catch (err) { return handleError(err); }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 }); }
  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Facturas) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    const body = (raw ?? {}) as Record<string, unknown>;
    const parsed = CloseCashSessionSchema.safeParse(body.data ?? raw);
    if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item: await closeCashSession(parsed.data, ctx.tenantId, auth.email) });
  } catch (err) { return handleError(err); }
}
