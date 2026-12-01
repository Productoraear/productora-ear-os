/**
 * CAREER OS · GIRAS Y BOOKINGS (W53_T20 · W53_T22). Server Component, skeletons.
 * Fechas en directo leen de `Gig` (INV-20) y el rider técnico de `technicalRider`.
 * Estados de contratación: HOLD=Tentativa, CONFIRMED=Confirmada, CANCELLED=Cancelada
 * (más DRAFT/PLAYED/SETTLED). Dinero en céntimos enteros (INV-02/INV-03). Cero `any`.
 */
import { Suspense } from 'react';
import { CalendarDays, Clapperboard, Fuel, Hotel, MapPin, Users } from 'lucide-react';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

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
  formatDateOnly,
  type SourceState,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

const GIRAS_PATH = '/studio/artist/giras';

const STATUS_LABELS: Readonly<Record<string, string>> = {
  DRAFT: 'Borrador',
  HOLD: 'Tentativa',
  CONFIRMED: 'Confirmada',
  PLAYED: 'Actuada',
  SETTLED: 'Liquidada',
  CANCELLED: 'Cancelada',
};
const STATUS_TONE: Readonly<Record<string, string>> = {
  HOLD: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  CONFIRMED: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  PLAYED: 'border-blue-500/20 bg-blue-500/10 text-blue-400',
  SETTLED: 'border-white/10 bg-white/5 text-white/50',
  CANCELLED: 'border-red-500/20 bg-red-500/10 text-red-400',
  DRAFT: 'border-white/10 bg-white/5 text-white/40',
};

interface GigRow {
  readonly id: string;
  readonly venue: string;
  readonly city: string | null;
  readonly province: string | null;
  readonly eventDate: string;
  readonly status: string;
  readonly feeCents: number;
  readonly depositCents: number;
  readonly kmRateCents: number | null;
  readonly distanceKm: number | null;
  readonly hotelCents: number;
  readonly pax: number | null;
}

interface RiderRow {
  readonly id: string;
  readonly title: string | null;
  readonly version: number;
  readonly content: string | null;
  readonly updatedAt: string;
}

