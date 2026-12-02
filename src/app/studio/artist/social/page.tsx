/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SOCIAL HUB: CALENDARIO, PREVIEW DE COPYS Y CANALES (W53_T25)
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component conectado a la MISMA fuente que la API `/api/career/posts`
 * (contratos compartidos en `src/lib/career/social.ts`). Contrato:
 *
 *   1. CALENDARIO DE PUBLICACIONES: ventana determinista de 30 días desde hoy
 *      (UTC) construida SOLO con `scheduledAt` reales; un día sin posts es 0
 *      explícito, jamás interpolación (AF-2).
 *   2. PREVIEW DE COPYS: el body se muestra tal cual (whitespace-pre-wrap) con
 *      conteo exacto de caracteres y palabras; un post sin title/body no se
 *      maquilla.
 *   3. ESTADO DE CANALES (Borrador / Programado / Publicado / Archivado): KPIs
 *      exactos por estado y desglose por canal (platformId del registry SSOT).
 *      Honestidad AF-5: un post es Publicado solo si tiene `publishedUrl` real.
 *   4. MUTACIONES: server actions con los mismos Zod que la API (SEC-4) y
 *      ownership verificado en servidor.
 *   5. Cero `any`, fondo #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import {
  CalendarClock,
  CalendarDays,
  Link2,
  PenLine,
  Plus,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { getPlatform } from '@/lib/career/platform-registry';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  POST_STATUS_LABELS,
  POST_STATUS_TONES,
  isActuallyPublished,
  type PostStatus,
} from '@/lib/career/social';
import { createPostAction, deletePostAction, transitionPostAction } from './actions';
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
  formatDateOnly,
  type SourceState,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

/** Ventana del calendario de publicaciones: próximos 30 días (UTC, determinista). */
const CALENDAR_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

interface PostRow {
  readonly id: string;
  readonly title: string | null;
  readonly body: string;
  readonly status: string;
  readonly platformId: string | null;
  readonly scheduledAt: string | null;
  readonly publishedUrl: string | null;
  readonly createdAt: string;
}

interface SocialPayload {
  readonly probed: boolean;
  readonly source: SourceState;
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly posts: readonly PostRow[];
}

