/**
 * CAREER OS · ANALÍTICA (W53_T20). Server Component, skeletons.
 * Agrega `MetricSnapshot` reales del artista (select quirúrgico, INV-20) en la
 * ventana de 30 días. 0 capturas = source demo (AF-2). Fallo de BD = unavailable
 * (AF-5), jamás un verde por defecto. Cero `any`.
 */
import { Suspense } from 'react';
import { BarChart3, Eye, Headphones, Radio, UserRound, Wallet } from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  Card,
  CareerSkeleton,
  EmptyInline,
  KpiHint,
  KpiLabel,
  KpiValue,
  SectionCard,
  StatusBadge,
  formatCents,
  type SourceState,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

const WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const METRIC_LABELS: Readonly<Record<string, string>> = {
  plays: 'Reproducciones',
  listeners: 'Oyentes',
  followers: 'Seguidores',
  views: 'Visualizaciones',
  revenue_cents: 'Ingresos (céntimos)',
};

interface MetricAgg {
  readonly metric: string;
  readonly total: number;
  readonly snapshots: number;
}

async function buildPayload(
  artistId: string,
): Promise<{ probed: boolean; source: SourceState; mode: 'REAL' | 'SIMULADO'; checkedAt: string; metros: MetricAgg[] }> {
  const now = new Date();
  const start = new Date(now.getTime() - WINDOW_DAYS * DAY_MS);
  let probed = true;
  let metros: MetricAgg[] = [];
  try {
    const groups = await prisma.metricSnapshot.groupBy({
      by: ['metric'],
      where: { artistId, capturedAt: { gte: start } },
      _sum: { value: true },
      _count: { _all: true },
    });
    metros = groups
      .map((group) => ({
        metric: group.metric,
        total: group._sum.value ?? 0,
        snapshots: group._count._all,
      }))
      .sort((a, b) => b.total - a.total);
  } catch {
    probed = false;
  }
  const source: SourceState = probed ? (metros.length > 0 ? 'live' : 'demo') : 'unavailable';
  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    metros,
  };
}

function metricIcon(metric: string) {
  switch (metric) {
    case 'plays':
      return Headphones;
    case 'listeners':
      return Radio;
    case 'followers':
      return UserRound;
    case 'views':
      return Eye;
    case 'revenue_cents':
      return Wallet;
    default:
      return BarChart3;
  }
}
async function AnalyticsSection() {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Analítica</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: no se declaran métricas
          agregadas (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const maxTotal = payload.metros.reduce((max, metro) => Math.max(max, metro.total), 0);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">Analítica</h1>
          <p className="mt-1 text-xs text-white/40">
            Series y agregados de la ventana de {WINDOW_DAYS} días ·
            {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin capturas en la ventana: no se generan cifras. Conecta una plataforma o
          importa un CSV para ver datos reales (source=demo).
        </div>
      )}

      {payload.probed && payload.metros.length > 0 ? (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {payload.metros.slice(0, 6).map((metro) => {
              const Icon = metricIcon(metro.metric);
              const isMoney = metro.metric === 'revenue_cents';
              return (
                <Card key={metro.metric} icon={<Icon size={18} />}>
                  <KpiLabel>{METRIC_LABELS[metro.metric] ?? metro.metric}</KpiLabel>
                  <KpiValue>{isMoney ? formatCents(metro.total) : metro.total.toLocaleString('es-ES')}</KpiValue>
                  <KpiHint>{metro.snapshots} capturas</KpiHint>
                </Card>
              );
            })}
          </div>

          <SectionCard
            icon={<BarChart3 size={16} />}
            title={`Comparativa (${payload.metros.length} métricas)`}
            footer="Totales sumados de MetricSnapshot en la ventana; la barra se escala al máximo observado. Ingresos en céntimos enteros (INV-02)."
          >
            <div className="space-y-3">
              {payload.metros.map((metro) => {
                const ratio = maxTotal > 0 ? Math.max(2, Math.round((metro.total / maxTotal) * 100)) : 2;
                return (
                  <div key={metro.metric} className="flex items-center gap-3">
                    <span className="w-40 truncate text-[10px] font-bold uppercase tracking-wider text-white/60">
                      {METRIC_LABELS[metro.metric] ?? metro.metric}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.04]">
                      <div className="h-full rounded-full bg-[#ecb613]/70" style={{ width: `${ratio}%` }} />
                    </div>
                    <span className="w-28 text-right font-mono text-[10px] text-white/40">
                      {metro.metric === 'revenue_cents'
                        ? formatCents(metro.total)
                        : metro.total.toLocaleString('es-ES')}
                    </span>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        </>
      ) : (
        <SectionCard icon={<BarChart3 size={16} />} title={`Comparativa (${payload.metros.length})`}>
          <EmptyInline
            message={
              payload.probed
                ? 'Sin métricas en la ventana: base declarada y vacía.'
                : 'La sonda de base de datos falló: no se declaran métricas.'
            }
          />
        </SectionCard>
      )}
    </div>
  );
}

export default async function AnalyticsPage() {
  return (
    <Suspense fallback={<CareerSkeleton />}>
      <AnalyticsSection />
    </Suspense>
  );
}