/**
 * CAREER OS · OAuth CONNECT (W53_T04) — ruta canónica.
 * GET /api/artist/career/connect/[provider]?artist=<artistId>
 *
 * Cáscara delgada: toda la seguridad (state HMAC + TTL 10 min) vive en
 * `src/lib/career/oauth-flow.ts`. Esta ruta solo traduce HTTP ↔ motor.
 *
 * W53_T06b (cierre de la deuda AS-2 `DECLARED_DEBT`):
 *   1. `requireUser` — sin sesión verificada por Firebase no se firma ningún
 *      `state`: 401 antes de tocar red o base.
 *   2. TITULARIDAD — el `?artist=` del cliente solo se acepta si es el
 *      `artistProfile` de la cuenta autenticada (`resolveCareerOwner`); si no,
 *      403. Antes cualquier anónimo generaba un `state` con el `artist` que
 *      quisiera y el callback escribía en `PlatformConnection` de otro.
 *   3. ADAPTADOR REGISTRADO — el proveedor debe tener conector cableado
 *      (`OAUTH_ADAPTERS`). Sin conector: 501, nunca un redirect decorativo.
 *
 * Respuestas honestas (default-deny, SEC-1):
 *   302 → proveedor (URL https con `state` firmado)
 *   400 → proveedor fuera de OAuth o parámetros inválidos (JSON, sin redirect)
 *   401 → sin sesión verificable
 *   403 → el `artist` pedido no pertenece a la cuenta autenticada
 *   404 → plataforma fuera del SSOT
 *   501 → plataforma OAuth sin conector registrado todavía (W53_T07..W53_T11)
 *   503 → sin `CAREER_OAUTH_STATE_SECRET`: no se firma nada
 */
import { NextResponse } from 'next/server';

import { prisma } from '@/lib/prisma';
import {
  OAuthFlowError,
  startConnect,
  toOAuthFlowError,
  type OAuthPersistHandle,
  type OAuthProviderAdapter,
} from '@/lib/career/oauth-flow';
import { resolveCareerOwner } from '@/lib/career/owner-guard';
import { requireUser } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Registro de adaptadores OAuth disponibles hoy. VACÍO a propósito: los
 * conectores reales llegan en W53_T07..W53_T11. Una plataforma sin adaptador
 * responde 501 — nunca un redirect a un proveedor que no está cableado (AF-2).
 */
const OAUTH_ADAPTERS = new Map<string, OAuthProviderAdapter>();

function resolveAdapter(platformId: string): OAuthProviderAdapter | null {
  return OAUTH_ADAPTERS.get(platformId) ?? null;
}

/** Handle de persistencia sobre el cliente Prisma canónico (select quirúrgico). */
function prismaHandle(): OAuthPersistHandle {
  return {
    platformConnection: {
      upsert: (args) =>
        prisma.platformConnection.upsert({
          where: args.where,
          create: args.create,
          update: args.update,
          select: args.select,
        }),
    },
  };
}

export async function GET(
  request: Request,
  ctx: { params: Promise<{ provider: string }> },
): Promise<NextResponse> {
  const { provider } = await ctx.params;
  const requestedArtist = new URL(request.url).searchParams.get('artist');

  // GUARDIÁN DE SESIÓN (AS-2 · primer nivel): sin identidad verificada no se
  // firma ningún `state`.
  const auth = await requireUser(request);
  if (!auth.ok) {
    return new NextResponse(auth.response.body, {
      status: auth.response.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  // SEC-1 · Caso negativo primero: sesión + titularidad antes de firmar el state.
  const owner = await resolveCareerOwner(request, requestedArtist, undefined, {
    uid: auth.uid,
    email: auth.email,
  });
  if (!owner.ok) {
    return new NextResponse(owner.response.body, {
      status: owner.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  try {
    const result = startConnect(provider, owner.artistId, {
      requestUrl: request.url,
      deps: { adapters: resolveAdapter, client: prismaHandle() },
    });
    // 302 con Cache-Control no-store: un state no se sirve jamás desde caché.
    return NextResponse.redirect(result.location, {
      status: 302,
      headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
    });
  } catch (error) {
    const flowError: OAuthFlowError = toOAuthFlowError(error);
    return NextResponse.json(
      {
        status: 'error',
        code: flowError.code,
        platformId: provider,
        checkedAt: new Date().toISOString(),
      },
      { status: flowError.httpStatus, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export function POST(): NextResponse {
  return NextResponse.json(
    { status: 'error', code: 'METHOD_NOT_ALLOWED' },
    { status: 405, headers: { Allow: 'GET' } },
  );
}

export { OAuthFlowError };
