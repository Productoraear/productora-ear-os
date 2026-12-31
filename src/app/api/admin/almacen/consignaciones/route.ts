import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
import {
  AddPurchaseOrderLineSchema,
  CreateConsignmentSettlementSchema,
  CreateCustomPoTypeSchema,
  CreatePurchaseRequestSchema,
  RepairsTreasuryDomainError,
  addPurchaseOrderLine,
  convertPurchaseRequestToPo,
  createAndSettleConsignment,
  createPurchaseOrderCustomType,
  createPurchaseRequest,
  getConsignmentsAndRequestsOverview,
  reverseConsignmentSettlement,
  togglePurchaseOrderLock,
  voidSupplierInvoice,
} from '@/modules/rental-erp/repairs-treasury-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  if (err instanceof RepairsTreasuryDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY', message: 'Registro duplicado.' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'CONSIGNMENTS_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'CONSIGNMENTS_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    const overview = await getConsignmentsAndRequestsOverview(tenantId);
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
    const action = typeof body.action === 'string' ? body.action : '';
    if (action === 'settlement') {
      const parsed = CreateConsignmentSettlementSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createAndSettleConsignment(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'purchase_request') {
      const parsed = CreatePurchaseRequestSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createPurchaseRequest(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'custom_po_type') {
      const parsed = CreateCustomPoTypeSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createPurchaseOrderCustomType(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'po_line') {
      const parsed = AddPurchaseOrderLineSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await addPurchaseOrderLine(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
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
    const action = typeof body.action === 'string' ? body.action : '';
    const id = typeof body.id === 'string' ? body.id : '';
    if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
    if (action === 'reverse_settlement') {
      const item = await reverseConsignmentSettlement(id, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'convert_request') {
      const item = await convertPurchaseRequestToPo(id, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'lock_po' || action === 'unlock_po') {
      const item = await togglePurchaseOrderLock(id, action === 'lock_po', tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'void_supplier_invoice') {
      const reason = typeof body.reason === 'string' ? body.reason : undefined;
      const item = await voidSupplierInvoice(id, reason, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) {
    return handleError(err);
  }
}
