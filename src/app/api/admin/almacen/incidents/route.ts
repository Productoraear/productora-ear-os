import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  CreateIncidentSchema,
  CrossTenantError,
  UpdateIncidentOps2Schema,
  createIncidentForTenant,
  listIncidentsByTenant,
  resolveAdminTenantId,
  updateIncidentForTenant,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = await resolveAdminTenantId(request);
    const incidents = await listIncidentsByTenant(tenantId);
    return NextResponse.json({ ok: true, tenantId, incidents });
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
    const tenantId = await resolveAdminTenantId(request);
    const created = await createIncidentForTenant(parsed.data, tenantId);
    return NextResponse.json({ ok: true, incident: created }, { status: 201 });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_CREATING_INCIDENT';
    const status = message === 'EQUIPMENT_NOT_FOUND' ? 404 : 500;
    return NextResponse.json({ ok: false, errorCode: 'INCIDENT_CREATE_ERROR', message }, { status });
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

  const parsed = UpdateIncidentOps2Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const tenantId = await resolveAdminTenantId(request);
    const updated = await updateIncidentForTenant(
      parsed.data.id,
      {
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        ...(parsed.data.blocksAvailability !== undefined ? { blocksAvailability: parsed.data.blocksAvailability } : {}),
        ...(parsed.data.estimatedCostCents !== undefined ? { estimatedCostCents: parsed.data.estimatedCostCents } : {}),
        ...(parsed.data.actualCostCents !== undefined ? { actualCostCents: parsed.data.actualCostCents } : {}),
        ...(parsed.data.billableCents !== undefined ? { billableCents: parsed.data.billableCents } : {}),
        ...(parsed.data.chargeToClient !== undefined ? { chargeToClient: parsed.data.chargeToClient } : {}),
        ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
        ...(parsed.data.imageMarkers !== undefined ? { imageMarkersJson: parsed.data.imageMarkers } : {}),
      },
      tenantId,
    );
    return NextResponse.json({ ok: true, incident: updated });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_UPDATING_INCIDENT';
    const status = message === 'INCIDENT_NOT_FOUND' ? 404 : 500;
    return NextResponse.json({ ok: false, errorCode: 'INCIDENT_UPDATE_ERROR', message }, { status });
  }
}
