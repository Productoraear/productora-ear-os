import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/security/adminGuard';
import {
  CrossTenantError,
  getCommunicationOverview,
  getConflictsAndShortagesOverview,
  getConsignmentsAndRequestsOverview,
  getCrmOverview,
  getOrdersOverview,
  getPlannerGanttOverview,
  getPortalConfig,
  getProjectsOverview,
  getRentalAnalyticsOverview,
  getResourceCalendarOverview,
  getSalesDocumentsOverview,
  getStockOperationsOverview,
  getTreasuryAdvancedOverview,
  listAiSkillsAndProposals,
  listAlbaranesWithReservations,
  listContactsOverview,
  listFilesOverview,
  listFleetWithItvAlerts,
  listIncidentsByTenant,
  listInventoryWithMetrics,
  listKitsWithAvailability,
  listRepairTicketsOverview,
  listServicesOverview,
  listSpacesOverview,
  listTasksOverview,
  listWorkflowsOverview,
  resolvePortalTenantForIdentity,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'TENANT_MEMBERSHIP_REQUIRED',
          message: 'Tu cuenta aún no tiene una organización activa asignada.',
        },
        { status: 403 },
      );
    }

    const now = new Date();
    const weekEnd = new Date(now.getTime() + 7 * 86_400_000);

    const [inventory, kits, conflicts, albaranes, incidents, fleet, portalConfig, projects, orders, salesDocs, spaces, stock, calendar, repairs, treasuryAdv, consignments, planner, tasks, services, crm, contacts, files, comms, workflows, analytics, skills] = await Promise.all([
      listInventoryWithMetrics(ctx.tenantId),
      listKitsWithAvailability(now, weekEnd, ctx.tenantId),
      getConflictsAndShortagesOverview(now, weekEnd, ctx.tenantId),
      listAlbaranesWithReservations(ctx.tenantId),
      listIncidentsByTenant(ctx.tenantId),
      listFleetWithItvAlerts(ctx.tenantId, now),
      getPortalConfig(ctx.tenantId),
      getProjectsOverview(ctx.tenantId),
      getOrdersOverview(ctx.tenantId),
      getSalesDocumentsOverview(ctx.tenantId),
      listSpacesOverview(ctx.tenantId),
      getStockOperationsOverview(ctx.tenantId),
      getResourceCalendarOverview(ctx.tenantId),
      listRepairTicketsOverview(ctx.tenantId),
      getTreasuryAdvancedOverview(ctx.tenantId),
      getConsignmentsAndRequestsOverview(ctx.tenantId),
      getPlannerGanttOverview(ctx.tenantId),
      listTasksOverview(ctx.tenantId),
      listServicesOverview(ctx.tenantId),
      getCrmOverview(ctx.tenantId),
      listContactsOverview(ctx.tenantId),
      listFilesOverview(ctx.tenantId),
      getCommunicationOverview(ctx.tenantId),
      listWorkflowsOverview(ctx.tenantId),
      getRentalAnalyticsOverview(ctx.tenantId),
      listAiSkillsAndProposals(ctx.tenantId),
    ]);

    return NextResponse.json({
      ok: true,
      organization: ctx.organization,
      role: ctx.role,
      portalConfig,
      inventory,
      kits,
      conflicts,
      albaranes,
      incidents,
      fleet,
      projectsOverview: portalConfig.visibleSections.Trabajos ? projects : undefined,
      ordersOverview: portalConfig.visibleSections.Trabajos ? orders : undefined,
      spacesOverview: portalConfig.visibleSections.Material ? spaces : undefined,
      stockOverview: portalConfig.visibleSections.Material ? stock : undefined,
      calendarOverview: portalConfig.visibleSections.Material ? calendar : undefined,
      repairsOverview: portalConfig.visibleSections.Material ? repairs : undefined,
      treasuryAdvancedOverview: portalConfig.visibleSections.Facturas ? treasuryAdv : undefined,
      consignmentsOverview: portalConfig.visibleSections.Material ? consignments : undefined,
      plannerOverview: portalConfig.visibleSections.Trabajos ? planner : undefined,
      tasksOverview: portalConfig.visibleSections.Trabajos ? tasks : undefined,
      servicesOverview: portalConfig.visibleSections.Catálogo ? services : undefined,
      crmOverview: portalConfig.visibleSections.Presupuestos ? crm : undefined,
      contactsOverview: portalConfig.visibleSections.Presupuestos ? contacts : undefined,
      filesOverview: portalConfig.visibleSections.Material ? files : undefined,
      commsOverview: portalConfig.visibleSections.Mensajes ? comms : undefined,
      workflowsOverview: portalConfig.visibleSections.Trabajos ? workflows : undefined,
      analyticsOverview: portalConfig.visibleSections.Facturas ? analytics : undefined,
      skillsOverview: portalConfig.visibleSections.Inicio ? skills : undefined,
      salesDocsOverview: {
        tenantId: ctx.tenantId,
        quotes: portalConfig.visibleSections.Presupuestos ? salesDocs.quotes : [],
        proformas: portalConfig.visibleSections.Proformas ? salesDocs.proformas : [],
        contracts: portalConfig.visibleSections.Contratos ? salesDocs.contracts : [],
        creditNotes: portalConfig.visibleSections.Abonos ? salesDocs.creditNotes : [],
        invoices: portalConfig.visibleSections.Facturas ? salesDocs.invoices : [],
      },
    });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_PORTAL_OVERVIEW';
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_OVERVIEW_ERROR', message }, { status: 500 });
  }
}
