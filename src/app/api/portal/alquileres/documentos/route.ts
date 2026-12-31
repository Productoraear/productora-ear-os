import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireUser } from '@/lib/security/adminGuard';
import { CrossTenantError, resolvePortalTenantForIdentity } from '@/modules/rental-erp/tenant-context';
import { getPortalConfig } from '@/modules/rental-erp/portal-config-service';
import { FinanceDomainError } from '@/modules/rental-erp/finance-service';
import {
  OrdersDocsDomainError,
  SignContractSchema,
  UpdateQuoteStatusSchema,
  getSalesDocumentsOverview,
  signContract,
  updateQuoteStatus,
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
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'PORTAL_DOCS_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'PORTAL_DOCS_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const [cfg, docs] = await Promise.all([
      getPortalConfig(ctx.tenantId),
      getSalesDocumentsOverview(ctx.tenantId),
    ]);

    return NextResponse.json({
      ok: true,
      tenantId: ctx.tenantId,
      quotes: cfg.visibleSections.Presupuestos ? docs.quotes : [],
      proformas: cfg.visibleSections.Proformas ? docs.proformas : [],
      contracts: cfg.visibleSections.Contratos ? docs.contracts : [],
      creditNotes: cfg.visibleSections.Abonos ? docs.creditNotes : [],
      invoices: cfg.visibleSections.Facturas ? docs.invoices : [],
      digitalSignatureEnabled: cfg.digitalSignatureEnabled,
    });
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

    const body = (raw ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';

    if (action === 'contract_sign') {
      if (!cfg.visibleSections.Contratos || !cfg.digitalSignatureEnabled) {
        return NextResponse.json(
          { ok: false, errorCode: 'DIGITAL_SIGNATURE_DISABLED', message: 'La firma digital está desactivada para esta organización.' },
          { status: 403 },
        );
      }
      const parsed = SignContractSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await signContract(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item });
    }

    if (action === 'quote_confirm') {
      if (!cfg.visibleSections.Presupuestos) {
        return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
      }
      const parsed = UpdateQuoteStatusSchema.safeParse(body.data);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const item = await updateQuoteStatus({ id: parsed.data.id, operativeStatus: parsed.data.operativeStatus }, ctx.tenantId);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item });
    }

    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) {
    return handleError(err);
  }
}
