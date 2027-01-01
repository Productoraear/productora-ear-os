import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  AddRelatedContactSchema,
  CreateContactSchema,
  CrossTenantError,
  PlannerCrmDomainError,
  addRelatedContact,
  createContact,
  listContactsOverview,
  resolveAdminTenantId,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    return NextResponse.json({ ok: true, ...(await listContactsOverview(tenantId)) });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'CONTACTS_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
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
    if (raw.action === 'related') {
      const p = AddRelatedContactSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await addRelatedContact(p.data, tenantId) }, { status: 201 });
    }
    const p = CreateContactSchema.safeParse(raw.action === 'contact' ? raw.data : body);
    if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, item: await createContact(p.data, tenantId) }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    if (err instanceof PlannerCrmDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, errorCode: 'CONTACTS_CREATE_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
