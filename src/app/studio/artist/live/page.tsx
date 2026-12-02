/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · LIVE Y SHOWS: SETLISTS, RIDER POR PLAZA Y PRUEBA DE SONIDO (W53_T24)
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component con skeletons. Contrato:
 *
 *   1. ESTADO HONESTO (AF-1): `probed` / `source` / `mode` / `checkedAt`; el
 *      ledger corrupto se declara `source:"unavailable"` y no se interpreta a
 *      medias; sin setlists declarados → `source:"demo"`, jamás un verde por
 *      defecto (AF-5).
 *   2. VINCULACIÓN AL CATÁLOGO (INV-20): las canciones de los setlists son
 *      entradas de `Track` REALES (validadas en servidor en el alta); el
 *      selector de catálogo lee `Track` con su release (select quirúrgico).
 *   3. PLAZAS REALES: los shows salen de la tabla `Gig`; rider y prueba de
 *      sonido cuelgan de `gigId` con ownership check en la action.
 *   4. DINERO EN CÉNTIMOS (feeCents) formateado sin Float; cero `any`,
 *      fondo #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import {
  AlertTriangle,
  AudioLines,
  CalendarDays,
  ListMusic,
  MapPin,
  MicVocal,
  Music4,
  Plus,
  Radio,
  Trash2,
  Zap,
} from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  SOUND_CHECK_LABELS,
  SOUND_CHECK_TONES,
  doneSoundChecks,
  soundCheckFor,
  totalSetlistEntries,
  riderFor,
  type LiveLedger,
  type Setlist,
} from '@/lib/career/live';
import {
  addSetlistEntryAction,
  createSetlistAction,
  deleteSetlistAction,
  removeSetlistEntryAction,
  setSoundCheckAction,
  upsertVenueRiderAction,
} from './actions';
import { readLiveLedger, type LiveLedgerStatus } from './ledger';
import {
  Card,
  CareerSkeleton,
  EmptyInline,
  FIELD_CLASS,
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

const GIG_TONES: Readonly<Record<string, string>> = {
  HOLD: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  CONFIRMED: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  PLAYED: 'border-blue-500/20 bg-blue-500/10 text-blue-400',
  SETTLED: 'border-white/10 bg-white/5 text-white/50',
  CANCELLED: 'border-red-500/20 bg-red-500/10 text-red-400',
  DRAFT: 'border-white/10 bg-white/5 text-white/40',
};
const GIG_LABELS: Readonly<Record<string, string>> = {
  HOLD: 'Tentativa',
  CONFIRMED: 'Confirmada',
  PLAYED: 'Actuada',
  SETTLED: 'Liquidada',
  CANCELLED: 'Cancelada',
  DRAFT: 'Borrador',
};

interface GigRow {
  readonly id: string;
  readonly venue: string;
  readonly city: string | null;
  readonly eventDate: string;
  readonly status: string;
  readonly feeCents: number;
}

interface TrackRow {
  readonly id: string;
  readonly title: string;
  readonly releaseTitle: string;
}

interface LivePayload {
  readonly probed: boolean;
  readonly source: SourceState;
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly ledgerStatus: LiveLedgerStatus;
  readonly ledger: LiveLedger;
  readonly gigs: readonly GigRow[];
  readonly tracks: readonly TrackRow[];
}

async function buildPayload(artistId: string): Promise<LivePayload> {
  const now = new Date();
  let probed = true;
  let gigs: GigRow[] = [];
  let tracks: TrackRow[] = [];
  try {
    const [gigRows, trackRows] = await Promise.all([
      prisma.gig.findMany({
        where: { artistId },
        select: { id: true, venue: true, city: true, eventDate: true, status: true, feeCents: true },
        orderBy: { eventDate: 'desc' },
        take: 200,
      }),
      prisma.track.findMany({
        where: { release: { artistId } },
        select: { id: true, title: true, release: { select: { title: true } } },
        orderBy: { releaseId: 'asc' },
        take: 500,
      }),
    ]);
    gigs = gigRows.map((row) => ({
      id: row.id,
      venue: row.venue,
      city: row.city,
      eventDate: row.eventDate.toISOString(),
      status: row.status,
      feeCents: row.feeCents,
    }));
    tracks = trackRows.map((row) => ({
      id: row.id,
      title: row.title,
      releaseTitle: row.release.title,
    }));
  } catch {
    probed = false;
  }
  const ledger = await readLiveLedger(artistId);
  const source: SourceState =
    !probed || !ledger.ok || ledger.status === 'CORRUPT'
      ? 'unavailable'
      : ledger.ledger.setlists.length > 0 || ledger.ledger.venueRiders.length > 0
        ? 'live'
        : 'demo';
  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    ledgerStatus: ledger.status,
    ledger: ledger.ledger,
    gigs,
    tracks,
  };
}

