import type { Metadata } from 'next';
import Link from 'next/link';
import {
  TARIFA_BASE_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
  CENTRALITA_EAR_OS,
  SPLIT_SOBERANO,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
} from '@/lib/constants/ear-os-ssot';
import {
  AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_RATE,
  KYC_VERIFICATION_METHODS,
} from '@/lib/legal/sovereign-legal-kyc';
import PartnerMirrorPanel from '@/components/admin/affiliates/PartnerMirrorPanel';

const SITE_URL = 'https://productoraear.com';
const PAGE_PATH = '/afiliados';
const CANONICAL_URL = `${SITE_URL}${PAGE_PATH}`;
const PAGE_TITLE = 'Programa de Prescriptores y Afiliados S-Class | EAR OS';
const PAGE_DESCRIPTION =
  'Comisiones del 10% directas para wedding planners, fincas y prescriptores de eventos. Liquidación en 24h bajo el pago directo transparente.';

const COMISION_PRESCRIPTOR_PCT = 0.1;
const LIQUIDACION_HORAS = 24;
const RANGO_SOLISTA_MIN_EUR = 350;
const RANGO_SOLISTA_MAX_EUR = 700;
const RANGO_SONORIZACION_MIN_EUR = 800;
const RANGO_SONORIZACION_MAX_EUR = 2500;
const RANGO_PRODUCCION_MIN_EUR = 3000;
const RANGO_PRODUCCION_MAX_EUR = 12000;
const SPL_DBA_MAX = 102;

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: {
    canonical: CANONICAL_URL,
  },
  openGraph: {
    title: PAGE_TITLE,
    description:
      'Programa de afiliación para wedding planners, fincas y prescriptores de eventos. Depósito deducible de 100 € y liquidación en 24h.',
    url: CANONICAL_URL,
    siteName: 'Productora EAR OS',
    locale: 'es_ES',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function AfiliadosPage() {
  const whatsappClean = CENTRALITA_EAR_OS.replace(/\s+/g, '').replace('+', '');
  const whatsappUrl = `https://wa.me/${whatsappClean}?text=${encodeURIComponent(
    'Hola Edwin, deseo información para activar mi código de Prescriptor / Afiliado en EAR OS.'
  )}`;

  const comisionSolistaMin = RANGO_SOLISTA_MIN_EUR * COMISION_PRESCRIPTOR_PCT;
  const comisionSolistaMax = RANGO_SOLISTA_MAX_EUR * COMISION_PRESCRIPTOR_PCT;
  const comisionSonorizacionMin = RANGO_SONORIZACION_MIN_EUR * COMISION_PRESCRIPTOR_PCT;
  const comisionSonorizacionMax = RANGO_SONORIZACION_MAX_EUR * COMISION_PRESCRIPTOR_PCT;
  const comisionProduccionMin = RANGO_PRODUCCION_MIN_EUR * COMISION_PRESCRIPTOR_PCT;
  const comisionProduccionMax = RANGO_PRODUCCION_MAX_EUR * COMISION_PRESCRIPTOR_PCT;

  const splitArtistaPct = (SPLIT_SOBERANO.artista * 100).toFixed(0);
  const splitEarOsPct = (SPLIT_SOBERANO.earOs * 100).toFixed(0);
  const splitVimumePct = (SPLIT_SOBERANO.vimume * 100).toFixed(0);
  const comisionPctLabel = (COMISION_PRESCRIPTOR_PCT * 100).toFixed(0);

  const schemaJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Programa de Prescriptores y Afiliados EAR OS',
    description:
      'Programa de comisiones del 10% para wedding planners, recintos y prescriptores de espectáculos en directo. Liquidación en 24h.',
    url: CANONICAL_URL,
    serviceType: 'Programa de afiliación y prescripción de eventos',
    areaServed: {
      '@type': 'Country',
      name: 'España',
    },
    provider: {
      '@type': 'Organization',
      name: 'Productora EAR OS',
      telephone: CENTRALITA_EAR_OS,
      url: SITE_URL,
    },
    offers: {
      '@type': 'Offer',
      price: DEPOSITO_STRIPE_EUR,
      priceCurrency: 'EUR',
      description: `Depósito deducible de ${DEPOSITO_STRIPE_EUR.toFixed(2)} € y liquidación con Split ${splitArtistaPct}/${splitEarOsPct}/${splitVimumePct}.`,
      availability: 'https://schema.org/InStock',
      url: CANONICAL_URL,
    },
  };

  return (
    <main className="min-h-screen bg-[#080807] text-[#f5f5f5] pt-28 pb-20 px-4 sm:px-6 lg:px-8 selection:bg-[#FFEEC8] selection:text-black">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaJsonLd) }}
      />

      <div className="max-w-6xl mx-auto space-y-16">
        <header className="text-center space-y-6 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8] text-xs font-semibold uppercase tracking-widest transition-all duration-300 hover:bg-[#FFEEC8]/15 hover:border-[#FFEEC8]/50">
            <span className="w-2 h-2 rounded-full bg-[#FFEEC8] animate-pulse" />
            Alianzas Estratégicas de alta gama
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-tight">
            Prescriptores &amp; Afiliados <span className="text-[#FFEEC8]">EAR OS</span>
          </h1>
          <p className="text-base sm:text-lg text-neutral-400 leading-relaxed">
            Recomienda artistas solistas, sonorización homologada y espectáculos de gala.
            Comisión directa del{' '}
            <strong className="text-white font-semibold">{comisionPctLabel}%</strong>{' '}
            sobre honorarios brutos concertados, con liquidación en {LIQUIDACION_HORAS}h y trazabilidad oficial.
          </p>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="group rounded-3xl bg-[#09090d]/80 border border-white/10 p-8 backdrop-blur-md transition-all duration-300 hover:border-[#FFEEC8]/50 hover:-translate-y-1 hover:shadow-2xl hover:shadow-[#FFEEC8]/10">
            <div className="text-xs font-mono uppercase tracking-widest text-[#FFEEC8] mb-3 transition-transform duration-300 group-hover:translate-x-0.5">
              01 · Transparencia oficial
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Tarifas Transparentes</h3>
            <p className="text-sm text-neutral-400 leading-relaxed mb-4">
              Tarifa solista base canónica fijada en{' '}
              <strong className="text-white">{TARIFA_BASE_SOLISTA_EUR.toFixed(2)} €</strong>.
              Kilometraje logístico exacto a {LOGISTICA_EUR_PER_KM.toFixed(2)} €/km (primeros{' '}
              {LOGISTICA_KM_EXENTOS} km exentos).
            </p>
            <div className="text-2xl font-black text-white font-mono">
              {TARIFA_BASE_SOLISTA_EUR.toFixed(2)} €{' '}
              <span className="text-xs text-neutral-500 font-sans font-normal">Base Solista</span>
            </div>
          </div>

          <div className="group rounded-3xl bg-[#09090d]/80 border border-white/10 p-8 backdrop-blur-md transition-all duration-300 hover:border-[#FFEEC8]/50 hover:-translate-y-1 hover:shadow-2xl hover:shadow-[#FFEEC8]/10">
            <div className="text-xs font-mono uppercase tracking-widest text-[#FFEEC8] mb-3 transition-transform duration-300 group-hover:translate-x-0.5">
              02 · Blindaje VIP
            </div>
            <h3 className="text-xl font-bold text-white mb-2">
              Depósito {DEPOSITO_STRIPE_EUR.toFixed(0)} € reserva garantizada
            </h3>
            <p className="text-sm text-neutral-400 leading-relaxed mb-4">
              Tu cliente reserva con un depósito inmutable de{' '}
              <strong className="text-white">{DEPOSITO_STRIPE_EUR.toFixed(2)} €</strong> en Stripe,
              100% deducible del importe total. Bloqueo atómico de fecha sin cancelaciones sorpresa.
            </p>
            <div className="text-2xl font-black text-white font-mono">
              {DEPOSITO_STRIPE_EUR.toFixed(2)} €{' '}
              <span className="text-xs text-neutral-500 font-sans font-normal">Deducible</span>
            </div>
          </div>

          <div className="group rounded-3xl bg-[#09090d]/80 border border-white/10 p-8 backdrop-blur-md transition-all duration-300 hover:border-emerald-400/50 hover:-translate-y-1 hover:shadow-2xl hover:shadow-emerald-400/10">
            <div className="text-xs font-mono uppercase tracking-widest text-emerald-400 mb-3 transition-transform duration-300 group-hover:translate-x-0.5">
              03 · Impacto &amp; Split
            </div>
            <h3 className="text-xl font-bold text-white mb-2">
              pago directo transparente {splitArtistaPct}/{splitEarOsPct}/{splitVimumePct}
            </h3>
            <p className="text-sm text-neutral-400 leading-relaxed mb-4">
              {splitArtistaPct}% Artista ejecutor, {splitEarOsPct}% Infraestructura tecnológica EAR OS y{' '}
              {splitVimumePct}% Impacto Social VIMUME con deducción fiscal Modelo 182 AEAT (Ley 49/2002).
            </p>
            <div className="text-2xl font-black text-emerald-400 font-mono">
              {splitArtistaPct} / {splitEarOsPct} / {splitVimumePct}
            </div>
          </div>
        </section>

        <section className="rounded-3xl bg-[#09090d]/80 border border-white/10 p-8 sm:p-10 backdrop-blur-md space-y-6 transition-all duration-300 hover:border-white/20">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h2 className="text-2xl font-bold text-white">Escala de Comisiones para Prescriptores</h2>
              <p className="text-sm text-neutral-400">
                Wedding Planners, Directores de Fincas, Maitres y Agencias de Eventos.
              </p>
            </div>
            <div className="px-4 py-2 rounded-2xl bg-white/5 border border-white/10 text-xs font-mono text-[#FFEEC8] transition-all duration-300 hover:bg-white/10 hover:border-[#FFEEC8]/40">
              Liquidación en {LIQUIDACION_HORAS}h tras el evento
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-white/10">
            <div className="group p-5 rounded-2xl bg-black/40 border border-white/5 space-y-2 transition-all duration-300 hover:border-[#FFEEC8]/40 hover:bg-black/60 hover:-translate-y-0.5">
              <span className="text-xs text-neutral-400 uppercase font-mono transition-colors duration-300 group-hover:text-[#FFEEC8]">
                Solista en Cóctel / Ceremonia
              </span>
              <div className="text-lg font-bold text-white">
                {RANGO_SOLISTA_MIN_EUR} € a {RANGO_SOLISTA_MAX_EUR} €
              </div>
              <p className="text-xs text-neutral-500">
                Comisión prescriptor: {comisionSolistaMin.toFixed(0)} € – {comisionSolistaMax.toFixed(0)} €
                ({comisionPctLabel}% de honorarios brutos concertados).
              </p>
            </div>
            <div className="group p-5 rounded-2xl bg-black/40 border border-white/5 space-y-2 transition-all duration-300 hover:border-[#FFEEC8]/40 hover:bg-black/60 hover:-translate-y-0.5">
              <span className="text-xs text-neutral-400 uppercase font-mono transition-colors duration-300 group-hover:text-[#FFEEC8]">
                Sonorización &amp; Iluminación
              </span>
              <div className="text-lg font-bold text-white">
                {RANGO_SONORIZACION_MIN_EUR} € a {RANGO_SONORIZACION_MAX_EUR} €
              </div>
              <p className="text-xs text-neutral-500">
                Kits homologados de hasta {SPL_DBA_MAX} dBA con microfonía Shure y columnas Bose F1.
                Comisión: {comisionSonorizacionMin.toFixed(0)} € – {comisionSonorizacionMax.toFixed(0)} €.
              </p>
            </div>
            <div className="group p-5 rounded-2xl bg-black/40 border border-white/5 space-y-2 transition-all duration-300 hover:border-emerald-400/40 hover:bg-black/60 hover:-translate-y-0.5">
              <span className="text-xs text-neutral-400 uppercase font-mono transition-colors duration-300 group-hover:text-emerald-400">
                Producción Integral en Finca
              </span>
              <div className="text-lg font-bold text-white">
                {RANGO_PRODUCCION_MIN_EUR} € a {RANGO_PRODUCCION_MAX_EUR} €
              </div>
              <p className="text-xs text-neutral-500">
                Coordinación 360° de recintos, banquete y acústica. Comisión:{' '}
                {comisionProduccionMin.toFixed(0)} € – {comisionProduccionMax.toFixed(0)} €.
              </p>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-[#09090d]/85 border border-[#FFEEC8]/30 p-7 space-y-3">
            <span className="text-xs font-mono uppercase tracking-widest text-[#FFEEC8] block">
              Suscripción Anual de Pago · Comisión Fija B2B
            </span>
            <h2 className="text-2xl font-bold text-white">
              {AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_RATE} % Fijo con Cuenta Anual Activa
            </h2>
            <p className="text-sm text-neutral-300 leading-relaxed">
              Los afiliados y prescriptores con suscripción anual de pago activa liquidan al{' '}
              <strong className="text-[#FFEEC8]">{AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_RATE} % fijo</strong> en
              operaciones B2B (frente al 10 %–20 % por tramos estándar), con abono garantizado en ≤ 7 días hábiles.
            </p>
            <div className="pt-2">
              <a
                href="/api/legal/contrato-blindado"
                download="el-contrato-blindado-productora-ear.md"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#FFEEC8] hover:bg-[#FFEEC8]/20 transition-colors"
              >
                Descargar El Contrato Blindado (.md)
              </a>
            </div>
          </div>

          <div className="rounded-3xl bg-[#09090d]/85 border border-cyan-400/25 p-7 space-y-3">
            <span className="text-xs font-mono uppercase tracking-widest text-cyan-300 block">
              Verificación KYC Multi-Opción (A Elección)
            </span>
            <h2 className="text-2xl font-bold text-white">
              Elige tu Vía de Validación Equivalente
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm text-neutral-300">
              {KYC_VERIFICATION_METHODS.map((method) => (
                <li key={method.id} className="flex items-start gap-2">
                  <span className="text-cyan-300 font-mono shrink-0">✓</span>
                  <span>
                    <strong className="text-white">{method.label}:</strong> {method.summary}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="rounded-3xl bg-gradient-to-b from-[#09090d] to-black border border-white/10 p-8 sm:p-12 text-center space-y-8 transition-all duration-300 hover:border-[#FFEEC8]/30">
          <div className="max-w-2xl mx-auto space-y-3">
            <h2 className="text-3xl font-black text-white">Activa tu Alianza de alta gama Hoy Mismo</h2>
            <p className="text-sm sm:text-base text-neutral-400">
              Contacta directamente con la Dirección de EAR OS para registrar tu código de prescriptor
              y recibir material promocional exclusivo.
            </p>
          </div>

          <div className="flex flex-wrap justify-center items-center gap-4">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-[#FFEEC8] hover:bg-[#d4a310] text-black font-bold text-sm tracking-wide transition-all duration-300 shadow-lg shadow-[#FFEEC8]/20 hover:shadow-xl hover:shadow-[#FFEEC8]/40 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
            >
              <span className="transition-transform duration-300 group-hover:scale-110">💬</span>
              Contactar por WhatsApp ({CENTRALITA_EAR_OS})
            </a>
            <Link
              href="/reservar/solista"
              className="group inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm tracking-wide border border-white/15 hover:border-white/30 transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
            >
              <span className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
              Reservar Solista ({TARIFA_BASE_SOLISTA_EUR.toFixed(0)} €)
            </Link>
            <Link
              href="/alquiler"
              className="group inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white font-medium text-sm tracking-wide border border-white/10 hover:border-white/20 transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
            >
              <span className="transition-transform duration-300 group-hover:translate-x-0.5">→</span>
              Catálogo de Alquiler
            </Link>
          </div>

          <div className="pt-4 text-xs text-neutral-500 font-mono">
            Soporte Centralita Oficial: {CENTRALITA_EAR_OS} · Cumplimiento Ley 49/2002 y Split{' '}
            {splitArtistaPct}/{splitEarOsPct}/{splitVimumePct}
          </div>
        </section>

        <PartnerMirrorPanel />
      </div>
    </main>
  );
}
