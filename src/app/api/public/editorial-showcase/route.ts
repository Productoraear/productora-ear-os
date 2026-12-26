import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getPublicEditorialShowcase } from '@/lib/editorial/spector-showcase-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLIC_HEADERS: Record<string, string> = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(): Promise<NextResponse> {
  const traceId = randomUUID();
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
