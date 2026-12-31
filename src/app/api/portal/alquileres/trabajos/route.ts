import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireUser } from '@/lib/security/adminGuard';
import { CrossTenantError, resolvePortalTenantForIdentity } from '@/modules/rental-erp/tenant-context';
import { getPortalConfig } from '@/modules/rental-erp/portal-config-service';
import {
  AddOrderLineSchema,
  CreateOrderSchema,
  OrdersDocsDomainError,
  RegisterLineReturnsSchema,
  TransitionOrderLineSchema,
  addOrderLine,
  bulkTransitionOrderStatus,
  createOrder,
  getOrdersOverview,
  registerOrderLineReturns,
  transitionOrderLineStatus,
} from '@/modules/rental-erp/orders-docs-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) {
    return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  }
  if (err instanceof OrdersDocsDomainError) {
    return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY', message: 'Trabajo duplicado.' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'PORTAL_ORDERS_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'PORTAL_ORDERS_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Trabajos) {
      return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    }
    const overview = await getOrdersOverview(ctx.tenantId);
    return NextResponse.json({ ok: true, ...overview });
  } catch (err) {
    return handleError(err);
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

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Trabajos) {
      return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    }
    const body = (raw ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : 'order';
    const payload = body.data ?? raw;

    if (action === 'order') {
      const parsed = CreateOrderSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createOrder(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item }, { status: 201 });
    }
    if (action === 'line') {
      const parsed = AddOrderLineSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await addOrderLine(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item }, { status: 201 });
    }
    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) {
    return handleError(err);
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

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Trabajos) {
      return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    }
    const body = (raw ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';

    if (action === 'transition_line') {
      const parsed = TransitionOrderLineSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await transitionOrderLineStatus(parsed.data, ctx.tenantId, auth.email);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item });
    }
    if (action === 'register_returns') {
      const parsed = RegisterLineReturnsSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await registerOrderLineReturns(parsed.data, ctx.tenantId, auth.email);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item });
    }
    if (action === 'reserve' || action === 'unreserve' || action === 'cancel' || action === 'archive') {
      const id = typeof body.id === 'string' ? body.id : '';
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const item = await bulkTransitionOrderStatus(id, action, ctx.tenantId, auth.email);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item });
    }

    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) {
    return handleError(err);
  }
}
