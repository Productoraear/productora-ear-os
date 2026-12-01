/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · FINANZAS Y ROYALTIES (W53_T21) · Server Component, skeletons
 * ════════════════════════════════════════════════════════════════════════════
 * Vista conectada al núcleo puro `src/lib/career/royalty-splitter.ts`:
 *
 *   1. ESTADO HONESTO (AF-1): `probed` / `source` / `mode` / `checkedAt`. La
 *      sonda de BD falla → `source:"unavailable"`, jamás verde por defecto.
 *   2. AUDITORÍA FAIL-CLOSED: cada fila de `RoyaltyStatement` se valida contra
 *      `settlementStatementSchema` (aritmética exacta en céntimos). El reparto
 *      se recompara con `allocateSettlement` (Split Soberano 80/10/10): una
 *      fila con deriva se etiqueta SPLIT_DRIFT y una rota INVALID — nunca se
 *      maquilla (AF-5).
 *   3. CERO INVENTIVA: los totales son suma exacta de las filas válidas; los
 *      repartos de pista se leen de `Track.splitsJson` con `parseTrackSplits`
 *      y solo se muestran si suman 10 000 puntos base (`isSplitsComplete`).
 *   4. DINERO EN CÉNTIMOS ENTEROS: sin Float en ningún cálculo (INV-02).
 *   5. Cero `any`, fondo #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Layers,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  allocateSettlement,
  isSplitsComplete,
  parseTrackSplits,
  settlementStatementSchema,
  sharesSumBp,
  type TrackShare,
} from '@/lib/career/royalty-splitter';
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
  formatDateOnly,
  type SourceState,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

/** Resultado de la auditoría fail-closed de una fila real de liquidación. */
type StatementIntegrity = 'OK' | 'SPLIT_DRIFT' | 'INVALID';

interface StatementRowView {
  readonly id: string;
  readonly sourcePlatform: string | null;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly grossCents: number;
  readonly taxWithheldCents: number;
  readonly netCents: number;
  readonly artistShareCents: number;
  readonly platformShareCents: number;
  readonly vimumeShareCents: number;
  readonly statementSha256: string | null;
  readonly receivedAt: string | null;
  readonly integrity: StatementIntegrity;
}

interface TrackSplitView {
  readonly trackId: string;
  readonly trackTitle: string;
  readonly isrc: string | null;
  readonly shares: readonly TrackShare[];
  readonly complete: boolean;
}

interface ReleaseSplitView {
  readonly releaseId: string;
  readonly releaseTitle: string;
  readonly tracks: readonly TrackSplitView[];
}

interface StatementTotals {
  readonly count: number;
  readonly grossCents: number;
  readonly taxWithheldCents: number;
  readonly netCents: number;
  readonly artistShareCents: number;
  readonly platformShareCents: number;
  readonly vimumeShareCents: number;
}

interface FinancePayload {
  readonly probed: boolean;
  readonly source: SourceState;
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly statements: readonly StatementRowView[];
  readonly releases: readonly ReleaseSplitView[];
  readonly totals: StatementTotals;
  readonly invalidCount: number;
  readonly driftCount: number;
}

/**
 * Audita una fila almacenada: contrato Zod estricto primero y, si pasa, la
 * recomparación con el desglose canónico 80/10/10 (residuo al artista).
 */
function auditStatement(
  grossCents: number,
  taxWithheldCents: number,
  netCents: number,
  artistShareCents: number,
  platformShareCents: number,
  vimumeShareCents: number,
): StatementIntegrity {
  const parsed = settlementStatementSchema.safeParse({
    grossCents,
    taxWithheldCents,
    netCents,
    artistShareCents,
    platformShareCents,
    vimumeShareCents,
  });
  if (!parsed.success) return 'INVALID';
  const canonical = allocateSettlement({ grossCents, taxWithheldCents });
  const aligned =
    canonical.artistShareCents === artistShareCents &&
    canonical.platformShareCents === platformShareCents &&
    canonical.vimumeShareCents === vimumeShareCents;
  return aligned ? 'OK' : 'SPLIT_DRIFT';
}

