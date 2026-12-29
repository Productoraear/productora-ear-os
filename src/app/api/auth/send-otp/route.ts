import { NextResponse, type NextRequest } from 'next/server';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { consumeRateLimit } from '@/lib/security/rateLimitGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type OtpRecord = {
  code: string;
  expiresAt: number;
  attempts: number;
};

const otpStore = new Map<string, OtpRecord>();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const email = value.trim().toLowerCase();
  return EMAIL_PATTERN.test(email) ? email : null;
}

function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

function pruneExpired(now: number): void {
  for (const [key, record] of otpStore.entries()) {
    if (record.expiresAt <= now) {
      otpStore.delete(key);
    }
  }
}

const SendOtpSchema = z.object({
  email: z.string().trim().email().max(180),
}).strict();

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  const guard = consumeRateLimit(ip);
  if (!guard.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many requests. Try again later.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil(guard.retryAfterMs / 1000))),
          'Cache-Control': 'no-store',
        },
      },
    );
  }
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'Invalid JSON body.',
      },
      { status: 400 },
    );
  }

  const parsedOtp = SendOtpSchema.safeParse(body);
  if (!parsedOtp.success) {
    return NextResponse.json(
      {
        ok: false,
        error: 'A valid email is required.',
      },
      { status: 400 },
    );
  }

  const email = parsedOtp.data.email.toLowerCase();

  const now = Date.now();
  pruneExpired(now);

  const existing = otpStore.get(email);

  if (existing && existing.expiresAt > now && existing.attempts >= 5) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Too many attempts. Try again later.',
      },
      { status: 429 },
    );
  }

  const code = generateOtp();
  const expiresAt = now + 5 * 60 * 1000;

  otpStore.set(email, {
    code,
    expiresAt,
    attempts: 0,
  });

  return NextResponse.json({
    ok: true,
    message: 'OTP sent.',
    expiresInSeconds: 300,
  });
}

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    {
      ok: false,
      error: 'Method not allowed.',
    },
    { status: 405 },
  );
}