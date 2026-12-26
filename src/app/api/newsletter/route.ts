import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { NewsletterSubscribeSchema } from '@/lib/schemas/editorial-spector-contract';
import { subscribeNewsletterIdempotent } from '@/lib/editorial/spector-showcase-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        traceId,
      },
      { status: 400, headers: { ...SECURITY_HEADERS, 'X-Trace-Id': traceId } }
    );
  }

  const parsed = NewsletterSubscribeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          code: i.code,
        })),
        traceId,
      },
      { status: 400, headers: { ...SECURITY_HEADERS, 'X-Trace-Id': traceId } }
    );
  }

  try {
    const result = await subscribeNewsletterIdempotent(parsed.data);
    return NextResponse.json(
      {
        ...result,
        traceId,
      },
      { status: 200, headers: { ...SECURITY_HEADERS, 'X-Trace-Id': traceId } }
    );
  } catch (error: unknown) {
    console.error('[api/newsletter] subscribe failed', {
      traceId,
      name: error instanceof Error ? error.name : 'UnknownError',
    });
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INTERNAL_ERROR',
        traceId,
      },
      { status: 500, headers: { ...SECURITY_HEADERS, 'X-Trace-Id': traceId } }
    );
  }
}
