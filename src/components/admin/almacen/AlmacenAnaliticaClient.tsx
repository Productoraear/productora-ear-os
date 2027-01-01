'use client';

import React from 'react';
import { BarChart3, Download } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface AnalyticsOverviewData {
  readonly tenantId: string;
  readonly kpis: {
    readonly invoicedGrossCents: number;
    readonly collectedCents: number;
    readonly pendingCollectionCents: number;
    readonly ordersCount: number;
    readonly avgMarginPct: number;
    readonly crmOpenWeightedCents: number;
    readonly crmWonCents: number;
    readonly inventoryPotentialDayCents: number;
    readonly openTasksCount: number;
  };
  readonly equipmentCount: number;
}

function fmtEur(cents: number): string {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format((cents || 0) / 100);
}

export function AlmacenAnaliticaClient({
  initialData,
  embeddedInPortal = false,
}: {
  readonly initialData: AnalyticsOverviewData;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const { kpis } = initialData;

  function downloadCsv(): void {
    const rows = [
      'metrica,valor_centimos',
      `facturado_bruto,${kpis.invoicedGrossCents}`,
      `cobrado,${kpis.collectedCents}`,
      `pendiente_cobro,${kpis.pendingCollectionCents}`,
      `cartera_ponderada_crm,${kpis.crmOpenWeightedCents}`,
      `ganado_crm,${kpis.crmWonCents}`,
      `potencial_diario_inventario,${kpis.inventoryPotentialDayCents}`,
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'analitica-alquileres.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-5">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Inteligencia de Negocio</p>
              <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
                <BarChart3 strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
                Analítica & Informes
              </h1>
              <AlmacenSubNav active="analitica" />
            </div>
            <button type="button" onClick={downloadCsv} className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] border border-black/15 px-4 py-2 font-mono text-[11px] uppercase hover:border-[#050609]">
              <Download className="h-3.5 w-3.5" /> Exportar CSV
            </button>
          </header>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-black/15 bg-[#050609] p-5 text-[#FFFFFF]">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#FFFFFF]/70">Facturado bruto</p>
            <p className="mt-2 font-mono text-[24px] font-semibold">{fmtEur(kpis.invoicedGrossCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Cobrado</p>
            <p className="mt-2 font-mono text-[24px] font-semibold">{fmtEur(kpis.collectedCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Pendiente de cobro</p>
            <p className="mt-2 font-mono text-[24px] font-semibold text-[#E5412D]">{fmtEur(kpis.pendingCollectionCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Margen medio</p>
            <p className="mt-2 font-mono text-[24px] font-semibold">{kpis.avgMarginPct} %</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Cartera CRM ponderada</p>
            <p className="mt-2 font-mono text-[22px] font-semibold">{fmtEur(kpis.crmOpenWeightedCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">CRM ganado</p>
            <p className="mt-2 font-mono text-[22px] font-semibold">{fmtEur(kpis.crmWonCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Potencial diario inventario</p>
            <p className="mt-2 font-mono text-[22px] font-semibold">{fmtEur(kpis.inventoryPotentialDayCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Trabajos / Tareas abiertas</p>
            <p className="mt-2 font-mono text-[22px] font-semibold">{kpis.ordersCount} / {kpis.openTasksCount}</p>
          </div>
        </section>
      </div>
    </div>
  );
}
