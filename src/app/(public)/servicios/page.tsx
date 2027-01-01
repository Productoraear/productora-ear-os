import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Car, Heart, Music, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { listKitsWithAvailability } from '@/modules/rental-erp/inventory-service';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { SpectorOdometer } from '@/components/spector/SpectorOdometer';
import {
  ServiciosCatalogPacks,
  type EarCoreKitDTO,
} from '@/components/servicios/ServiciosCatalogPacks';
import { ServiciosCopyPhoneButton } from '@/components/servicios/ServiciosCopyPhoneButton';

export const revalidate = 300;

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/servicios',
    title: 'Servicios de Producción para Eventos | Productora EAR',
    description:
      'Sonido profesional, música en directo, DJ, iluminación y transporte VIP para eventos con presupuesto cerrado y fianza de 100 € deducible en España.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/servicios',
  },
};

async function loadEarCoreKitsSafe(): Promise<EarCoreKitDTO[]> {
  try {
    const startsAt = new Date(Date.now() + 7 * 86_400_000);
    const endsAt = new Date(startsAt.getTime() + 86_400_000);
    const rows = await listKitsWithAvailability(startsAt, endsAt, 'ear-core');
    return rows
      .filter((row) => row.isActive)
      .slice(0, 12)
      .map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description,
        dailyCents: row.dailyCents,
        componentsCount: row.items.length,
        availableKits: row.availability.maxAvailableKits,
      }));
  } catch {
    return [];
  }
}

const QUICK_ROUTES: ReadonlyArray<{
  readonly num: string;
  readonly title: string;
  readonly body: string;
  readonly href: string;
  readonly icon: typeof Music;
}> = [
  {
    num: '01',
    title: 'Bodas y celebraciones',
    body: 'Ceremonia, cóctel, banquete y fiesta con fianza deducible.',
    href: '/bodas',
    icon: Heart,
  },
  {
    num: '02',
    title: 'Mariachis de gala',
    body: 'Serenatas y repertorio en directo en las 52 provincias.',
    href: '/mariachis',
    icon: Music,
  },
  {
    num: '03',
    title: 'Transporte VIP y flota',
    body: 'Chófer privado y traslados ejecutivos para eventos.',
    href: '/servicios/transporte-vip',
    icon: Car,
  },
  {
    num: '04',
    title: 'Artistas y catálogo',
    body: 'Solistas, bandas y especialistas verificados.',
    href: '/artistas',
    icon: Users,
  },
];

const GUARANTEES: ReadonlyArray<{
  readonly num: string;
  readonly title: string;
  readonly body: string;
}> = [
  {
    num: '01',
    title: 'Fecha, lugar y aforo',
    body: 'Definimos cobertura sonora, tiempos clave y formato musical idóneo.',
  },
  {
    num: '02',
    title: 'Presupuesto cerrado',
    body: 'Ves cada concepto por escrito antes de aceptar, sin recargos ocultos.',
  },
  {
    num: '03',
    title: `Fianza ${DEPOSITO_STRIPE_EUR} € deducible`,
    body: 'Bloquea tu fecha y equipo con contrato claro y relevo garantizado.',
  },
  {
    num: '04',
    title: 'Ejecución puntual',
    body: `Seguimiento directo desde nuestra centralita (${CENTRALITA_EAR_OS}).`,
  },
];

const FEATURED_PROVINCES = [
  { slug: 'madrid', name: 'Madrid' },
  { slug: 'barcelona', name: 'Barcelona' },
  { slug: 'toledo', name: 'Toledo' },
  { slug: 'valencia', name: 'Valencia' },
  { slug: 'sevilla', name: 'Sevilla' },
  { slug: 'malaga', name: 'Málaga' },
  { slug: 'alicante', name: 'Alicante' },
  { slug: 'zaragoza', name: 'Zaragoza' },
] as const;

