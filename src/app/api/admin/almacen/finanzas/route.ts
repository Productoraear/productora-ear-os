import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
import {
  CreateFiscalDocumentSchema,
  CreateTreasuryAccountSchema,
  FinanceDomainError,
  RecordPaymentLinkSchema,
  SepaXmlRequestSchema,
  SetFiscalPeriodLockSchema,
  UpsertFiscalSettingsSchema,
  UpsertTaxProfileSchema,
  createFiscalDocument,
  createTreasuryAccount,
  generateSepaXml,
  getFinanceOverview,
  recordRentalPaymentLink,
  rectifyFiscalDocument,
  setFiscalPeriodLock,
  upsertCompanyFiscalSettings,
  upsertTaxProfile,
  validateFiscalDocument,
  voidFiscalDocument,
} from '@/modules/rental-erp/finance-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleFinanceError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) {
    return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  }
  if (err instanceof FinanceDomainError) {
    return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY', message: 'Registro fiscal duplicado.' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'FINANCE_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'FINANCE_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const overview = await getFinanceOverview(tenantId);
    return NextResponse.json({ ok: true, ...overview });
  } catch (err) {
    return handleFinanceError(err);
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
  const action = typeof body.action === 'string' ? body.action : '';
  const payload = body.data;

  try {
    const tenantId = await resolveAdminTenantId(request);

    if (action === 'settings') {
      const parsed = UpsertFiscalSettingsSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await upsertCompanyFiscalSettings(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'tax_profile') {
      const parsed = UpsertTaxProfileSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await upsertTaxProfile(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'treasury_account') {
      const parsed = CreateTreasuryAccountSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createTreasuryAccount(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'fiscal_document') {
      const parsed = CreateFiscalDocumentSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createFiscalDocument(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'payment_link') {
      const parsed = RecordPaymentLinkSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await recordRentalPaymentLink(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'period_lock') {
      const parsed = SetFiscalPeriodLockSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await setFiscalPeriodLock(parsed.data, tenantId, auth.email);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'sepa_xml') {
      const parsed = SepaXmlRequestSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const xml = generateSepaXml(parsed.data);
      return NextResponse.json({ ok: true, tenantId, type: parsed.data.type, xml });
    }

    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) {
    return handleFinanceError(err);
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
  const id = typeof body.id === 'string' ? body.id : '';

  try {
    const tenantId = await resolveAdminTenantId(request);
    if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });

    if (action === 'validate_document') {
      const item = await validateFiscalDocument(id, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'rectify_document') {
      const item = await rectifyFiscalDocument(id, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'void_document') {
      const reason = typeof body.reason === 'string' ? body.reason : undefined;
      const item = await voidFiscalDocument(id, reason, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) {
    return handleFinanceError(err);
  }
}
