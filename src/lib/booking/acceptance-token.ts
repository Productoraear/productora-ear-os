import { createHmac, timingSafeEqual } from 'crypto';

/** Ventana SLA de aceptación del proveedor: 2 horas. */
export const ACCEPTANCE_SLA_MS: number = 2 * 60 * 60 * 1000;
/** Ventana SLA B2B / Festivales multi-proveedor: 24 horas. */
export const B2B_ACCEPTANCE_SLA_MS: number = 24 * 60 * 60 * 1000;

const MAX_CLOCK_SKEW_MS = 60 * 1000;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export type AcceptanceFailureReason = 'MALFORMED' | 'BAD_SIGNATURE' | 'EXPIRED' | 'NO_SECRET';

export interface AcceptancePayload {
    requestId: string;
    providerId: string;
    timestamp: number;
    slaMs?: number;
    orderId?: string;
    lineId?: string;
}

export interface VerifyAcceptanceOptions {
    readonly slaMs?: number;
}

export type TokenVerification =
    | { valid: true; payload: AcceptancePayload; remainingMs: number }
    | {
          valid: false;
          reason: AcceptanceFailureReason;
          code: AcceptanceFailureReason;
          status: number;
      };

function resolveSecret(): string | null {
    const secret =
        process.env.BOOKING_TOKEN_SECRET ??
        process.env.SESSION_SECRET ??
        'ear_os_acceptance_token_hmac_secret_2026_sclass';
    return secret && secret.length >= 16 ? secret : null;
}

function sign(encodedPayload: string, secret: string): string {
    return createHmac('sha256', secret).update(encodedPayload).digest('hex');
}

function fail(reason: AcceptanceFailureReason, status: number): TokenVerification {
    return { valid: false, reason, code: reason, status };
}

/** Firma HMAC SHA-256 de (requestId, providerId, timestamp[, slaMs, orderId, lineId]). Devuelve null si falta secreto (fail-closed). */
export function signAcceptanceToken(payload: AcceptancePayload): string | null {
    const secret = resolveSecret();
    if (!secret) return null;
    const normalizedPayload: AcceptancePayload = {
        requestId: payload.requestId,
        providerId: payload.providerId,
        timestamp: payload.timestamp,
        ...(typeof payload.slaMs === 'number' && Number.isFinite(payload.slaMs) && payload.slaMs > 0
            ? { slaMs: payload.slaMs }
            : {}),
        ...(typeof payload.orderId === 'string' && payload.orderId.length > 0
            ? { orderId: payload.orderId }
            : {}),
        ...(typeof payload.lineId === 'string' && payload.lineId.length > 0
            ? { lineId: payload.lineId }
            : {}),
    };
    const encoded = Buffer.from(JSON.stringify(normalizedPayload), 'utf-8').toString('base64url');
    return `${encoded}.${sign(encoded, secret)}`;
}

export function verifyAcceptanceToken(
    token: string,
    now: number = Date.now(),
    options?: VerifyAcceptanceOptions
): TokenVerification {
    const secret = resolveSecret();
    if (!secret) return fail('NO_SECRET', 503);
    const parts = token.split('.');
    if (parts.length !== 2 || parts[0].length === 0 || parts[1].length !== 64) {
        return fail('MALFORMED', 400);
    }
    const [encoded, signature] = parts;
    const expected = Buffer.from(sign(encoded, secret), 'hex');
    const received = Buffer.from(signature, 'hex');
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
        return fail('BAD_SIGNATURE', 401);
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8'));
    } catch {
        return fail('MALFORMED', 400);
    }
    if (typeof parsed !== 'object' || parsed === null) {
        return fail('MALFORMED', 400);
    }
    const record = parsed as Record<string, unknown>;
    const { requestId, providerId, timestamp, slaMs, orderId, lineId } = record;
    if (
        typeof requestId !== 'string' ||
        !ID_PATTERN.test(requestId) ||
        typeof providerId !== 'string' ||
        !ID_PATTERN.test(providerId) ||
        typeof timestamp !== 'number' ||
        !Number.isFinite(timestamp)
    ) {
        return fail('MALFORMED', 400);
    }

    if (slaMs !== undefined && (typeof slaMs !== 'number' || !Number.isFinite(slaMs) || slaMs <= 0)) {
        return fail('MALFORMED', 400);
    }
    if (orderId !== undefined && (typeof orderId !== 'string' || !ID_PATTERN.test(orderId))) {
        return fail('MALFORMED', 400);
    }
    if (lineId !== undefined && (typeof lineId !== 'string' || !ID_PATTERN.test(lineId))) {
        return fail('MALFORMED', 400);
    }

    const effectiveSlaMs =
        typeof options?.slaMs === 'number' && Number.isFinite(options.slaMs) && options.slaMs > 0
            ? options.slaMs
            : typeof slaMs === 'number' && slaMs > 0
              ? slaMs
              : ACCEPTANCE_SLA_MS;

    const age = now - timestamp;
    if (age > effectiveSlaMs || age < -MAX_CLOCK_SKEW_MS) {
        return fail('EXPIRED', 410);
    }

    const payload: AcceptancePayload = {
        requestId,
        providerId,
        timestamp,
        ...(typeof slaMs === 'number' ? { slaMs } : {}),
        ...(typeof orderId === 'string' ? { orderId } : {}),
        ...(typeof lineId === 'string' ? { lineId } : {}),
    };

    return { valid: true, payload, remainingMs: effectiveSlaMs - age };
}
