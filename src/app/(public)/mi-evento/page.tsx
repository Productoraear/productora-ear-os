import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import React from 'react';
import type { Metadata } from 'next';
import { MiEventoSuiteClient } from '@/components/mi-evento/MiEventoSuiteClient';
import { loadMiEventoState } from '@/lib/mi-evento/mi-evento-store';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';
import { SpectorReveal } from '@/components/spector/SpectorReveal';
import { SpectorMonoBadge } from '@/components/spector/SpectorMonoBadge';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/mi-evento",
    title: "Resumen de tu Evento Online en España | Productora EAR",
    description: "Resumen de tu Evento Online con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Resumen de tu Evento Online en España | Productora EAR",
  description: "Resumen de tu Evento Online con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/mi-evento",
  },
};

export default async function MiEventoPage(): Promise<React.JSX.Element> {
  const initialState = await loadMiEventoState('mi-boda-ear');

  return (
    <div className="spector-root pt-24 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <SpectorNavbar activePath="/mi-evento" />
      <main className="pt-10 pb-20">
        <div className="mx-auto max-w-[1440px] px-5 md:px-10 space-y-10">
          <header className="border-b border-white/15 pb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <SpectorMonoBadge variant="accent">
                Suite Cliente · Control Integral del Evento
              </SpectorMonoBadge>
              <h1 className="mt-3 text-[36px] sm:text-[58px] lg:text-[78px] font-normal leading-[0.98] tracking-[-0.05em] text-[#F2F2F2]">
                Tu evento en un <span className="text-[#F94137]">centro vivo</span>
              </h1>
            </div>
            <p className="max-w-md text-[16px] leading-[1.5] text-[#ADADAD]">
              Empieza sin crear cuenta y sincroniza cuando quieras con tu presupuesto, mesas y álbum QR.
            </p>
          </header>

          <SpectorReveal immediate>
            <MiEventoSuiteClient initialState={initialState} />
          </SpectorReveal>
        </div>
      </main>
      <SpectorFooter sourceRoute="/mi-evento" />
    </div>
  );
}
