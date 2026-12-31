import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
import {
  UpdatePortalConfigSchema,
  getPortalConfig,
  updatePortalConfig,
} from '@/modules/rental-erp/portal-config-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const config = await getPortalConfig(tenantId);
    return NextResponse.json({ ok: true, config });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'PORTAL_CONFIG_ERROR';
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_CONFIG_ERROR', message }, { status: 500 });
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

  const parsed = UpdatePortalConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
  }

  try {
    const tenantId = await resolveAdminTenantId(request);
    const config = await updatePortalConfig(parsed.data, tenantId);
    return NextResponse.json({ ok: true, config });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'PORTAL_CONFIG_ERROR';
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_CONFIG_ERROR', message }, { status: 500 });
  }
}
