import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
import {
  CreateProjectSchema,
  CreateProjectTypeSchema,
  OrdersDocsDomainError,
  UpdateProjectSchema,
  createProject,
  createProjectType,
  getProjectsOverview,
  linkOrderToProject,
  unlinkOrderFromProject,
  updateProject,
} from '@/modules/rental-erp/orders-docs-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) {
    return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  }
  if (err instanceof OrdersDocsDomainError) {
    return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY', message: 'Registro duplicado.' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'PROJECTS_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'PROJECTS_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const overview = await getProjectsOverview(tenantId);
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
  const action = typeof body.action === 'string' ? body.action : 'project';
  const payload = body.data ?? raw;

  try {
    const tenantId = await resolveAdminTenantId(request);

    if (action === 'project_type') {
      const parsed = CreateProjectTypeSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      }
      const item = await createProjectType(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
    }

    if (action === 'project') {
      const parsed = CreateProjectSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      }
      const item = await createProject(parsed.data, tenantId);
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
  const action = typeof body.action === 'string' ? body.action : 'update_project';

  try {
    const tenantId = await resolveAdminTenantId(request);

    if (action === 'link_order') {
      const projectId = typeof body.projectId === 'string' ? body.projectId : '';
      const orderId = typeof body.orderId === 'string' ? body.orderId : '';
      if (!projectId || !orderId) {
        return NextResponse.json({ ok: false, errorCode: 'IDS_REQUIRED' }, { status: 400 });
      }
      const item = await linkOrderToProject(projectId, orderId, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }

    if (action === 'unlink_order') {
      const orderId = typeof body.orderId === 'string' ? body.orderId : '';
      if (!orderId) {
        return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      }
      const item = await unlinkOrderFromProject(orderId, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }

    if (action === 'update_project') {
      const parsed = UpdateProjectSchema.safeParse(body.data ?? raw);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
      }
      const item = await updateProject(parsed.data, tenantId);
      return NextResponse.json({ ok: true, tenantId, item });
    }

    return NextResponse.json({ ok: false, errorCode: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err) {
    return handleError(err);
  }
}
