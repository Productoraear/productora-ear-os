import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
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
  computeInvoicePaymentStatus,
  ensureCanonicalTaxProfiles,
  nextDocNumber,
  assertNotFiscalLocked,
} from '@/modules/rental-erp/finance-service';

// =========================================================================
// VOCABULARIOS CERRADOS (100% paridad con Filmo OpenAPI 3.1.0 + RFC-OPS-7)
// =========================================================================

export const PROJECT_STATUSES = [
  'draft',
  'budgeted',
  'confirmed',
  'in_progress',
  'invoiced',
  'completed',
  'cancelled',
  'archived',
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const ORDER_RAW_STATUSES = [
  'draft',
  'reserved',
  'prepared_partially',
  'prepared',
  'picked_up_partially',
  'picked_up',
  'returned_partially',
  'returned',
  'checked_in_partially',
  'checked_in',
  'archived',
  'cancelled',
] as const;
export type OrderRawStatus = (typeof ORDER_RAW_STATUSES)[number];

export const ORDER_UI_BUCKETS = [
  'draft',
  'reserved',
  'prepared',
  'in_use',
  'returned',
  'completed',
  'cancelled',
] as const;
export type OrderUiBucket = (typeof ORDER_UI_BUCKETS)[number];

export const ORDER_LINE_RESOURCE_TYPES = [
  'item',
  'kit',
  'space',
  'vehicle',
  'personnel',
  'service',
  'custom',
  'additional_cost',
  'section',
  'type_group',
] as const;
export type OrderLineResourceType = (typeof ORDER_LINE_RESOURCE_TYPES)[number];

export const ORDER_LINE_TRANSACTION_TYPES = ['rental', 'sale'] as const;
export type OrderLineTransactionType = (typeof ORDER_LINE_TRANSACTION_TYPES)[number];

export const ORDER_LINE_STATUSES = [
  'draft',
  'reserved',
  'prepared',
  'picked_up',
  'sold',
  'returned',
  'checked_in',
  'cancelled',
  'lost',
] as const;
export type OrderLineStatus = (typeof ORDER_LINE_STATUSES)[number];

export const QUOTE_LIFECYCLE_STATUSES = ['draft', 'validated'] as const;
export const QUOTE_OPERATIVE_STATUSES = ['pending', 'confirmed', 'cancelled', 'superseded'] as const;
export const PROFORMA_STATUSES = ['draft', 'validated', 'voided'] as const;
export const PROFORMA_OPERATIVE_STATUSES = ['pending', 'paid', 'converted', 'cancelled'] as const;
export const CONTRACT_STATUSES = ['draft', 'validated', 'voided'] as const;
export const CONTRACT_OPERATIVE_STATUSES = ['pending', 'signed', 'cancelled'] as const;
export const CREDIT_NOTE_STATUSES = ['draft', 'validated', 'voided'] as const;
export const DOCUMENT_TYPES = ['quote', 'proforma', 'contract', 'invoice', 'credit_note'] as const;

export const DEFAULT_PROJECT_TYPES: ReadonlyArray<{
  name: string;
  color: string;
  description: string;
}> = [
  { name: 'Boda / Gala', color: '#E5412D', description: 'Producciones de boda y galas privadas' },
  { name: 'Concierto / Festival', color: '#050609', description: 'Eventos musicales y escenarios en directo' },
  { name: 'Corporativo / MICE', color: '#2E3A46', description: 'Congresos, convenciones y eventos de marca' },
  { name: 'Institucional / B2G', color: '#6E5A3C', description: 'Ayuntamientos, cultura y festejos públicos' },
];

export class OrdersDocsDomainError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 409) {
    super(message);
    this.name = 'OrdersDocsDomainError';
    this.code = code;
    this.status = status;
  }
}

// =========================================================================
// FUNCIONES PURAS DETERMINISTAS (CÉNTIMOS ENTEROS INT · CERO FLOATS)
// =========================================================================

export function mapOrderRawStatusToBucket(status: string): OrderUiBucket {
  switch (status) {
    case 'draft':
      return 'draft';
    case 'reserved':
      return 'reserved';
    case 'prepared_partially':
    case 'prepared':
      return 'prepared';
    case 'picked_up_partially':
    case 'picked_up':
      return 'in_use';
    case 'returned_partially':
    case 'returned':
    case 'checked_in_partially':
      return 'returned';
    case 'checked_in':
    case 'archived':
      return 'completed';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'draft';
  }
}

export interface OrderLineProfitInput {
  resourceType: string;
  transactionType: string;
  status: string;
  quantity: number;
  rentalDays: number;
  unitPriceCents: number;
  unitInternalCostCents: number;
  unitExternalCostCents: number;
  linePriceCents?: number;
  free?: boolean;
}

export interface OrderProfitabilityLayer {
  revenueCents: number;
  externalCostCents: number;
  internalCostCents: number;
  totalCostCents: number;
  marginCents: number;
  marginBps: number; // 10000 = 100,00%
}

export interface OrderProfitability3Layers {
  virtual: OrderProfitabilityLayer;
  prevista: OrderProfitabilityLayer;
  real: OrderProfitabilityLayer;
  byGroup: Array<{
    resourceType: string;
    virtual: OrderProfitabilityLayer;
    prevista: OrderProfitabilityLayer;
    real: OrderProfitabilityLayer;
  }>;
}

function makeLayer(revenueCents: number, externalCostCents: number, internalCostCents: number): OrderProfitabilityLayer {
  const rev = Math.round(revenueCents);
  const ext = Math.round(externalCostCents);
  const intc = Math.round(internalCostCents);
  const totalCostCents = ext + intc;
  const marginCents = rev - totalCostCents;
  const marginBps = rev > 0 ? Math.round((marginCents * 10_000) / rev) : 0;
  return { revenueCents: rev, externalCostCents: ext, internalCostCents: intc, totalCostCents, marginCents, marginBps };
}

function computeLineAmountCents(line: OrderLineProfitInput): {
  revenueCents: number;
  externalCostCents: number;
  internalCostCents: number;
} {
  if (line.resourceType === 'section' || line.resourceType === 'type_group') {
    return { revenueCents: 0, externalCostCents: 0, internalCostCents: 0 };
  }
  const qty = Math.max(0, Math.round(line.quantity));
  const days = line.transactionType === 'sale' ? 1 : Math.max(1, Math.round(line.rentalDays || 1));
  const rev = line.free
    ? 0
    : typeof line.linePriceCents === 'number' && line.linePriceCents > 0
      ? Math.round(line.linePriceCents)
      : Math.round(line.unitPriceCents) * qty * days;
  const ext = Math.round(line.unitExternalCostCents) * qty * days;
  const intc = Math.round(line.unitInternalCostCents) * qty * days;
  return { revenueCents: rev, externalCostCents: ext, internalCostCents: intc };
}

const PREVISTA_STATUSES = new Set(['reserved', 'prepared', 'picked_up', 'sold', 'returned', 'checked_in', 'lost']);
const REAL_STATUSES = new Set(['picked_up', 'sold', 'returned', 'checked_in', 'lost']);

/**
 * Rentabilidad en 3 capas deterministas (céntimos enteros):
 * - Virtual: todas las líneas activas excepto `cancelled` (simulación comercial completa)
 * - Prevista: líneas comprometidas (`reserved` en adelante)
 * - Real: líneas efectivamente servidas/vendidas/devueltas/cerradas
 */
export function computeOrderProfitability3Layers(lines: readonly OrderLineProfitInput[]): OrderProfitability3Layers {
  let vRev = 0, vExt = 0, vInt = 0;
  let pRev = 0, pExt = 0, pInt = 0;
  let rRev = 0, rExt = 0, rInt = 0;

  const groupAcc = new Map<string, { v: [number, number, number]; p: [number, number, number]; r: [number, number, number] }>();

  for (const line of lines) {
    if (line.resourceType === 'section' || line.resourceType === 'type_group') continue;
    const { revenueCents, externalCostCents, internalCostCents } = computeLineAmountCents(line);
    if (!groupAcc.has(line.resourceType)) {
      groupAcc.set(line.resourceType, { v: [0, 0, 0], p: [0, 0, 0], r: [0, 0, 0] });
    }
    const g = groupAcc.get(line.resourceType)!;

    if (line.status !== 'cancelled') {
      vRev += revenueCents; vExt += externalCostCents; vInt += internalCostCents;
      g.v[0] += revenueCents; g.v[1] += externalCostCents; g.v[2] += internalCostCents;
    }
    if (PREVISTA_STATUSES.has(line.status)) {
      pRev += revenueCents; pExt += externalCostCents; pInt += internalCostCents;
      g.p[0] += revenueCents; g.p[1] += externalCostCents; g.p[2] += internalCostCents;
    }
    if (REAL_STATUSES.has(line.status)) {
      rRev += revenueCents; rExt += externalCostCents; rInt += internalCostCents;
      g.r[0] += revenueCents; g.r[1] += externalCostCents; g.r[2] += internalCostCents;
    }
  }

  return {
    virtual: makeLayer(vRev, vExt, vInt),
    prevista: makeLayer(pRev, pExt, pInt),
    real: makeLayer(rRev, rExt, rInt),
    byGroup: [...groupAcc.entries()].map(([resourceType, g]) => ({
      resourceType,
      virtual: makeLayer(g.v[0], g.v[1], g.v[2]),
      prevista: makeLayer(g.p[0], g.p[1], g.p[2]),
      real: makeLayer(g.r[0], g.r[1], g.r[2]),
    })),
  };
}

