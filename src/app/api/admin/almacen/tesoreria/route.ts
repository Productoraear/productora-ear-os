import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
import {
  CloseCashSessionSchema,
  CreateLedgerAccountSchema,
  CreatePaymentMethodSchema,
  OpenCashSessionSchema,
  RepairsTreasuryDomainError,
  closeCashSession,
  createLedgerAccount,
  createRentalPaymentMethod,
  getTreasuryAdvancedOverview,
  openCashSession,
} from '@/modules/rental-erp/repairs-treasury-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  if (err instanceof RepairsTreasuryDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY', message: 'Registro duplicado.' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'TREASURY_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'TREASURY_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    const overview = await getTreasuryAdvancedOverview(tenantId);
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
    if (action === 'open_cash') {
      const parsed = OpenCashSessionSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await openCashSession(parsed.data, tenantId, auth.email);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'payment_method') {
      const parsed = CreatePaymentMethodSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createRentalPaymentMethod(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'ledger_account') {
      const parsed = CreateLedgerAccountSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createLedgerAccount(parsed.data, tenantId);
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
    const parsed = CloseCashSessionSchema.safeParse(body.data ?? raw);
    if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    const item = await closeCashSession(parsed.data, tenantId, auth.email);
    return NextResponse.json({ ok: true, tenantId, item });
  } catch (err) {
    return handleError(err);
  }
}
