import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  AssignPlannerResourceSchema,
  CreateHourTypeSchema,
  CreateStaffTeamSchema,
  CrossTenantError,
  PlannerCrmDomainError,
  UpdateStaffExtendedSchema,
  UpsertLeaveBalanceSchema,
  assignPlannerResource,
  createHourType,
  createStaffTeam,
  getPlannerGanttOverview,
  publishUnsentAssignments,
  resolveAdminTenantId,
  updateStaffMemberExtended,
  upsertLeaveBalance,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PublishSchema = z.object({ action: z.literal('publish_unsent'), assignmentIds: z.array(z.string()).optional() }).strict();

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    const data = await getPlannerGanttOverview(tenantId);
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'PLANNER_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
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
    if (raw.action === 'team') {
      const p = CreateStaffTeamSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await createStaffTeam(p.data, tenantId) }, { status: 201 });
    }
    if (raw.action === 'hour_type') {
      const p = CreateHourTypeSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await createHourType(p.data, tenantId) }, { status: 201 });
    }
    if (raw.action === 'leave_balance') {
      const p = UpsertLeaveBalanceSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await upsertLeaveBalance(p.data, tenantId) }, { status: 201 });
    }
    const pub = PublishSchema.safeParse(body);
    if (pub.success) {
      return NextResponse.json({ ok: true, ...(await publishUnsentAssignments(tenantId, pub.data.assignmentIds)) });
    }
    const payload = raw.action === 'assign' ? raw.data : body;
    const p = AssignPlannerResourceSchema.safeParse(payload);
    if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, item: await assignPlannerResource(p.data, tenantId) }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    if (err instanceof PlannerCrmDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, errorCode: 'PLANNER_CREATE_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 }); }
  try {
    const tenantId = await resolveAdminTenantId(request);
    const p = UpdateStaffExtendedSchema.safeParse(body);
    if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, item: await updateStaffMemberExtended(p.data, tenantId) });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    if (err instanceof PlannerCrmDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, errorCode: 'PLANNER_PATCH_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