export interface UtilizationBucketStat {
  lineCount: number;
  totalUnits: number;
  activeUnits: number;
  completedUnits: number;
  utilizationBps: number;
  revenueCents: number;
}

export interface OrderUtilizationStats {
  item: UtilizationBucketStat;
  space: UtilizationBucketStat;
  vehicle: UtilizationBucketStat;
  personnel: UtilizationBucketStat;
  service: UtilizationBucketStat;
}

function emptyStat(): UtilizationBucketStat {
  return { lineCount: 0, totalUnits: 0, activeUnits: 0, completedUnits: 0, utilizationBps: 0, revenueCents: 0 };
}

export function computeOrderUtilizationStats(lines: readonly OrderLineProfitInput[]): OrderUtilizationStats {
  const stats: OrderUtilizationStats = {
    item: emptyStat(),
    space: emptyStat(),
    vehicle: emptyStat(),
    personnel: emptyStat(),
    service: emptyStat(),
  };

  for (const line of lines) {
    if (line.resourceType === 'section' || line.resourceType === 'type_group' || line.status === 'cancelled') continue;
    let bucket: keyof OrderUtilizationStats | null = null;
    if (line.resourceType === 'item' || line.resourceType === 'kit') bucket = 'item';
    else if (line.resourceType === 'space') bucket = 'space';
    else if (line.resourceType === 'vehicle') bucket = 'vehicle';
    else if (line.resourceType === 'personnel') bucket = 'personnel';
    else if (line.resourceType === 'service' || line.resourceType === 'custom' || line.resourceType === 'additional_cost') bucket = 'service';
    if (!bucket) continue;

    const target = stats[bucket];
    const qty = Math.max(0, Math.round(line.quantity));
    const amt = computeLineAmountCents(line);
    target.lineCount += 1;
    target.totalUnits += qty;
    target.revenueCents += amt.revenueCents;
    if (line.status === 'reserved' || line.status === 'prepared' || line.status === 'picked_up') {
      target.activeUnits += qty;
    }
    if (line.status === 'returned' || line.status === 'checked_in' || line.status === 'sold') {
      target.completedUnits += qty;
    }
  }

  for (const key of Object.keys(stats) as Array<keyof OrderUtilizationStats>) {
    const s = stats[key];
    const engaged = s.activeUnits + s.completedUnits;
    s.utilizationBps = s.totalUnits > 0 ? Math.round((engaged * 10_000) / s.totalUnits) : 0;
  }

  return stats;
}

export function deriveOrderRawStatusFromLines(
  lines: ReadonlyArray<{ resourceType: string; status: string }>,
  currentStatus: string,
): OrderRawStatus {
  if (currentStatus === 'archived' || currentStatus === 'cancelled') {
    return currentStatus;
  }
  const active = lines.filter(
    (l) => l.resourceType !== 'section' && l.resourceType !== 'type_group' && l.status !== 'cancelled',
  );
  if (active.length === 0) return 'draft';

  const count = (set: Set<string>) => active.filter((l) => set.has(l.status)).length;
  const total = active.length;

  const checkedIn = count(new Set(['checked_in', 'sold']));
  if (checkedIn === total) return 'checked_in';
  if (checkedIn > 0) return 'checked_in_partially';

  const returned = count(new Set(['returned', 'checked_in', 'sold', 'lost']));
  if (returned === total) return 'returned';
  if (returned > 0) return 'returned_partially';

  const pickedUp = count(new Set(['picked_up', 'returned', 'checked_in', 'sold', 'lost']));
  if (pickedUp === total) return 'picked_up';
  if (pickedUp > 0) return 'picked_up_partially';

  const prepared = count(new Set(['prepared', 'picked_up', 'returned', 'checked_in', 'sold', 'lost']));
  if (prepared === total) return 'prepared';
  if (prepared > 0) return 'prepared_partially';

  const reserved = count(new Set(['reserved']));
  if (reserved > 0) return 'reserved';

  return 'draft';
}

export function computeLinesTaxBreakdown(
  lines: readonly OrderLineProfitInput[],
  taxRateBps: number,
  discountCents = 0,
  insuranceCents = 0,
  depositCents = 0,
): {
  subTotalCents: number;
  discountCents: number;
  insuranceCents: number;
  depositCents: number;
  netCents: number;
  taxesCents: number;
  grossCents: number;
  taxBreakdown: Array<{ taxRateBps: number; baseCents: number; taxCents: number }>;
} {
  let subTotalCents = 0;
  for (const line of lines) {
    if (line.resourceType === 'section' || line.resourceType === 'type_group' || line.status === 'cancelled') continue;
    subTotalCents += computeLineAmountCents(line).revenueCents;
  }
  const safeDiscount = Math.min(subTotalCents, Math.max(0, Math.round(discountCents)));
  const safeInsurance = Math.max(0, Math.round(insuranceCents));
  const safeDeposit = Math.max(0, Math.round(depositCents));
  const netCents = Math.max(0, subTotalCents - safeDiscount + safeInsurance);
  const taxTotals = computeDocumentTotalsCents(netCents, taxRateBps, 0);
  return {
    subTotalCents,
    discountCents: safeDiscount,
    insuranceCents: safeInsurance,
    depositCents: safeDeposit,
    netCents: taxTotals.netCents,
    taxesCents: taxTotals.taxCents,
    grossCents: taxTotals.grossCents + safeDeposit,
    taxBreakdown: [
      {
        taxRateBps: Math.round(taxRateBps),
        baseCents: taxTotals.netCents,
        taxCents: taxTotals.taxCents,
      },
    ],
  };
}

export function computeContractSignatureHash(input: {
  tenantId: string;
  contractNumber: string;
  signerName: string;
  signatureDataUrl: string;
  signedAtIso: string;
}): string {
  return createHash('sha256')
    .update(`${input.tenantId}|${input.contractNumber}|${input.signerName}|${input.signedAtIso}|${input.signatureDataUrl}`)
    .digest('hex');
}

function calcRentalDays(startDate: Date, endDate: Date): number {
  const diff = endDate.getTime() - startDate.getTime();
  if (diff <= 0) return 1;
  return Math.max(1, Math.ceil(diff / 86_400_000));
}

async function generateUniqueCode(
  tenantId: string,
  prefix: 'PRJ' | 'TRB' | 'QT' | 'PF' | 'CT' | 'CN',
  counter: () => Promise<number>,
): Promise<string> {
  const year = new Date().getUTCFullYear();
  const base = await counter();
  const slug = tenantId === 'ear-core' ? '' : `-${tenantId.slice(0, 6).toUpperCase().replace(/[^A-Z0-9]/g, '')}`;
  return `${prefix}${slug}-${year}-${String(base + 1).padStart(4, '0')}`;
}

function parseIsoDate(raw: string, fallback?: Date): Date {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    if (fallback) return fallback;
    throw new OrdersDocsDomainError('INVALID_DATE', `Fecha inválida: ${raw}`, 400);
  }
  return d;
}

function resolveTaxRateBps(taxKind: string, profiles: ReadonlyArray<{ taxKind: string; rateBps: number }>): number {
  const found = profiles.find((p) => p.taxKind === taxKind);
  if (found) return found.rateBps;
  const canonical = CANONICAL_TAX_PROFILES.find((p) => p.taxKind === taxKind);
  return canonical?.rateBps ?? 2100;
}

// =========================================================================
// SCHEMAS ZOD .STRICT()
// =========================================================================

export const CreateProjectTypeSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#E5412D'),
    description: z.string().trim().max(240).optional().nullable(),
  })
  .strict();

