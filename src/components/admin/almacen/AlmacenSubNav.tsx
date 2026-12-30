'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ClipboardCheck,
  Layers,
  Package,
  Truck,
  Wrench,
} from 'lucide-react';

export type AlmacenTabId =
  | 'inventario'
  | 'kits'
  | 'conflictos'
  | 'albaranes'
  | 'incidencias'
  | 'flota';

const TABS: ReadonlyArray<{
  id: AlmacenTabId;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'inventario', label: 'Inventario QR', href: '/admin/almacen', icon: Package },
  { id: 'kits', label: 'Kits & Packs', href: '/admin/almacen/kits', icon: Layers },
  { id: 'conflictos', label: 'Conflictos & Subalquileres', href: '/admin/almacen/conflictos', icon: AlertTriangle },
  { id: 'albaranes', label: 'Albaranes & Firmas', href: '/admin/almacen/albaranes', icon: ClipboardCheck },
  { id: 'incidencias', label: 'Incidencias & Daños', href: '/admin/almacen/incidencias', icon: Wrench },
  { id: 'flota', label: 'Flota ITV', href: '/admin/almacen/flota', icon: Truck },
];

export function AlmacenSubNav({ active }: { active: AlmacenTabId }) {
  return (
    <nav aria-label="Secciones de Almacén EAR OS" className="mt-3 flex flex-wrap gap-2">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.id === active;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 font-mono text-xs transition-colors ${
              isActive
                ? 'border-[#FFEEC8]/60 bg-[#FFEEC8]/15 font-semibold text-[#FFEEC8]'
                : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500 hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
