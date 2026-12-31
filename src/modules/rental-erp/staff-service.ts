import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  CrossTenantError,
  assertSameTenant,
  assertTenantId,
  scopeByTenant,
} from '@/modules/rental-erp/tenant-context';

export const STAFF_ROLE_TYPES = ['STAFF_PLANTILLA', 'FREELANCE_TECNICO'] as const;
export const ASSIGNMENT_STATUSES = ['ASSIGNED', 'CONFIRMED', 'ACCEPTED', 'COMPLETED', 'CANCELLED'] as const;
export const HOUR_TYPES = ['NORMAL', 'EXTRA', 'NOCTURNA', 'FESTIVO'] as const;
export const TIME_APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'MODIFIED'] as const;
export const LEAVE_TYPES = ['VACACIONES', 'BAJA_MEDICA', 'ASUNTOS_PROPIOS', 'FORMACION', 'OTRO'] as const;
export const LEAVE_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;

export const PERMISSION_SCOPES = [
  'operations',
  'resources',
  'sales',
  'purchasing',
  'treasury',
  'incidents',
  'admin',
] as const;

export type PermissionScope = (typeof PERMISSION_SCOPES)[number];
export type PermissionLevel = 'NONE' | 'READ' | 'WRITE' | 'FULL';
export type RoleScopeMap = Record<PermissionScope, PermissionLevel>;

const LEVEL_RANK: Record<PermissionLevel, number> = {
  NONE: 0,
  READ: 1,
  WRITE: 2,
  FULL: 3,
};

const HOUR_MULTIPLIER_PCT: Record<(typeof HOUR_TYPES)[number], number> = {
  NORMAL: 100,
  EXTRA: 125,
  NOCTURNA: 130,
  FESTIVO: 150,
};

export interface CanonicalRolePresetDef {
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly scopes: RoleScopeMap;
}

export const CANONICAL_ROLE_PRESETS: readonly CanonicalRolePresetDef[] = [
  {
    code: 'PROPIETARIO',
    name: 'Propietario',
    description: 'Acceso total a operaciones, finanzas, personal y administración.',
    scopes: {
      operations: 'FULL',
      resources: 'FULL',
      sales: 'FULL',
      purchasing: 'FULL',
      treasury: 'FULL',
      incidents: 'FULL',
      admin: 'FULL',
    },
  },
  {
    code: 'USUARIO_AVANZADO',
    name: 'Usuario avanzado',
    description: 'Gestión completa de operativa, inventario, compras e incidencias.',
    scopes: {
      operations: 'FULL',
      resources: 'FULL',
      sales: 'WRITE',
      purchasing: 'WRITE',
      treasury: 'READ',
      incidents: 'FULL',
      admin: 'READ',
    },
  },
  {
    code: 'USUARIO_LECTURA',
    name: 'Usuario de lectura',
    description: 'Consulta sin edición en módulos operativos y de catálogo.',
    scopes: {
      operations: 'READ',
      resources: 'READ',
      sales: 'READ',
      purchasing: 'READ',
      treasury: 'NONE',
      incidents: 'READ',
      admin: 'NONE',
    },
  },
  {
    code: 'TECNICO_ALMACEN',
    name: 'Técnico de almacén',
    description: 'Preparación, albaranes, stock QR, flota e incidencias técnicas.',
    scopes: {
      operations: 'WRITE',
      resources: 'WRITE',
      sales: 'NONE',
      purchasing: 'READ',
      treasury: 'NONE',
      incidents: 'WRITE',
      admin: 'NONE',
    },
  },
  {
    code: 'COMERCIAL',
    name: 'Comercial',
    description: 'Gestión de clientes, presupuestos, disponibilidad y ventas.',
    scopes: {
      operations: 'READ',
      resources: 'READ',
      sales: 'WRITE',
      purchasing: 'NONE',
      treasury: 'NONE',
      incidents: 'READ',
      admin: 'NONE',
    },
  },
  {
    code: 'DIRECTOR_COMERCIAL',
    name: 'Director comercial',
    description: 'Supervisión comercial completa, compras de subalquiler y lectura de tesorería.',
    scopes: {
      operations: 'WRITE',
      resources: 'READ',
      sales: 'FULL',
      purchasing: 'WRITE',
      treasury: 'READ',
      incidents: 'READ',
      admin: 'NONE',
    },
  },
];

