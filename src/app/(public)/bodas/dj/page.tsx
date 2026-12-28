import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import fs from 'node:fs';
import path from 'node:path';
import {
  ArrowRight,
  Check,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { BodasActProgressNav } from '@/components/bodas/BodasActProgressNav';
import { BodasCopyPhoneButton } from '@/components/bodas/BodasCopyPhoneButton';

export const revalidate = 900;

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/bodas/dj',
    title: 'DJ para Bodas con Reserva en España | Productora EAR',
    description:
      'DJs profesionales para bodas con sonido calibrado, iluminación, pista llena y fianza de 100 € deducible en toda España. Consulta disponibilidad.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/bodas/dj',
  },
};

interface CuratedDjRecord {
  readonly id?: string | number;
  readonly slug?: string;
  readonly name?: string;
  readonly category?: string;
  readonly gremioTag?: string;
  readonly province?: string;
  readonly municipality?: string;
  readonly price?: string | number;
  readonly rating?: number;
  readonly img?: string;
}

function getCuratedDJs(): CuratedDjRecord[] {
  try {
    const musicaPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'data', 'providers', 'musica.json');
    if (fs.existsSync(/*turbopackIgnore: true*/ musicaPath)) {
      const data = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ musicaPath, 'utf8')) as unknown;
      const list = Array.isArray(data) ? (data as CuratedDjRecord[]) : [];
      return list
        .filter((p) => {
          const cat = (p.category ?? '').toLowerCase();
          const name = (p.name ?? '').toLowerCase();
          return p.gremioTag === 'dj' || cat.includes('dj') || name.includes('dj');
        })
        .slice(0, 12);
    }
  } catch {
    return [];
  }
  return [];
}

const DJ_PACKS: ReadonlyArray<{
  readonly step: string;
  readonly title: string;
  readonly price: number;
  readonly duration: string;
  readonly featured: boolean;
  readonly bullets: readonly string[];
}> = [
  {
    step: '01',
    title: 'DJ Barra Libre Esencial',
    price: 450,
    duration: '4 h · Cabina + sonido',
    featured: false,
    bullets: [
      'DJ profesional con lectura real de pista',
      'Equipo de sonido calibrado para el espacio',
      'Iluminación LED de pista y montaje incluido',
    ],
  },
  {
    step: '02',
    title: 'DJ Boda Completa',
    price: 750,
    duration: 'Cóctel + banquete + 5 h fiesta',
    featured: true,
    bullets: [
      'Microfonía inalámbrica para ceremonia y discursos',
      'Sonorización de alto alcance sin saturar mesas',
      'Escaleta musical acordada antes del evento',
    ],
  },
  {
    step: '03',
    title: 'DJ + Directo / Violín o Saxo',
    price: 1150,
    duration: 'Jornada completa + show',
    featured: false,
    bullets: [
      'Sesión DJ sincronizada con músico en directo',
      'Puente de luces robóticas para fiesta final',
      `Relevo garantizado y fianza de ${DEPOSITO_STRIPE_EUR} € deducible`,
    ],
  },
];

const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');

