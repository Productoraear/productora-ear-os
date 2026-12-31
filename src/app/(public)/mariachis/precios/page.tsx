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
    <div className="spector-root pt-24 min-h-screen bg-[#FFFFFF] text-[#050609] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto mb-6">
        <Link
          href="/mariachis"
          className="font-mono text-[11px] text-[#52565E] hover:text-[#E5412D] font-medium uppercase tracking-[0.1em] inline-flex items-center gap-2 transition-colors"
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