async function buildPayload(artistId: string): Promise<SocialPayload> {
  const now = new Date();
  let probed = true;
  let posts: PostRow[] = [];
  try {
    const rows = await prisma.contentPost.findMany({
      where: { artistId },
      select: {
        id: true,
        title: true,
        body: true,
        status: true,
        platformId: true,
        scheduledAt: true,
        publishedUrl: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    posts = rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      status: row.status,
      platformId: row.platformId,
      scheduledAt: row.scheduledAt === null ? null : row.scheduledAt.toISOString(),
      publishedUrl: row.publishedUrl,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch {
    probed = false;
  }
  const source: SourceState = probed ? (posts.length > 0 ? 'live' : 'demo') : 'unavailable';
  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    posts,
  };
}

/** Clave de día UTC (YYYY-MM-DD) determinista desde un ISO. */
function utcDayKey(iso: string): string {
  return iso.slice(0, 10);
}

/** Buckets de los próximos 30 días: [{ key, label, count }], 0 explícito. */
function calendarBuckets(nowMs: number, posts: readonly PostRow[]): readonly {
  readonly key: string;
  readonly label: string;
  readonly count: number;
}[] {
  const byDay = new Map<string, number>();
  for (const post of posts) {
    if (post.status !== 'SCHEDULED' || post.scheduledAt === null) continue;
    const key = utcDayKey(post.scheduledAt);
    byDay.set(key, (byDay.get(key) ?? 0) + 1);
  }
  const buckets: { key: string; label: string; count: number }[] = [];
  for (let index = 0; index < CALENDAR_DAYS; index += 1) {
    const day = new Date(nowMs + index * DAY_MS);
    const key = day.toISOString().slice(0, 10);
    buckets.push({
      key,
      label: `${day.getUTCDate().toString().padStart(2, '0')}/${(day.getUTCMonth() + 1)
        .toString()
        .padStart(2, '0')}`,
      count: byDay.get(key) ?? 0,
    });
  }
  return buckets;
}

/** Conteo exacto de palabras de un copy (separador: cualquier espacio). */
function wordCount(text: string): number {
  const tokens = text.trim().split(/\s+/);
  return tokens.length === 1 && tokens[0] === '' ? 0 : tokens.length;
}

/** Etiqueta de canal desde el registry SSOT; sin etiqueta → id crudo. */
function channelLabel(platformId: string | null): string {
  if (platformId === null || platformId.length === 0) return 'Sin canal';
  return getPlatform(platformId)?.label ?? platformId;
}

async function SocialSection({ error }: { error?: string }) {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Social Hub</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: no se declaran publicaciones
          (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const disabled = !payload.probed;
  const published = payload.posts.filter(
    (post) => isActuallyPublished(post.status, post.publishedUrl),
  ).length;
  const scheduled = payload.posts.filter((post) => post.status === 'SCHEDULED').length;
  const drafts = payload.posts.filter((post) => post.status === 'DRAFT').length;
  const buckets = calendarBuckets(Date.now(), payload.posts);
  const scheduledInWindow = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const channels = [...new Set(payload.posts.map((post) => post.platformId ?? ''))].sort();

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">Social Hub</h1>
          <p className="mt-1 text-xs text-white/40">
            Calendario, copys y canales · {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {error !== undefined && (
        <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          Operación rechazada (código <span className="font-mono">{error}</span>): revisa los datos
          y reinténtalo. No se declara un éxito (AF-1).
        </div>
      )}
      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin publicaciones declaradas: no se generan KPIs de social (source=demo). Crea el primer
          post abajo.
        </div>
      )}

      {/* KPIs: estado de canales (conteos exactos por estado, AF-5). */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card icon={<Share2 size={18} />}>
          <KpiLabel>Publicaciones</KpiLabel>
          <KpiValue>{disabled ? '—' : String(payload.posts.length)}</KpiValue>
          <KpiHint>filas de ContentPost</KpiHint>
        </Card>
        <Card icon={<Send size={18} />}>
          <KpiLabel>Publicadas</KpiLabel>
          <KpiValue>{disabled ? '—' : String(published)}</KpiValue>
          <KpiHint>con URL real (AF-5)</KpiHint>
        </Card>
        <Card icon={<CalendarClock size={18} />}>
          <KpiLabel>Programadas</KpiLabel>
          <KpiValue>{disabled ? '—' : String(scheduled)}</KpiValue>
          <KpiHint>estado SCHEDULED</KpiHint>
        </Card>
        <Card icon={<PenLine size={18} />}>
          <KpiLabel>Borradores</KpiLabel>
          <KpiValue>{disabled ? '—' : String(drafts)}</KpiValue>
          <KpiHint>estado DRAFT</KpiHint>
        </Card>
      </div>

      {/* Alta de post: siempre nace en Borrador (mismo contrato que POST API). */}
      <SectionCard
        icon={<Plus size={16} />}
        title="Nuevo post"
        footer="El alta crea un Borrador (POST /api/career/posts). Publicar exige URL real; programar exige fecha (reglas AF-5 compartidas con la API)."
      >
        <form action={createPostAction} className="space-y-3">
          <input
            name="title"
            placeholder="Título del post (opcional)"
            aria-label="Título del post"
            className={FIELD_CLASS}
          />
          <textarea
            name="body"
            required
            rows={4}
            placeholder="Copy del post"
            aria-label="Copy del post"
            className={`${FIELD_CLASS} resize-y`}
          />
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#ecb613] px-4 py-2.5 text-[10px] font-black uppercase tracking-wider text-[#030305] transition hover:bg-[#f5c933]"
          >
            <Plus size={12} aria-hidden="true" /> Crear borrador
          </button>
        </form>
      </SectionCard>

      {/* Calendario de publicaciones: 30 días, 0 explícito por día sin post. */}
      <SectionCard
        icon={<CalendarDays size={16} />}
        title={`Calendario · próximos 30 días (${scheduledInWindow} programadas)`}
        footer="Ventana determinista en UTC construida solo con scheduledAt reales. Un día sin posts es 0 explícito (AF-2), nunca interpolación."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declara el calendario." />
        ) : (
          <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-10">
            {buckets.map((bucket) => (
              <div
                key={bucket.key}
                className={`rounded-lg border px-1 py-2 text-center ${
                  bucket.count > 0
                    ? 'border-[#ecb613]/30 bg-[#ecb613]/10'
                    : 'border-white/5 bg-white/[0.02]'
                }`}
              >
                <p className="text-[8px] font-black uppercase tracking-widest text-white/30">
                  {bucket.label}
                </p>
                <p
                  className={`mt-1 font-mono text-sm font-black ${
                    bucket.count > 0 ? 'text-[#ecb613]' : 'text-white/25'
                  }`}
                >
                  {bucket.count}
                </p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Estado de canales: desglose por platformId (registry SSOT). */}
      <SectionCard
        icon={<Share2 size={16} />}
        title={`Canales (${channels.length})`}
        footer="Agrupación por platformId del registry SSOT. Un post sin canal declarado se agrupa en 'Sin canal', jamás se inventa una plataforma."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declaran canales." />
        ) : channels.length === 0 ? (
          <EmptyInline message="Sin publicaciones: no hay canales que desglosar." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {channels.map((channel) => {
              const channelPosts = payload.posts.filter(
                (post) => (post.platformId ?? '') === channel,
              );
              const byStatus = channelPosts.reduce<Record<string, number>>((acc, post) => {
                acc[post.status] = (acc[post.status] ?? 0) + 1;
                return acc;
              }, {});
              return (
                <div
                  key={channel}
                  className="rounded-2xl border border-white/5 bg-white/[0.02] p-4"
                >
                  <p className="text-xs font-black uppercase tracking-tight">
                    {channelLabel(channel === '' ? null : channel)}
                  </p>
                  <p className="mt-1 font-mono text-[9px] text-white/30">
                    {channelPosts.length} post{channelPosts.length === 1 ? '' : 's'}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(Object.keys(POST_STATUS_LABELS) as PostStatus[]).map((status) => {
                      const count = byStatus[status] ?? 0;
                      if (count === 0) return null;
                      return (
                        <span
                          key={status}
                          className={`rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${POST_STATUS_TONES[status]}`}
                        >
                          {POST_STATUS_LABELS[status]}: {count}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Publicaciones con preview de copy y transición de estado. */}
      <SectionCard
        icon={<PenLine size={16} />}
        title={`Publicaciones (${payload.posts.length})`}
        footer="Preview del copy con conteo exacto de caracteres y palabras. Un post es Publicado solo con URL real (AF-5); Programado exige fecha. Ambas reglas se aplican igual en la API y en el panel."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declaran publicaciones." />
        ) : payload.posts.length === 0 ? (
          <EmptyInline message="Sin publicaciones: base declarada y vacía." />
        ) : (
          <div className="space-y-4">
            {payload.posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

/** Tarjeta de un post: preview del copy + transición de estado + retirada. */
function PostCard({ post }: { post: PostRow }) {
  const status = (Object.prototype.hasOwnProperty.call(POST_STATUS_LABELS, post.status)
    ? post.status
    : 'DRAFT') as PostStatus;
  return (
    <article className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-black uppercase tracking-tight">
            {post.title ?? 'Post sin título'}
          </p>
          <p className="mt-0.5 text-[9px] text-white/30">
            {channelLabel(post.platformId)} · creado {formatDateOnly(post.createdAt)}
            {post.scheduledAt !== null ? ` · programado ${formatDateOnly(post.scheduledAt)}` : ''}
          </p>
        </div>
        <span
          className={`rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${POST_STATUS_TONES[status]}`}
        >
          {POST_STATUS_LABELS[status]}
        </span>
      </div>

      {/* Preview del copy: body tal cual + conteos exactos. */}
      <div className="mt-3 rounded-xl border border-white/5 bg-[#050507] p-3">
        <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-white/60">
          {post.body}
        </p>
        <p className="mt-2 font-mono text-[9px] text-white/30">
          {post.body.length} caracteres · {wordCount(post.body)} palabras
        </p>
      </div>

      {post.publishedUrl !== null && (
        <p className="mt-2 flex items-center gap-1.5 font-mono text-[9px] text-[#ecb613]">
          <Link2 size={10} aria-hidden="true" />
          <a href={post.publishedUrl} target="_blank" rel="noreferrer" className="underline">
            {post.publishedUrl}
          </a>
        </p>
      )}

      {/* Transición de estado (mismas reglas que PATCH /api/career/posts). */}
      <form action={transitionPostAction} className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-[auto_1fr_1fr_auto]">
        <input type="hidden" name="id" value={post.id} />
        <select
          name="status"
          defaultValue={status}
          aria-label="Estado del post"
          className="rounded-lg border border-white/10 bg-[#050507] px-2 py-1.5 text-[10px] text-white/70 outline-none"
        >
          <option value="DRAFT" className="bg-[#050507]">
            Borrador
          </option>
          <option value="SCHEDULED" className="bg-[#050507]">
            Programado
          </option>
          <option value="PUBLISHED" className="bg-[#050507]">
            Publicado
          </option>
          <option value="ARCHIVED" className="bg-[#050507]">
            Archivado
          </option>
        </select>
        <input
          name="publishedUrl"
          defaultValue={post.publishedUrl ?? ''}
          placeholder="URL real del post (requerida si Publicado)"
          aria-label="URL del post publicado"
          className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 font-mono text-[10px] text-white/80 placeholder:text-white/25 outline-none focus:border-[#ecb613]/50"
        />
        <input
          name="scheduledAt"
          type="datetime-local"
          defaultValue={
            post.scheduledAt !== null ? post.scheduledAt.slice(0, 16) : ''
          }
          aria-label="Fecha de programación"
          className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 font-mono text-[10px] text-white/80 outline-none focus:border-[#ecb613]/50"
        />
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-white/60 transition hover:bg-white/15"
          >
            Aplicar
          </button>
          <button
            type="submit"
            formAction={deletePostAction}
            className="inline-flex items-center gap-1 rounded-lg border border-red-500/20 px-2 py-1.5 text-[9px] font-black uppercase tracking-wider text-red-400 transition hover:bg-red-500/10"
          >
            <Trash2 size={10} aria-hidden="true" /> Retirar
          </button>
        </div>
      </form>
    </article>
  );
}

// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default async function SocialPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const error = typeof sp.error === 'string' ? sp.error : undefined;
  return (
    <Suspense fallback={<CareerSkeleton />}>
      <SocialSection error={error} />
    </Suspense>
  );
}



