/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · DEPARTAMENTO CATÁLOGO: RELEASES, TRACKS, ISRC/UPC (W53_T17)
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component con skeletons (Suspense streaming, geometría fija).
 *
 * Contrato:
 *   1. La LISTA lee de la base real (select quirúrgico, INV-20). 0 filas NO
 *      fabrica catálogo: se declara estado vacío honesto.
 *   2. Las MUTACIONES pasan por la API /api/career/releases (CRUD real con
 *      validación ISRC/UPC en src/lib/career/identifiers.ts, SSOT).
 *   3. Identidad: CAREER_OWNER_ARTIST_ID. Sin ella → panel honesto, no se simula.
 *   4. Cero `any`, fondos #030305, un acento (#ecb613), cero emojis en UI.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import { BadgeCheck, CalendarDays, Disc3, Music2 } from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';

import ReleaseForm, { ReleaseDeleteButton } from './ReleaseForm';

export const dynamic = 'force-dynamic';

const TYPE_LABELS: Readonly<Record<string, string>> = {
  SINGLE: 'Single',
  EP: 'EP',
  ALBUM: 'Álbum',
  MIXTAPE: 'Mixtape',
  LIVE: 'Directo',
  COMPILATION: 'Recopilatorio',
};

function formatDateOnly(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1)
    .toString()
    .padStart(2, '0')}/${date.getFullYear()}`;
}
// ── Vista principal ─────────────────────────────────────────────────────────

async function CatalogSection() {
  const artistId = resolveOwnerArtistId();

  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Catálogo</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: sin identidad de artista
          no se declara ningún release. No se simula un catálogo (source=unavailable).
        </p>
      </div>
    );
  }

  const releases = await prisma.release.findMany({
    where: { artistId },
    select: {
      id: true,
      title: true,
      type: true,
      upc: true,
      releaseDate: true,
      coverUrl: true,
      label: true,
      createdAt: true,
      tracks: {
        select: { id: true, title: true, isrc: true, iswc: true, trackNumber: true, durationSec: true },
        orderBy: { trackNumber: 'asc' },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-black uppercase italic tracking-tighter">Catálogo</h1>
        <p className="mt-1 text-xs text-white/40">
          Releases y tracks · ISRC (CC-XXX-YY-NNNNN) y UPC/EAN con dígito de
          control validados en el SSOT de identificadores
        </p>
      </div>

      <ReleaseForm artistId={artistId} />

      {releases.length === 0 ? (
        <div className="rounded-3xl border border-white/5 bg-white/[0.02] p-8 text-center">
          <Disc3 size={28} className="mx-auto text-white/20" aria-hidden="true" />
          <p className="mt-3 text-xs text-white/40">
            Catálogo vacío y declarado: ningún release real en la base. Crea el
            primero con el formulario anterior.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {releases.map((release) => (
            <article
              key={release.id}
              className="overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02]"
            >
              <div className="flex gap-5 p-5">
                {release.coverUrl !== null ? (
                  // Portada remota real (URL declarada por el artista).
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={release.coverUrl}
                    alt={`Portada de ${release.title}`}
                    className="h-28 w-28 shrink-0 rounded-2xl border border-white/10 object-cover"
                  />
                ) : (
                  <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl bg-white/[0.04] text-white/20">
                    <Music2 size={32} aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-black uppercase tracking-tight">
                        {release.title}
                      </h2>
                      <p className="mt-1 text-[10px] text-white/35">
                        {TYPE_LABELS[release.type] ?? release.type}
                        {release.label !== null ? ` · ${release.label}` : ''}
                      </p>
                    </div>
                    <ReleaseDeleteButton releaseId={release.id} />
                  </div>
                  <dl className="mt-3 space-y-1 text-[10px] text-white/45">
                    {release.upc !== null && (
                      <div className="flex items-center gap-2">
                        <BadgeCheck size={11} className="text-[#ecb613]" aria-hidden="true" />
                        <dt className="sr-only">UPC/EAN</dt>
                        <dd className="font-mono">{release.upc}</dd>
                      </div>
                    )}
                    {release.releaseDate !== null && (
                      <div className="flex items-center gap-2">
                        <CalendarDays size={11} className="text-white/30" aria-hidden="true" />
                        <dt className="sr-only">Fecha de lanzamiento</dt>
                        <dd>{formatDateOnly(release.releaseDate.toISOString())}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>

              {release.tracks.length > 0 && (
                <ul className="border-t border-white/5">
                  {release.tracks.map((track) => (
                    <li
                      key={track.id}
                      className="flex items-center justify-between gap-4 px-5 py-2.5 text-[11px]"
                    >
                      <span className="min-w-0 truncate text-white/70">
                        <span className="mr-2 font-mono text-white/30">
                          {track.trackNumber.toString().padStart(2, '0')}
                        </span>
                        {track.title}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-white/35">
                        {track.isrc ?? 'ISRC pendiente'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default function CatalogoPage() {
  return (
    <Suspense fallback={<CatalogSkeleton />}>
      <CatalogSection />
    </Suspense>
  );
}

function CatalogSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Cargando catálogo">
      <div className="animate-pulse space-y-2">
        <div className="h-8 w-48 rounded-lg bg-white/[0.06]" />
        <div className="h-3 w-80 rounded-lg bg-white/[0.06]" />
      </div>
      <div className="h-64 animate-pulse rounded-3xl border border-white/5 bg-white/[0.02]" />
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((index) => (
          <div
            key={index}
            className="animate-pulse rounded-3xl border border-white/5 bg-white/[0.02] p-5"
          >
            <div className="flex gap-5">
              <div className="h-28 w-28 shrink-0 rounded-2xl bg-white/[0.06]" />
              <div className="flex-1 space-y-3">
                <div className="h-4 w-3/4 rounded-lg bg-white/[0.06]" />
                <div className="h-3 w-1/2 rounded-lg bg-white/[0.06]" />
                <div className="h-3 w-1/3 rounded-lg bg-white/[0.06]" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
