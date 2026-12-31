import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
import { FinanceDomainError } from '@/modules/rental-erp/finance-service';
import {
  CreateContractSchema,
  CreateCreditNoteSchema,
  CreateProformaSchema,
  CreateQuoteSchema,
  OrdersDocsDomainError,
  SignContractSchema,
  UpdateQuoteStatusSchema,
  convertQuoteOrProformaToInvoice,
  convertQuoteToProforma,
  createContract,
  createCreditNote,
  createProforma,
  createQuote,
  createQuoteRevision,
  getSalesDocumentsOverview,
  signContract,
  transitionContract,
  updateQuoteStatus,
  validateCreditNote,
  voidCreditNote,
} from '@/modules/rental-erp/orders-docs-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) {
    return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  }
  if (err instanceof OrdersDocsDomainError || err instanceof FinanceDomainError) {
    return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY', message: 'Documento duplicado.' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'SALES_DOCS_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'SALES_DOCS_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const overview = await getSalesDocumentsOverview(tenantId);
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
  const action = typeof body.action === 'string' ? body.action : '';
  const payload = body.data;

  try {
    const tenantId = await resolveAdminTenantId(request);

    if (action === 'quote') {
      const parsed = CreateQuoteSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createQuote(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'proforma') {
      const parsed = CreateProformaSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createProforma(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'contract') {
      const parsed = CreateContractSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createContract(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }
    if (action === 'credit_note') {
      const parsed = CreateCreditNoteSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await createCreditNote(parsed.data, tenantId);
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
  const id = typeof body.id === 'string' ? body.id : '';

  try {
    const tenantId = await resolveAdminTenantId(request);

    if (action === 'quote_revision') {
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const item = await createQuoteRevision(id, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'quote_status') {
      const parsed = UpdateQuoteStatusSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await updateQuoteStatus(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'quote_to_proforma') {
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const item = await convertQuoteToProforma(id, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'quote_to_invoice') {
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const item = await convertQuoteOrProformaToInvoice('quote', id, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'proforma_to_invoice') {
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const item = await convertQuoteOrProformaToInvoice('proforma', id, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'contract_sign') {
      const parsed = SignContractSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await signContract(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'contract_validate' || action === 'contract_void' || action === 'contract_cancel') {
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const target = action === 'contract_validate' ? 'validate' : action === 'contract_void' ? 'void' : 'cancel';
      const item = await transitionContract(id, target, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'credit_note_validate') {
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const item = await validateCreditNote(id, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }
    if (action === 'credit_note_void') {
      if (!id) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const item = await voidCreditNote(id, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }

    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) {
    return handleError(err);
  }
}
