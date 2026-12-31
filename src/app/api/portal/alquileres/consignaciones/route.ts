import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/security/adminGuard';
import { CrossTenantError, resolvePortalTenantForIdentity } from '@/modules/rental-erp/tenant-context';
import { getPortalConfig } from '@/modules/rental-erp/portal-config-service';
import {
  CreateConsignmentSettlementSchema,
  CreatePurchaseRequestSchema,
  RepairsTreasuryDomainError,
  createAndSettleConsignment,
  createPurchaseRequest,
  getConsignmentsAndRequestsOverview,
} from '@/modules/rental-erp/repairs-treasury-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  if (err instanceof RepairsTreasuryDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  return NextResponse.json({ ok: false, errorCode: 'PORTAL_CONSIGNMENTS_ERROR' }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Material) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    return NextResponse.json({ ok: true, ...(await getConsignmentsAndRequestsOverview(ctx.tenantId)) });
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
    if (!cfg.visibleSections.Material) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    const body = (raw ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';
    if (action === 'settlement') {
      const parsed = CreateConsignmentSettlementSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item: await createAndSettleConsignment(parsed.data, ctx.tenantId) }, { status: 201 });
    }
    if (action === 'purchase_request') {
      const parsed = CreatePurchaseRequestSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item: await createPurchaseRequest(parsed.data, ctx.tenantId) }, { status: 201 });
    }
    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) { return handleError(err); }
}
