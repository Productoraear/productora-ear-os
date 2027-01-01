'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  Boxes,
  Briefcase,
  Building2,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  Landmark,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { VarenoFocusMedia } from '@/components/ui/VarenoFocusCard';
import {
  AlmacenPersonalClient,
  type StaffOverviewData,
} from '@/components/admin/almacen/AlmacenPersonalClient';
import {
  AlmacenComprasClient,
  type PurchasingOverviewData,
} from '@/components/admin/almacen/AlmacenComprasClient';
import {
  AlmacenFinanzasClient,
  type FinanceOverviewData,
  type PortalConfigClientDto,
} from '@/components/admin/almacen/AlmacenFinanzasClient';
import {
  AlmacenProyectosClient,
  type ProjectsOverviewData,
} from '@/components/admin/almacen/AlmacenProyectosClient';
import {
  AlmacenTrabajosClient,
  type OrdersOverviewData,
  type SalesDocsOverviewData,
} from '@/components/admin/almacen/AlmacenTrabajosClient';
import {
  AlmacenEspaciosClient,
  type SpacesOverviewData,
} from '@/components/admin/almacen/AlmacenEspaciosClient';
import {
  AlmacenTransferenciasClient,
  type StockOperationsData,
} from '@/components/admin/almacen/AlmacenTransferenciasClient';
import {
  AlmacenCalendarioClient,
  type CalendarOverviewData,
} from '@/components/admin/almacen/AlmacenCalendarioClient';
import {
  AlmacenReparacionesClient,
  type RepairTicketsOverviewData,
} from '@/components/admin/almacen/AlmacenReparacionesClient';
import {
  AlmacenCajaClient,
  type TreasuryAdvancedData,
} from '@/components/admin/almacen/AlmacenCajaClient';
import {
  AlmacenPrevisionClient,
  type ConsignmentsOverviewData,
} from '@/components/admin/almacen/AlmacenPrevisionClient';
import {
  AlmacenPlannerClient,
  type PlannerOverviewData,
} from '@/components/admin/almacen/AlmacenPlannerClient';
import {
  AlmacenTareasClient,
  type TasksOverviewData,
} from '@/components/admin/almacen/AlmacenTareasClient';
import {
  AlmacenServiciosClient,
  type ServicesOverviewData,
} from '@/components/admin/almacen/AlmacenServiciosClient';
import {
  AlmacenCrmClient,
  type CrmOverviewData,
} from '@/components/admin/almacen/AlmacenCrmClient';
import {
  AlmacenContactosClient,
  type ContactsOverviewData,
} from '@/components/admin/almacen/AlmacenContactosClient';
import {
  AlmacenArchivosClient,
  type FilesOverviewData,
} from '@/components/admin/almacen/AlmacenArchivosClient';
import {
  AlmacenBandejaClient,
  type CommsOverviewData,
} from '@/components/admin/almacen/AlmacenBandejaClient';
import {
  AlmacenWorkflowsClient,
  type WorkflowsOverviewData,
} from '@/components/admin/almacen/AlmacenWorkflowsClient';
import {
  AlmacenAnaliticaClient,
  type AnalyticsOverviewData,
} from '@/components/admin/almacen/AlmacenAnaliticaClient';
import {
  AlmacenAjustesIaClient,
  type AiSkillsOverviewData,
} from '@/components/admin/almacen/AlmacenAjustesIaClient';

export interface PortalOrg {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly cif: string | null;
  readonly planTier: string;
}

export interface PortalInventoryItem {
  readonly id: string;
  readonly modelName: string;
  readonly serialNumber: string;
  readonly sku: string | null;
  readonly qrCode: string | null;
  readonly category: string;
  readonly quantityTotal: number;
  readonly minStock: number;
  readonly dailyRateCents: number;
  readonly condition: string;
  readonly openIncidentsQty: number;
}

export interface PortalKit {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly dailyCents: number;
  readonly items: ReadonlyArray<{
    readonly equipmentId: string;
    readonly modelName: string;
    readonly quantity: number;
    readonly availableUnits: number;
  }>;
  readonly availability: {
    readonly maxAvailableKits: number;
    readonly limitingEquipmentId: string | null;
  };
}

export interface PortalConflictsSummary {
  readonly totalItems: number;
  readonly shortageCount: number;
  readonly missingUnits: number;
  readonly activeIncidentsCount: number;
  readonly activeSubrentalsCount: number;
}

export interface PortalConflictRow {
  readonly equipmentId: string;
  readonly modelName: string;
  readonly sku: string | null;
  readonly category: string;
  readonly availability: {
    readonly totalPhysical: number;
    readonly minRemaining: number;
    readonly shortfall: number;
    readonly hasConflict: boolean;
  };
}

export interface PortalAlbaran {
  readonly id: string;
  readonly referenceCode: string | null;
  readonly status: string;
  readonly originLabel: string | null;
  readonly destinationLabel: string | null;
  readonly startsAt: string | null;
  readonly signerName: string | null;
  readonly signedAt: string | null;
  readonly checklistOut: Array<{ label: string; checked: boolean }>;
  readonly checklistIn: Array<{ label: string; checked: boolean }>;
  readonly items: Array<{ id: string; name: string; quantity: number }>;
  readonly profitability: {
    readonly virtualRevenueCents: number;
    readonly netMarginCents: number;
    readonly marginPct: number;
  };
}

export interface PortalIncident {
  readonly id: string;
  readonly description: string;
  readonly severity: string;
  readonly status: string;
  readonly blocksAvailability: boolean;
  readonly affectedQty: number;
  readonly estimatedCostCents: number | null;
  readonly createdAt: string;
  readonly equipment: {
    readonly modelName: string;
    readonly sku: string | null;
    readonly serialNumber: string;
  };
  readonly imageMarkers?: Array<{ url: string; x: number; y: number; note: string }>;
}

export interface PortalFleetUnit {
  readonly id: string;
  readonly unitCode: string;
  readonly name: string;
  readonly registrationNumber: string | null;
  readonly payloadKg: number | null;
  readonly nextItvDate: string | null;
  readonly status: string;
  readonly itvAlert: {
    readonly daysUntilItv: number | null;
    readonly isUrgent: boolean;
    readonly statusLabel: string;
  };
}

