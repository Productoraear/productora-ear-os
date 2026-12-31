import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/security/adminGuard';
import {
  CreateLeaveRequestSchema,
  CreateStaffAssignmentSchema,
  CreateStaffMemberSchema,
  CreateTimeRegistrationSchema,
  CrossTenantError,
  StaffDomainError,
  UpdateLeaveRequestStatusSchema,
  UpdateStaffAssignmentStatusSchema,
  UpdateStaffMemberSchema,
  UpdateTimeRegistrationApprovalSchema,
  UpsertMemberRolePresetSchema,
  assignMemberRolePreset,
  createLeaveRequest,
  createStaffAssignment,
  createStaffMember,
  createTimeRegistration,
  getStaffOverview,
  resolvePortalTenantForIdentity,
  updateLeaveRequestStatus,
  updateStaffAssignmentStatus,
  updateStaffMember,
  updateTimeRegistrationApproval,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleStaffError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) {
    return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  }
  if (err instanceof StaffDomainError) {
    return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : 'ERROR_PORTAL_STAFF';
  return NextResponse.json({ ok: false, errorCode: 'PORTAL_STAFF_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) {
      return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    }
    const data = await getStaffOverview(ctx.tenantId);
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return handleStaffError(err);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const body = (raw ?? {}) as Record<string, unknown>;
  const entity = typeof body.entity === 'string' ? body.entity : '';
  const payload = body.data;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) {
      return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    }
    if (entity === 'staff') {
      const parsed = CreateStaffMemberSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const created = await createStaffMember(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: created }, { status: 201 });
    }
    if (entity === 'assignment') {
      const parsed = CreateStaffAssignmentSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const created = await createStaffAssignment(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: created }, { status: 201 });
    }
    if (entity === 'time') {
      const parsed = CreateTimeRegistrationSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const created = await createTimeRegistration(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: created }, { status: 201 });
    }
    if (entity === 'leave') {
      const parsed = CreateLeaveRequestSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const created = await createLeaveRequest(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: created }, { status: 201 });
    }
    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ENTITY' }, { status: 400 });
  } catch (err) {
    return handleStaffError(err);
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

  const body = (raw ?? {}) as Record<string, unknown>;
  const entity = typeof body.entity === 'string' ? body.entity : '';
  const payload = body.data;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) {
      return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    }
    if (entity === 'staff') {
      const parsed = UpdateStaffMemberSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const updated = await updateStaffMember(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: updated });
    }
    if (entity === 'assignment') {
      const parsed = UpdateStaffAssignmentStatusSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const updated = await updateStaffAssignmentStatus(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: updated });
    }
    if (entity === 'time') {
      const parsed = UpdateTimeRegistrationApprovalSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const updated = await updateTimeRegistrationApproval(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: updated });
    }
    if (entity === 'leave') {
      const parsed = UpdateLeaveRequestStatusSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const updated = await updateLeaveRequestStatus(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: updated });
    }
    if (entity === 'role') {
      const parsed = UpsertMemberRolePresetSchema.safeParse(payload);
      if (!parsed.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      const updated = await assignMemberRolePreset(parsed.data, ctx.tenantId);
      return NextResponse.json({ ok: true, item: updated });
    }
    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ENTITY' }, { status: 400 });
  } catch (err) {
    return handleStaffError(err);
  }
}
