import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath, override: true });

import { prisma } from '@/lib/prisma';
import {
  CANONICAL_ROLE_PRESETS,
  CrossTenantError,
  StaffDomainError,
  assignMemberRolePreset,
  computeTimeRegistrationCostCents,
  createLeaveRequest,
  createStaffAssignment,
  createStaffMember,
  createTimeRegistration,
  detectStaffScheduleConflicts,
  ensureCanonicalRolePresets,
  getStaffOverview,
  hasScopePermission,
  updateLeaveRequestStatus,
  updateTimeRegistrationApproval,
} from '@/modules/rental-erp';

async function run(): Promise<void> {
  // 1. Cálculo de coste laboral en céntimos enteros
  assert.equal(computeTimeRegistrationCostCents({ totalMinutes: 120, hourlyCostCents: 2500, hourType: 'NORMAL' }), 5000);
  assert.equal(computeTimeRegistrationCostCents({ totalMinutes: 120, hourlyCostCents: 2500, hourType: 'EXTRA' }), 6250);
  assert.equal(computeTimeRegistrationCostCents({ totalMinutes: 60, hourlyCostCents: 2000, hourType: 'NOCTURNA' }), 2600);
  assert.equal(computeTimeRegistrationCostCents({ totalMinutes: 90, hourlyCostCents: 2000, hourType: 'FESTIVO' }), 4500);
  console.log('PASS [1/5] Cálculo entero de costes por tipo de hora (NORMAL/EXTRA/NOCTURNA/FESTIVO)');

  // 2. Permisos granulares y 6 presets canónicos
  assert.equal(CANONICAL_ROLE_PRESETS.length, 6);
  const tecnico = CANONICAL_ROLE_PRESETS.find((p) => p.code === 'TECNICO_ALMACEN');
  assert.ok(tecnico);
  assert.equal(hasScopePermission(tecnico.scopes, 'operations', 'WRITE'), true);
  assert.equal(hasScopePermission(tecnico.scopes, 'treasury', 'READ'), false);
  const existing = [
    { id: 'a1', startsAt: new Date('2027-01-15T10:00:00Z'), endsAt: new Date('2027-01-15T14:00:00Z'), status: 'CONFIRMED' },
  ];
  assert.equal(
    detectStaffScheduleConflicts(existing, new Date('2027-01-15T12:00:00Z'), new Date('2027-01-15T16:00:00Z')).length,
    1,
  );
  assert.equal(
    detectStaffScheduleConflicts(existing, new Date('2027-01-15T14:00:00Z'), new Date('2027-01-15T18:00:00Z')).length,
    0,
  );
  console.log('PASS [2/5] 6 presets de rol y detector puro de solapes');

  // 3. Roundtrip en Supabase con 2 tenants aislados
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const tenantA = `tmp-ops4-a-${suffix}`;
  const tenantB = `tmp-ops4-b-${suffix}`;

  try {
    await prisma.rentalOrganization.createMany({
      data: [
        { id: tenantA, slug: tenantA, name: 'OPS4 Tenant A', planTier: 'PRO', isActive: true },
        { id: tenantB, slug: tenantB, name: 'OPS4 Tenant B', planTier: 'PRO', isActive: true },
      ],
    });
    const memberA = await prisma.rentalMember.create({
      data: { organizationId: tenantA, email: `ops4-${suffix}@test.local`, role: 'OPERATOR', isActive: true },
    });

    const staffA = await createStaffMember(
      {
        fullName: 'Carlos Sonido',
        roleType: 'STAFF_PLANTILLA',
        specialty: 'FOH / PA',
        hourlyCostCents: 2500,
        dailyRateCents: 20000,
        phone: '+34600000001',
        isActive: true,
      },
      tenantA,
    );

    const asg1 = await createStaffAssignment(
      {
        staffId: staffA.id,
        eventId: 'EVT-A1',
        startsAt: '2027-03-10T09:00:00Z',
        endsAt: '2027-03-10T17:00:00Z',
        roleInEvent: 'FOH',
      },
      tenantA,
    );

    // Solape debe bloquear con STAFF_SCHEDULE_CONFLICT
    let overlapErr: unknown;
    try {
      await createStaffAssignment(
        {
          staffId: staffA.id,
          eventId: 'EVT-A2',
          startsAt: '2027-03-10T15:00:00Z',
          endsAt: '2027-03-10T22:00:00Z',
          roleInEvent: 'Monitorista',
        },
        tenantA,
      );
    } catch (e) {
      overlapErr = e;
    }
    assert.ok(overlapErr instanceof StaffDomainError && overlapErr.code === 'STAFF_SCHEDULE_CONFLICT');

    // Ausencia aprobada debe bloquear turno
    const leave = await createLeaveRequest(
      { staffId: staffA.id, type: 'VACACIONES', startsAt: '2027-03-20T00:00:00Z', endsAt: '2027-03-22T23:59:00Z' },
      tenantA,
    );
    await updateLeaveRequestStatus({ id: leave.id, status: 'APPROVED' }, tenantA);
    let leaveErr: unknown;
    try {
      await createStaffAssignment(
        {
          staffId: staffA.id,
          eventId: 'EVT-LEAVE',
          startsAt: '2027-03-21T08:00:00Z',
          endsAt: '2027-03-21T16:00:00Z',
          roleInEvent: 'FOH',
        },
        tenantA,
      );
    } catch (e) {
      leaveErr = e;
    }
    assert.ok(leaveErr instanceof StaffDomainError && leaveErr.code === 'STAFF_ON_APPROVED_LEAVE');
    console.log('PASS [3/5] Bloqueo transaccional por solape horario y ausencia aprobada');

    // Fichaje PENDING -> APPROVED
    const timeReg = await createTimeRegistration(
      {
        staffId: staffA.id,
        assignmentId: asg1.id,
        clockInAt: '2027-03-10T09:00:00Z',
        clockOutAt: '2027-03-10T11:00:00Z',
        hourType: 'EXTRA',
      },
      tenantA,
    );
    assert.equal(timeReg.totalMinutes, 120);
    assert.equal(timeReg.costCents, 6250);
    assert.equal(timeReg.approvalStatus, 'PENDING');
    const approved = await updateTimeRegistrationApproval({ id: timeReg.id, approvalStatus: 'APPROVED' }, tenantA);
    assert.equal(approved.approvalStatus, 'APPROVED');

    const presets = await ensureCanonicalRolePresets(tenantA);
    assert.equal(presets.length, 6);
    const updatedMember = await assignMemberRolePreset({ memberId: memberA.id, presetCode: 'DIRECTOR_COMERCIAL' }, tenantA);
    assert.equal(updatedMember.rolePreset, 'DIRECTOR_COMERCIAL');
    console.log('PASS [4/5] Flujo fichaje PENDING -> APPROVED y asignación de preset de rol');

    // Aislamiento cross-tenant Tenant B -> Tenant A
    const overviewB = await getStaffOverview(tenantB);
    assert.equal(overviewB.staff.length, 0);
    let crossErr: unknown;
    try {
      await createStaffAssignment(
        {
          staffId: staffA.id,
          eventId: 'EVT-EVIL',
          startsAt: '2027-04-01T09:00:00Z',
          endsAt: '2027-04-01T12:00:00Z',
          roleInEvent: 'Hacker',
        },
        tenantB,
      );
    } catch (e) {
      crossErr = e;
    }
    assert.ok(crossErr instanceof CrossTenantError && crossErr.code === 'CROSS_TENANT_FORBIDDEN');
    console.log('PASS [5/5] Aislamiento cross-tenant (Tenant B bloqueado con CROSS_TENANT_FORBIDDEN)');

    console.log('RFC_OPS4_VERIFY=PASS (5/5)');
  } finally {
    await prisma.timeRegistration.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.leaveRequest.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.staffAssignment.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.staffMember.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalRolePreset.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalMember.deleteMany({ where: { organizationId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrganization.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('RFC_OPS4_VERIFY=FAIL', err);
  process.exit(1);
});
