'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, ShoppingBag } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSovereignRole } from '@/shared/hooks/useSovereignRole';
import { MOBILE_MENU_EVENT } from '@/lib/config/sovereign-navigation';
import { useCart } from '@/components/checkout/CartContext';

interface NavLinkItem {
  readonly label: string;
  readonly href: string;
}

const PUBLIC_NAV_LINKS: readonly NavLinkItem[] = [
  { label: 'Proveedores', href: '/proveedores' },
  { label: 'Proyectos', href: '/vimume' },
  { label: 'Nosotros', href: '/nosotros' },
  { label: 'Presupuesto', href: '/presupuesto' },
  { label: 'Contacto', href: '/contacto' },
];

const SovereignNavbar = () => {
  const pathname = usePathname() || '/';
  const { isAdmin } = useSovereignRole();
  const { totalItemsCount, setIsOpen: setCartOpen } = useCart();

  const isPrivateZone =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/panel') ||
    pathname.startsWith('/portal') ||
    pathname === '/pro' ||
    pathname.startsWith('/pro/') ||
    pathname.startsWith('/emp-menu') ||
    pathname.startsWith('/fincasparaboda') ||
    pathname.startsWith('/despeinadas');

  if (isPrivateZone) {
    return null;
  }

  return (
    <header className="spector-root fixed top-0 left-0 w-full z-[100] bg-black/95 backdrop-blur-2xl border-b border-white/10 px-3 sm:px-6 lg:px-10 py-2.5 sm:py-3">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2 sm:gap-4">
        <Link href="/" className="flex items-center gap-2 shrink-0 min-w-0">
          <img
            src={
              pathname.startsWith('/vimume')
                ? '/images/brand/colibri_isotipo.png'
                : '/images/brand/ear_logo_official_diamond.png'
            }
            alt={pathname.startsWith('/vimume') ? 'VIMUME' : 'Productora EAR'}
            width={28}
            height={28}
            className="h-7 w-7 sm:h-8 sm:w-8 rounded-[2px] object-cover border border-white/15 bg-black shrink-0"
          />
          <span className="text-[13px] sm:text-[14px] font-bold tracking-[0.06em] uppercase text-[#F2F2F2] whitespace-nowrap">
            {pathname.startsWith('/vimume') ? 'VIMUME' : 'PRODUCTORA EAR'}
          </span>
        </Link>

        <nav
          aria-label="Navegación principal"
          className="hidden lg:flex items-center gap-1"
        >
          {PUBLIC_NAV_LINKS.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'px-3.5 py-2 text-[14px] tracking-[-0.02em] transition-colors whitespace-nowrap',
                  active
                    ? 'text-[#E5412D]'
                    : 'text-[#F2F2F2]/85 hover:text-[#E5412D]',
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            id="ear-cart-trigger"
            data-testid="spector-cart-trigger"
            onClick={() => setCartOpen(true)}
            aria-label={`Abrir Tu Evento (${totalItemsCount} servicios)`}
            className="spector-mono ml-2 inline-flex items-center gap-1.5 rounded-[2px] border border-[#E5412D]/70 bg-[#E5412D]/10 px-3 py-2 text-[12px] uppercase tracking-[0.08em] text-[#F2F2F2] hover:bg-[#E5412D] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag size={13} aria-hidden="true" />
            <span>Tu Evento ({totalItemsCount})</span>
          </button>
          <Link
            href="/reclamar-perfil"
            className="spector-mono ml-1 rounded-[2px] px-3 py-2 border border-white/15 text-[11px] uppercase tracking-[0.08em] text-[#ADADAD] hover:border-[#E5412D] hover:text-[#F2F2F2] transition-colors whitespace-nowrap"
          >
            Soy Profesional
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 lg:hidden shrink-0">
          <button
            type="button"
            data-testid="cart-trigger-mobile"
            onClick={() => setCartOpen(true)}
            aria-label={`Abrir Tu Evento (${totalItemsCount} servicios)`}
            className="spector-mono inline-flex items-center gap-1 rounded-[2px] border border-[#E5412D]/70 bg-[#E5412D]/10 px-2 py-2 text-[12px] text-[#F2F2F2] hover:bg-[#E5412D] whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag size={13} aria-hidden="true" />
            <span>({totalItemsCount})</span>
          </button>
          {isAdmin && (
            <Link
              href="/admin"
              className="rounded-[2px] px-2 py-1.5 bg-[#E5412D] text-white spector-mono text-[11px] font-bold uppercase"
            >
              Admin
            </Link>
          )}
          <button
            type="button"
            aria-label="Abrir menú de navegación"
            aria-controls="ear-mobile-menu-sheet"
            className="flex h-9 w-9 items-center justify-center rounded-[2px] border border-white/15 text-[#F2F2F2] hover:border-[#E5412D]"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent(MOBILE_MENU_EVENT));
              }
            }}
          >
            <Menu size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};

export default SovereignNavbar;
