import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireUser } from '@/lib/security/adminGuard';
import {
  AdjustConsignmentSchema,
  CreateEquipmentDisposalSchema,
  CreatePurchaseOrderFromIncidentSchema,
  CreatePurchaseOrderSchema,
  CreateSupplierInvoiceSchema,
  CrossTenantError,
  PurchasingDomainError,
  TransitionPurchaseOrderSchema,
  UpdateSupplierInvoiceSchema,
  adjustConsignment,
  createEquipmentDisposal,
  createPurchaseOrder,
  createPurchaseOrderFromIncident,
  createSupplierInvoice,
  getPurchasingOverview,
  resolvePortalTenantForIdentity,
  transitionPurchaseOrderStatus,
  updateSupplierInvoice,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handlePurchasingError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) {
    return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  }
  if (err instanceof PurchasingDomainError) {
    return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY', message: 'Ya existe un registro con ese código o factura.' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'ERROR_PORTAL_PURCHASING';
  return NextResponse.json({ ok: false, errorCode: 'PORTAL_PURCHASING_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const data = await getPurchasingOverview(ctx.tenantId);
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return handlePurchasingError(err);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const body = (raw ?? {}) as Record<string, unknown>;
  const entity = typeof body.entity === 'string' ? body.entity : '';
  const payload = body.data;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });

    if (entity === 'order') {
      const parsed = CreatePurchaseOrderSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const created = await createPurchaseOrder(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: created }, { status: 201 });
    }
    if (entity === 'order_from_incident') {
      const parsed = CreatePurchaseOrderFromIncidentSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const created = await createPurchaseOrderFromIncident(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: created }, { status: 201 });
    }
    if (entity === 'invoice') {
      const parsed = CreateSupplierInvoiceSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const created = await createSupplierInvoice(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: created }, { status: 201 });
    }
    if (entity === 'disposal') {
      const parsed = CreateEquipmentDisposalSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const created = await createEquipmentDisposal(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: created }, { status: 201 });
    }
    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ENTITY' }, { status: 400 });
  } catch (err) {
    return handlePurchasingError(err);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const body = (raw ?? {}) as Record<string, unknown>;
  const entity = typeof body.entity === 'string' ? body.entity : '';
  const payload = body.data;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });

    if (entity === 'order') {
      const parsed = TransitionPurchaseOrderSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const updated = await transitionPurchaseOrderStatus(parsed.data.id, parsed.data.status, ctx.tenantId);
      return NextResponse.json({ ok: true, item: updated });
    }
    if (entity === 'invoice') {
      const parsed = UpdateSupplierInvoiceSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const updated = await updateSupplierInvoice(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: updated });
    }
    if (entity === 'consignment') {
      const parsed = AdjustConsignmentSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const updated = await adjustConsignment(parsed.data.equipmentId, parsed.data.deltaUnits, ctx.tenantId);
      return NextResponse.json({ ok: true, item: updated });
    }
    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ENTITY' }, { status: 400 });
  } catch (err) {
    return handlePurchasingError(err);
  }
}