// --- FUNCIONES PURAS (sin IO, dinero en céntimos enteros) ---

export function hasScopePermission(
  scopes: Partial<RoleScopeMap> | null | undefined,
  scope: PermissionScope,
  requiredLevel: PermissionLevel,
): boolean {
  if (!scopes) return false;
  const current = scopes[scope] ?? 'NONE';
  return (LEVEL_RANK[current] ?? 0) >= (LEVEL_RANK[requiredLevel] ?? 0);
}

export function computeTimeRegistrationCostCents(input: {
  totalMinutes: number;
  hourlyCostCents: number;
  hourType: (typeof HOUR_TYPES)[number];
}): number {
  const safeMinutes = Math.max(0, Math.round(input.totalMinutes));
  const safeHourly = Math.max(0, Math.round(input.hourlyCostCents));
  const multPct = HOUR_MULTIPLIER_PCT[input.hourType] ?? 100;
  return Math.round((safeMinutes * safeHourly * multPct) / (60 * 100));
}

export interface ScheduleInterval {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: string;
  eventId?: string;
}

export function detectStaffScheduleConflicts(
  existing: readonly ScheduleInterval[],
  candidateStart: Date,
  candidateEnd: Date,
  ignoreId?: string,
): ScheduleInterval[] {
  const cStart = candidateStart.getTime();
  const cEnd = candidateEnd.getTime();
  return existing.filter((item) => {
    if (ignoreId && item.id === ignoreId) return false;
    if (item.status === 'CANCELLED' || item.status === 'REJECTED') return false;
    return item.startsAt.getTime() < cEnd && item.endsAt.getTime() > cStart;
  });
}

// --- SCHEMAS ZOD STRICT ---

export const CreateStaffMemberSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    roleType: z.enum(STAFF_ROLE_TYPES).default('STAFF_PLANTILLA'),
    specialty: z.string().trim().min(2).max(80),
    hourlyCostCents: z.number().int().min(0).max(100_000_00),
    dailyRateCents: z.number().int().min(0).max(100_000_00).default(0),
    phone: z.string().trim().max(40).optional().nullable(),
    isActive: z.boolean().default(true),
  })
  .strict();

