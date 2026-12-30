import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateInventoryItemSchema,
  UpdateInventoryItemSchema,
  createInventoryItem,
  listInventoryWithMetrics,
  updateInventoryItem,
} from '@/lib/inventory/almacen-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const items = await listInventoryWithMetrics();
    return NextResponse.json({ ok: true, items, total: items.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_LISTING_INVENTORY';
    return NextResponse.json({ ok: false, errorCode: 'INVENTORY_ERROR', message }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = CreateInventoryItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const created = await createInventoryItem(parsed.data);
    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ ok: false, errorCode: 'DUPLICATE_KEY', message: 'Ya existe un equipo con ese número de serie, SKU o QR.' }, { status: 409 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_CREATING_ITEM';
    return NextResponse.json({ ok: false, errorCode: 'CREATE_ERROR', message }, { status: 500 });
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = UpdateInventoryItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const updated = await updateInventoryItem(parsed.data);
    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_UPDATING_ITEM';
    return NextResponse.json({ ok: false, errorCode: 'UPDATE_ERROR', message }, { status: 500 });
  }
}
