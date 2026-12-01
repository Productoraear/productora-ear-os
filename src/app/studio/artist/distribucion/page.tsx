/**
 * CAREER OS · DISTRIBUCIÓN (W53_T19). Server Component, skeletons.
 * Leerás `Release` + `Track` reales (INV-20) y derivarás con release-pipeline.ts
 * las compuertas de readiness para la entrega a plataformas. El modelo no persiste
 * un avance DSP: el pipeline refleja lo observable del release (AF-5). Cero `any`.
 */
import { Suspense } from 'react';
import { CheckCircle2, CircleDashed, Send, UploadCloud } from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  checkReleaseReadiness,
  readinessPercent,
  type ReleaseReadiness,
} from '@/lib/career/release-pipeline';
import {
  Card,
  CareerSkeleton,
  EmptyInline,
  KpiHint,
  KpiLabel,
  KpiValue,
  SectionCard,
  StatusBadge,
  formatDateOnly,
  type SourceState,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

interface ReleaseRow {
  readonly id: string;
  readonly title: string;
  readonly type: string;
  readonly upc: string | null;
  readonly releaseDate: string | null;
  readonly trackCount: number;
  readonly hasDuration: boolean;
}

async function buildPayload(
  artistId: string,
): Promise<{ probed: boolean; source: SourceState; mode: 'REAL' | 'SIMULADO'; checkedAt: string; releases: ReleaseRow[] }> {
  const now = new Date();
  let probed = true;
  let releases: ReleaseRow[] = [];
  try {
    const rows = await prisma.release.findMany({
      where: { artistId },
      select: {
        id: true,
        title: true,
        type: true,
        upc: true,
        releaseDate: true,
        tracks: { select: { durationSec: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    releases = rows.map((row) => {
      const releaseDate =
        row.releaseDate === null ? null : row.releaseDate.getTime();
      return {
        id: row.id,
        title: row.title,
        type: row.type,
        upc: row.upc,
        releaseDate: row.releaseDate === null ? null : row.releaseDate.toISOString(),
        trackCount: row.tracks.length,
        hasDuration: row.tracks.some((track) => track.durationSec > 0),
      };
    });
  } catch {
    probed = false;
  }
  const withAny = releases.length;
  const source: SourceState = probed ? (withAny > 0 ? 'live' : 'demo') : 'unavailable';
  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    releases,
  };
}

function readinessOf(row: ReleaseRow): ReleaseReadiness {
  return checkReleaseReadiness({
    upc: row.upc,
    releaseDateMs: row.releaseDate === null ? null : new Date(row.releaseDate).getTime(),
    trackCount: row.trackCount,
    hasDuration: row.hasDuration,
  });
}
async function DistributionSection() {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Distribución</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: no se declara ninguna pipeline
          de distribución (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const readyCount = payload.releases.filter((row) => readinessOf(row).ready).length;
  const pendingCount = payload.releases.length - readyCount;
  const totalTracks = payload.releases.reduce((sum, row) => sum + row.trackCount, 0);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">Distribución</h1>
          <p className="mt-1 text-xs text-white/40">
            Readiness de entrega a plataformas derivado de cada release ·
            {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin releases declarados: no hay pipeline que auditar (source=demo).
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card icon={<UploadCloud size={18} />}>
          <KpiLabel>Releases</KpiLabel>
          <KpiValue>{payload.probed ? String(payload.releases.length) : '—'}</KpiValue>
          <KpiHint>candidatos a entrega</KpiHint>
        </Card>
        <Card icon={<CheckCircle2 size={18} />}>
          <KpiLabel>Listos</KpiLabel>
          <KpiValue>{payload.probed ? String(readyCount) : '—'}</KpiValue>
          <KpiHint>todas las compuertas superadas</KpiHint>
        </Card>
        <Card icon={<CircleDashed size={18} />}>
          <KpiLabel>Pendientes</KpiLabel>
          <KpiValue>{payload.probed ? String(pendingCount) : '—'}</KpiValue>
          <KpiHint>con huecos por cubrir</KpiHint>
        </Card>
        <Card icon={<Send size={18} />}>
          <KpiLabel>Tracks</KpiLabel>
          <KpiValue>{payload.probed ? String(totalTracks) : '—'}</KpiValue>
          <KpiHint>suma real de la base</KpiHint>
        </Card>
      </div>

      <SectionCard
        icon={<UploadCloud size={16} />}
        title={`Pipeline de readiness (${payload.releases.length})`}
        footer="El modelo Release no persiste un avance DSP: este pipeline refleja compuertas observables (UPC, tracks, audio, fecha). No se simula un estado de entrega inventado (AF-5)."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declara la pipeline." />
        ) : payload.releases.length === 0 ? (
          <EmptyInline message="Ningún release declarado: no hay pipeline que auditar." />
        ) : (
          <div className="space-y-5">
            {payload.releases.map((row) => {
              const readiness = readinessOf(row);
              const percent = readinessPercent(readiness);
              return (
                <article key={row.id} className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black uppercase tracking-tight">{row.title}</p>
                      <p className="mt-0.5 font-mono text-[9px] text-white/35">
                        {formatDateOnly(row.releaseDate)} · {row.trackCount} tracks
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[9px] font-black uppercase tracking-widest ${
                        readiness.ready
                          ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                          : 'border-amber-500/20 bg-amber-500/10 text-amber-400'
                      }`}
                    >
                      {readiness.ready ? 'Listo' : `${percent}%`}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
                    {readiness.steps.map((step) => (
                      <div key={step.id} className="rounded-lg border border-white/5 bg-white/[0.02] p-2.5">
                        <div className="flex items-center gap-1.5">
                          {step.fulfilled ? (
                            <CheckCircle2 size={11} className="text-emerald-400" aria-hidden="true" />
                          ) : (
                            <CircleDashed size={11} className="text-amber-400" aria-hidden="true" />
                          )}
                          <span className="text-[9px] font-black uppercase tracking-widest text-white/50">
                            {step.label}
                          </span>
                        </div>
                        {!step.fulfilled && (
                          <p className="mt-1 text-[9px] leading-relaxed text-amber-300/60">
                            {step.missingReason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

export default async function DistributionPage() {
  return (
    <Suspense fallback={<CareerSkeleton />}>
      <DistributionSection />
    </Suspense>
  );
}