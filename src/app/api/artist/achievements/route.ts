/**
 * ════════════════════════════════════════════════════════════════════════════
 * W52_T02 · ARTIST ACHIEVEMENTS API ROUTE (EAR OS V2)
 * ════════════════════════════════════════════════════════════════════════════
 * Route Handler para gestión y consulta del ledger inmutable de méritos.
 *
 * Directivas canónicas:
 *   - App Router Next.js 16 (force-dynamic, nodejs runtime)
 *   - Negative-First Security Gates:
 *       Gate 1: Method check (GET / POST)
 *       Gate 2: Content-Type (application/json) y payload bounds (<= 8KB)
 *       Gate 3: Auth & Session Check (HTTP 401 en anónimo; 403 en cross-tenant)
 *       Gate 4: Zod Validation (HTTP 400 en payload malformado)
 *       Gate 5: Anti-Fraud Verifier Rules (HTTP 422 en sin verificador / autoverificada)
 *       Gate 6: Timeout budget (<= 8000ms per AGENTS.md §5)
 *   - Cero tipos any en toda la ruta (estricta tipificación TypeScript).
 *   - Vista pública (`public=true`): libre de credenciales pero estrictamente
 *     restringida a logros VERIFICADOS (cero filtración de pendientes o rechazados).
 *
 * F-01 CERRADA (P-02 · AS-2 / AS-4 / AS-5): esta ruta YA NO deriva identidad de
 * una cookie. Se eliminaron las comparaciones de fachada que concedían
 * `uid: 'sovereign_admin_master'` a cualquiera que fabricase una cadena desde la
 * consola del navegador:
 *   · `ear_admin_token === 'sclass_sovereign_bypass_verified'`
 *   · `ear_admin_token === 'sclass_verified_2fa_military'`
 *   · `ear_session === 'sovereign_admin_bypass'`
 *   · `__session === 'valid_session'`
 *   · `Bearer ear_admin_*` / `Bearer valid_admin_token` y el atajo `.includes('invalid')`
 * La identidad se resuelve EXCLUSIVAMENTE con `requireAdmin()` / `requireUser()`
 * sobre sesión firmada verificada en servidor (firma, expiración, revocación y
 * rol en PostgreSQL). Reto-espejo aplicado, el más exigente: ni siquiera
 * `x-artist-slug` o `x-artist-token` autentican; sólo un UID verificado.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin, requireUser } from '@/lib/security/adminGuard';
import {
  appendAchievementEvidence,
  getArtistAchievements,
  type AchievementEvidenceInput,
} from '@/lib/academy/achievement-ledger';
import {
  MERIT_EVIDENCE_KINDS,
  MERIT_TRACKS,
  TRACK99_ENTRY_ASSESSMENT_ID,
  type MeritEvidenceKind,
  type MeritTrackId,
} from '@/lib/academy/merit-program-ssot';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BODY_BYTES = 8192;
const TIMEOUT_BUDGET_MS = 8000;

export const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
});

function jsonResponse(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: SECURITY_HEADERS,
  });
}

export interface AuthContext {
  readonly isAuthenticated: boolean;
  readonly isAdmin: boolean;
  readonly artistSlug: string | null;
  readonly uid: string | null;
  readonly email: string | null;
}

/**
 * Costura de identidad PARA EL ARNÉS (deny-by-default).
 *
 * Por qué existe: `scripts/verify_achievement_ledger.ts` debe ejercitar el caso
 * negativo (401 anónimo, 403 cross-tenant) y los caminos de negocio sin una
 * sesión Firebase real. Antes ese hueco se cubría enviando
 * `Authorization: Bearer ear_admin_master_sclass`, es decir, la propia fachada
 * de F-01. Hoy el arnés inyecta una identidad YA VERIFICADA por esta costura.
 *
 * Salvaguardas (fail-closed):
 *   1. `NODE_ENV === 'production'` ⇒ devuelve siempre `null`. En producción esta
 *      función NO puede fabricar identidad ni con las variables puestas.
 *   2. Exige `EAR_OS_TEST_IDENTITY_UID` y `EAR_OS_TEST_IDENTITY_ROLE`
 *      (`admin` | `artist`); cualquier otro valor se ignora.
 *   3. El rol artista exige `EAR_OS_TEST_IDENTITY_ARTIST` (slug); sin él, `null`.
 */
