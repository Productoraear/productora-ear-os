import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/security/adminGuard';
import { CrossTenantError, resolvePortalTenantForIdentity } from '@/modules/rental-erp/tenant-context';
import { getPortalConfig } from '@/modules/rental-erp/portal-config-service';
import {
  CreateRepairTicketSchema,
  RepairsTreasuryDomainError,
  convertRepairTicket,
  createRepairTicket,
  listRepairTicketsOverview,
  updateRepairTicketStatus,
  UpdateRepairTicketStatusSchema,
} from '@/modules/rental-erp/repairs-treasury-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  if (err instanceof RepairsTreasuryDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  return NextResponse.json({ ok: false, errorCode: 'PORTAL_REPAIRS_ERROR' }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Material) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    return NextResponse.json({ ok: true, ...(await listRepairTicketsOverview(ctx.tenantId)) });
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
    const parsed = CreateRepairTicketSchema.safeParse(body.data ?? raw);
    if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item: await createRepairTicket(parsed.data, ctx.tenantId) }, { status: 201 });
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
    if (!cfg.visibleSections.Material) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    const body = (raw ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : 'status';
    const id = typeof body.id === 'string' ? body.id : '';
    if (action === 'convert_invoice' || action === 'convert_quote' || action === 'convert_po') {
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const target = action === 'convert_invoice' ? 'invoice' : action === 'convert_quote' ? 'quote' : 'purchase_order';
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, result: await convertRepairTicket(id, target, ctx.tenantId) });
    }
    const parsed = UpdateRepairTicketStatusSchema.safeParse(body.data ?? raw);
    if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item: await updateRepairTicketStatus(parsed.data, ctx.tenantId) });
  } catch (err) { return handleError(err); }
}