export interface PortalAlquileresInitialData {
  readonly organization: PortalOrg;
  readonly role: string;
  readonly inventory: PortalInventoryItem[];
  readonly kits: PortalKit[];
  readonly conflictsSummary: PortalConflictsSummary;
  readonly conflictRows: PortalConflictRow[];
  readonly albaranes: PortalAlbaran[];
  readonly incidents: PortalIncident[];
  readonly fleet: PortalFleetUnit[];
  readonly staffOverview?: StaffOverviewData;
  readonly purchasingOverview?: PurchasingOverviewData;
  readonly financeOverview?: FinanceOverviewData;
  readonly portalConfig?: PortalConfigClientDto;
  readonly projectsOverview?: ProjectsOverviewData;
  readonly ordersOverview?: OrdersOverviewData;
  readonly salesDocsOverview?: SalesDocsOverviewData;
  readonly spacesOverview?: SpacesOverviewData;
  readonly stockOverview?: StockOperationsData;
  readonly calendarOverview?: CalendarOverviewData;
  readonly repairsOverview?: RepairTicketsOverviewData;
  readonly treasuryAdvancedOverview?: TreasuryAdvancedData;
  readonly consignmentsOverview?: ConsignmentsOverviewData;
  readonly plannerOverview?: PlannerOverviewData;
  readonly tasksOverview?: TasksOverviewData;
  readonly servicesOverview?: ServicesOverviewData;
  readonly crmOverview?: CrmOverviewData;
  readonly contactsOverview?: ContactsOverviewData;
  readonly filesOverview?: FilesOverviewData;
  readonly commsOverview?: CommsOverviewData;
  readonly workflowsOverview?: WorkflowsOverviewData;
  readonly analyticsOverview?: AnalyticsOverviewData;
  readonly skillsOverview?: AiSkillsOverviewData;
}

type PortalTab = 'inventory' | 'kits' | 'projects' | 'orders' | 'spaces' | 'stockOps' | 'calendar' | 'repairs' | 'cash' | 'forecast' | 'planner' | 'tasks' | 'services' | 'crm' | 'contacts' | 'files' | 'inbox' | 'workflows' | 'analytics' | 'skills' | 'conflicts' | 'albaranes' | 'incidents' | 'fleet' | 'staff' | 'purchasing' | 'finance';

function formatEuros(cents: number | null | undefined): string {
  const safe = typeof cents === 'number' && Number.isFinite(cents) ? cents : 0;
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe / 100);
}

