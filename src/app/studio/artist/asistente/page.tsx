/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · ASISTENTE DEL MANAGER (W53_T29) · Server Component, skeletons
 * ════════════════════════════════════════════════════════════════════════════
 * Chat que responde SOLO con datos de BD del artista. Flujo:
 *
 *   1. El formulario envía `?q=` (GET) y la página llama al núcleo
 *      `buildAssistantReply`, que agrega el contexto REAL (MetricSnapshot,
 *      Release, Gig, Contract, TeamMember, RoyaltyStatement) con select
 *      quirúrgico (INV-20).
 *   2. El LLM recibe una jaula de instrucciones: responde solo con los datos
 *      facilitados, cita la fuente y rechaza inventar (JUR-1, AF-2).
 *   3. TIMEOUT 8 s en la llamada externa (INV-17). Sin motor configurado o
 *      ante error se declara `mode:"SIMULADO"` con los datos reales.
 *   4. ESTADO HONESTO (AF-1): `probed` / `source` / `mode` / `checkedAt`.
 *   5. Cero `any`, fondo #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';

import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import { buildAssistantReply, contextToPrompt } from '@/lib/career/assistant';
import {
  CareerSkeleton,
  EmptyInline,
  SectionCard,
  StatusBadge,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

interface AssistantMeta {
  readonly question: string | null;
}

async function AssistantSection({ meta }: { meta: AssistantMeta }) {
  const artistId = resolveOwnerArtistId();

  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Asistente</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: sin identidad de artista no
          se puede consultar ningún dato. No se simula un asistente (source=unavailable).
        </p>
      </div>
    );
  }

  const reply =
    meta.question === null ? null : await buildAssistantReply(artistId, meta.question);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">Asistente</h1>
          <p className="mt-1 text-xs text-white/40">
            Responde solo con datos reales del artista · fuente citada por cifra
          </p>
        </div>
        {reply !== null && <StatusBadge source={reply.source} />}
      </header>

      {/* Consulta al asistente. */}
      <SectionCard
        icon={<Bot size={16} />}
        title="Pregunta al manager"
        footer="El motor recibe solo los datos reales del artista y la orden de citar la fuente de cada cifra. Sin motor configurado, se muestran los datos tal cual (mode:SIMULADO), jamás una respuesta inventada."
      >
        <form method="get" action="/studio/artist/asistente" className="flex flex-wrap items-center gap-2">
          <input
            name="q"
            required
            minLength={2}
            maxLength={500}
            defaultValue={meta.question ?? ''}
            placeholder="Ej: ¿cuántas reproducciones hubo los últimos 30 días?"
            className="w-full flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/80 placeholder:text-white/30 outline-none focus:border-[#ecb613]/50"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#ecb613] px-4 py-2 text-[10px] font-black uppercase tracking-wider text-[#030305] transition hover:bg-[#f5c933]"
          >
            <Send size={12} aria-hidden="true" />
            Consultar
          </button>
        </form>
      </SectionCard>

      {reply === null ? (
        <SectionCard icon={<Sparkles size={16} />} title="Respuesta">
          <EmptyInline message="Haz una consulta para ver la respuesta construida sobre los datos reales del artista." />
        </SectionCard>
      ) : (
        <SectionCard
          icon={<Bot size={16} />}
          title="Respuesta del asistente"
          footer={
            reply.model === null
              ? `Sin motor de IA (mode:${reply.mode}) · ${reply.checkedAt.slice(0, 16).replace('T', ' ')} UTC`
              : `modelo: ${reply.model} · ${reply.checkedAt.slice(0, 16).replace('T', ' ')} UTC`
          }
        >
          <div className="space-y-4">
            {reply.source === 'unavailable' && (
              <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
                La sonda de base de datos falló: no se declaran cifras del artista.
              </div>
            )}
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-white/80">
              {reply.answer}
            </p>

            {/* Contexto real citado (cifras con su fuente). */}
            <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
              <p className="text-[9px] font-black uppercase tracking-widest text-white/40">
                Contexto real enviado (cifras con su fuente)
              </p>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-white/50">
                {contextToPrompt(reply.context)}
              </pre>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}

// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const raw = sp['q'];
  const question = typeof raw === 'string' && raw.trim().length >= 2 ? raw.trim() : null;

  return (
    <Suspense fallback={<CareerSkeleton />}>
      <AssistantSection meta={{ question }} />
    </Suspense>
  );
}