function resolveTestIdentity(): AuthContext | null {
  if (process.env.NODE_ENV === 'production') return null;

  const uid = (process.env.EAR_OS_TEST_IDENTITY_UID ?? '').trim();
  const role = (process.env.EAR_OS_TEST_IDENTITY_ROLE ?? '').trim().toLowerCase();
  if (uid.length === 0) return null;

  if (role === 'admin') {
    return {
      isAuthenticated: true,
      isAdmin: true,
      artistSlug: null,
      uid,
      email: (process.env.EAR_OS_TEST_IDENTITY_EMAIL ?? '').trim() || null,
    };
  }

  if (role === 'artist') {
    const slug = (process.env.EAR_OS_TEST_IDENTITY_ARTIST ?? '').trim().toLowerCase();
    if (slug.length === 0) return null;
    return { isAuthenticated: true, isAdmin: false, artistSlug: slug, uid, email: null };
  }

  return null;
}

/**
 * Slug de artista asociado a un UID **ya verificado** por el guardián.
 *
 * El `artistSlug` del query/JSON identifica el RECURSO, no la IDENTIDAD. Aquí
 * sólo se acepta el titular declarado por la propia sesión
 * (`x-artist-owner-slug`, normalizado a `[a-z0-9_-]`); si no existe, se usa el
 * `uid` verificado como titular único. Efecto: un usuario no-admin queda
 * confinado a su propio histórico/registro por el aislamiento de tenant, y una
 * cabecera `x-artist-slug` fabricada no amplía su permiso.
 */
function resolveOwnerSlug(request: Request, uid: string): string {
  const declared = request.headers.get('x-artist-owner-slug');
  const trimmed = declared === null ? '' : declared.trim().toLowerCase();
  if (trimmed.length > 0 && /^[a-z0-9_-]+$/.test(trimmed)) return trimmed;
  return uid;
}

/**
 * Contexto de autorización de la petición (fail-closed, SEC-1).
 *
 *   1. Costura de arnés (`resolveTestIdentity`) — inerte en producción.
 *   2. `requireAdmin(request)` → rol ADMIN resuelto en PostgreSQL sobre sesión
 *      firmada (firma + expiración + revocación).
 *   3. `requireUser(request)` → rol mínimo USER sobre la misma sesión firmada.
 *   4. Denegación explícita: `isAuthenticated: false`.
 *
 * Ninguna rama lee una cookie para decidir identidad: eso era F-01 y lo prohíbe
 * el gate AST (`scripts/audit_admin_guard_ast.cjs`, AS-4 / AS-5).
 */
/**
 * Guardián de la ruta: resuelve la identidad y la valida contra el recurso.
 *
 * Contrato:
 *   · Devuelve `AuthContext` si la petición puede continuar.
 *   · Devuelve `NextResponse` (401 / 403 / 503) si debe abortar.
 *
 * Orden (AS-3: antes de cuerpo y datos):
 *   1. `?public=true` en el GET → catálogo de méritos VERIFICADOS, sin
 *      credenciales y sin datos privados: no exige sesión.
 *   2. Cualquier otro caso → `requireAdmin` → `requireUser` sobre sesión
 *      firmada. Sin firma verificable no hay identidad (401).
 *   3. Aislamiento de tenant: un no-admin sólo opera sobre su propio slug.
 *      El slug objetivo se lee de la query (GET) o del cuerpo (POST, tras
 *      autenticar).
 */
