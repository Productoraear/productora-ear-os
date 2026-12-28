import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Bookmark,
  CalendarCheck,
  Heart,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
} from '@/lib/constants/ear-os-ssot';
import { CouplesInteractiveFunnelSection } from '@/features/wedding/ui/CouplesInteractiveFunnelSection';
import { BodasCopyPhoneButton } from '@/components/bodas/BodasCopyPhoneButton';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/bodas/parejas',
    title: 'Área de Parejas para Bodas en España | Productora EAR',
    description: `Espacio para parejas: guarda proveedores favoritos, bloquea tu fecha con fianza de ${DEPOSITO_STRIPE_EUR} € deducible y recibe asesoría directa por WhatsApp hoy.`,
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/bodas/parejas',
  },
};

const FEATURES = [
  { icon: Bookmark, title: 'Favoritos y listas', text: 'Guarda proveedores verificados y compara presupuestos en un único lugar.' },
  { icon: CalendarCheck, title: 'Bloqueo de fecha', text: `Fianza de ${DEPOSITO_STRIPE_EUR} € 100 % deducible del total de tu boda.` },
  { icon: MessageCircle, title: 'Asesoría directa', text: `WhatsApp directo ${CENTRALITA_EAR_OS} para resolver dudas sin coste.` },
  { icon: ShieldCheck, title: 'Garantía de relevo', text: 'Continuidad asegurada en menos de 2 horas con equipo verificado.' },
] as const;

const STEPS = [
  { n: '01', title: 'Explora por servicio', text: 'Revisa opciones reales desde /bodas y /proveedores con tarifas transparentes.' },
  { n: '02', title: 'Bloquea tu fecha', text: `Confirma disponibilidad con fianza de ${DEPOSITO_STRIPE_EUR} € deducible y presupuesto cerrado.` },
  { n: '03', title: 'Coordina sin estrés', text: 'Contrato por escrito y seguimiento único hasta el día de la boda.' },
] as const;

const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');

export default function AreaParejasPage(): React.JSX.Element {
  return (
    <main className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <section className="border-b border-white/10 bg-[#050609] py-16 sm:py-24">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-6">
          <p className="spector-mono inline-flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            <Heart className="h-3.5 w-3.5" aria-hidden="true" />
            <span>01 / Área de parejas</span>
          </p>
          <h1 className="max-w-4xl text-[clamp(38px,5.6vw,74px)] font-semibold leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
            Tu boda, gestionada con claridad y sin presiones
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-[#ADADAD]">
            Asesoría gratuita por WhatsApp o bloqueo directo de fecha con fianza de {DEPOSITO_STRIPE_EUR} € 100 % deducible. Sin cuotas fijas ni intermediarios opacos.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <a
              href={`https://wa.me/${WA_DIGITS}?text=${encodeURIComponent('Hola Productora EAR, queremos asesoría para organizar nuestra boda.')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Asesoría gratuita</span>
            </a>
            <Link
              href="/proveedores"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-white/20 px-6 py-3 text-xs uppercase tracking-[0.08em] text-[#F2F2F2] hover:border-[#FFEEC8] hover:text-[#FFEEC8] transition-colors"
            >
              Explorar proveedores <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <BodasCopyPhoneButton variant="dark" />
          </div>
        </div>
      </section>

      <section className="border-b border-black/10 bg-[#FFFFFF] py-16 text-[#262A2D]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <article key={f.title} className="spector-card-hover border border-black/12 bg-[#F9F9F9] p-6 space-y-3">
                <f.icon className="h-5 w-5 text-[#E5412D]" aria-hidden="true" />
                <h2 className="text-lg font-semibold text-[#050609]">{f.title}</h2>
                <p className="text-sm leading-relaxed text-[#262A2D]/75">{f.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-white/10 bg-[#0D0F14] py-16">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <CouplesInteractiveFunnelSection />
        </div>
      </section>

      <section className="border-b border-black/10 bg-[#F9F9F9] py-20 text-[#262A2D]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-10">
          <div className="space-y-2">
            <p className="spector-mono text-xs uppercase tracking-[0.1em] text-[#E5412D]">03 / Cómo funciona</p>
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#050609]">Tres pasos claros</h2>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="border border-black/12 bg-[#FFFFFF] p-6 space-y-3">
                <span className="spector-mono text-sm text-[#E5412D]">{s.n} /</span>
                <h3 className="text-xl font-semibold text-[#050609]">{s.title}</h3>
                <p className="text-sm text-[#262A2D]/75">{s.text}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-col items-start justify-between gap-6 border border-[#E5412D] bg-[#050609] p-8 text-[#F2F2F2] md:flex-row md:items-center">
            <div className="space-y-2">
              <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#FFEEC8]">Reserva segura</p>
              <h2 className="text-2xl font-semibold">Bloquea tu fecha con {DEPOSITO_STRIPE_EUR} € deducible</h2>
              <p className="text-sm text-[#ADADAD]">Confirmación escrita y contacto humano desde {CENTRALITA_EAR_OS}.</p>
            </div>
            <Link
              href="/presupuesto?rol=boda"
              className="spector-mono inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
            >
              Calcular presupuesto <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
