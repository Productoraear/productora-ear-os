import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  Lock,
  MessageCircle,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SPLIT_SOBERANO,
} from '@/lib/constants/ear-os-ssot';
import { EventNetworkingRadar } from '@/features/vendor/ui/EventNetworkingRadar';
import { BodasCopyPhoneButton } from '@/components/bodas/BodasCopyPhoneButton';

const ARTISTA_PCT = Math.round(SPLIT_SOBERANO.artista * 100);
const EAR_PCT = Math.round(SPLIT_SOBERANO.earOs * 100);
const VIMUME_PCT = Math.round(SPLIT_SOBERANO.vimume * 100);
const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/bodas/proveedor',
    title: 'Portal Proveedores de Bodas en España | Productora EAR',
    description:
      'Reclama tu ficha de bodas, trabaja sin cuotas fijas mensuales y cobra cada reserva cerrada con total transparencia en las 52 provincias hoy.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/bodas/proveedor',
  },
};

const FEATURES = [
  { icon: BadgeCheck, title: 'Reclama tu ficha', text: 'Verifica la titularidad de tu negocio y gestiona tus tarifas y disponibilidad.' },
  { icon: ShieldCheck, title: 'Estándar verificado', text: 'Ficha completa con fotos reales, servicios claros y condiciones por escrito.' },
  { icon: Wallet, title: 'Panel de reservas', text: `Recibe avisos ordenados y cobra con fianza de ${DEPOSITO_STRIPE_EUR} € deducible.` },
  { icon: TrendingUp, title: `Reparto ${ARTISTA_PCT}/${EAR_PCT}/${VIMUME_PCT}`, text: `Sin cuotas fijas. Recibes el ${ARTISTA_PCT} % de cada contratación cerrada.` },
] as const;

export default function AreaProveedorPage(): React.JSX.Element {
  return (
    <main className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <section className="border-b border-white/10 bg-[#050609] py-16 sm:py-24">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-6">
          <p className="spector-mono inline-flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>01 / Área de proveedor</span>
          </p>
          <h1 className="max-w-4xl text-[clamp(38px,5.6vw,74px)] font-semibold leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
            Consigue bodas reales sin pagar cuotas fijas
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-[#ADADAD]">
            Reclama tu perfil verificado, actualiza tus tarifas y recibe solicitudes directas. El reparto {ARTISTA_PCT}/{EAR_PCT}/{VIMUME_PCT} solo se aplica cuando cierras trabajo.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/reclamar-perfil"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>Reclamar mi perfil</span>
            </Link>
            <a
              href={`https://wa.me/${WA_DIGITS}?text=${encodeURIComponent('Hola Productora EAR, soy proveedor y quiero reclamar mi ficha de bodas.')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-white/20 px-6 py-3 text-xs uppercase tracking-[0.08em] text-[#F2F2F2] hover:border-[#FFEEC8] hover:text-[#FFEEC8] transition-colors"
            >
              <MessageCircle className="h-4 w-4 text-[#FFEEC8]" aria-hidden="true" />
              <span>Hablar con centralita</span>
            </a>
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

      <section className="border-b border-white/10 bg-[#0D0F14] py-20">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-10">
          <div className="space-y-3 max-w-2xl">
            <p className="spector-mono text-xs uppercase tracking-[0.1em] text-[#E5412D]">02 / Modelo transparente</p>
            <h2 className="text-3xl font-semibold tracking-[-0.03em]">Cero mensualidades · Cobro por reserva cerrada</h2>
            <p className="text-sm text-[#ADADAD]">
              {EAR_PCT} % se destina a plataforma y coordinación y {VIMUME_PCT} % al programa social VIMUME solo cuando hay venta cerrada. Tu {ARTISTA_PCT} % llega íntegro.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { pct: `${ARTISTA_PCT} %`, label: 'Proveedor / Artista' },
              { pct: `${EAR_PCT} %`, label: 'Plataforma y coordinación' },
              { pct: `${VIMUME_PCT} %`, label: 'Impacto social VIMUME' },
            ].map((row) => (
              <div key={row.label} className="border border-white/12 bg-[#050609] p-6 text-center space-y-2">
                <span className="spector-mono text-4xl font-bold text-[#FFEEC8] tabular-nums">{row.pct}</span>
                <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#ADADAD]">{row.label}</p>
              </div>
            ))}
          </div>
          <EventNetworkingRadar />
        </div>
      </section>

      <section className="border-b border-black/10 bg-[#F9F9F9] py-16 text-[#262A2D]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-6 px-5 sm:px-6 md:flex-row md:items-center lg:px-10">
          <div className="space-y-2 max-w-xl">
            <p className="spector-mono text-xs uppercase tracking-[0.08em] text-[#E5412D]">Contacto validado</p>
            <h2 className="text-2xl font-semibold text-[#050609]">Solo se publica contacto directo verificado</h2>
            <p className="text-sm text-[#262A2D]/75">
              Mientras no reclames tu ficha, la centralita ({CENTRALITA_EAR_OS}) gestiona las solicitudes para evitar spam.
            </p>
          </div>
          <Link
            href="/panel"
            className="spector-mono inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[2px] bg-[#050609] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#F2F2F2] hover:bg-[#E5412D] transition-colors"
          >
            Ir a mi panel <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>
  );
}
