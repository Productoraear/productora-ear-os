import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  assertSameTenant,
  assertTenantId,
  scopeByTenant,
} from '@/modules/rental-erp/tenant-context';

// =========================================================================
// VOCABULARIOS CERRADOS (RFC-OPS-10 · Planner, Staff Completo & CRM)
// =========================================================================

export const SERVICE_CATEGORIES = ['TRANSPORT', 'SETUP', 'TECHNICAL', 'PRODUCTION', 'OTHER'] as const;
export const TASK_STATUSES = ['open', 'in_progress', 'done', 'cancelled'] as const;
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export const RECURRENCE_PATTERNS = ['daily', 'weekly', 'monthly'] as const;
export const CONTACT_TYPES = ['person', 'company'] as const;
export const CONTACT_STATUSES = ['active', 'inactive', 'archived'] as const;
export const CONTACT_ROLES = [
  'client',
  'provider',
  'lead',
  'debtor',
  'creditor',
  'student',
  'teacher',
  'unspecified',
] as const;
export const OPPORTUNITY_STATUSES = ['open', 'won', 'lost'] as const;
export const OPPORTUNITY_SOURCES = [
  'inbound',
  'outbound',
  'referral',
  'web',
  'partner',
  'event',
  'repeat',
  'social',
  'other',
] as const;

export const DEFAULT_HOUR_TYPES: ReadonlyArray<{
  systemKey: string;
  name: string;
  payrollCode: string;
  multiplierBps: number;
  countsAsWorked: boolean;
  requiresApproval: boolean;
  hasBalance: boolean;
  blocksAvailability: boolean;
}> = [
  { systemKey: 'NORMAL', name: 'Hora normal', payrollCode: 'H01', multiplierBps: 10000, countsAsWorked: true, requiresApproval: true, hasBalance: false, blocksAvailability: false },
  { systemKey: 'EXTRA', name: 'Hora extra', payrollCode: 'H02', multiplierBps: 15000, countsAsWorked: true, requiresApproval: true, hasBalance: false, blocksAvailability: false },
  { systemKey: 'NOCTURNA', name: 'Hora nocturna', payrollCode: 'H03', multiplierBps: 12500, countsAsWorked: true, requiresApproval: true, hasBalance: false, blocksAvailability: false },
  { systemKey: 'FESTIVO', name: 'Hora festiva', payrollCode: 'H04', multiplierBps: 17500, countsAsWorked: true, requiresApproval: true, hasBalance: false, blocksAvailability: false },
  { systemKey: 'CUSTOM', name: 'Vacaciones', payrollCode: 'AUS1', multiplierBps: 0, countsAsWorked: false, requiresApproval: true, hasBalance: true, blocksAvailability: true },
];

export const DEFAULT_CRM_STAGES: ReadonlyArray<{
  name: string;
  color: string;
  position: number;
  probabilityPct: number;
  isWonStage: boolean;
  isLostStage: boolean;
}> = [
  { name: 'Nuevo contacto', color: '#52565E', position: 0, probabilityPct: 15, isWonStage: false, isLostStage: false },
  { name: 'Cualificación', color: '#050609', position: 1, probabilityPct: 35, isWonStage: false, isLostStage: false },
  { name: 'Propuesta enviada', color: '#E5412D', position: 2, probabilityPct: 60, isWonStage: false, isLostStage: false },
  { name: 'Negociación', color: '#B45309', position: 3, probabilityPct: 80, isWonStage: false, isLostStage: false },
  { name: 'Ganada', color: '#15803D', position: 4, probabilityPct: 100, isWonStage: true, isLostStage: false },
  { name: 'Perdida', color: '#7F1D1D', position: 5, probabilityPct: 0, isWonStage: false, isLostStage: true },
];

export class PlannerCrmDomainError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 409) {
    super(message);
    this.name = 'PlannerCrmDomainError';
    this.code = code;
    this.status = status;
  }
}

// =========================================================================
// FUNCIONES PURAS DETERMINISTAS (CÉNTIMOS ENTEROS INT)
// =========================================================================

export function computeWeightedOpportunityCents(amountCents: number, probabilityPct: number): number {
  const safeAmt = Math.max(0, Math.round(amountCents));
  const safePct = Math.max(0, Math.min(100, Math.round(probabilityPct)));
  return Math.round((safeAmt * safePct) / 100);
}

