import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateSubrentalSchema,
  UpdateSubrentalSchema,
  searchPrivateProvidersForSubrental,
} from '@/lib/inventory/almacen-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const providerSearch = url.searchParams.get('providerSearch');
  const category = url.searchParams.get('category') ?? undefined;

  try {
    if (providerSearch !== null) {
      const providers = await searchPrivateProvidersForSubrental(providerSearch, category);
      return NextResponse.json({ ok: true, providers });
    }

    const subrentals = await prisma.subrentalOrder.findMany({
      include: { equipment: { select: { modelName: true, sku: true, category: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return NextResponse.json({ ok: true, subrentals });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_SUBRENTALS';
    return NextResponse.json({ ok: false, errorCode: 'SUBRENTALS_ERROR', message }, { status: 500 });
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

  const parsed = CreateSubrentalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const created = await prisma.subrentalOrder.create({
      data: {
        eventId: parsed.data.eventId,
        equipmentId: parsed.data.equipmentId,
        providerFichaKey: parsed.data.providerFichaKey ?? null,
        supplierName: parsed.data.supplierName,
        quantity: parsed.data.quantity,
        supplierCostCents: parsed.data.supplierCostCents,
        pickupAt: new Date(parsed.data.pickupAt),
        returnAt: new Date(parsed.data.returnAt),
        status: parsed.data.status,
        notes: parsed.data.notes ?? null,
      },
    });
    return NextResponse.json({ ok: true, subrental: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_CREATING_SUBRENTAL';
    return NextResponse.json({ ok: false, errorCode: 'SUBRENTAL_CREATE_ERROR', message }, { status: 500 });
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

  const parsed = UpdateSubrentalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const updated = await prisma.subrentalOrder.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      },
    });
    return NextResponse.json({ ok: true, subrental: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_UPDATING_SUBRENTAL';
    return NextResponse.json({ ok: false, errorCode: 'SUBRENTAL_UPDATE_ERROR', message }, { status: 500 });
  }
}
