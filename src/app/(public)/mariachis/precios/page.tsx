import React, { Suspense } from "react";
import UniversalPricingEngine from "@/components/booking/UniversalPricingEngine";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Precios de Mariachis Oficiales · Tarifas 2026 | EAR OS",
  description: "Calcula el precio oficial de mariachis para bodas, serenatas y fiestas. Sin intermediarios, seguimiento en tiempo real y pago 100% protegido.",
};

export default function MariachisPreciosPage() {
  return (
    <div className="spector-root pt-20 min-h-screen bg-[#050609] text-[#F2F2F2] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto mb-6">
        <Link 
          href="/mariachis" 
          className="text-xs text-amber-400 hover:text-amber-300 font-bold uppercase tracking-wider inline-flex items-center gap-2"
        >
          ← Volver a Mariachis
        </Link>
      </div>

      <div className="max-w-4xl mx-auto">
        <Suspense fallback={null}>
          <UniversalPricingEngine 
            categorySlug="mariachis"
            title="Precios Oficiales de Mariachis y Reserva Garantizada"
          />
        </Suspense>
      </div>
    </div>
  );
}