function fieldValue(formData: FormData, name: string): string | undefined {
  const raw = formData.get(name);
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

/** Cambio de estado de contratación de un bolo (server action inline, SEC-4). */
async function setGigStatusAction(formData: FormData): Promise<void> {
  const artistId = resolveOwnerArtistId();
  const gigId = fieldValue(formData, 'id');
  const next = fieldValue(formData, 'status');
  const allowed: readonly string[] = ['HOLD', 'CONFIRMED', 'CANCELLED'];
  if (artistId === null || gigId === undefined || next === undefined || !allowed.includes(next)) {
    redirect(`${GIRAS_PATH}?error=PAYLOAD_INVALID`);
    return;
  }
  const ownership = await prisma.gig.findUnique({ where: { id: gigId }, select: { artistId: true } });
  if (ownership === null || ownership.artistId !== artistId) {
    redirect(`${GIRAS_PATH}?error=FORBIDDEN`);
    return;
  }
  await prisma.gig.update({ where: { id: gigId }, data: { status: next as never } });
  revalidatePath(GIRAS_PATH);
}

async function buildPayload(artistId: string): Promise<{
  probed: boolean;
  source: SourceState;
  mode: 'REAL' | 'SIMULADO';
  checkedAt: string;
  gigs: GigRow[];
  rider: RiderRow | null;
}> {
  const now = new Date();
  let probed = true;
  let gigs: GigRow[] = [];
  let rider: RiderRow | null = null;
  try {
    const [gigRows, riderRows] = await Promise.all([
      prisma.gig.findMany({
        where: { artistId },
        select: {
          id: true,
          venue: true,
          city: true,
          province: true,
          eventDate: true,
          status: true,
          feeCents: true,
          depositCents: true,
          kmRateCents: true,
          distanceKm: true,
          hotelCents: true,
          pax: true,
        },
        orderBy: { eventDate: 'desc' },
        take: 300,
      }),
      prisma.technicalRider.findFirst({
        where: { artistProfileId: artistId },
        select: { id: true, title: true, version: true, content: true, updatedAt: true },
        orderBy: { version: 'desc' },
      }),
    ]);
    gigs = gigRows.map((row) => ({
      id: row.id,
      venue: row.venue,
      city: row.city,
      province: row.province,
      eventDate: row.eventDate.toISOString(),
      status: row.status,
      feeCents: row.feeCents,
      depositCents: row.depositCents,
      kmRateCents: row.kmRateCents,
      distanceKm: row.distanceKm,
      hotelCents: row.hotelCents,
      pax: row.pax,
    }));
    rider =
      riderRows === null
        ? null
        : {
            id: riderRows.id,
            title: riderRows.title,
            version: riderRows.version,
            content: riderRows.content,
            updatedAt: riderRows.updatedAt.toISOString(),
          };
  } catch {
    probed = false;
  }
  const source: SourceState = probed ? (gigs.length > 0 ? 'live' : 'demo') : 'unavailable';
  return { probed, source, mode: source === 'live' ? 'REAL' : 'SIMULADO', checkedAt: now.toISOString(), gigs, rider };
}
async function GirasSection({ error }: { error?: string }) {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Giras y Bookings</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: no se declaran fechas ni rider
          (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const disabled = !payload.probed;
  const confirmed = payload.gigs.filter((gig) => gig.status === 'CONFIRMED').length;
  const tentative = payload.gigs.filter((gig) => gig.status === 'HOLD').length;
  const cancelled = payload.gigs.filter((gig) => gig.status === 'CANCELLED').length;
  const cashTotal = payload.gigs
    .filter((gig) => gig.status !== 'CANCELLED')
    .reduce((sum, gig) => sum + gig.feeCents, 0);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">Giras y Bookings</h1>
          <p className="mt-1 text-xs text-white/40">
            Fechas en directo, estados de contratación y reservas ·
            {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {error !== undefined && (
        <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          Operación rechazada (código <span className="font-mono">{error}</span>).
        </div>
      )}
      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin fechas declaradas: no se generan KPIs de directo (source=demo).
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card icon={<CalendarDays size={18} />}>
          <KpiLabel>Fechas</KpiLabel>
          <KpiValue>{disabled ? '—' : String(payload.gigs.length)}</KpiValue>
          <KpiHint>filas de Gig</KpiHint>
        </Card>
        <Card icon={<CalendarDays size={18} />}>
          <KpiLabel>Confirmadas</KpiLabel>
          <KpiValue>{disabled ? '—' : String(confirmed)}</KpiValue>
          <KpiHint>estado CONFIRMED</KpiHint>
        </Card>
        <Card icon={<CalendarDays size={18} />}>
          <KpiLabel>Tentativa</KpiLabel>
          <KpiValue>{disabled ? '—' : String(tentative)}</KpiValue>
          <KpiHint>estado HOLD</KpiHint>
        </Card>
        <Card icon={<CalendarDays size={18} />}>
          <KpiLabel>Canceladas</KpiLabel>
          <KpiValue>{disabled ? '—' : String(cancelled)}</KpiValue>
          <KpiHint>estado CANCELLED</KpiHint>
        </Card>
      </div>

      <SectionCard
        icon={<CalendarDays size={16} />}
        title="Caché en cartera (no cancelado)"
        footer={`Suma de feeCents de los bolos no cancelados. El depósito Price-Lock es deducible y no resta del caché (INV-03).`}
      >
        <p className="text-3xl font-black italic tracking-tighter text-[#ecb613]">
          {disabled ? '—' : formatCents(cashTotal)}
        </p>
      </SectionCard>
<SectionCard
        icon={<Clapperboard size={16} />}
        title="Rider técnico asociado"
        footer="Proviene de `technicalRider` (versión más reciente). El contenido se muestra tal cual está declarado: no se interpreta ni se simula un rider."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declara el rider." />
        ) : payload.rider === null ? (
          <EmptyInline message="Sin rider técnico declarado para este artista." />
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-black uppercase tracking-tight">{payload.rider.title ?? 'Rider sin título'}</p>
              <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[9px] text-white/50">
                v{payload.rider.version}
              </span>
            </div>
            <p className="text-[10px] text-white/40">{formatDateOnly(payload.rider.updatedAt)}</p>
            {payload.rider.content !== null && (
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-white/5 bg-[#050507] p-4 font-mono text-[10px] leading-relaxed text-white/60">
                {payload.rider.content}
              </pre>
            )}
          </div>
        )}
      </SectionCard>
<SectionCard
        icon={<CalendarDays size={16} />}
        title={`Fechas (${payload.gigs.length})`}
        footer="Cambia el estado a Tentativa / Confirmada / Cancelada. Otras transiciones (PLAYED/SETTLED) se gestionan en la liquidación."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declaran las fechas." />
        ) : payload.gigs.length === 0 ? (
          <EmptyInline message="Sin fechas registradas: base declarada y vacía." />
        ) : (
          <div className="space-y-3">
            {payload.gigs.map((gig) => (
              <article
                key={gig.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/5 bg-white/[0.02] p-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-black uppercase tracking-tight">{gig.venue}</p>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${
                        STATUS_TONE[gig.status] ?? STATUS_TONE.DRAFT
                      }`}
                    >
                      {STATUS_LABELS[gig.status] ?? gig.status}
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-2 text-[10px] text-white/45">
                    <MapPin size={10} aria-hidden="true" />
                    {[gig.city, gig.province].filter(Boolean).join(', ') || 'Sin ubicación'}
                    <span className="text-white/25">·</span>
                    {formatDateOnly(gig.eventDate)}
                    {gig.pax !== null && (
                      <>
                        <span className="text-white/25">·</span>
                        <Users size={10} aria-hidden="true" /> {gig.pax} pax
                      </>
                    )}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-3 text-[9px] text-white/35">
                    {gig.kmRateCents !== null && (
                      <span className="flex items-center gap-1">
                        <Fuel size={9} aria-hidden="true" /> {formatCents(gig.kmRateCents)}/km
                        {gig.distanceKm !== null ? ` · ${gig.distanceKm} km` : ''}
                      </span>
                    )}
                    {gig.hotelCents > 0 && (
                      <span className="flex items-center gap-1">
                        <Hotel size={9} aria-hidden="true" /> {formatCents(gig.hotelCents)} hotel
                      </span>
                    )}
                    {gig.depositCents > 0 && (
                      <span className="text-[#ecb613]">Depósito {formatCents(gig.depositCents)}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-right font-mono">
                    <span className="block text-lg font-black text-[#ecb613]">{formatCents(gig.feeCents)}</span>
                    <span className="text-[8px] uppercase tracking-widest text-white/30">caché</span>
                  </span>
                  <form action={setGigStatusAction} className="flex items-center gap-1.5">
                    <input type="hidden" name="id" value={gig.id} />
                    <select name="status" defaultValue={gig.status} className="rounded-lg border border-white/10 bg-[#050507] px-2 py-1.5 text-[10px] text-white/70 outline-none">
                      <option value="HOLD" className="bg-[#050507]">Tentativa</option>
                      <option value="CONFIRMED" className="bg-[#050507]">Confirmada</option>
                      <option value="CANCELLED" className="bg-[#050507]">Cancelada</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-white/60 transition hover:bg-white/15"
                    >
                      Actualizar
                    </button>
                  </form>
                </div>
              </article>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
export default async function GirasPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const error = typeof sp.error === 'string' ? sp.error : undefined;
  return (
    <Suspense fallback={<CareerSkeleton />}>
      <GirasSection error={error} />
    </Suspense>
  );
}