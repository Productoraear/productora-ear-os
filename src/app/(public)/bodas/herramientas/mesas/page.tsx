import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, LayoutGrid } from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import SeatingPlanner from '@/components/seating/SeatingPlanner';
import { BodasCopyPhoneButton } from '@/components/bodas/BodasCopyPhoneButton';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/bodas/herramientas/mesas',
    title: 'Gestión de Mesas de Boda en España | Productora EAR',
    description:
      'Organiza el plano visual de mesas de tu boda en vista 2D/3D con modo enfoque por mesa, alérgenos y exportación A4/SVG lista para la finca sin coste.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/bodas/herramientas/mesas',
  },
};

const SEATING_PLANNER_CATALOG_VALUE_EUR = 190;
const EUR_FORMAT = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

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
            <span>Herramienta unificada · Vista 2D / 3D y Modo Enfoque</span>
          </p>

          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="space-y-3">
              <h1 className="text-[clamp(36px,5vw,64px)] font-normal leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
                Gestión de mesas de boda
              </h1>
              <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[#ADADAD]">
                Alterna entre plano cenital 2D y perspectiva 3D. Pulsa cualquier mesa para abrir el modo enfoque
                individual, gestionar plazas de 2 a 12, invitados y 9 alérgenos, y exportar la hoja A4/SVG para la finca.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/presupuesto?pax=100"
                className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-4 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c93523] transition-colors"
              >
                Pasar a presupuesto <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <BodasCopyPhoneButton variant="dark" />
            </div>
          </div>
        </header>

        <div id="plano" className="rounded-[2px] border border-white/15 bg-[#0D0F14] p-2 sm:p-4">
          <SeatingPlanner
            initialPax={100}
            initialVenueCapacity={0}
            initialShape="round"
            initialEventName=""
            catalogValueEur={EUR_FORMAT.format(SEATING_PLANNER_CATALOG_VALUE_EUR)}
            depositEur={EUR_FORMAT.format(DEPOSITO_STRIPE_EUR)}
            phoneE164={CENTRALITA_EAR_OS}
          />
        </div>

        <p className="spector-mono text-center text-[11px] uppercase tracking-[0.12em] text-[#ADADAD]">
          Guardado automático en tu navegador · 9 alérgenos (0,00 €) · Plano A4 y SVG listo para sala y cocina
        </p>
      </div>
    </main>
  );
}
