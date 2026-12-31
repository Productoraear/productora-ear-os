/**
 * Fachada de compatibilidad hacia `src/modules/rental-erp/inventory-service.ts`.
 * Conserva `tenantId = 'ear-core'` por defecto para invocadores legados de Admin.
 * Los nuevos flujos multi-tenant deben importar directamente de `@/modules/rental-erp`.
 */
import { z } from 'zod';
import {
  CreateInventoryItemSchema,
  CreateKitSchema,
  CreateReservationSchema,
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_CONDITIONS,
  CreateIncidentSchema,
  CreateSubrentalSchema,
  UpdateIncidentSchema,
  UpdateInventoryItemSchema,
  UpdateSubrentalSchema,
  createInventoryItem as createInventoryItemScoped,
  createKit as createKitScoped,
  createSerializableReservation as createSerializableReservationScoped,
  getConflictsAndShortagesOverview as getConflictsScoped,
  listInventoryWithMetrics as listInventoryScoped,
  listKitsWithAvailability as listKitsScoped,
  searchPrivateProvidersForSubrental,
  updateInventoryItem as updateInventoryItemScoped,
  type ConflictRow,
  type InventoryItemWithMetrics,
  type KitWithAvailability,
} from '@/modules/rental-erp/inventory-service';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';

export {
  CreateIncidentSchema,
  CreateInventoryItemSchema,
  CreateKitSchema,
  CreateReservationSchema,
  CreateSubrentalSchema,
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_CONDITIONS,
  UpdateIncidentSchema,
  UpdateInventoryItemSchema,
  UpdateSubrentalSchema,
  searchPrivateProvidersForSubrental,
  type ConflictRow,
  type InventoryItemWithMetrics,
  type KitWithAvailability,
};

export function listInventoryWithMetrics(tenantId: string = ROOT_TENANT_ID) {
  return listInventoryScoped(tenantId);
}

export function createInventoryItem(
  input: z.infer<typeof CreateInventoryItemSchema>,
  tenantId: string = ROOT_TENANT_ID,
) {
  return createInventoryItemScoped(input, tenantId);
}

export function updateInventoryItem(
  input: z.infer<typeof UpdateInventoryItemSchema>,
  tenantId: string = ROOT_TENANT_ID,
) {
  return updateInventoryItemScoped(input, tenantId);
}

export function listKitsWithAvailability(
  startsAt: Date,
  endsAt: Date,
  tenantId: string = ROOT_TENANT_ID,
) {
  return listKitsScoped(startsAt, endsAt, tenantId);
}

export function createKit(
  input: z.infer<typeof CreateKitSchema>,
  tenantId: string = ROOT_TENANT_ID,
) {
  return createKitScoped(input, tenantId);
}

export function createSerializableReservation(
  input: z.infer<typeof CreateReservationSchema>,
  actorUserId: string,
  tenantId: string = ROOT_TENANT_ID,
) {
  return createSerializableReservationScoped(input, actorUserId, tenantId);
}

export function getConflictsAndShortagesOverview(
  windowStart: Date,
  windowEnd: Date,
  tenantId: string = ROOT_TENANT_ID,
) {
  return getConflictsScoped(windowStart, windowEnd, tenantId);
}
