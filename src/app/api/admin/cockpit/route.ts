import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { buildAdminCockpitSnapshot } from '@/lib/admin/cockpit-aggregator';
import { requireAdmin } from '@/lib/security/adminGuard';

/**
 * SEC-2 · Matriz de autorización
 *   role  : admin (solo sesión admin válida)
 *   tenant: ear-os
 * La autorización se comprueba en el servidor, nunca en el cliente (SEC-1).
 *
 * Endurecimiento: antes esta ruta replicaba a mano la comprobación de cookies de
 * `src/middleware.ts` (`hasValidAdminSession`), que aceptaba cualquier `__session`
 * sin verificar el token. Ahora delega en `requireAdmin`, la única fuente de
 * verdad de autorización del servidor (verifyIdToken + rol ADMIN).
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  // SEC-1 · La ruta nace cerrada: el caso negativo se escribe antes del camino feliz.
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  // Fail-closed sin base de datos configurada (el esquema usa POSTGRES_PRISMA_URL).
  if (!process.env.POSTGRES_PRISMA_URL) {
    return NextResponse.json({ ok: false, error: 'database_not_configured' }, { status: 503 });
  }

  const snapshot = await buildAdminCockpitSnapshot();

  // AF-1 / AF-5 · Si la sonda no pudo ejecutarse, jamás devolvemos OK.
  if (!snapshot.probed) {
    return NextResponse.json(
      { ok: false, error: 'database_unavailable', data: { dbFailure: snapshot.dbFailure } },
      { status: 503 },
    );
  }

  return NextResponse.json(
    { ok: true, data: snapshot },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
