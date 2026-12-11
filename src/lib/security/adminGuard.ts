import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { adminAuth } from '@/lib/firebaseAdmin';
import { UserService } from '@/lib/services/UserService';

export type AdminAuthResult =
    | { ok: true; uid: string; email: string }
    | { ok: false; response: NextResponse };

/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🔐 GUARDIÁN DE ACCESO ADMIN (P0 · F-01 cerrada)
 * ════════════════════════════════════════════════════════════════════════════
 * PRINCIPIO (SEC-1 default-deny): NINGUNA cookie escrita por el cliente concede
 * identidad. Un rol se resuelve EXCLUSIVAMENTE por dos caminos verificables en
 * servidor:
 *
 *   1. Bearer ID token de Firebase  → `verifyIdToken` (firma + expiración).
 *   2. Cookie de sesión `__session` → `verifySessionCookie(cookie, true)`
 *      (firma, expiración y revocación comprobada contra el backend).
 *
 * En ambos caminos el rol se resuelve con `UserService.hasRole(uid, ADMIN)`,
 * es decir, contra la base de datos y su jerarquía RBAC. Un UID que no exista
 * en PostgreSQL cae en 403: no hay rol «soberano» implícito.
 *
 * QUÉ SE ELIMINÓ (brecha F-01): las cinco comparaciones de cookies contra
 * literales públicos (`sclass_sovereign_bypass_verified`,
 * `sclass_verified_2fa_military`, `editor_token_verified`,
 * `sovereign_admin_bypass`, `sovereign_admin_active`) y la combinación
 * `ear_admin_token` + `ear_role` legible por JavaScript. Cualquiera podía
 * fabricar esas cadenas desde la consola del navegador y entrar como
 * `sovereign_admin_master`. Hoy no queda ninguna comparación de cookie contra
 * un valor literal en este módulo.
 *
 * `src/app/api/auth/admin-verify` (emisión de sesión por PIN/TOTP) sigue
 * emitiendo `ear_role` para el shell visual, pero sus cookies ya NO conceden
 * permisos de API: una sesión admin previa queda INVALIDADADA en las rutas
 * protegidas por este guard y debe re-autenticarse por Firebase
 * (`/api/admin/session`) o por `/login`.
 * ════════════════════════════════════════════════════════════════════════════
 */

/** Cookie opaca emitida por `/api/admin/session` (HttpOnly, Secure, SameSite). */
const SESSION_COOKIE = '__session';

/** Cabeceras de respuesta del guard: jamás cachear una decisión de identidad. */
const NO_STORE_HEADERS: Record<string, string> = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    Pragma: 'no-cache',
};

function deny(status: 401 | 403 | 500 | 503, error: string): AdminAuthResult {
    return { ok: false, response: NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS }) };
}

function parseCookieMap(cookieHeader: string): Record<string, string> {
    const map: Record<string, string> = {};
    for (const part of cookieHeader.split(';')) {
        const idx = part.indexOf('=');
        if (idx > 0) {
            const k = part.slice(0, idx).trim();
            const v = part.slice(idx + 1).trim();
            if (k.length === 0 || v.length === 0) continue;
            map[k] = v;
        }
    }
    return map;
}

function bearerFromAuthorization(header: string | null): string {
    if (!header) return '';
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    return match === null ? '' : match[1].trim();
}

export async function requireAdmin(request: Request): Promise<AdminAuthResult> {
    const cookies = parseCookieMap(request.headers.get('cookie') ?? '');
    const bearerToken = bearerFromAuthorization(request.headers.get('authorization'));
    const sessionCookie = (cookies[SESSION_COOKIE] ?? '').trim();

    // Fail-closed: sin credencial criptográfica no hay nada que resolver.
    if (bearerToken.length === 0 && sessionCookie.length === 0) {
        return deny(401, 'Unauthorized: Missing session credentials');
    }

    // Si Firebase Admin no está configurado en el entorno, el sistema no puede
    // verificar firmas: 503 declarado, nunca un «OK por defecto» (AF-5).
    if (!process.env.FIREBASE_ADMIN_PROJECT_ID) {
        return deny(503, 'System Error: Admin service not configured');
    }

    let uid: string;
    let email: string;

    if (bearerToken.length > 0) {
        try {
            const decoded = await adminAuth.verifyIdToken(bearerToken);
            uid = decoded.uid;
            email = decoded.email ?? '';
        } catch (err) {
            console.warn('[ADMIN_GUARD] ID token inválido:', err instanceof Error ? err.message : String(err));
            return deny(401, 'Unauthorized: Invalid token');
        }
    } else {
        // `true` = checkRevoked: una sesión revocada deja de valer al instante.
        try {
            const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
            uid = decoded.uid;
            email = decoded.email ?? '';
        } catch (err) {
            console.warn('[ADMIN_GUARD] Session cookie inválida:', err instanceof Error ? err.message : String(err));
            return deny(401, 'Unauthorized: Invalid session cookie');
        }
    }

    if (!uid) {
        return deny(401, 'Unauthorized: No UID in token');
    }

    try {
        const authorized = await UserService.hasRole(uid, Role.ADMIN);
        if (!authorized) {
            return deny(403, 'Forbidden: Requires ADMIN role');
        }
    } catch (err) {
        console.error('[ADMIN_GUARD] Error checking role:', err);
        return deny(500, 'System Error: Role check failed');
    }

    return { ok: true, uid, email };
}

