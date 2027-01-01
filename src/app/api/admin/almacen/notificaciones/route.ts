import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  UpdateNotificationPrefSchema,
  ensureDefaultNotificationPreferences,
  resolveAdminTenantId,
  upsertNotificationPreference,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    const userEmail = auth.email ?? 'admin@ear-os.local';
    const preferences = await ensureDefaultNotificationPreferences(tenantId, userEmail);
    return NextResponse.json({ ok: true, tenantId, userEmail, preferences });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'NOTIF_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 }); }
  try {
    const tenantId = await resolveAdminTenantId(request);
    const p = UpdateNotificationPrefSchema.safeParse(body);
    if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, item: await upsertNotificationPreference(p.data, tenantId) });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'NOTIF_PATCH_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
