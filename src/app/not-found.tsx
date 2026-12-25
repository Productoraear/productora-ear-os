import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight, Search } from 'lucide-react';
import { OpenConciergeTriggerButton } from '@/components/legal/OpenConciergeTriggerButton';

export const metadata: Metadata = {
  title: 'Ruta no encontrada | Productora EAR',
  description:
    'Encuentra al instante proveedores verificados, calcula tu presupuesto o habla con nuestro asistente de eventos.',
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[#080807] text-[#F4F1EA] flex items-center justify-center px-6 py-20 selection:bg-[#FFEEC8] selection:text-[#080807]">
      <div className="max-w-xl w-full space-y-8 border border-white/10 bg-[#08080C] p-8 sm:p-10 rounded-[2px]">
        <div className="space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
            Productora EAR · Guía de acceso
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl leading-[1.05] text-[#F4F1EA]">
            No encontramos esa página,{' '}
            <span className="italic text-[#FFEEC8]">pero sí tu evento.</span>
          </h1>
          <p className="text-sm leading-relaxed text-[#BDBAB3]">
            Esta dirección ha cambiado o ya no está disponible. Puedes buscar
            directamente en nuestro catálogo de 52 provincias o diseñar tu
            presupuesto al céntimo.
          </p>
        </div>

        <form action="/proveedores" method="GET" className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            name="q"
            placeholder="Buscar finca, catering, mariachi, sonido..."
            className="flex-1 rounded-[2px] border border-white/15 bg-[#080807] px-4 py-3 text-xs text-[#F4F1EA] placeholder:text-[#8E8A80] focus:border-[#FFEEC8] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] transition-colors hover:bg-[#f5c83b]"
          >
            <Search strokeWidth={1.5} className="h-3.5 w-3.5" />
            Buscar
          </button>
        </form>

        <div className="grid gap-3 sm:grid-cols-3 pt-2 border-t border-white/10">
          <Link
            href="/proveedores"
            className="inline-flex items-center justify-between rounded-[2px] border border-white/15 px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-[#F4F1EA] hover:border-[#FFEEC8] hover:text-[#FFEEC8] transition-colors"
          >
            <span>Proveedores</span>
            <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/mariachis"
            className="inline-flex items-center justify-between rounded-[2px] border border-white/15 px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-[#F4F1EA] hover:border-[#FFEEC8] hover:text-[#FFEEC8] transition-colors"
          >
            <span>Mariachis</span>
            <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/presupuesto"
            className="inline-flex items-center justify-between rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807] transition-colors"
          >
            <span>Presupuesto</span>
            <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="pt-1">
          <OpenConciergeTriggerButton />
        </div>
      </div>
    </main>
  );
}
