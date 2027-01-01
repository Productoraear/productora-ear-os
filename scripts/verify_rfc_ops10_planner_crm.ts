import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath, override: true });

import { prisma } from '@/lib/prisma';
import { CrossTenantError } from '@/modules/rental-erp/tenant-context';
import {
  addRelatedContact,
  assignPlannerResource,
  computeEffectiveWorkedMinutes,
  computeMonthlyCapacitySummary,
  computeNextRecurrenceDate,
  computeWeightedOpportunityCents,
  createContact,
  createHourType,
  createInternalService,
  createOpportunity,
  createRentalService,
  createStaffTeam,
  createTask,
  createTaskType,
  getCrmOverview,
  getPlannerGanttOverview,
  listContactsOverview,
  listServicesOverview,
  listTasksOverview,
  moveOpportunityStage,
  publishUnsentAssignments,
  updateStaffMemberExtended,
  updateTaskStatus,
  upsertLeaveBalance,
} from '@/modules/rental-erp/planner-crm-service';

async function run(): Promise<void> {
  // 1. Funciones puras deterministas
  assert.equal(computeWeightedOpportunityCents(100_000, 60), 60_000);
  assert.equal(computeWeightedOpportunityCents(100_005, 35), 35_002);
  assert.equal(computeEffectiveWorkedMinutes(480, 30, 45), 495);
  const nextW = computeNextRecurrenceDate(new Date('2027-01-01T00:00:00.000Z'), 'weekly');
  assert.equal(nextW.toISOString().slice(0, 10), '2027-01-08');
  const cap = computeMonthlyCapacitySummary(2, 9600, 160);
  assert.equal(cap.utilizationPct, 50);
  console.log('PASS [1/6] Funciones puras RFC-OPS-10 (weighted, minutos, recurrencia, capacidad)');

  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const tenantA = `tmp-ops10-a-${suffix}`;
  const tenantB = `tmp-ops10-b-${suffix}`;

  try {
    await prisma.rentalOrganization.createMany({
      data: [
        { id: tenantA, slug: tenantA, name: 'OPS10 Tenant A', planTier: 'PRO', isActive: true },
        { id: tenantB, slug: tenantB, name: 'OPS10 Tenant B', planTier: 'PRO', isActive: true },
      ],
    });

    // 2. Servicios externos e internos
    await createRentalService({ name: 'Montaje Line Array', category: 'SETUP', unitPriceCents: 25000, internalCostCents: 12000, defaultQty: 1, showInPlanner: true, includeInPrice: true }, tenantA);
    await createInternalService({ name: 'Revisión flightcases', defaultMinutes: 90, showInPlanner: true, includeInPrice: false }, tenantA);
    const svc = await listServicesOverview(tenantA);
    assert.equal(svc.services.length, 1);
    assert.equal(svc.internalServices.length, 1);
    console.log('PASS [2/6] RentalService e InternalService');

    // 3. Tareas + tipos + recurrencia automática al completar
    const tt = await createTaskType({ name: `Logística-${suffix.slice(-3)}`, color: '#E5412D' }, tenantA);
    const task = await createTask({
      title: 'Revisar batería inalámbricos',
      priority: 'high',
      taskTypeId: tt.id,
      dueDate: '2027-01-10T10:00:00.000Z',
      isRecurring: true,
      recurrencePattern: 'weekly',
      estimatedMinutes: 30,
    }, tenantA);
    const completed = await updateTaskStatus({ id: task.id, status: 'done' }, tenantA);
    assert.ok(completed.nextSpawnedId);
    const tOverview = await listTasksOverview(tenantA);
    assert.equal(tOverview.tasks.length, 2);
    console.log('PASS [3/6] RentalTask + RentalTaskType + recurrencia automática semanal');

    // 4. Staff extendido + Teams + HourType + LeaveBalance + Planner Gantt + Publish unsent
    const team = await createStaffTeam({ name: `Audio Team ${suffix.slice(-3)}`, color: '#050609' }, tenantA);
    const ht = await createHourType({ systemKey: 'CUSTOM', name: `Guardia-${suffix.slice(-3)}`, multiplierBps: 14000, countsAsWorked: true, requiresApproval: true, hasBalance: false, blocksAvailability: false }, tenantA);
    assert.ok(ht.id);
    const staff = await prisma.staffMember.create({
      data: { tenantId: tenantA, fullName: 'Técnico OPS10', specialty: 'Sonido', hourlyCostCents: 3500 },
    });
    await updateStaffMemberExtended({ id: staff.id, staffType: 'freelancer', hasDrivingLicense: true, showInPlanner: true, teamId: team.id }, tenantA);
    const lb = await upsertLeaveBalance({ staffId: staff.id, year: 2027, leaveType: 'VACACIONES', entitledHours: 176, usedHours: 16, pendingHours: 8 }, tenantA);
    assert.equal(lb.balanceHours, 152);

    await assignPlannerResource({
      staffId: staff.id,
      eventId: `EVT-OPS10-${suffix.slice(-4)}`,
      startsAt: '2027-02-01T09:00:00.000Z',
      endsAt: '2027-02-01T17:00:00.000Z',
      roleInEvent: 'FOH Engineer',
      isProjectLeader: true,
      plannedMinutes: 480,
      travelMinutes: 60,
      visibility: 'draft',
    }, tenantA);
    const pl1 = await getPlannerGanttOverview(tenantA);
    assert.equal(pl1.unsentPlanCount, 1);
    assert.ok(pl1.ganttRows.some((r) => r.rowKind === 'summary'));
    const pub = await publishUnsentAssignments(tenantA);
    assert.equal(pub.publishedCount, 1);
    console.log('PASS [4/6] Staff extendido + Teams + HourType + LeaveBalance + Planner Gantt + Publish');

    // 5. CRM Contactos + RelatedContacts + Pipeline + Oportunidades Kanban
    const contact = await createContact({
      contactType: 'company',
      name: 'Ayuntamiento Demo OPS10',
      nif: 'P1234567A',
      roles: ['client'],
      status: 'active',
      billingEmail: 'cultura@demo.es',
      discountBps: 500,
      preferredLanguage: 'es',
      currency: 'EUR',
      expirationDays: 30,
      subscribedToMarketing: false,
    }, tenantA);
    await addRelatedContact({ contactId: contact.id, fullName: 'Concejal Cultura', position: 'Responsable', isPrimary: true }, tenantA);
    const contacts = await listContactsOverview(tenantA);
    assert.equal(contacts.contacts[0].relatedContacts.length, 1);

    const opp = await createOpportunity({
      title: 'Festival Verano OPS10',
      contactId: contact.id,
      contactName: contact.name,
      amountCents: 1_200_000,
      source: 'inbound',
    }, tenantA);
    const crm = await getCrmOverview(tenantA);
    const wonStage = crm.pipelines[0].stages.find((s) => s.isWonStage)!;
    const moved = await moveOpportunityStage({ id: opp.id, stageId: wonStage.id }, tenantA);
    assert.equal(moved.status, 'won');
    assert.equal(moved.weightedAmountCents, 1_200_000);
    console.log('PASS [5/6] CRM multi-tenant (Contact, RelatedContact, Pipeline, Oportunidad -> Ganada)');

    // 6. Aislamiento cross-tenant 100%
    await assert.rejects(() => updateTaskStatus({ id: task.id, status: 'cancelled' }, tenantB), CrossTenantError);
    await assert.rejects(() => addRelatedContact({ contactId: contact.id, fullName: 'Intruso', isPrimary: false }, tenantB), CrossTenantError);
    await assert.rejects(() => moveOpportunityStage({ id: opp.id, stageId: wonStage.id }, tenantB), CrossTenantError);
    await assert.rejects(() => updateStaffMemberExtended({ id: staff.id, showInPlanner: false }, tenantB), CrossTenantError);
    await assert.rejects(() => upsertLeaveBalance({ staffId: staff.id, year: 2027, leaveType: 'VACACIONES', entitledHours: 10, usedHours: 0, pendingHours: 0 }, tenantB), CrossTenantError);
    const crmB = await getCrmOverview(tenantB);
    assert.equal(crmB.opportunities.length, 0);
    console.log('PASS [6/6] Aislamiento cross-tenant 100% fail-closed');
  } finally {
    await prisma.crmOpportunity.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.crmStage.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.crmPipeline.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalRelatedContact.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalContact.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.leaveBalance.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.hourType.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.staffAssignment.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.staffMember.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.staffTeam.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalTask.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalTaskType.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.internalService.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalService.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrganization.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('VERIFY_RFC_OPS10_FAILED:', err);
  process.exit(1);
});
