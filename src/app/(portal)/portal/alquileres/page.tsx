import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  getConflictsAndShortagesOverview,
  getPurchasingOverview,
  getStaffOverview,
  listAlbaranesWithReservations,
  listFleetWithItvAlerts,
  listIncidentsByTenant,
  listInventoryWithMetrics,
  listKitsWithAvailability,
  requirePortalSessionFromHeaders,
  resolvePortalTenantForIdentity,
} from '@/modules/rental-erp';
import { getFinanceOverview } from '@/modules/rental-erp/finance-service';
import { getPortalConfig } from '@/modules/rental-erp/portal-config-service';
import {
  getOrdersOverview,
  getProjectsOverview,
  getSalesDocumentsOverview,
} from '@/modules/rental-erp/orders-docs-service';
import {
  getResourceCalendarOverview,
  getStockOperationsOverview,
  listSpacesOverview,
} from '@/modules/rental-erp/spaces-stock-service';
import {
  getConsignmentsAndRequestsOverview,
  getTreasuryAdvancedOverview,
  listRepairTicketsOverview,
} from '@/modules/rental-erp/repairs-treasury-service';
import {
  getCrmOverview,
  getPlannerGanttOverview,
  listContactsOverview,
  listServicesOverview,
  listTasksOverview,
} from '@/modules/rental-erp/planner-crm-service';
import {
  getCommunicationOverview,
  listFilesOverview,
} from '@/modules/rental-erp/meta-files-comms-service';
import {
  getRentalAnalyticsOverview,
  listAiSkillsAndProposals,
  listWorkflowsOverview,
} from '@/modules/rental-erp/workflows-api-skills-service';
import {
  PortalAlquileresClient,
  type PortalAlquileresInitialData,
} from '@/modules/rental-erp/ui/PortalAlquileresClient';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function PortalAlquileresPage(): Promise<React.JSX.Element> {
  const auth = await requirePortalSessionFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/portal/alquileres');
  }

  const ctx = await resolvePortalTenantForIdentity(auth);
  if (!ctx) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FFFFFF] px-6 py-16 text-[#050609]">
        <section className="w-full max-w-lg rounded-none border border-black/15 bg-[#F9F9F9] p-10 space-y-5">
          <span className="inline-block rounded-[2px] border border-[#E5412D]/30 bg-[#FFFFFF] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
            Activación pendiente
          </span>
          <h1 className="text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] text-[#050609]">
            Tu organización aún no está vinculada
          </h1>
          <p className="text-[15px] leading-[1.55] text-[#52565E]">
            La cuenta <span className="font-mono text-[13px] text-[#050609]">{auth.email}</span> no
            tiene permisos activos sobre ningún almacén de alquileres. Solicita el alta a través de nuestra
            centralita oficial.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href="https://wa.me/34693693048?text=Hola%2C%20solicito%20activar%20mi%20portal%20de%20alquileres."
              className="rounded-[2px] bg-[#E5412D] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#FFFFFF] hover:bg-[#c83422]"
            >
              Contactar centralita
            </a>
            <Link
              href="/"
              className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#050609] hover:border-[#050609]"
            >
              Volver al inicio
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const now = new Date();
  const weekEnd = new Date(now.getTime() + 7 * 86_400_000);

  const [inventory, kits, conflicts, albaranes, incidents, fleet, staffOverview, purchasingOverview, financeOverview, portalConfig, projectsOverview, ordersOverview, salesDocsOverview, spacesOverview, stockOverview, calendarOverview, repairsOverview, treasuryAdvancedOverview, consignmentsOverview, plannerOverview, tasksOverview, servicesOverview, crmOverview, contactsOverview, filesOverview, commsOverview, workflowsOverview, analyticsOverview, skillsOverview] = await Promise.all([
    listInventoryWithMetrics(ctx.tenantId),
    listKitsWithAvailability(now, weekEnd, ctx.tenantId),
    getConflictsAndShortagesOverview(now, weekEnd, ctx.tenantId),
    listAlbaranesWithReservations(ctx.tenantId),
    listIncidentsByTenant(ctx.tenantId),
    listFleetWithItvAlerts(ctx.tenantId, now),
    getStaffOverview(ctx.tenantId),
    getPurchasingOverview(ctx.tenantId),
    getFinanceOverview(ctx.tenantId),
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

  const initialData: PortalAlquileresInitialData = {
    organization: {
      id: ctx.organization.id,
      slug: ctx.organization.slug,
      name: ctx.organization.name,
      cif: ctx.organization.cif,
      planTier: ctx.organization.planTier,
    },
    role: ctx.role,
    inventory: inventory.map((i) => ({
      id: i.id,
      modelName: i.modelName,
      serialNumber: i.serialNumber,
      sku: i.sku,
      qrCode: i.qrCode,
      category: i.category,
      quantityTotal: i.quantityTotal,
      minStock: i.minStock,
      dailyRateCents: i.dailyRateCents,
      condition: i.condition,
      openIncidentsQty: i.openIncidentsQty,
    })),
    kits: kits.map((k) => ({
      id: k.id,
      code: k.code,
      name: k.name,
      description: k.description,
      dailyCents: k.dailyCents,
      items: k.items.map((comp) => ({
        equipmentId: comp.equipmentId,
        modelName: comp.modelName,
        quantity: comp.quantity,
        availableUnits: comp.availableUnits,
      })),
      availability: {
        maxAvailableKits: k.availability.maxAvailableKits,
        limitingEquipmentId: k.availability.bottleneckEquipmentId,
      },
    })),
    conflictsSummary: conflicts.summary,
    conflictRows: conflicts.rows.map((r) => ({
      equipmentId: r.equipmentId,
      modelName: r.modelName,
      sku: r.sku,
      category: r.category,
      availability: {
        totalPhysical: r.availability.totalStock,
        minRemaining: r.availability.minRemaining,
        shortfall: r.availability.shortfall,
        hasConflict: !r.availability.available,
      },
    })),
    albaranes: albaranes.map((a) => ({
      id: a.id,
      referenceCode: a.referenceCode,
      status: a.status,
      originLabel: a.originLabel,
      destinationLabel: a.destinationLabel,
      startsAt: a.startsAt,
      signerName: a.signerName,
      signedAt: a.signedAt,
      checklistOut: a.checklistOut,
      checklistIn: a.checklistIn,
      items: a.items,
      profitability: {
        virtualRevenueCents: a.profitability.virtual.revenueCents,
        netMarginCents: a.profitability.prevista.marginCents,
        marginPct: a.profitability.prevista.marginPct,
      },
    })),
    incidents: incidents.map((inc) => ({
      id: inc.id,
      description: inc.description,
      severity: inc.severity,
      status: inc.status,
      blocksAvailability: inc.blocksAvailability,
      affectedQty: inc.affectedQty,
      estimatedCostCents: inc.estimatedCostCents,
      createdAt: inc.createdAt.toISOString(),
      equipment: inc.equipment,
      imageMarkers: Array.isArray(inc.imageMarkersJson)
        ? (inc.imageMarkersJson as Array<{ url: string; x: number; y: number; note: string }>)
        : [],
    })),
    fleet: fleet.vehicles.map((v) => ({
      id: v.id,
      unitCode: v.unitCode,
      name: v.name,
      registrationNumber: v.registrationNumber,
      payloadKg: v.payloadKg,
      nextItvDate: v.nextItvDate,
      status: v.status,
      itvAlert: {
        daysUntilItv: v.itvAlert.daysRemaining,
        isUrgent: v.itvAlert.itvStatus === 'OVERDUE' || v.itvAlert.itvStatus === 'DUE_SOON',
        statusLabel:
          v.itvAlert.itvStatus === 'OVERDUE'
            ? 'Vencida'
            : v.itvAlert.itvStatus === 'DUE_SOON'
              ? 'Próxima'
              : v.itvAlert.itvStatus === 'OK'
                ? 'Al día'
                : 'Sin fecha',
      },
    })),
    staffOverview,
    purchasingOverview,
    financeOverview,
    portalConfig,
    projectsOverview: portalConfig.visibleSections.Trabajos ? projectsOverview : undefined,
    ordersOverview: portalConfig.visibleSections.Trabajos ? ordersOverview : undefined,
    spacesOverview: portalConfig.visibleSections.Material ? spacesOverview : undefined,
    stockOverview: portalConfig.visibleSections.Material ? stockOverview : undefined,
    calendarOverview: portalConfig.visibleSections.Material ? calendarOverview : undefined,
    repairsOverview: portalConfig.visibleSections.Material ? repairsOverview : undefined,
    treasuryAdvancedOverview: portalConfig.visibleSections.Facturas ? treasuryAdvancedOverview : undefined,
    consignmentsOverview: portalConfig.visibleSections.Material ? consignmentsOverview : undefined,
    plannerOverview: portalConfig.visibleSections.Trabajos ? plannerOverview : undefined,
    tasksOverview: portalConfig.visibleSections.Trabajos ? tasksOverview : undefined,
    servicesOverview: portalConfig.visibleSections.Catálogo ? servicesOverview : undefined,
    crmOverview: portalConfig.visibleSections.Presupuestos ? crmOverview : undefined,
    contactsOverview: portalConfig.visibleSections.Presupuestos ? contactsOverview : undefined,
    filesOverview: portalConfig.visibleSections.Material ? filesOverview : undefined,
    commsOverview: portalConfig.visibleSections.Mensajes ? commsOverview : undefined,
    workflowsOverview: portalConfig.visibleSections.Trabajos ? workflowsOverview : undefined,
    analyticsOverview: portalConfig.visibleSections.Facturas ? analyticsOverview : undefined,
    skillsOverview: portalConfig.visibleSections.Inicio ? skillsOverview : undefined,
    salesDocsOverview: {
      tenantId: ctx.tenantId,
      quotes: portalConfig.visibleSections.Presupuestos ? salesDocsOverview.quotes : [],
      proformas: portalConfig.visibleSections.Proformas ? salesDocsOverview.proformas : [],
      contracts: portalConfig.visibleSections.Contratos ? salesDocsOverview.contracts : [],
      creditNotes: portalConfig.visibleSections.Abonos ? salesDocsOverview.creditNotes : [],
      invoices: portalConfig.visibleSections.Facturas ? salesDocsOverview.invoices : [],
    },
  };

  return <PortalAlquileresClient initialData={initialData} />;
}
