import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  AddVehicleServiceLogSchema,
  CrossTenantError,
  RepairsTreasuryDomainError,
  UpdateFleetExtendedSpecsSchema,
  UpsertFleetUnitSchema,
  addVehicleServiceLog,
  enqueueOperationalOutboxAlerts,
  getExtendedFleetOverview,
  listFleetWithItvAlerts,
  resolveAdminTenantId,
  updateFleetExtendedSpecs,
  upsertFleetUnit,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const EnqueueAlertsSchema = z.object({ enqueueAlerts: z.literal(true) }).strict();

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const [overview, extended] = await Promise.all([
      listFleetWithItvAlerts(tenantId),
      getExtendedFleetOverview(tenantId),
    ]);
    return NextResponse.json({ ok: true, ...overview, ...extended });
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
      const tenantId = await resolveAdminTenantId(request);
      const result = await enqueueOperationalOutboxAlerts(auth.uid, 'all', false, tenantId);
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
    const tenantId = await resolveAdminTenantId(request);
    const unit = await upsertFleetUnit(parsed.data, tenantId);
    return NextResponse.json({ ok: true, unit }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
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

  try {
    const tenantId = await resolveAdminTenantId(request);
    const raw = (body ?? {}) as Record<string, unknown>;
    if (raw.action === 'extended_specs') {
      const extParsed = UpdateFleetExtendedSpecsSchema.safeParse(raw.data);
      if (!extParsed.success) {
        return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: extParsed.error.issues }, { status: 400 });
      }
      const unit = await updateFleetExtendedSpecs(extParsed.data, tenantId);
      return NextResponse.json({ ok: true, unit });
    }
    if (raw.action === 'service_log') {
      const logParsed = AddVehicleServiceLogSchema.safeParse(raw.data);
      if (!logParsed.success) {
        return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: logParsed.error.issues }, { status: 400 });
      }
      const item = await addVehicleServiceLog(logParsed.data, tenantId);
      return NextResponse.json({ ok: true, item }, { status: 201 });
    }
    const parsed = UpsertFleetUnitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
    }
    const unit = await upsertFleetUnit(parsed.data, tenantId);
    return NextResponse.json({ ok: true, unit });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    if (err instanceof RepairsTreasuryDomainError) {
      return NextResponse.json({ ok: false, errorCode: err.code, message: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'ERROR_UPDATING_FLEET_UNIT';
    return NextResponse.json({ ok: false, errorCode: 'FLEET_UPDATE_ERROR', message }, { status: 500 });
  }
}
