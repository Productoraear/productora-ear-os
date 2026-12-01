/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · DASHBOARD RESUMEN UNIFICADO (W53_T15)
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component con skeletons (Suspense streaming, geometría fija).
 *
 * Contrato:
 *   1. CERO ALEATORIEDAD: los KPI se agregan con `aggregateOverview` (módulo
 *      puro de W53_T06) sobre filas REALES de `MetricSnapshot`. 0 filas NO
 *      fabrica cifras: badge DEMO visible (AF-2 / AF-5).
 *   2. ESTADO HONESTO (AF-1): `probed` / `source` / `mode` / `checkedAt`; la
 *      sonda de BD falla → `source: "unavailable"`, jamás un verde por defecto.
 *   3. DINERO EN CÉNTIMOS ENTEROS: `revenue_cents` viaja como Int y se
 *      formatea con `formatCents` (sin Float, sin redondeo en cliente).
 *   4. Sparkline 30d DETERMINISTA: buckets diarios a partir de filas reales;
 *      los días sin capturas son 0 explícito, no interpolación.
 *   5. CONSULTA QUIRÚRGICA (INV-20): `select` explícito y ventana acotada.
 *   6. Cero `any`, fondos #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import type { ReactNode } from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { AlertTriangle, CalendarDays, Plug, TrendingUp, Wallet } from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import { type MetricKey } from '@/lib/career/platform-registry';
import {
  aggregateOverview,
  resolveSnapshotSource,
  type MetricAggregate,
  type MetricRow,
  type MetricsSource,
} from '@/lib/career/artist-metrics';
import { formatCents, listConnections, listUpcomingGigs } from '@/lib/career/db';

export const dynamic = 'force-dynamic';

/** Ventana canónica del resumen: últimos 30 días. */
const WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Métricas del resumen, todas pertenecientes al SSOT (METRIC_KEYS). */
const OVERVIEW_METRICS: readonly MetricKey[] = [
  'plays',
  'listeners',
  'followers',
  'views',
  'revenue_cents',
];

const METRIC_META: Readonly<
  Record<MetricKey, { readonly label: string; readonly money: boolean }>
> = {
  plays: { label: 'Reproducciones', money: false },
  listeners: { label: 'Oyentes', money: false },
  followers: { label: 'Seguidores', money: false },
  views: { label: 'Vistas', money: false },
  revenue_cents: { label: 'Ingresos 30d', money: true },
  watch_minutes: { label: 'Minutos vistos', money: false },
  likes: { label: 'Me gusta', money: false },
  shares: { label: 'Compartidos', money: false },
  comments: { label: 'Comentarios', money: false },
  saves: { label: 'Guardados', money: false },
  tickets_sold: { label: 'Entradas vendidas', money: false },
};

function formatCount(value: number): string {
  return Math.trunc(value).toLocaleString('es-ES');
}

