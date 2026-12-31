'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * SEATING VALUE PANEL — DESGLOSE DE COBRO DEL PLANO (CONTROL TOTAL)
 * ════════════════════════════════════════════════════════════════════════════
 * Consume el motor puro `seating-pricing.ts` y expone, elemento a elemento, lo
 * que el plano cuesta. Tres piezas de UI para mantener el presupuesto
 * estructural CISQ §5.4 (CC ≤ 15 · ≤ 200 líneas por función).
 *
 * Reglas que respeta:
 *   · Cero aritmética de dinero en el componente: sólo `formatCents`. Un total
 *     calculado dos veces acaba divergiendo en un céntimo.
 *   · Los importes canónicos los inyecta la RUTA; aquí no se escribe ni un
 *     precio (INV-10) ni se toca la Zona Cero (INV-05).
 *   · AF-2: los avisos de aforo y de geometría se muestran siempre, sin
 *     maquillaje. Si el plano no cabe, se dice antes de cobrar.
 * ════════════════════════════════════════════════════════════════════════════
 */

import React from 'react';
import { AlertTriangle, CheckCircle2, Info, UtensilsCrossed } from 'lucide-react';
import {
  DEFAULT_SEATING_TARIFF,
  auditPlanElements,
  formatCents,
  hashValuation,
  valuateSeating,
  type PlacingPayer,
  type SeatingPrintOptions,
  type SeatingTariff,
  type SeatingValuation,
} from '@/lib/seating/seating-pricing';
import {
  DIETARY_INFO,
  DIETARY_SUPPLEMENT_CENTS,
  DIETARY_SUPPLEMENT_LABEL,
  DIETARY_TAGS,
  tallyDietary,
  type SeatingPlan,
} from '@/lib/seating/seating-plan';

export interface SeatingValuePanelProps {
  readonly plan: SeatingPlan;
  readonly print: SeatingPrintOptions;
  readonly payer: PlacingPayer;
  /** Tarifario inyectado por la ruta; por defecto, el de marketing. */
  readonly tariff?: SeatingTariff;
  /** Depósito canónico YA formateado desde la tarifa oficial (no se recalcula aquí). */
  readonly depositEur: string;
}