async function buildPayload(artistId: string): Promise<FinancePayload> {
  const now = new Date();
  let probed = true;
  let statements: StatementRowView[] = [];
  let releases: ReleaseSplitView[] = [];
  try {
    const [stmtRows, releaseRows] = await Promise.all([
      prisma.royaltyStatement.findMany({
        where: { artistId },
        select: {
          id: true,
          sourcePlatform: true,
          periodStart: true,
          periodEnd: true,
          grossCents: true,
          taxWithheldCents: true,
          netCents: true,
          artistShareCents: true,
          platformShareCents: true,
          vimumeShareCents: true,
          statementSha256: true,
          receivedAt: true,
        },
        orderBy: { periodEnd: 'desc' },
        take: 500,
      }),
      prisma.release.findMany({
        where: { artistId },
        select: {
          id: true,
          title: true,
          tracks: {
            select: { id: true, title: true, isrc: true, splitsJson: true },
            orderBy: { trackNumber: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
    ]);

    statements = stmtRows.map((row) => ({
      id: row.id,
      sourcePlatform: row.sourcePlatform,
      periodStart: row.periodStart.toISOString(),
      periodEnd: row.periodEnd.toISOString(),
      grossCents: row.grossCents,
      taxWithheldCents: row.taxWithheldCents,
      netCents: row.netCents,
      artistShareCents: row.artistShareCents,
      platformShareCents: row.platformShareCents,
      vimumeShareCents: row.vimumeShareCents,
      statementSha256: row.statementSha256,
      receivedAt: row.receivedAt === null ? null : row.receivedAt.toISOString(),
      integrity: auditStatement(
        row.grossCents,
        row.taxWithheldCents,
        row.netCents,
        row.artistShareCents,
        row.platformShareCents,
        row.vimumeShareCents,
      ),
    }));

    releases = releaseRows.map((release) => ({
      releaseId: release.id,
      releaseTitle: release.title,
      tracks: release.tracks.map((track) => {
        const shares = parseTrackSplits(track.splitsJson);
        return {
          trackId: track.id,
          trackTitle: track.title,
          isrc: track.isrc,
          shares,
          complete: isSplitsComplete(shares),
        };
      }),
    }));
  } catch {
    probed = false;
  }

  const valid = statements.filter((statement) => statement.integrity !== 'INVALID');
  const totals: StatementTotals = valid.reduce<StatementTotals>(
    (acc, statement) => ({
      count: acc.count + 1,
      grossCents: acc.grossCents + statement.grossCents,
      taxWithheldCents: acc.taxWithheldCents + statement.taxWithheldCents,
      netCents: acc.netCents + statement.netCents,
      artistShareCents: acc.artistShareCents + statement.artistShareCents,
      platformShareCents: acc.platformShareCents + statement.platformShareCents,
      vimumeShareCents: acc.vimumeShareCents + statement.vimumeShareCents,
    }),
    {
      count: 0,
      grossCents: 0,
      taxWithheldCents: 0,
      netCents: 0,
      artistShareCents: 0,
      platformShareCents: 0,
      vimumeShareCents: 0,
    },
  );

  const withAny = statements.length > 0 || releases.length > 0;
  const source: SourceState = probed ? (withAny ? 'live' : 'demo') : 'unavailable';
  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    statements,
    releases,
    totals,
    invalidCount: statements.length - valid.length,
    driftCount: valid.filter((statement) => statement.integrity === 'SPLIT_DRIFT').length,
  };
}

/** % desde puntos base (10 000 = 100,00) con aritmética entera de presentación. */
function formatBpPercent(bp: number): string {
  const scaled = bp / 100;
  const whole = Math.floor(scaled);
  const decimals = Math.round((scaled - whole) * 100);
  return `${whole},${decimals.toString().padStart(2, '0')} %`;
}

const INTEGRITY_TONE: Readonly<Record<StatementIntegrity, string>> = {
  OK: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  SPLIT_DRIFT: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  INVALID: 'border-red-500/20 bg-red-500/10 text-red-400',
};

const INTEGRITY_LABELS: Readonly<Record<StatementIntegrity, string>> = {
  OK: 'Auditada',
  SPLIT_DRIFT: 'Deriva 80/10/10',
  INVALID: 'Inválida',
};

async function FinanceSection() {
  const artistId = resolveOwnerArtistId();

  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">
          Finanzas y Royalties
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: sin identidad de artista no
          se declara ninguna liquidación. No se simula dinero (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const disabled = !payload.probed;
  const totals = payload.totals;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">
            Finanzas y Royalties
          </h1>
          <p className="mt-1 text-xs text-white/40">
            Liquidaciones auditadas con el Split Soberano 80/10/10 ·{' '}
            {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge source={payload.source} />
          {payload.mode === 'REAL' && payload.source === 'live' && (
            <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] font-black uppercase tracking-widest text-emerald-400">
              split certificado
            </span>
          )}
        </div>
      </header>

      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin liquidaciones ni repartos declarados: no se fabrican cifras
          (source=demo).
        </div>
      )}
      {!payload.probed && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            La sonda de base de datos falló: no se declara ningún total (source=unavailable).
          </span>
        </div>
      )}

      {/* KPIs agregados SOLO sobre filas validadas (fail-closed). */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card icon={<Receipt size={18} />}>
          <KpiLabel>Liquidaciones válidas</KpiLabel>
          <KpiValue>{disabled ? '—' : String(totals.count)}</KpiValue>
          <KpiHint>
            {disabled ? 'sonda caída' : `${payload.invalidCount} inválida(s) excluidas`}
          </KpiHint>
        </Card>
        <Card icon={<TrendingUp size={18} />}>
          <KpiLabel>Bruto acumulado</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totals.grossCents)}</KpiValue>
          <KpiHint>céntimos enteros auditados</KpiHint>
        </Card>
        <Card icon={<TrendingDown size={18} />}>
          <KpiLabel>Retención fiscal</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totals.taxWithheldCents)}</KpiValue>
          <KpiHint>descontada antes del reparto</KpiHint>
        </Card>
        <Card icon={<Wallet size={18} />}>
          <KpiLabel>Neto repartible</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totals.netCents)}</KpiValue>
          <KpiHint>bruto − retención</KpiHint>
        </Card>
        <Card icon={<CheckCircle2 size={18} />}>
          <KpiLabel>Artista · 80%</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totals.artistShareCents)}</KpiValue>
          <KpiHint>residuo íntegro incluido</KpiHint>
        </Card>
        <Card icon={<Layers size={18} />}>
          <KpiLabel>EAR OS · 10%</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totals.platformShareCents)}</KpiValue>
          <KpiHint>división entera, sin pérdida</KpiHint>
        </Card>
        <Card icon={<Layers size={18} />}>
          <KpiLabel>VIMUME · 10%</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totals.vimumeShareCents)}</KpiValue>
          <KpiHint>Programa 40 Hz (no tratamiento)</KpiHint>
        </Card>
        <Card icon={<CircleDashed size={18} />}>
          <KpiLabel>Con deriva</KpiLabel>
          <KpiValue>{disabled ? '—' : String(payload.driftCount)}</KpiValue>
          <KpiHint>no alineadas al 80/10/10 canónico</KpiHint>
        </Card>
      </div>

      {/* Liquidaciones reales auditadas: desglose exacto en céntimos. */}
      <SectionCard
        icon={<Receipt size={16} />}
        title={`Liquidaciones auditadas (${payload.statements.length})`}
        footer="Cada fila se valida contra settlementStatementSchema y se recompara con allocateSettlement: una fila rota se excluye de los totales (INVALID) y una desalineada se marca (SPLIT_DRIFT). El sello SHA-256 referencia el CSV/factura de origen solo si está persistido."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declara la cartera de liquidaciones." />
        ) : payload.statements.length === 0 ? (
          <EmptyInline message="Sin liquidaciones declaradas para este artista." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-[11px]">
              <thead>
                <tr className="border-b border-white/5 text-[9px] uppercase tracking-widest text-white/35">
                  <th className="pb-3 pr-4">Periodo</th>
                  <th className="pb-3 pr-4">Plataforma</th>
                  <th className="pb-3 pr-4 text-right">Bruto</th>
                  <th className="pb-3 pr-4 text-right">Retención</th>
                  <th className="pb-3 pr-4 text-right">Neto</th>
                  <th className="pb-3 pr-4 text-right">Artista 80%</th>
                  <th className="pb-3 text-right">Integridad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-white/60">
                {payload.statements.map((statement) => (
                  <tr key={statement.id} className="transition-colors hover:bg-white/[0.03]">
                    <td className="py-3 pr-4">
                      <p className="text-white/70">
                        {formatDateOnly(statement.periodStart)} →
                      </p>
                      <p className="text-white/30">{formatDateOnly(statement.periodEnd)}</p>
                    </td>
                    <td className="py-3 pr-4 text-white/50">
                      {statement.sourcePlatform ?? 'Sin declarar'}
                    </td>
                    <td className="py-3 pr-4 text-right text-white/70">
                      {formatCents(statement.grossCents)}
                    </td>
                    <td className="py-3 pr-4 text-right text-white/40">
                      {formatCents(statement.taxWithheldCents)}
                    </td>
                    <td className="py-3 pr-4 text-right text-white/70">
                      {formatCents(statement.netCents)}
                    </td>
                    <td className="py-3 pr-4 text-right text-[#ecb613]">
                      {formatCents(statement.artistShareCents)}
                    </td>
                    <td className="py-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${INTEGRITY_TONE[statement.integrity]}`}
                      >
                        {statement.integrity === 'OK' ? (
                          <CheckCircle2 size={9} aria-hidden="true" />
                        ) : statement.integrity === 'SPLIT_DRIFT' ? (
                          <AlertTriangle size={9} aria-hidden="true" />
                        ) : (
                          <CircleDashed size={9} aria-hidden="true" />
                        )}
                        {INTEGRITY_LABELS[statement.integrity]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Repartos de pista reales (splitsJson → puntos base, cero inventiva). */}
      <SectionCard
        icon={<Layers size={16} />}
        title={`Repartos de pista por release (${payload.releases.length})`}
        footer="Los repartos se leen de Track.splitsJson con parseTrackSplits: solo se declaran ejecutables cuando suman exactamente 10 000 puntos base (100,00 %). Un reparto incompleto se reporta como no ejecutable, jamás se corrige (AF-5)."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declaran repartos." />
        ) : payload.releases.length === 0 ? (
          <EmptyInline message="Sin releases declarados: no hay repartos que auditar." />
        ) : (
          <div className="space-y-6">
            {payload.releases.map((release) => (
              <div key={release.releaseId} className="space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-white/70">
                  {release.releaseTitle}
                </h4>
                {release.tracks.length === 0 ? (
                  <p className="text-[10px] text-white/35">Sin pistas declaradas.</p>
                ) : (
                  release.tracks.map((track) => (
                    <div
                      key={track.trackId}
                      className="rounded-xl border border-white/5 bg-white/[0.02] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold text-white/80">
                          {track.trackTitle}
                          {track.isrc !== null && (
                            <span className="ml-2 font-mono text-[9px] text-white/30">
                              {track.isrc}
                            </span>
                          )}
                        </p>
                        {track.complete ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest text-emerald-400">
                            <CheckCircle2 size={9} aria-hidden="true" />
                            Reparto completo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest text-amber-400">
                            <CircleDashed size={9} aria-hidden="true" />
                            Sin reparto ejecutable
                          </span>
                        )}
                      </div>
                      {track.shares.length === 0 ? (
                        <p className="mt-2 text-[10px] text-white/35">
                          Sin shares declarados en splitsJson: se reporta ausente (AF-5).
                        </p>
                      ) : (
                        <>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {track.shares.map((share) => (
                              <span
                                key={`${share.name}-${share.role}`}
                                className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[9px] text-white/60"
                              >
                                <span className="font-black text-white/80">{share.name}</span>
                                <span className="text-white/30"> · {share.role}</span>
                                <span className="ml-2 font-mono text-[#ecb613]">
                                  {formatBpPercent(share.shareBp)}
                                </span>
                                <span className="ml-1 font-mono text-white/30">
                                  ({share.shareBp} bp)
                                </span>
                              </span>
                            ))}
                          </div>
                          {!track.complete && (
                            <p className="mt-1.5 font-mono text-[9px] text-amber-400/70">
                              suma {sharesSumBp(track.shares)} / 10 000 bp · reparto
                              declarado pero no ejecutable
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default async function FinancePage() {
  return (
    <Suspense fallback={<CareerSkeleton />}>
      <FinanceSection />
    </Suspense>
  );
}