export default async function ServiciosPage(): Promise<React.JSX.Element> {
  const erpKits = await loadEarCoreKitsSafe();

  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#FFFFFF] text-[#050609]">
      {/* PANTALLA 1 · HERO COMPACTO + BANNER LUCES NAVIDAD + ACCESOS RÁPIDOS */}
      <section
        data-servicios-screen="1"
        className="border-b border-black/10 bg-[#FFFFFF] py-10 sm:py-14"
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <p className="spector-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
                Servicios y producción · 52 provincias
              </p>
              <h1 className="text-[36px] sm:text-[52px] lg:text-[64px] font-semibold leading-[0.98] tracking-[-0.04em] text-[#050609]">
                Servicios de <span className="text-[#E5412D]">producción real</span>.
              </h1>
              <p className="text-base sm:text-lg leading-relaxed text-[#050609]/75 max-w-2xl">
                Sonido profesional, música en directo desde {TARIFA_BASE_SOLISTA_EUR} € ({SOLISTA_KM_INCLUIDOS} km incluidos), DJ, iluminación y transporte VIP. Suma lo que necesites a tu carrito sin registro previo.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/presupuesto"
                  className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
                >
                  <span>Calcular presupuesto</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <ServiciosCopyPhoneButton variant="light" />
              </div>
            </div>

            <div className="lg:col-span-5">
              <Link
                href="/arsenal/luces-navidad"
                className="group block rounded-[2px] border border-[#E5412D]/40 bg-[#050609] p-6 sm:p-7 text-[#F2F2F2] hover:border-[#E5412D] transition-colors space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-2.5 py-1 text-[10px] uppercase tracking-[0.08em] text-white">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Catálogo destacado</span>
                  </span>
                  <span className="spector-mono text-xs text-[#FFEEC8]">652 refs.</span>
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#FFFFFF]">
                    Luces de Navidad con precio visible
                  </h2>
                  <p className="text-sm text-[#ADADAD]">
                    Cortinas LED, arcos, figuras gigantes y guirnaldas para fincas, comercios y ayuntamientos.
                  </p>
                </div>
                <span className="spector-mono inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.08em] text-[#FFEEC8] group-hover:translate-x-0.5 transition-transform">
                  <span>Abrir catálogo de luces</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            {QUICK_ROUTES.map((r) => {
              const Icon = r.icon;
              return (
                <Link
                  key={r.num}
                  href={r.href}
                  className="group flex items-start justify-between gap-3 rounded-[2px] border border-black/12 bg-[#F9F9F9] p-4 hover:border-[#E5412D] transition-colors"
                >
                  <div className="space-y-1">
                    <span className="spector-mono text-[10px] text-[#E5412D]">{r.num} /</span>
                    <h3 className="text-sm font-semibold text-[#050609] group-hover:text-[#E5412D] transition-colors">
                      {r.title}
                    </h3>
                    <p className="text-xs text-[#050609]/70">{r.body}</p>
                  </div>
                  <Icon className="h-4 w-4 shrink-0 text-[#E5412D] mt-0.5" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* PANTALLA 2 · PACKS + KITS PROPIOS + CATÁLOGO AV CONECTADOS AL CARRITO ÚNICO */}
      <section
        id="catalogo"
        data-servicios-screen="2"
        className="border-b border-black/10 bg-[#F9F9F9] py-12 sm:py-16"
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-8">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="spector-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
                Catálogo interactivo · Sin registro previo
              </p>
              <h2 className="mt-1 text-[28px] sm:text-[40px] font-semibold leading-[1.02] tracking-[-0.03em] text-[#050609]">
                Packs, kits propios y técnica AV
              </h2>
            </div>
            <p className="max-w-md text-sm text-[#050609]/70">
              Añade cualquier pack o kit a tu carrito en un clic. Tu selección se mantiene guardada mientras navegas.
            </p>
          </div>

          <ServiciosCatalogPacks erpKits={erpKits} />
        </div>
      </section>

      {/* PANTALLA 3 · CIFRAS + GARANTÍAS + PROVINCIAS + CIERRE */}
      <div data-servicios-screen="3" className="w-full">
        <SpectorOdometer
          metrics={[
            { key: 'provinces', label: 'Provincias cubiertas', value: 52, suffix: '' },
            { key: 'base_rate', label: 'Solista desde', value: TARIFA_BASE_SOLISTA_EUR, suffix: '€' },
            { key: 'free_km', label: 'Kilómetros incluidos', value: SOLISTA_KM_INCLUIDOS, suffix: 'km' },
            { key: 'deposit', label: 'Fianza deducible', value: DEPOSITO_STRIPE_EUR, suffix: '€' },
          ]}
        />

        <section className="border-b border-black/10 bg-[#FFFFFF] py-12 sm:py-16">
          <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-10">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {GUARANTEES.map((g) => (
                <div
                  key={g.num}
                  className="rounded-[2px] border border-black/12 bg-[#F9F9F9] p-5 space-y-2"
                >
                  <span className="spector-mono text-xs text-[#E5412D]">{g.num} /</span>
                  <h3 className="text-base font-semibold text-[#050609]">{g.title}</h3>
                  <p className="text-xs leading-relaxed text-[#050609]/75">{g.body}</p>
                </div>
              ))}
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#050609]">
                  Producción de sonido e iluminación por provincia
                </h2>
                <Link
                  href="/reclamar-perfil"
                  className="spector-mono inline-flex items-center gap-1.5 text-xs text-[#E5412D] hover:underline"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Alta gratuita para proveedores</span>
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {FEATURED_PROVINCES.map((p) => (
                  <Link
                    key={p.slug}
                    href={`/servicios/sonido-iluminacion/${p.slug}`}
                    className="flex items-center justify-between rounded-[2px] border border-black/12 bg-[#F9F9F9] px-4 py-3 text-sm font-medium text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D] transition-colors"
                  >
                    <span>{p.name}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
