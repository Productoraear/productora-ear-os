import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  FileText,
  ArrowRight,
  ShieldCheck,
  Scale,
  Landmark,
  Volume2,
  HeartHandshake
} from 'lucide-react';
import B2GInstitutionalPortal from '@/components/b2g/B2GInstitutionalPortal';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  LIMITE_B2G_LCSP_EUR,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
  WATTS_PER_PAX,
  TARIFA_BASE_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
  CENTRALITA_EAR_OS,
} from '@/lib/constants/ear-os-ssot';
import { OFFICIAL_B2G_CPV_CODES } from '@/lib/b2g/municipal-fast-track-engine';

import { B2GFaqJsonLd } from '@/components/seo/GeoStructuredData';
const VIMUME_SPLIT_PCT = Math.round(SPLIT_SOBERANO.vimume * 100);

export const metadata: Metadata = {
  title: 'Licitaciones B2G · Contratación Menor LCSP | EAR OS',
  description:
    `Portal de licitaciones y contratos menores de servicios técnicos y culturales para Ayuntamientos, Diputaciones y Entidades Públicas. Techo preventivo estricto a ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} € bajo Art. 118 LCSP (< ${LIMITE_B2G_LCSP_EUR.toLocaleString('es-ES')} €), CPV 92312000-1 / 92312100-2 / 79952100-3 / 85312100-0, acústica ${WATTS_PER_PAX} W/pax < ${LIMITE_SPL_DB} dB SPL y retorno social VIMUME ${VIMUME_SPLIT_PCT}%.`,
  keywords: [
    'licitaciones menores ayuntamientos',
    'contrato menor lcsp art 118',
    'cpv 92312000-1 92312100-2 79952100-3 85312100-0',
    'pliego tecnico sonorizacion municipal ley 37/2003',
    'face dir3 facturacion publica',
    'retorno social vimume',
    'productora ear b2g'
  ],
  alternates: {
    canonical: 'https://productoraear.com/licitaciones',
  },
  openGraph: {
    title: 'Licitaciones Menores B2G & Contratación LCSP Art. 118 | Productora EAR',
    description:
      `Infraestructura técnica para contratación menor de administraciones públicas. Techo preventivo fail-closed a ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} €, memoria acústica Ley 37/2003 y retorno social VIMUME ${VIMUME_SPLIT_PCT}%.`,
    url: 'https://productoraear.com/licitaciones',
    siteName: 'Productora EAR — EAR OS',
    locale: 'es_ES',
    type: 'website',
  },
};

const licitacionesSchema = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'GovernmentService',
      name: 'Portal de Licitaciones Menores y Contratación LCSP Art. 118',
      serviceType: 'Licitación de Producción Técnica Audiovisual, Eventos Culturales y Acción Social VIMUME',
      provider: {
        '@type': 'Organization',
        name: 'Productora EAR Audiovisual S.L.',
        telephone: CENTRALITA_EAR_OS,
        email: 'direccion@productoraear.com',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Calle La Fuente 12',
          addressLocality: 'Méntrida',
          addressRegion: 'Toledo',
          postalCode: '45930',
          addressCountry: 'ES',
        },
      },
    },
  ],
};

