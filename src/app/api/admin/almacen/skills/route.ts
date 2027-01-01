import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateAiSkillSchema,
  CrossTenantError,
  RunAiSkillSchema,
  WorkflowsApiDomainError,
  applyAiProposal,
  createCustomAiSkill,
  listAiSkillsAndProposals,
  resolveAdminTenantId,
  runAiSkill,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ApplySchema = z.object({ action: z.literal('apply'), proposalId: z.string().min(1) }).strict();

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    return NextResponse.json({ ok: true, ...(await listAiSkillsAndProposals(tenantId)) });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'SKILLS_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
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
    if (raw.action === 'run') {
      const p = RunAiSkillSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, proposal: await runAiSkill(p.data, tenantId) }, { status: 201 });
    }
    const app = ApplySchema.safeParse(body);
    if (app.success) {
      return NextResponse.json({ ok: true, proposal: await applyAiProposal(app.data.proposalId, tenantId, auth.email ?? undefined) });
    }
    const p = CreateAiSkillSchema.safeParse(raw.action === 'skill' ? raw.data : body);
    if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, item: await createCustomAiSkill(p.data, tenantId) }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    if (err instanceof WorkflowsApiDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, errorCode: 'SKILLS_POST_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
