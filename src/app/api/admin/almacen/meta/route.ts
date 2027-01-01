import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  AssignTagSchema,
  CreateCustomFieldDefSchema,
  CreateNoteSchema,
  CreateTagSchema,
  CrossTenantError,
  MetaFilesDomainError,
  SetCustomFieldValueSchema,
  UpsertCreationFormConfigSchema,
  assignTag,
  createCustomFieldDefinition,
  createNoteWithMentions,
  createTag,
  getMetaOverview,
  resolveAdminTenantId,
  setCustomFieldValue,
  upsertCreationFormConfig,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    return NextResponse.json({ ok: true, ...(await getMetaOverview(tenantId)) });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'META_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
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
    if (raw.action === 'custom_field') {
      const p = CreateCustomFieldDefSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await createCustomFieldDefinition(p.data, tenantId, auth.email ?? undefined) }, { status: 201 });
    }
    if (raw.action === 'field_value') {
      const p = SetCustomFieldValueSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await setCustomFieldValue(p.data, tenantId) });
    }
    if (raw.action === 'creation_form') {
      const p = UpsertCreationFormConfigSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await upsertCreationFormConfig(p.data, tenantId) });
    }
    if (raw.action === 'tag') {
      const p = CreateTagSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await createTag(p.data, tenantId) }, { status: 201 });
    }
    if (raw.action === 'assign_tag') {
      const p = AssignTagSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await assignTag(p.data, tenantId) });
    }
    if (raw.action === 'note') {
      const p = CreateNoteSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await createNoteWithMentions(p.data, tenantId) }, { status: 201 });
    }
    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    if (err instanceof MetaFilesDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, errorCode: 'META_CREATE_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