export default function LicitacionesPage(): React.JSX.Element {
  return (
    <main className="w-full max-w-full overflow-x-hidden bg-[#030305] text-white pt-24 pb-16">
      <B2GFaqJsonLd />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(licitacionesSchema) }}
      />

      {/* BANNER INSTITUCIONAL DE NAVEGACIÓN RÁPIDA */}
      <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 mb-8">
        <div className="rounded-3xl bg-[#09090d]/90 border border-white/10 p-6 sm:p-8 backdrop-blur-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-[0_20px_50px_rgba(0,0,0,0.6)]">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#ecb613]/10 border border-[#ecb613]/30 text-[#ecb613] text-xs font-mono font-bold uppercase tracking-wider">
              <Landmark size={14} />
              Marco Legal LCSP Art. 118 · Techo Preventivo {AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} € (&lt; {LIMITE_B2G_LCSP_EUR.toLocaleString('es-ES')} €)
            </div>
            <h1 className="text-2xl sm:text-3xl font-black font-syne text-white tracking-tight">
              Licitaciones Menores &amp; Expedientes B2G
            </h1>
            <p className="text-sm text-zinc-400 max-w-2xl leading-relaxed">
              Tramitación acelerada para técnicos de cultura, secretarios e interventores. Pliegos modelo con códigos CPV oficiales, memoria técnica acústica ({WATTS_PER_PAX} W/pax, &lt; {LIMITE_SPL_DB} dB SPL) y retorno social VIMUME ({VIMUME_SPLIT_PCT}% Split Soberano).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/licitaciones/expediente"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#ecb613] text-black font-mono font-bold text-xs uppercase tracking-wider hover:bg-[#ffe066] transition-all shadow-[0_0_20px_rgba(236,182,19,0.3)] hover:scale-105"
            >
              <FileText size={15} />
              <span>Ver Expediente Tipo</span>
              <ArrowRight size={14} />
            </Link>
            <Link
              href="/b2g"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-white font-mono font-bold text-xs uppercase tracking-wider transition-all"
            >
              <Scale size={15} className="text-[#ecb613]" />
              <span>Portal Institucional B2G</span>
            </Link>
          </div>
        </div>
      </section>

      {/* PORTAL INTERACTIVO B2G S-CLASS */}
      <B2GInstitutionalPortal />

      {/* CÓDIGOS CPV OFICIALES, MEMORIA ACÚSTICA Y RETORNO SOCIAL VIMUME */}
      <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 mt-12 space-y-6">
        <div className="rounded-3xl bg-[#09090d]/85 border border-white/10 p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-[#ecb613] font-mono font-bold mb-4">
            <Scale size={15} />
            Clasificación CPV Oficial Vinculada al Expediente
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {OFFICIAL_B2G_CPV_CODES.map((entry) => (
              <div
                key={entry.code}
                className="rounded-2xl bg-black/40 border border-white/10 p-4 space-y-1.5"
              >
                <div className="font-mono text-sm font-bold text-[#ecb613]">{entry.code}</div>
                <div className="text-sm font-semibold text-white">{entry.title}</div>
                <p className="text-xs text-zinc-400 leading-relaxed">{entry.scope}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-[#09090d]/85 border border-white/10 p-6 sm:p-8 space-y-3">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-[#ecb613] font-mono font-bold">
              <Volume2 size={16} />
              Memoria Técnica Acústica · Ley 37/2003
            </div>
            <h2 className="text-xl font-semibold text-white font-syne">
              Dimensionamiento {WATTS_PER_PAX} W/pax · Límite &lt; {LIMITE_SPL_DB} dB SPL
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Todos los expedientes de contratación menor incluyen prescripción electroacústica de {WATTS_PER_PAX} W por asistente y limitador sonométrico homologado por debajo de {LIMITE_SPL_DB} dB SPL en cumplimiento estricto de la Ley 37/2003 del Ruido.
            </p>
          </div>

          <div className="rounded-3xl bg-[#09090d]/85 border border-white/10 p-6 sm:p-8 space-y-3">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-emerald-400 font-mono font-bold">
              <HeartHandshake size={16} />
              Cláusula de Retorno Social VIMUME
            </div>
            <h2 className="text-xl font-semibold text-white font-syne">
              {VIMUME_SPLIT_PCT}% del Split Soberano · CPV 85312100-0
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Cada adjudicación vincula expresamente el {VIMUME_SPLIT_PCT}% del Split Soberano al programa VIMUME (neuroacústica 40 Hz en centros de mayores y accesibilidad universal), trazable en factura e informe SROI bajo el código CPV 85312100-0.
            </p>
          </div>
        </div>
      </section>

      {/* BLINDAJE JURÍDICO & TARIFA SSOT */}
      <section className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 mt-10">
        <div className="rounded-3xl bg-[#09090d]/80 border border-white/10 p-8 sm:p-12 transition-all duration-500 hover:border-white/20">
          <div className="flex items-center gap-3 text-xs uppercase tracking-[0.3em] text-[#ecb613] font-mono font-bold">
            <ShieldCheck size={16} />
            Garantía Jurídica &amp; Control Fail-Closed FACe
          </div>
          <h2 className="mt-3 text-2xl sm:text-3xl font-semibold text-white font-syne">
            Techo Preventivo Fail-Closed: {AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} € (Art. 118 LCSP)
          </h2>
          <p className="mt-4 max-w-3xl text-sm sm:text-base text-zinc-300 leading-relaxed">
            La Ley 9/2017 de Contratos del Sector Público (LCSP) fija en {LIMITE_B2G_LCSP_EUR.toLocaleString('es-ES', { minimumFractionDigits: 2 })} € el límite legal del contrato menor de servicios. EAR OS aplica un techo preventivo de {AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES', { minimumFractionDigits: 2 })} € con guard fail-closed (bloqueo explícito sin recorte silencioso si una propuesta supera dicho límite). Tarifa base artística desde {TARIFA_BASE_SOLISTA_EUR} €, reserva con depósito deducible de {DEPOSITO_STRIPE_EUR} € y seguro de RC de 1.000.000 €.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href="/licitaciones/expediente"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white font-mono text-xs uppercase tracking-wider transition-all"
            >
              <FileText size={15} />
              Dossier de Contratación
            </Link>
            <a
              href={`tel:${CENTRALITA_EAR_OS.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-emerald-950/40 hover:bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 font-mono text-xs uppercase tracking-wider transition-all"
            >
              <span>Atención Técnica Institucional: {CENTRALITA_EAR_OS}</span>
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
