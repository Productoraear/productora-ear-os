'use client';

import React from 'react';
import Link from 'next/link';
import { Search, ShoppingBag } from 'lucide-react';
import { useCart } from '@/components/checkout/CartContext';
import { OPEN_COMMAND_PALETTE_EVENT } from '@/components/search/PublicCommandPalette';

export type SpectorActivePath =
  | '/'
  | '/servicios'
  | '/proveedores'
  | '/nosotros'
  | '/lab'
  | '/presupuesto'
  | '/contacto'
  | '/bodas'
  | '/mariachis'
  | '/arsenal/luces-navidad'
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
  href:
    | '/servicios'
    | '/bodas'
    | '/mariachis'
    | '/arsenal/luces-navidad'
    | '/artistas'
    | '/presupuesto';
}> = [
  { label: 'Servicios', href: '/servicios' },
  { label: 'Bodas', href: '/bodas' },
  { label: 'Mariachis', href: '/mariachis' },
  { label: 'Luces & Sonido', href: '/arsenal/luces-navidad' },
  { label: 'Artistas', href: '/artistas' },
  { label: 'Presupuesto', href: '/presupuesto' },
];

export function SpectorNavbar({ activePath, standalone = false }: SpectorNavbarProps): React.JSX.Element | null {
  const { totalItemsCount, setIsOpen } = useCart();

  // SovereignNavbar ya renderiza la única cabecera unificada en el layout global.
  // Evita apilar dos barras de navegación en las páginas públicas.
  if (!standalone) {
    return null;
  }

  const openPalette = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
    }
  };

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
          className="flex items-center gap-3 sm:gap-4 overflow-x-auto min-w-0"
          role="navigation"
          aria-label="Navegación editorial"
        >
          {LINKS.map((item) => {
            const isActive = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-[13px] tracking-[-0.01em] whitespace-nowrap transition-colors ${
                  isActive
                    ? 'text-[#E5412D]'
                    : 'text-[#F2F2F2]/85 hover:text-[#E5412D]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/b2g"
            className="spector-mono inline-flex items-center rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-2 py-1 text-[10px] uppercase tracking-[0.08em] text-[#FFEEC8] hover:border-[#FFEEC8] whitespace-nowrap"
          >
            Instituciones · B2G
          </Link>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={openPalette}
            aria-label="Buscar en el catálogo (Ctrl+K)"
            className="spector-mono inline-flex items-center gap-1 rounded-[2px] border border-white/15 bg-white/5 px-2 py-1.5 text-[11px] text-[#F2F2F2] hover:border-[#E5412D] whitespace-nowrap cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Ctrl+K</span>
          </button>

          <button
            type="button"
            data-testid="spector-cart-trigger"
            onClick={() => setIsOpen(true)}
            aria-label={`Abrir Tu Evento (${totalItemsCount} servicios)`}
            className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] border border-[#E5412D]/70 bg-[#E5412D]/10 px-2 sm:px-3 py-1.5 text-[11px] uppercase tracking-[0.06em] text-[#F2F2F2] hover:bg-[#E5412D] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Tu Evento ({totalItemsCount})</span>
            <span className="sm:hidden">({totalItemsCount})</span>
          </button>

          <Link
            href="/reclamar-perfil"
            className="hidden lg:inline-flex spector-mono rounded-[2px] border border-white/15 px-2.5 py-1.5 text-[11px] uppercase tracking-[0.06em] text-[#F2F2F2]/80 hover:border-[#E5412D] whitespace-nowrap"
          >
            Soy Proveedor
          </Link>

          <Link
            href="/login"
            className="hidden lg:inline-flex spector-mono rounded-[2px] bg-[#E5412D] px-2.5 py-1.5 text-[11px] uppercase tracking-[0.06em] text-white hover:bg-[#c83523] whitespace-nowrap"
          >
            Entrar / Mi Evento
          </Link>
        </div>
      </div>
    </div>
  );
}
