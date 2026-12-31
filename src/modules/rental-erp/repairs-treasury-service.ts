import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  assertSameTenant,
  assertTenantId,
  scopeByTenant,
} from '@/modules/rental-erp/tenant-context';
import {
  CANONICAL_TAX_PROFILES,
  TAX_KINDS,
  computeDocumentTotalsCents,
  ensureCanonicalTaxProfiles,
  nextDocNumber,
} from '@/modules/rental-erp/finance-service';

// =========================================================================
// VOCABULARIOS CERRADOS (RFC-OPS-9 · Paridad Filmo OS)
// =========================================================================

export const INCIDENT_KANBAN_STATUSES = [
  'draft',
  'open',
  'waiting',
  'repairing',
  'complete',
  'lost',
] as const;
export type IncidentKanbanStatus = (typeof INCIDENT_KANBAN_STATUSES)[number];

export const REPAIR_TICKET_STATUSES = [
  'draft',
  'sent',
  'partially_converted',
  'fully_invoiced',
  'closed',
] as const;

export const VEHICLE_SERVICE_TYPES = [
  'maintenance',
  'repair',
  'itv',
  'transport',
  'inspection',
] as const;

export const PO_LINE_TYPES = [
  'SUBRENTAL',
  'STOCK_PURCHASE',
  'RESALE_PURCHASE',
  'CONSUMABLE',
  'TECHNICIAN',
  'TRANSPORT',
  'REPAIR',
  'CONSIGNMENT',
] as const;

export const PAYMENT_METHOD_TYPES = [
  'bank_transfer',
  'card',
  'cash',
  'other',
  'sepa_direct_debit',
] as const;

export const LEDGER_CLASSES = ['income', 'expense', 'asset', 'liability'] as const;

export const DEFAULT_PAYMENT_METHODS: ReadonlyArray<{
  name: string;
  methodType: (typeof PAYMENT_METHOD_TYPES)[number];
  isDefault: boolean;
}> = [
  { name: 'Transferencia bancaria', methodType: 'bank_transfer', isDefault: true },
  { name: 'Tarjeta / TPV', methodType: 'card', isDefault: false },
  { name: 'Adeudo directo SEPA', methodType: 'sepa_direct_debit', isDefault: false },
  { name: 'Efectivo / Caja', methodType: 'cash', isDefault: false },
  { name: 'Otro método', methodType: 'other', isDefault: false },
];

export const DEFAULT_LEDGER_ACCOUNTS: ReadonlyArray<{
  code: string;
  name: string;
  accountClass: (typeof LEDGER_CLASSES)[number];
  isDefaultSales: boolean;
  isDefaultPurchases: boolean;
}> = [
  { code: '705000', name: 'Ingresos por alquiler AV y servicios', accountClass: 'income', isDefaultSales: true, isDefaultPurchases: false },
  { code: '600000', name: 'Compras y subalquileres', accountClass: 'expense', isDefaultSales: false, isDefaultPurchases: true },
  { code: '622000', name: 'Reparaciones y conservación', accountClass: 'expense', isDefaultSales: false, isDefaultPurchases: false },
  { code: '572000', name: 'Bancos e instituciones de crédito', accountClass: 'asset', isDefaultSales: false, isDefaultPurchases: false },
  { code: '570000', name: 'Caja euros', accountClass: 'asset', isDefaultSales: false, isDefaultPurchases: false },
];

export class RepairsTreasuryDomainError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 409) {
    super(message);
    this.name = 'RepairsTreasuryDomainError';
    this.code = code;
    this.status = status;
  }
}

// =========================================================================
// FUNCIONES PURAS DETERMINISTAS (CÉNTIMOS ENTEROS INT)
// =========================================================================

export function normalizeIncidentKanbanStatus(raw: string): IncidentKanbanStatus {
  const s = raw.trim().toLowerCase();
  if (s === 'draft') return 'draft';
  if (s === 'waiting') return 'waiting';
  if (s === 'repairing') return 'repairing';
  if (s === 'complete' || s === 'closed' || s === 'invoiced') return 'complete';
  if (s === 'lost') return 'lost';
  return 'open';
}

