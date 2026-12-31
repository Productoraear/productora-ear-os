import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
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
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY', message: 'Número de trabajo duplicado.' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'ORDERS_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'ORDERS_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const overview = await getOrdersOverview(tenantId);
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

  const body = (raw ?? {}) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action : 'order';
  const payload = body.data ?? raw;

  try {
    const tenantId = await resolveAdminTenantId(request);

    if (action === 'order') {
      const parsed = CreateOrderSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      }
      const item = await createOrder(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }

    if (action === 'line') {
      const parsed = AddOrderLineSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      }
      const item = await addOrderLine(parsed.data, tenantId);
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
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const body = (raw ?? {}) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action : '';

  try {
    const tenantId = await resolveAdminTenantId(request);

    if (action === 'transition_line') {
      const parsed = TransitionOrderLineSchema.safeParse(body.data);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      }
      const item = await transitionOrderLineStatus(parsed.data, tenantId, auth.email);
      return NextResponse.json({ ok: true, tenantId, item });
    }

    if (action === 'register_returns') {
      const parsed = RegisterLineReturnsSchema.safeParse(body.data);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      }
      const item = await registerOrderLineReturns(parsed.data, tenantId, auth.email);
      return NextResponse.json({ ok: true, tenantId, item });
    }

    if (action === 'reserve' || action === 'unreserve' || action === 'cancel' || action === 'archive') {
      const id = typeof body.id === 'string' ? body.id : '';
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const item = await bulkTransitionOrderStatus(id, action, tenantId, auth.email);
      return NextResponse.json({ ok: true, tenantId, item });
    }

    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) {
    return handleError(err);
  }
}
