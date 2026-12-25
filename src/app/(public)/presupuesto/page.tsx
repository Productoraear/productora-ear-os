import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import React from 'react';
import { Metadata } from 'next';
import TinderMatcherClient from '@/app/components/public/TinderMatcherClient';
import { BlackBoxConciergePanel } from '@/features/presupuesto/ui/BlackBoxConciergePanel';
import { matchBlackBoxPack, type BlackBoxInput } from '@/lib/presupuesto/blackbox-matcher';
import { validateRealEventDate } from '@/lib/presupuesto/presupuesto-engine';
import { getVarenoEditorialConfig } from '@/lib/config/vareno-editorial-config';
import {
  PROVINCES_52_NEIGHBORS,
  normalizeProvinceKey,
} from '@/lib/matching/neighbor-provinces-geo';
import { ArrowRight, LayoutList, ShieldCheck } from 'lucide-react';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import { isSeatingPlanHash, readPaxFromQuery } from '@/lib/seating/seating-codec';
import { buildDefaultPlan } from '@/lib/seating/seating-plan';
import SeatingValuePanel from '@/components/seating/SeatingValuePanel';
import PresupuestoExperienceShell, {
  type PreselectionInfo,
} from '@/features/presupuesto/ui/PresupuestoExperienceShell';
import {
  DynamicRoleBreakdownPanel,
  type DynamicRoleContext,
} from '@/components/presupuesto/DynamicRoleBreakdownPanel';
import { SceneRule } from '@/components/home/SceneDirectorProvider';
import IntentFaqAccordion from '@/components/seo/IntentFaqAccordion';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/presupuesto",
    title: "Configurador de Presupuesto Cerrado | Productora EAR",
    description: "Calcula DJ, pantallas LED, catering y música sin esperar días: solista desde 350 € (100 km incluidos), fianza 100 € en Stripe y enlace compartible 72 h.",
  }),
  title: "Configurador de Presupuesto Cerrado | Productora EAR",
  description: "Calcula DJ, pantallas LED, catering y música sin esperar días: solista desde 350 € (100 km incluidos), fianza 100 € en Stripe y enlace compartible 72 h.",
  alternates: {
    canonical: "https://www.productoraear.com/presupuesto",
  },
};

const SEATING_PLANNER_CATALOG_VALUE_EUR = 190;

const EUR_FORMAT = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstValue(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  return null;
}

function resolveCanonicalProvince(raw: string): string {
  const key = normalizeProvinceKey(raw || 'Madrid');
  return PROVINCES_52_NEIGHBORS[key]?.name ?? (raw || 'Madrid');
}

