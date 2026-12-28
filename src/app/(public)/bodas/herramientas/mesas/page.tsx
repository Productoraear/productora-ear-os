import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, LayoutGrid } from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import MesaMaestroSClass from '@/features/bodas/ui/MesaMaestroSClass';
import { BodasCopyPhoneButton } from '@/components/bodas/BodasCopyPhoneButton';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/bodas/herramientas/mesas',
    title: 'Gestión de Mesas de Boda en España | Productora EAR',
    description:
      'Organiza el plano visual de mesas de tu boda con arrastrar y soltar, control de aforo por grupos y exportación lista para la finca sin coste.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/bodas/herramientas/mesas',
  },
};

export default function MesasHerramientaPage(): React.JSX.Element {
  return (
    <main className="spector-root min-h-screen w-full overflow-x-clip bg-[#050609] pt-24 pb-20 text-[#F2F2F2]">
      <div className="mx-auto max-w-[1440px] space-y-10 px-5 sm:px-6 lg:px-10">
        <header className="space-y-5 border-b border-white/10 pb-8">
          <Link
            href="/bodas"
            className="spector-mono inline-flex items-center gap-2 text-xs uppercase tracking-[0.08em] text-[#ADADAD] hover:text-[#E5412D] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Bodas</span>
          </Link>

          <p className="spector-mono inline-flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Herramienta gratuita · Distribución</span>
          </p>

          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="space-y-3">
              <h1 className="text-[clamp(36px,5vw,64px)] font-semibold leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
                Gestión de mesas de boda
              </h1>
              <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[#ADADAD]">
                Plano visual de mesas con arrastrar y soltar, organización por grupos, control de aforo y exportación lista para la finca.
              </p>
            </div>
            <BodasCopyPhoneButton variant="dark" />
          </div>
        </header>

        <MesaMaestroSClass />

        <p className="spector-mono text-center text-[11px] uppercase tracking-[0.12em] text-[#ADADAD]">
          Guardado automático en tu navegador · Organización por grupos · Plano listo para imprimir
        </p>
      </div>
    </main>
  );
}