export const CreateProjectSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#050609'),
    externalReference: z.string().trim().max(80).optional().nullable(),
    projectTypeId: z.string().trim().max(120).optional().nullable(),
    contactName: z.string().trim().max(140).optional().nullable(),
    contactEmail: z.string().trim().email().max(140).optional().nullable().or(z.literal('')),
    locationLabel: z.string().trim().max(200).optional().nullable(),
    startDate: z.string().min(4),
    endDate: z.string().min(4),
    status: z.enum(PROJECT_STATUSES).default('draft'),
    notes: z.string().trim().max(1200).optional().nullable(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  })
  .strict();

export const UpdateProjectSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(2).max(160).optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    projectTypeId: z.string().trim().max(120).optional().nullable(),
    contactName: z.string().trim().max(140).optional().nullable(),
    contactEmail: z.string().trim().email().max(140).optional().nullable().or(z.literal('')),
    startDate: z.string().min(4).optional(),
    endDate: z.string().min(4).optional(),
    archived: z.boolean().optional(),
    notes: z.string().trim().max(1200).optional().nullable(),
  })
  .strict();

export const CreateOrderLineInputSchema = z
  .object({
    resourceType: z.enum(ORDER_LINE_RESOURCE_TYPES).default('item'),
    transactionType: z.enum(ORDER_LINE_TRANSACTION_TYPES).default('rental'),
    itemId: z.string().trim().max(120).optional().nullable(),
    itemName: z.string().trim().min(1).max(180),
    variantId: z.string().trim().max(120).optional().nullable(),
    spaceId: z.string().trim().max(120).optional().nullable(),
    quantity: z.number().int().min(1).max(10_000).default(1),
    rentalDays: z.number().int().min(1).max(365).optional(),
    unitPriceCents: z.number().int().min(0).max(500_000_000).default(0),
    unitInternalCostCents: z.number().int().min(0).max(500_000_000).default(0),
    unitExternalCostCents: z.number().int().min(0).max(500_000_000).default(0),
    addedDuringDelivery: z.boolean().default(false),
    free: z.boolean().default(false),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const CreateOrderSchema = z
  .object({
    projectId: z.string().trim().max(120).optional().nullable(),
    customerName: z.string().trim().min(2).max(160),
    customerNif: z.string().trim().max(32).optional().nullable(),
    externalReference: z.string().trim().max(80).optional().nullable(),
    startDate: z.string().min(4),
    endDate: z.string().min(4),
    deliveryDate: z.string().optional().nullable(),
    returnDate: z.string().optional().nullable(),
    discountCents: z.number().int().min(0).max(500_000_000).default(0),
    insuranceCents: z.number().int().min(0).max(500_000_000).default(0),
    depositCents: z.number().int().min(0).max(500_000_000).default(0),
    taxKind: z.enum(TAX_KINDS).default('IVA_21'),
    notes: z.string().trim().max(1200).optional().nullable(),
    lines: z.array(CreateOrderLineInputSchema).max(200).optional(),
  })
  .strict();

export const AddOrderLineSchema = CreateOrderLineInputSchema.extend({
  orderId: z.string().min(1),
}).strict();

export const TransitionOrderLineSchema = z
  .object({
    lineId: z.string().min(1),
    status: z.enum(ORDER_LINE_STATUSES),
    note: z.string().trim().max(240).optional(),
  })
  .strict();

export const RegisterLineReturnsSchema = z
  .object({
    orderId: z.string().min(1),
    lineIds: z.array(z.string().min(1)).min(1).max(200),
    targetStatus: z.enum(['returned', 'checked_in', 'lost']).default('returned'),
    note: z.string().trim().max(240).optional(),
  })
  .strict();

export const DocumentLineInputSchema = z
  .object({
    resourceType: z.enum(ORDER_LINE_RESOURCE_TYPES).default('item'),
    transactionType: z.enum(ORDER_LINE_TRANSACTION_TYPES).default('rental'),
    itemId: z.string().trim().max(120).optional().nullable(),
    itemName: z.string().trim().min(1).max(180),
    variantName: z.string().trim().max(120).optional().nullable(),
    quantity: z.number().int().min(1).max(10_000).default(1),
    rentalDays: z.number().int().min(1).max(365).default(1),
    unitPriceCents: z.number().int().min(0).max(500_000_000).default(0),
    free: z.boolean().default(false),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const CreateQuoteSchema = z
  .object({
    customerName: z.string().trim().min(2).max(160),
    customerNif: z.string().trim().max(32).optional().nullable(),
    orderId: z.string().trim().max(120).optional().nullable(),
    projectId: z.string().trim().max(120).optional().nullable(),
    validUntil: z.string().optional().nullable(),
    startDate: z.string().optional().nullable(),
    endDate: z.string().optional().nullable(),
    discountCents: z.number().int().min(0).max(500_000_000).default(0),
    taxKind: z.enum(TAX_KINDS).default('IVA_21'),
    notes: z.string().trim().max(1200).optional().nullable(),
    lines: z.array(DocumentLineInputSchema).min(1).max(200),
  })
  .strict();

export const UpdateQuoteStatusSchema = z
  .object({
    id: z.string().min(1),
    status: z.enum(QUOTE_LIFECYCLE_STATUSES).optional(),
    operativeStatus: z.enum(QUOTE_OPERATIVE_STATUSES).optional(),
  })
  .strict();

export const CreateProformaSchema = z
  .object({
    customerName: z.string().trim().min(2).max(160),
    customerNif: z.string().trim().max(32).optional().nullable(),
    orderId: z.string().trim().max(120).optional().nullable(),
    projectId: z.string().trim().max(120).optional().nullable(),
    discountCents: z.number().int().min(0).max(500_000_000).default(0),
    taxKind: z.enum(TAX_KINDS).default('IVA_21'),
    notes: z.string().trim().max(1200).optional().nullable(),
    lines: z.array(DocumentLineInputSchema).min(1).max(200),
  })
  .strict();

export const CreateContractSchema = z
  .object({
    customerName: z.string().trim().min(2).max(160),
    customerNif: z.string().trim().max(32).optional().nullable(),
    orderId: z.string().trim().max(120).optional().nullable(),
    projectId: z.string().trim().max(120).optional().nullable(),
    startDate: z.string().optional().nullable(),
    endDate: z.string().optional().nullable(),
    grossCents: z.number().int().min(0).max(500_000_000).default(0),
    termsText: z.string().trim().max(8000).optional().nullable(),
    notes: z.string().trim().max(1200).optional().nullable(),
  })
  .strict();

export const SignContractSchema = z
  .object({
    id: z.string().min(1),
    signerName: z.string().trim().min(2).max(140),
    signatureDataUrl: z.string().trim().min(20).max(400_000),
  })
  .strict();

export const CreateCreditNoteSchema = z
  .object({
    customerName: z.string().trim().min(2).max(160),
    customerNif: z.string().trim().max(32).optional().nullable(),
    fiscalDocumentId: z.string().trim().max(120).optional().nullable(),
    orderId: z.string().trim().max(120).optional().nullable(),
    projectId: z.string().trim().max(120).optional().nullable(),
    netCents: z.number().int().min(0).max(500_000_000),
    taxKind: z.enum(TAX_KINDS).default('IVA_21'),
    reason: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

// =========================================================================
// SERVICIO DE PROYECTOS (RENTALPROJECT & RENTALPROJECTTYPE)
// =========================================================================

export async function ensureDefaultProjectTypes(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.rentalProjectType.findMany({
    where: scopeByTenant(tid),
    orderBy: { name: 'asc' },
  });
  if (existing.length > 0) return existing;

  await prisma.rentalProjectType.createMany({
    data: DEFAULT_PROJECT_TYPES.map((t) => ({
      tenantId: tid,
      name: t.name,
      color: t.color,
      description: t.description,
    })),
    skipDuplicates: true,
  });

  return prisma.rentalProjectType.findMany({
    where: scopeByTenant(tid),
    orderBy: { name: 'asc' },
  });
}

export async function getProjectsOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [projectTypes, projects] = await Promise.all([
    ensureDefaultProjectTypes(tid),
    prisma.rentalProject.findMany({
      where: scopeByTenant(tid),
      include: {
        projectType: true,
        orders: {
          include: { lines: true },
        },
      },
      orderBy: { startDate: 'desc' },
      take: 200,
    }),
  ]);

  const enriched = projects.map((p) => {
    const allLines = p.orders.flatMap((o) =>
      o.lines.map((l) => ({
        resourceType: l.resourceType,
        transactionType: l.transactionType,
        status: l.status,
        quantity: l.quantity,
        rentalDays: l.rentalDays,
        unitPriceCents: l.unitPriceCents,
        unitInternalCostCents: l.unitInternalCostCents,
        unitExternalCostCents: l.unitExternalCostCents,
        linePriceCents: l.linePriceCents,
        free: l.free,
      })),
    );
    const profitability = computeOrderProfitability3Layers(allLines);
    return {
      id: p.id,
      tenantId: p.tenantId,
      projectNumber: p.projectNumber,
      name: p.name,
      color: p.color,
      externalReference: p.externalReference,
      projectTypeId: p.projectTypeId,
      projectType: p.projectType
        ? { id: p.projectType.id, name: p.projectType.name, color: p.projectType.color }
        : null,
      contactName: p.contactName,
      contactEmail: p.contactEmail,
      locationLabel:
        p.locationJson && typeof p.locationJson === 'object' && 'label' in p.locationJson
          ? String((p.locationJson as Record<string, unknown>).label ?? '')
          : null,
      startDate: p.startDate.toISOString(),
      endDate: p.endDate.toISOString(),
      status: p.status,
      archived: p.archived,
      source: p.source,
      notes: p.notes,
      totalOrders: p.orders.length,
      orderIds: p.orders.map((o) => o.id),
      profitability,
      createdAt: p.createdAt.toISOString(),
    };
  });

  const summary = {
    totalProjects: enriched.length,
    activeProjects: enriched.filter((p) => !p.archived && p.status !== 'cancelled' && p.status !== 'completed').length,
    confirmedProjects: enriched.filter((p) => p.status === 'confirmed' || p.status === 'in_progress').length,
    archivedProjects: enriched.filter((p) => p.archived).length,
    totalVirtualRevenueCents: enriched.reduce((a, p) => a + p.profitability.virtual.revenueCents, 0),
    totalRealMarginCents: enriched.reduce((a, p) => a + p.profitability.real.marginCents, 0),
  };

  return { tenantId: tid, projectTypes, projects: enriched, summary };
}

export async function createProjectType(
  input: z.infer<typeof CreateProjectTypeSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalProjectType.create({
    data: {
      tenantId: tid,
      name: input.name,
      color: input.color,
      description: input.description ?? null,
    },
  });
}

export async function createProject(
  input: z.infer<typeof CreateProjectSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const startDate = parseIsoDate(input.startDate);
  const endDate = parseIsoDate(input.endDate, startDate);
  if (endDate < startDate) {
    throw new OrdersDocsDomainError('INVALID_RANGE', 'La fecha de fin no puede ser anterior al inicio.', 400);
  }
  if (input.projectTypeId) {
    const pt = await prisma.rentalProjectType.findUnique({ where: { id: input.projectTypeId } });
    if (!pt) throw new OrdersDocsDomainError('PROJECT_TYPE_NOT_FOUND', 'Tipo de proyecto no encontrado.', 404);
    assertSameTenant(pt.tenantId, tid);
  }

  const projectNumber = await generateUniqueCode(tid, 'PRJ', () =>
    prisma.rentalProject.count({ where: scopeByTenant(tid) }),
  );

  return prisma.rentalProject.create({
    data: {
      tenantId: tid,
      projectNumber,
      name: input.name,
      color: input.color,
      externalReference: input.externalReference ?? null,
      projectTypeId: input.projectTypeId ?? null,
      contactName: input.contactName ?? null,
      contactEmail: input.contactEmail || null,
      locationJson: input.locationLabel ? { label: input.locationLabel } : Prisma.JsonNull,
      startDate,
      endDate,
      status: input.status,
      archived: input.status === 'archived',
      tagsJson: input.tags ? input.tags : [],
      source: 'manual',
      notes: input.notes ?? null,
    },
  });
}

export async function updateProject(
  input: z.infer<typeof UpdateProjectSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.rentalProject.findUnique({ where: { id: input.id } });
  if (!existing) throw new OrdersDocsDomainError('PROJECT_NOT_FOUND', 'Proyecto no encontrado.', 404);
  assertSameTenant(existing.tenantId, tid);

  if (input.projectTypeId) {
    const pt = await prisma.rentalProjectType.findUnique({ where: { id: input.projectTypeId } });
    if (!pt) throw new OrdersDocsDomainError('PROJECT_TYPE_NOT_FOUND', 'Tipo de proyecto no encontrado.', 404);
    assertSameTenant(pt.tenantId, tid);
  }

  const nextStatus = input.status ?? existing.status;
  const nextArchived = input.archived !== undefined ? input.archived : nextStatus === 'archived';

  return prisma.rentalProject.update({
    where: { id: existing.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.projectTypeId !== undefined ? { projectTypeId: input.projectTypeId } : {}),
      ...(input.contactName !== undefined ? { contactName: input.contactName } : {}),
      ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail || null } : {}),
      ...(input.startDate !== undefined ? { startDate: parseIsoDate(input.startDate) } : {}),
      ...(input.endDate !== undefined ? { endDate: parseIsoDate(input.endDate) } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      status: nextStatus,
      archived: nextArchived,
    },
  });
}

export async function linkOrderToProject(projectId: string, orderId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [project, order] = await Promise.all([
    prisma.rentalProject.findUnique({ where: { id: projectId } }),
    prisma.rentalOrder.findUnique({ where: { id: orderId } }),
  ]);
  if (!project) throw new OrdersDocsDomainError('PROJECT_NOT_FOUND', 'Proyecto no encontrado.', 404);
  if (!order) throw new OrdersDocsDomainError('ORDER_NOT_FOUND', 'Trabajo no encontrado.', 404);
  assertSameTenant(project.tenantId, tid);
  assertSameTenant(order.tenantId, tid);

  return prisma.rentalOrder.update({
    where: { id: order.id },
    data: { projectId: project.id },
  });
}

export async function unlinkOrderFromProject(orderId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const order = await prisma.rentalOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new OrdersDocsDomainError('ORDER_NOT_FOUND', 'Trabajo no encontrado.', 404);
  assertSameTenant(order.tenantId, tid);

  return prisma.rentalOrder.update({
    where: { id: order.id },
    data: { projectId: null },
  });
}

// =========================================================================
// SERVICIO DE TRABAJOS / ÓRDENES (RENTALORDER & RENTALORDERLINE)
// =========================================================================

async function recalculateOrderTotalsTx(tx: Prisma.TransactionClient, orderId: string, tenantId: string) {
  const order = await tx.rentalOrder.findUnique({
    where: { id: orderId },
    include: { lines: { orderBy: { position: 'asc' } } },
  });
  if (!order) throw new OrdersDocsDomainError('ORDER_NOT_FOUND', 'Trabajo no encontrado.', 404);
  assertSameTenant(order.tenantId, tenantId);

  const taxProfiles = await tx.companyTaxProfile.findMany({ where: { tenantId } });
  const rateBps = resolveTaxRateBps(order.taxKind, taxProfiles);
  const profitInputs = order.lines.map((l) => ({
    resourceType: l.resourceType,
    transactionType: l.transactionType,
    status: l.status,
    quantity: l.quantity,
    rentalDays: l.rentalDays,
    unitPriceCents: l.unitPriceCents,
    unitInternalCostCents: l.unitInternalCostCents,
    unitExternalCostCents: l.unitExternalCostCents,
    linePriceCents: l.linePriceCents,
    free: l.free,
  }));

  const totals = computeLinesTaxBreakdown(
    profitInputs,
    rateBps,
    order.discountCents,
    order.insuranceCents,
    order.depositCents,
  );
  const nextRawStatus = deriveOrderRawStatusFromLines(order.lines, order.status);

  return tx.rentalOrder.update({
    where: { id: order.id },
    data: {
      subTotalCents: totals.subTotalCents,
      taxesCents: totals.taxesCents,
      netCents: totals.netCents,
      grossCents: totals.grossCents,
      status: nextRawStatus,
    },
    include: { lines: { orderBy: { position: 'asc' } } },
  });
}

export async function getOrdersOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const orders = await prisma.rentalOrder.findMany({
    where: scopeByTenant(tid),
    include: {
      project: { select: { id: true, projectNumber: true, name: true, color: true } },
      lines: { orderBy: { position: 'asc' } },
      quotes: { select: { id: true, quoteNumber: true, versionNumber: true, operativeStatus: true, grossCents: true } },
      proformas: { select: { id: true, proformaNumber: true, status: true, grossCents: true } },
      contracts: { select: { id: true, contractNumber: true, operativeStatus: true, signed: true } },
    },
    orderBy: { startDate: 'desc' },
    take: 200,
  });

  const enriched = orders.map((o) => {
    const lineInputs = o.lines.map((l) => ({
      resourceType: l.resourceType,
      transactionType: l.transactionType,
      status: l.status,
      quantity: l.quantity,
      rentalDays: l.rentalDays,
      unitPriceCents: l.unitPriceCents,
      unitInternalCostCents: l.unitInternalCostCents,
      unitExternalCostCents: l.unitExternalCostCents,
      linePriceCents: l.linePriceCents,
      free: l.free,
    }));
    const profitability = computeOrderProfitability3Layers(lineInputs);
    const utilizationStats = computeOrderUtilizationStats(lineInputs);
    const uiBucket = mapOrderRawStatusToBucket(o.status);

    return {
      id: o.id,
      tenantId: o.tenantId,
      orderNumber: o.orderNumber,
      externalReference: o.externalReference,
      status: o.status,
      uiBucket,
      planningStatus: o.planningStatus,
      startDate: o.startDate.toISOString(),
      endDate: o.endDate.toISOString(),
      deliveryDate: o.deliveryDate?.toISOString() ?? null,
      returnDate: o.returnDate?.toISOString() ?? null,
      rentalDays: o.rentalDays,
      projectId: o.projectId,
      project: o.project,
      customerName: o.customerName,
      customerNif: o.customerNif,
      subTotalCents: o.subTotalCents,
      discountCents: o.discountCents,
      insuranceCents: o.insuranceCents,
      depositCents: o.depositCents,
      taxesCents: o.taxesCents,
      netCents: o.netCents,
      grossCents: o.grossCents,
      taxKind: o.taxKind,
      notes: o.notes,
      lines: o.lines.map((l) => ({
        id: l.id,
        resourceType: l.resourceType,
        transactionType: l.transactionType,
        status: l.status,
        statusHistory: Array.isArray(l.statusHistoryJson)
          ? (l.statusHistoryJson as Array<{ status: string; at: string; actor?: string; note?: string }>)
          : [],
        position: l.position,
        addedDuringDelivery: l.addedDuringDelivery,
        itemId: l.itemId,
        itemName: l.itemName,
        quantity: l.quantity,
        rentalDays: l.rentalDays,
        unitPriceCents: l.unitPriceCents,
        unitInternalCostCents: l.unitInternalCostCents,
        unitExternalCostCents: l.unitExternalCostCents,
        linePriceCents: l.linePriceCents,
        free: l.free,
        notes: l.notes,
      })),
      quotes: o.quotes,
      proformas: o.proformas,
      contracts: o.contracts,
      profitability,
      utilizationStats,
      createdAt: o.createdAt.toISOString(),
    };
  });

  const bucketCounts = ORDER_UI_BUCKETS.reduce(
    (acc, b) => {
      acc[b] = enriched.filter((o) => o.uiBucket === b).length;
      return acc;
    },
    {} as Record<OrderUiBucket, number>,
  );

  return {
    tenantId: tid,
    orders: enriched,
    bucketCounts,
    summary: {
      totalOrders: enriched.length,
      virtualRevenueCents: enriched.reduce((a, o) => a + o.profitability.virtual.revenueCents, 0),
      previstaMarginCents: enriched.reduce((a, o) => a + o.profitability.prevista.marginCents, 0),
      realMarginCents: enriched.reduce((a, o) => a + o.profitability.real.marginCents, 0),
    },
  };
}

export async function createOrder(input: z.infer<typeof CreateOrderSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const startDate = parseIsoDate(input.startDate);
  const endDate = parseIsoDate(input.endDate, startDate);
  if (endDate < startDate) {
    throw new OrdersDocsDomainError('INVALID_RANGE', 'La fecha de fin no puede ser anterior al inicio.', 400);
  }
  if (input.projectId) {
    const project = await prisma.rentalProject.findUnique({ where: { id: input.projectId } });
    if (!project) throw new OrdersDocsDomainError('PROJECT_NOT_FOUND', 'Proyecto no encontrado.', 404);
    assertSameTenant(project.tenantId, tid);
  }

  const profiles = await ensureCanonicalTaxProfiles(tid);
  const rateBps = resolveTaxRateBps(input.taxKind, profiles);
  const rentalDays = calcRentalDays(startDate, endDate);
  const orderNumber = await generateUniqueCode(tid, 'TRB', () =>
    prisma.rentalOrder.count({ where: scopeByTenant(tid) }),
  );

  const nowIso = new Date().toISOString();
  const linesData = (input.lines ?? []).map((l, idx) => {
    const days = l.transactionType === 'sale' ? 1 : (l.rentalDays ?? rentalDays);
    const linePriceCents =
      l.free || l.resourceType === 'section' || l.resourceType === 'type_group'
        ? 0
        : l.unitPriceCents * l.quantity * days;
    return {
      tenantId: tid,
      resourceType: l.resourceType,
      transactionType: l.transactionType,
      status: 'draft' as const,
      statusHistoryJson: [{ status: 'draft', at: nowIso, note: 'Alta de línea' }],
      position: idx,
      addedDuringDelivery: l.addedDuringDelivery,
      itemId: l.itemId ?? null,
      itemName: l.itemName,
      variantId: l.variantId ?? null,
      spaceId: l.spaceId ?? null,
      quantity: l.quantity,
      rentalDays: days,
      unitPriceCents: l.unitPriceCents,
      unitInternalCostCents: l.unitInternalCostCents,
      unitExternalCostCents: l.unitExternalCostCents,
      linePriceCents,
      free: l.free,
      notes: l.notes ?? null,
    };
  });

  const totals = computeLinesTaxBreakdown(
    linesData.map((l) => ({ ...l, status: 'draft' })),
    rateBps,
    input.discountCents,
    input.insuranceCents,
    input.depositCents,
  );

  return prisma.rentalOrder.create({
    data: {
      tenantId: tid,
      orderNumber,
      externalReference: input.externalReference ?? null,
      projectId: input.projectId ?? null,
      customerName: input.customerName,
      customerNif: input.customerNif ?? null,
      startDate,
      endDate,
      deliveryDate: input.deliveryDate ? parseIsoDate(input.deliveryDate) : startDate,
      returnDate: input.returnDate ? parseIsoDate(input.returnDate) : endDate,
      rentalDays,
      discountCents: totals.discountCents,
      insuranceCents: totals.insuranceCents,
      depositCents: totals.depositCents,
      subTotalCents: totals.subTotalCents,
      taxesCents: totals.taxesCents,
      netCents: totals.netCents,
      grossCents: totals.grossCents,
      taxKind: input.taxKind,
      notes: input.notes ?? null,
      lines: { create: linesData },
    },
    include: { lines: { orderBy: { position: 'asc' } } },
  });
}

export async function addOrderLine(input: z.infer<typeof AddOrderLineSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const order = await tx.rentalOrder.findUnique({
        where: { id: input.orderId },
        include: { lines: true },
      });
      if (!order) throw new OrdersDocsDomainError('ORDER_NOT_FOUND', 'Trabajo no encontrado.', 404);
      assertSameTenant(order.tenantId, tid);
      if (order.status === 'cancelled' || order.status === 'archived') {
        throw new OrdersDocsDomainError('ORDER_LOCKED', 'No se pueden añadir líneas a un trabajo cerrado o cancelado.', 409);
      }

      const days = input.transactionType === 'sale' ? 1 : (input.rentalDays ?? order.rentalDays);
      const linePriceCents =
        input.free || input.resourceType === 'section' || input.resourceType === 'type_group'
          ? 0
          : input.unitPriceCents * input.quantity * days;

      await tx.rentalOrderLine.create({
        data: {
          tenantId: tid,
          orderId: order.id,
          resourceType: input.resourceType,
          transactionType: input.transactionType,
          status: 'draft',
          statusHistoryJson: [{ status: 'draft', at: new Date().toISOString(), note: 'Línea añadida' }],
          position: order.lines.length,
          addedDuringDelivery: input.addedDuringDelivery,
          itemId: input.itemId ?? null,
          itemName: input.itemName,
          variantId: input.variantId ?? null,
          spaceId: input.spaceId ?? null,
          quantity: input.quantity,
          rentalDays: days,
          unitPriceCents: input.unitPriceCents,
          unitInternalCostCents: input.unitInternalCostCents,
          unitExternalCostCents: input.unitExternalCostCents,
          linePriceCents,
          free: input.free,
          notes: input.notes ?? null,
        },
      });

      return recalculateOrderTotalsTx(tx, order.id, tid);
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function transitionOrderLineStatus(
  input: z.infer<typeof TransitionOrderLineSchema>,
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const line = await tx.rentalOrderLine.findUnique({ where: { id: input.lineId } });
      if (!line) throw new OrdersDocsDomainError('LINE_NOT_FOUND', 'Línea de trabajo no encontrada.', 404);
      assertSameTenant(line.tenantId, tid);

      const history = Array.isArray(line.statusHistoryJson)
        ? [...(line.statusHistoryJson as Array<{ status: string; at: string; actor?: string; note?: string }>)]
        : [];
      history.push({
        status: input.status,
        at: new Date().toISOString(),
        ...(actorEmail ? { actor: actorEmail } : {}),
        ...(input.note ? { note: input.note } : {}),
      });

      await tx.rentalOrderLine.update({
        where: { id: line.id },
        data: {
          status: input.status,
          statusHistoryJson: history,
        },
      });

      return recalculateOrderTotalsTx(tx, line.orderId, tid);
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function bulkTransitionOrderStatus(
  orderId: string,
  action: 'reserve' | 'unreserve' | 'cancel' | 'archive',
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const order = await tx.rentalOrder.findUnique({
        where: { id: orderId },
        include: { lines: true },
      });
      if (!order) throw new OrdersDocsDomainError('ORDER_NOT_FOUND', 'Trabajo no encontrado.', 404);
      assertSameTenant(order.tenantId, tid);

      const nowIso = new Date().toISOString();
      if (action === 'reserve') {
        for (const l of order.lines) {
          if (l.status === 'draft') {
            const h = Array.isArray(l.statusHistoryJson) ? [...(l.statusHistoryJson as object[])] : [];
            h.push({ status: 'reserved', at: nowIso, ...(actorEmail ? { actor: actorEmail } : {}), note: 'Reserva de trabajo' });
            await tx.rentalOrderLine.update({ where: { id: l.id }, data: { status: 'reserved', statusHistoryJson: h } });
          }
        }
        return recalculateOrderTotalsTx(tx, order.id, tid);
      }
      if (action === 'unreserve') {
        for (const l of order.lines) {
          if (l.status === 'reserved') {
            const h = Array.isArray(l.statusHistoryJson) ? [...(l.statusHistoryJson as object[])] : [];
            h.push({ status: 'draft', at: nowIso, ...(actorEmail ? { actor: actorEmail } : {}), note: 'Reserva liberada' });
            await tx.rentalOrderLine.update({ where: { id: l.id }, data: { status: 'draft', statusHistoryJson: h } });
          }
        }
        return recalculateOrderTotalsTx(tx, order.id, tid);
      }
      if (action === 'cancel') {
        for (const l of order.lines) {
          if (l.status !== 'cancelled') {
            const h = Array.isArray(l.statusHistoryJson) ? [...(l.statusHistoryJson as object[])] : [];
            h.push({ status: 'cancelled', at: nowIso, ...(actorEmail ? { actor: actorEmail } : {}), note: 'Trabajo cancelado' });
            await tx.rentalOrderLine.update({ where: { id: l.id }, data: { status: 'cancelled', statusHistoryJson: h } });
          }
        }
        return tx.rentalOrder.update({
          where: { id: order.id },
          data: { status: 'cancelled' },
          include: { lines: { orderBy: { position: 'asc' } } },
        });
      }
      return tx.rentalOrder.update({
        where: { id: order.id },
        data: { status: 'archived' },
        include: { lines: { orderBy: { position: 'asc' } } },
      });
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function registerOrderLineReturns(
  input: z.infer<typeof RegisterLineReturnsSchema>,
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const order = await tx.rentalOrder.findUnique({ where: { id: input.orderId } });
      if (!order) throw new OrdersDocsDomainError('ORDER_NOT_FOUND', 'Trabajo no encontrado.', 404);
      assertSameTenant(order.tenantId, tid);

      const nowIso = new Date().toISOString();
      for (const lineId of input.lineIds) {
        const line = await tx.rentalOrderLine.findUnique({ where: { id: lineId } });
        if (!line || line.orderId !== order.id) continue;
        assertSameTenant(line.tenantId, tid);
        const h = Array.isArray(line.statusHistoryJson) ? [...(line.statusHistoryJson as object[])] : [];
        h.push({
          status: input.targetStatus,
          at: nowIso,
          ...(actorEmail ? { actor: actorEmail } : {}),
          note: input.note ?? 'Devolución registrada',
        });
        await tx.rentalOrderLine.update({
          where: { id: line.id },
          data: { status: input.targetStatus, statusHistoryJson: h },
        });
      }

      return recalculateOrderTotalsTx(tx, order.id, tid);
    },
    { isolationLevel: 'Serializable' },
  );
}

// =========================================================================
// SERVICIO DE DOCUMENTOS DE VENTA (QUOTE, PROFORMA, CONTRACT, CREDIT NOTE)
// =========================================================================

async function insertDocumentLinesTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  documentType: (typeof DOCUMENT_TYPES)[number],
  documentId: string,
  lines: ReadonlyArray<z.infer<typeof DocumentLineInputSchema>>,
  orderId?: string | null,
) {
  let orderNumber: string | null = null;
  if (orderId) {
    const o = await tx.rentalOrder.findUnique({ where: { id: orderId }, select: { orderNumber: true, tenantId: true } });
    if (o) {
      assertSameTenant(o.tenantId, tenantId);
      orderNumber = o.orderNumber;
    }
  }
  await tx.rentalDocumentLine.createMany({
    data: lines.map((l, idx) => {
      const days = l.transactionType === 'sale' ? 1 : Math.max(1, l.rentalDays);
      const linePriceCents =
        l.free || l.resourceType === 'section' || l.resourceType === 'type_group'
          ? 0
          : l.unitPriceCents * l.quantity * days;
      return {
        tenantId,
        documentType,
        documentId,
        resourceType: l.resourceType,
        transactionType: l.transactionType,
        position: idx,
        itemId: l.itemId ?? null,
        itemName: l.itemName,
        variantName: l.variantName ?? null,
        quantity: l.quantity,
        orderId: orderId ?? null,
        orderNumber,
        rentalDays: days,
        unitPriceCents: l.unitPriceCents,
        linePriceCents,
        free: l.free,
        notes: l.notes ?? null,
      };
    }),
  });
}

export async function getSalesDocumentsOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [quotes, proformas, contracts, creditNotes, invoices, allLines] = await Promise.all([
    prisma.rentalQuote.findMany({ where: scopeByTenant(tid), orderBy: [{ createdAt: 'desc' }, { versionNumber: 'desc' }], take: 150 }),
    prisma.rentalProforma.findMany({ where: scopeByTenant(tid), orderBy: { createdAt: 'desc' }, take: 150 }),
    prisma.rentalContract.findMany({ where: scopeByTenant(tid), orderBy: { createdAt: 'desc' }, take: 150 }),
    prisma.rentalCreditNote.findMany({ where: scopeByTenant(tid), orderBy: { createdAt: 'desc' }, take: 150 }),
    prisma.rentalFiscalDocument.findMany({ where: scopeByTenant(tid), orderBy: { issuedAt: 'desc' }, take: 150 }),
    prisma.rentalDocumentLine.findMany({ where: scopeByTenant(tid), orderBy: { position: 'asc' }, take: 2000 }),
  ]);

  const linesByDoc = new Map<string, typeof allLines>();
  for (const line of allLines) {
    const key = `${line.documentType}:${line.documentId}`;
    const list = linesByDoc.get(key) ?? [];
    list.push(line);
    linesByDoc.set(key, list);
  }

  return {
    tenantId: tid,
    quotes: quotes.map((q) => ({ ...q, lines: linesByDoc.get(`quote:${q.id}`) ?? [] })),
    proformas: proformas.map((p) => ({ ...p, lines: linesByDoc.get(`proforma:${p.id}`) ?? [] })),
    contracts: contracts.map((c) => ({ ...c, lines: linesByDoc.get(`contract:${c.id}`) ?? [] })),
    creditNotes: creditNotes.map((cn) => ({ ...cn, lines: linesByDoc.get(`credit_note:${cn.id}`) ?? [] })),
    invoices: invoices.map((inv) => ({
      ...inv,
      computedPaymentStatus: computeInvoicePaymentStatus(inv.grossCents, inv.totalPaidCents, inv.status, inv.dueDate),
      lines: linesByDoc.get(`invoice:${inv.id}`) ?? [],
    })),
  };
}

export async function createQuote(input: z.infer<typeof CreateQuoteSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const profiles = await ensureCanonicalTaxProfiles(tid);
  const rateBps = resolveTaxRateBps(input.taxKind, profiles);
  const totals = computeLinesTaxBreakdown(
    input.lines.map((l) => ({
      ...l,
      status: 'draft',
      unitInternalCostCents: 0,
      unitExternalCostCents: 0,
    })),
    rateBps,
    input.discountCents,
    0,
    0,
  );
  const quoteNumber = await generateUniqueCode(tid, 'QT', () =>
    prisma.rentalQuote.count({ where: { tenantId: tid, versionNumber: 1 } }),
  );

  return prisma.$transaction(
    async (tx) => {
      const q = await tx.rentalQuote.create({
        data: {
          tenantId: tid,
          quoteNumber,
          versionNumber: 1,
          status: 'draft',
          operativeStatus: 'pending',
          validUntil: input.validUntil ? parseIsoDate(input.validUntil) : null,
          startDate: input.startDate ? parseIsoDate(input.startDate) : null,
          endDate: input.endDate ? parseIsoDate(input.endDate) : null,
          customerName: input.customerName,
          customerNif: input.customerNif ?? null,
          orderId: input.orderId ?? null,
          projectId: input.projectId ?? null,
          subTotalCents: totals.subTotalCents,
          discountCents: totals.discountCents,
          taxesCents: totals.taxesCents,
          netCents: totals.netCents,
          grossCents: totals.grossCents,
          taxKind: input.taxKind,
          taxBreakdownJson: totals.taxBreakdown,
          notes: input.notes ?? null,
        },
      });
      await insertDocumentLinesTx(tx, tid, 'quote', q.id, input.lines, input.orderId);
      return q;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function createQuoteRevision(quoteId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const prev = await tx.rentalQuote.findUnique({ where: { id: quoteId } });
      if (!prev) throw new OrdersDocsDomainError('QUOTE_NOT_FOUND', 'Presupuesto no encontrado.', 404);
      assertSameTenant(prev.tenantId, tid);

      const prevLines = await tx.rentalDocumentLine.findMany({
        where: { tenantId: tid, documentType: 'quote', documentId: prev.id },
        orderBy: { position: 'asc' },
      });

      const siblings = await tx.rentalQuote.findMany({
        where: { tenantId: tid, quoteNumber: prev.quoteNumber },
        select: { versionNumber: true },
      });
      const maxVersion = siblings.reduce((m, s) => Math.max(m, s.versionNumber), prev.versionNumber);

      await tx.rentalQuote.update({
        where: { id: prev.id },
        data: { operativeStatus: 'superseded' },
      });

      const next = await tx.rentalQuote.create({
        data: {
          tenantId: tid,
          quoteNumber: prev.quoteNumber,
          versionNumber: maxVersion + 1,
          parentQuoteId: prev.id,
          status: 'draft',
          operativeStatus: 'pending',
          validUntil: prev.validUntil,
          startDate: prev.startDate,
          endDate: prev.endDate,
          currency: prev.currency,
          customerName: prev.customerName,
          customerNif: prev.customerNif,
          orderId: prev.orderId,
          projectId: prev.projectId,
          subTotalCents: prev.subTotalCents,
          discountCents: prev.discountCents,
          taxesCents: prev.taxesCents,
          netCents: prev.netCents,
          grossCents: prev.grossCents,
          taxKind: prev.taxKind,
          taxBreakdownJson: prev.taxBreakdownJson ?? Prisma.JsonNull,
          notes: prev.notes,
        },
      });

      if (prevLines.length > 0) {
        await tx.rentalDocumentLine.createMany({
          data: prevLines.map((l) => ({
            tenantId: tid,
            documentType: 'quote',
            documentId: next.id,
            resourceType: l.resourceType,
            transactionType: l.transactionType,
            position: l.position,
            itemId: l.itemId,
            itemName: l.itemName,
            variantId: l.variantId,
            variantName: l.variantName,
            quantity: l.quantity,
            orderId: l.orderId,
            orderNumber: l.orderNumber,
            startDate: l.startDate,
            endDate: l.endDate,
            rentalDays: l.rentalDays,
            unitPriceCents: l.unitPriceCents,
            linePriceCents: l.linePriceCents,
            free: l.free,
            notes: l.notes,
          })),
        });
      }

      return next;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function updateQuoteStatus(input: z.infer<typeof UpdateQuoteStatusSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const q = await prisma.rentalQuote.findUnique({ where: { id: input.id } });
  if (!q) throw new OrdersDocsDomainError('QUOTE_NOT_FOUND', 'Presupuesto no encontrado.', 404);
  assertSameTenant(q.tenantId, tid);
  return prisma.rentalQuote.update({
    where: { id: q.id },
    data: {
      ...(input.status ? { status: input.status } : {}),
      ...(input.operativeStatus ? { operativeStatus: input.operativeStatus } : {}),
    },
  });
}

export async function convertQuoteToProforma(quoteId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const q = await tx.rentalQuote.findUnique({ where: { id: quoteId } });
      if (!q) throw new OrdersDocsDomainError('QUOTE_NOT_FOUND', 'Presupuesto no encontrado.', 404);
      assertSameTenant(q.tenantId, tid);

      const qLines = await tx.rentalDocumentLine.findMany({
        where: { tenantId: tid, documentType: 'quote', documentId: q.id },
        orderBy: { position: 'asc' },
      });

      const pfNumber = await generateUniqueCode(tid, 'PF', () =>
        tx.rentalProforma.count({ where: { tenantId: tid } }),
      );
      const pf = await tx.rentalProforma.create({
        data: {
          tenantId: tid,
          proformaNumber: pfNumber,
          status: 'validated',
          operativeStatus: 'pending',
          customerName: q.customerName,
          customerNif: q.customerNif,
          orderId: q.orderId,
          projectId: q.projectId,
          sourceQuoteId: q.id,
          subTotalCents: q.subTotalCents,
          discountCents: q.discountCents,
          taxesCents: q.taxesCents,
          netCents: q.netCents,
          grossCents: q.grossCents,
          taxKind: q.taxKind,
          taxBreakdownJson: q.taxBreakdownJson ?? Prisma.JsonNull,
          notes: q.notes,
        },
      });
      if (qLines.length > 0) {
        await tx.rentalDocumentLine.createMany({
          data: qLines.map((l) => ({
            tenantId: tid,
            documentType: 'proforma',
            documentId: pf.id,
            resourceType: l.resourceType,
            transactionType: l.transactionType,
            position: l.position,
            itemId: l.itemId,
            itemName: l.itemName,
            variantId: l.variantId,
            variantName: l.variantName,
            quantity: l.quantity,
            orderId: l.orderId,
            orderNumber: l.orderNumber,
            rentalDays: l.rentalDays,
            unitPriceCents: l.unitPriceCents,
            linePriceCents: l.linePriceCents,
            free: l.free,
            notes: l.notes,
          })),
        });
      }
      await tx.rentalQuote.update({ where: { id: q.id }, data: { status: 'validated', operativeStatus: 'confirmed' } });
      return pf;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function createProforma(input: z.infer<typeof CreateProformaSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const profiles = await ensureCanonicalTaxProfiles(tid);
  const rateBps = resolveTaxRateBps(input.taxKind, profiles);
  const totals = computeLinesTaxBreakdown(
    input.lines.map((l) => ({ ...l, status: 'draft', unitInternalCostCents: 0, unitExternalCostCents: 0 })),
    rateBps,
    input.discountCents,
    0,
    0,
  );
  const pfNumber = await generateUniqueCode(tid, 'PF', () =>
    prisma.rentalProforma.count({ where: { tenantId: tid } }),
  );
  return prisma.$transaction(
    async (tx) => {
      const pf = await tx.rentalProforma.create({
        data: {
          tenantId: tid,
          proformaNumber: pfNumber,
          status: 'draft',
          operativeStatus: 'pending',
          customerName: input.customerName,
          customerNif: input.customerNif ?? null,
          orderId: input.orderId ?? null,
          projectId: input.projectId ?? null,
          subTotalCents: totals.subTotalCents,
          discountCents: totals.discountCents,
          taxesCents: totals.taxesCents,
          netCents: totals.netCents,
          grossCents: totals.grossCents,
          taxKind: input.taxKind,
          taxBreakdownJson: totals.taxBreakdown,
          notes: input.notes ?? null,
        },
      });
      await insertDocumentLinesTx(tx, tid, 'proforma', pf.id, input.lines, input.orderId);
      return pf;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function convertQuoteOrProformaToInvoice(
  sourceType: 'quote' | 'proforma',
  sourceId: string,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const src =
        sourceType === 'quote'
          ? await tx.rentalQuote.findUnique({ where: { id: sourceId } })
          : await tx.rentalProforma.findUnique({ where: { id: sourceId } });
      if (!src) throw new OrdersDocsDomainError('SOURCE_DOC_NOT_FOUND', 'Documento origen no encontrado.', 404);
      assertSameTenant(src.tenantId, tid);

      const docNumber = await nextDocNumber(tid, 'F');
      const srcLines = await tx.rentalDocumentLine.findMany({
        where: { tenantId: tid, documentType: sourceType, documentId: src.id },
        orderBy: { position: 'asc' },
      });

      const inv = await tx.rentalFiscalDocument.create({
        data: {
          tenantId: tid,
          series: 'F',
          docNumber,
          customerName: src.customerName,
          customerNif: src.customerNif,
          orderId: src.orderId,
          projectId: src.projectId,
          issuedAt: new Date(),
          dueDate: new Date(Date.now() + 30 * 86_400_000),
          netCents: src.netCents,
          taxCents: src.taxesCents,
          retentionCents: 0,
          grossCents: src.grossCents,
          globalDiscountCents: src.discountCents,
          totalPaidCents: 0,
          paymentStatus: 'unpaid',
          taxKind: src.taxKind,
          taxBreakdownJson: src.taxBreakdownJson ?? Prisma.JsonNull,
          sourceQuoteIdsJson: sourceType === 'quote' ? [src.id] : [],
          sourceProformaIdsJson: sourceType === 'proforma' ? [src.id] : [],
          status: 'DRAFT',
          verifactuStatus: 'PENDING',
        },
      });

      if (srcLines.length > 0) {
        await tx.rentalDocumentLine.createMany({
          data: srcLines.map((l) => ({
            tenantId: tid,
            documentType: 'invoice',
            documentId: inv.id,
            resourceType: l.resourceType,
            transactionType: l.transactionType,
            position: l.position,
            itemId: l.itemId,
            itemName: l.itemName,
            variantId: l.variantId,
            variantName: l.variantName,
            quantity: l.quantity,
            orderId: l.orderId,
            orderNumber: l.orderNumber,
            rentalDays: l.rentalDays,
            unitPriceCents: l.unitPriceCents,
            linePriceCents: l.linePriceCents,
            free: l.free,
            notes: l.notes,
          })),
        });
      }

      if (sourceType === 'quote') {
        await tx.rentalQuote.update({ where: { id: src.id }, data: { status: 'validated', operativeStatus: 'confirmed' } });
      } else {
        await tx.rentalProforma.update({ where: { id: src.id }, data: { status: 'validated', operativeStatus: 'converted' } });
      }

      return inv;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function createContract(input: z.infer<typeof CreateContractSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const contractNumber = await generateUniqueCode(tid, 'CT', () =>
    prisma.rentalContract.count({ where: { tenantId: tid } }),
  );
  return prisma.rentalContract.create({
    data: {
      tenantId: tid,
      contractNumber,
      status: 'draft',
      operativeStatus: 'pending',
      signed: false,
      customerName: input.customerName,
      customerNif: input.customerNif ?? null,
      orderId: input.orderId ?? null,
      projectId: input.projectId ?? null,
      startDate: input.startDate ? parseIsoDate(input.startDate) : null,
      endDate: input.endDate ? parseIsoDate(input.endDate) : null,
      grossCents: input.grossCents,
      termsText: input.termsText ?? 'Condiciones generales de alquiler audiovisual y custodia del material.',
      notes: input.notes ?? null,
    },
  });
}

export async function transitionContract(
  contractId: string,
  action: 'validate' | 'void' | 'cancel',
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const c = await prisma.rentalContract.findUnique({ where: { id: contractId } });
  if (!c) throw new OrdersDocsDomainError('CONTRACT_NOT_FOUND', 'Contrato no encontrado.', 404);
  assertSameTenant(c.tenantId, tid);

  if (action === 'validate') {
    return prisma.rentalContract.update({ where: { id: c.id }, data: { status: 'validated' } });
  }
  if (action === 'void') {
    return prisma.rentalContract.update({ where: { id: c.id }, data: { status: 'voided', operativeStatus: 'cancelled' } });
  }
  return prisma.rentalContract.update({ where: { id: c.id }, data: { operativeStatus: 'cancelled' } });
}

export async function signContract(input: z.infer<typeof SignContractSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const c = await prisma.rentalContract.findUnique({ where: { id: input.id } });
  if (!c) throw new OrdersDocsDomainError('CONTRACT_NOT_FOUND', 'Contrato no encontrado.', 404);
  assertSameTenant(c.tenantId, tid);
  if (c.status === 'voided' || c.operativeStatus === 'cancelled') {
    throw new OrdersDocsDomainError('CONTRACT_VOIDED', 'No se puede firmar un contrato anulado o cancelado.', 409);
  }

  const signedAt = new Date();
  const signatureHash = computeContractSignatureHash({
    tenantId: tid,
    contractNumber: c.contractNumber,
    signerName: input.signerName,
    signatureDataUrl: input.signatureDataUrl,
    signedAtIso: signedAt.toISOString(),
  });

  return prisma.rentalContract.update({
    where: { id: c.id },
    data: {
      status: 'validated',
      operativeStatus: 'signed',
      signed: true,
      signedAt,
      signerName: input.signerName,
      signatureDataUrl: input.signatureDataUrl,
      signatureHash,
    },
  });
}

export async function createCreditNote(input: z.infer<typeof CreateCreditNoteSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  if (input.fiscalDocumentId) {
    const doc = await prisma.rentalFiscalDocument.findUnique({ where: { id: input.fiscalDocumentId } });
    if (!doc) throw new OrdersDocsDomainError('INVOICE_NOT_FOUND', 'Factura asociada no encontrada.', 404);
    assertSameTenant(doc.tenantId, tid);
  }
  const profiles = await ensureCanonicalTaxProfiles(tid);
  const rateBps = resolveTaxRateBps(input.taxKind, profiles);
  const totals = computeDocumentTotalsCents(input.netCents, rateBps, 0);
  const creditNoteNumber = await generateUniqueCode(tid, 'CN', () =>
    prisma.rentalCreditNote.count({ where: { tenantId: tid } }),
  );

  return prisma.rentalCreditNote.create({
    data: {
      tenantId: tid,
      creditNoteNumber,
      status: 'draft',
      customerName: input.customerName,
      customerNif: input.customerNif ?? null,
      fiscalDocumentId: input.fiscalDocumentId ?? null,
      orderId: input.orderId ?? null,
      projectId: input.projectId ?? null,
      subTotalCents: totals.netCents,
      taxesCents: totals.taxCents,
      netCents: totals.netCents,
      grossCents: totals.grossCents,
      taxKind: input.taxKind,
      reason: input.reason ?? null,
      verifactuStatus: 'PENDING',
    },
  });
}

export async function validateCreditNote(creditNoteId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const cn = await prisma.rentalCreditNote.findUnique({ where: { id: creditNoteId } });
  if (!cn) throw new OrdersDocsDomainError('CREDIT_NOTE_NOT_FOUND', 'Abono no encontrado.', 404);
  assertSameTenant(cn.tenantId, tid);
  if (cn.status === 'validated') return cn;

  await assertNotFiscalLocked(tid, cn.issueDate);

  return prisma.$transaction(
    async (tx) => {
      const outbox = await tx.n8nOutboxEvent.create({
        data: {
          slug: 'rental.verifactu.credit_note',
          status: 'PENDING_RETRY',
          payload: {
            schemaVersion: 'Facturae-3.2.2',
            verifactuMode: 'QUEUED',
            tenantId: tid,
            creditNoteNumber: cn.creditNoteNumber,
            customerName: cn.customerName,
            customerNif: cn.customerNif,
            netCents: cn.netCents,
            taxCents: cn.taxesCents,
            grossCents: cn.grossCents,
            reason: cn.reason,
          },
        },
        select: { id: true },
      });

      return tx.rentalCreditNote.update({
        where: { id: cn.id },
        data: {
          status: 'validated',
          verifactuStatus: 'QUEUED',
          outboxEventId: outbox.id,
        },
      });
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function voidCreditNote(creditNoteId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const cn = await prisma.rentalCreditNote.findUnique({ where: { id: creditNoteId } });
  if (!cn) throw new OrdersDocsDomainError('CREDIT_NOTE_NOT_FOUND', 'Abono no encontrado.', 404);
  assertSameTenant(cn.tenantId, tid);
  return prisma.rentalCreditNote.update({ where: { id: cn.id }, data: { status: 'voided' } });
}
