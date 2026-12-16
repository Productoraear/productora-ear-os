import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import {
  getVarenoEditorialConfig,
  saveVarenoEditorialConfig,
  VarenoEditorialConfigSchema,
} from '@/lib/config/vareno-editorial-config';
import { requireAdmin } from '@/lib/security/adminGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const config = getVarenoEditorialConfig();
  return NextResponse.json(
    { ok: true, config },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const traceId = randomUUID();

  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = VarenoEditorialConfigSchema.partial().safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: parsed.error.issues[0]?.message ?? 'Configuración inválida.',
          traceId,
        },
        { status: 400 }
      );
    }

    const updated = saveVarenoEditorialConfig(parsed.data);
    return NextResponse.json({ ok: true, config: updated, traceId });
  } catch (err: unknown) {
    console.error('[VARENO_CONFIG_PATCH]', traceId, err);
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'VARENO_CONFIG_ERROR',
        error: 'Error al guardar la configuración editorial.',
        traceId,
      },
      { status: 500 }
    );
  }
}
