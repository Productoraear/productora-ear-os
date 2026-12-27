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
  { label: 'Bodas', href: '/bodas' },
  { label: 'Proveedores', href: '/proveedores' },
  { label: 'Mariachis', href: '/mariachis' },
  { label: 'Mesas', href: '/seating-planner' },
  { label: 'Presupuesto', href: '/presupuesto' },
];

const INSTITUTIONAL_NAV_LINKS: readonly NavLinkItem[] = [
  { label: 'Servicios', href: '/servicios' },
  { label: 'Proveedores', href: '/proveedores' },
  { label: 'Mariachis', href: '/mariachis' },
  { label: 'Mesas', href: '/seating-planner' },
  { label: 'Presupuesto', href: '/presupuesto' },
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
    pathname.startsWith('/fincasparaboda');

  if (isPrivateZone) {
    return null;
  }

  const isInstitutionalOrHealth =
    pathname.startsWith('/b2g') ||
    pathname.startsWith('/ayuntamientos') ||
    pathname.startsWith('/vimume');

  const navLinks = isInstitutionalOrHealth ? INSTITUTIONAL_NAV_LINKS : PUBLIC_NAV_LINKS;

  return (
    <header className="fixed top-0 left-0 w-full z-[100] bg-black/95 backdrop-blur-2xl border-b border-white/10 px-4 py-3 md:px-8">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <img
            src={
              pathname.startsWith('/vimume')
                ? '/images/brand/colibri_isotipo.png'
                : '/images/brand/ear_logo_official_diamond.png'
            }
            alt={pathname.startsWith('/vimume') ? 'VIMUME' : 'Productora EAR'}
            width={32}
            height={32}
            className="h-8 w-8 rounded-lg object-cover border border-white/15 bg-black"
          />
          <span className="text-sm font-black font-syne tracking-tight text-white whitespace-nowrap">
            {pathname.startsWith('/vimume') ? (
              <>
                VIMUME <span className="text-[#FFEEC8]">OS</span>
              </>
            ) : (
              <>
                PRODUCTORA <span className="text-[#E5412D]">EAR</span>
              </>
            )}
          </span>
        </Link>

        <nav
          aria-label="Navegación principal"
          className="hidden lg:flex items-center gap-1"
        >
          {navLinks.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const isBudget = item.href === '/presupuesto';
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'px-3.5 py-2 rounded-[2px] font-mono text-xs uppercase tracking-[0.12em] transition-colors whitespace-nowrap',
                  isBudget
                    ? 'border border-[#FFEEC8]/60 bg-[#FFEEC8]/10 text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807]'
                    : active
                      ? 'bg-white/10 text-[#FFFBF2]'
                      : 'text-[#C9C4B8] hover:text-[#FFFBF2] hover:bg-white/5',
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            id="ear-cart-trigger"
            data-testid="cart-trigger"
            onClick={() => setCartOpen(true)}
            aria-label={`Abrir Tu Evento (${totalItemsCount} servicios)`}
            className="ml-2 inline-flex items-center gap-1.5 px-3 py-2 rounded-[2px] border border-[#FFEEC8]/60 bg-[#FFEEC8]/10 font-mono text-[11px] uppercase tracking-[0.1em] text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807] transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag size={13} aria-hidden="true" />
            <span>Tu Evento ({totalItemsCount})</span>
          </button>
          <Link
            href="/reclamar-perfil"
            className="ml-1 px-3 py-2 rounded-[2px] border border-white/15 font-mono text-[11px] uppercase tracking-[0.1em] text-[#BDBAB3] hover:border-[#FFEEC8]/60 hover:text-[#FFEEC8] transition-colors whitespace-nowrap"
          >
            Soy Profesional
          </Link>
        </nav>

        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            data-testid="cart-trigger-mobile"
            onClick={() => setCartOpen(true)}
            aria-label={`Abrir Tu Evento (${totalItemsCount} servicios)`}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[2px] border border-[#FFEEC8]/60 bg-[#FFEEC8]/10 font-mono text-[10px] uppercase tracking-[0.08em] text-[#FFEEC8] whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag size={13} aria-hidden="true" />
            <span>Tu Evento ({totalItemsCount})</span>
          </button>
          {isAdmin && (
            <Link
              href="/admin"
              className="px-3 py-1.5 rounded-[2px] bg-[#E5412D] text-white font-mono text-[11px] font-bold uppercase"
            >
              Admin
            </Link>
          )}
          <button
            type="button"
            aria-label="Abrir menú de navegación"
            aria-controls="ear-mobile-menu-sheet"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-white hover:border-[#FFEEC8]"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent(MOBILE_MENU_EVENT));
              }
            }}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};

export default SovereignNavbar;
