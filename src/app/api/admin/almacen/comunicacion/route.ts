import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateChatChannelSchema,
  CrossTenantError,
  MetaFilesDomainError,
  SendChatMessageSchema,
  createChatChannel,
  getCommunicationOverview,
  resolveAdminTenantId,
  sendChatMessage,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    return NextResponse.json({ ok: true, ...(await getCommunicationOverview(tenantId)) });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'COMMS_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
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
    if (raw.action === 'channel') {
      const p = CreateChatChannelSchema.safeParse(raw.data);
      if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
      return NextResponse.json({ ok: true, item: await createChatChannel(p.data, tenantId) }, { status: 201 });
    }
    const p = SendChatMessageSchema.safeParse(raw.action === 'message' ? raw.data : body);
    if (!p.success) return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: p.error.issues }, { status: 400 });
    return NextResponse.json({ ok: true, item: await sendChatMessage(p.data, tenantId) }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    if (err instanceof MetaFilesDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ ok: false, errorCode: 'COMMS_POST_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
