import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import ChauffeurVipView from '@/features/chauffeur/ui/ChauffeurVipView';
import { ServiciosCopyPhoneButton } from '@/components/servicios/ServiciosCopyPhoneButton';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/servicios/transporte-vip',
    title: 'Transporte VIP para Eventos en España | Productora EAR',
    description:
      'Chófer privado, berlinas ejecutivas, coches clásicos y traslados para bodas y eventos corporativos en toda España con presupuesto cerrado hoy.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/servicios/transporte-vip',
  },
};

export default function TransporteVipPage(): React.JSX.Element {
  return (
    <main className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <ChauffeurVipView location="Madrid" />
      <section className="mx-auto max-w-[1440px] px-5 pb-16 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border border-white/15 bg-[#0D0F14] p-6">
          <p className="spector-mono text-xs text-[#ADADAD]">
            Integra traslados privados, coches clásicos o autobuses en tu presupuesto cerrado.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/presupuesto?vertical=SERVICIOS_COMPLEMENTARIOS&subsector=transporte&provincia=Madrid"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
            >
              <span>Presupuesto cerrado</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/proveedores?vertical=SERVICIOS_COMPLEMENTARIOS&subsector=transporte&provincia=Madrid"
              className="spector-mono inline-flex min-h-[44px] items-center rounded-[2px] border border-white/20 px-5 py-3 text-xs uppercase tracking-[0.08em] text-[#F2F2F2] hover:border-[#FFEEC8] hover:text-[#FFEEC8] transition-colors"
            >
              Ver flota en catálogo
            </Link>
            <ServiciosCopyPhoneButton variant="dark" />
          </div>
        </div>
      </section>
    </main>
  );
}
