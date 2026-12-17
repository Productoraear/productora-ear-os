import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Globe2, Music, Phone, ShieldCheck, Sparkles, Building2 } from 'lucide-react';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

const BASE_URL = 'https://www.productoraear.com';

export const metadata: Metadata = {
  title: 'Productora EAR · Luxury Weddings, Live Music & Venues in Spain',
  description:
    'Book curated wedding venues, catering, audiovisual production and live tenor Edwin Agudelo across 52 provinces in Spain with protected escrow deposits.',
  alternates: {
    canonical: `${BASE_URL}/en`,
    languages: {
      'es-ES': BASE_URL,
      en: `${BASE_URL}/en`,
      'x-default': BASE_URL,
    },
  },
  openGraph: {
    title: 'Productora EAR · Events & Live Music Across 52 Provinces in Spain',
    description:
      'Verified venues, multi-service event planning and direct live performance booking with transparent contracts.',
    url: `${BASE_URL}/en`,
    siteName: 'Productora EAR',
    locale: 'en_US',
    type: 'website',
  },
};

export default function EnglishShowcasePage(): React.JSX.Element {
  const cleanDigits = CENTRALITA_EAR_OS.replace(/\D/g, '');
  const waHref = `https://wa.me/${cleanDigits}?text=${encodeURIComponent(
    'Hello Productora EAR, I would like information to plan an event in Spain.',
  )}`;

  return (
    <main className="min-h-screen bg-[#080807] text-[#F4F1EA] pt-28 pb-24 px-5 sm:px-8">
      <div className="mx-auto max-w-[1440px] space-y-14">
        <header className="space-y-6 border-b border-white/10 pb-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 rounded-[2px] border border-[#ecb613]/40 bg-[#ecb613]/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              <Globe2 className="h-3.5 w-3.5 text-[#ecb613]" aria-hidden="true" />
              International Concierge · Spain (52 Provinces)
            </span>
            <Link
              href="/"
              hrefLang="es-ES"
              className="rounded-[2px] border border-white/15 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#BDBAB3] hover:border-[#ecb613] hover:text-[#FFFBF2]"
            >
              Versión en Español (ES)
            </Link>
          </div>

          <h1 className="font-serif text-4xl sm:text-6xl text-[#FFFBF2] leading-[1.06] max-w-4xl">
            Curated Weddings, Estates &amp;{' '}
            <span className="italic text-[#FFEEC8]">Live Entertainment in Spain</span>
          </h1>

          <p className="max-w-2xl text-base sm:text-lg text-[#BDBAB3] leading-relaxed">
            Direct booking without agency markups. Combine historic fincas, haute cuisine, acoustic engineering and flagship tenor Edwin Agudelo into a single protected budget starting with a {DEPOSITO_STRIPE_EUR} € refundable date lock.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/presupuesto"
              className="inline-flex items-center gap-2 rounded-[2px] bg-[#ecb613] px-6 py-3 font-mono text-xs font-bold uppercase tracking-wider text-[#080807] hover:bg-[#FFEEC8] transition-colors"
            >
              Build Custom Event Budget
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/artistas/edwin-agudelo"
              className="inline-flex items-center gap-2 rounded-[2px] border border-white/20 px-6 py-3 font-mono text-xs uppercase tracking-wider text-[#FFFBF2] hover:border-[#ecb613] transition-colors"
            >
              Edwin Agudelo · Featured Artist (from {TARIFA_BASE_SOLISTA_EUR} €)
            </Link>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-[2px] border border-emerald-500/40 bg-emerald-500/10 px-5 py-3 font-mono text-xs text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              Concierge Desk {CENTRALITA_EAR_OS}
            </a>
          </div>
        </header>

        <section id="directory" className="grid gap-6 md:grid-cols-3">
          <article className="rounded-[2px] border border-white/10 bg-[#0d0d0b] p-6 space-y-3">
            <Building2 className="h-5 w-5 text-[#ecb613]" aria-hidden="true" />
            <h2 className="font-serif text-2xl text-[#FFFBF2]">Verified Estates &amp; Venues</h2>
            <p className="text-sm text-[#BDBAB3] leading-relaxed">
              Browse estates, boutique restaurants and reception spaces across Madrid, Basque Country, Andalusia, Catalonia, Valencia and the islands.
            </p>
            <Link
              href="/proveedores"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-[#ecb613] hover:text-[#FFEEC8]"
            >
              Explore Full Directory <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </article>

          <article id="artists" className="rounded-[2px] border border-white/10 bg-[#0d0d0b] p-6 space-y-3">
            <Music className="h-5 w-5 text-[#ecb613]" aria-hidden="true" />
            <h2 className="font-serif text-2xl text-[#FFFBF2]">Live Music &amp; Production</h2>
            <p className="text-sm text-[#BDBAB3] leading-relaxed">
              Tenor soloist, Mariachi Imperial ensembles, cocktail jazz and acoustic-compliant PA systems for ceremony through late-night party.
            </p>
            <Link
              href="/artistas/edwin-agudelo"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-[#ecb613] hover:text-[#FFEEC8]"
            >
              See Formats &amp; Pricing <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </article>

          <article id="budget" className="rounded-[2px] border border-white/10 bg-[#0d0d0b] p-6 space-y-3">
            <ShieldCheck className="h-5 w-5 text-[#ecb613]" aria-hidden="true" />
            <h2 className="font-serif text-2xl text-[#FFFBF2]">Protected 24h Escrow Hold</h2>
            <p className="text-sm text-[#BDBAB3] leading-relaxed">
              Lock any vendor with a {DEPOSITO_STRIPE_EUR} € manual-capture authorization via Stripe Connect. Released only when availability is confirmed.
            </p>
            <Link
              href="/presupuesto"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-[#ecb613] hover:text-[#FFEEC8]"
            >
              Configure Multi-Service Pack <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </article>
        </section>

        <section className="rounded-[2px] border border-[#ecb613]/25 bg-[#0d0d0b] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#ecb613]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Destination Weddings &amp; Corporate Offsites
            </p>
            <p className="text-sm text-[#C9C4B8]">
              Share your event microsite, RSVP matrix with 9 allergen categories, and live seating plan with international guests from a single hub.
            </p>
          </div>
          <Link
            href="/mi-evento"
            className="shrink-0 rounded-[2px] border border-[#ecb613]/50 bg-[#ecb613]/10 px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-[#FFEEC8] hover:bg-[#ecb613] hover:text-[#080807] transition-colors"
          >
            Open Client Suite
          </Link>
        </section>
      </div>
    </main>
  );
}
