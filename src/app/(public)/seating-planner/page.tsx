import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import SeatingPlanner from '@/components/seating/SeatingPlanner';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
} from '@/lib/constants/ear-os-ssot';
import { isTableShapeValue, readPaxFromQuery } from '@/lib/seating/seating-codec';
import type { TableShape } from '@/lib/seating/seating-plan';
import { EZKERTZA_BERRIA_SEATING_PRESET } from '@/lib/constants/ezkertza-berria-entity';
import { SceneRule } from '@/components/home/SceneDirectorProvider';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';
import { SpectorReveal } from '@/components/spector/SpectorReveal';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/seating-planner",
    title: "Planificador de Mesas Online en España | Productora EAR",
    description: "Planificador de Mesas Online con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Planificador de Mesas Online en España | Productora EAR",
  description: "Planificador de Mesas Online con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/seating-planner",
  },
};

/**
 * VALOR DE CATÁLOGO DE LA HERRAMIENTA (ancla de cortesía).
 *
 * Vive en la ruta (no en el catálogo de tarifas de servicio sellado por hash).
 * El depósito sigue siendo `DEPOSITO_STRIPE_EUR` y 100 % deducible: no hay segundo cobro.
 */
const SEATING_PLANNER_CATALOG_VALUE_EUR = 190;

const EUR_FORMAT = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Next.js 16: `searchParams` es una promesa (resolución obligatoria). */
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstValue(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  return null;
}