function formatPreselectedDisplayName(slug: string): string {
  if (slug === 'edwin-agudelo') return 'Edwin Agudelo (Solista / Gala)';
  if (slug === 'restaurante-ezkertza-berria') {
    return 'Restaurante Ezkertza Berria';
  }
  return slug
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

function SeatingPlanningBanner({ planHash }: { readonly planHash: string }) {
  return (
    <section
      aria-labelledby="seating-courtesy-title"
      className="rounded-2xl border border-[#FFEEC8]/40 bg-[#FFEEC8]/5 p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[#FFEEC8]">
            <LayoutList size={12} aria-hidden="true" /> Plano de mesas vinculado
          </p>
          <h2
            id="seating-courtesy-title"
            className="font-syne text-lg font-black uppercase leading-tight text-white sm:text-xl"
          >
            Seating Planner Pro ({EUR_FORMAT.format(SEATING_PLANNER_CATALOG_VALUE_EUR)} €) incluido de cortesía con tu depósito de {EUR_FORMAT.format(DEPOSITO_STRIPE_EUR)} €
          </h2>
          <p className="max-w-3xl text-xs leading-relaxed text-zinc-400">
            Tu plano viaja con este presupuesto (referencia{' '}
            <span className="font-mono text-[#FFEEC8]">{planHash}</span>). El depósito de{' '}
            <span className="font-mono text-white">
              {EUR_FORMAT.format(DEPOSITO_STRIPE_EUR)} €
            </span>{' '}
            es 100 % deducible del importe total del evento: no hay un segundo cobro por el plano.
          </p>
        </div>
        <a
          href="#configurador-partidas"
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#FFEEC8] px-4 py-2 text-xs font-bold uppercase tracking-wider text-black transition-colors hover:bg-[#f5c94a]"
        >
          Cotizar ahora <ArrowRight size={14} aria-hidden="true" />
        </a>
      </div>
      <p className="mt-3 flex items-center gap-2 text-[11px] text-zinc-500">
        <ShieldCheck size={13} className="text-emerald-400" aria-hidden="true" />
        El plano organiza la sala; el importe del evento nace siempre del presupuesto sellado.
      </p>
    </section>
  );
}

function SeatingValuationPanel({
  pax,
  venueCapacity,
  planHash,
}: {
  readonly pax: number;
  readonly venueCapacity: number;
  readonly planHash: string;
}) {
  const plan = buildDefaultPlan({ pax, venueCapacity, eventName: 'Evento' });
  return (
    <section
      aria-labelledby="seating-valuation-title"
      className="scroll-mt-32 space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="seating-valuation-title"
          className="font-syne text-lg font-black uppercase leading-tight text-white sm:text-xl"
        >
          Coste del plano para {pax} comensales
        </h2>
        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          plano referenciado <span className="text-[#FFEEC8]">{planHash}</span>
        </span>
      </div>
      <p className="max-w-3xl text-xs leading-relaxed text-zinc-400">
        Cada concepto del montaje se detalla por separado y se puede ajustar: mesas, etiquetas de sitio, carteles y gestión de invitados.
      </p>
      <SeatingValuePanel
        plan={plan}
        print={{ seatCards: false, tableCards: true }}
        payer="included"
        depositEur={EUR_FORMAT.format(DEPOSITO_STRIPE_EUR)}
      />
    </section>
  );
}

export default async function PresupuestoPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const varenoConfig = getVarenoEditorialConfig();

  const seatingPlanHash = firstValue(params.seatingPlan);
  const showSeatingBanner =
    seatingPlanHash !== null && isSeatingPlanHash(seatingPlanHash);
  const seatingPax = readPaxFromQuery(firstValue(params.pax)) ?? 0;
  const seatingVenueCapacity = readPaxFromQuery(firstValue(params.aforo)) ?? 0;

  const quoteTokenParam = firstValue(params.quote) ?? undefined;
  const sessionIdParam = firstValue(params.session_id) ?? undefined;
  const artistParam = firstValue(params.artista) ?? undefined;
  const providerParam = firstValue(params.proveedor) ?? undefined;

  const rawProvince =
    firstValue(params.provincia) ??
    (providerParam === 'restaurante-ezkertza-berria' ? 'Bizkaia' : 'Madrid');
  const provinceParam = resolveCanonicalProvince(rawProvince);

  const dateParam = firstValue(params.fecha) ?? '2027-06-19';
  const dateValidation = validateRealEventDate(dateParam, false);
  const safePackDate = dateValidation.ok ? dateValidation.isoDate : '2027-06-19';

  const paxParamRaw = Number(firstValue(params.pax));
  const initialPax =
    Number.isFinite(paxParamRaw) && paxParamRaw > 0
      ? Math.round(paxParamRaw)
      : seatingPax > 0
      ? seatingPax
      : 100;

  const baseQuery = Number(firstValue(params.base));
  const initialBaseEur =
    Number.isFinite(baseQuery) && baseQuery > 0 ? baseQuery : undefined;
  const budgetParamRaw = Number(firstValue(params.presupuesto));
  const initialBudgetEur =
    Number.isFinite(budgetParamRaw) && budgetParamRaw >= 350
      ? budgetParamRaw
      : initialBaseEur;

  const rawRole = firstValue(params.rol) ?? firstValue(params.vertical);
  const initialRole: DynamicRoleContext =
    rawRole === 'b2g' ||
    rawRole === 'empresa' ||
    rawRole === 'gran_produccion' ||
    rawRole === 'particular' ||
    rawRole === 'boda'
      ? rawRole
      : artistParam === 'edwin-agudelo'
      ? 'particular'
      : 'boda';

  const occasionForPack: BlackBoxInput['occasion'] =
    initialRole === 'b2g'
      ? 'ayuntamiento_b2g'
      : initialRole === 'empresa'
      ? 'corporativo'
      : initialRole === 'particular'
      ? 'fiesta_privada'
      : 'boda';

  const safePackBudget =
    initialBudgetEur && initialBudgetEur >= 350
      ? initialBudgetEur > 500000
        ? 500000
        : initialBudgetEur
      : 12000;

  const safePackPax =
    initialPax < 10 ? 10 : initialPax > 2000 ? 2000 : initialPax;

  const initialBlackBoxPack = matchBlackBoxPack({
    occasion: occasionForPack,
    date: safePackDate,
    provinceOrLocation: provinceParam,
    pax: safePackPax,
    targetBudgetEur: safePackBudget,
  });

  const preselection: PreselectionInfo | null = artistParam
    ? {
        kind: 'artista',
        slug: artistParam,
        displayName: formatPreselectedDisplayName(artistParam),
        province: provinceParam,
      }
    : providerParam
    ? {
        kind: 'proveedor',
        slug: providerParam,
        displayName: formatPreselectedDisplayName(providerParam),
        province: provinceParam,
      }
    : null;

  const validSeatingHash =
    showSeatingBanner && seatingPlanHash !== null ? seatingPlanHash : null;

  return (
    <main className="min-h-screen bg-[#080807] text-[#FFFBF2] pt-24 pb-24">
      <div className="max-w-[1440px] mx-auto px-5 md:px-12 lg:px-16 space-y-6">
        <header className="border-b border-[#2B2A26] pb-4 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              Configurador paso a paso · Resumen en vivo
            </p>
            <h1 className="mt-1 font-serif text-[clamp(38px,5.2vw,70px)] leading-[1.02] tracking-[-0.02em] text-[#FFFBF2]">
              Presupuesto <em className="italic text-[#FFEEC8]">transparente</em>
            </h1>
          </div>
          <p className="font-sans max-w-md text-sm leading-[1.6] text-[#BDBAB3]">
            Selecciona tu evento, fecha y provincia para ver el desglose oficial en directo sin registro previo.
          </p>
        </header>

        {validSeatingHash ? (
          <div className="min-h-[120px]">
            <SeatingPlanningBanner planHash={validSeatingHash} />
          </div>
        ) : null}

        {validSeatingHash && seatingPax > 0 ? (
          <div className="min-h-[160px]">
            <SeatingValuationPanel
              pax={seatingPax}
              venueCapacity={seatingVenueCapacity}
              planHash={validSeatingHash}
            />
          </div>
        ) : null}

        <PresupuestoExperienceShell
          showTinderMatcher={varenoConfig.showTinderMatcher}
          preselection={preselection}
          optionComparison={initialBlackBoxPack.optionComparison}
          blackBoxSlot={<BlackBoxConciergePanel initialPack={initialBlackBoxPack} />}
          matcherSlot={
            varenoConfig.showTinderMatcher ? <TinderMatcherClient /> : null
          }
        />

        <details className="rounded-[2px] border border-white/10 bg-[#11110F] p-5">
          <summary className="cursor-pointer font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] select-none">
            Ver desglose avanzado por partidas y rol de evento
          </summary>
          <div className="mt-5">
            <DynamicRoleBreakdownPanel
              initialRole={initialRole}
              initialProvince={provinceParam}
              initialDate={dateParam}
              initialPax={initialPax}
              initialBudgetEur={initialBudgetEur}
              initialArtistSlug={artistParam}
              initialProviderSlug={providerParam}
              initialQuoteToken={quoteTokenParam}
              initialSessionId={sessionIdParam}
            />
          </div>
        </details>

        <details className="rounded-[2px] border border-white/10 bg-[#11110F] p-5">
          <summary className="cursor-pointer font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] select-none">
            Preguntas frecuentes sobre tarifas y reserva
          </summary>
          <div className="mt-4">
            <IntentFaqAccordion vertical="bodas_eventos_gala" />
          </div>
        </details>
      </div>
    </main>
  );
}
