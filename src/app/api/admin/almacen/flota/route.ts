import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  UpsertFleetUnitSchema,
  enqueueOperationalOutboxAlerts,
  listFleetWithItvAlerts,
  upsertFleetUnit,
} from '@/lib/inventory/almacen-ops2-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const EnqueueAlertsSchema = z.object({ enqueueAlerts: z.literal(true) }).strict();

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const overview = await listFleetWithItvAlerts();
    return NextResponse.json({ ok: true, ...overview });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_LISTING_FLEET';
    return NextResponse.json({ ok: false, errorCode: 'FLEET_ERROR', message }, { status: 500 });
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

  const enqueueParsed = EnqueueAlertsSchema.safeParse(body);
  if (enqueueParsed.success) {
    try {
      const result = await enqueueOperationalOutboxAlerts(auth.uid);
      return NextResponse.json({ ok: true, ...result }, { status: 201 });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ERROR_ENQUEUE_ALERTS';
      return NextResponse.json({ ok: false, errorCode: 'OUTBOX_ERROR', message }, { status: 500 });
    }
  }

  const parsed = UpsertFleetUnitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
  }

  try {
    const unit = await upsertFleetUnit(parsed.data);
    return NextResponse.json({ ok: true, unit }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_SAVING_FLEET_UNIT';
    return NextResponse.json({ ok: false, errorCode: 'FLEET_SAVE_ERROR', message }, { status: 500 });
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

  const parsed = UpsertFleetUnitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
  }

  try {
    const unit = await upsertFleetUnit(parsed.data);
    return NextResponse.json({ ok: true, unit });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ERROR_UPDATING_FLEET_UNIT';
    return NextResponse.json({ ok: false, errorCode: 'FLEET_UPDATE_ERROR', message }, { status: 500 });
  }
}
