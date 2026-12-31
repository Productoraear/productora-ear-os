import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireUser } from '@/lib/security/adminGuard';
import { CrossTenantError, resolvePortalTenantForIdentity } from '@/modules/rental-erp/tenant-context';
import { getPortalConfig } from '@/modules/rental-erp/portal-config-service';
import {
  CreateSerializedItemSchema,
  CreateStockTransferSchema,
  RecordStockAdditionSchema,
  RecordStockCountSchema,
  SpacesStockDomainError,
  UpdateSerializedItemSchema,
  createAndExecuteStockTransfer,
  createSerializedItem,
  getStockOperationsOverview,
  recordStockAddition,
  recordStockCount,
  updateSerializedItem,
} from '@/modules/rental-erp/spaces-stock-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  if (err instanceof SpacesStockDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'PORTAL_STOCK_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'PORTAL_STOCK_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Material) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    const overview = await getStockOperationsOverview(ctx.tenantId);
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
    if (!cfg.visibleSections.Material) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    const body = (raw ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';
    const payload = body.data;
    if (action === 'serialized') {
      const parsed = CreateSerializedItemSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createSerializedItem(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item }, { status: 201 });
    }
    if (action === 'addition') {
      const parsed = RecordStockAdditionSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await recordStockAddition(parsed.data, ctx.tenantId, auth.email);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item }, { status: 201 });
    }
    if (action === 'count') {
      const parsed = RecordStockCountSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await recordStockCount(parsed.data, ctx.tenantId, auth.email);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item }, { status: 201 });
    }
    if (action === 'transfer') {
      const parsed = CreateStockTransferSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createAndExecuteStockTransfer(parsed.data, ctx.tenantId, auth.email);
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
    if (!cfg.visibleSections.Material) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    const body = (raw ?? {}) as Record<string, unknown>;
    const parsed = UpdateSerializedItemSchema.safeParse(body.data ?? raw);
    if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    const item = await updateSerializedItem(parsed.data, ctx.tenantId);
    return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item });
  } catch (err) {
    return handleError(err);
  }
}
