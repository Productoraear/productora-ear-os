/**
 * Fachada de compatibilidad hacia `src/modules/rental-erp/ops-service.ts`.
 * Conserva `tenantId = 'ear-core'` por defecto para invocadores legados.
 */
import { z } from 'zod';
import {
  ChecklistEntrySchema,
  CreateAlbaranSchema,
  ImageMarkerSchema,
  OPERATIONAL_ALERT_CADENCES,
  QrScanLogEntrySchema,
  TransitionReservationSchema,
  UpdateAlbaranSchema,
  UpdateIncidentOps2Schema,
  UpsertFleetUnitSchema,
  createAlbaran as createAlbaranScoped,
  enqueueOperationalOutboxAlerts as enqueueAlertsScoped,
  listAlbaranesWithReservations as listAlbaranesScoped,
  listFleetWithItvAlerts as listFleetScoped,
  transitionOrSwapReservation as transitionOrSwapScoped,
  updateAlbaranChecklistAndSignature as updateAlbaranScoped,
  upsertFleetUnit as upsertFleetScoped,
  type AlbaranRowDto,
  type FleetUnitWithItvDto,
  type OperationalAlertCadence,
} from '@/modules/rental-erp/ops-service';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';

export {
  ChecklistEntrySchema,
  CreateAlbaranSchema,
  ImageMarkerSchema,
  OPERATIONAL_ALERT_CADENCES,
  QrScanLogEntrySchema,
  TransitionReservationSchema,
  UpdateAlbaranSchema,
  UpdateIncidentOps2Schema,
  UpsertFleetUnitSchema,
  type AlbaranRowDto,
  type FleetUnitWithItvDto,
  type OperationalAlertCadence,
};

export function listAlbaranesWithReservations(tenantId: string = ROOT_TENANT_ID) {
  return listAlbaranesScoped(tenantId);
}

export function createAlbaran(
  input: z.infer<typeof CreateAlbaranSchema>,
  tenantId: string = ROOT_TENANT_ID,
) {
  return createAlbaranScoped(input, tenantId);
}

export function updateAlbaranChecklistAndSignature(
  input: z.infer<typeof UpdateAlbaranSchema>,
  actorUserId: string,
  tenantId: string = ROOT_TENANT_ID,
) {
  return updateAlbaranScoped(input, actorUserId, tenantId);
}

export function transitionOrSwapReservation(
  input: z.infer<typeof TransitionReservationSchema>,
  actorUserId: string,
  tenantId: string = ROOT_TENANT_ID,
) {
  return transitionOrSwapScoped(input, actorUserId, tenantId);
}

export function listFleetWithItvAlerts(
  asOf: Date = new Date(),
  tenantId: string = ROOT_TENANT_ID,
) {
  return listFleetScoped(tenantId, asOf);
}

export function upsertFleetUnit(
  input: z.infer<typeof UpsertFleetUnitSchema>,
  tenantId: string = ROOT_TENANT_ID,
) {
  return upsertFleetScoped(input, tenantId);
}

export function enqueueOperationalOutboxAlerts(
  actorUserId: string,
  cadence: OperationalAlertCadence = 'all',
  dryRun = false,
  tenantId: string = ROOT_TENANT_ID,
) {
  return enqueueAlertsScoped(actorUserId, cadence, dryRun, tenantId);
}
