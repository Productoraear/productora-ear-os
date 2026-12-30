import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/security/adminGuard';
import { CreateIncidentSchema, UpdateIncidentSchema } from '@/lib/inventory/almacen-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const incidents = await prisma.equipmentIncident.findMany({
      include: { equipment: { select: { modelName: true, sku: true, serialNumber: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return NextResponse.json({ ok: true, incidents });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_LISTING_INCIDENTS';
    return NextResponse.json({ ok: false, errorCode: 'INCIDENTS_ERROR', message }, { status: 500 });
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

  const parsed = CreateIncidentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const code = `INC-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const created = await prisma.equipmentIncident.create({
      data: {
        code,
        equipmentId: parsed.data.equipmentId,
        eventId: parsed.data.eventId ?? null,
        waybillId: parsed.data.waybillId ?? null,
        severity: parsed.data.severity,
        detectedIn: parsed.data.detectedIn,
        blocksAvailability: parsed.data.blocksAvailability,
        affectedQty: parsed.data.affectedQty,
        description: parsed.data.description,
        estimatedCostCents: parsed.data.estimatedCostCents ?? null,
        chargeToClient: parsed.data.chargeToClient,
        billableCents: parsed.data.billableCents ?? null,
        status: 'OPEN',
      },
    });
    return NextResponse.json({ ok: true, incident: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_CREATING_INCIDENT';
    return NextResponse.json({ ok: false, errorCode: 'INCIDENT_CREATE_ERROR', message }, { status: 500 });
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

  const parsed = UpdateIncidentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const updated = await prisma.equipmentIncident.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.blocksAvailability !== undefined ? { blocksAvailability: parsed.data.blocksAvailability } : {}),
        ...(parsed.data.actualCostCents !== undefined ? { actualCostCents: parsed.data.actualCostCents } : {}),
        ...(parsed.data.billableCents !== undefined ? { billableCents: parsed.data.billableCents } : {}),
      },
    });
    return NextResponse.json({ ok: true, incident: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_UPDATING_INCIDENT';
    return NextResponse.json({ ok: false, errorCode: 'INCIDENT_UPDATE_ERROR', message }, { status: 500 });
  }
}
