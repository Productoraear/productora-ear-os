import crypto from 'node:crypto';
import { safeEqual } from '@/lib/security/constantTime';

export const DESPEINADAS_SESSION_COOKIE = 'despeinadas_admin_session';
export const DESPEINADAS_SESSION_TTL_SECONDS = 60 * 60 * 12;

interface DespeinadasSessionPayload {
  readonly sub: 'tere-admin';
  readonly salon: 'despeinadas';
  readonly email: string;
  readonly iat: number;
  readonly exp: number;
}

function cleanEnv(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^["']|["']$/g, '');
}

function getSigningSecret(): string {
  const dedicated = cleanEnv(process.env.DESPEINADAS_SESSION_SECRET);
  if (dedicated) return dedicated;
  return cleanEnv(process.env.NEXTAUTH_SECRET);
}

function getAcceptedCredentials(): string[] {
  const candidates = [
    cleanEnv(process.env.DESPEINADAS_ADMIN_PASSWORD),
    cleanEnv(process.env.DESPEINADAS_ADMIN_PIN),
    cleanEnv(process.env.EAR_ADMIN_PASSWORD),
    cleanEnv(process.env.EAR_MASTER_PIN),
  ];
  return candidates.filter((c) => c.length > 0);
}

export function isDespeinadasAuthConfigured(): boolean {
  return getSigningSecret().length >= 16 && getAcceptedCredentials().length > 0;
}

export function verifyDespeinadasPassword(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  const accepted = getAcceptedCredentials();
  if (accepted.length === 0) return false;

  let matched = false;
  for (const expected of accepted) {
    if (safeEqual(trimmed, expected)) {
      matched = true;
    }
  }
  return matched;
}

function computeSignature(payloadB64: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payloadB64, 'utf8').digest('hex');
}

export function signDespeinadasSession(email: string): string | null {
  const secret = getSigningSecret();
  if (secret.length < 16) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const payload: DespeinadasSessionPayload = {
    sub: 'tere-admin',
    salon: 'despeinadas',
    email: email.trim() || 'tere@despeinadas.es',
    iat: nowSec,
    exp: nowSec + DESPEINADAS_SESSION_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigHex = computeSignature(payloadB64, secret);
  return `${payloadB64}.${sigHex}`;
}

export function verifyDespeinadasSessionToken(token: string | undefined): {
  authenticated: boolean;
  email: string | null;
} {
  if (!token || typeof token !== 'string') {
    return { authenticated: false, email: null };
  }
  const secret = getSigningSecret();
  if (secret.length < 16) {
    return { authenticated: false, email: null };
  }

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) {
    return { authenticated: false, email: null };
  }

  const payloadB64 = token.slice(0, dotIdx);
  const sigHex = token.slice(dotIdx + 1);
  if (!/^[a-f0-9]{64}$/i.test(sigHex)) {
    return { authenticated: false, email: null };
  }

  const expectedSigHex = computeSignature(payloadB64, secret);
  if (!safeEqual(sigHex.toLowerCase(), expectedSigHex.toLowerCase())) {
    return { authenticated: false, email: null };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as Partial<DespeinadasSessionPayload>;

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      parsed.sub !== 'tere-admin' ||
      parsed.salon !== 'despeinadas' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSec ||
      typeof parsed.email !== 'string' ||
      parsed.email.trim().length === 0
    ) {
      return { authenticated: false, email: null };
    }

    return { authenticated: true, email: parsed.email.trim() };
  } catch {
    return { authenticated: false, email: null };
  }
}
