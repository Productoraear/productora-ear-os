import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireUser } from '@/lib/security/adminGuard';
import { CrossTenantError, resolvePortalTenantForIdentity } from '@/modules/rental-erp/tenant-context';
import { getPortalConfig } from '@/modules/rental-erp/portal-config-service';
import {
  CreateProjectSchema,
  OrdersDocsDomainError,
  UpdateProjectSchema,
  createProject,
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
  const message = err instanceof Error ? err.message : 'PORTAL_PROJECTS_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'PORTAL_PROJECTS_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Trabajos) {
      return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED', message: 'Sección de trabajos desactivada para esta organización.' }, { status: 403 });
    }
    const overview = await getProjectsOverview(ctx.tenantId);
    return NextResponse.json({ ok: true, ...overview });
  } catch (err) {
    return handleError(err);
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

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Trabajos) {
      return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    }
    const body = (raw ?? {}) as Record<string, unknown>;
    const parsed = CreateProjectSchema.safeParse(body.data ?? raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    }
    const item = await createProject(parsed.data, ctx.tenantId);
    return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item }, { status: 201 });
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
    if (!cfg.visibleSections.Trabajos) {
      return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    }
    const body = (raw ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : 'update_project';

    if (action === 'link_order') {
      const projectId = typeof body.projectId === 'string' ? body.projectId : '';
      const orderId = typeof body.orderId === 'string' ? body.orderId : '';
      if (!projectId || !orderId) return NextResponse.json({ ok: false, errorCode: 'IDS_REQUIRED' }, { status: 400 });
      const item = await linkOrderToProject(projectId, orderId, ctx.tenantId);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item });
    }
    if (action === 'unlink_order') {
      const orderId = typeof body.orderId === 'string' ? body.orderId : '';
      if (!orderId) return NextResponse.json({ ok: false, errorCode: 'ID_REQUIRED' }, { status: 400 });
      const item = await unlinkOrderFromProject(orderId, ctx.tenantId);
      return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item });
    }

    const parsed = UpdateProjectSchema.safeParse(body.data ?? raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    }
    const item = await updateProject(parsed.data, ctx.tenantId);
    return NextResponse.json({ ok: true, tenantId: ctx.tenantId, item });
  } catch (err) {
    return handleError(err);
  }
}
