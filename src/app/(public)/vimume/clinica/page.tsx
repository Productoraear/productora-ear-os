'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarCheck, FileText, MessageCircle, ShieldCheck } from 'lucide-react';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { VimumeClinicalPortal } from '@/components/vimume/VimumeClinicalPortal';
import VimumeFiscalCertificateModal from '@/components/vimume/VimumeFiscalCertificateModal';

const WHATSAPP_HREF = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
  'Hola, quiero información sobre el protocolo clínico VIMUME y la colaboración para residencias.',
)}`;

const PRICE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'Product',
  name: 'VIMUME — Autoridad Clínica & Bienestar Senior (Protocolo 40 Hz)',
  description:
    'Protocolo de estimulación musical 40 Hz, memorias técnicas para centros de mayores y colaboración social con certificado fiscal Ley 49/2002.',
  brand: {
    '@type': 'Brand',
    name: 'Productora EAR · VIMUME',
  },
  offers: {
    '@type': 'Offer',
    priceCurrency: 'EUR',
    price: TARIFA_BASE_SOLISTA_EUR.toFixed(2),
    availability: 'https://schema.org/InStock',
    url: '/reservar/solista',
    priceValidUntil: '2027-12-31',
  },
};

function VimumeClinicaContent(): React.JSX.Element {
  return (
    <div className="spector-root min-h-screen w-full overflow-x-clip bg-[#FFFFFF] text-[#050609] pt-24 pb-24 px-5 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(PRICE_JSON_LD) }}
      />

      <div className="mx-auto max-w-7xl space-y-10">
        <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 pb-6 border-b border-black/10">
          <div className="space-y-2 max-w-3xl">
            <Link
              href="/vimume"
              className="spector-mono inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.08em] text-[#E5412D] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Volver a VIMUME</span>
            </Link>
            <h1 className="text-[32px] sm:text-[48px] font-semibold leading-[1.02] tracking-[-0.04em] text-[#050609]">
              Protocolo clínico <span className="text-[#E5412D]">VIMUME 40 Hz</span>
            </h1>
            <p className="text-sm sm:text-base text-[#050609]/75">
              Intervenciones musicales en vivo para residencias, centros de día y fundaciones. Certificado fiscal Ley 49/2002 / Modelo 182 disponible para mecenas y entidades colaboradoras.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] border border-black/12 bg-[#F9F9F9] px-3 py-2 text-[11px] uppercase tracking-[0.06em] text-[#050609]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
              <span>Contrato menor &lt; 14.250 €</span>
            </span>
            <VimumeFiscalCertificateModal
              triggerLabel="Certificado fiscal Ley 49/2002"
              initialAmount={TARIFA_BASE_SOLISTA_EUR}
              centerName="VIMUME · Fundación y Residencias"
            />
          </div>
        </header>

        <section className="rounded-[2px] border border-black/12 bg-[#F9F9F9] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#E5412D]">
              Sesión en vivo homologada
            </p>
            <div className="flex items-baseline gap-2">
              <span className="spector-mono text-4xl font-semibold text-[#050609] tabular-nums">
                {TARIFA_BASE_SOLISTA_EUR} €
              </span>
              <span className="text-xs text-[#050609]/65">
                · fianza deducible de {DEPOSITO_STRIPE_EUR} €
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/reservar/solista"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523]"
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              <span>Reservar sesión</span>
            </Link>
            <Link
              href="/dossier"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.06em] text-[#050609] hover:border-[#050609]"
            >
              <FileText className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
              <span>Dossier técnico</span>
            </Link>
            <a
              href={WHATSAPP_HREF}
              target="_blank"
              rel="noopener noreferrer"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.06em] text-[#050609] hover:border-[#050609]"
            >
              <MessageCircle className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          </div>
        </section>

        <section className="rounded-[2px] border border-black/12 bg-[#FFFFFF] p-4 sm:p-6">
          <VimumeClinicalPortal />
        </section>
      </div>
    </div>
  );
}

export default function VimumeClinicaPage(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FFFFFF] flex items-center justify-center spector-mono text-xs text-[#050609]/60">
          Cargando portal clínico VIMUME...
        </div>
      }
    >
      <VimumeClinicaContent />
    </Suspense>
  );
}