export default async function DjParaBodasMasterPage(): Promise<React.JSX.Element> {
  const djs = getCuratedDJs();
  const provinces = Object.entries(PROVINCIAS_52_GRAPH).map(([slug, data]) => ({
    slug,
    name: data.name,
  }));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Servicio de DJ Profesional para Bodas',
    description: `Contratación de DJs profesionales para bodas con sonido calibrado y fianza deducible de ${DEPOSITO_STRIPE_EUR} €.`,
    url: 'https://www.productoraear.com/bodas/dj',
    telephone: CENTRALITA_EAR_OS,
    email: 'info@productoraear.com',
    provider: {
      '@type': 'LocalBusiness',
      name: 'Productora EAR',
      telephone: CENTRALITA_EAR_OS,
      email: 'info@productoraear.com',
      address: { '@type': 'PostalAddress', addressCountry: 'ES' },
    },
    areaServed: { '@type': 'Country', name: 'España' },
    offers: {
      '@type': 'Offer',
      price: '450',
      priceCurrency: 'EUR',
      availability: 'https://schema.org/InStock',
    },
  };

  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* ACTO 01 · PROMESA */}
      <section
        id="acto-01"
        data-bodas-act="01"
        className="scroll-mt-24 border-b border-white/10 bg-[#050609] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <nav aria-label="Migas de pan" className="spector-mono mb-8 flex items-center gap-2 text-xs text-[#ADADAD]">
            <Link href="/" className="hover:text-[#F2F2F2] transition-colors">Inicio</Link>
            <span>/</span>
            <Link href="/bodas" className="hover:text-[#F2F2F2] transition-colors">Bodas</Link>
            <span>/</span>
            <span className="text-[#FFEEC8]">DJs para Bodas</span>
          </nav>

          <p className="spector-mono mb-4 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            01 / Música para la fiesta · 52 provincias
          </p>
          <h1 className="max-w-4xl text-[clamp(38px,5.6vw,78px)] font-semibold leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
            DJs para bodas con pista llena hasta el cierre
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#ADADAD]">
            DJs profesionales con lectura de pista en directo, sonido calibrado para cuidar las mesas,
            iluminación de pista y música acordada antes de tu boda. Reserva segura con fianza de{' '}
            <strong className="text-[#FFEEC8]">{DEPOSITO_STRIPE_EUR} €</strong> 100 % deducible.
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link
              href="/presupuesto?rol=boda&servicio=dj"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
            >
              <span>Pedir presupuesto DJ</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href={`https://wa.me/${WA_DIGITS}?text=${encodeURIComponent('Hola Productora EAR, deseo consultar disponibilidad y presupuesto para un DJ de boda.')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-white/20 px-6 py-3 text-xs uppercase tracking-[0.08em] text-[#F2F2F2] hover:border-[#FFEEC8] hover:text-[#FFEEC8] transition-colors"
            >
              <MessageCircle className="h-4 w-4 text-[#FFEEC8]" aria-hidden="true" />
              <span>WhatsApp Directo</span>
            </a>
            <BodasCopyPhoneButton variant="dark" />
          </div>
        </div>
      </section>

      <BodasActProgressNav />

      <main className="w-full">
        {/* ACTO 02 · PACKS DJ */}
        <section
          id="acto-02"
          data-bodas-act="02"
          className="scroll-mt-28 border-b border-black/10 bg-[#FFFFFF] py-20 text-[#262A2D]"
        >
          <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
            <p className="spector-mono mb-3 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
              02 / Formatos y tarifas
            </p>
            <h2 className="text-[clamp(30px,4.2vw,52px)] font-semibold leading-[1.02] tracking-[-0.03em] text-[#050609]">
              Packs DJ para bodas sin sorpresas
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-[#262A2D]/75">
              Combina sesión DJ con música en directo desde {TARIFA_BASE_SOLISTA_EUR} € ({SOLISTA_KM_INCLUIDOS} km incluidos).
            </p>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {DJ_PACKS.map((pack) => (
                <article
                  key={pack.step}
                  className={`spector-card-hover flex h-full flex-col justify-between border p-6 ${
                    pack.featured
                      ? 'border-[#E5412D] bg-[#050609] text-[#F2F2F2]'
                      : 'border-black/12 bg-[#F9F9F9] text-[#262A2D]'
                  }`}
                >
                  <div className="space-y-4">
                    <span className="spector-mono text-xs text-[#E5412D]">{pack.step} /</span>
                    <h3 className={`text-2xl font-semibold ${pack.featured ? 'text-[#F2F2F2]' : 'text-[#050609]'}`}>
                      {pack.title}
                    </h3>
                    <p className={`spector-mono text-xs uppercase ${pack.featured ? 'text-[#FFEEC8]' : 'text-[#E5412D]'}`}>
                      {pack.duration}
                    </p>
                    <p className="spector-mono text-3xl font-bold tabular-nums">{pack.price} €</p>
                    <ul className="space-y-2 text-sm">
                      {pack.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2">
                          <Check className={`mt-0.5 h-4 w-4 shrink-0 ${pack.featured ? 'text-[#FFEEC8]' : 'text-[#E5412D]'}`} aria-hidden="true" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    href="/presupuesto?rol=boda&servicio=dj"
                    className={`spector-mono mt-8 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] px-4 py-3 text-xs font-semibold uppercase tracking-[0.06em] transition-colors ${
                      pack.featured
                        ? 'bg-[#E5412D] text-white hover:bg-[#c83523]'
                        : 'bg-[#050609] text-[#F2F2F2] hover:bg-[#E5412D]'
                    }`}
                  >
                    Solicitar fecha <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ACTO 03 · CATÁLOGO DE DJS VERIFICADOS */}
        <section
          id="acto-03"
          data-bodas-act="03"
          className="scroll-mt-28 border-b border-white/10 bg-[#0D0F14] py-20 text-[#F2F2F2]"
        >
          <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="spector-mono mb-3 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
                  03 / Selección verificada
                </p>
                <h2 className="text-[clamp(28px,4vw,48px)] font-semibold leading-[1.02] tracking-[-0.03em]">
                  DJs disponibles en nuestra red
                </h2>
              </div>
              <Link
                href="/proveedores?categoria=dj"
                className="spector-mono inline-flex items-center gap-2 text-xs uppercase tracking-[0.08em] text-[#FFEEC8] hover:text-[#E5412D] transition-colors"
              >
                Ver todo el catálogo <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {djs.length > 0 ? (
              <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {djs.map((dj, idx) => {
                  const href = dj.slug ? `/proveedores/${dj.slug}` : '/proveedores?categoria=dj';
                  const location = [dj.municipality, dj.province].filter(Boolean).join(', ') || 'España';
                  return (
                    <Link
                      key={String(dj.id ?? dj.slug ?? idx)}
                      href={href}
                      className="spector-card-hover flex h-full flex-col justify-between border border-white/12 bg-[#050609] p-5 hover:border-[#E5412D] transition-colors"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-lg font-semibold text-[#F2F2F2]">{dj.name ?? 'DJ Profesional'}</h3>
                          {typeof dj.rating === 'number' ? (
                            <span className="spector-mono inline-flex items-center gap-1 text-xs text-[#FFEEC8] shrink-0">
                              <Star className="h-3.5 w-3.5" aria-hidden="true" />
                              {dj.rating.toFixed(1)}
                            </span>
                          ) : null}
                        </div>
                        <p className="flex items-center gap-1.5 text-xs text-[#ADADAD]">
                          <MapPin className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
                          {location}
                        </p>
                      </div>
                      <span className="spector-mono mt-6 inline-flex items-center gap-1.5 text-xs uppercase text-[#F2F2F2]">
                        Ver ficha <ArrowRight className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="mt-8 text-sm text-[#ADADAD]">
                Consulta el listado actualizado de DJs en nuestro catálogo de proveedores verificados.
              </p>
            )}

            <div className="mt-10 flex items-center gap-2 border border-white/10 bg-[#050609] p-5 text-xs text-[#ADADAD]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#FFEEC8]" aria-hidden="true" />
              <span className="spector-mono">
                Garantía de relevo y fianza de {DEPOSITO_STRIPE_EUR} € deducible. Atención directa en {CENTRALITA_EAR_OS}.
              </span>
            </div>
          </div>
        </section>

        {/* ACTO 04 · COBERTURA NACIONAL */}
        <section
          id="acto-04"
          data-bodas-act="04"
          className="scroll-mt-28 border-b border-black/10 bg-[#F9F9F9] py-20 text-[#262A2D]"
        >
          <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
            <p className="spector-mono mb-3 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
              04 / Cobertura nacional
            </p>
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#050609]">
              DJs para bodas en las 52 provincias
            </h2>
            <div className="mt-8 flex flex-wrap gap-2">
              {provinces.map((p) => (
                <Link
                  key={p.slug}
                  href={`/bodas/${p.slug}/dj`}
                  className="spector-mono rounded-[2px] border border-black/12 bg-[#FFFFFF] px-3 py-1.5 text-xs text-[#262A2D] hover:border-[#E5412D] hover:text-[#E5412D] transition-colors"
                >
                  {p.name}
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