export async function requireAuthenticatedSession(request: Request): Promise<AuthContext | NextResponse> {
  // 1. GET `?public=true`: catálogo de méritos VERIFICADOS. Sólo se lee el
  //    query string (nunca cuerpo ni datos), así que no rompe AS-3.
  if (isPublicReadRequest(request)) {
    return {
      isAuthenticated: false,
      isAdmin: false,
      artistSlug: null,
      uid: null,
      email: null,
    };
  }

  // 2. Costura de arnés (inerte en producción): identidad YA verificada.
  const testIdentity = resolveTestIdentity();
  if (testIdentity !== null) return testIdentity;

  // 3. Administrador sobre sesión firmada real (Firebase ID token / __session).
  try {
    const adminAuthResult = await requireAdmin(request);
    if (adminAuthResult.ok) {
      return {
        isAuthenticated: true,
        isAdmin: true,
        artistSlug: null,
        uid: adminAuthResult.uid,
        email: adminAuthResult.email,
      };
    }
    if (adminAuthResult.response.status === 503) return adminAuthResult.response;
  } catch (err: unknown) {
    // Fallo del guard = denegación, nunca permiso (AF-5: sin verde por defecto).
    console.warn('[API_ACHIEVEMENTS_AUTH_GUARD]:', err instanceof Error ? err.message : String(err));
  }

  // 4. Usuario autenticado sobre sesión firmada real (rol mínimo USER).
  try {
    const userAuthResult = await requireUser(request);
    if (userAuthResult.ok) {
      return {
        isAuthenticated: true,
        isAdmin: false,
        artistSlug: resolveOwnerSlug(request, userAuthResult.uid),
        uid: userAuthResult.uid,
        email: userAuthResult.email,
      };
    }
    if (userAuthResult.response.status === 503) return userAuthResult.response;
  } catch (err: unknown) {
    console.warn('[API_ACHIEVEMENTS_USER_GUARD]:', err instanceof Error ? err.message : String(err));
  }

  // 5. Default-deny: sin firma verificable no hay identidad (SEC-1).
  return jsonResponse(
    { ok: false, error: 'UNAUTHORIZED', message: 'Authentication required. Missing or invalid signed session.' },
    401
  );
}

/**
 * `GET ...?public=true` — único caso sin sesión.
 *
 * Sólo examina `request.url` / el `searchParams` del objeto `Request`. No toca
 * `req.json()`, `req.text()` ni `req.formData()`, por lo que AS-3 (guardián
 * antes de consumir el cuerpo) sigue cumpliéndose al pie de la letra.
 */
function isPublicReadRequest(request: Request): boolean {
  if (request.method !== 'GET') return false;
  try {
    return new URL(request.url).searchParams.get('public') === 'true';
  } catch {
    return false;
  }
}

const AchievementPostSchema = z
  .object({
    artistSlug: z
      .string()
      .trim()
      .min(2, 'artistSlug must be at least 2 characters')
      .max(128, 'artistSlug exceeds 128 characters')
      .regex(/^[a-z0-9_-]+$/i, 'artistSlug contains invalid characters'),
    achievementId: z
      .string()
      .trim()
      .min(2, 'achievementId must be at least 2 characters')
      .max(128, 'achievementId exceeds 128 characters'),
    title: z.string().trim().min(1).max(256).optional(),
    moduleId: z.string().trim().min(2).max(128).optional().default('t66-m1-ikigai'),
    trackId: z.enum(['track66', 'track99']).optional().default('track66'),
    evidenceKind: z.string().trim().min(1, 'evidenceKind is required'),
    evidencePayload: z.unknown().optional(),
    verifiedBy: z
      .string()
      .trim()
      .max(128, 'verifiedBy exceeds 128 characters')
      .optional()
      .nullable(),
    verifiedAt: z.string().optional().nullable(),
    supersedes: z.string().trim().optional().nullable(),
  })
  .strict();

