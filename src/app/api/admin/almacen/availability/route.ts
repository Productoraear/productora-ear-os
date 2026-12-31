import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateReservationSchema,
  CrossTenantError,
  TransitionReservationSchema,
  createSerializableReservation,
  getConflictsAndShortagesOverview,
  listReservationsInWindow,
  resolveAdminTenantId,
  transitionOrSwapReservation,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function resolveWindow(url: URL): { startsAt: Date; endsAt: Date } {
  const s = url.searchParams.get('startsAt');
  const e = url.searchParams.get('endsAt');
  const now = new Date();
  const startsAt = s ? new Date(s) : now;
  const endsAt = e ? new Date(e) : new Date(now.getTime() + 30 * 86_400_000);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    return { startsAt: now, endsAt: new Date(now.getTime() + 30 * 86_400_000) };
  }
  return { startsAt, endsAt };
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const { startsAt, endsAt } = resolveWindow(new URL(request.url));
    const [overview, reservations] = await Promise.all([
      getConflictsAndShortagesOverview(startsAt, endsAt, tenantId),
      listReservationsInWindow(startsAt, endsAt, tenantId),
    ]);
    return NextResponse.json({
      ok: true,
      ...overview,
      reservations: reservations.map((r) => ({
        id: r.id,
        eventId: r.eventId,
        equipmentId: r.equipmentId,
        modelName: r.equipment.modelName,
        sku: r.equipment.sku,
        quantity: r.quantity,
        status: r.status,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
        effectiveStart: r.effectiveStart.toISOString(),
        effectiveEnd: r.effectiveEnd.toISOString(),
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_AVAILABILITY_OVERVIEW';
    return NextResponse.json({ ok: false, errorCode: 'AVAILABILITY_ERROR', message }, { status: 500 });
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

  const parsed = CreateReservationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const tenantId = await resolveAdminTenantId(request);
    const res = await createSerializableReservation(parsed.data, auth.uid, tenantId);
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, errorCode: 'STOCK_CONFLICT', availability: res.availability },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { ok: true, reservationId: res.reservationId, availability: res.availability },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_CREATING_RESERVATION';
    const status = message === 'EQUIPMENT_NOT_FOUND' ? 404 : message.startsWith('INVALID_TIME_WINDOW') ? 400 : 500;
    return NextResponse.json({ ok: false, errorCode: message }, { status });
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

  const parsed = TransitionReservationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const tenantId = await resolveAdminTenantId(request);
    const result = await transitionOrSwapReservation(parsed.data, auth.uid, tenantId);
    if (!result.ok) {
      return NextResponse.json(result, { status: 409 });
    }
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_TRANSITIONING_RESERVATION';
    const status =
      message === 'RESERVATION_NOT_FOUND' || message === 'TARGET_EQUIPMENT_NOT_FOUND' ? 404 : 500;
    return NextResponse.json({ ok: false, errorCode: message }, { status });
  }
}
