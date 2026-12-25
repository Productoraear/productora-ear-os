import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Sparkles } from 'lucide-react';
import MesaMaestroSClass from '@/features/bodas/ui/MesaMaestroSClass';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/bodas/herramientas/mesas",
    title: "Gestión de Mesas de Boda en España | Productora EAR",
    description: "Gestión de Mesas de Boda con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en España.",
  }),
  title: "Gestión de Mesas de Boda en España | Productora EAR",
  description: "Gestión de Mesas de Boda con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en España.",
  alternates: {
    canonical: "https://www.productoraear.com/bodas/herramientas/mesas",
  },
};

export default function MesasHerramientaPage() {
    return (
        <main className="min-h-screen bg-[#060507] text-white pt-24 pb-20 px-4 md:px-8 font-sans selection:bg-[#FFEEC8]/30 overflow-x-hidden">
            {/* Iluminación ambiental dorada */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1100px] h-[500px] bg-gradient-radial from-[#FFEEC8]/12 via-transparent to-transparent blur-[160px]" />
            </div>

            <div className="relative z-10 max-w-7xl mx-auto space-y-10">
                {/* Cabecera de herramienta */}
                <header className="space-y-5">
                    <Link
                        href="/bodas"
                        className="inline-flex items-center gap-2 text-xs font-mono font-black uppercase tracking-widest text-white/50 hover:text-[#FFEEC8] transition-colors"
                    >
                        <ArrowLeft size={14} /> Bodas
                    </Link>

                    <div className="flex items-center gap-4">
                        <span className="h-px w-12 bg-gradient-to-r from-[#FFEEC8] to-transparent" />
                        <span className="text-[11px] font-mono font-black uppercase tracking-[0.35em] text-[#FFEEC8]">
                            Herramientas · Mesas
                        </span>
                    </div>

                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                        <div className="space-y-3">
                            <h1 className="text-4xl sm:text-5xl xl:text-6xl font-black uppercase tracking-tight text-white font-syne leading-[0.92]">
                                Gestión de{' '}
                                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#ffffff] via-[#f5d77f] to-[#FFEEC8]">
                                    Mesas Pro
                                </span>
                            </h1>
                            <p className="text-white/70 text-sm sm:text-base max-w-2xl leading-relaxed">
                                Plano visual de mesas con arrastrar y soltar, auto-asignación inteligente que mantiene unidos a los
                                grupos, detección de sobrecapacidad y exportación lista para imprenta.
                            </p>
                        </div>

                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8] text-[10px] font-mono font-black uppercase tracking-widest">
                            <Sparkles size={13} /> Motor de alta gama
                        </div>
                    </div>
                </header>

                {/* Herramienta operativa */}
                <MesaMaestroSClass />

                {/* Nota de utilidad */}
                <p className="text-center text-[11px] font-mono text-white/30 tracking-widest uppercase">
                    Persistencia local automática · Auto-sentar por grupos · PDF con plano y lista
                </p>
            </div>
        </main>
    );
}