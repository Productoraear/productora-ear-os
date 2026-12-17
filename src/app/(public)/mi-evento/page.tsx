import React from 'react';
import type { Metadata } from 'next';
import { MiEventoSuiteClient } from '@/components/mi-evento/MiEventoSuiteClient';
import { loadMiEventoState } from '@/lib/mi-evento/mi-evento-store';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mi Evento · Centro Integral de Organización | Productora EAR',
  description:
    'Organiza tu boda o evento corporativo sin registro previo: checklist adaptativo, comparador privado multi-tier, invitados con 9 alérgenos, seating sincronizado y álbum QR.',
  alternates: {
    canonical: 'https://www.productoraear.com/mi-evento',
  },
};

export default async function MiEventoPage(): Promise<React.JSX.Element> {
  const initialState = await loadMiEventoState('mi-boda-ear');

  return (
    <main className="min-h-screen bg-[#080807] pt-28 pb-24 text-[#FFFBF2]">
      <div className="mx-auto max-w-[1440px] px-5 md:px-12 lg:px-16 space-y-10">
        <header className="border-b border-white/10 pb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
              Suite Cliente · Control Integral del Evento
            </p>
            <h1 className="mt-1 font-serif text-3xl text-[#FFFBF2] md:text-5xl">
              Tu evento en un solo <span className="italic text-[#FFEEC8]">centro vivo</span>
            </h1>
          </div>
          <p className="max-w-md text-xs sm:text-sm text-[#BDBAB3]">
            Empieza sin crear cuenta y sincroniza cuando quieras con tu presupuesto, mesas y álbum QR en WebP.
          </p>
        </header>

        <MiEventoSuiteClient initialState={initialState} />
      </div>
    </main>
  );
}
