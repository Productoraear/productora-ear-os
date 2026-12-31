import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { MapPin, MessageCircle } from "lucide-react";
import { buildCanonicalMetadata } from "@/lib/seo/metadata-builder";
import { CENTRALITA_EAR_OS } from "@/lib/constants/ear-os-ssot";

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/mariachis/tracking",
    title: "Seguimiento de Mariachis en España | Productora EAR",
    description:
      "Seguimiento de Mariachis con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en España.",
  }),
  title: "Seguimiento de Mariachis en España | Productora EAR",
  description:
    "Seguimiento de Mariachis con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en España.",
  alternates: {
    canonical: "https://www.productoraear.com/mariachis/tracking",
  },
};

interface TrackingPageProps {
  searchParams: Promise<{ lead?: string }>;
}

const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, "");

export default async function TrackingPage({ searchParams }: TrackingPageProps) {
  const params = await searchParams;
  const leadId = params.lead || "LEAD-DEMO";
  const waHref = `https://wa.me/${WA_DIGITS}?text=${encodeURIComponent(
    `Hola Centralita Productora EAR, consulto el seguimiento del expediente ${leadId}.`,
  )}`;

  return (
    <div className="spector-root pt-24 min-h-screen bg-[#FFFFFF] text-[#050609] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-black/10 pb-4">
          <Link
            href="/mariachis/precios"
            className="font-mono text-[11px] text-[#52565E] hover:text-[#E5412D] font-medium uppercase tracking-[0.1em] transition-colors"
          >
            ← Volver al Cotizador
          </Link>
          <span className="rounded-[2px] border border-[#E5412D]/30 bg-[#F9F9F9] px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#E5412D]">
            Seguimiento activo
          </span>
        </div>

        <div className="rounded-none border border-black/15 bg-[#FFFFFF] p-6 md:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E] block">
                Expediente de despacho oficial
              </span>
              <h1 className="text-2xl md:text-3xl font-semibold tracking-[-0.03em] text-[#050609] mt-1">
                Seguimiento de tu actuación
              </h1>
              <p className="font-mono text-[12px] text-[#52565E] mt-1">
                Referencia: <span className="font-semibold text-[#050609]">{leadId}</span>
              </p>
            </div>
            <div className="rounded-none border border-black/10 bg-[#F9F9F9] px-4 py-3 text-left md:text-right">
              <span className="font-mono text-[10px] text-[#52565E] uppercase tracking-[0.1em] block">
                Estado
              </span>
              <span className="text-[13px] font-semibold text-[#050609]">
                Reserva asegurada · En ruta
              </span>
            </div>
          </div>

          <div className="w-full h-56 rounded-none border border-black/10 bg-[#F9F9F9] relative flex flex-col items-center justify-center text-center p-6 overflow-hidden">
            <div className="flex h-12 w-12 items-center justify-center rounded-[2px] border border-[#E5412D]/40 bg-[#FFFFFF] text-[#E5412D] mb-3">
              <MapPin className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="font-mono text-[11px] font-medium text-[#050609] uppercase tracking-[0.1em]">
              Coordinando ruta y llegada al recinto
            </p>
            <p className="text-[13px] text-[#52565E] max-w-md mt-2">
              El artista y equipo de Productora EAR tienen confirmada tu dirección y horario. Te avisaremos antes de la llegada.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-px border border-black/10 bg-black/10">
            <div className="bg-[#FFFFFF] p-4">
              <span className="font-mono text-[10px] text-[#E5412D] uppercase block">01 · Reserva</span>
              <span className="mt-1 block text-[13px] font-medium text-[#050609]">Fecha y fianza bloqueadas</span>
            </div>
            <div className="bg-[#F9F9F9] p-4">
              <span className="font-mono text-[10px] text-[#E5412D] uppercase block">02 · En ruta</span>
              <span className="mt-1 block text-[13px] font-medium text-[#050609]">Desplazamiento coordinado</span>
            </div>
            <div className="bg-[#FFFFFF] p-4">
              <span className="font-mono text-[10px] text-[#52565E] uppercase block">03 · Recinto</span>
              <span className="mt-1 block text-[13px] font-medium text-[#52565E]">Liquidación el día del show</span>
            </div>
          </div>

          <div className="pt-2 text-center">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-6 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FFFFFF] hover:bg-[#c83422] transition-colors"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Contactar centralita ({CENTRALITA_EAR_OS})</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
