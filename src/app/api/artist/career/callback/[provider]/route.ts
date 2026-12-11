/**
 * CAREER OS · OAuth CALLBACK (W53_T04) — ruta canónica.
 * GET /api/artist/career/callback/[provider]?code=...&state=...
 *
 * Orden de ejecución (SEC-1 default-deny):
 *   0. `requireUser` + titularidad (`resolveCareerOwner`): el callback ESCRIBE
 *      `PlatformConnection`, así que exige sesión verificada y que el
 *      `artistProfile` del `state` sea el de la cuenta autenticada. Se lee el
 *      `artist` embebido en el `state` sin fiarse de él: la firma HMAC del paso
 *      2 lo autentica; aquí solo se comprueba PROPIEDAD antes de canjear nada.
 *   1. `error` del proveedor → rechazo SIN canjear código.
 *   2. `state` firmado (HMAC + TTL 10 min) → 400 si está manipulado o caducado.
 *   3. `code` ausente → 400.
 *   4. Canje + cifrado con el vault + upsert `live`.
 *
 * Toda salida de error es un 302 AL PANEL con un código CERRADO
 * (`error=state_bad_signature`): ni tokens, ni mensajes del proveedor, ni trazas.
 * La respuesta de error también valida el proveedor; si está fuera del SSOT se
 * responde JSON 404 sin redirección (no se redirige a un panel ajeno al flujo).
 */
import { NextResponse } from 'next/server';

import { prisma } from '@/lib/prisma';
import {
  buildResultRedirect,
  processCallback,
  resolvePublicBaseUrl,
  toOAuthFlowError,
  type OAuthPersistHandle,
  type OAuthProviderAdapter,
} from '@/lib/career/oauth-flow';
import { resolveCareerOwner } from '@/lib/career/owner-guard';
import { requireUser } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Registro de adaptadores OAuth (ver connect/[provider]/route.ts). */
const OAUTH_ADAPTERS = new Map<string, OAuthProviderAdapter>();

function resolveAdapter(platformId: string): OAuthProviderAdapter | null {
  return OAUTH_ADAPTERS.get(platformId) ?? null;
}

/**
 * `artist` declarado DENTRO del `state` (`<payloadBase64url>.<hmac>`). Se lee
 * sin validar: la autenticidad la decide `processCallback` con `timingSafeEqual`.
 * Aquí solo sirve para comprobar PROPIEDAD antes de canjear el código; un
 * `state` manipulado falla la firma y muere con `state_bad_signature`.
 */
function artistIdFromState(state: string | null): string | null {
  if (state === null) return null;
  const segment = state.split('.')[0];
  if (segment.length === 0) return null;
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    const parsed: unknown = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null) return null;
    const candidate = (parsed as { a?: unknown }).a;
    return typeof candidate === 'string' && candidate.length > 0 ? candidate : null;
  } catch {
    return null;
  }
}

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
  const params = new URL(request.url).searchParams;
  const state = params.get('state');

  // GUARDIÁN DE SESIÓN (AS-2 · primer nivel): el callback canjea el `code` y
  // persiste credenciales cifradas; sin sesión verificada no hay canje.
  const auth = await requireUser(request);
  if (!auth.ok) {
    return new NextResponse(auth.response.body, {
      status: auth.response.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  // SEC-1 · Caso negativo primero: el callback persiste credenciales, así que
  // exige sesión verificada y propiedad del artista declarado en el `state`.
  const owner = await resolveCareerOwner(request, artistIdFromState(state), undefined, {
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
    const result = await processCallback(provider, {
      code: params.get('code'),
      state,
      providerError: params.get('error'),
      requestUrl: request.url,
      deps: { adapters: resolveAdapter, client: prismaHandle() },
    });
    return NextResponse.redirect(result.location, {
      status: 302,
      headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
    });
  } catch (error) {
    const flowError = toOAuthFlowError(error);
    // 404/400 de proveedor desconocido o no-OAuth: no existe panel coherente al
    // que volver, se responde JSON cerrado. El resto vuelve al panel con código.
    if (flowError.code === 'PROVIDER_UNKNOWN' || flowError.code === 'PROVIDER_NOT_OAUTH') {
      return NextResponse.json(
        { status: 'error', code: flowError.code, checkedAt: new Date().toISOString() },
        { status: flowError.httpStatus, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const baseUrl = resolvePublicBaseUrl(request.url);
    return NextResponse.redirect(
      buildResultRedirect(baseUrl, provider, { status: 'error', error: flowError.code }),
      {
        status: 302,
        headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
      },
    );
  }
}

export function POST(): NextResponse {
  return NextResponse.json(
    { status: 'error', code: 'METHOD_NOT_ALLOWED' },
    { status: 405, headers: { Allow: 'GET' } },
  );
}
