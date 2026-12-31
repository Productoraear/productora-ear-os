import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  assertSameTenant,
  assertTenantId,
  scopeByTenant,
} from '@/modules/rental-erp/tenant-context';

export const PURCHASE_ORDER_TYPES = [
  'SUBRENTAL',
  'STOCK_PURCHASE',
  'RESALE_PURCHASE',
  'CONSUMABLE',
  'TECHNICIAN',
  'TRANSPORT',
  'REPAIR',
  'CONSIGNMENT',
] as const;

export const PURCHASE_ORDER_STATUSES = [
  'DRAFT',
  'BLOCKED',
  'APPROVED',
  'PENDING',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'COMPLETED',
  'CANCELLED',
] as const;

export const SUPPLIER_INVOICE_STATUSES = ['DRAFT', 'VALIDATED', 'CANCELLED'] as const;
export const SUPPLIER_PAYMENT_STATUSES = ['PENDING', 'SCHEDULED', 'PAID'] as const;
export const DISPOSAL_REASONS = ['SOLD', 'SCRAPPED', 'LOST', 'STOLEN'] as const;

// --- ERRORES DE DOMINIO ---

export class PurchasingDomainError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 409) {
    super(message);
    this.name = 'PurchasingDomainError';
    this.code = code;
    this.status = status;
  }
}

// --- FUNCIONES PURAS (céntimos enteros) ---

export function computeNetBookValueCents(input: {
  costCents: number | null | undefined;
  residualValueCents: number | null | undefined;
  purchaseDate: Date | null | undefined;
  usefulLifeMonths: number | null | undefined;
  asOfDate?: Date;
}): number {
  const cost = Math.max(0, Math.round(input.costCents ?? 0));
  const residual = Math.min(cost, Math.max(0, Math.round(input.residualValueCents ?? 0)));
  if (cost === 0) return 0;
  const life = Math.max(1, Math.round(input.usefulLifeMonths ?? 60));
  if (!input.purchaseDate) return cost;

  const asOf = input.asOfDate ?? new Date();
  const monthsElapsed = Math.max(
    0,
    (asOf.getUTCFullYear() - input.purchaseDate.getUTCFullYear()) * 12 +
      (asOf.getUTCMonth() - input.purchaseDate.getUTCMonth()),
  );
  const depreciableBase = cost - residual;
  const accumulated = Math.min(depreciableBase, Math.round((depreciableBase * monthsElapsed) / life));
  return Math.max(residual, cost - accumulated);
}

export function computeDisposalResultCents(proceedsCents: number, netBookValueCents: number): number {
  return Math.round(proceedsCents) - Math.round(netBookValueCents);
}

function generateOrderCode(): string {
  const year = new Date().getUTCFullYear();
  const hex = randomBytes(3).toString('hex').toUpperCase();
  return `PO-${year}-${hex}`;
}

// --- SCHEMAS ZOD STRICT ---

export const CreatePurchaseOrderSchema = z
  .object({
    type: z.enum(PURCHASE_ORDER_TYPES).default('STOCK_PURCHASE'),
    providerFichaKey: z.string().trim().max(120).optional().nullable(),
    supplierName: z.string().trim().min(2).max(140),
    equipmentId: z.string().trim().max(120).optional().nullable(),
    quantity: z.number().int().min(1).max(10_000).default(1),
    sourceIncidentId: z.string().trim().max(120).optional().nullable(),
    approvedNetCents: z.number().int().min(0).max(500_000_000).default(0),
    approvedGrossCents: z.number().int().min(0).max(500_000_000).default(0),
    notes: z.string().trim().max(600).optional().nullable(),
  })
  .strict();

export const CreatePurchaseOrderFromIncidentSchema = z
  .object({
    incidentId: z.string().trim().min(1),
    supplierName: z.string().trim().min(2).max(140),
    approvedNetCents: z.number().int().min(0).max(500_000_000).optional(),
    approvedGrossCents: z.number().int().min(0).max(500_000_000).optional(),
    notes: z.string().trim().max(600).optional().nullable(),
  })
  .strict();

export const TransitionPurchaseOrderSchema = z
  .object({
    id: z.string().trim().min(1),
    status: z.enum(PURCHASE_ORDER_STATUSES),
  })
  .strict();

export const CreateSupplierInvoiceSchema = z
  .object({
    purchaseOrderId: z.string().trim().max(120).optional().nullable(),
    invoiceNumber: z.string().trim().min(2).max(80),
    supplierName: z.string().trim().min(2).max(140),
    netCents: z.number().int().min(0).max(500_000_000),
    taxCents: z.number().int().min(0).max(500_000_000),
    grossCents: z.number().int().min(0).max(500_000_000),
    dueDate: z.string().min(8),
    notes: z.string().trim().max(600).optional().nullable(),
  })
  .strict();

