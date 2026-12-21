import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { CommercialEventCalculator } from '@/components/calculator/CommercialEventCalculator';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/calculadora",
    title: "Calculadora de Presupuestos en España | Productora EAR",
    description: "Calculadora de Presupuestos con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Calculadora de Presupuestos en España | Productora EAR",
  description: "Calculadora de Presupuestos con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/calculadora",
  },
};

export default function CalculadoraPage() {
  return (
    <main className="min-h-screen bg-[#080807] px-4 pb-20 pt-24 text-white selection:bg-[#FFEEC8] selection:text-black md:px-12">
      <div className="mx-auto max-w-7xl">
        <CommercialEventCalculator />
      </div>
    </main>
  );
}
