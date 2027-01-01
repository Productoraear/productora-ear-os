import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateDocumentTemplateSchema,
  UpsertIntegrationSchema,
  createDocumentTemplate,
  getRentalAnalyticsOverview,
  listDocumentTemplatesAndIntegrations,
  resolveAdminTenantId,
  upsertIntegrationConnection,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    const [analytics, extra] = await Promise.all([
      getRentalAnalyticsOverview(tenantId),
      listDocumentTemplatesAndIntegrations(tenantId),
    ]);
    return NextResponse.json({ ok: true, ...analytics, templates: extra.templates, integrations: extra.integrations });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'ANALYTICS_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 }); }
  try {
    const tenantId = await resolveAdminTenantId(request);
    const raw = (body ?? {}) as Record<string, unknown>;
    if (raw.action === 'integration') {
      const p = UpsertIntegrationSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await upsertIntegrationConnection(p.data, tenantId) });
    }
    const p = CreateDocumentTemplateSchema.safeParse(raw.action === 'template' ? raw.data : body);
    if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, item: await createDocumentTemplate(p.data, tenantId) }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'ANALYTICS_POST_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