/**
 * 🔐 GUARDIÁN DE ACCESO ADMIN — VARIANTE SERVER ACTION (BLINDAJE P0)
 */
export async function requireAdminFromHeaders(): Promise<AdminAuthResult> {
    const headerStore = await headers();
    const bearer = headerStore.get('authorization') ?? '';
    const cookie = headerStore.get('cookie') ?? '';

    return requireAdmin(
        new Request('https://productoraear.com', {
            headers: {
                authorization: bearer,
                cookie: cookie,
            },
        })
    );
}

/* ════════════════════════════════════════════════════════════════════════════
 * 🔐 GUARDIÁN DE ACCESO USUARIO AUTENTICADO (F-02 / F-03)
 * ════════════════════════════════════════════════════════════════════════════
 * `requireUser` es el hermano menor de `requireAdmin`: misma verificación
 * criptográfica (Bearer ID token o `__session` verificada), pero resuelve el rol
 * mínimo `Role.USER` en PostgreSQL. A diferencia del admin, una ruta de usuario
 * ADMITE provisión perezosa: un operador con ID token válido de Firebase y sin
 * fila todavía en PostgreSQL queda registrado por `UserService.getOrCreateProfile`
 * con el rol base `EXPLORADOR`, que satisface `Role.USER`.
 *
 * Lo que NUNCA se relaja: la firma del token. Sin `verifyIdToken` /
 * `verifySessionCookie` no hay identidad, aunque la cookie se llame `ear_role`.
 * ════════════════════════════════════════════════════════════════════════════ */

export type UserAuthResult =
    | { ok: true; uid: string; email: string }
    | { ok: false; response: NextResponse };

/**
 * Resuelve la identidad criptográfica de una petición y devuelve el `uid`
 * verificado por Firebase, o `null` si no hay credencial utilizable.
 * `reason` distingue la ausencia (401) del fallo de configuración (503).
 */
async function resolveVerifiedIdentity(
    request: Request,
): Promise<{ uid: string; email: string } | { reason: 'missing' | 'invalid' | 'unconfigured' }> {
    const cookies = parseCookieMap(request.headers.get('cookie') ?? '');
    const bearerToken = bearerFromAuthorization(request.headers.get('authorization'));
    const sessionCookie = (cookies[SESSION_COOKIE] ?? '').trim();

    if (bearerToken.length === 0 && sessionCookie.length === 0) {
        return { reason: 'missing' };
    }

    if (!process.env.FIREBASE_ADMIN_PROJECT_ID) {
        return { reason: 'unconfigured' };
    }

    try {
        const decoded =
            bearerToken.length > 0
                ? await adminAuth.verifyIdToken(bearerToken)
                : await adminAuth.verifySessionCookie(sessionCookie, true);
        if (!decoded.uid) return { reason: 'invalid' };
        return { uid: decoded.uid, email: decoded.email ?? '' };
    } catch (err) {
        console.warn('[AUTH_GUARD] Credencial inválida:', err instanceof Error ? err.message : String(err));
        return { reason: 'invalid' };
    }
}

/**
 * Identidad criptográfica verificada de una petición, ya validada por Firebase.
 * Se exporta para que las rutas de artista puedan atar el recurso a su
 * PROPIETARIO sin volver a verificar el token (una sola verificación por
 * petición) y sin inventar cabeceras de confianza.
 */
export interface VerifiedSessionIdentity {
    readonly uid: string;
    readonly email: string;
}

/**
 * Variante pública de `resolveVerifiedIdentity` para rutas que necesitan el
 * `uid` DESPUÉS de `requireUser`. Mismo criterio fail-closed: sin token
 * verificable devuelve `null`; nunca se acepta una cookie de rol sin firma.
 */
export async function getVerifiedIdentity(request: Request): Promise<VerifiedSessionIdentity | null> {
    const identity = await resolveVerifiedIdentity(request);
    return 'reason' in identity ? null : { uid: identity.uid, email: identity.email };
}

/**
 * Exige un usuario autenticado (rol mínimo `USER`) sobre sesión firmada.
 * Fail-closed: 401 sin credencial / credencial inválida, 503 sin Firebase,
 * 403 si el rol en base de datos no alcanza `USER`.
 */
export async function requireUser(request: Request): Promise<UserAuthResult> {
    const identity = await resolveVerifiedIdentity(request);

    if ('reason' in identity) {
        if (identity.reason === 'unconfigured') {
            return deny(503, 'System Error: Auth service not configured') as UserAuthResult;
        }
        return deny(401, 'Unauthorized: Missing or invalid session credentials') as UserAuthResult;
    }

    try {
        let authorized = await UserService.hasRole(identity.uid, Role.USER);
        if (!authorized) {
            // Provisión perezosa: el token está verificado, así que el perfil
            // puede crearse con el rol base (`EXPLORADOR` ⇒ satisface `USER`).
            const profile = await UserService.getOrCreateProfile(identity.uid, identity.email);
            authorized = profile !== null;
        }
        if (!authorized) {
            return deny(403, 'Forbidden: Requires USER role') as UserAuthResult;
        }
    } catch (err) {
        console.error('[AUTH_GUARD] Error checking user role:', err);
        return deny(500, 'System Error: Role check failed') as UserAuthResult;
    }

    return { ok: true, uid: identity.uid, email: identity.email };
}
