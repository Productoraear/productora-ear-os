import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/security/adminGuard';
import {
  CreateTaskSchema,
  CrossTenantError,
  PlannerCrmDomainError,
  UpdateTaskStatusSchema,
  createTask,
  getPortalConfig,
  listTasksOverview,
  resolvePortalTenantForIdentity,
  updateTaskStatus,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Trabajos) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    return NextResponse.json({ ok: true, ...(await listTasksOverview(ctx.tenantId)) });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_TASKS_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 }); }
  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const p = CreateTaskSchema.safeParse(body);
    if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, item: await createTask(p.data, ctx.tenantId) }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_TASKS_CREATE_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 }); }
  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const p = UpdateTaskStatusSchema.safeParse(body);
    if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, ...(await updateTaskStatus(p.data, ctx.tenantId)) });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    if (err instanceof PlannerCrmDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_TASKS_PATCH_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
