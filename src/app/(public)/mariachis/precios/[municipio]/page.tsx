import React, { Suspense } from "react";
import UniversalPricingEngine from "@/components/booking/UniversalPricingEngine";
import Link from "next/link";
import type { Metadata } from "next";

interface Props {
  params: Promise<{ municipio: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { municipio } = await params;
  const decodedCity = decodeURIComponent(municipio).replace(/-/g, " ");
  const capitalizedCity = decodedCity.charAt(0).toUpperCase() + decodedCity.slice(1);

  return {
    title: `Precios de Mariachis Oficiales en ${capitalizedCity} | Tarifas y Reserva Blindada`,
    description: `Contrata mariachis oficiales en ${capitalizedCity} y alrededores. Sin agencias intermediarias, llegada garantizada con radar en tiempo real y pago 100% protegido.`,
  };
}

export default async function MunicipioPreciosPage({ params }: Props) {
  const { municipio } = await params;
  const decodedCity = decodeURIComponent(municipio).replace(/-/g, " ");
  const capitalizedCity = decodedCity.charAt(0).toUpperCase() + decodedCity.slice(1);

  return (
    <div className="spector-root pt-24 min-h-screen bg-[#FFFFFF] text-[#050609] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto mb-6">
        <Link
          href="/mariachis/precios"
          className="font-mono text-[11px] text-[#52565E] hover:text-[#E5412D] font-medium uppercase tracking-[0.1em] inline-flex items-center gap-2 transition-colors"
        >
          ← Ver Todas las Zonas
        </Link>
      </div>

      <div className="max-w-4xl mx-auto">
        <Suspense fallback={<div className="p-12 text-center font-mono text-[12px] text-[#52565E]">Cargando sala de contratación...</div>}>
          <UniversalPricingEngine 
            categorySlug="mariachis"
            initialMunicipio={capitalizedCity}
            title={`Precios de Mariachis Oficiales en ${capitalizedCity}`}
          />
        </Suspense>
      </div>
    </div>
  );
}