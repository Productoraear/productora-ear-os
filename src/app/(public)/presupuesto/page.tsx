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
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';
import { SpectorReveal } from '@/components/spector/SpectorReveal';
import { SpectorStickySplit } from '@/components/spector/SpectorStickySplit';
import { SpectorMonoBadge } from '@/components/spector/SpectorMonoBadge';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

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
      className="rounded-none border border-[#E5412D]/40 bg-[#F9F9F9] p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <p className="flex items-center gap-2 spector-mono text-[10px] uppercase tracking-[0.2em] text-[#E5412D]">
            <LayoutList size={12} aria-hidden="true" /> Plano de mesas vinculado
          </p>
          <h2
            id="seating-courtesy-title"
            className="font-sans text-lg font-semibold leading-tight tracking-[-0.02em] text-[#050609] sm:text-xl"
          >
            Seating Planner Pro ({EUR_FORMAT.format(SEATING_PLANNER_CATALOG_VALUE_EUR)} €) incluido de cortesía con tu depósito de {EUR_FORMAT.format(DEPOSITO_STRIPE_EUR)} €
          </h2>
          <p className="max-w-3xl text-xs leading-relaxed text-[#52565E]">
            Tu plano viaja con este presupuesto (referencia{' '}
            <span className="font-mono text-[#050609]">{planHash}</span>). El depósito de{' '}
            <span className="font-mono font-semibold text-[#050609]">
              {EUR_FORMAT.format(DEPOSITO_STRIPE_EUR)} €
            </span>{' '}
            es 100 % deducible del importe total del evento: no hay un segundo cobro por el plano.
          </p>
        </div>
        <a
          href="#configurador-partidas"
          className="inline-flex shrink-0 items-center gap-2 rounded-[2px] bg-[#E5412D] px-4 py-2.5 spector-mono text-xs font-semibold uppercase tracking-[0.08em] text-[#FFFFFF] transition-colors hover:bg-[#c93523]"
        >
          Cotizar ahora <ArrowRight size={14} aria-hidden="true" />
        </a>
      </div>
      <p className="mt-3 flex items-center gap-2 text-[11px] text-[#52565E]">
        <ShieldCheck size={13} className="text-[#E5412D]" aria-hidden="true" />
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
          className="font-sans text-lg font-semibold leading-tight tracking-[-0.02em] text-[#050609] sm:text-xl"
        >
          Coste del plano para {pax} comensales
        </h2>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#52565E]">
          plano referenciado <span className="text-[#050609]">{planHash}</span>
        </span>
      </div>
      <p className="max-w-3xl text-xs leading-relaxed text-[#52565E]">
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
    <div className="spector-root pt-24 min-h-screen w-full overflow-x-clip bg-[#FFFFFF] text-[#050609]">
      <SpectorNavbar activePath="/presupuesto" />
      <main className="pb-20 pt-8">
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 space-y-8">
          <div className="min-h-[136px] border-b border-black/10 pb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <SpectorMonoBadge variant="accent">
                Configurador paso a paso · Resumen en vivo
              </SpectorMonoBadge>
              <h1 className="mt-3 text-[36px] sm:text-[58px] lg:text-[78px] font-normal leading-[0.98] tracking-[-0.05em] text-[#050609]">
                Presupuesto <span className="text-[#E5412D]">transparente</span>
              </h1>
            </div>
            <p className="max-w-md text-[16px] leading-[1.5] text-[#52565E]">
              Selecciona tu evento, fecha y provincia para ver el desglose oficial en directo sin registro previo.
            </p>
          </div>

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

          <SpectorStickySplit
            main={
              <div className="space-y-6 min-h-[720px]">
                <PresupuestoExperienceShell
                  showTinderMatcher={varenoConfig.showTinderMatcher}
                  preselection={preselection}
                  optionComparison={initialBlackBoxPack.optionComparison}
                  blackBoxSlot={<BlackBoxConciergePanel initialPack={initialBlackBoxPack} />}
                  matcherSlot={
                    varenoConfig.showTinderMatcher ? <TinderMatcherClient /> : null
                  }
                />

                <SpectorReveal>
                  <details className="rounded-none border border-black/15 bg-[#F9F9F9] p-5">
                    <summary className="cursor-pointer spector-mono text-xs uppercase tracking-[0.12em] text-[#050609] select-none">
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
                </SpectorReveal>

                <SpectorReveal>
                  <details className="rounded-none border border-black/15 bg-[#F9F9F9] p-5">
                    <summary className="cursor-pointer spector-mono text-xs uppercase tracking-[0.12em] text-[#050609] select-none">
                      Preguntas frecuentes sobre tarifas y reserva
                    </summary>
                    <div className="mt-4">
                      <IntentFaqAccordion vertical="bodas_eventos_gala" />
                    </div>
                  </details>
                </SpectorReveal>
              </div>
            }
            aside={
              <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-6 space-y-5 lg:sticky lg:top-28">
                <div>
                  <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#E5412D]">
                    Resumen de Garantías
                  </p>
                  <h2 className="mt-2 text-[22px] font-medium tracking-[-0.03em] text-[#050609]">
                    {provinceParam} · {safePackPax} invitados
                  </h2>
                  <p className="mt-1 text-sm text-[#52565E]">
                    Presupuesto orientativo cerrado con desglose por escrito antes de pagar.
                  </p>
                </div>
                <dl className="divide-y divide-black/10 border-y border-black/10 spector-mono text-xs">
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#52565E]">Respuesta</dt>
                    <dd className="text-[#050609]">&lt; 2 horas garantizadas</dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#52565E]">Señal</dt>
                    <dd className="text-[#050609]">100 % deducible</dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#52565E]">Centralita</dt>
                    <dd className="text-[#050609]">{CENTRALITA_EAR_OS}</dd>
                  </div>
                </dl>
                <a
                  href="#configurador-partidas"
                  className="spector-mono inline-flex w-full items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-3 text-xs uppercase tracking-[0.08em] text-[#FFFFFF] hover:bg-[#c93523] transition-colors"
                >
                  Ajustar partidas <ArrowRight size={14} aria-hidden="true" />
                </a>
                <a
                  href="/reservar/solista"
                  className="spector-mono inline-flex w-full items-center justify-center gap-2 rounded-[2px] bg-[#050609] px-5 py-3 text-xs uppercase tracking-[0.08em] text-[#FFFFFF] hover:bg-[#E5412D] transition-colors"
                >
                  Reservar solista (señal {EUR_FORMAT.format(DEPOSITO_STRIPE_EUR)} €) <ArrowRight size={14} aria-hidden="true" />
                </a>
                <a
                  href={`https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="spector-mono inline-flex w-full items-center justify-center gap-2 rounded-[2px] border border-black/20 bg-[#FFFFFF] px-5 py-3 text-xs uppercase tracking-[0.08em] text-[#050609] hover:border-[#E5412D] transition-colors"
                >
                  Hablar con producción
                </a>
              </div>
            }
          />
        </div>
      </main>
      <SpectorFooter sourceRoute="/presupuesto" />
    </div>
  );
}
