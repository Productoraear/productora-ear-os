import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { Metadata } from 'next';
import Link from 'next/link';
import ChauffeurVipView from '@/features/chauffeur/ui/ChauffeurVipView';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/servicios/transporte-vip",
    title: "Transporte VIP para Eventos en España | Productora EAR",
    description: "Transporte VIP para Eventos con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Transporte VIP para Eventos en España | Productora EAR",
  description: "Transporte VIP para Eventos con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/servicios/transporte-vip",
  },
};

export default function TransporteVipPage() {
  return (
    <main className="min-h-screen bg-[#080807] text-[#FFFBF2]">
      <ChauffeurVipView location="Madrid" />
      <section className="mx-auto max-w-[1440px] px-5 pb-16 md:px-12 lg:px-16">
        <div className="flex flex-wrap items-center justify-between gap-4 border border-[#2B2A26] bg-[#11110F] p-6">
          <p className="font-mono text-xs text-[#D6D3CC]">
            Integra traslados VIP, coches clásicos o autobuses en tu presupuesto cerrado.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/presupuesto?vertical=SERVICIOS_COMPLEMENTARIOS&subsector=transporte&provincia=Madrid"
              className="rounded-[2px] bg-[#FFEEC8] px-4 py-2 font-mono text-xs font-semibold uppercase text-[#080807] hover:bg-[#FFEEC8]"
            >
              Presupuesto gratis
            </Link>
            <Link
              href="/proveedores?vertical=SERVICIOS_COMPLEMENTARIOS&subsector=transporte&provincia=Madrid"
              className="rounded-[2px] border border-[#4A473F] px-4 py-2 font-mono text-xs uppercase text-[#FFFBF2] hover:border-[#FFEEC8]"
            >
              Ver flota en catálogo
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
