import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, LayoutList, ShieldCheck } from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { isSeatingPlanHash, readPaxFromQuery } from '@/lib/seating/seating-codec';
import { PresupuestoGuidedWizard } from '@/components/presupuesto/PresupuestoGuidedWizard';
import { SpectorFooter } from '@/components/spector/SpectorFooter';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/presupuesto',
    title: 'Configurador de Presupuesto Cerrado | Productora EAR',
    description:
      'Calcula DJ, sonido, luces, mariachis y producción en 4 pasos cortos: solista desde 350 € (100 km incluidos) y fianza deducible de 100 €.',
  }),
  title: 'Configurador de Presupuesto Cerrado | Productora EAR',
  description:
    'Calcula DJ, sonido, luces, mariachis y producción en 4 pasos cortos: solista desde 350 € (100 km incluidos) y fianza deducible de 100 €.',
  alternates: {
    canonical: 'https://www.productoraear.com/presupuesto',
  },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstValue(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  return null;
}

export default async function PresupuestoPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.JSX.Element> {
  const params = await searchParams;
  const seatingPlanHash = firstValue(params.seatingPlan);
  const showSeatingBanner =
    seatingPlanHash !== null && isSeatingPlanHash(seatingPlanHash);

  const rawGuests = firstValue(params.invitados) ?? firstValue(params.pax);
  const parsedGuests = rawGuests ? Number(rawGuests) : NaN;
  const initialInvitados =
    Number.isFinite(parsedGuests) && parsedGuests > 0
      ? Math.round(parsedGuests)
      : readPaxFromQuery(firstValue(params.pax)) ?? 120;

  return (
    <div className="spector-root pt-16 sm:pt-20 lg:pt-24 min-h-screen w-full overflow-x-clip bg-[#FFFFFF] text-[#050609]">
      <main className="mx-auto max-w-[1200px] px-5 sm:px-6 lg:px-10 py-10 sm:py-14 space-y-8">
        <header className="space-y-3 max-w-3xl">
          <p className="spector-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
            Presupuesto cerrado en 4 pasos · Centralita {CENTRALITA_EAR_OS}
          </p>
          <h1 className="text-[32px] sm:text-[46px] font-semibold leading-[1.02] tracking-[-0.04em] text-[#050609]">
            Configura tu evento con <span className="text-[#E5412D]">precio real</span>.
          </h1>
          <p className="text-sm sm:text-base text-[#050609]/75">
            Desde {TARIFA_BASE_SOLISTA_EUR} € ({SOLISTA_KM_INCLUIDOS} km incluidos). Explora libremente los pasos 1 a 3 y reserva con fianza deducible de {DEPOSITO_STRIPE_EUR} €.
          </p>
        </header>

        {showSeatingBanner && seatingPlanHash && (
          <section className="rounded-[2px] border border-[#E5412D]/40 bg-[#F9F9F9] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-[#050609]/80">
              <LayoutList className="h-4 w-4 shrink-0 text-[#E5412D] mt-0.5" aria-hidden="true" />
              <span>
                Plano de mesas vinculado (<span className="spector-mono text-[#050609]">{seatingPlanHash}</span>). Se conserva incluido con tu reserva.
              </span>
            </div>
            <Link
              href="/seating-planner"
              className="spector-mono text-[11px] uppercase tracking-[0.06em] text-[#E5412D] hover:underline"
            >
              Editar plano →
            </Link>
          </section>
        )}

        <PresupuestoGuidedWizard
          initialPerfil={firstValue(params.perfil) ?? firstValue(params.rol)}
          initialTipo={firstValue(params.tipo) ?? firstValue(params.ambiente)}
          initialProvincia={firstValue(params.provincia)}
          initialFecha={firstValue(params.fecha)}
          initialInvitados={initialInvitados}
          initialPack={firstValue(params.pack)}
          initialArtista={firstValue(params.artista)}
          seatingPlanHash={showSeatingBanner ? seatingPlanHash : null}
        />

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-black/10 pt-6 text-xs text-[#050609]/70">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
            Pago protegido por redirección segura en servidor. Cero sobrecostes ocultos.
          </span>
          <Link
            href="/servicios"
            className="spector-mono inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] text-[#050609] hover:text-[#E5412D]"
          >
            <span>Ver packs y 652 luces de Navidad</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </main>

      <SpectorFooter sourceRoute="/presupuesto" />
    </div>
  );
}