function formatDateEs(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

function conditionTone(condition: string): string {
  if (condition === 'OK') return 'border-[#050609]/20 bg-[#F9F9F9] text-[#050609]';
  if (condition === 'FAIR') return 'border-[#050609]/20 bg-[#FFEEC8]/60 text-[#050609]';
  return 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#E5412D]';
}

const DEFAULT_MEDIA_BY_CATEGORY: Record<string, string> = {
  SOUND_PA: '/images/banana/bose_minimal.jpg',
  MIXER: '/images/banana/bose_sound_gala.jpg',
  MICROPHONE: '/images/banana/bose_minimal.jpg',
  LIGHTING: '/images/cinematic/acto-02-directo.webp',
  STAGING: '/images/cinematic/acto-02-directo.webp',
  VIDEO: '/images/cinematic/acto-02-directo.webp',
  CABLE: '/images/banana/bose_minimal.jpg',
  OTHER: '/images/banana/bose_sound_gala.jpg',
};

export function PortalAlquileresClient({
  initialData,
}: {
  readonly initialData: PortalAlquileresInitialData;
}): React.JSX.Element {
  const [data, setData] = useState<PortalAlquileresInitialData>(initialData);
  const [activeTab, setActiveTab] = useState<PortalTab>('inventory');
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Modal nuevo equipo
  const [showNewItem, setShowNewItem] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const [itemForm, setItemForm] = useState({
    modelName: '',
    serialNumber: '',
    sku: '',
    category: 'SOUND_PA',
    quantityTotal: '1',
    dailyRateEuros: '45',
  });

  // Modal nuevo albarán
  const [showNewAlbaran, setShowNewAlbaran] = useState(false);
  const [savingAlbaran, setSavingAlbaran] = useState(false);
  const [albaranForm, setAlbaranForm] = useState({
    originLabel: 'Nave Central',
    destinationLabel: '',
    itemName: '',
    itemQty: '1',
    revenueEuros: '0',
  });

  // Firma rápida de albarán
  const [signingId, setSigningId] = useState<string | null>(null);
  const [signerInput, setSignerInput] = useState('');

  const totalUnits = useMemo(
    () => data.inventory.reduce((acc, it) => acc + it.quantityTotal, 0),
    [data.inventory],
  );

  async function refreshOverview(): Promise<void> {
    setRefreshing(true);
    setNotice(null);
    try {
      const res = await fetch('/api/portal/alquileres/overview', {
        method: 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setNotice({ kind: 'error', text: json.message ?? 'No se pudo actualizar el inventario.' });
        return;
      }
      setData({
        organization: json.organization,
        role: json.role,
        inventory: json.inventory ?? [],
        kits: (json.kits ?? []).map((k: {
          id: string;
          code: string;
          name: string;
          description: string | null;
          dailyCents: number;
          items: PortalKit['items'];
          availability?: { maxAvailableKits?: number; bottleneckEquipmentId?: string | null };
        }) => ({
          id: k.id,
          code: k.code,
          name: k.name,
          description: k.description,
          dailyCents: k.dailyCents,
          items: k.items ?? [],
          availability: {
            maxAvailableKits: k.availability?.maxAvailableKits ?? 0,
            limitingEquipmentId: k.availability?.bottleneckEquipmentId ?? null,
          },
        })),
        conflictsSummary: json.conflicts?.summary ?? data.conflictsSummary,
        conflictRows: (json.conflicts?.rows ?? []).map((r: {
          equipmentId: string;
          modelName: string;
          sku: string | null;
          category: string;
          availability?: { totalStock?: number; minRemaining?: number; shortfall?: number; available?: boolean };
        }) => ({
          equipmentId: r.equipmentId,
          modelName: r.modelName,
          sku: r.sku,
          category: r.category,
          availability: {
            totalPhysical: r.availability?.totalStock ?? 0,
            minRemaining: r.availability?.minRemaining ?? 0,
            shortfall: r.availability?.shortfall ?? 0,
            hasConflict: r.availability?.available === false,
          },
        })),
        albaranes: (json.albaranes ?? []).map((a: {
          id: string;
          referenceCode: string | null;
          status: string;
          originLabel: string | null;
          destinationLabel: string | null;
          startsAt: string | null;
          signerName: string | null;
          signedAt: string | null;
          checklistOut: Array<{ label: string; checked: boolean }>;
          checklistIn: Array<{ label: string; checked: boolean }>;
          items: Array<{ id: string; name: string; quantity: number }>;
          profitability?: {
            virtual?: { revenueCents?: number };
            prevista?: { marginCents?: number; marginPct?: number };
          };
        }) => ({
          id: a.id,
          referenceCode: a.referenceCode,
          status: a.status,
          originLabel: a.originLabel,
          destinationLabel: a.destinationLabel,
          startsAt: a.startsAt,
          signerName: a.signerName,
          signedAt: a.signedAt,
          checklistOut: a.checklistOut ?? [],
          checklistIn: a.checklistIn ?? [],
          items: a.items ?? [],
          profitability: {
            virtualRevenueCents: a.profitability?.virtual?.revenueCents ?? 0,
            netMarginCents: a.profitability?.prevista?.marginCents ?? 0,
            marginPct: a.profitability?.prevista?.marginPct ?? 0,
          },
        })),
        incidents: json.incidents ?? [],
        fleet: (json.fleet?.vehicles ?? []).map((v: {
          id: string;
          unitCode: string;
          name: string;
          registrationNumber: string | null;
          payloadKg: number | null;
          nextItvDate: string | null;
          status: string;
          itvAlert?: { daysRemaining?: number | null; itvStatus?: string };
        }) => ({
          id: v.id,
          unitCode: v.unitCode,
          name: v.name,
          registrationNumber: v.registrationNumber,
          payloadKg: v.payloadKg,
          nextItvDate: v.nextItvDate,
          status: v.status,
          itvAlert: {
            daysUntilItv: v.itvAlert?.daysRemaining ?? null,
            isUrgent: v.itvAlert?.itvStatus === 'OVERDUE' || v.itvAlert?.itvStatus === 'DUE_SOON',
            statusLabel:
              v.itvAlert?.itvStatus === 'OVERDUE'
                ? 'Vencida'
                : v.itvAlert?.itvStatus === 'DUE_SOON'
                  ? 'Próxima'
                  : v.itvAlert?.itvStatus === 'OK'
                    ? 'Al día'
                    : 'Sin fecha',
          },
        })),
      });
      setNotice({ kind: 'ok', text: 'Datos actualizados.' });
    } catch {
      setNotice({ kind: 'error', text: 'Tiempo de espera agotado al sincronizar.' });
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCreateItem(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSavingItem(true);
    setNotice(null);
    const parsedQty = Math.max(1, Math.round(Number(itemForm.quantityTotal) || 1));
    const parsedCents = Math.max(0, Math.round((Number(itemForm.dailyRateEuros.replace(',', '.')) || 0) * 100));

    try {
      const res = await fetch('/api/portal/alquileres/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          modelName: itemForm.modelName.trim(),
          serialNumber: itemForm.serialNumber.trim(),
          ...(itemForm.sku.trim() ? { sku: itemForm.sku.trim() } : {}),
          category: itemForm.category,
          quantityTotal: parsedQty,
          dailyRateCents: parsedCents,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setNotice({ kind: 'error', text: json.message ?? 'No se pudo registrar el equipo.' });
        return;
      }
      setShowNewItem(false);
      setItemForm({ modelName: '', serialNumber: '', sku: '', category: 'SOUND_PA', quantityTotal: '1', dailyRateEuros: '45' });
      await refreshOverview();
      setNotice({ kind: 'ok', text: 'Equipo añadido correctamente a tu organización.' });
    } catch {
      setNotice({ kind: 'error', text: 'Error de conexión al guardar el equipo.' });
    } finally {
      setSavingItem(false);
    }
  }

  async function handleCreateAlbaran(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSavingAlbaran(true);
    setNotice(null);
    const qty = Math.max(1, Math.round(Number(albaranForm.itemQty) || 1));
    const revenueCents = Math.max(0, Math.round((Number(albaranForm.revenueEuros.replace(',', '.')) || 0) * 100));

    try {
      const res = await fetch('/api/portal/alquileres/albaranes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          originLabel: albaranForm.originLabel.trim() || 'Nave Central',
          destinationLabel: albaranForm.destinationLabel.trim(),
          revenueCents,
          items: [{ name: albaranForm.itemName.trim(), quantity: qty }],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setNotice({ kind: 'error', text: json.message ?? 'No se pudo emitir el albarán.' });
        return;
      }
      setShowNewAlbaran(false);
      setAlbaranForm({ originLabel: 'Nave Central', destinationLabel: '', itemName: '', itemQty: '1', revenueEuros: '0' });
      await refreshOverview();
      setNotice({ kind: 'ok', text: 'Albarán creado correctamente.' });
    } catch {
      setNotice({ kind: 'error', text: 'Error de conexión al emitir el albarán.' });
    } finally {
      setSavingAlbaran(false);
    }
  }

  async function handleToggleChecklist(
    albaran: PortalAlbaran,
    idx: number,
    direction: 'OUT' | 'IN',
  ): Promise<void> {
    const source = direction === 'OUT' ? albaran.checklistOut : albaran.checklistIn;
    const nextList = source.map((entry, i) => (i === idx ? { ...entry, checked: !entry.checked } : entry));
    try {
      const res = await fetch('/api/portal/alquileres/albaranes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          id: albaran.id,
          ...(direction === 'OUT' ? { checklistOut: nextList } : { checklistIn: nextList }),
        }),
      });
      if (!res.ok) {
        setNotice({ kind: 'error', text: 'No se pudo actualizar la lista de verificación.' });
        return;
      }
      await refreshOverview();
    } catch {
      setNotice({ kind: 'error', text: 'Error de conexión al actualizar la lista.' });
    }
  }

  async function handleConfirmSignature(albaranId: string): Promise<void> {
    if (!signerInput.trim()) return;
    try {
      const res = await fetch('/api/portal/alquileres/albaranes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          id: albaranId,
          signerName: signerInput.trim(),
          status: 'COMPLETED',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setNotice({ kind: 'error', text: json.message ?? 'No se pudo registrar la conformidad.' });
        return;
      }
      setSigningId(null);
      setSignerInput('');
      await refreshOverview();
      setNotice({ kind: 'ok', text: 'Conformidad registrada en el albarán.' });
    } catch {
      setNotice({ kind: 'error', text: 'Error de conexión al confirmar la firma.' });
    }
  }

  const tabs: ReadonlyArray<{ id: PortalTab; label: string; count: number; icon: React.ComponentType<{ className?: string }> }> = [
    ...(initialData.projectsOverview && (initialData.portalConfig?.visibleSections.Trabajos ?? true)
      ? [{ id: 'projects' as PortalTab, label: 'Proyectos', count: initialData.projectsOverview.projects.length, icon: FolderKanban }]
      : []),
    ...(initialData.ordersOverview && initialData.salesDocsOverview && (initialData.portalConfig?.visibleSections.Trabajos ?? true)
      ? [{ id: 'orders' as PortalTab, label: 'Trabajos & Docs', count: initialData.ordersOverview.orders.length, icon: Briefcase }]
      : []),
    ...(initialData.spacesOverview && (initialData.portalConfig?.visibleSections.Material ?? true)
      ? [{ id: 'spaces' as PortalTab, label: 'Espacios', count: initialData.spacesOverview.spaces.length, icon: Building2 }]
      : []),
    ...(initialData.stockOverview && (initialData.portalConfig?.visibleSections.Material ?? true)
      ? [{ id: 'stockOps' as PortalTab, label: 'Stock & Traslados', count: initialData.stockOverview.transfers.length, icon: ArrowLeftRight }]
      : []),
    ...(initialData.calendarOverview && (initialData.portalConfig?.visibleSections.Material ?? true)
      ? [{ id: 'calendar' as PortalTab, label: 'Calendario', count: initialData.calendarOverview.unavailabilities.length, icon: CalendarRange }]
      : []),
    ...(initialData.repairsOverview && (initialData.portalConfig?.visibleSections.Material ?? true)
      ? [{ id: 'repairs' as PortalTab, label: 'Reparaciones', count: initialData.repairsOverview.tickets.length, icon: Wrench }]
      : []),
    ...(initialData.treasuryAdvancedOverview && (initialData.portalConfig?.visibleSections.Facturas ?? true)
      ? [{ id: 'cash' as PortalTab, label: 'Caja & Métodos', count: initialData.treasuryAdvancedOverview.cashSessions.length, icon: Banknote }]
      : []),
    ...(initialData.treasuryAdvancedOverview && initialData.consignmentsOverview && (initialData.portalConfig?.visibleSections.Material ?? true)
      ? [{ id: 'forecast' as PortalTab, label: 'Previsión & Consignas', count: initialData.consignmentsOverview.settlements.length, icon: TrendingUp }]
      : []),
    { id: 'inventory', label: 'Inventario QR', count: data.inventory.length, icon: Boxes },
    { id: 'kits', label: 'Kits & Packs', count: data.kits.length, icon: Package },
    { id: 'conflicts', label: 'Conflictos', count: data.conflictsSummary.shortageCount, icon: AlertTriangle },
    { id: 'albaranes', label: 'Albaranes', count: data.albaranes.length, icon: ClipboardCheck },
    { id: 'incidents', label: 'Incidencias', count: data.incidents.length, icon: ShieldCheck },
    { id: 'fleet', label: 'Flota ITV', count: data.fleet.length, icon: Truck },
    ...(initialData.staffOverview
      ? [{ id: 'staff' as PortalTab, label: 'Personal', count: initialData.staffOverview.staff.length, icon: Users }]
      : []),
    ...(initialData.purchasingOverview
      ? [{ id: 'purchasing' as PortalTab, label: 'Compras', count: initialData.purchasingOverview.orders.length, icon: ShoppingCart }]
      : []),
    ...(initialData.financeOverview && initialData.portalConfig
      ? [{ id: 'finance' as PortalTab, label: 'Finanzas & Ajustes', count: initialData.financeOverview.documents.length, icon: Landmark }]
      : []),
    ...(initialData.plannerOverview
      ? [{ id: 'planner' as PortalTab, label: 'Planner Gantt', count: initialData.plannerOverview.ganttRows.length, icon: CalendarRange }]
      : []),
    ...(initialData.tasksOverview
      ? [{ id: 'tasks' as PortalTab, label: 'Tareas', count: initialData.tasksOverview.tasks.length, icon: ClipboardCheck }]
      : []),
    ...(initialData.servicesOverview
      ? [{ id: 'services' as PortalTab, label: 'Servicios', count: initialData.servicesOverview.services.length, icon: Briefcase }]
      : []),
    ...(initialData.crmOverview
      ? [{ id: 'crm' as PortalTab, label: 'CRM', count: initialData.crmOverview.opportunities.length, icon: TrendingUp }]
      : []),
    ...(initialData.contactsOverview
      ? [{ id: 'contacts' as PortalTab, label: 'Contactos', count: initialData.contactsOverview.contacts.length, icon: Users }]
      : []),
    ...(initialData.filesOverview
      ? [{ id: 'files' as PortalTab, label: 'Archivos (13)', count: initialData.filesOverview.assets.length, icon: FolderKanban }]
      : []),
    ...(initialData.commsOverview
      ? [{ id: 'inbox' as PortalTab, label: 'Mensajes', count: initialData.commsOverview.channels.length, icon: ClipboardCheck }]
      : []),
    ...(initialData.workflowsOverview
      ? [{ id: 'workflows' as PortalTab, label: 'Workflows', count: initialData.workflowsOverview.templatesCount, icon: RefreshCw }]
      : []),
    ...(initialData.analyticsOverview
      ? [{ id: 'analytics' as PortalTab, label: 'Analítica', count: initialData.analyticsOverview.kpis.ordersCount, icon: TrendingUp }]
      : []),
    ...(initialData.skillsOverview
      ? [{ id: 'skills' as PortalTab, label: 'Skills IA', count: initialData.skillsOverview.skills.length, icon: ShieldCheck }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050609] font-sans">
      {/* Cabecera editorial luminosa (90 % Spector) */}
      <header className="border-b border-black/10 bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-8 md:flex-row md:items-end md:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block rounded-[2px] border border-[#E5412D]/30 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
                Portal de Alquileres
              </span>
              <span className="inline-block rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.1em] text-[#050609]">
                Plan {data.organization.planTier}
              </span>
              <span className="inline-block rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.1em] text-[#52565E]">
                Rol {data.role}
              </span>
            </div>

            <h1 className="text-[32px] md:text-[42px] font-semibold leading-[1.05] tracking-[-0.03em] text-[#050609]">
              {data.organization.name}
            </h1>
            <p className="max-w-2xl text-[15px] leading-[1.55] text-[#52565E]">
              Gestión aislada de inventario, kits compuestos, albaranes, partes de daños y flota.
              {data.organization.cif ? ` CIF ${data.organization.cif}.` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={refreshOverview}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#050609] transition-colors duration-200 hover:border-[#050609] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
            {activeTab === 'albaranes' ? (
              <button
                type="button"
                onClick={() => setShowNewAlbaran(true)}
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#E5412D] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#c83422] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D]"
              >
                <Plus className="h-3.5 w-3.5" />
                Nuevo albarán
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowNewItem(true)}
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#E5412D] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#c83422] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D]"
              >
                <Plus className="h-3.5 w-3.5" />
                Nuevo equipo
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8 space-y-8">
        {notice && (
          <div
            role="status"
            className={`flex items-center justify-between gap-4 rounded-none border px-4 py-3 text-[13px] ${
              notice.kind === 'ok'
                ? 'border-black/15 bg-[#F9F9F9] text-[#050609]'
                : 'border-[#E5412D]/40 bg-[#E5412D]/5 text-[#E5412D]'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.kind === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 text-[#050609]" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[#E5412D]" />
              )}
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Cerrar aviso"
              className="rounded-[2px] p-1 text-[#52565E] hover:text-[#050609]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Métricas operativas */}
        <section aria-label="Resumen de almacén" className="grid grid-cols-2 gap-px border border-black/10 bg-black/10 md:grid-cols-4">
          {[
            { label: 'Unidades físicas', value: totalUnits },
            { label: 'Kits activos', value: data.kits.length },
            { label: 'Roturas de stock (7d)', value: data.conflictsSummary.shortageCount, alert: data.conflictsSummary.shortageCount > 0 },
            { label: 'Incidencias abiertas', value: data.conflictsSummary.activeIncidentsCount, alert: data.conflictsSummary.activeIncidentsCount > 0 },
          ].map((stat) => (
            <div key={stat.label} className="bg-[#FFFFFF] px-5 py-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">
                {stat.label}
              </p>
              <p
                className={`mt-2 font-mono text-[28px] font-medium tabular-nums tracking-[-0.02em] ${
                  stat.alert ? 'text-[#E5412D]' : 'text-[#050609]'
                }`}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </section>

        {/* Navegación por 6 módulos */}
        <nav aria-label="Módulos del portal" className="flex flex-wrap gap-2 border-b border-black/10 pb-4">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-[2px] border px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D] ${
                  active
                    ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                    : 'border-black/15 bg-[#FFFFFF] text-[#050609] hover:border-[#E5412D]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                <span
                  className={`rounded-[2px] px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? 'bg-[#FFFFFF]/20 text-[#FFFFFF]' : 'bg-[#F9F9F9] text-[#52565E]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* TAB 1 · INVENTARIO QR (90 % tabla clara + 10 % Vareno en tarjetas visuales) */}
        {activeTab === 'inventory' && (
          <section className="space-y-6">
            {data.inventory.length === 0 ? (
              <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-12 text-center">
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#52565E]">
                  Sin referencias todavía
                </p>
                <p className="mt-2 text-[15px] text-[#050609]">
                  Añade tu primer equipo para activar etiquetas QR y control de stock.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewItem(true)}
                  className="mt-5 inline-flex items-center gap-2 rounded-[2px] bg-[#E5412D] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#FFFFFF]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Registrar primer equipo
                </button>
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {data.inventory.slice(0, 6).map((item) => (
                    <article
                      key={item.id}
                      className="rounded-none border border-black/10 bg-[#FFFFFF] transition-colors duration-200 hover:border-[#E5412D]/60"
                    >
                      <VarenoFocusMedia
                        img={DEFAULT_MEDIA_BY_CATEGORY[item.category] ?? '/images/banana/bose_minimal.jpg'}
                        alt={item.modelName}
                        aspectClass="aspect-[16/9]"
                        badgeLabel="AF LOCK"
                      />
                      <div className="space-y-2 border-t border-black/10 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#E5412D]">
                            {item.sku ?? item.serialNumber}
                          </span>
                          <span className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10px] uppercase ${conditionTone(item.condition)}`}>
                            {item.condition}
                          </span>
                        </div>
                        <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#050609]">
                          {item.modelName}
                        </h2>
                        <div className="flex items-center justify-between pt-1 font-mono text-[11px] text-[#52565E] tabular-nums">
                          <span>Stock: {item.quantityTotal}</span>
                          <span className="text-[#050609]">{formatEuros(item.dailyRateCents)}/día</span>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                <div className="overflow-x-auto rounded-none border border-black/10 bg-[#FFFFFF]">
                  <table className="w-full text-left text-[13px]">
                    <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
                      <tr>
                        <th className="px-4 py-3">Equipo</th>
                        <th className="px-4 py-3">Serie / QR</th>
                        <th className="px-4 py-3">Categoría</th>
                        <th className="px-4 py-3 text-right">Stock</th>
                        <th className="px-4 py-3 text-right">Tarifa día</th>
                        <th className="px-4 py-3">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/10">
                      {data.inventory.map((item) => (
                        <tr key={item.id} className="hover:bg-[#F9F9F9]">
                          <td className="px-4 py-3 font-medium text-[#050609]">{item.modelName}</td>
                          <td className="px-4 py-3 font-mono text-[12px] text-[#52565E]">
                            {item.serialNumber}
                            {item.qrCode ? ` · ${item.qrCode}` : ''}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] uppercase text-[#52565E]">{item.category}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#050609]">{item.quantityTotal}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#050609]">{formatEuros(item.dailyRateCents)}</td>
                          <td className="px-4 py-3">
                            <span className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10px] uppercase ${conditionTone(item.condition)}`}>
                              {item.condition}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        )}

        {/* TAB 2 · KITS & PACKS */}
        {activeTab === 'kits' && (
          <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.kits.length === 0 ? (
              <div className="md:col-span-2 lg:col-span-3 rounded-none border border-black/10 bg-[#F9F9F9] p-12 text-center text-[14px] text-[#52565E]">
                No hay kits configurados en esta organización.
              </div>
            ) : (
              data.kits.map((kit) => (
                <article key={kit.id} className="flex flex-col justify-between rounded-none border border-black/10 bg-[#FFFFFF] p-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#E5412D]">
                        {kit.code}
                      </span>
                      <span className="rounded-[2px] border border-black/15 bg-[#F9F9F9] px-2 py-0.5 font-mono text-[10px] uppercase tabular-nums text-[#050609]">
                        {kit.availability.maxAvailableKits} disp.
                      </span>
                    </div>
                    <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#050609]">{kit.name}</h2>
                    {kit.description && <p className="text-[13px] text-[#52565E]">{kit.description}</p>}
                    <ul className="space-y-1 border-t border-black/10 pt-3 font-mono text-[11px] text-[#52565E]">
                      {kit.items.map((comp) => (
                        <li key={comp.equipmentId} className="flex justify-between gap-2 tabular-nums">
                          <span className="truncate">{comp.modelName}</span>
                          <span className="shrink-0 text-[#050609]">×{comp.quantity} ({comp.availableUnits})</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-black/10 pt-3 font-mono text-[12px]">
                    <span className="text-[#52565E]">Tarifa pack</span>
                    <span className="font-medium text-[#050609] tabular-nums">{formatEuros(kit.dailyCents)}/día</span>
                  </div>
                </article>
              ))
            )}
          </section>
        )}

        {/* TAB 3 · CONFLICTOS */}
        {activeTab === 'conflicts' && (
          <section className="overflow-x-auto rounded-none border border-black/10 bg-[#FFFFFF]">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
                <tr>
                  <th className="px-4 py-3">Referencia</th>
                  <th className="px-4 py-3">Categoría</th>
                  <th className="px-4 py-3 text-right">Stock total</th>
                  <th className="px-4 py-3 text-right">Mínimo libre</th>
                  <th className="px-4 py-3 text-right">Déficit</th>
                  <th className="px-4 py-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.conflictRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#52565E]">
                      Sin conflictos detectados en los próximos 7 días.
                    </td>
                  </tr>
                ) : (
                  data.conflictRows.map((row) => (
                    <tr key={row.equipmentId} className="hover:bg-[#F9F9F9]">
                      <td className="px-4 py-3 font-medium text-[#050609]">{row.modelName}</td>
                      <td className="px-4 py-3 font-mono text-[11px] uppercase text-[#52565E]">{row.category}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{row.availability.totalPhysical}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{row.availability.minRemaining}</td>
                      <td className={`px-4 py-3 text-right font-mono tabular-nums ${row.availability.shortfall > 0 ? 'text-[#E5412D] font-semibold' : 'text-[#52565E]'}`}>
                        {row.availability.shortfall}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10px] uppercase ${
                            row.availability.hasConflict
                              ? 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#E5412D]'
                              : 'border-black/15 bg-[#F9F9F9] text-[#050609]'
                          }`}
                        >
                          {row.availability.hasConflict ? 'Déficit' : 'Cubierto'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        )}

        {/* TAB 4 · ALBARANES */}
        {activeTab === 'albaranes' && (
          <section className="space-y-4">
            {data.albaranes.length === 0 ? (
              <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-12 text-center text-[14px] text-[#52565E]">
                Aún no hay albaranes emitidos en esta organización.
              </div>
            ) : (
              data.albaranes.map((alb) => (
                <article key={alb.id} className="rounded-none border border-black/10 bg-[#FFFFFF] p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-black/10 pb-4">
                    <div>
                      <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
                        {alb.referenceCode ?? alb.id}
                      </span>
                      <h2 className="mt-1 text-[18px] font-semibold text-[#050609]">
                        {alb.originLabel ?? 'Nave'} → {alb.destinationLabel ?? 'Destino'}
                      </h2>
                      <p className="mt-1 font-mono text-[11px] text-[#52565E]">
                        Fecha: {formatDateEs(alb.startsAt)} · Ingreso: {formatEuros(alb.profitability.virtualRevenueCents)} · Margen: {formatEuros(alb.profitability.netMarginCents)}
                      </p>
                    </div>
                    <span className="rounded-[2px] border border-black/15 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#050609]">
                      {alb.status}
                    </span>
                  </div>

                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="space-y-2">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">
                        Lista de salida
                      </p>
                      {alb.checklistOut.length === 0 ? (
                        <p className="text-[13px] text-[#52565E]">Sin puntos registrados.</p>
                      ) : (
                        alb.checklistOut.map((item, idx) => (
                          <label key={`${alb.id}-out-${idx}`} className="flex items-center gap-2.5 text-[13px] text-[#050609]">
                            <input
                              type="checkbox"
                              checked={item.checked}
                              onChange={() => handleToggleChecklist(alb, idx, 'OUT')}
                              className="h-4 w-4 accent-[#E5412D]"
                            />
                            <span className={item.checked ? 'line-through text-[#52565E]' : ''}>{item.label}</span>
                          </label>
                        ))
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">
                        Conformidad de entrega
                      </p>
                      {alb.signerName ? (
                        <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-3 font-mono text-[12px] text-[#050609]">
                          Firmado por: {alb.signerName} · {formatDateEs(alb.signedAt)}
                        </div>
                      ) : signingId === alb.id ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={signerInput}
                            onChange={(e) => setSignerInput(e.target.value)}
                            placeholder="Nombre completo de quien recibe"
                            className="flex-1 rounded-[2px] border border-black/20 px-3 py-2 text-[13px] text-[#050609] focus:border-[#E5412D] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleConfirmSignature(alb.id)}
                            className="rounded-[2px] bg-[#050609] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSigningId(null);
                              setSignerInput('');
                            }}
                            className="rounded-[2px] border border-black/15 px-3 py-2 font-mono text-[11px] uppercase text-[#52565E]"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSigningId(alb.id)}
                          className="rounded-[2px] border border-[#050609] bg-[#FFFFFF] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#050609] hover:bg-[#050609] hover:text-[#FFFFFF]"
                        >
                          Registrar conformidad
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))
            )}
          </section>
        )}

        {/* TAB 5 · INCIDENCIAS (10 % Vareno en evidencias visuales) */}
        {activeTab === 'incidents' && (
          <section className="grid gap-4 md:grid-cols-2">
            {data.incidents.length === 0 ? (
              <div className="md:col-span-2 rounded-none border border-black/10 bg-[#F9F9F9] p-12 text-center text-[14px] text-[#52565E]">
                Sin incidencias abiertas en tu flota de material.
              </div>
            ) : (
              data.incidents.map((inc) => (
                <article key={inc.id} className="rounded-none border border-black/10 bg-[#FFFFFF]">
                  <VarenoFocusMedia
                    img="/images/banana/bose_sound_gala.jpg"
                    alt={inc.equipment.modelName}
                    aspectClass="aspect-[16/7]"
                    badgeLabel="AF LOCK"
                  />
                  <div className="space-y-2 border-t border-black/10 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#E5412D]">
                        {inc.severity} · {inc.status}
                      </span>
                      <span className="font-mono text-[11px] text-[#52565E]">
                        {formatDateEs(inc.createdAt)}
                      </span>
                    </div>
                    <h2 className="text-[16px] font-semibold text-[#050609]">{inc.equipment.modelName}</h2>
                    <p className="text-[13px] text-[#52565E]">{inc.description}</p>
                    <div className="flex items-center justify-between pt-2 font-mono text-[11px] text-[#52565E] tabular-nums">
                      <span>Afectadas: {inc.affectedQty} ud.</span>
                      <span className="text-[#050609]">Coste est.: {formatEuros(inc.estimatedCostCents)}</span>
                    </div>
                  </div>
                </article>
              ))
            )}
          </section>
        )}

        {/* TAB 6 · FLOTA ITV */}
        {activeTab === 'fleet' && (
          <section className="overflow-x-auto rounded-none border border-black/10 bg-[#FFFFFF]">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
                <tr>
                  <th className="px-4 py-3">Unidad</th>
                  <th className="px-4 py-3">Matrícula</th>
                  <th className="px-4 py-3 text-right">Carga útil</th>
                  <th className="px-4 py-3">Próxima ITV</th>
                  <th className="px-4 py-3">Alerta ITV</th>
                  <th className="px-4 py-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.fleet.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#52565E]">
                      Sin vehículos asignados a esta organización.
                    </td>
                  </tr>
                ) : (
                  data.fleet.map((v) => (
                    <tr key={v.id} className="hover:bg-[#F9F9F9]">
                      <td className="px-4 py-3 font-medium text-[#050609]">
                        {v.name} <span className="font-mono text-[11px] text-[#52565E]">({v.unitCode})</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[#52565E]">{v.registrationNumber ?? '—'}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{v.payloadKg ? `${v.payloadKg} kg` : '—'}</td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[#52565E]">{formatDateEs(v.nextItvDate)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10px] uppercase ${
                            v.itvAlert.isUrgent
                              ? 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#E5412D]'
                              : 'border-black/15 bg-[#F9F9F9] text-[#050609]'
                          }`}
                        >
                          {v.itvAlert.statusLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] uppercase text-[#52565E]">{v.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        )}

        {activeTab === 'projects' && initialData.projectsOverview && (
          <section className="space-y-4">
            <AlmacenProyectosClient
              initialData={initialData.projectsOverview}
              apiBase="/api/portal/alquileres/proyectos"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'orders' && initialData.ordersOverview && initialData.salesDocsOverview && (
          <section className="space-y-4">
            <AlmacenTrabajosClient
              initialOrders={initialData.ordersOverview}
              initialDocs={initialData.salesDocsOverview}
              projects={
                initialData.projectsOverview?.projects.map((p) => ({
                  id: p.id,
                  projectNumber: p.projectNumber,
                  name: p.name,
                })) ?? []
              }
              ordersApiBase="/api/portal/alquileres/trabajos"
              docsApiBase="/api/portal/alquileres/documentos"
              embeddedInPortal={true}
              digitalSignatureEnabled={initialData.portalConfig?.digitalSignatureEnabled ?? true}
              visibleDocTabs={[
                ...((initialData.portalConfig?.visibleSections.Presupuestos ?? true) ? (['quotes'] as const) : []),
                ...((initialData.portalConfig?.visibleSections.Proformas ?? true) ? (['proformas'] as const) : []),
                ...((initialData.portalConfig?.visibleSections.Contratos ?? true) ? (['contracts'] as const) : []),
                ...((initialData.portalConfig?.visibleSections.Abonos ?? true) ? (['creditNotes'] as const) : []),
                ...((initialData.portalConfig?.visibleSections.Facturas ?? true) ? (['invoices'] as const) : []),
              ]}
              companyName={data.organization.name}
            />
          </section>
        )}

        {activeTab === 'spaces' && initialData.spacesOverview && (
          <section className="space-y-4">
            <AlmacenEspaciosClient
              initialData={initialData.spacesOverview}
              apiBase="/api/portal/alquileres/espacios"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'stockOps' && initialData.stockOverview && (
          <section className="space-y-4">
            <AlmacenTransferenciasClient
              initialData={initialData.stockOverview}
              apiBase="/api/portal/alquileres/stock"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'calendar' && initialData.calendarOverview && (
          <section className="space-y-4">
            <AlmacenCalendarioClient
              initialData={initialData.calendarOverview}
              apiBase="/api/portal/alquileres/calendario"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'repairs' && initialData.repairsOverview && (
          <section className="space-y-4">
            <AlmacenReparacionesClient
              initialData={initialData.repairsOverview}
              apiBase="/api/portal/alquileres/reparaciones"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'cash' && initialData.treasuryAdvancedOverview && (
          <section className="space-y-4">
            <AlmacenCajaClient
              initialData={initialData.treasuryAdvancedOverview}
              apiBase="/api/portal/alquileres/tesoreria"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'forecast' && initialData.treasuryAdvancedOverview && initialData.consignmentsOverview && (
          <section className="space-y-4">
            <AlmacenPrevisionClient
              initialForecast={initialData.treasuryAdvancedOverview.forecast}
              initialConsignments={initialData.consignmentsOverview}
              consignmentsApiBase="/api/portal/alquileres/consignaciones"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'planner' && initialData.plannerOverview && (
          <section className="space-y-4">
            <AlmacenPlannerClient
              initialData={initialData.plannerOverview}
              apiBase="/api/portal/alquileres/planner"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'tasks' && initialData.tasksOverview && (
          <section className="space-y-4">
            <AlmacenTareasClient
              initialData={initialData.tasksOverview}
              apiBase="/api/portal/alquileres/tareas"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'services' && initialData.servicesOverview && (
          <section className="space-y-4">
            <AlmacenServiciosClient
              initialData={initialData.servicesOverview}
              apiBase="/api/portal/alquileres/servicios"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'crm' && initialData.crmOverview && (
          <section className="space-y-4">
            <AlmacenCrmClient
              initialData={initialData.crmOverview}
              apiBase="/api/portal/alquileres/crm"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'contacts' && initialData.contactsOverview && (
          <section className="space-y-4">
            <AlmacenContactosClient
              initialData={initialData.contactsOverview}
              apiBase="/api/portal/alquileres/contactos"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'files' && initialData.filesOverview && (
          <section className="space-y-4">
            <AlmacenArchivosClient
              initialData={initialData.filesOverview}
              apiBase="/api/portal/alquileres/archivos"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'inbox' && initialData.commsOverview && (
          <section className="space-y-4">
            <AlmacenBandejaClient
              initialData={initialData.commsOverview}
              apiBase="/api/portal/alquileres/comunicacion"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'workflows' && initialData.workflowsOverview && (
          <section className="space-y-4">
            <AlmacenWorkflowsClient
              initialData={initialData.workflowsOverview}
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'analytics' && initialData.analyticsOverview && (
          <section className="space-y-4">
            <AlmacenAnaliticaClient
              initialData={initialData.analyticsOverview}
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'skills' && initialData.skillsOverview && (
          <section className="space-y-4">
            <AlmacenAjustesIaClient
              initialData={initialData.skillsOverview}
              apiBase="/api/portal/alquileres/skills"
              embeddedInPortal={true}
            />
          </section>
        )}

        {activeTab === 'staff' && initialData.staffOverview && (
          <section className="space-y-4">
            <AlmacenPersonalClient
              initialData={initialData.staffOverview}
              apiBase="/api/portal/alquileres/personal"
              showAdminNav={false}
            />
          </section>
        )}

        {activeTab === 'purchasing' && initialData.purchasingOverview && (
          <section className="space-y-4">
            <AlmacenComprasClient
              initialData={initialData.purchasingOverview}
              apiBase="/api/portal/alquileres/compras"
              showAdminNav={false}
            />
          </section>
        )}

        {activeTab === 'finance' && initialData.financeOverview && initialData.portalConfig && (
          <section className="space-y-4">
            <AlmacenFinanzasClient
              initialData={initialData.financeOverview}
              initialPortalConfig={initialData.portalConfig}
              apiBase="/api/portal/alquileres/finanzas"
              portalConfigApi="/api/portal/alquileres/config"
              showAdminNav={false}
              readOnlyFinance={true}
            />
          </section>
        )}
      </main>

      {/* Modal: nuevo equipo */}
      {showNewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/50 p-4">
          <div className="w-full max-w-md rounded-none border border-black/15 bg-[#FFFFFF] p-6">
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <h2 className="text-[18px] font-semibold text-[#050609]">Nuevo equipo</h2>
              <button type="button" onClick={() => setShowNewItem(false)} aria-label="Cerrar" className="text-[#52565E] hover:text-[#050609]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateItem} className="mt-4 space-y-4">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">Modelo</label>
                <input
                  required
                  value={itemForm.modelName}
                  onChange={(e) => setItemForm((s) => ({ ...s, modelName: e.target.value }))}
                  className="mt-1 w-full rounded-[2px] border border-black/20 px-3 py-2 text-[14px] focus:border-[#E5412D] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">N.º de serie</label>
                  <input
                    required
                    value={itemForm.serialNumber}
                    onChange={(e) => setItemForm((s) => ({ ...s, serialNumber: e.target.value }))}
                    className="mt-1 w-full rounded-[2px] border border-black/20 px-3 py-2 text-[14px] focus:border-[#E5412D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">SKU (opcional)</label>
                  <input
                    value={itemForm.sku}
                    onChange={(e) => setItemForm((s) => ({ ...s, sku: e.target.value }))}
                    className="mt-1 w-full rounded-[2px] border border-black/20 px-3 py-2 text-[14px] focus:border-[#E5412D] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">Categoría</label>
                  <select
                    value={itemForm.category}
                    onChange={(e) => setItemForm((s) => ({ ...s, category: e.target.value }))}
                    className="mt-1 w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-2 py-2 text-[13px] focus:border-[#E5412D] focus:outline-none"
                  >
                    <option value="SOUND_PA">Sonido PA</option>
                    <option value="MIXER">Mesa</option>
                    <option value="MICROPHONE">Microfonía</option>
                    <option value="LIGHTING">Iluminación</option>
                    <option value="STAGING">Escenario</option>
                    <option value="VIDEO">Vídeo</option>
                    <option value="CABLE">Cableado</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">Cantidad</label>
                  <input
                    type="number"
                    min="1"
                    value={itemForm.quantityTotal}
                    onChange={(e) => setItemForm((s) => ({ ...s, quantityTotal: e.target.value }))}
                    className="mt-1 w-full rounded-[2px] border border-black/20 px-3 py-2 font-mono text-[14px] focus:border-[#E5412D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">Tarifa €/día</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={itemForm.dailyRateEuros}
                    onChange={(e) => setItemForm((s) => ({ ...s, dailyRateEuros: e.target.value }))}
                    className="mt-1 w-full rounded-[2px] border border-black/20 px-3 py-2 font-mono text-[14px] focus:border-[#E5412D] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewItem(false)}
                  className="rounded-[2px] border border-black/15 px-4 py-2 font-mono text-[11px] uppercase text-[#52565E]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-[11px] uppercase text-[#FFFFFF] disabled:opacity-50"
                >
                  {savingItem ? 'Guardando...' : 'Guardar equipo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: nuevo albarán */}
      {showNewAlbaran && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/50 p-4">
          <div className="w-full max-w-md rounded-none border border-black/15 bg-[#FFFFFF] p-6">
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <h2 className="text-[18px] font-semibold text-[#050609]">Nuevo albarán</h2>
              <button type="button" onClick={() => setShowNewAlbaran(false)} aria-label="Cerrar" className="text-[#52565E] hover:text-[#050609]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateAlbaran} className="mt-4 space-y-4">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">Origen</label>
                <input
                  required
                  value={albaranForm.originLabel}
                  onChange={(e) => setAlbaranForm((s) => ({ ...s, originLabel: e.target.value }))}
                  className="mt-1 w-full rounded-[2px] border border-black/20 px-3 py-2 text-[14px] focus:border-[#E5412D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">Destino</label>
                <input
                  required
                  value={albaranForm.destinationLabel}
                  onChange={(e) => setAlbaranForm((s) => ({ ...s, destinationLabel: e.target.value }))}
                  className="mt-1 w-full rounded-[2px] border border-black/20 px-3 py-2 text-[14px] focus:border-[#E5412D] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">Línea principal</label>
                  <input
                    required
                    value={albaranForm.itemName}
                    onChange={(e) => setAlbaranForm((s) => ({ ...s, itemName: e.target.value }))}
                    className="mt-1 w-full rounded-[2px] border border-black/20 px-3 py-2 text-[14px] focus:border-[#E5412D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">Cant.</label>
                  <input
                    type="number"
                    min="1"
                    value={albaranForm.itemQty}
                    onChange={(e) => setAlbaranForm((s) => ({ ...s, itemQty: e.target.value }))}
                    className="mt-1 w-full rounded-[2px] border border-black/20 px-3 py-2 font-mono text-[14px] focus:border-[#E5412D] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">Importe previsto (€)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={albaranForm.revenueEuros}
                  onChange={(e) => setAlbaranForm((s) => ({ ...s, revenueEuros: e.target.value }))}
                  className="mt-1 w-full rounded-[2px] border border-black/20 px-3 py-2 font-mono text-[14px] focus:border-[#E5412D] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewAlbaran(false)}
                  className="rounded-[2px] border border-black/15 px-4 py-2 font-mono text-[11px] uppercase text-[#52565E]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingAlbaran}
                  className="rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-[11px] uppercase text-[#FFFFFF] disabled:opacity-50"
                >
                  {savingAlbaran ? 'Emitiendo...' : 'Emitir albarán'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
