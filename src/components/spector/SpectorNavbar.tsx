'use client';

import React from 'react';
import Link from 'next/link';

interface SpectorNavbarProps {
  activePath?: '/' | '/proveedores' | '/nosotros' | '/lab' | '/presupuesto' | '/contacto';
}

const LINKS: ReadonlyArray<{
  label: string;
  href: '/proveedores' | '/nosotros' | '/lab' | '/presupuesto' | '/contacto';
}> = [
  { label: 'Proyectos', href: '/proveedores' },
  { label: 'Nosotros', href: '/nosotros' },
  { label: 'Lab', href: '/lab' },
  { label: 'Presupuesto', href: '/presupuesto' },
  { label: 'Contacto', href: '/contacto' },
];

export function SpectorNavbar({ activePath }: SpectorNavbarProps): React.JSX.Element {
  return (
    <div
      className="w-full bg-[#050609]/90 backdrop-blur-[6px] border-b border-white/10"
      data-spector-navbar="true"
    >
      <div className="mx-auto max-w-[1440px] h-14 px-4 sm:px-6 lg:px-10 flex items-center justify-center sm:justify-between gap-4">
        <Link
          href="/"
          className="hidden sm:inline-block text-[14px] font-bold tracking-[0.08em] uppercase text-[#F2F2F2] whitespace-nowrap shrink-0"
        >
          PRODUCTORA EAR<span className="text-[#F94137]">*</span>
        </Link>

        <div className="flex items-center gap-3.5 sm:gap-7 overflow-x-auto" role="navigation" aria-label="Navegación editorial">
          {LINKS.map((item) => {
            const isActive = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-[13px] sm:text-[14px] tracking-[-0.02em] whitespace-nowrap transition-colors ${
                  isActive
                    ? 'text-[#F94137]'
                    : 'text-[#F2F2F2]/85 hover:text-[#F94137]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