/** Duración legible (mm:ss) desde segundos; 0 o ausente → '—'. */
function formatDuration(durationSec: number | null | undefined): string {
  if (durationSec === null || durationSec === undefined || durationSec <= 0) return '—';
  const minutes = Math.floor(durationSec / 60);
  const seconds = durationSec % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

async function LiveSection({ error }: { error?: string }) {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Live y Shows</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: no se declaran setlists, rider ni pruebas
          de sonido (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const disabled = !payload.probed || payload.source === 'unavailable';
  const soundChecksDone = doneSoundChecks(payload.ledger);
  const showsConfirmed = payload.gigs.filter((gig) => gig.status === 'CONFIRMED').length;
  const setlistCount = payload.ledger.setlists.length;
  const entryCount = totalSetlistEntries(payload.ledger);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">Live y Shows</h1>
          <p className="mt-1 text-xs text-white/40">
            Setlists, rider por plaza y prueba de sonido ·{' '}
            {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC · ledger:{' '}
            {payload.ledgerStatus}
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {error !== undefined && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Operación rechazada (código <span className="font-mono">{error}</span>): revisa los
            datos y reinténtalo. No se declara un éxito (AF-1).
          </span>
        </div>
      )}
      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin setlists ni riders declarados en el ledger: no se fabrica producción en directo
          (source=demo). Crea el primer setlist abajo.
        </div>
      )}
      {payload.source === 'unavailable' && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {payload.ledgerStatus === 'CORRUPT'
              ? 'El ledger existe pero no valida su esquema: no se interpreta a medias. '
              : !payload.probed
                ? 'La sonda de base de datos falló: no se declaran shows ni catálogo. '
                : 'El ledger no se pudo leer: '}
            (status={payload.ledgerStatus}, source=unavailable).
          </span>
        </div>
      )}

      {/* KPIs de producción en directo (agregados exactos, cero inventiva). */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card icon={<CalendarDays size={18} />}>
          <KpiLabel>Shows</KpiLabel>
          <KpiValue>{disabled ? '—' : String(payload.gigs.length)}</KpiValue>
          <KpiHint>filas de Gig en cartera</KpiHint>
        </Card>
        <Card icon={<Radio size={18} />}>
          <KpiLabel>Confirmadas</KpiLabel>
          <KpiValue>{disabled ? '—' : String(showsConfirmed)}</KpiValue>
          <KpiHint>estado CONFIRMED</KpiHint>
        </Card>
        <Card icon={<ListMusic size={18} />}>
          <KpiLabel>Setlists</KpiLabel>
          <KpiValue>{disabled ? '—' : String(setlistCount)}</KpiValue>
          <KpiHint>{entryCount} canciones declaradas</KpiHint>
        </Card>
        <Card icon={<AudioLines size={18} />}>
          <KpiLabel>Pruebas hechas</KpiLabel>
          <KpiValue>{disabled ? '—' : String(soundChecksDone)}</KpiValue>
          <KpiHint>estado DONE explícito</KpiHint>
        </Card>
      </div>

      {/* Próximos shows (plazas reales de la tabla Gig). */}
      <SectionCard
        icon={<CalendarDays size={16} />}
        title={`Shows (${payload.gigs.length})`}
        footer="Plazas reales de la tabla Gig. Los setlists, riders y pruebas de sonido cuelgan de cada gigId con ownership verificado en servidor."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declaran shows." />
        ) : payload.gigs.length === 0 ? (
          <EmptyInline message="Sin shows declarados en la base de datos." />
        ) : (
          <div className="space-y-3">
            {payload.gigs.map((gig) => (
              <article
                key={gig.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-black uppercase tracking-tight">{gig.venue}</p>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${GIG_TONES[gig.status] ?? GIG_TONES.DRAFT}`}
                    >
                      {GIG_LABELS[gig.status] ?? gig.status}
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-2 text-[10px] text-white/45">
                    <MapPin size={10} aria-hidden="true" />
                    {gig.city ?? 'Sin ciudad'} · {formatDateOnly(gig.eventDate)}
                  </p>
                </div>
                <span className="text-right font-mono text-sm font-black text-[#ecb613]">
                  {formatCents(gig.feeCents)}
                </span>
              </article>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Alta de setlist: título + plaza opcional. Las canciones se añaden después. */}
      <SectionCard
        icon={<Plus size={16} />}
        title="Nuevo setlist"
        footer="El setlist se vincula al catálogo real: las canciones se añaden desde el selector de Track (validadas en servidor en el alta)."
      >
        <form action={createSetlistAction} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            name="title"
            required
            placeholder="Título del setlist"
            aria-label="Título del setlist"
            className={FIELD_CLASS}
          />
          <select name="gigId" defaultValue="" aria-label="Plaza vinculada" className={FIELD_CLASS}>
            <option value="">Sin plaza vinculada</option>
            {payload.gigs.map((gig) => (
              <option key={gig.id} value={gig.id} className="bg-[#050507]">
                {gig.venue}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#ecb613] px-4 py-2.5 text-[10px] font-black uppercase tracking-wider text-[#030305] transition hover:bg-[#f5c933]"
          >
            <Plus size={12} aria-hidden="true" /> Crear setlist
          </button>
        </form>
      </SectionCard>

      {/* Setlists del artista con sus canciones del catálogo. */}
      <SectionCard
        icon={<ListMusic size={16} />}
        title={`Setlists (${setlistCount})`}
        footer="Cada entrada referencia un Track real del catálogo (título snapshot en el alta). Las canciones se reindexan automáticamente al editar."
      >
        {disabled ? (
          <EmptyInline message="El ledger no responde: no se declaran setlists." />
        ) : payload.ledger.setlists.length === 0 ? (
          <EmptyInline message="Sin setlists declarados en el ledger de este artista." />
        ) : (
          <div className="space-y-4">
            {payload.ledger.setlists.map((setlist) => (
              <SetlistCard
                key={setlist.id}
                setlist={setlist}
                gigLabel={
                  payload.gigs.find((gig) => gig.id === setlist.gigId)?.venue ?? setlist.gigId ?? null
                }
                tracks={payload.tracks}
              />
            ))}
          </div>
        )}
      </SectionCard>

      {/* Rider técnico por plaza: especificación por gigId (Ley 37/2003, JUR-2). */}
      <SectionCard
        icon={<Zap size={16} />}
        title={`Rider técnico por plaza (${payload.gigs.length})`}
        footer="Especificación independiente por plaza: potencia en vatios enteros, sistema de sonido y notas de escenario. Un rider no se hereda de otra plaza ni se copia."
      >
        {disabled ? (
          <EmptyInline message="El ledger no responde: no se declaran riders." />
        ) : payload.gigs.length === 0 ? (
          <EmptyInline message="Sin plazas declaradas: no hay riders que especificar." />
        ) : (
          <div className="space-y-3">
            {payload.gigs.map((gig) => {
              const rider = riderFor(payload.ledger, gig.id);
              return (
                <form
                  key={gig.id}
                  action={upsertVenueRiderAction}
                  className="grid grid-cols-1 gap-2 rounded-2xl border border-white/5 bg-white/[0.02] p-4 md:grid-cols-[1.4fr_1fr_1fr_auto]"
                >
                  <input type="hidden" name="gigId" value={gig.id} />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black uppercase tracking-tight">
                      {gig.venue}
                    </p>
                    <p className="text-[9px] text-white/30">
                      {gig.city ?? 'Sin ciudad'} · {formatDateOnly(gig.eventDate)}
                    </p>
                  </div>
                  <label className="block">
                    <span className="mb-1 block text-[8px] font-black uppercase tracking-widest text-white/35">
                      Potencia (W)
                    </span>
                    <input
                      name="powerRequirementWatts"
                      type="number"
                      min={0}
                      max={1000000}
                      defaultValue={rider?.powerRequirementWatts ?? 0}
                      aria-label={`Potencia en vatios de ${gig.venue}`}
                      className="w-full rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 font-mono text-[10px] text-white/80 outline-none focus:border-[#ecb613]/50"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[8px] font-black uppercase tracking-widest text-white/35">
                      Sistema de sonido
                    </span>
                    <input
                      name="soundSystem"
                      defaultValue={rider?.soundSystem ?? ''}
                      placeholder="Equipo / P.A."
                      aria-label={`Sistema de sonido de ${gig.venue}`}
                      className="w-full rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[10px] text-white/80 outline-none focus:border-[#ecb613]/50"
                    />
                  </label>
                  <button
                    type="submit"
                    className="self-end rounded-lg bg-white/10 px-3 py-1.5 text-[9px] font-black uppercase tracking-wider text-white/60 transition hover:bg-white/15"
                  >
                    Guardar rider
                  </button>
                </form>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Prueba de sonido: estado por plaza (cerrado, sin verde por defecto). */}
      <SectionCard
        icon={<MicVocal size={16} />}
        title={`Prueba de sonido (${payload.gigs.length})`}
        footer="Estado explícito por plaza: DONE solo cuando se declara. Cero verde por defecto (AF-5); las notas se muestran tal cual se declararon."
      >
        {disabled ? (
          <EmptyInline message="El ledger no responde: no se declaran pruebas de sonido." />
        ) : payload.gigs.length === 0 ? (
          <EmptyInline message="Sin plazas declaradas: no hay pruebas de sonido." />
        ) : (
          <div className="space-y-3">
            {payload.gigs.map((gig) => {
              const check = soundCheckFor(payload.ledger, gig.id);
              const status = check?.status ?? 'NOT_SCHEDULED';
              return (
                <form
                  key={gig.id}
                  action={setSoundCheckAction}
                  className="rounded-2xl border border-white/5 bg-white/[0.02] p-4"
                >
                  <input type="hidden" name="gigId" value={gig.id} />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-xs font-black uppercase tracking-tight">
                          {gig.venue}
                        </p>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${SOUND_CHECK_TONES[status]}`}
                        >
                          {SOUND_CHECK_LABELS[status]}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[9px] text-white/30">
                        {formatDateOnly(gig.eventDate)}
                        {check !== null ? ` · actualizada ${formatDateOnly(check.updatedAt)}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        name="status"
                        defaultValue={status}
                        aria-label={`Estado de prueba de sonido de ${gig.venue}`}
                        className="rounded-lg border border-white/10 bg-[#050507] px-2 py-1.5 text-[10px] text-white/70 outline-none"
                      >
                        <option value="NOT_SCHEDULED" className="bg-[#050507]">
                          Sin programar
                        </option>
                        <option value="SCHEDULED" className="bg-[#050507]">
                          Programada
                        </option>
                        <option value="DONE" className="bg-[#050507]">
                          Hecha
                        </option>
                      </select>
                      <button
                        type="submit"
                        className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-white/60 transition hover:bg-white/15"
                      >
                        Actualizar
                      </button>
                    </div>
                  </div>
                  <input
                    name="notes"
                    defaultValue={check?.notes ?? ''}
                    placeholder="Notas de la prueba (opcional)"
                    aria-label={`Notas de prueba de sonido de ${gig.venue}`}
                    className="mt-3 w-full rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[10px] text-white/80 placeholder:text-white/25 outline-none focus:border-[#ecb613]/50"
                  />
                </form>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

/** Tarjeta de un setlist: canciones del catálogo + añadir/retirar + borrar. */
function SetlistCard({
  setlist,
  gigLabel,
  tracks,
}: {
  setlist: Setlist;
  gigLabel: string | null;
  tracks: readonly TrackRow[];
}) {
  const usedTrackIds = new Set(setlist.entries.map((entry) => entry.trackId));
  const availableTracks = tracks.filter((track) => !usedTrackIds.has(track.id));
  return (
    <article className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="truncate text-sm font-black uppercase tracking-tight">
              {setlist.title}
            </h4>
            {gigLabel !== null && (
              <span className="rounded-full border border-[#ecb613]/20 bg-[#ecb613]/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest text-[#ecb613]">
                {gigLabel}
              </span>
            )}
            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[8px] text-white/40">
              {setlist.entries.length} canción{setlist.entries.length === 1 ? '' : 'es'}
            </span>
          </div>
        </div>
        <form action={deleteSetlistAction}>
          <input type="hidden" name="id" value={setlist.id} />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-md border border-red-500/20 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-red-400 transition hover:bg-red-500/10"
          >
            <Trash2 size={10} aria-hidden="true" /> Retirar
          </button>
        </form>
      </div>

      {setlist.entries.length === 0 ? (
        <p className="mt-3 text-[10px] text-white/35">Sin canciones declaradas todavía.</p>
      ) : (
        <ol className="mt-3 space-y-1.5">
          {setlist.entries.map((entry) => (
            <li
              key={`${entry.trackId}-${entry.order}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="w-6 shrink-0 text-right font-mono text-[10px] font-black text-[#ecb613]">
                  {entry.order}
                </span>
                <Music4 size={12} className="shrink-0 text-white/30" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold">{entry.title}</p>
                  <p className="font-mono text-[9px] text-white/30">Track {entry.trackId}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="font-mono text-[10px] text-white/40">
                  {formatDuration(entry.durationSec)}
                </span>
                <form action={removeSetlistEntryAction}>
                  <input type="hidden" name="setlistId" value={setlist.id} />
                  <input type="hidden" name="trackId" value={entry.trackId} />
                  <button
                    type="submit"
                    className="rounded border border-white/10 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-white/40 transition hover:bg-white/10"
                  >
                    Quitar
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ol>
      )}

      {/* Añadir canción del catálogo real (valida propiedad en servidor). */}
      <form action={addSetlistEntryAction} className="mt-3 flex items-center gap-2">
        <input type="hidden" name="setlistId" value={setlist.id} />
        <select
          name="trackId"
          required
          aria-label="Canción del catálogo"
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[10px] text-white/70 outline-none focus:border-[#ecb613]/50"
        >
          {availableTracks.length === 0 ? (
            <option value="" className="bg-[#050507]">
              Catálogo agotado o sin tracks
            </option>
          ) : (
            <>
              <option value="" className="bg-[#050507]">
                Añadir canción del catálogo…
              </option>
              {availableTracks.map((track) => (
                <option key={track.id} value={track.id} className="bg-[#050507]">
                  {track.releaseTitle} — {track.title}
                </option>
              ))}
            </>
          )}
        </select>
        <button
          type="submit"
          disabled={availableTracks.length === 0}
          className="shrink-0 rounded-md bg-white/10 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-white/60 transition hover:bg-white/15 disabled:opacity-40"
        >
          Añadir
        </button>
      </form>
    </article>
  );
}

// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default async function LivePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const error = typeof sp.error === 'string' ? sp.error : undefined;
  return (
    <Suspense fallback={<CareerSkeleton />}>
      <LiveSection error={error} />
    </Suspense>
  );
}



