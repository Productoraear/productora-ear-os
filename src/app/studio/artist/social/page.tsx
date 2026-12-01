/**
 * CAREER OS · SOCIAL HUB (W53_T21). Server Component, skeletons.
 * Publicaciones de ContentPost (INV-20). Estado honesto (AF-1): post sin
 * publishedUrl = borrador, no se simula publicacion. Cero any.
 */
import { Suspense } from 'react';
import { CalendarClock, Link2, Send, Share2 } from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  Card, CareerSkeleton, EmptyInline, KpiHint, KpiLabel, KpiValue,
  SectionCard, StatusBadge, formatDateOnly, type SourceState,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

const STATUS_LABELS: Readonly<Record<string, string>> = {
  DRAFT: 'Borrador', SCHEDULED: 'Programado', PUBLISHED: 'Publicado', ARCHIVED: 'Archivado',
};
const STATUS_TONE: Readonly<Record<string, string>> = {
  PUBLISHED: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  SCHEDULED: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  DRAFT: 'border-white/10 bg-white/5 text-white/50',
  ARCHIVED: 'border-white/10 bg-white/5 text-white/40',
};

interface PostRow {
  readonly id: string;
  readonly title: string | null;
  readonly body: string;
  readonly status: string;
  readonly publishedUrl: string | null;
  readonly createdAt: string;
}

async function buildPayload(artistId: string): Promise<{
  probed: boolean; source: SourceState; mode: 'REAL' | 'SIMULADO';
  checkedAt: string; posts: PostRow[];
}> {
  const now = new Date();
  let probed = true;
  let posts: PostRow[] = [];
  try {
    const rows = await prisma.contentPost.findMany({
      where: { artistId },
      select: { id: true, title: true, body: true, status: true, publishedUrl: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    posts = rows.map((row) => ({
      id: row.id, title: row.title, body: row.body, status: row.status,
      publishedUrl: row.publishedUrl, createdAt: row.createdAt.toISOString(),
    }));
  } catch {
    probed = false;
  }
  const source: SourceState = probed ? (posts.length > 0 ? 'live' : 'demo') : 'unavailable';
  return { probed, source, mode: source === 'live' ? 'REAL' : 'SIMULADO', checkedAt: now.toISOString(), posts };
}

async function SocialSection() {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Social Hub</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">CAREER_OWNER_ARTIST_ID no esta configurada: no se declaran publicaciones.</p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const published = payload.posts.filter((post) => post.status === 'PUBLISHED').length;
  const scheduled = payload.posts.filter((post) => post.status === 'SCHEDULED').length;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">Social Hub</h1>
          <p className="mt-1 text-xs text-white/40">Publicacion y seguimiento en redes · {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC</p>
        </div>
        <StatusBadge source={payload.source} />
      </header>
      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs text-[#ecb613]">Sin publicaciones: no hay KPIs de social (source=demo).</div>
      )}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Card icon={<Share2 size={18} />}><KpiLabel>Publicaciones</KpiLabel><KpiValue>{payload.probed ? String(payload.posts.length) : '—'}</KpiValue><KpiHint>filas de ContentPost</KpiHint></Card>
        <Card icon={<Send size={18} />}><KpiLabel>Publicadas</KpiLabel><KpiValue>{payload.probed ? String(published) : '—'}</KpiValue><KpiHint>con publicado real</KpiHint></Card>
        <Card icon={<CalendarClock size={18} />}><KpiLabel>Programadas</KpiLabel><KpiValue>{payload.probed ? String(scheduled) : '—'}</KpiValue><KpiHint>estado SCHEDULED</KpiHint></Card>
      </div>
      <SectionCard icon={<Share2 size={16} />} title={'Publicaciones (' + payload.posts.length + ')'} footer="Un post es Publicado solo si existe publishedUrl real (AF-5).">
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos fallo: no se declaran publicaciones." />
        ) : payload.posts.length === 0 ? (
          <EmptyInline message="Sin publicaciones: base declarada y vacia." />
        ) : (
          <div className="space-y-3">
            {payload.posts.map((post) => (
              <article key={post.id} className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black uppercase tracking-tight">{post.title ?? 'Post sin titulo'}</p>
                    <p className="mt-0.5 text-[9px] text-white/30">{formatDateOnly(post.createdAt)}</p>
                  </div>
                  <span className={"rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest " + (STATUS_TONE[post.status] ?? STATUS_TONE.DRAFT)}>{STATUS_LABELS[post.status] ?? post.status}</span>
                </div>
                <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-[11px] leading-relaxed text-white/50">{post.body}</p>
                {post.publishedUrl !== null && (
                  <p className="mt-2 flex items-center gap-1.5 font-mono text-[9px] text-[#ecb613]">
                    <Link2 size={10} aria-hidden="true" />
                    <a href={post.publishedUrl} target="_blank" rel="noreferrer" className="underline">{post.publishedUrl}</a>
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

export default async function SocialPage() {
  return (
    <Suspense fallback={<CareerSkeleton />}><SocialSection /></Suspense>
  );
}