function formatDateOnly(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1)
    .toString()
    .padStart(2, '0')}/${date.getFullYear()}`;
}

/** Formatea una métrica según su unidad: conteo o céntimos (dinero SIEMPRE céntimos). */
function formatMetricValue(metric: MetricKey, value: number): string {
  return METRIC_META[metric].money ? formatCents(value) : formatCount(value);
}

/**
 * Sparkline 30d de una métrica: suma por día UTC (índice 0 = hoy, 29 = hace 29
 * días). Los días sin captura son 0 explícito: cero inventiva (AF-2).
 */
function sparklineDaily(rows: readonly MetricRow[], metric: MetricKey, nowMs: number): number[] {
  const buckets = new Array<number>(WINDOW_DAYS).fill(0);
  for (const row of rows) {
    if (row.metric !== metric) continue;
    const at = row.capturedAt.getTime();
    const dayIndex = Math.floor((nowMs - at) / DAY_MS);
    if (dayIndex >= 0 && dayIndex < WINDOW_DAYS) {
      buckets[dayIndex] += row.value;
    }
  }
  return buckets;
}

/** Payload interno del dashboard con el tríptico honesto (AF-1). */
interface DashboardPayload {
  readonly probed: boolean;
  readonly source: MetricsSource;
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly artistId: string | null;
  readonly aggregates: readonly MetricAggregate[];
  readonly sparkline: number[];
  readonly gigs: Awaited<ReturnType<typeof listUpcomingGigs>>;
  readonly connections: Awaited<ReturnType<typeof listConnections>>;
}

async function buildDashboard(artistId: string): Promise<DashboardPayload> {
  const now = new Date();
  const nowMs = now.getTime();
  const startDate = new Date(nowMs - WINDOW_DAYS * DAY_MS);

  let rows: MetricRow[] = [];
  let probed = true;
  try {
    const found = await prisma.metricSnapshot.findMany({
      where: {
        artistId,
        metric: { in: [...OVERVIEW_METRICS] },
        capturedAt: { gte: startDate },
      },
      select: { platformId: true, metric: true, value: true, capturedAt: true },
      orderBy: { capturedAt: 'asc' },
      take: 20_000,
    });
    rows = found.map((row) => ({
      platformId: row.platformId,
      metric: row.metric,
      value: row.value,
      capturedAt: row.capturedAt,
    }));
  } catch {
    probed = false;
  }

  const requestedSource: MetricsSource = probed ? 'live' : 'unavailable';
  const aggregates = aggregateOverview({
    rows,
    metrics: OVERVIEW_METRICS,
    preset: '30d',
    nowMs,
    requestedSource,
  });
  const source = resolveSnapshotSource(aggregates, { ok: probed, requestedSource });

  const [gigs, connections] = await Promise.all([
    listUpcomingGigs({ artistId, limit: 5 }),
    listConnections(artistId),
  ]);

  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    artistId,
    aggregates,
    sparkline: sparklineDaily(rows, 'plays', nowMs),
    gigs,
    connections,
  };
}
// ── Vista: bloque de datos (streaming con skeleton) ────────────────────────

async function DashboardSection({ artistId }: { artistId: string }) {
  const payload = await buildDashboard(artistId);
  const disabled = !payload.probed || payload.source === 'unavailable';

  return (
    <div className="space-y-8">
      {/* Cabecera con estado honesto (AF-1). */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">
            Resumen del artista
          </h1>
          <p className="mt-1 text-xs text-white/40">
            Ventana de 30 días · {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge source={payload.source} />
          {payload.source === 'demo' && (
            <span className="rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 font-mono text-[10px] font-black uppercase tracking-widest text-[#ecb613]">
              DEMO
            </span>
          )}
        </div>
      </div>

      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin capturas reales en la ventana: no se generan cifras. Conecta una
          plataforma o importa un CSV para ver datos reales (source=demo).
        </div>
      )}
      {disabled && !payload.probed && (
        <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          La sonda de base de datos falló: no se declara ningún total. Se
          reintenta automáticamente (source=unavailable).
        </div>
      )}

      {/* KPIs globales por MetricKey agregados entre plataformas. */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        {OVERVIEW_METRICS.map((metric) => {
          const aggregate = payload.aggregates.find((item) => item.metric === metric);
          const value = aggregate?.total ?? 0;
          const samples = aggregate?.samples ?? 0;
          return (
            <Card
              key={metric}
              icon={metric === 'revenue_cents' ? <Wallet size={18} /> : <TrendingUp size={18} />}
            >
              <p className="text-[9px] font-black uppercase tracking-widest text-white/40">
                {METRIC_META[metric].label}
              </p>
              <p className="mt-2 truncate text-2xl font-black italic tracking-tighter">
                {formatMetricValue(metric, value)}
              </p>
              <p className="mt-1 text-[9px] text-white/30">
                {samples} captura{samples === 1 ? '' : 's'} en ventana
              </p>
            </Card>
          );
        })}
      </div>

      {/* Sparkline 30d (reproducciones) + próximas fechas + conexiones (grid 3 col). */}
        <div className="grid gap-8 lg:grid-cols-3">
          <div className="space-y-8 lg:col-span-2">
          <Card icon={<TrendingUp size={18} />}>
            <p className="text-[9px] font-black uppercase tracking-widest text-white/40">
              Reproducciones · últimos 30 días
            </p>
            <SparklineBars values={payload.sparkline} />
          </Card>

          <SectionTitle icon={<CalendarDays size={16} />} title="Próximas fechas">
            {payload.gigs.length === 0 ? (
              <p className="px-5 pb-5 text-xs text-white/35">
                Sin bolos en cartera o confirmados en el horizonte.
              </p>
            ) : (
              <ul className="divide-y divide-white/5">
                {payload.gigs.map((gig) => (
                  <li key={gig.id} className="flex items-center justify-between gap-4 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{gig.venue}</p>
                      <p className="text-[10px] text-white/35">
                        {gig.city ?? 'Sin ciudad'} · {gig.status}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-xs font-black text-[#ecb613]">
                        {formatDateOnly(gig.eventDate)}
                      </p>
                      <p className="text-[10px] text-white/40">{formatCents(gig.feeCents)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionTitle>
        </div>

        {/* Alertas de conexiones caídas (cola de errores visible). */}
        <SectionTitle icon={<Plug size={16} />} title="Conexiones">
          {payload.connections.filter((connection) => connection.status === 'error').length === 0 ? (
            <p className="px-5 pb-5 text-xs text-white/35">
              Sin alertas de conexión. Estado honesto: sin OAuth real no se
              declara ninguna plataforma como conectada.
            </p>
          ) : (
            <ul className="space-y-3">
              {payload.connections
                .filter((connection) => connection.status === 'error')
                .map((connection) => (
                  <li
                    key={connection.id}
                    className="flex items-start gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-4"
                  >
                    <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-400" />
                    <div className="min-w-0">
                      <p className="text-xs font-black uppercase tracking-wider">
                        {connection.platformLabel}
                      </p>
                      <p className="mt-1 break-words text-[10px] leading-relaxed text-red-300/80">
                        {connection.error ?? 'Error de conexión sin detalle'}
                      </p>
                    </div>
                  </li>
                ))}
            </ul>
          )}
          <div className="px-5 pb-5">
            <Link
              href="/studio/artist/conexiones"
              className="text-[10px] font-black uppercase tracking-widest text-[#ecb613] hover:underline"
            >
              Abrir Hub de Conexiones
            </Link>
          </div>
        </SectionTitle>
        </div>
    </div>
  );
}
// ── Presentación ────────────────────────────────────────────────────────────

function Card({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
      {icon !== undefined && (
        <div className="mb-4 inline-flex rounded-xl bg-white/5 p-2.5 text-[#ecb613]">{icon}</div>
      )}
      {children}
    </div>
  );
}

function SectionTitle({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02]">
      <header className="flex items-center gap-2.5 border-b border-white/5 px-5 py-4">
        <span className="text-[#ecb613]">{icon}</span>
        <h3 className="text-xs font-black uppercase tracking-wider">{title}</h3>
      </header>
      <div className="py-4">{children}</div>
    </section>
  );
}

/** Etiqueta de estado honesto: jamás verde por defecto (AF-5). */
function StatusBadge({ source }: { source: MetricsSource }) {
  if (source === 'live') {
    return (
      <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] font-bold text-emerald-400">
        source: live
      </span>
    );
  }
  if (source === 'demo') {
    return (
      <span className="rounded-full border border-[#ecb613]/25 bg-[#ecb613]/10 px-3 py-1 font-mono text-[10px] font-bold text-[#ecb613]">
        source: demo
      </span>
    );
  }
  return (
    <span className="rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 font-mono text-[10px] font-bold text-red-400">
      source: unavailable
    </span>
  );
}

/** Barras del sparkline 30d. Geometría fija: alturas relativas, sin animación infinita. */
function SparklineBars({ values }: { values: readonly number[] }) {
  const max = Math.max(1, ...values);
  return (
    <div
      className="flex h-24 items-end gap-[3px]"
      role="img"
      aria-label={`Sparkline de 30 días: ${values.join(', ')}`}
    >
      {values.map((value, index) => {
        const height = Math.max(2, Math.round((value / max) * 92));
        return (
          <div
            key={index}
            title={`Día ${values.length - index}: ${value.toLocaleString('es-ES')}`}
            className="w-full rounded-sm bg-[#ecb613]/70 transition-colors hover:bg-[#ecb613]"
            style={{ height: `${height}px` }}
          />
        );
      })}
    </div>
  );
}

// ── Skeletons (geometría fija, sin spinners huérfanos, INV-18) ──────────────

function SkeletonBar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-lg bg-white/[0.06] ${className}`} />;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Cargando resumen">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBar className="h-8 w-64" />
          <SkeletonBar className="h-3 w-48" />
        </div>
        <SkeletonBar className="h-8 w-32 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        {[0, 1, 2, 3, 4].map((index) => (
          <div key={index} className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
            <SkeletonBar className="mb-4 h-10 w-10 rounded-xl" />
            <SkeletonBar className="h-3 w-24" />
            <SkeletonBar className="mt-3 h-7 w-20" />
          </div>
        ))}
      </div>
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          <div className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
            <SkeletonBar className="h-3 w-40" />
            <SkeletonBar className="mt-4 h-24 w-full" />
          </div>
          <div className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
            <SkeletonBar className="h-3 w-32" />
            <div className="mt-4 space-y-3">
              <SkeletonBar className="h-8 w-full" />
              <SkeletonBar className="h-8 w-full" />
              <SkeletonBar className="h-8 w-full" />
            </div>
          </div>
        </div>
        <div className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
          <SkeletonBar className="h-3 w-24" />
          <SkeletonBar className="mt-4 h-8 w-full" />
        </div>
      </div>
    </div>
  );
}

// ── Página ──────────────────────────────────────────────────────────────────

export default async function ArtistDashboardPage() {
  const artistId = resolveOwnerArtistId();

  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Resumen del artista</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          La variable de servidor CAREER_OWNER_ARTIST_ID no está configurada:
          no se declara ninguna métrica. Sin identidad no hay datos, no se
          simula un resumen (source=unavailable).
        </p>
      </div>
    );
  }

  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardSection artistId={artistId} />
    </Suspense>
  );
}