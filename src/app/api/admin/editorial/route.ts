import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  AdminEditorialCreateSchema,
  AdminEditorialDeleteSchema,
  AdminEditorialPatchSchema,
  type EditorialErrorCode,
} from '@/lib/schemas/editorial-spector-contract';
import {
  createAdminEditorialEntity,
  getAdminEditorialOverview,
  softDeleteAdminEditorialEntity,
  updateAdminEditorialEntity,
} from '@/lib/editorial/spector-showcase-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

function errorResponse(
  status: number,
  errorCode: EditorialErrorCode,
  traceId: string,
  extra?: Record<string, unknown>
): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      errorCode,
      traceId,
      ...(extra ?? {}),
    },
    {
      status,
      headers: {
        ...SECURITY_HEADERS,
        'X-Trace-Id': traceId,
      },
    }
  );
}

function mapPrismaError(error: unknown, traceId: string): NextResponse {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return errorResponse(409, 'CONFLICT', traceId);
    }
    if (error.code === 'P2025') {
      return errorResponse(404, 'NOT_FOUND', traceId);
    }
  }
  console.error('[api/admin/editorial] unhandled error', {
    traceId,
    name: error instanceof Error ? error.name : 'UnknownError',
  });
  return errorResponse(500, 'INTERNAL_ERROR', traceId);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  try {
    const data = await getAdminEditorialOverview();
    return NextResponse.json(
      {
        ok: true,
        traceId,
        data,
      },
      {
        status: 200,
        headers: {
          ...SECURITY_HEADERS,
          'X-Trace-Id': traceId,
        },
      }
    );
  } catch (error: unknown) {
    return mapPrismaError(error, traceId);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return errorResponse(400, 'VALIDATION_ERROR', traceId);
  }

  const parsed = AdminEditorialCreateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse(400, 'VALIDATION_ERROR', traceId, {
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        code: i.code,
      })),
    });
  }

  try {
    const created = await createAdminEditorialEntity(parsed.data);
    return NextResponse.json(
      {
        ok: true,
        schemaVersion: 1,
        traceId,
        entity: parsed.data.entity,
        record: created,
      },
      {
        status: 201,
        headers: {
          ...SECURITY_HEADERS,
          'X-Trace-Id': traceId,
        },
      }
    );
  } catch (error: unknown) {
    return mapPrismaError(error, traceId);
  }
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return errorResponse(400, 'VALIDATION_ERROR', traceId);
  }

  const parsed = AdminEditorialPatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse(400, 'VALIDATION_ERROR', traceId, {
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        code: i.code,
      })),
    });
  }

  try {
    const updated = await updateAdminEditorialEntity(parsed.data);
    return NextResponse.json(
      {
        ok: true,
        schemaVersion: 1,
        traceId,
        entity: parsed.data.entity,
        record: updated,
      },
      {
        status: 200,
        headers: {
          ...SECURITY_HEADERS,
          'X-Trace-Id': traceId,
        },
      }
    );
  } catch (error: unknown) {
    return mapPrismaError(error, traceId);
  }
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return errorResponse(400, 'VALIDATION_ERROR', traceId);
  }

  const parsed = AdminEditorialDeleteSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse(400, 'VALIDATION_ERROR', traceId, {
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        code: i.code,
      })),
    });
  }

  try {
    const archived = await softDeleteAdminEditorialEntity(parsed.data);
    return NextResponse.json(
      {
        ok: true,
        schemaVersion: 1,
        traceId,
        entity: parsed.data.entity,
        record: archived,
      },
      {
        status: 200,
        headers: {
          ...SECURITY_HEADERS,
          'X-Trace-Id': traceId,
        },
      }
    );
  } catch (error: unknown) {
    return mapPrismaError(error, traceId);
  }
}
