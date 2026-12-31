import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
import {
  AddIncidentCommentSchema,
  CreateRepairTicketSchema,
  RepairsTreasuryDomainError,
  UpdateRepairTicketStatusSchema,
  addIncidentComment,
  convertRepairTicket,
  createRepairTicket,
  listRepairTicketsOverview,
  updateRepairTicketStatus,
} from '@/modules/rental-erp/repairs-treasury-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  if (err instanceof RepairsTreasuryDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  const message = err instanceof Error ? err.message : 'REPAIRS_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'REPAIRS_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    const overview = await listRepairTicketsOverview(tenantId);
    return NextResponse.json({ ok: true, ...overview });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 }); }
  try {
    const tenantId = await resolveAdminTenantId(request);
    const body = (raw ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : 'ticket';
    if (action === 'comment') {
      const parsed = AddIncidentCommentSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await addIncidentComment(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    const parsed = CreateRepairTicketSchema.safeParse(body.data ?? raw);
    if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    const item = await createRepairTicket(parsed.data, tenantId);
    return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 }); }
  try {
    const tenantId = await resolveAdminTenantId(request);
    const body = (raw ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : 'status';
    const id = typeof body.id === 'string' ? body.id : '';
    if (action === 'convert_invoice' || action === 'convert_quote' || action === 'convert_po') {
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const target = action === 'convert_invoice' ? 'invoice' : action === 'convert_quote' ? 'quote' : 'purchase_order';
      const result = await convertRepairTicket(id, target, tenantId);
      return NextResponse.json({ ok: true, tenantId, result });
    }
    const parsed = UpdateRepairTicketStatusSchema.safeParse(body.data ?? raw);
    if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    const item = await updateRepairTicketStatus(parsed.data, tenantId);
    return NextResponse.json({ ok: true, tenantId, item });
  } catch (err) {
    return handleError(err);
  }
}