export const UpdateSupplierInvoiceSchema = z
  .object({
    id: z.string().trim().min(1),
    status: z.enum(SUPPLIER_INVOICE_STATUSES).optional(),
    paymentStatus: z.enum(SUPPLIER_PAYMENT_STATUSES).optional(),
  })
  .strict();

export const AdjustConsignmentSchema = z
  .object({
    equipmentId: z.string().trim().min(1),
    deltaUnits: z.number().int().min(-1000).max(1000),
  })
  .strict();

export const CreateEquipmentDisposalSchema = z
  .object({
    equipmentId: z.string().trim().min(1),
    quantity: z.number().int().min(1).max(1000),
    reason: z.enum(DISPOSAL_REASONS),
    proceedsCents: z.number().int().min(0).max(500_000_000).default(0),
    notes: z.string().trim().max(600).optional().nullable(),
  })
  .strict();

// --- SERVICIOS MULTI-TENANT ---

export async function getPurchasingOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [orders, invoices, disposals, equipment, openIncidents] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where: scopeByTenant(tid),
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
    prisma.supplierInvoice.findMany({
      where: scopeByTenant(tid),
      include: { purchaseOrder: { select: { id: true, code: true, type: true } } },
      orderBy: { dueDate: 'asc' },
      take: 200,
    }),
    prisma.equipmentDisposal.findMany({
      where: scopeByTenant(tid),
      include: { equipment: { select: { id: true, modelName: true, sku: true, serialNumber: true } } },
      orderBy: { disposedAt: 'desc' },
      take: 150,
    }),
    prisma.equipmentInventory.findMany({
      where: scopeByTenant(tid),
      select: {
        id: true,
        modelName: true,
        sku: true,
        serialNumber: true,
        quantityTotal: true,
        consignedUnits: true,
        costCents: true,
        residualValueCents: true,
        purchaseDate: true,
        usefulLifeMonths: true,
        condition: true,
      },
      orderBy: { modelName: 'asc' },
    }),
    prisma.equipmentIncident.findMany({
      where: scopeByTenant(tid, { status: { in: ['OPEN', 'WAITING', 'REPAIRING'] } }),
      include: { equipment: { select: { id: true, modelName: true, sku: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ]);

  const statusCounts: Record<string, number> = {};
  for (const st of PURCHASE_ORDER_STATUSES) {
    statusCounts[st] = 0;
  }
  for (const o of orders) {
    statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1;
  }

  const totalApprovedNetCents = orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((sum, o) => sum + o.approvedNetCents, 0);
  const totalApprovedGrossCents = orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((sum, o) => sum + o.approvedGrossCents, 0);
  const pendingInvoicesGrossCents = invoices
    .filter((i) => i.status !== 'CANCELLED' && i.paymentStatus !== 'PAID')
    .reduce((sum, i) => sum + i.grossCents, 0);
  const totalConsignedUnits = equipment.reduce((sum, e) => sum + e.consignedUnits, 0);
  const netDisposalResultCents = disposals.reduce((sum, d) => sum + d.disposalResultCents, 0);

  return {
    tenantId: tid,
    orders: orders.map((o) => ({
      ...o,
      receivedAt: o.receivedAt ? o.receivedAt.toISOString() : null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
    })),
    invoices: invoices.map((i) => ({
      ...i,
      dueDate: i.dueDate.toISOString(),
      paidAt: i.paidAt ? i.paidAt.toISOString() : null,
      createdAt: i.createdAt.toISOString(),
      updatedAt: i.updatedAt.toISOString(),
    })),
    disposals: disposals.map((d) => ({
      ...d,
      disposedAt: d.disposedAt.toISOString(),
      createdAt: d.createdAt.toISOString(),
    })),
    equipment: equipment.map((e) => ({
      ...e,
      purchaseDate: e.purchaseDate ? e.purchaseDate.toISOString() : null,
      netBookValueCents: computeNetBookValueCents({
        costCents: e.costCents,
        residualValueCents: e.residualValueCents,
        purchaseDate: e.purchaseDate,
        usefulLifeMonths: e.usefulLifeMonths,
      }),
    })),
    openIncidents: openIncidents.map((inc) => ({
      id: inc.id,
      code: inc.code,
      description: inc.description,
      estimatedCostCents: inc.estimatedCostCents,
      equipment: inc.equipment,
    })),
    statusCounts,
    totals: {
      totalApprovedNetCents,
      totalApprovedGrossCents,
      pendingInvoicesGrossCents,
      totalConsignedUnits,
      netDisposalResultCents,
    },
  };
}

export async function createPurchaseOrder(
  input: z.infer<typeof CreatePurchaseOrderSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  if (input.equipmentId) {
    const eq = await prisma.equipmentInventory.findUnique({ where: { id: input.equipmentId } });
    if (!eq) throw new PurchasingDomainError('EQUIPMENT_NOT_FOUND', 'Equipo no encontrado.', 404);
    assertSameTenant(eq.tenantId, tid);
  }
  const gross =
    input.approvedGrossCents > 0
      ? input.approvedGrossCents
      : Math.round((input.approvedNetCents * 121) / 100);

  return prisma.purchaseOrder.create({
    data: {
      code: generateOrderCode(),
      tenantId: tid,
      type: input.type,
      providerFichaKey: input.providerFichaKey ?? null,
      supplierName: input.supplierName,
      equipmentId: input.equipmentId ?? null,
      quantity: input.quantity,
      sourceIncidentId: input.sourceIncidentId ?? null,
      status: 'DRAFT',
      approvedNetCents: Math.round(input.approvedNetCents),
      approvedGrossCents: Math.round(gross),
      notes: input.notes ?? null,
    },
  });
}

export async function createPurchaseOrderFromIncident(
  input: z.infer<typeof CreatePurchaseOrderFromIncidentSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const incident = await prisma.equipmentIncident.findUnique({ where: { id: input.incidentId } });
  if (!incident) {
    throw new PurchasingDomainError('INCIDENT_NOT_FOUND', 'Parte de daños no encontrado.', 404);
  }
  assertSameTenant(incident.tenantId, tid);

  const netCents = input.approvedNetCents ?? incident.estimatedCostCents ?? 0;
  const grossCents = input.approvedGrossCents ?? Math.round((netCents * 121) / 100);

  return prisma.purchaseOrder.create({
    data: {
      code: generateOrderCode(),
      tenantId: tid,
      type: 'REPAIR',
      supplierName: input.supplierName,
      equipmentId: incident.equipmentId,
      quantity: Math.max(1, incident.affectedQty),
      sourceIncidentId: incident.id,
      status: 'PENDING',
      approvedNetCents: Math.round(netCents),
      approvedGrossCents: Math.round(grossCents),
      notes: input.notes ?? `Reparación originada en parte ${incident.code}: ${incident.description}`,
    },
  });
}

export async function transitionPurchaseOrderStatus(
  orderId: string,
  nextStatus: (typeof PURCHASE_ORDER_STATUSES)[number],
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const order = await tx.purchaseOrder.findUnique({ where: { id: orderId } });
      if (!order) {
        throw new PurchasingDomainError('ORDER_NOT_FOUND', 'Pedido de compra no encontrado.', 404);
      }
      assertSameTenant(order.tenantId, tid);

      const alreadyReceived = order.status === 'RECEIVED' || order.status === 'COMPLETED';
      const becomingReceived = nextStatus === 'RECEIVED' && !alreadyReceived;

      if (becomingReceived && order.equipmentId) {
        const eq = await tx.equipmentInventory.findUnique({ where: { id: order.equipmentId } });
        if (!eq) {
          throw new PurchasingDomainError('EQUIPMENT_NOT_FOUND', 'Equipo vinculado no encontrado.', 404);
        }
        assertSameTenant(eq.tenantId, tid);

        if (order.type === 'STOCK_PURCHASE') {
          await tx.equipmentInventory.update({
            where: { id: eq.id },
            data: { quantityTotal: { increment: order.quantity } },
          });
        } else if (order.type === 'CONSIGNMENT') {
          await tx.equipmentInventory.update({
            where: { id: eq.id },
            data: {
              consignedUnits: { increment: order.quantity },
              quantityTotal: { increment: order.quantity },
            },
          });
        } else if (order.type === 'SUBRENTAL') {
          const now = new Date();
          const weekLater = new Date(now.getTime() + 7 * 86_400_000);
          await tx.subrentalOrder.create({
            data: {
              tenantId: tid,
              eventId: order.code,
              equipmentId: eq.id,
              providerFichaKey: order.providerFichaKey,
              supplierName: order.supplierName,
              quantity: order.quantity,
              supplierCostCents: order.approvedNetCents,
              pickupAt: now,
              returnAt: weekLater,
              status: 'RECEIVED',
              notes: `Generado automáticamente desde ${order.code}`,
            },
          });
        }
      }

      return tx.purchaseOrder.update({
        where: { id: order.id },
        data: {
          status: nextStatus,
          ...(becomingReceived ? { receivedAt: new Date() } : {}),
        },
      });
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function createSupplierInvoice(
  input: z.infer<typeof CreateSupplierInvoiceSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  if (input.grossCents !== input.netCents + input.taxCents) {
    throw new PurchasingDomainError(
      'INVOICE_TOTAL_MISMATCH',
      'El importe bruto debe coincidir exactamente con neto + impuestos.',
      400,
    );
  }
  const dueDate = new Date(input.dueDate);
  if (Number.isNaN(dueDate.getTime())) {
    throw new PurchasingDomainError('INVALID_DUE_DATE', 'Fecha de vencimiento inválida.', 400);
  }
  if (input.purchaseOrderId) {
    const order = await prisma.purchaseOrder.findUnique({ where: { id: input.purchaseOrderId } });
    if (!order) throw new PurchasingDomainError('ORDER_NOT_FOUND', 'Pedido vinculado no encontrado.', 404);
    assertSameTenant(order.tenantId, tid);
  }
  return prisma.supplierInvoice.create({
    data: {
      tenantId: tid,
      purchaseOrderId: input.purchaseOrderId ?? null,
      invoiceNumber: input.invoiceNumber,
      supplierName: input.supplierName,
      netCents: Math.round(input.netCents),
      taxCents: Math.round(input.taxCents),
      grossCents: Math.round(input.grossCents),
      dueDate,
      status: 'DRAFT',
      paymentStatus: 'PENDING',
      notes: input.notes ?? null,
    },
  });
}

export async function updateSupplierInvoice(
  input: z.infer<typeof UpdateSupplierInvoiceSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.supplierInvoice.findUnique({ where: { id: input.id } });
  if (!existing) {
    throw new PurchasingDomainError('INVOICE_NOT_FOUND', 'Factura de proveedor no encontrada.', 404);
  }
  assertSameTenant(existing.tenantId, tid);

  return prisma.supplierInvoice.update({
    where: { id: existing.id },
    data: {
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.paymentStatus !== undefined
        ? {
            paymentStatus: input.paymentStatus,
            paidAt: input.paymentStatus === 'PAID' ? new Date() : null,
          }
        : {}),
    },
  });
}

export async function adjustConsignment(
  equipmentId: string,
  deltaUnits: number,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const eq = await tx.equipmentInventory.findUnique({ where: { id: equipmentId } });
      if (!eq) {
        throw new PurchasingDomainError('EQUIPMENT_NOT_FOUND', 'Equipo no encontrado.', 404);
      }
      assertSameTenant(eq.tenantId, tid);
      const nextConsigned = eq.consignedUnits + deltaUnits;
      if (nextConsigned < 0) {
        throw new PurchasingDomainError(
          'INVALID_CONSIGNMENT_QTY',
          'Las unidades en consigna no pueden quedar en negativo.',
          400,
        );
      }
      return tx.equipmentInventory.update({
        where: { id: eq.id },
        data: { consignedUnits: nextConsigned },
      });
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function createEquipmentDisposal(
  input: z.infer<typeof CreateEquipmentDisposalSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const eq = await tx.equipmentInventory.findUnique({ where: { id: input.equipmentId } });
      if (!eq) {
        throw new PurchasingDomainError('EQUIPMENT_NOT_FOUND', 'Equipo no encontrado.', 404);
      }
      assertSameTenant(eq.tenantId, tid);
      if (eq.quantityTotal < input.quantity) {
        throw new PurchasingDomainError(
          'INSUFFICIENT_STOCK_FOR_DISPOSAL',
          `Stock insuficiente para dar de baja (${eq.quantityTotal} disponibles).`,
          409,
        );
      }

      const unitNbv = computeNetBookValueCents({
        costCents: eq.costCents,
        residualValueCents: eq.residualValueCents,
        purchaseDate: eq.purchaseDate,
        usefulLifeMonths: eq.usefulLifeMonths,
      });
      const totalNbv = unitNbv * input.quantity;
      const resultCents = computeDisposalResultCents(input.proceedsCents, totalNbv);
      const remaining = eq.quantityTotal - input.quantity;

      const disposal = await tx.equipmentDisposal.create({
        data: {
          tenantId: tid,
          equipmentId: eq.id,
          quantity: input.quantity,
          reason: input.reason,
          proceedsCents: Math.round(input.proceedsCents),
          netBookValueAtDisposalCents: totalNbv,
          disposalResultCents: resultCents,
          notes: input.notes ?? null,
        },
        include: { equipment: { select: { id: true, modelName: true, sku: true, serialNumber: true } } },
      });

      await tx.equipmentInventory.update({
        where: { id: eq.id },
        data: {
          quantityTotal: remaining,
          ...(remaining === 0 ? { condition: 'RETIRED', isAvailable: false } : {}),
        },
      });

      return disposal;
    },
    { isolationLevel: 'Serializable' },
  );
}
