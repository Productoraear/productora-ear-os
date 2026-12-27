'use client';

import React from 'react';
import Link from 'next/link';
import { ShoppingBag } from 'lucide-react';
import { useCart } from '@/components/checkout/CartContext';

export type SpectorActivePath =
  | '/'
  | '/proveedores'
  | '/nosotros'
  | '/lab'
  | '/presupuesto'
  | '/contacto'
  | '/bodas'
  | '/artistas'
  | '/empresarios'
  | '/mi-evento'
  | '/seating-planner'
  | '/reservar/solista'
  | '/b2g'
  | '/ayuntamientos'
  | '/vimume';

interface SpectorNavbarProps {
  activePath?: SpectorActivePath;
  standalone?: boolean;
}

const LINKS: ReadonlyArray<{
  label: string;
  href: '/proveedores' | '/vimume' | '/nosotros' | '/presupuesto' | '/contacto';
}> = [
  { label: 'Proveedores', href: '/proveedores' },
  { label: 'Proyectos', href: '/vimume' },
  { label: 'Nosotros', href: '/nosotros' },
  { label: 'Presupuesto', href: '/presupuesto' },
  { label: 'Contacto', href: '/contacto' },
];

export function SpectorNavbar({ activePath, standalone = false }: SpectorNavbarProps): React.JSX.Element | null {
  const { totalItemsCount, setIsOpen } = useCart();

  // SovereignNavbar ya renderiza la única cabecera unificada Spector PRO en el layout global.
  // Evita apilar dos barras de navegación en las páginas públicas.
  if (!standalone) {
    return null;
  }

  return (
    <div
      className="w-full bg-[#050609]/95 backdrop-blur-[6px] border-b border-white/10"
      data-spector-navbar="true"
    >
      <div className="mx-auto max-w-[1440px] h-14 px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-3">
        <Link
          href="/"
          className="hidden sm:inline-block text-[14px] font-bold tracking-[0.08em] uppercase text-[#F2F2F2] whitespace-nowrap shrink-0"
        >
          {activePath === '/vimume' ? 'VIMUME' : 'PRODUCTORA EAR'}
        </Link>

        <div
          className="flex items-center gap-3 sm:gap-6 overflow-x-auto min-w-0"
          role="navigation"
          aria-label="Navegación editorial"
        >
          {LINKS.map((item) => {
            const isActive = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-[13px] sm:text-[14px] tracking-[-0.02em] whitespace-nowrap transition-colors ${
                  isActive
                    ? 'text-[#E5412D]'
                    : 'text-[#F2F2F2]/85 hover:text-[#E5412D]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        <button
          type="button"
          data-testid="spector-cart-trigger"
          onClick={() => setIsOpen(true)}
          aria-label={`Abrir Tu Evento (${totalItemsCount} servicios)`}
          className="spector-mono inline-flex shrink-0 items-center gap-1.5 rounded-[2px] border border-[#E5412D]/70 bg-[#E5412D]/10 px-2 sm:px-3 py-1.5 text-[12px] uppercase tracking-[0.06em] text-[#F2F2F2] hover:bg-[#E5412D] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
        >
          <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Tu Evento ({totalItemsCount})</span>
          <span className="sm:hidden">({totalItemsCount})</span>
        </button>
      </div>
    </div>
  );
}
