/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · GUARDIÁN DE TITULARIDAD (W53_T06b · cierre de deuda AS-2)
 * ════════════════════════════════════════════════════════════════════════════
 * Problema que resuelve: las cuatro rutas de `src/app/api/artist/career/**`
 * resolvían el titular por variables de entorno (`CAREER_OWNER_ARTIST_ID`) o
 * por un `?artist=`/`artistId` del propio cliente. Un anónimo podía leer las
 * métricas de otro artista o registrar un `MediaAsset` a su nombre.
 *
 * Regla única, aplicada en un solo lugar para que un cambio de política no se
 * quede a medias en cuatro ficheros:
 *
 *   1. IDENTIDAD: `requireUser` (Firebase: Bearer ID token o cookie `__session`
 *      verificada). Sin firma no hay identidad. Cero confianza en cookies de rol.
 *   2. TITULARIDAD: la cuenta autenticada se mapea a su `artistProfile` por
 *      `userId`. El `artistId` que pide el cliente NUNCA se acepta tal cual: si
 *      no coincide con el del perfil en propiedad → 403 (SEC-1).
 *   3. SIN PERFIL → 403. Un usuario sin `artistProfile` no es titular de nada.
 *   4. FAIL-CLOSED: si PostgreSQL no responde, 503. Jamás un `artistId` por
 *      defecto (antes se caía a la constante del Paciente Cero).
 *
 * INV-20: la consulta usa `select` quirúrgico (id + userId, nada más).
 * Cero `any`. Cero PII en los mensajes de error.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { getVerifiedIdentity, requireUser, type VerifiedSessionIdentity } from '@/lib/security/adminGuard';
import { prisma } from '@/lib/prisma';

/** Subconjunto de Prisma que consume el guardián (inyectable en arnés). */
export interface CareerOwnerPrismaHandle {
  readonly artistProfile: {
    findFirst: (args: {
      readonly where: { readonly userId: string };
      readonly select: { readonly id: true; readonly userId: true };
    }) => Promise<{ readonly id: string; readonly userId: string | null } | null>;
  };
}

/** Resultado cerrado del guardián: o hay titular, o hay respuesta de rechazo. */
export type CareerOwnerResolution =
  | {
      readonly ok: true;
      readonly uid: string;
      readonly artistId: string;
    }
  | {
      readonly ok: false;
      readonly status: 401 | 403 | 503;
      readonly code: string;
      readonly response: Response;
    };

const OWNER_SELECT = { id: true, userId: true } as const;

/** JSON de rechazo con el tríptico honesto obligatorio (AF-1). */
function deny(status: 401 | 403 | 503, code: string): Extract<CareerOwnerResolution, { ok: false }> {
  return {
    ok: false,
    status,
    code,
    response: new Response(
      JSON.stringify({
        ok: false,
        probed: false,
        source: 'unavailable',
        mode: 'SIMULADO',
        checkedAt: new Date().toISOString(),
        code,
      }),
      {
        status,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      },
    ),
  };
}

/**
 * Resuelve el `artistId` titular de la petición.
 *
 * @param request      Petición entrante (ya parseada por Next).
 * @param requestedId  `artistId` que el cliente dice querer (query o body).
 *                     `null`/`undefined` = usar el del perfil en propiedad.
 * @param client       Cliente Prisma (inyectable para el arnés).
 * @param identity     Identidad YA verificada por el handler. El gate AST exige
 *                     que la ruta invoque `requireUser` en su primer nivel, así
 *                     que el handler la resuelve y aquí se ahorra la segunda
 *                     verificación del token (una sola por petición).
 */
export async function resolveCareerOwner(
  request: Request,
  requestedId: string | null | undefined,
  client: CareerOwnerPrismaHandle = prisma as unknown as CareerOwnerPrismaHandle,
  identity?: VerifiedSessionIdentity,
): Promise<CareerOwnerResolution> {
  let verified: VerifiedSessionIdentity | null = identity ?? null;

  // 1. Identidad verificada criptográficamente (SEC-1: caso negativo primero).
  if (verified === null) {
    const auth = await requireUser(request);
    if (!auth.ok) {
      return deny(auth.response.status === 503 ? 503 : 401, 'SESSION_REQUIRED');
    }
    verified = await getVerifiedIdentity(request);
    if (verified === null) {
      return deny(401, 'SESSION_UNVERIFIABLE');
    }
  }

  // 2. Titularidad: la cuenta autenticada debe poseer un `artistProfile`.
  let profile: { readonly id: string; readonly userId: string | null } | null;
  try {
    profile = await client.artistProfile.findFirst({
      where: { userId: verified.uid },
      select: OWNER_SELECT,
    });
  } catch {
    // Base inaccesible: no se inventa un titular (AF-5).
    return deny(503, 'OWNER_LOOKUP_UNAVAILABLE');
  }

  if (profile === null || profile.userId !== verified.uid) {
    return deny(403, 'ARTIST_PROFILE_NOT_OWNED');
  }

  // 3. El identificador pedido solo se acepta si ES el del perfil en propiedad.
  const requested = typeof requestedId === 'string' ? requestedId.trim() : '';
  if (requested.length > 0 && requested !== profile.id) {
    return deny(403, 'ARTIST_ID_NOT_OWNED');
  }

  return { ok: true, uid: verified.uid, artistId: profile.id };
}
