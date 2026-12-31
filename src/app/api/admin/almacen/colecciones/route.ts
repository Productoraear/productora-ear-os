import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CrossTenantError, resolveAdminTenantId } from '@/modules/rental-erp/tenant-context';
import {
  CreateCollectionSchema,
  SpacesStockDomainError,
  createCollection,
  listCollections,
  resolveItemCombinedChecklist,
} from '@/modules/rental-erp/spaces-stock-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function handleError(err: unknown): NextResponse {
  if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
  if (err instanceof SpacesStockDomainError) return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY', message: 'Colección duplicada.' }, { status: 409 });
  }
  const message = err instanceof Error ? err.message : 'COLLECTIONS_ERROR';
  return NextResponse.json({ ok: false, errorCode: 'COLLECTIONS_ERROR', message }, { status: 500 });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const url = new URL(request.url);
    const equipmentId = url.searchParams.get('resolveChecklistFor');
    if (equipmentId) {
      const checklist = await resolveItemCombinedChecklist(equipmentId, tenantId);
      return NextResponse.json({ ok: true, tenantId, checklist });
    }
    const entityType = url.searchParams.get('entityType') ?? undefined;
    const collections = await listCollections(tenantId, entityType);
    return NextResponse.json({ ok: true, tenantId, collections });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  try {
    const tenantId = await resolveAdminTenantId(request);
    const body = (raw ?? {}) as Record<string, unknown>;
    const parsed = CreateCollectionSchema.safeParse(body.data ?? raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    }
    const item = await createCollection(parsed.data, tenantId);
    return NextResponse.json({ ok: true, tenantId, item }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
