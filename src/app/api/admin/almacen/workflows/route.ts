import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateWorkflowSchema,
  CrossTenantError,
  WorkflowsApiDomainError,
  createWorkflowFromInput,
  executeWorkflowRun,
  instantiateWorkflowTemplate,
  listWorkflowsOverview,
  resolveAdminTenantId,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const TemplateSchema = z.object({ action: z.literal('instantiate'), templateId: z.string().min(1) }).strict();
const RunSchema = z.object({ action: z.literal('run'), workflowId: z.string().min(1), simulateFailure: z.boolean().optional() }).strict();

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    return NextResponse.json({ ok: true, ...(await listWorkflowsOverview(tenantId)) });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'WORKFLOWS_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 }); }
  try {
    const tenantId = await resolveAdminTenantId(request);
    const tpl = TemplateSchema.safeParse(body);
    if (tpl.success) {
      return NextResponse.json({ ok: true, item: await instantiateWorkflowTemplate(tpl.data.templateId, tenantId) }, { status: 201 });
    }
    const run = RunSchema.safeParse(body);
    if (run.success) {
      return NextResponse.json({ ok: true, run: await executeWorkflowRun(run.data.workflowId, tenantId, {}, Boolean(run.data.simulateFailure)) }, { status: 201 });
    }
    const p = CreateWorkflowSchema.safeParse(body);
    if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, item: await createWorkflowFromInput(p.data, tenantId) }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    if (err instanceof WorkflowsApiDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, errorCode: 'WORKFLOWS_POST_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