export function computeConsignmentSplitCents(
  grossRevenueCents: number,
  commissionBps: number,
): { grossRevenueCents: number; commissionBps: number; companyFeeCents: number; ownerShareCents: number } {
  const safeGross = Math.max(0, Math.round(grossRevenueCents));
  const safeBps = Math.max(0, Math.min(10_000, Math.round(commissionBps)));
  const companyFeeCents = Math.round((safeGross * safeBps) / 10_000);
  const ownerShareCents = safeGross - companyFeeCents;
  return { grossRevenueCents: safeGross, commissionBps: safeBps, companyFeeCents, ownerShareCents };
}

export function computeCashSessionDiscrepancyCents(
  openingBalanceCents: number,
  cashInCents: number,
  cashOutCents: number,
  countedClosingCents: number,
): { expectedClosingCents: number; discrepancyCents: number } {
  const expectedClosingCents =
    Math.round(openingBalanceCents) + Math.round(cashInCents) - Math.round(cashOutCents);
  const discrepancyCents = Math.round(countedClosingCents) - expectedClosingCents;
  return { expectedClosingCents, discrepancyCents };
}

function genCode(prefix: string): string {
  return `${prefix}-${new Date().getUTCFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

function taxRateFromList(taxKind: string, profiles: ReadonlyArray<{ taxKind: string; rateBps: number }>): number {
  return (
    profiles.find((p) => p.taxKind === taxKind)?.rateBps ??
    CANONICAL_TAX_PROFILES.find((p) => p.taxKind === taxKind)?.rateBps ??
    2100
  );
}

// =========================================================================
// SCHEMAS ZOD .STRICT()
// =========================================================================

export const AddIncidentCommentSchema = z
  .object({
    incidentId: z.string().min(1),
    authorName: z.string().trim().min(2).max(120),
    body: z.string().trim().min(1).max(1000),
  })
  .strict();

export const CreateRepairTicketSchema = z
  .object({
    contactName: z.string().trim().min(2).max(140),
    contactNif: z.string().trim().max(32).optional().nullable(),
    orderId: z.string().trim().max(120).optional().nullable(),
    projectId: z.string().trim().max(120).optional().nullable(),
    taxKind: z.enum(TAX_KINDS).default('IVA_21'),
    sourceIncidentIds: z.array(z.string().min(1)).max(50).optional(),
    notes: z.string().trim().max(800).optional().nullable(),
    lines: z
      .array(
        z
          .object({
            description: z.string().trim().min(2).max(200),
            quantity: z.number().int().min(1).max(1000).default(1),
            unitPriceCents: z.number().int().min(0).max(500_000_000),
            incidentId: z.string().trim().max(120).optional().nullable(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();

export const UpdateRepairTicketStatusSchema = z
  .object({
    id: z.string().min(1),
    status: z.enum(REPAIR_TICKET_STATUSES),
  })
  .strict();

export const UpdateFleetExtendedSpecsSchema = z
  .object({
    id: z.string().min(1),
    widthCm: z.number().int().min(0).max(2000).optional().nullable(),
    heightCm: z.number().int().min(0).max(2000).optional().nullable(),
    lengthCm: z.number().int().min(0).max(5000).optional().nullable(),
    areaM2: z.number().finite().min(0).max(500).optional().nullable(),
    internalCostCents: z.number().int().min(0).max(100_000_000).optional().nullable(),
    fixedRateCents: z.number().int().min(0).max(100_000_000).optional().nullable(),
    subrentalCostCents: z.number().int().min(0).max(100_000_000).optional().nullable(),
    showInPlanner: z.boolean().optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  })
  .strict();

export const AddVehicleServiceLogSchema = z
  .object({
    vehicleId: z.string().min(1),
    serviceType: z.enum(VEHICLE_SERVICE_TYPES).default('maintenance'),
    costCents: z.number().int().min(0).max(100_000_000).default(0),
    odometerKm: z.number().int().min(0).max(5_000_000).optional().nullable(),
    provider: z.string().trim().max(140).optional().nullable(),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const CreatePurchaseRequestSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    supplierName: z.string().trim().max(140).optional().nullable(),
    equipmentId: z.string().trim().max(120).optional().nullable(),
    quantity: z.number().int().min(1).max(10_000).default(1),
    estNetCents: z.number().int().min(0).max(500_000_000).default(0),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const CreateCustomPoTypeSchema = z
  .object({
    code: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(240).optional().nullable(),
  })
  .strict();

export const AddPurchaseOrderLineSchema = z
  .object({
    purchaseOrderId: z.string().min(1),
    lineType: z.enum(PO_LINE_TYPES).default('STOCK_PURCHASE'),
    description: z.string().trim().min(2).max(200),
    quantity: z.number().int().min(1).max(10_000).default(1),
    unitCostCents: z.number().int().min(0).max(500_000_000),
  })
  .strict();

export const CreateConsignmentSettlementSchema = z
  .object({
    ownerName: z.string().trim().min(2).max(140),
    ownerNif: z.string().trim().max(32).optional().nullable(),
    orderId: z.string().trim().max(120).optional().nullable(),
    periodLabel: z.string().trim().max(80).optional().nullable(),
    grossRevenueCents: z.number().int().min(1).max(500_000_000),
    commissionBps: z.number().int().min(0).max(10_000).default(2000),
    lockedLineIds: z.array(z.string().min(1)).max(100).default([]),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const OpenCashSessionSchema = z
  .object({
    treasuryAccountId: z.string().min(1),
    openingBalanceCents: z.number().int().min(0).max(500_000_000).default(0),
    notes: z.string().trim().max(300).optional().nullable(),
  })
  .strict();

export const CloseCashSessionSchema = z
  .object({
    id: z.string().min(1),
    cashInCents: z.number().int().min(0).max(500_000_000).default(0),
    cashOutCents: z.number().int().min(0).max(500_000_000).default(0),
    countedClosingCents: z.number().int().min(0).max(500_000_000),
    notes: z.string().trim().max(300).optional().nullable(),
  })
  .strict();

export const CreatePaymentMethodSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    methodType: z.enum(PAYMENT_METHOD_TYPES).default('bank_transfer'),
    isDefault: z.boolean().default(false),
  })
  .strict();

export const CreateLedgerAccountSchema = z
  .object({
    code: z.string().trim().min(2).max(20),
    name: z.string().trim().min(2).max(120),
    accountClass: z.enum(LEDGER_CLASSES).default('income'),
  })
  .strict();

// =========================================================================
// 1. INCIDENCIAS KANBAN + COMENTARIOS + REPAIR TICKETS
// =========================================================================

export async function addIncidentComment(
  input: z.infer<typeof AddIncidentCommentSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const inc = await prisma.equipmentIncident.findUnique({ where: { id: input.incidentId } });
  if (!inc) throw new RepairsTreasuryDomainError('INCIDENT_NOT_FOUND', 'Incidencia no encontrada.', 404);
  assertSameTenant(inc.tenantId, tid);
  return prisma.incidentComment.create({
    data: {
      tenantId: tid,
      incidentId: inc.id,
      authorName: input.authorName,
      body: input.body,
    },
  });
}

export async function listRepairTicketsOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [tickets, incidents] = await Promise.all([
    prisma.repairTicket.findMany({
      where: scopeByTenant(tid),
      include: { lines: true },
      orderBy: { createdAt: 'desc' },
      take: 150,
    }),
    prisma.equipmentIncident.findMany({
      where: scopeByTenant(tid),
      include: {
        equipment: { select: { modelName: true, sku: true } },
        comments: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    }),
  ]);

  return {
    tenantId: tid,
    tickets: tickets.map((t) => ({
      ...t,
      date: t.date.toISOString(),
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    })),
    incidents: incidents.map((i) => ({
      id: i.id,
      code: i.code,
      description: i.description,
      status: normalizeIncidentKanbanStatus(i.status),
      estimatedCostCents: i.estimatedCostCents ?? 0,
      modelName: i.equipment.modelName,
      commentsCount: i.comments.length,
    })),
  };
}

export async function createRepairTicket(
  input: z.infer<typeof CreateRepairTicketSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const profiles = await ensureCanonicalTaxProfiles(tid);
  const rateBps = taxRateFromList(input.taxKind, profiles);
  const subTotalCents = input.lines.reduce((s, l) => s + l.quantity * l.unitPriceCents, 0);
  const totals = computeDocumentTotalsCents(subTotalCents, rateBps, 0);

  return prisma.$transaction(
    async (tx) => {
      const ticket = await tx.repairTicket.create({
        data: {
          tenantId: tid,
          ticketNumber: genCode('REP'),
          status: 'draft',
          orderId: input.orderId ?? null,
          projectId: input.projectId ?? null,
          contactName: input.contactName,
          contactNif: input.contactNif ?? null,
          subTotalCents: totals.netCents,
          taxTotalCents: totals.taxCents,
          totalCents: totals.grossCents,
          taxKind: input.taxKind,
          sourceIncidentIdsJson: input.sourceIncidentIds ?? [],
          notes: input.notes ?? null,
          lines: {
            create: input.lines.map((l) => ({
              tenantId: tid,
              description: l.description,
              quantity: l.quantity,
              unitPriceCents: l.unitPriceCents,
              lineTotalCents: l.quantity * l.unitPriceCents,
              incidentId: l.incidentId ?? null,
            })),
          },
        },
        include: { lines: true },
      });
      return ticket;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function updateRepairTicketStatus(
  input: z.infer<typeof UpdateRepairTicketStatusSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const t = await prisma.repairTicket.findUnique({ where: { id: input.id } });
  if (!t) throw new RepairsTreasuryDomainError('REPAIR_TICKET_NOT_FOUND', 'Parte de reparación no encontrado.', 404);
  assertSameTenant(t.tenantId, tid);
  return prisma.repairTicket.update({ where: { id: t.id }, data: { status: input.status } });
}

export async function convertRepairTicket(
  ticketId: string,
  target: 'invoice' | 'quote' | 'purchase_order',
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const ticket = await tx.repairTicket.findUnique({
        where: { id: ticketId },
        include: { lines: true },
      });
      if (!ticket) throw new RepairsTreasuryDomainError('REPAIR_TICKET_NOT_FOUND', 'Parte no encontrado.', 404);
      assertSameTenant(ticket.tenantId, tid);

      if (target === 'invoice') {
        const docNumber = await nextDocNumber(tid, 'F');
        const inv = await tx.rentalFiscalDocument.create({
          data: {
            tenantId: tid,
            series: 'F',
            docNumber,
            customerName: ticket.contactName,
            customerNif: ticket.contactNif,
            orderId: ticket.orderId,
            projectId: ticket.projectId,
            netCents: ticket.subTotalCents,
            taxCents: ticket.taxTotalCents,
            retentionCents: 0,
            grossCents: ticket.totalCents,
            taxKind: ticket.taxKind,
            status: 'DRAFT',
            paymentStatus: 'unpaid',
          },
        });
        await tx.repairTicket.update({
          where: { id: ticket.id },
          data: { status: 'fully_invoiced', convertedInvoiceId: inv.id },
        });
        return { kind: 'invoice' as const, createdId: inv.id, reference: inv.docNumber };
      }

      if (target === 'quote') {
        const quote = await tx.rentalQuote.create({
          data: {
            tenantId: tid,
            quoteNumber: genCode('QT-REP'),
            versionNumber: 1,
            status: 'draft',
            operativeStatus: 'pending',
            customerName: ticket.contactName,
            customerNif: ticket.contactNif,
            orderId: ticket.orderId,
            projectId: ticket.projectId,
            subTotalCents: ticket.subTotalCents,
            taxesCents: ticket.taxTotalCents,
            netCents: ticket.subTotalCents,
            grossCents: ticket.totalCents,
            taxKind: ticket.taxKind,
            notes: `Generado desde ${ticket.ticketNumber}`,
          },
        });
        await tx.repairTicket.update({
          where: { id: ticket.id },
          data: { status: 'partially_converted', convertedQuoteId: quote.id },
        });
        return { kind: 'quote' as const, createdId: quote.id, reference: quote.quoteNumber };
      }

      const po = await tx.purchaseOrder.create({
        data: {
          tenantId: tid,
          code: genCode('PO-REP'),
          type: 'REPAIR',
          supplierName: ticket.contactName,
          repairTicketId: ticket.id,
          orderId: ticket.orderId,
          projectId: ticket.projectId,
          status: 'DRAFT',
          approvedNetCents: ticket.subTotalCents,
          approvedGrossCents: ticket.totalCents,
          notes: `Reparación desde ${ticket.ticketNumber}`,
        },
      });
      await tx.repairTicket.update({
        where: { id: ticket.id },
        data: { status: 'partially_converted', convertedPurchaseOrderId: po.id },
      });
      return { kind: 'purchase_order' as const, createdId: po.id, reference: po.code };
    },
    { isolationLevel: 'Serializable' },
  );
}

// =========================================================================
// 2. FLOTA EXTENDIDA + HISTORIAL DE SERVICIOS
// =========================================================================

export async function getExtendedFleetOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [vehicles, serviceLogs, unavailabilities] = await Promise.all([
    prisma.fleetUnit.findMany({ where: scopeByTenant(tid), orderBy: { name: 'asc' } }),
    prisma.vehicleServiceLog.findMany({
      where: scopeByTenant(tid),
      include: { vehicle: { select: { name: true, unitCode: true, registrationNumber: true } } },
      orderBy: { serviceDate: 'desc' },
      take: 150,
    }),
    prisma.resourceUnavailability.findMany({
      where: scopeByTenant(tid, { resourceType: 'vehicle' }),
      orderBy: { startsAt: 'asc' },
      take: 100,
    }),
  ]);

  return {
    tenantId: tid,
    extendedSpecs: vehicles.map((v) => ({
      id: v.id,
      name: v.name ?? v.unitCode ?? 'Vehículo',
      registrationNumber: v.registrationNumber,
      widthCm: v.widthCm,
      heightCm: v.heightCm,
      lengthCm: v.lengthCm,
      areaM2: v.areaM2,
      internalCostCents: v.internalCostCents,
      fixedRateCents: v.fixedRateCents,
      subrentalCostCents: v.subrentalCostCents,
      showInPlanner: v.showInPlanner,
      tags: Array.isArray(v.tagsJson) ? (v.tagsJson as string[]) : [],
    })),
    serviceLogs: serviceLogs.map((s) => ({
      ...s,
      serviceDate: s.serviceDate.toISOString(),
      createdAt: s.createdAt.toISOString(),
    })),
    vehicleUnavailabilities: unavailabilities.map((u) => ({
      ...u,
      startsAt: u.startsAt.toISOString(),
      endsAt: u.endsAt.toISOString(),
    })),
  };
}

export async function updateFleetExtendedSpecs(
  input: z.infer<typeof UpdateFleetExtendedSpecsSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const v = await prisma.fleetUnit.findUnique({ where: { id: input.id } });
  if (!v) throw new RepairsTreasuryDomainError('VEHICLE_NOT_FOUND', 'Vehículo no encontrado.', 404);
  assertSameTenant(v.tenantId, tid);
  return prisma.fleetUnit.update({
    where: { id: v.id },
    data: {
      ...(input.widthCm !== undefined ? { widthCm: input.widthCm } : {}),
      ...(input.heightCm !== undefined ? { heightCm: input.heightCm } : {}),
      ...(input.lengthCm !== undefined ? { lengthCm: input.lengthCm } : {}),
      ...(input.areaM2 !== undefined ? { areaM2: input.areaM2 } : {}),
      ...(input.internalCostCents !== undefined ? { internalCostCents: input.internalCostCents } : {}),
      ...(input.fixedRateCents !== undefined ? { fixedRateCents: input.fixedRateCents } : {}),
      ...(input.subrentalCostCents !== undefined ? { subrentalCostCents: input.subrentalCostCents } : {}),
      ...(input.showInPlanner !== undefined ? { showInPlanner: input.showInPlanner } : {}),
      ...(input.tags !== undefined ? { tagsJson: input.tags } : {}),
    },
  });
}

export async function addVehicleServiceLog(
  input: z.infer<typeof AddVehicleServiceLogSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const v = await prisma.fleetUnit.findUnique({ where: { id: input.vehicleId } });
  if (!v) throw new RepairsTreasuryDomainError('VEHICLE_NOT_FOUND', 'Vehículo no encontrado.', 404);
  assertSameTenant(v.tenantId, tid);
  return prisma.vehicleServiceLog.create({
    data: {
      tenantId: tid,
      vehicleId: v.id,
      serviceType: input.serviceType,
      costCents: input.costCents,
      odometerKm: input.odometerKm ?? null,
      provider: input.provider ?? null,
      notes: input.notes ?? null,
    },
  });
}

// =========================================================================
// 3. COMPRAS MULTI-LÍNEA, SOLICITUDES, VOID Y CONSIGNACIONES
// =========================================================================

export async function getConsignmentsAndRequestsOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [requests, settlements, customTypes] = await Promise.all([
    prisma.purchaseRequest.findMany({ where: scopeByTenant(tid), orderBy: { createdAt: 'desc' }, take: 150 }),
    prisma.consignmentSettlement.findMany({ where: scopeByTenant(tid), orderBy: { createdAt: 'desc' }, take: 150 }),
    prisma.purchaseOrderCustomType.findMany({ where: scopeByTenant(tid), orderBy: { name: 'asc' } }),
  ]);

  return {
    tenantId: tid,
    requests: requests.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() })),
    settlements: settlements.map((s) => ({
      ...s,
      settledAt: s.settledAt?.toISOString() ?? null,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
    customTypes,
  };
}

export async function createPurchaseRequest(
  input: z.infer<typeof CreatePurchaseRequestSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.purchaseRequest.create({
    data: {
      tenantId: tid,
      requestNumber: genCode('PR'),
      title: input.title,
      supplierName: input.supplierName ?? null,
      equipmentId: input.equipmentId ?? null,
      quantity: input.quantity,
      estNetCents: input.estNetCents,
      notes: input.notes ?? null,
    },
  });
}

export async function convertPurchaseRequestToPo(requestId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const pr = await tx.purchaseRequest.findUnique({ where: { id: requestId } });
      if (!pr) throw new RepairsTreasuryDomainError('PR_NOT_FOUND', 'Solicitud no encontrada.', 404);
      assertSameTenant(pr.tenantId, tid);
      const po = await tx.purchaseOrder.create({
        data: {
          tenantId: tid,
          code: genCode('PO'),
          type: 'STOCK_PURCHASE',
          supplierName: pr.supplierName || 'Proveedor pendiente',
          equipmentId: pr.equipmentId,
          quantity: pr.quantity,
          status: 'DRAFT',
          approvedNetCents: pr.estNetCents,
          approvedGrossCents: Math.round((pr.estNetCents * 12100) / 10_000),
          notes: `Desde solicitud ${pr.requestNumber}: ${pr.title}`,
        },
      });
      await tx.purchaseRequest.update({ where: { id: pr.id }, data: { status: 'converted', convertedPoId: po.id } });
      return po;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function createPurchaseOrderCustomType(
  input: z.infer<typeof CreateCustomPoTypeSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.purchaseOrderCustomType.create({
    data: {
      tenantId: tid,
      code: input.code.toUpperCase(),
      name: input.name,
      description: input.description ?? null,
    },
  });
}

export async function addPurchaseOrderLine(
  input: z.infer<typeof AddPurchaseOrderLineSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const po = await tx.purchaseOrder.findUnique({ where: { id: input.purchaseOrderId } });
      if (!po) throw new RepairsTreasuryDomainError('PO_NOT_FOUND', 'Orden de compra no encontrada.', 404);
      assertSameTenant(po.tenantId, tid);
      if (po.isLocked) {
        throw new RepairsTreasuryDomainError('PO_LOCKED', 'La orden de compra está bloqueada.', 409);
      }
      const lineTotalCents = input.quantity * input.unitCostCents;
      const line = await tx.purchaseOrderLine.create({
        data: {
          tenantId: tid,
          purchaseOrderId: po.id,
          lineType: input.lineType,
          description: input.description,
          quantity: input.quantity,
          unitCostCents: input.unitCostCents,
          lineTotalCents,
        },
      });
      const allLines = await tx.purchaseOrderLine.findMany({ where: { purchaseOrderId: po.id } });
      const net = allLines.reduce((s, l) => s + l.lineTotalCents, 0);
      await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { approvedNetCents: net, approvedGrossCents: Math.round((net * 12100) / 10_000) },
      });
      return line;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function togglePurchaseOrderLock(purchaseOrderId: string, isLocked: boolean, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const po = await prisma.purchaseOrder.findUnique({ where: { id: purchaseOrderId } });
  if (!po) throw new RepairsTreasuryDomainError('PO_NOT_FOUND', 'Orden de compra no encontrada.', 404);
  assertSameTenant(po.tenantId, tid);
  return prisma.purchaseOrder.update({ where: { id: po.id }, data: { isLocked } });
}

export async function voidSupplierInvoice(invoiceId: string, reason: string | undefined, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const inv = await prisma.supplierInvoice.findUnique({ where: { id: invoiceId } });
  if (!inv) throw new RepairsTreasuryDomainError('SUPPLIER_INVOICE_NOT_FOUND', 'Factura de proveedor no encontrada.', 404);
  assertSameTenant(inv.tenantId, tid);
  return prisma.supplierInvoice.update({
    where: { id: inv.id },
    data: { status: 'VOIDED', voidedAt: new Date(), voidReason: reason?.trim() || 'Anulada' },
  });
}

export async function createAndSettleConsignment(
  input: z.infer<typeof CreateConsignmentSettlementSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      if (input.lockedLineIds.length > 0) {
        const active = await tx.consignmentSettlement.findMany({
          where: { tenantId: tid, status: 'settled' },
          select: { lockedLineIdsJson: true },
        });
        const alreadyLocked = new Set(
          active.flatMap((a) => (Array.isArray(a.lockedLineIdsJson) ? (a.lockedLineIdsJson as string[]) : [])),
        );
        const dup = input.lockedLineIds.find((id) => alreadyLocked.has(id));
        if (dup) {
          throw new RepairsTreasuryDomainError(
            'CONSIGNMENT_LINE_ALREADY_SETTLED',
            `La línea ${dup} ya fue liquidada en una consignación anterior.`,
            409,
          );
        }
      }

      const split = computeConsignmentSplitCents(input.grossRevenueCents, input.commissionBps);
      const totals = computeDocumentTotalsCents(split.ownerShareCents, 2100, 0);

      const supInv = await tx.supplierInvoice.create({
        data: {
          tenantId: tid,
          invoiceNumber: genCode('CSG-INV'),
          supplierName: input.ownerName,
          netCents: totals.netCents,
          taxCents: totals.taxCents,
          grossCents: totals.grossCents,
          dueDate: new Date(Date.now() + 30 * 86_400_000),
          status: 'VALIDATED',
          paymentStatus: 'PENDING',
          notes: `Liquidación de consignación para ${input.ownerName}`,
        },
      });

      return tx.consignmentSettlement.create({
        data: {
          tenantId: tid,
          settlementNumber: genCode('CSG'),
          ownerName: input.ownerName,
          ownerNif: input.ownerNif ?? null,
          orderId: input.orderId ?? null,
          periodLabel: input.periodLabel ?? null,
          grossRevenueCents: split.grossRevenueCents,
          commissionBps: split.commissionBps,
          companyFeeCents: split.companyFeeCents,
          ownerShareCents: split.ownerShareCents,
          lockedLineIdsJson: input.lockedLineIds,
          supplierInvoiceId: supInv.id,
          status: 'settled',
          settledAt: new Date(),
          notes: input.notes ?? null,
        },
      });
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function reverseConsignmentSettlement(settlementId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const s = await prisma.consignmentSettlement.findUnique({ where: { id: settlementId } });
  if (!s) throw new RepairsTreasuryDomainError('SETTLEMENT_NOT_FOUND', 'Liquidación no encontrada.', 404);
  assertSameTenant(s.tenantId, tid);
  return prisma.consignmentSettlement.update({
    where: { id: s.id },
    data: { status: 'reversed', lockedLineIdsJson: [] },
  });
}

// =========================================================================
// 4. TESORERÍA AVANZADA: ARQUEOS DE CAJA, PREVISIÓN, MÉTODOS Y PLAN CONTABLE
// =========================================================================

export async function ensureDefaultPaymentMethodsAndLedgers(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [sysPmCount, defaultLedgerCount] = await Promise.all([
    prisma.rentalPaymentMethod.count({ where: scopeByTenant(tid, { isSystem: true }) }),
    prisma.ledgerAccount.count({ where: scopeByTenant(tid, { code: { in: DEFAULT_LEDGER_ACCOUNTS.map((l) => l.code) } }) }),
  ]);
  if (sysPmCount === 0) {
    await prisma.rentalPaymentMethod.createMany({
      data: DEFAULT_PAYMENT_METHODS.map((pm) => ({ ...pm, tenantId: tid, isSystem: true })),
      skipDuplicates: true,
    });
  }
  if (defaultLedgerCount === 0) {
    await prisma.ledgerAccount.createMany({
      data: DEFAULT_LEDGER_ACCOUNTS.map((la) => ({ ...la, tenantId: tid })),
      skipDuplicates: true,
    });
  }
  const [paymentMethods, ledgerAccounts] = await Promise.all([
    prisma.rentalPaymentMethod.findMany({ where: scopeByTenant(tid), orderBy: { name: 'asc' } }),
    prisma.ledgerAccount.findMany({ where: scopeByTenant(tid), orderBy: { code: 'asc' } }),
  ]);
  return { paymentMethods, ledgerAccounts };
}

export async function getTreasuryAdvancedOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [{ paymentMethods, ledgerAccounts }, accounts, cashSessions, invoices, supplierInvoices] =
    await Promise.all([
      ensureDefaultPaymentMethodsAndLedgers(tid),
      prisma.treasuryAccount.findMany({ where: scopeByTenant(tid), orderBy: { name: 'asc' } }),
      prisma.cashSession.findMany({
        where: scopeByTenant(tid),
        include: { treasuryAccount: { select: { name: true } } },
        orderBy: { openedAt: 'desc' },
        take: 100,
      }),
      prisma.rentalFiscalDocument.findMany({
        where: scopeByTenant(tid, { status: { notIn: ['VOIDED', 'CANCELLED', 'RECTIFIED'] } }),
        select: { grossCents: true, totalPaidCents: true, dueDate: true, issuedAt: true },
      }),
      prisma.supplierInvoice.findMany({
        where: scopeByTenant(tid, { status: { notIn: ['VOIDED', 'CANCELLED'] }, paymentStatus: { not: 'PAID' } }),
        select: { grossCents: true, dueDate: true },
      }),
    ]);

  const nowMs = Date.now();
  const buildBucket = (days: number) => {
    const horizonMs = nowMs + days * 86_400_000;
    const inflowsCents = invoices
      .filter((i) => {
        const dt = (i.dueDate ?? i.issuedAt).getTime();
        return dt <= horizonMs && i.grossCents > i.totalPaidCents;
      })
      .reduce((s, i) => s + (i.grossCents - i.totalPaidCents), 0);
    const outflowsCents = supplierInvoices
      .filter((si) => si.dueDate.getTime() <= horizonMs)
      .reduce((s, si) => s + si.grossCents, 0);
    return { days, inflowsCents, outflowsCents, netCents: inflowsCents - outflowsCents };
  };

  const currentCashCents = accounts.reduce((s, a) => s + a.balanceCents, 0);

  return {
    tenantId: tid,
    accounts,
    paymentMethods,
    ledgerAccounts,
    cashSessions: cashSessions.map((c) => ({
      ...c,
      openedAt: c.openedAt.toISOString(),
      closedAt: c.closedAt?.toISOString() ?? null,
    })),
    forecast: {
      currentCashCents,
      buckets: [buildBucket(30), buildBucket(60), buildBucket(90)],
    },
  };
}

export async function openCashSession(
  input: z.infer<typeof OpenCashSessionSchema>,
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  const acc = await prisma.treasuryAccount.findUnique({ where: { id: input.treasuryAccountId } });
  if (!acc) throw new RepairsTreasuryDomainError('ACCOUNT_NOT_FOUND', 'Cuenta no encontrada.', 404);
  assertSameTenant(acc.tenantId, tid);
  return prisma.cashSession.create({
    data: {
      tenantId: tid,
      treasuryAccountId: acc.id,
      openedByEmail: actorEmail ?? null,
      status: 'open',
      openingBalanceCents: input.openingBalanceCents,
      expectedClosingCents: input.openingBalanceCents,
      notes: input.notes ?? null,
    },
  });
}

export async function closeCashSession(
  input: z.infer<typeof CloseCashSessionSchema>,
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  const s = await prisma.cashSession.findUnique({ where: { id: input.id } });
  if (!s) throw new RepairsTreasuryDomainError('SESSION_NOT_FOUND', 'Sesión de caja no encontrada.', 404);
  assertSameTenant(s.tenantId, tid);
  if (s.status === 'closed') return s;
  const calc = computeCashSessionDiscrepancyCents(
    s.openingBalanceCents,
    input.cashInCents,
    input.cashOutCents,
    input.countedClosingCents,
  );
  return prisma.cashSession.update({
    where: { id: s.id },
    data: {
      status: 'closed',
      closedByEmail: actorEmail ?? null,
      closedAt: new Date(),
      cashInCents: input.cashInCents,
      cashOutCents: input.cashOutCents,
      expectedClosingCents: calc.expectedClosingCents,
      countedClosingCents: input.countedClosingCents,
      discrepancyCents: calc.discrepancyCents,
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
  });
}

export async function createRentalPaymentMethod(
  input: z.infer<typeof CreatePaymentMethodSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalPaymentMethod.create({
    data: {
      tenantId: tid,
      name: input.name,
      methodType: input.methodType,
      isDefault: input.isDefault,
    },
  });
}

export async function createLedgerAccount(
  input: z.infer<typeof CreateLedgerAccountSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.ledgerAccount.create({
    data: {
      tenantId: tid,
      code: input.code,
      name: input.name,
      accountClass: input.accountClass,
    },
  });
}