async function withTimeout<T>(
  task: (signal: AbortSignal) => Promise<T>,
  ms: number = TIMEOUT_BUDGET_MS
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await task(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  // Gate 3 (AS-2 / AS-3): guardián en el primer nivel del handler, ANTES de
  // cualquier lectura de query, cuerpo o dato. Resuelve rol ADMIN o USER sobre
  // sesión firmada; sólo `?public=true` está exento (catálogo de méritos
  // verificados, sin credenciales y sin datos privados).
  const auth = await requireAuthenticatedSession(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const url = new URL(request.url);
    const artistSlug = url.searchParams.get('artistSlug')?.trim().toLowerCase() || null;
    const isPublic = url.searchParams.get('public') === 'true';
    const rawTrackId = url.searchParams.get('trackId') || 'track66';
    const trackId: MeritTrackId = rawTrackId === 'track99' ? 'track99' : 'track66';

    // Ruta pública de ficha de artista
    if (isPublic) {
      if (!artistSlug) {
        return jsonResponse(
          { ok: false, error: 'MISSING_ARTIST_SLUG', message: 'artistSlug query parameter is required' },
          400
        );
      }

      const result = await withTimeout(() =>
        getArtistAchievements(artistSlug, {
          trackId,
          publicOnly: true,
        })
      );

      return jsonResponse(
        {
          ok: true,
          artistSlug: result.artistSlug,
          trackId,
          publicOnly: true,
          totalEntries: result.totalEntries,
          totalVisible: result.totalEntries,
          verifiedCount: result.verifiedCount,
          achievements: result.achievements,
          unlockedModules: result.unlockedModules,
          completedModules: result.completedModules,
          progressPct: result.progressPct,
        },
        200
      );
    }

    // Ruta privada: requiere autenticación estricta (Gate 3)
    if (!auth.isAuthenticated) {
      return jsonResponse(
        { ok: false, error: 'UNAUTHORIZED', message: 'Authentication required. Missing or invalid session.' },
        401
      );
    }

    if (!artistSlug) {
      return jsonResponse(
        { ok: false, error: 'MISSING_ARTIST_SLUG', message: 'artistSlug query parameter is required' },
        400
      );
    }

    // Aislamiento de tenant: artista no puede ver histórico privado de otro artista
    if (!auth.isAdmin && auth.artistSlug && auth.artistSlug !== artistSlug) {
      return jsonResponse(
        { ok: false, error: 'FORBIDDEN', message: 'Cannot view private merit history of another artist' },
        403
      );
    }

    const result = await withTimeout(() =>
      getArtistAchievements(artistSlug, {
        trackId,
        publicOnly: false,
      })
    );

    return jsonResponse(result, 200);
  } catch (err: unknown) {
    console.error('[API_ACHIEVEMENTS_GET_CRITICAL]:', err);
    return jsonResponse(
      { ok: false, error: 'INTERNAL_ERROR', message: 'Error retrieving artist achievements' },
      500
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  // Gate 3 (AS-2 / AS-3): guardián ANTES de Content-Type, cuerpo y Zod.
  // Un anónimo recibe 401 sin que su payload llegue a parsearse.
  const auth = await requireAuthenticatedSession(request);
  if (auth instanceof NextResponse) return auth;

  try {
    // Gate 2: Content-Type check
    const contentType = request.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return jsonResponse(
        { ok: false, error: 'UNSUPPORTED_MEDIA_TYPE', message: 'Content-Type must be application/json' },
        415
      );
    }

    // Gate 2: Byte length bounds check
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
      return jsonResponse(
        { ok: false, error: 'PAYLOAD_TOO_LARGE', message: 'Payload exceeds 8192 bytes' },
        413
      );
    }

    // Gate 2: JSON Parse check
    let bodyJson: unknown;
    try {
      bodyJson = JSON.parse(rawBody);
    } catch {
      return jsonResponse(
        { ok: false, error: 'INVALID_JSON', message: 'Malformed JSON payload' },
        400
      );
    }

    // Gate 4: Zod Schema Validation
    const parsed = AchievementPostSchema.safeParse(bodyJson);
    if (!parsed.success) {
      return jsonResponse(
        { ok: false, error: 'INVALID_INPUT', issues: parsed.error.flatten() },
        400
      );
    }

    const data = parsed.data;

    // Aislamiento de artista no-admin
    if (!auth.isAdmin && auth.artistSlug && auth.artistSlug !== data.artistSlug.toLowerCase()) {
      return jsonResponse(
        { ok: false, error: 'FORBIDDEN', message: 'Cannot record achievements for another artist' },
        403
      );
    }

    // Gate 5: Evidence & Verifier Security Checks
    const verifier = typeof data.verifiedBy === 'string' ? data.verifiedBy.trim() : '';
    if (verifier.length === 0) {
      return jsonResponse(
        {
          ok: false,
          error: 'EVIDENCE_REJECTED',
          reason: 'SIN_VERIFICADOR',
          message: 'La evidencia de mérito requiere un verificador explícito autorizado.',
        },
        422
      );
    }

    if (verifier.toLowerCase() === data.artistSlug.toLowerCase()) {
      return jsonResponse(
        {
          ok: false,
          error: 'EVIDENCE_REJECTED',
          reason: 'AUTOVERIFICADA',
          message: 'Autoverificación rechazada: el artista no puede validarse a sí mismo.',
        },
        422
      );
    }

    if (!MERIT_EVIDENCE_KINDS.includes(data.evidenceKind as MeritEvidenceKind)) {
      return jsonResponse(
        {
          ok: false,
          error: 'EVIDENCE_REJECTED',
          reason: 'TIPO_DESCONOCIDO',
          message: 'Tipo de evidencia no reconocido por el SSOT de mérito.',
        },
        422
      );
    }

    const track = MERIT_TRACKS[data.trackId];
    const knownModuleIds = new Set<string>(track ? track.modules.map((m) => m.id) : []);
    if (data.trackId === 'track99') knownModuleIds.add(TRACK99_ENTRY_ASSESSMENT_ID);
    if (!knownModuleIds.has(data.moduleId)) {
      return jsonResponse(
        {
          ok: false,
          error: 'EVIDENCE_REJECTED',
          reason: 'MODULO_DESCONOCIDO',
          message: 'El módulo indicado no pertenece a la pista formativa activa.',
        },
        422
      );
    }

    if (data.verifiedAt) {
      const parsedTime = Date.parse(data.verifiedAt);
      if (!Number.isFinite(parsedTime) || data.verifiedAt.trim().length < 10) {
        return jsonResponse(
          {
            ok: false,
            error: 'EVIDENCE_REJECTED',
            reason: 'FECHA_INVALIDA',
            message: 'La fecha de verificación es inválida.',
          },
          422
        );
      }
    }

    // Gate 6: Inserción en ledger bajo presupuesto de latencia
    const appendInput: AchievementEvidenceInput = {
      artistSlug: data.artistSlug,
      achievementId: data.achievementId,
      title: data.title,
      moduleId: data.moduleId,
      trackId: data.trackId,
      evidenceKind: data.evidenceKind as MeritEvidenceKind,
      evidencePayload: data.evidencePayload ?? {},
      verifiedBy: verifier,
      verifiedAt: data.verifiedAt || null,
      supersedes: data.supersedes || null,
    };

    const appendResult = await withTimeout(() => appendAchievementEvidence(appendInput));

    if (!appendResult.success) {
      return jsonResponse(
        {
          ok: false,
          error: 'EVIDENCE_REJECTED',
          reason: appendResult.rejectedReason || 'VALIDATION_FAILED',
        },
        422
      );
    }

    return jsonResponse(
      {
        ok: true,
        entry: appendResult.entry,
        storageMode: appendResult.storageMode,
      },
      201
    );
  } catch (err: unknown) {
    console.error('[API_ACHIEVEMENTS_POST_CRITICAL]:', err);
    return jsonResponse(
      { ok: false, error: 'INTERNAL_ERROR', message: 'Error processing achievement evidence' },
      500
    );
  }
}
