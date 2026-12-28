import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { BodasCopyPhoneButton } from '@/components/bodas/BodasCopyPhoneButton';

const SERVICIOS: Readonly<Record<string, { label: string; blurb: string }>> = {
  dj: { label: 'DJ para bodas', blurb: 'Ceremonia, cóctel y pista cuidada con sonido profesional.' },
  mariachi: { label: 'Mariachi', blurb: 'Serenata, entrada de novios y repertorio en directo.' },
  sonido: { label: 'Sonido e iluminación', blurb: 'Equipo calibrado para el aforo y la finca.' },
  fincas: { label: 'Fincas y espacios', blurb: 'Espacios para ceremonia y banquete con aforo verificado.' },
  catering: { label: 'Catering y gastronomía', blurb: 'Brasas, cocina propia y menús cerrados por escrito.' },
};

function fmt(n: number): string {
  return new Intl.NumberFormat('es-ES').format(n);
}

interface BodasProvinciaLandingProps {
  readonly provincia: string;
  readonly servicio?: string;
  readonly municipio?: string;
}

export default function BodasProvinciaLanding({
  provincia,
  servicio,
  municipio,
}: BodasProvinciaLandingProps): React.JSX.Element | null {
  const prov = PROVINCIAS_52_GRAPH[provincia];
  if (!prov) return null;

  const svc = servicio ? SERVICIOS[servicio] : undefined;
  const svcLabel = svc?.label ?? (servicio ? servicio.replace(/-/g, ' ') : null);
  const locationLabel = municipio ? `${municipio} (${prov.name})` : prov.name;
  const h1 = svcLabel ? `${svcLabel} en ${locationLabel}` : `Bodas en ${locationLabel}`;

  const faqs = [
    {
      q: `¿Cuánto cuesta el desplazamiento a ${locationLabel}?`,
      a: `Desde el hub central hay unos ${fmt(prov.distanceFromHubKm)} km hasta ${prov.capital}. Los primeros ${SOLISTA_KM_INCLUIDOS} km están incluidos; el desplazamiento base orientativo es de ${fmt(prov.deliveryCostBase)} €.`,
    },
    {
      q: `¿Cómo reservo la fecha de mi boda en ${locationLabel}?`,
      a: `Con una fianza de ${fmt(DEPOSITO_STRIPE_EUR)} € (100 % deducible) bloqueas la fecha por escrito y recibes el presupuesto cerrado.`,
    },
  ];

  return (
    <div className="w-full" data-bodas-provincia={provincia}>
      {/* Acto 01 · Hero Editorial */}
      <section className="border-b border-white/10 bg-[#050609] py-16 sm:py-24 text-[#F2F2F2]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <nav aria-label="Migas de pan" className="spector-mono mb-8 flex flex-wrap items-center gap-2 text-xs text-[#ADADAD]">
            <Link href="/" className="hover:text-[#F2F2F2] transition-colors">Inicio</Link>
            <span>/</span>
            <Link href="/bodas" className="hover:text-[#F2F2F2] transition-colors">Bodas</Link>
            <span>/</span>
            <Link href={`/bodas/${provincia}`} className="hover:text-[#F2F2F2] transition-colors">{prov.name}</Link>
            {svcLabel ? (
              <>
                <span>/</span>
                <span className="text-[#FFEEC8]">{svcLabel}</span>
              </>
            ) : null}
          </nav>

          <p className="spector-mono mb-4 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            01 / Cobertura {prov.community}
          </p>
          <h1 className="max-w-4xl text-[clamp(38px,5.6vw,78px)] font-semibold leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
            {h1}
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#ADADAD]">
            Música en directo, sonido profesional y proveedores verificados para tu boda en {locationLabel}.
            Solista desde <strong className="text-[#FFEEC8]">{fmt(TARIFA_BASE_SOLISTA_EUR)} €</strong> con presupuesto
            cerrado y atención directa desde {CENTRALITA_EAR_OS}.
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link
              href={`/presupuesto?rol=boda&provincia=${encodeURIComponent(prov.name)}`}
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
            >
              <span>Pedir presupuesto</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={`/proveedores?provincia=${encodeURIComponent(prov.name)}`}
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-white/20 px-6 py-3 text-xs uppercase tracking-[0.08em] text-[#F2F2F2] hover:border-[#FFEEC8] hover:text-[#FFEEC8] transition-colors"
            >
              Ver proveedores
            </Link>
            <BodasCopyPhoneButton variant="dark" />
          </div>
        </div>
      </section>

      {/* Acto 02 · Servicios */}
      <section className="border-b border-black/10 bg-[#FFFFFF] py-16 sm:py-20 text-[#262A2D]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <p className="spector-mono mb-3 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            02 / Disciplinas disponibles
          </p>
          <h2 className="text-[clamp(30px,4vw,52px)] font-semibold leading-[1.02] tracking-[-0.03em] text-[#050609]">
            Servicios de boda en {locationLabel}
          </h2>
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(SERVICIOS).map(([key, item], idx) => (
              <Link
                key={key}
                href={`/bodas/${provincia}/${key}`}
                className="spector-card-hover group flex h-full flex-col justify-between border border-black/12 bg-[#F9F9F9] p-6 transition-colors hover:border-[#E5412D]"
              >
                <div className="space-y-3">
                  <span className="spector-mono text-xs text-[#E5412D]">0{idx + 1} /</span>
                  <h3 className="text-xl font-semibold tracking-[-0.02em] text-[#050609] group-hover:text-[#E5412D] transition-colors">
                    {item.label} en {prov.name}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#262A2D]/75">{item.blurb}</p>
                </div>
                <span className="spector-mono mt-6 inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.06em] text-[#050609]">
                  Explorar <ArrowRight className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Acto 03 · Precios transparentes y Garantía */}
      <section className="border-b border-black/10 bg-[#F9F9F9] py-16 text-[#262A2D]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 space-y-3">
              <p className="spector-mono text-xs uppercase tracking-[0.1em] text-[#E5412D]">
                03 / Precios y garantía
              </p>
              <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#050609]">
                Tarifas claras en {prov.name}
              </h2>
              <p className="text-sm text-[#262A2D]/75">
                Sin sorpresas ni comisiones escondidas. Todo queda confirmado por escrito antes del evento.
              </p>
            </div>
            <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="border border-black/12 bg-[#FFFFFF] p-5">
                <p className="spector-mono text-[11px] uppercase text-[#262A2D]/60">Solista directo</p>
                <p className="spector-mono mt-2 text-2xl font-bold text-[#050609] tabular-nums">
                  {fmt(TARIFA_BASE_SOLISTA_EUR)} €
                </p>
                <p className="mt-1 text-xs text-[#262A2D]/70">{SOLISTA_KM_INCLUIDOS} km incluidos</p>
              </div>
              <div className="border border-black/12 bg-[#FFFFFF] p-5">
                <p className="spector-mono text-[11px] uppercase text-[#262A2D]/60">Desplazamiento base</p>
                <p className="spector-mono mt-2 text-2xl font-bold text-[#050609] tabular-nums">
                  {fmt(prov.deliveryCostBase)} €
                </p>
                <p className="mt-1 text-xs text-[#262A2D]/70">Hasta {prov.capital}</p>
              </div>
              <div className="border border-[#E5412D] bg-[#050609] p-5 text-[#F2F2F2]">
                <p className="spector-mono text-[11px] uppercase text-[#FFEEC8]">Fianza reserva</p>
                <p className="spector-mono mt-2 text-2xl font-bold text-[#F2F2F2] tabular-nums">
                  {fmt(DEPOSITO_STRIPE_EUR)} €
                </p>
                <p className="mt-1 text-xs text-[#ADADAD]">100 % deducible</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Acto 04 · Preguntas frecuentes */}
      <section className="border-b border-white/10 bg-[#0D0F14] py-16 text-[#F2F2F2]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <p className="spector-mono mb-3 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            04 / Preguntas frecuentes
          </p>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {faqs.map((f) => (
              <div key={f.q} className="border border-white/10 bg-[#050609] p-6">
                <h3 className="flex items-start gap-2.5 text-base font-semibold text-[#F2F2F2]">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[#E5412D]" aria-hidden="true" />
                  <span>{f.q}</span>
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#ADADAD]">{f.a}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex items-center gap-2 text-xs text-[#ADADAD]">
            <ShieldCheck className="h-4 w-4 text-[#FFEEC8]" aria-hidden="true" />
            <span className="spector-mono">
              Confirmación humana directa en {CENTRALITA_EAR_OS}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
