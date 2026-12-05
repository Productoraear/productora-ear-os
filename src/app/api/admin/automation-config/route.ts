import { NextRequest, NextResponse } from 'next/server';
import {
  getConsolidatedAutomationConfig,
  patchConsolidatedAutomationConfig,
  AutomationConfigPatchSchema
} from '@/lib/admin/automation-config-ssot';
import { requireAdmin } from '@/lib/security/adminGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 🔐 SEC-1 / SEC-2 · La ruta nace cerrada.
 * `requireAdmin` se ejecuta antes de tocar cualquier configuración: sin sesión
 * admin válida la respuesta es 401 (o 403 sin rol ADMIN). Default-deny.
 */

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const data = await getConsolidatedAutomationConfig();
    return NextResponse.json(
      {
        success: true,
        ...data,
        timestamp: new Date().toISOString()
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('[/api/admin/automation-config] Error GET:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'INTERNAL_SERVER_ERROR'
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = AutomationConfigPatchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'INVALID_PAYLOAD',
          issues: parsed.error.issues
        },
        { status: 400 }
      );
    }

    const result = await patchConsolidatedAutomationConfig(parsed.data);
    return NextResponse.json(
      {
        ...result,
        timestamp: new Date().toISOString()
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('[/api/admin/automation-config] Error PATCH:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'INTERNAL_SERVER_ERROR'
      },
      { status: 500 }
    );
  }
}