export const UpdateStaffMemberSchema = z
  .object({
    id: z.string().trim().min(1),
    fullName: z.string().trim().min(2).max(120).optional(),
    roleType: z.enum(STAFF_ROLE_TYPES).optional(),
    specialty: z.string().trim().min(2).max(80).optional(),
    hourlyCostCents: z.number().int().min(0).max(100_000_00).optional(),
    dailyRateCents: z.number().int().min(0).max(100_000_00).optional(),
    phone: z.string().trim().max(40).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const CreateStaffAssignmentSchema = z
  .object({
    staffId: z.string().trim().min(1),
    eventId: z.string().trim().min(1).max(120),
    waybillId: z.string().trim().max(120).optional().nullable(),
    startsAt: z.string().datetime({ offset: true }).or(z.string().min(10)),
    endsAt: z.string().datetime({ offset: true }).or(z.string().min(10)),
    roleInEvent: z.string().trim().min(2).max(80),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const UpdateStaffAssignmentStatusSchema = z
  .object({
    id: z.string().trim().min(1),
    status: z.enum(ASSIGNMENT_STATUSES),
  })
  .strict();

export const CreateTimeRegistrationSchema = z
  .object({
    staffId: z.string().trim().min(1),
    assignmentId: z.string().trim().max(120).optional().nullable(),
    clockInAt: z.string().min(10),
    clockOutAt: z.string().min(10),
    hourType: z.enum(HOUR_TYPES).default('NORMAL'),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const UpdateTimeRegistrationApprovalSchema = z
  .object({
    id: z.string().trim().min(1),
    approvalStatus: z.enum(TIME_APPROVAL_STATUSES),
    totalMinutes: z.number().int().min(1).max(1440).optional(),
    hourType: z.enum(HOUR_TYPES).optional(),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const CreateLeaveRequestSchema = z
  .object({
    staffId: z.string().trim().min(1),
    type: z.enum(LEAVE_TYPES).default('VACACIONES'),
    startsAt: z.string().min(10),
    endsAt: z.string().min(10),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const UpdateLeaveRequestStatusSchema = z
  .object({
    id: z.string().trim().min(1),
    status: z.enum(LEAVE_STATUSES),
  })
  .strict();

export const UpsertMemberRolePresetSchema = z
  .object({
    memberId: z.string().trim().min(1),
    presetCode: z.string().trim().min(2).max(60),
    customScopes: z
      .record(z.enum(PERMISSION_SCOPES), z.enum(['NONE', 'READ', 'WRITE', 'FULL']))
      .optional(),
  })
  .strict();

// --- ERRORES DE DOMINIO ---

export class StaffDomainError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 409) {
    super(message);
    this.name = 'StaffDomainError';
    this.code = code;
    this.status = status;
  }
}

function parseDateStrict(raw: string, field: string): Date {
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) {
    throw new StaffDomainError('INVALID_DATE', `Fecha inválida en ${field}.`, 400);
  }
  return dt;
}

// --- SERVICIOS MULTI-TENANT ---

export async function ensureCanonicalRolePresets(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.rentalRolePreset.findMany({
    where: scopeByTenant(tid),
    select: { code: true },
  });
  const have = new Set(existing.map((p) => p.code));
  const missing = CANONICAL_ROLE_PRESETS.filter((p) => !have.has(p.code));
  if (missing.length > 0) {
    await prisma.rentalRolePreset.createMany({
      data: missing.map((p) => ({
        tenantId: tid,
        code: p.code,
        name: p.name,
        description: p.description,
        scopesJson: p.scopes,
        isSystem: true,
      })),
      skipDuplicates: true,
    });
  }
  return prisma.rentalRolePreset.findMany({
    where: scopeByTenant(tid),
    orderBy: { name: 'asc' },
  });
}

export async function getStaffOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [staff, assignments, timeRegistrations, leaveRequests, rolePresets, members] =
    await Promise.all([
      prisma.staffMember.findMany({
        where: scopeByTenant(tid),
        orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }],
      }),
      prisma.staffAssignment.findMany({
        where: scopeByTenant(tid),
        include: { staff: { select: { id: true, fullName: true, roleType: true, specialty: true } } },
        orderBy: { startsAt: 'asc' },
        take: 200,
      }),
      prisma.timeRegistration.findMany({
        where: scopeByTenant(tid),
        include: { staff: { select: { id: true, fullName: true, roleType: true, hourlyCostCents: true } } },
        orderBy: { clockInAt: 'desc' },
        take: 200,
      }),
      prisma.leaveRequest.findMany({
        where: scopeByTenant(tid),
        include: { staff: { select: { id: true, fullName: true, roleType: true } } },
        orderBy: { startsAt: 'desc' },
        take: 150,
      }),
      ensureCanonicalRolePresets(tid),
      prisma.rentalMember.findMany({
        where: { organizationId: tid },
        orderBy: { email: 'asc' },
      }),
    ]);

  // Calcular conflictos activos por técnico
  const byStaff = new Map<string, ScheduleInterval[]>();
  for (const a of assignments) {
    if (a.status === 'CANCELLED') continue;
    const list = byStaff.get(a.staffId) ?? [];
    list.push({ id: a.id, startsAt: a.startsAt, endsAt: a.endsAt, status: a.status, eventId: a.eventId });
    byStaff.set(a.staffId, list);
  }
  const conflictIds = new Set<string>();
  for (const list of byStaff.values()) {
    for (let i = 0; i < list.length; i += 1) {
      const overlaps = detectStaffScheduleConflicts(list, list[i].startsAt, list[i].endsAt, list[i].id);
      if (overlaps.length > 0) {
        conflictIds.add(list[i].id);
      }
    }
  }

  const plantillaCount = staff.filter((s) => s.roleType === 'STAFF_PLANTILLA' && s.isActive).length;
  const freelanceCount = staff.filter((s) => s.roleType === 'FREELANCE_TECNICO' && s.isActive).length;
  const pendingHoursCount = timeRegistrations.filter((t) => t.approvalStatus === 'PENDING').length;
  const totalApprovedLaborCostCents = timeRegistrations
    .filter((t) => t.approvalStatus === 'APPROVED')
    .reduce((sum, t) => sum + t.costCents, 0);
  const pendingLeavesCount = leaveRequests.filter((l) => l.status === 'PENDING').length;

  return {
    tenantId: tid,
    staff,
    assignments: assignments.map((a) => ({
      ...a,
      startsAt: a.startsAt.toISOString(),
      endsAt: a.endsAt.toISOString(),
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      hasConflict: conflictIds.has(a.id),
    })),
    timeRegistrations: timeRegistrations.map((t) => ({
      ...t,
      clockInAt: t.clockInAt.toISOString(),
      clockOutAt: t.clockOutAt.toISOString(),
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    })),
    leaveRequests: leaveRequests.map((l) => ({
      ...l,
      startsAt: l.startsAt.toISOString(),
      endsAt: l.endsAt.toISOString(),
      createdAt: l.createdAt.toISOString(),
      updatedAt: l.updatedAt.toISOString(),
    })),
    rolePresets: rolePresets.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description,
      scopes: p.scopesJson as RoleScopeMap,
      isSystem: p.isSystem,
    })),
    members: members.map((m) => ({
      id: m.id,
      email: m.email,
      role: m.role,
      rolePreset: m.rolePreset,
      permissions: (m.permissionsJson ?? null) as Partial<RoleScopeMap> | null,
      isActive: m.isActive,
    })),
    summary: {
      totalStaff: staff.length,
      plantillaCount,
      freelanceCount,
      pendingHoursCount,
      totalApprovedLaborCostCents,
      pendingLeavesCount,
      activeConflictsCount: conflictIds.size,
    },
  };
}

export async function createStaffMember(
  input: z.infer<typeof CreateStaffMemberSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.staffMember.create({
    data: {
      tenantId: tid,
      fullName: input.fullName,
      roleType: input.roleType,
      specialty: input.specialty,
      hourlyCostCents: Math.round(input.hourlyCostCents),
      dailyRateCents: Math.round(input.dailyRateCents),
      phone: input.phone ?? null,
      isActive: input.isActive,
    },
  });
}

export async function updateStaffMember(
  input: z.infer<typeof UpdateStaffMemberSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.staffMember.findUnique({ where: { id: input.id } });
  if (!existing) {
    throw new StaffDomainError('STAFF_NOT_FOUND', 'Técnico no encontrado.', 404);
  }
  assertSameTenant(existing.tenantId, tid);
  return prisma.staffMember.update({
    where: { id: existing.id },
    data: {
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.roleType !== undefined ? { roleType: input.roleType } : {}),
      ...(input.specialty !== undefined ? { specialty: input.specialty } : {}),
      ...(input.hourlyCostCents !== undefined ? { hourlyCostCents: Math.round(input.hourlyCostCents) } : {}),
      ...(input.dailyRateCents !== undefined ? { dailyRateCents: Math.round(input.dailyRateCents) } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
}

export async function createStaffAssignment(
  input: z.infer<typeof CreateStaffAssignmentSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const startsAt = parseDateStrict(input.startsAt, 'startsAt');
  const endsAt = parseDateStrict(input.endsAt, 'endsAt');
  if (endsAt <= startsAt) {
    throw new StaffDomainError('INVALID_RANGE', 'La fecha de fin debe ser posterior a la de inicio.', 400);
  }

  return prisma.$transaction(
    async (tx) => {
      const staff = await tx.staffMember.findUnique({ where: { id: input.staffId } });
      if (!staff) {
        throw new StaffDomainError('STAFF_NOT_FOUND', 'Técnico no encontrado.', 404);
      }
      assertSameTenant(staff.tenantId, tid);

      const [existingAssignments, approvedLeaves] = await Promise.all([
        tx.staffAssignment.findMany({
          where: scopeByTenant(tid, {
            staffId: staff.id,
            status: { not: 'CANCELLED' },
          }),
          select: { id: true, startsAt: true, endsAt: true, status: true, eventId: true },
        }),
        tx.leaveRequest.findMany({
          where: scopeByTenant(tid, {
            staffId: staff.id,
            status: 'APPROVED',
          }),
          select: { id: true, startsAt: true, endsAt: true, status: true },
        }),
      ]);

      const leaveOverlaps = detectStaffScheduleConflicts(approvedLeaves, startsAt, endsAt);
      if (leaveOverlaps.length > 0) {
        throw new StaffDomainError(
          'STAFF_ON_APPROVED_LEAVE',
          'El técnico tiene una ausencia aprobada que solapa con este turno.',
          409,
        );
      }

      const scheduleOverlaps = detectStaffScheduleConflicts(existingAssignments, startsAt, endsAt);
      if (scheduleOverlaps.length > 0) {
        throw new StaffDomainError(
          'STAFF_SCHEDULE_CONFLICT',
          `Solape horario detectado con la asignación al evento ${scheduleOverlaps[0].eventId ?? ''}.`,
          409,
        );
      }

      return tx.staffAssignment.create({
        data: {
          tenantId: tid,
          staffId: staff.id,
          eventId: input.eventId,
          waybillId: input.waybillId ?? null,
          startsAt,
          endsAt,
          roleInEvent: input.roleInEvent,
          status: 'ASSIGNED',
          notes: input.notes ?? null,
        },
        include: { staff: { select: { id: true, fullName: true, roleType: true, specialty: true } } },
      });
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function updateStaffAssignmentStatus(
  input: z.infer<typeof UpdateStaffAssignmentStatusSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.staffAssignment.findUnique({ where: { id: input.id } });
  if (!existing) {
    throw new StaffDomainError('ASSIGNMENT_NOT_FOUND', 'Asignación no encontrada.', 404);
  }
  assertSameTenant(existing.tenantId, tid);
  return prisma.staffAssignment.update({
    where: { id: existing.id },
    data: { status: input.status },
  });
}

export async function createTimeRegistration(
  input: z.infer<typeof CreateTimeRegistrationSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const clockInAt = parseDateStrict(input.clockInAt, 'clockInAt');
  const clockOutAt = parseDateStrict(input.clockOutAt, 'clockOutAt');
  if (clockOutAt <= clockInAt) {
    throw new StaffDomainError('INVALID_RANGE', 'La salida debe ser posterior a la entrada.', 400);
  }

  const staff = await prisma.staffMember.findUnique({ where: { id: input.staffId } });
  if (!staff) {
    throw new StaffDomainError('STAFF_NOT_FOUND', 'Técnico no encontrado.', 404);
  }
  assertSameTenant(staff.tenantId, tid);

  if (input.assignmentId) {
    const asg = await prisma.staffAssignment.findUnique({ where: { id: input.assignmentId } });
    if (!asg) {
      throw new StaffDomainError('ASSIGNMENT_NOT_FOUND', 'Asignación vinculada no encontrada.', 404);
    }
    assertSameTenant(asg.tenantId, tid);
  }

  const totalMinutes = Math.max(1, Math.round((clockOutAt.getTime() - clockInAt.getTime()) / 60_000));
  const costCents = computeTimeRegistrationCostCents({
    totalMinutes,
    hourlyCostCents: staff.hourlyCostCents,
    hourType: input.hourType,
  });

  return prisma.timeRegistration.create({
    data: {
      tenantId: tid,
      staffId: staff.id,
      assignmentId: input.assignmentId ?? null,
      clockInAt,
      clockOutAt,
      hourType: input.hourType,
      totalMinutes,
      costCents,
      approvalStatus: 'PENDING',
      notes: input.notes ?? null,
    },
    include: { staff: { select: { id: true, fullName: true, roleType: true, hourlyCostCents: true } } },
  });
}

export async function updateTimeRegistrationApproval(
  input: z.infer<typeof UpdateTimeRegistrationApprovalSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.timeRegistration.findUnique({
    where: { id: input.id },
    include: { staff: { select: { hourlyCostCents: true } } },
  });
  if (!existing) {
    throw new StaffDomainError('TIME_REGISTRATION_NOT_FOUND', 'Fichaje no encontrado.', 404);
  }
  assertSameTenant(existing.tenantId, tid);

  const nextMinutes = input.totalMinutes ?? existing.totalMinutes;
  const nextType = (input.hourType ?? existing.hourType) as (typeof HOUR_TYPES)[number];
  const nextCost = computeTimeRegistrationCostCents({
    totalMinutes: nextMinutes,
    hourlyCostCents: existing.staff.hourlyCostCents,
    hourType: nextType,
  });

  return prisma.timeRegistration.update({
    where: { id: existing.id },
    data: {
      approvalStatus: input.approvalStatus,
      totalMinutes: nextMinutes,
      hourType: nextType,
      costCents: nextCost,
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
  });
}

export async function createLeaveRequest(
  input: z.infer<typeof CreateLeaveRequestSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const startsAt = parseDateStrict(input.startsAt, 'startsAt');
  const endsAt = parseDateStrict(input.endsAt, 'endsAt');
  if (endsAt <= startsAt) {
    throw new StaffDomainError('INVALID_RANGE', 'El fin de la ausencia debe ser posterior al inicio.', 400);
  }

  const staff = await prisma.staffMember.findUnique({ where: { id: input.staffId } });
  if (!staff) {
    throw new StaffDomainError('STAFF_NOT_FOUND', 'Técnico no encontrado.', 404);
  }
  assertSameTenant(staff.tenantId, tid);

  return prisma.leaveRequest.create({
    data: {
      tenantId: tid,
      staffId: staff.id,
      type: input.type,
      startsAt,
      endsAt,
      status: 'PENDING',
      notes: input.notes ?? null,
    },
    include: { staff: { select: { id: true, fullName: true, roleType: true } } },
  });
}

export async function updateLeaveRequestStatus(
  input: z.infer<typeof UpdateLeaveRequestStatusSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.leaveRequest.findUnique({ where: { id: input.id } });
  if (!existing) {
    throw new StaffDomainError('LEAVE_NOT_FOUND', 'Solicitud de ausencia no encontrada.', 404);
  }
  assertSameTenant(existing.tenantId, tid);
  return prisma.leaveRequest.update({
    where: { id: existing.id },
    data: { status: input.status },
  });
}

export async function assignMemberRolePreset(
  input: z.infer<typeof UpsertMemberRolePresetSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const member = await prisma.rentalMember.findUnique({ where: { id: input.memberId } });
  if (!member) {
    throw new StaffDomainError('MEMBER_NOT_FOUND', 'Miembro del equipo no encontrado.', 404);
  }
  assertSameTenant(member.organizationId, tid);

  await ensureCanonicalRolePresets(tid);
  const preset = await prisma.rentalRolePreset.findUnique({
    where: { tenantId_code: { tenantId: tid, code: input.presetCode } },
  });
  if (!preset) {
    throw new StaffDomainError('PRESET_NOT_FOUND', 'Perfil de rol no encontrado.', 404);
  }

  const baseScopes = preset.scopesJson as RoleScopeMap;
  const mergedScopes: RoleScopeMap = input.customScopes
    ? { ...baseScopes, ...input.customScopes }
    : baseScopes;

  return prisma.rentalMember.update({
    where: { id: member.id },
    data: {
      rolePreset: preset.code,
      permissionsJson: mergedScopes,
    },
  });
}
