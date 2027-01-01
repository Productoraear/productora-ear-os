'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  BarChart3,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  ClipboardCheck,
  Contact2,
  FileSpreadsheet,
  Folder,
  FolderKanban,
  Kanban,
  Landmark,
  Layers,
  MessageSquare,
  Package,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  Workflow,
  Wrench,
} from 'lucide-react';

export type AlmacenTabId =
  | 'inventario'
  | 'kits'
  | 'espacios'
  | 'transferencias'
  | 'calendario'
  | 'proyectos'
  | 'trabajos'
  | 'conflictos'
  | 'albaranes'
  | 'incidencias'
  | 'reparaciones'
  | 'flota'
  | 'personal'
  | 'compras'
  | 'importar'
  | 'finanzas'
  | 'caja'
  | 'prevision'
  | 'planner'
  | 'agenda'
  | 'tareas'
  | 'servicios'
  | 'crm'
  | 'contactos'
  | 'archivos'
  | 'bandeja'
  | 'workflows'
  | 'analitica';

const TABS: ReadonlyArray<{
  id: AlmacenTabId;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'proyectos', label: 'Proyectos', href: '/admin/almacen/proyectos', icon: FolderKanban },
  { id: 'trabajos', label: 'Trabajos & Docs', href: '/admin/almacen/trabajos', icon: Briefcase },
  { id: 'inventario', label: 'Inventario QR', href: '/admin/almacen', icon: Package },
  { id: 'kits', label: 'Kits & Packs', href: '/admin/almacen/kits', icon: Layers },
  { id: 'espacios', label: 'Espacios & Almacenes', href: '/admin/almacen/espacios', icon: Building2 },
  { id: 'transferencias', label: 'Stock & Traslados', href: '/admin/almacen/transferencias', icon: ArrowLeftRight },
  { id: 'calendario', label: 'Calendario', href: '/admin/almacen/calendario', icon: CalendarRange },
  { id: 'conflictos', label: 'Conflictos & Subalquileres', href: '/admin/almacen/conflictos', icon: AlertTriangle },
  { id: 'albaranes', label: 'Albaranes & Firmas', href: '/admin/almacen/albaranes', icon: ClipboardCheck },
  { id: 'incidencias', label: 'Incidencias & Daños', href: '/admin/almacen/incidencias', icon: Wrench },
  { id: 'reparaciones', label: 'Reparaciones', href: '/admin/almacen/reparaciones', icon: Wrench },
  { id: 'flota', label: 'Flota ITV', href: '/admin/almacen/flota', icon: Truck },
  { id: 'personal', label: 'Personal & Roles', href: '/admin/almacen/personal', icon: Users },
  { id: 'compras', label: 'Compras & Bajas', href: '/admin/almacen/compras', icon: ShoppingCart },
  { id: 'importar', label: 'Importar CSV/XLSX', href: '/admin/almacen/importar', icon: FileSpreadsheet },
  { id: 'finanzas', label: 'Finanzas & SEPA', href: '/admin/almacen/finanzas', icon: Landmark },
  { id: 'caja', label: 'Caja & Arqueos', href: '/admin/almacen/caja', icon: Banknote },
  { id: 'prevision', label: 'Previsión & Consignas', href: '/admin/almacen/prevision', icon: TrendingUp },
  { id: 'planner', label: 'Planner Gantt', href: '/admin/almacen/planner', icon: CalendarDays },
  { id: 'agenda', label: 'Agenda', href: '/admin/almacen/agenda', icon: CalendarClock },
  { id: 'tareas', label: 'Tareas', href: '/admin/almacen/tareas', icon: CheckSquare },
  { id: 'servicios', label: 'Servicios', href: '/admin/almacen/servicios', icon: Briefcase },
  { id: 'crm', label: 'CRM Pipeline', href: '/admin/almacen/crm', icon: Kanban },
  { id: 'contactos', label: 'Contactos', href: '/admin/almacen/contactos', icon: Contact2 },
  { id: 'archivos', label: 'Archivos (13)', href: '/admin/almacen/archivos', icon: Folder },
  { id: 'bandeja', label: 'Bandeja & Chat', href: '/admin/almacen/bandeja', icon: MessageSquare },
  { id: 'workflows', label: 'Workflows (68)', href: '/admin/almacen/workflows', icon: Workflow },
  { id: 'analitica', label: 'Analítica', href: '/admin/almacen/analitica', icon: BarChart3 },
];

export function AlmacenSubNav({ active }: { active: AlmacenTabId }) {
  return (
    <nav aria-label="Secciones de Almacén y Flota" className="mt-3 flex flex-wrap gap-2">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.id === active;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 font-mono text-xs uppercase tracking-[0.06em] transition-colors ${
              isActive
                ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                : 'border-black/15 bg-[#FFFFFF] text-[#52565E] hover:border-[#E5412D] hover:text-[#050609]'
            }`}
          >
            <Icon strokeWidth={1.5} className={`h-3.5 w-3.5 ${isActive ? 'text-[#FFEEC8]' : 'text-[#E5412D]'}`} />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