export default async function SeatingPlannerPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const pax = readPaxFromQuery(firstValue(params.pax)) ?? 80;
  /**
   * Preset de espacio de referencia: el aforo llega de `EZKERTZA_BERRIA_SEATING_PRESET`
   * (salón acristalado 200 pax y jardín/carpa 350 pax). `?aforo=` explícito manda si llega.
   */
  const presetParam = firstValue(params.preset);
  const presetVenueCapacity =
    presetParam === 'ezkertza' || presetParam === 'otzarreta'
      ? EZKERTZA_BERRIA_SEATING_PRESET.exteriorGarden.capacityPax
      : 0;
  const venueCapacity = readPaxFromQuery(firstValue(params.aforo)) ?? presetVenueCapacity;
  const shapeParam = firstValue(params.tipo);
  const shape: TableShape = shapeParam !== null && isTableShapeValue(shapeParam) ? shapeParam : 'round';
  const presupuestoHref = `/presupuesto?pax=${pax}${venueCapacity > 0 ? `&aforo=${venueCapacity}` : ''}`;

  return (
    <div className="spector-root pt-24 min-h-screen overflow-x-clip bg-[#FFFFFF] text-[#050609]">
      <SpectorNavbar activePath="/seating-planner" />
      <main className="px-4 pb-20 pt-8 md:px-8">
        <div className="mx-auto max-w-[1440px] space-y-10">
        <SceneRule
          scene={{
            id: 'seat-01',
            slug: 'seat-01-seating-planner',
            label: 'SEATING · PLANNER',
            ctaLabel: 'Abrir presupuesto',
            ctaHref: '/presupuesto',
          }}
        />
        <header className="grid gap-8 lg:grid-cols-12 lg:items-end border-b border-black/10 pb-8">
          <div className="lg:col-span-8">
            <p className="spector-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D] mb-3">
              Seating Planner · Vista 2D / 3D y Modo Enfoque
            </p>
            <h1 className="text-[38px] sm:text-[60px] lg:text-[82px] font-normal leading-[0.96] tracking-[-0.05em] text-[#050609] [overflow-wrap:break-word] [min-width:0]">
              Planifica las mesas sobre tu presupuesto cerrado
            </h1>
            <p className="mt-4 max-w-[68ch] text-sm leading-relaxed text-[#52565E] sm:text-base">
              Mesas redondas, rectangulares y presidenciales en vista cenital 2D o perspectiva 3D. Pulsa
              cualquier mesa para entrar en modo enfoque de mesa única, gestionar plazas y alérgenos sin
              obstáculos, y pasar el plano directo a tu presupuesto.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href="#plano"
                className="spector-mono inline-flex min-h-[46px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 text-xs font-semibold uppercase tracking-[0.08em] text-[#FFFFFF] hover:bg-[#c93523] transition-colors"
              >
                Abrir el plano interactivo
              </a>
              <Link
                href={presupuestoHref}
                className="spector-mono inline-flex min-h-[46px] items-center gap-2 rounded-[2px] border border-black/20 bg-[#F9F9F9] px-5 text-xs uppercase tracking-[0.08em] text-[#050609] hover:border-[#E5412D] transition-colors"
              >
                Pasar {pax} invitados a presupuesto <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Ficha técnica del lienzo */}
          <dl className="grid grid-cols-3 gap-4 border-t border-black/10 pt-5 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <div>
              <dt className="spector-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Rejilla</dt>
              <dd className="mt-1 spector-mono text-2xl tabular-nums text-[#050609]">1 m</dd>
            </div>
            <div>
              <dt className="spector-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Plazas</dt>
              <dd className="mt-1 spector-mono text-2xl tabular-nums text-[#050609]">2 a 12</dd>
            </div>
            <div>
              <dt className="spector-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Salida</dt>
              <dd className="mt-1 spector-mono text-2xl text-[#E5412D]">A4 / SVG</dd>
            </div>
          </dl>
        </header>

        {/* Lienzo interactivo 2D/3D + Modo Enfoque de mesa única */}
        <div id="plano" className="scroll-mt-28 rounded-none border border-black/15 bg-[#F9F9F9] p-2 sm:p-4">
          <div className="rounded-[2px]">
            <SeatingPlanner
              initialPax={pax}
              initialVenueCapacity={venueCapacity}
              initialShape={shape}
              initialEventName=""
              catalogValueEur={EUR_FORMAT.format(SEATING_PLANNER_CATALOG_VALUE_EUR)}
              depositEur={EUR_FORMAT.format(DEPOSITO_STRIPE_EUR)}
              phoneE164={CENTRALITA_EAR_OS}
            />
          </div>
        </div>

        {/* Evidencia operativa: cifras leídas del catálogo oficial */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5 space-y-1.5">
            <p className="spector-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Aforo salón / carpa</p>
            <p className="spector-mono text-xl font-semibold text-[#050609] tabular-nums">
              {EZKERTZA_BERRIA_SEATING_PRESET.interiorSalon.capacityPax} /{' '}
              {EZKERTZA_BERRIA_SEATING_PRESET.exteriorGarden.capacityPax}
            </p>
            <p className="text-xs leading-relaxed text-[#52565E]">
              {EZKERTZA_BERRIA_SEATING_PRESET.interiorSalon.label} y {EZKERTZA_BERRIA_SEATING_PRESET.exteriorGarden.label}
            </p>
          </div>
          <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5 space-y-1.5">
            <p className="spector-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Pago directo transparente</p>
            <p className="spector-mono text-xl font-semibold text-[#050609] tabular-nums">
              {Math.round(SPLIT_SOBERANO.artista * 100)} / {Math.round(SPLIT_SOBERANO.earOs * 100)} /{' '}
              {Math.round(SPLIT_SOBERANO.vimume * 100)}
            </p>
            <p className="text-xs leading-relaxed text-[#52565E]">Artista, infraestructura y VIMUME</p>
          </div>
          <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5 space-y-1.5">
            <p className="spector-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Sonido profesional</p>
            <p className="spector-mono text-xl font-semibold text-[#050609]">
              Calibrado, &lt; {LIMITE_SPL_DB} dB
            </p>
            <p className="text-xs leading-relaxed text-[#52565E]">Ley 37/2003, control acústico</p>
          </div>
          <div className="rounded-none border border-[#E5412D]/40 bg-[#F9F9F9] p-5 space-y-1.5">
            <p className="spector-mono text-[10px] uppercase tracking-[0.12em] text-[#E5412D]">Canal único</p>
            <p className="spector-mono text-xl font-semibold text-[#050609] tabular-nums">{CENTRALITA_EAR_OS}</p>
            <p className="text-xs leading-relaxed text-[#52565E]">Revisión humana del plano</p>
          </div>
        </section>

        <SpectorReveal>
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-none border border-black/10 bg-[#F9F9F9] p-6">
            <p className="flex items-center gap-2 text-xs leading-relaxed text-[#52565E]">
              <ShieldCheck size={15} className="shrink-0 text-[#E5412D]" aria-hidden="true" />
              El plano no cotiza: organiza. Cualquier importe del evento nace del presupuesto sellado.
            </p>
            <Link
              href={presupuestoHref}
              className="spector-mono inline-flex items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-3 text-xs uppercase tracking-[0.08em] text-[#FFFFFF] hover:bg-[#c93523] transition-colors"
            >
              Llevar {pax} invitados a presupuesto <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </section>
        </SpectorReveal>
      </div>
    </main>
    <SpectorFooter sourceRoute="/seating-planner" />
  </div>
  );
}
