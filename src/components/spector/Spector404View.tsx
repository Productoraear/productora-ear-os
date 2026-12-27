import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SpectorNavbar } from './SpectorNavbar';
import { SpectorFooter } from './SpectorFooter';

export function Spector404View(): React.JSX.Element {
  return (
    <div className="spector-root min-h-screen bg-[#FFFFFF] text-[#262A2D] flex flex-col justify-between">
      <SpectorNavbar />

      <main className="mx-auto max-w-[1440px] w-full px-6 lg:px-10 py-20 lg:py-28 flex-1 flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 w-full items-center">
          <div className="lg:col-span-8 space-y-8">
            <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#E5412D]">
              Error 404 · Ruta no disponible
            </p>
            <h1 className="text-[44px] sm:text-[68px] lg:text-[96px] font-normal leading-[0.98] tracking-[-0.06em] text-[#262A2D]">
              Hasta los mejores sistemas necesitan una pausa. Esta ruta no existe.
            </h1>

            <div className="flex flex-wrap items-center gap-6 pt-2">
              <Link
                href="/"
                className="inline-flex items-center gap-3 text-[20px] font-medium tracking-[-0.03em] text-[#262A2D] hover:text-[#E5412D] transition-colors"
              >
                <span>Volver al inicio</span>
                <ArrowRight className="w-5 h-5 text-[#E5412D]" />
              </Link>
              <Link
                href="/proveedores"
                className="spector-mono text-[12px] uppercase tracking-[0.06em] underline hover:text-[#E5412D]"
              >
                Proveedores
              </Link>
              <Link
                href="/presupuesto"
                className="spector-mono text-[12px] uppercase tracking-[0.06em] underline hover:text-[#E5412D]"
              >
                Presupuesto
              </Link>
              <Link
                href="/mariachis"
                className="spector-mono text-[12px] uppercase tracking-[0.06em] underline hover:text-[#E5412D]"
              >
                Mariachis
              </Link>
            </div>
          </div>

          <div className="lg:col-span-4 flex lg:justify-end">
            <div className="text-[120px] sm:text-[180px] leading-none font-normal tracking-[-0.08em] text-[#050609]/10 select-none">
              404<span className="text-[#E5412D]">*</span>
            </div>
          </div>
        </div>
      </main>

      <SpectorFooter sourceRoute="/404" />
    </div>
  );
}
