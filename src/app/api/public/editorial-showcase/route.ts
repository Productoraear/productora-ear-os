import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getPublicEditorialShowcase } from '@/lib/editorial/spector-showcase-service';
import { consumeRateLimit } from '@/lib/security/rateLimitGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLIC_HEADERS: Record<string, string> = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  const guard = consumeRateLimit(ip);
  if (!guard.allowed) {
    return NextResponse.json(
      { ok: false, errorCode: 'RATE_LIMITED', traceId },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil(guard.retryAfterMs / 1000))),
          'Cache-Control': 'no-store',
        },
      }
    );
  }
  try {
    const showcase = await getPublicEditorialShowcase();
    return NextResponse.json(showcase, {
      status: 200,
      headers: {
        ...PUBLIC_HEADERS,
        'X-Trace-Id': traceId,
      },
    });
  } catch (error: unknown) {
    console.error('[api/public/editorial-showcase] error', {
      traceId,
      name: error instanceof Error ? error.name : 'UnknownError',
    });
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INTERNAL_ERROR',
        traceId,
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'X-Trace-Id': traceId,
        },
      }
    );
  }
}