export function computeEffectiveWorkedMinutes(
  totalMinutes: number,
  breakMinutes: number,
  travelMinutes: number,
): number {
  return Math.max(0, Math.round(totalMinutes) - Math.max(0, Math.round(breakMinutes)) + Math.max(0, Math.round(travelMinutes)));
}

export function computeNextRecurrenceDate(baseDate: Date, pattern: string): Date {
  const next = new Date(baseDate.getTime());
  if (pattern === 'daily') {
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (pattern === 'monthly') {
    next.setUTCMonth(next.getUTCMonth() + 1);
  } else {
    next.setUTCDate(next.getUTCDate() + 7);
  }
  return next;
}

export function computeMonthlyCapacitySummary(
  activeStaffCount: number,
  plannedMinutesTotal: number,
  hoursPerPersonMonth = 160,
): { availableMinutes: number; plannedMinutes: number; utilizationPct: number; freeMinutes: number } {
  const availableMinutes = Math.max(0, Math.round(activeStaffCount)) * Math.max(0, Math.round(hoursPerPersonMonth)) * 60;
  const plannedMinutes = Math.max(0, Math.round(plannedMinutesTotal));
  const utilizationPct = availableMinutes > 0 ? Math.round((plannedMinutes * 100) / availableMinutes) : 0;
  return {
    availableMinutes,
    plannedMinutes,
    utilizationPct,
    freeMinutes: Math.max(0, availableMinutes - plannedMinutes),
  };
}

function genCode(prefix: string): string {
  return `${prefix}-${new Date().getUTCFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

// =========================================================================
// SCHEMAS ZOD .STRICT()
// =========================================================================

export const CreateRentalServiceSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    code: z.string().trim().max(40).optional().nullable(),
    category: z.enum(SERVICE_CATEGORIES).default('TECHNICAL'),
    description: z.string().trim().max(500).optional().nullable(),
    unitPriceCents: z.number().int().min(0).max(500_000_000).default(0),
    internalCostCents: z.number().int().min(0).max(500_000_000).default(0),
    defaultQty: z.number().int().min(1).max(1000).default(1),
    showInPlanner: z.boolean().default(true),
    includeInPrice: z.boolean().default(true),
    requirements: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  })
  .strict();

export const CreateInternalServiceSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(500).optional().nullable(),
    defaultMinutes: z.number().int().min(5).max(10_000).default(60),
    showInPlanner: z.boolean().default(true),
    includeInPrice: z.boolean().default(false),
    requirements: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  })
  .strict();

export const CreateTaskTypeSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#E5412D'),
    description: z.string().trim().max(240).optional().nullable(),
  })
  .strict();

export const CreateTaskSchema = z
  .object({
    title: z.string().trim().min(2).max(180),
    description: z.string().trim().max(1000).optional().nullable(),
    priority: z.enum(TASK_PRIORITIES).default('medium'),
    taskTypeId: z.string().trim().max(120).optional().nullable(),
    assigneeStaffId: z.string().trim().max(120).optional().nullable(),
    assigneeEmail: z.string().trim().max(160).optional().nullable(),
    dueDate: z.string().datetime().optional().nullable(),
    isRecurring: z.boolean().default(false),
    recurrencePattern: z.enum(RECURRENCE_PATTERNS).optional().nullable(),
    relatedDocumentType: z.string().trim().max(40).optional().nullable(),
    relatedDocumentId: z.string().trim().max(120).optional().nullable(),
    estimatedMinutes: z.number().int().min(0).max(10_000).default(0),
  })
  .strict();

export const UpdateTaskStatusSchema = z
  .object({
    id: z.string().min(1),
    status: z.enum(TASK_STATUSES),
  })
  .strict();

export const CreateStaffTeamSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#050609'),
    description: z.string().trim().max(240).optional().nullable(),
    leaderId: z.string().trim().max(120).optional().nullable(),
  })
  .strict();

export const CreateHourTypeSchema = z
  .object({
    systemKey: z.string().trim().min(2).max(32).default('CUSTOM'),
    name: z.string().trim().min(2).max(80),
    payrollCode: z.string().trim().max(24).optional().nullable(),
    multiplierBps: z.number().int().min(0).max(50_000).default(10000),
    countsAsWorked: z.boolean().default(true),
    requiresApproval: z.boolean().default(true),
    hasBalance: z.boolean().default(false),
    blocksAvailability: z.boolean().default(false),
  })
  .strict();

export const UpsertLeaveBalanceSchema = z
  .object({
    staffId: z.string().min(1),
    year: z.number().int().min(2020).max(2100),
    leaveType: z.string().trim().min(2).max(40).default('VACACIONES'),
    entitledHours: z.number().int().min(0).max(2000),
    usedHours: z.number().int().min(0).max(2000).default(0),
    pendingHours: z.number().int().min(0).max(2000).default(0),
  })
  .strict();

export const UpdateStaffExtendedSchema = z
  .object({
    id: z.string().min(1),
    staffType: z.enum(['employee', 'freelancer', 'contractor']).optional(),
    hasDrivingLicense: z.boolean().optional(),
    showInPlanner: z.boolean().optional(),
    externalRef: z.string().trim().max(80).optional().nullable(),
    teamId: z.string().trim().max(120).optional().nullable(),
  })
  .strict();

export const CreateContactSchema = z
  .object({
    contactType: z.enum(CONTACT_TYPES).default('company'),
    name: z.string().trim().min(2).max(160),
    commercialName: z.string().trim().max(160).optional().nullable(),
    nif: z.string().trim().max(32).optional().nullable(),
    roles: z.array(z.enum(CONTACT_ROLES)).min(1).max(8).default(['client']),
    status: z.enum(CONTACT_STATUSES).default('active'),
    billingEmail: z.string().trim().email().optional().nullable(),
    phone: z.string().trim().max(40).optional().nullable(),
    website: z.string().trim().max(240).optional().nullable(),
    discountBps: z.number().int().min(0).max(10_000).default(0),
    preferredLanguage: z.string().trim().min(2).max(8).default('es'),
    currency: z.string().trim().min(3).max(8).default('EUR'),
    paymentMethod: z.string().trim().max(60).optional().nullable(),
    expirationDays: z.number().int().min(0).max(365).default(30),
    subscribedToMarketing: z.boolean().default(false),
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .strict();

export const AddRelatedContactSchema = z
  .object({
    contactId: z.string().min(1),
    fullName: z.string().trim().min(2).max(140),
    position: z.string().trim().max(100).optional().nullable(),
    email: z.string().trim().email().optional().nullable(),
    phone: z.string().trim().max(40).optional().nullable(),
    isPrimary: z.boolean().default(false),
  })
  .strict();

export const CreateOpportunitySchema = z
  .object({
    title: z.string().trim().min(2).max(180),
    description: z.string().trim().max(1000).optional().nullable(),
    contactId: z.string().trim().max(120).optional().nullable(),
    contactName: z.string().trim().max(160).optional().nullable(),
    pipelineId: z.string().trim().max(120).optional().nullable(),
    stageId: z.string().trim().max(120).optional().nullable(),
    amountCents: z.number().int().min(0).max(500_000_000).default(0),
    probabilityPct: z.number().int().min(0).max(100).optional(),
    expectedCloseDate: z.string().datetime().optional().nullable(),
    source: z.enum(OPPORTUNITY_SOURCES).default('inbound'),
    ownerEmail: z.string().trim().max(160).optional().nullable(),
  })
  .strict();

export const MoveOpportunityStageSchema = z
  .object({
    id: z.string().min(1),
    stageId: z.string().min(1),
    lostReason: z.string().trim().max(240).optional().nullable(),
  })
  .strict();

export const AssignPlannerResourceSchema = z
  .object({
    staffId: z.string().min(1),
    eventId: z.string().trim().min(2).max(120),
    orderId: z.string().trim().max(120).optional().nullable(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    roleInEvent: z.string().trim().min(2).max(100),
    isProjectLeader: z.boolean().default(false),
    plannedMinutes: z.number().int().min(0).max(100_000).default(480),
    travelMode: z.string().trim().max(40).optional().nullable(),
    travelMinutes: z.number().int().min(0).max(10_000).default(0),
    visibility: z.enum(['draft', 'published']).default('draft'),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

// =========================================================================
// 1. SERVICIOS EXTERNOS E INTERNOS
// =========================================================================

export async function listServicesOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [services, internalServices] = await Promise.all([
    prisma.rentalService.findMany({ where: scopeByTenant(tid), orderBy: { name: 'asc' } }),
    prisma.internalService.findMany({ where: scopeByTenant(tid), orderBy: { name: 'asc' } }),
  ]);
  return { tenantId: tid, services, internalServices };
}

export async function createRentalService(
  input: z.infer<typeof CreateRentalServiceSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalService.create({
    data: {
      tenantId: tid,
      name: input.name,
      code: input.code ?? null,
      category: input.category,
      description: input.description ?? null,
      unitPriceCents: input.unitPriceCents,
      internalCostCents: input.internalCostCents,
      defaultQty: input.defaultQty,
      showInPlanner: input.showInPlanner,
      includeInPrice: input.includeInPrice,
      requirementsJson: input.requirements ?? [],
    },
  });
}

export async function createInternalService(
  input: z.infer<typeof CreateInternalServiceSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.internalService.create({
    data: {
      tenantId: tid,
      name: input.name,
      description: input.description ?? null,
      defaultMinutes: input.defaultMinutes,
      showInPlanner: input.showInPlanner,
      includeInPrice: input.includeInPrice,
      requirementsJson: input.requirements ?? [],
    },
  });
}

// =========================================================================
// 2. TAREAS, TIPOS Y RECURRENCIA
// =========================================================================

export async function ensureDefaultTaskTypes(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const count = await prisma.rentalTaskType.count({ where: scopeByTenant(tid) });
  if (count === 0) {
    await prisma.rentalTaskType.createMany({
      data: [
        { tenantId: tid, name: 'Comercial', color: '#E5412D', description: 'Seguimiento y cierres', isDefault: true },
        { tenantId: tid, name: 'Almacén', color: '#050609', description: 'Preparación y retorno', isDefault: false },
        { tenantId: tid, name: 'Mantenimiento', color: '#B45309', description: 'Revisiones e ITV', isDefault: false },
        { tenantId: tid, name: 'Administración', color: '#52565E', description: 'Facturas y cobros', isDefault: false },
      ],
      skipDuplicates: true,
    });
  }
  return prisma.rentalTaskType.findMany({ where: scopeByTenant(tid), orderBy: { name: 'asc' } });
}

export async function listTasksOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [taskTypes, tasks] = await Promise.all([
    ensureDefaultTaskTypes(tid),
    prisma.rentalTask.findMany({
      where: scopeByTenant(tid),
      include: { taskType: { select: { name: true, color: true } } },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      take: 250,
    }),
  ]);
  const nowMs = Date.now();
  const mapped = tasks.map((t) => ({
    ...t,
    dueDate: t.dueDate?.toISOString() ?? null,
    completedAt: t.completedAt?.toISOString() ?? null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    isOverdue: Boolean(t.dueDate && t.dueDate.getTime() < nowMs && t.status !== 'done' && t.status !== 'cancelled'),
  }));
  return {
    tenantId: tid,
    taskTypes,
    tasks: mapped,
    overdueCount: mapped.filter((t) => t.isOverdue).length,
  };
}

export async function createTaskType(input: z.infer<typeof CreateTaskTypeSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalTaskType.create({
    data: { tenantId: tid, name: input.name, color: input.color, description: input.description ?? null },
  });
}

export async function createTask(input: z.infer<typeof CreateTaskSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalTask.create({
    data: {
      tenantId: tid,
      title: input.title,
      description: input.description ?? null,
      priority: input.priority,
      taskTypeId: input.taskTypeId ?? null,
      assigneeStaffId: input.assigneeStaffId ?? null,
      assigneeEmail: input.assigneeEmail ?? null,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      isRecurring: input.isRecurring,
      recurrencePattern: input.isRecurring ? (input.recurrencePattern ?? 'weekly') : null,
      relatedDocumentType: input.relatedDocumentType ?? null,
      relatedDocumentId: input.relatedDocumentId ?? null,
      estimatedMinutes: input.estimatedMinutes,
    },
  });
}

export async function updateTaskStatus(
  input: z.infer<typeof UpdateTaskStatusSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.rentalTask.findUnique({ where: { id: input.id } });
    if (!existing) throw new PlannerCrmDomainError('TASK_NOT_FOUND', 'Tarea no encontrada.', 404);
    assertSameTenant(existing.tenantId, tid);

    const updated = await tx.rentalTask.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        completedAt: input.status === 'done' ? new Date() : null,
      },
    });

    let nextSpawnedId: string | null = null;
    if (input.status === 'done' && existing.isRecurring && existing.status !== 'done') {
      const base = existing.dueDate ?? new Date();
      const nextDue = computeNextRecurrenceDate(base, existing.recurrencePattern ?? 'weekly');
      const next = await tx.rentalTask.create({
        data: {
          tenantId: tid,
          title: existing.title,
          description: existing.description,
          priority: existing.priority,
          taskTypeId: existing.taskTypeId,
          assigneeStaffId: existing.assigneeStaffId,
          assigneeEmail: existing.assigneeEmail,
          dueDate: nextDue,
          isRecurring: true,
          recurrencePattern: existing.recurrencePattern ?? 'weekly',
          parentTaskId: existing.parentTaskId ?? existing.id,
          relatedDocumentType: existing.relatedDocumentType,
          relatedDocumentId: existing.relatedDocumentId,
          estimatedMinutes: existing.estimatedMinutes,
        },
      });
      nextSpawnedId = next.id;
    }

    return { task: updated, nextSpawnedId };
  });
}

// =========================================================================
// 3. STAFF EXTENDIDO (TEAMS, HOUR TYPES, LEAVE BALANCES, PLANNER GANTT)
// =========================================================================

export async function ensureDefaultHourTypes(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const count = await prisma.hourType.count({ where: scopeByTenant(tid) });
  if (count === 0) {
    await prisma.hourType.createMany({
      data: DEFAULT_HOUR_TYPES.map((ht) => ({ ...ht, tenantId: tid })),
      skipDuplicates: true,
    });
  }
  return prisma.hourType.findMany({ where: scopeByTenant(tid), orderBy: { name: 'asc' } });
}

export async function createStaffTeam(input: z.infer<typeof CreateStaffTeamSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.staffTeam.create({
    data: {
      tenantId: tid,
      name: input.name,
      color: input.color,
      description: input.description ?? null,
      leaderId: input.leaderId ?? null,
    },
  });
}

export async function createHourType(input: z.infer<typeof CreateHourTypeSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.hourType.create({
    data: { ...input, tenantId: tid, payrollCode: input.payrollCode ?? null },
  });
}

export async function upsertLeaveBalance(input: z.infer<typeof UpsertLeaveBalanceSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const staff = await prisma.staffMember.findUnique({ where: { id: input.staffId } });
  if (!staff) throw new PlannerCrmDomainError('STAFF_NOT_FOUND', 'Miembro no encontrado.', 404);
  assertSameTenant(staff.tenantId, tid);
  const balanceHours = Math.max(0, input.entitledHours - input.usedHours - input.pendingHours);
  return prisma.leaveBalance.upsert({
    where: {
      tenantId_staffId_year_leaveType: {
        tenantId: tid,
        staffId: staff.id,
        year: input.year,
        leaveType: input.leaveType,
      },
    },
    create: {
      tenantId: tid,
      staffId: staff.id,
      year: input.year,
      leaveType: input.leaveType,
      entitledHours: input.entitledHours,
      usedHours: input.usedHours,
      pendingHours: input.pendingHours,
      balanceHours,
    },
    update: {
      entitledHours: input.entitledHours,
      usedHours: input.usedHours,
      pendingHours: input.pendingHours,
      balanceHours,
    },
  });
}

export async function updateStaffMemberExtended(
  input: z.infer<typeof UpdateStaffExtendedSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const staff = await prisma.staffMember.findUnique({ where: { id: input.id } });
  if (!staff) throw new PlannerCrmDomainError('STAFF_NOT_FOUND', 'Miembro no encontrado.', 404);
  assertSameTenant(staff.tenantId, tid);
  if (input.teamId) {
    const team = await prisma.staffTeam.findUnique({ where: { id: input.teamId } });
    if (!team) throw new PlannerCrmDomainError('TEAM_NOT_FOUND', 'Equipo no encontrado.', 404);
    assertSameTenant(team.tenantId, tid);
  }
  return prisma.staffMember.update({
    where: { id: staff.id },
    data: {
      ...(input.staffType !== undefined ? { staffType: input.staffType } : {}),
      ...(input.hasDrivingLicense !== undefined ? { hasDrivingLicense: input.hasDrivingLicense } : {}),
      ...(input.showInPlanner !== undefined ? { showInPlanner: input.showInPlanner } : {}),
      ...(input.externalRef !== undefined ? { externalRef: input.externalRef } : {}),
      ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
    },
  });
}

export async function assignPlannerResource(
  input: z.infer<typeof AssignPlannerResourceSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const staff = await prisma.staffMember.findUnique({ where: { id: input.staffId } });
  if (!staff) throw new PlannerCrmDomainError('STAFF_NOT_FOUND', 'Miembro no encontrado.', 404);
  assertSameTenant(staff.tenantId, tid);
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (endsAt <= startsAt) {
    throw new PlannerCrmDomainError('INVALID_WINDOW', 'La fecha fin debe ser posterior a la fecha inicio.', 400);
  }
  return prisma.staffAssignment.create({
    data: {
      tenantId: tid,
      staffId: staff.id,
      eventId: input.eventId,
      orderId: input.orderId ?? null,
      startsAt,
      endsAt,
      roleInEvent: input.roleInEvent,
      status: 'ASSIGNED',
      isProjectLeader: input.isProjectLeader,
      plannedMinutes: input.plannedMinutes,
      travelMode: input.travelMode ?? null,
      travelMinutes: input.travelMinutes,
      visibility: input.visibility,
      notes: input.notes ?? null,
    },
  });
}

export async function publishUnsentAssignments(tenantId: string, assignmentIds?: string[]) {
  const tid = assertTenantId(tenantId);
  const res = await prisma.staffAssignment.updateMany({
    where: scopeByTenant(tid, {
      visibility: 'draft',
      ...(assignmentIds && assignmentIds.length > 0 ? { id: { in: assignmentIds } } : {}),
    }),
    data: { visibility: 'published' },
  });
  return { publishedCount: res.count };
}

export async function getPlannerGanttOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [staff, vehicles, assignments, teams, hourTypes, leaveBalances, services] = await Promise.all([
    prisma.staffMember.findMany({ where: scopeByTenant(tid, { isActive: true, showInPlanner: true }), orderBy: { fullName: 'asc' } }),
    prisma.fleetUnit.findMany({ where: scopeByTenant(tid, { showInPlanner: true }), orderBy: { name: 'asc' } }),
    prisma.staffAssignment.findMany({
      where: scopeByTenant(tid, { status: { not: 'CANCELLED' } }),
      include: { staff: { select: { fullName: true, specialty: true } } },
      orderBy: { startsAt: 'asc' },
      take: 300,
    }),
    prisma.staffTeam.findMany({ where: scopeByTenant(tid), orderBy: { name: 'asc' } }),
    ensureDefaultHourTypes(tid),
    prisma.leaveBalance.findMany({ where: scopeByTenant(tid), orderBy: { year: 'desc' }, take: 200 }),
    prisma.rentalService.findMany({ where: scopeByTenant(tid, { showInPlanner: true, isActive: true }), orderBy: { name: 'asc' } }),
  ]);

  const unsentPlan = assignments.filter((a) => a.visibility === 'draft');
  const openOffers = assignments.filter((a) => a.status === 'ASSIGNED');
  const plannedMinutesTotal = assignments.reduce((s, a) => s + (a.plannedMinutes || Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / 60_000)), 0);
  const capacity = computeMonthlyCapacitySummary(staff.length, plannedMinutesTotal);

  const ganttRows = [
    {
      id: 'summary-crew',
      rowKind: 'summary' as const,
      group: 'crew' as const,
      label: `Equipo técnico (${staff.length})`,
      blocks: assignments.map((a) => ({
        id: a.id,
        label: `${a.staff.fullName} · ${a.roleInEvent}`,
        startsAt: a.startsAt.toISOString(),
        endsAt: a.endsAt.toISOString(),
        visibility: a.visibility,
        status: a.status,
      })),
    },
    ...staff.map((m) => ({
      id: m.id,
      rowKind: 'detail' as const,
      group: 'crew' as const,
      label: m.fullName,
      subtitle: m.specialty,
      blocks: assignments
        .filter((a) => a.staffId === m.id)
        .map((a) => ({
          id: a.id,
          label: `${a.eventId} · ${a.roleInEvent}`,
          startsAt: a.startsAt.toISOString(),
          endsAt: a.endsAt.toISOString(),
          visibility: a.visibility,
          status: a.status,
        })),
    })),
    {
      id: 'summary-fleet',
      rowKind: 'summary' as const,
      group: 'fleet' as const,
      label: `Flota disponible (${vehicles.length})`,
      blocks: [],
    },
    ...vehicles.map((v) => ({
      id: v.id,
      rowKind: 'detail' as const,
      group: 'fleet' as const,
      label: v.name ?? v.unitCode ?? 'Vehículo',
      subtitle: v.registrationNumber ?? v.status,
      blocks: [],
    })),
  ];

  return {
    tenantId: tid,
    staff,
    vehicles: vehicles.map((v) => ({ id: v.id, name: v.name ?? v.unitCode ?? 'Vehículo', registrationNumber: v.registrationNumber, status: v.status })),
    teams,
    hourTypes,
    leaveBalances,
    services,
    assignments: assignments.map((a) => ({
      ...a,
      startsAt: a.startsAt.toISOString(),
      endsAt: a.endsAt.toISOString(),
    })),
    unsentPlanCount: unsentPlan.length,
    openOffersCount: openOffers.length,
    capacity,
    ganttRows,
  };
}

// =========================================================================
// 4. CRM MULTI-TENANT (CONTACTOS, PIPELINES, OPORTUNIDADES KANBAN)
// =========================================================================

export async function listContactsOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const contacts = await prisma.rentalContact.findMany({
    where: scopeByTenant(tid),
    include: { relatedContacts: true },
    orderBy: { name: 'asc' },
    take: 300,
  });
  return {
    tenantId: tid,
    contacts: contacts.map((c) => ({
      ...c,
      roles: Array.isArray(c.rolesJson) ? (c.rolesJson as string[]) : ['client'],
      emails: Array.isArray(c.emailsJson) ? (c.emailsJson as string[]) : [],
      phones: Array.isArray(c.phoneNumbersJson) ? (c.phoneNumbersJson as string[]) : [],
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })),
  };
}

export async function createContact(input: z.infer<typeof CreateContactSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalContact.create({
    data: {
      tenantId: tid,
      contactType: input.contactType,
      name: input.name,
      commercialName: input.commercialName ?? null,
      nif: input.nif ?? null,
      rolesJson: input.roles,
      status: input.status,
      billingEmail: input.billingEmail ?? null,
      emailsJson: input.billingEmail ? [input.billingEmail] : [],
      phoneNumbersJson: input.phone ? [input.phone] : [],
      website: input.website ?? null,
      discountBps: input.discountBps,
      preferredLanguage: input.preferredLanguage,
      currency: input.currency,
      paymentMethod: input.paymentMethod ?? null,
      expirationDays: input.expirationDays,
      subscribedToMarketing: input.subscribedToMarketing,
      notes: input.notes ?? null,
    },
  });
}

export async function addRelatedContact(
  input: z.infer<typeof AddRelatedContactSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const contact = await prisma.rentalContact.findUnique({ where: { id: input.contactId } });
  if (!contact) throw new PlannerCrmDomainError('CONTACT_NOT_FOUND', 'Contacto no encontrado.', 404);
  assertSameTenant(contact.tenantId, tid);
  return prisma.rentalRelatedContact.create({
    data: {
      tenantId: tid,
      contactId: contact.id,
      fullName: input.fullName,
      position: input.position ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      isPrimary: input.isPrimary,
    },
  });
}

export async function ensureDefaultCrmPipeline(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.crmPipeline.findFirst({
    where: scopeByTenant(tid, { isDefault: true }),
    include: { stages: { orderBy: { position: 'asc' } } },
  });
  if (existing && existing.stages.length > 0) return existing;

  return prisma.$transaction(async (tx) => {
    const pipeline =
      existing ??
      (await tx.crmPipeline.create({
        data: {
          tenantId: tid,
          name: 'Pipeline Comercial Principal',
          description: 'Embudo estándar de alquileres y producciones',
          currency: 'EUR',
          isDefault: true,
        },
      }));
    const stageCount = await tx.crmStage.count({ where: { pipelineId: pipeline.id } });
    if (stageCount === 0) {
      await tx.crmStage.createMany({
        data: DEFAULT_CRM_STAGES.map((st) => ({ ...st, tenantId: tid, pipelineId: pipeline.id })),
      });
    }
    return tx.crmPipeline.findUniqueOrThrow({
      where: { id: pipeline.id },
      include: { stages: { orderBy: { position: 'asc' } } },
    });
  });
}

export async function getCrmOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  await ensureDefaultCrmPipeline(tid);
  const [pipelines, opportunities, contacts] = await Promise.all([
    prisma.crmPipeline.findMany({
      where: scopeByTenant(tid),
      include: { stages: { orderBy: { position: 'asc' } } },
      orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }],
    }),
    prisma.crmOpportunity.findMany({
      where: scopeByTenant(tid),
      include: { stage: { select: { name: true, color: true, probabilityPct: true } } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
    prisma.rentalContact.findMany({
      where: scopeByTenant(tid, { status: 'active' }),
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
      take: 200,
    }),
  ]);

  const totalPipelineCents = opportunities.filter((o) => o.status === 'open').reduce((s, o) => s + o.amountCents, 0);
  const totalWeightedCents = opportunities.filter((o) => o.status === 'open').reduce((s, o) => s + o.weightedAmountCents, 0);
  const wonCents = opportunities.filter((o) => o.status === 'won').reduce((s, o) => s + o.amountCents, 0);

  return {
    tenantId: tid,
    pipelines,
    contacts,
    opportunities: opportunities.map((o) => ({
      ...o,
      expectedCloseDate: o.expectedCloseDate?.toISOString() ?? null,
      closedAt: o.closedAt?.toISOString() ?? null,
      stageEnteredAt: o.stageEnteredAt.toISOString(),
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
    })),
    summary: {
      openCount: opportunities.filter((o) => o.status === 'open').length,
      wonCount: opportunities.filter((o) => o.status === 'won').length,
      totalPipelineCents,
      totalWeightedCents,
      wonCents,
    },
  };
}

export async function createOpportunity(
  input: z.infer<typeof CreateOpportunitySchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const defaultPipe = await ensureDefaultCrmPipeline(tid);
  const pipelineId = input.pipelineId || defaultPipe.id;
  const pipe = await prisma.crmPipeline.findUnique({
    where: { id: pipelineId },
    include: { stages: { orderBy: { position: 'asc' } } },
  });
  if (!pipe) throw new PlannerCrmDomainError('PIPELINE_NOT_FOUND', 'Pipeline no encontrado.', 404);
  assertSameTenant(pipe.tenantId, tid);

  const stage = input.stageId
    ? pipe.stages.find((s) => s.id === input.stageId)
    : pipe.stages[0];
  if (!stage) throw new PlannerCrmDomainError('STAGE_NOT_FOUND', 'Etapa no encontrada.', 404);

  if (input.contactId) {
    const contact = await prisma.rentalContact.findUnique({ where: { id: input.contactId } });
    if (!contact) throw new PlannerCrmDomainError('CONTACT_NOT_FOUND', 'Contacto no encontrado.', 404);
    assertSameTenant(contact.tenantId, tid);
  }

  const effectiveProbabilityPct = input.probabilityPct ?? stage.probabilityPct;
  const weightedAmountCents = computeWeightedOpportunityCents(input.amountCents, effectiveProbabilityPct);
  const nowIso = new Date().toISOString();

  return prisma.crmOpportunity.create({
    data: {
      tenantId: tid,
      identifier: genCode('OPP'),
      title: input.title,
      description: input.description ?? null,
      status: stage.isWonStage ? 'won' : stage.isLostStage ? 'lost' : 'open',
      contactId: input.contactId ?? null,
      contactName: input.contactName ?? null,
      pipelineId: pipe.id,
      stageId: stage.id,
      amountCents: input.amountCents,
      effectiveProbabilityPct,
      weightedAmountCents,
      daysInStage: 0,
      expectedCloseDate: input.expectedCloseDate ? new Date(input.expectedCloseDate) : null,
      source: input.source,
      ownerEmail: input.ownerEmail ?? null,
      stageHistoryJson: [{ stageId: stage.id, stageName: stage.name, enteredAt: nowIso }],
    },
  });
}

export async function moveOpportunityStage(
  input: z.infer<typeof MoveOpportunityStageSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(async (tx) => {
    const opp = await tx.crmOpportunity.findUnique({ where: { id: input.id } });
    if (!opp) throw new PlannerCrmDomainError('OPPORTUNITY_NOT_FOUND', 'Oportunidad no encontrada.', 404);
    assertSameTenant(opp.tenantId, tid);

    const stage = await tx.crmStage.findUnique({ where: { id: input.stageId } });
    if (!stage) throw new PlannerCrmDomainError('STAGE_NOT_FOUND', 'Etapa no encontrada.', 404);
    assertSameTenant(stage.tenantId, tid);

    const history = Array.isArray(opp.stageHistoryJson) ? [...(opp.stageHistoryJson as Array<Record<string, unknown>>)] : [];
    history.push({
      stageId: stage.id,
      stageName: stage.name,
      fromStageId: opp.stageId,
      enteredAt: new Date().toISOString(),
    });

    const weightedAmountCents = computeWeightedOpportunityCents(opp.amountCents, stage.probabilityPct);
    const nextStatus = stage.isWonStage ? 'won' : stage.isLostStage ? 'lost' : 'open';

    return tx.crmOpportunity.update({
      where: { id: opp.id },
      data: {
        stageId: stage.id,
        pipelineId: stage.pipelineId,
        status: nextStatus,
        effectiveProbabilityPct: stage.probabilityPct,
        weightedAmountCents,
        daysInStage: 0,
        stageEnteredAt: new Date(),
        closedAt: nextStatus === 'open' ? null : new Date(),
        lostReason: nextStatus === 'lost' ? (input.lostReason ?? null) : null,
        stageHistoryJson: history as unknown as object,
      },
    });
  });
}