/** Titularidad: qué se cobra y qué queda cubierto por el depósito. */
function OwnershipNotice({
  payer,
  depositEur,
  tariff,
}: {
  readonly payer: PlacingPayer;
  readonly depositEur: string;
  readonly tariff: SeatingTariff;
}) {
  if (payer === 'client') {
    return (
      <div className="flex items-start gap-2.5 rounded-[2px] border border-black/10] bg-[#F9F9F9]] p-3">
        <Info size={14} className="mt-0.5 shrink-0 text-[#E5412D]" aria-hidden="true" />
        <p className="text-[11px] leading-relaxed text-[#52565E]">
          <span className="font-bold text-[#050609]">Ruta sin depósito.</span> El acceso al plano se
          factura a <span className="font-mono text-[#050609]">{formatCents(tariff.plannerToolCents)} EUR</span>. Con el
          depósito de <span className="font-mono text-[#050609]">{depositEur} EUR</span> (100 % deducible)
          queda cubierto y deja de facturarse.
        </p>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2.5 rounded-[2px] border border-[#E5412D]/35 bg-[#F9F9F9] p-3">
      <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#E5412D]" aria-hidden="true" />
      <p className="text-[11px] leading-relaxed text-[#52565E]">
        <span className="font-bold text-[#050609]">Plano cubierto por tu depósito.</span> Sin segunda
        compra: el depósito de <span className="font-mono text-[#050609]">{depositEur} EUR</span> se resta
        íntegro de la liquidación del evento.
      </p>
    </div>
  );
}

/** Avisos del estado del plano. Se pintan siempre que existan (AF-2). */
function PlanWarnings({ plan, valuation }: { readonly plan: SeatingPlan; readonly valuation: SeatingValuation }) {
  const issues = auditPlanElements(plan);
  const warnings: string[] = [
    ...(valuation.exceedsVenue
      ? [`${valuation.overflowGuests} asientos por encima del aforo del espacio (${plan.venueCapacity}).`]
      : []),
    ...(valuation.seats < valuation.pax
      ? [`Faltan ${valuation.pax - valuation.seats} asientos para ${valuation.pax} comensales.`]
      : []),
    ...issues.map((issue) => `${issue.tableId}: ${issue.detail}`),
  ];

  if (warnings.length === 0) {
    return (
      <p className="flex items-center gap-2 text-[11px] font-bold text-[#E5412D]">
        <CheckCircle2 size={13} aria-hidden="true" /> Plano válido: cubre el aforo y respeta la
        geometría.
      </p>
    );
  }

  return (
    <ul className="space-y-1.5">
      {warnings.map((warning) => (
        <li key={warning} className="flex items-start gap-2 text-[11px] leading-relaxed text-[#E5412D]">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{warning}</span>
        </li>
      ))}
    </ul>
  );
}

/** Tabla del desglose: una fila por concepto cobrado + gestión dietética a 0,00 €. */
function BreakdownTable({
  valuation,
  dietaryTotal,
}: {
  readonly valuation: SeatingValuation;
  readonly dietaryTotal: number;
}) {
  const { breakdown } = valuation;
  const headings = ['Concepto', 'Ud.', 'Precio', 'Importe'] as const;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Desglose del coste del plano de mesas</caption>
        <thead>
          <tr className="border-b border-black/10]">
            {headings.map((heading, index) => (
              <th
                key={heading}
                scope="col"
                className={`py-2 font-mono text-[9px] uppercase tracking-[0.2em] text-[#52565E] ${index === 0 ? '' : 'text-right'}`}
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {breakdown.lines.map((line) => (
            <tr key={line.key} className="border-b border-black/10">
              <th scope="row" className="py-2 pr-3 text-[11px] font-medium text-[#52565E]">
                {line.label}
              </th>
              <td className="py-2 text-right font-mono text-[11px] text-[#52565E]">{line.quantity}</td>
              <td className="py-2 text-right font-mono text-[11px] text-[#52565E]">
                {formatCents(line.unitCents)} €
              </td>
              <td className="py-2 text-right font-mono text-[11px] text-[#050609]">
                {formatCents(line.amountCents)} €
              </td>
            </tr>
          ))}
          <tr className="border-b border-black/10">
            <th scope="row" className="py-2 pr-3 text-[11px] font-medium text-emerald-800">
              Gestión de dietas y alérgenos ({DIETARY_TAGS.length} categorías)
            </th>
            <td className="py-2 text-right font-mono text-[11px] text-[#52565E]">{dietaryTotal}</td>
            <td className="py-2 text-right font-mono text-[11px] text-emerald-800">
              {formatCents(DIETARY_SUPPLEMENT_CENTS)} €
            </td>
            <td className="py-2 text-right font-mono text-[11px] font-bold text-emerald-800">
              {formatCents(DIETARY_SUPPLEMENT_CENTS)} €
            </td>
          </tr>
          {breakdown.lines.length === 0 ? (
            <tr>
              <td colSpan={4} className="py-3 text-center text-[11px] text-[#52565E]">
                Sin conceptos: el plano no tiene mesas todavía.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/** Matriz visible de las 9 restricciones dietéticas con suplemento explícito 0,00 €. */
function DietarySupplementMatrix({ plan }: { readonly plan: SeatingPlan }) {
  const dietaryTally = tallyDietary(plan);
  const dietaryTotal = DIETARY_TAGS.reduce((acc, tag) => acc + dietaryTally[tag], 0);

  return (
    <div className="space-y-2 rounded-[2px] border border-black/10 bg-[#F9F9F9] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.2em] text-[#E5412D]">
          <UtensilsCrossed size={11} aria-hidden="true" />
          Restricciones dietéticas y alérgenos ({DIETARY_TAGS.length})
        </p>
        <span className="font-mono text-[10px] font-bold text-emerald-800">
          Suplemento {DIETARY_SUPPLEMENT_LABEL} · {dietaryTotal} declaradas
        </span>
      </div>
      <div className="grid gap-1.5 sm:grid-cols-3">
        {DIETARY_TAGS.map((tag) => {
          const count = dietaryTally[tag];
          return (
            <div
              key={tag}
              data-testid={`value-panel-dietary-${tag}`}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1 font-mono text-[10px] ${
                count > 0
                  ? 'border-[#E5412D]/35 bg-[#F9F9F9] text-[#050609]'
                  : 'border-black/10] bg-[#F9F9F9]] text-[#52565E]'
              }`}
            >
              <span className="min-w-0 truncate">
                <span className={count > 0 ? 'mr-1 font-bold text-[#E5412D]' : 'mr-1 text-[#6F6B62]'}>
                  [{DIETARY_INFO[tag].badge}]
                </span>
                {DIETARY_INFO[tag].label}
              </span>
              <span className="shrink-0 tabular-nums">
                <span className={count > 0 ? 'font-bold text-[#E5412D]' : 'text-[#6F6B62]'}>{count}</span>
                <span className="ml-1.5 text-emerald-800">{DIETARY_SUPPLEMENT_LABEL}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}


export default function SeatingValuePanel({ plan, print, payer, tariff, depositEur }: SeatingValuePanelProps) {
  const activeTariff = tariff ?? DEFAULT_SEATING_TARIFF;
  const valuation = valuateSeating({ plan, print, tariff: activeTariff, payer });
  const { breakdown } = valuation;
  const dietaryTally = tallyDietary(plan);
  const dietaryTotal = DIETARY_TAGS.reduce((acc, tag) => acc + dietaryTally[tag], 0);

  return (
    <section
      aria-labelledby="seating-value-title"
      className="space-y-4 rounded-[2px] border border-black/10 bg-[#0D0F14] p-5"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-[#E5412D]">
            Valor del plano · vinculado al cobro
          </p>
          <h3
            id="seating-value-title"
            className="font-sans text-sm font-bold uppercase tracking-[0.04em] text-[#050609]"
          >
            Desglose elemento a elemento
          </h3>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-wider text-[#6F6B62]">
          huella <span className="text-[#E5412D]">{hashValuation(valuation)}</span>
        </span>
      </header>

      <OwnershipNotice payer={payer} depositEur={depositEur} tariff={activeTariff} />
      <BreakdownTable valuation={valuation} dietaryTotal={dietaryTotal} />
      <DietarySupplementMatrix plan={plan} />

      <dl className="space-y-1.5 border-t border-black/10] pt-3">
        <div className="flex items-center justify-between text-[11px]">
          <dt className="text-[#52565E]">Subtotal</dt>
          <dd className="font-mono text-[#52565E]">{formatCents(breakdown.subtotalCents)}</dd>
        </div>
        {breakdown.discountApplied ? (
          <div className="flex items-center justify-between text-[11px]">
            <dt className="text-[#E5412D]">
              Descuento por volumen ({activeTariff.volumeDiscountPct} % desde{' '}
              {activeTariff.volumeThresholdTables} mesas)
            </dt>
            <dd className="font-mono text-[#E5412D]">-{formatCents(breakdown.discountCents)}</dd>
          </div>
        ) : null}
        <div className="flex items-center justify-between border-t border-black/10] pt-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#52565E]">
            Total del plano
          </dt>
          <dd className="font-mono text-lg font-bold text-[#050609]">{formatCents(breakdown.totalCents)}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2 font-mono text-[9px] uppercase tracking-wider text-[#6F6B62]">
        <span>{valuation.tables} mesas</span>
        <span aria-hidden="true">·</span>
        <span>{valuation.seats} asientos montados</span>
        <span aria-hidden="true">·</span>
        <span>{valuation.pax} comensales</span>
      </div>

      <PlanWarnings plan={plan} valuation={valuation} />
    </section>
  );
}
