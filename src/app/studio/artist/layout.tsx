/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SHELL DEL ESTUDIO DE ARTISTA (W53_T14)
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component por defecto (regla del bloque UI: sin 'use client' salvo
 * donde haga falta interactividad).
 *
 * Contrato:
 *   1. Identidad del artista: cookie `career_artist_id` → variable de servidor
 *      `CAREER_OWNER_ARTIST_ID` → identidad canónica del Paciente Cero
 *      `e78903` (documentada en AGENTS.md §3 / .ear_state.json). NUNCA se
 *      inventa una identidad fuera de esa cadena de resolución.
 *   2. Navegación: 100 % derivada de `src/lib/career/departments.ts` (SSOT).
 *   3. Persistencia del selector en cookie (durable) y cabecera del artista
 *      vía `getCareerHeader` (select quirúrgico, INV-20).
 *   4. Estado honesto (AF-5): si la base no responde, el shell se degrada con
 *      marca visible, jamás con un falso "conectado".
 *   5. Estética: fondo #030305, un único acento (#ecb613) por vista, cero
 *      emojis en la UI (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { LogOut, Mic2, ShieldCheck, Sparkles } from 'lucide-react';

import CareerNav, { type NavArtistOption } from './components/CareerNav';
import { getCareerHeader } from '@/lib/career/db';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

/** Identidad canónica del artista propietario del panel (Paciente Cero, AGENTS.md §3). */
const CANONICAL_PATIENT_ZERO_ID = 'e78903';

/** Resuelve el artista activo: cookie → entorno → Paciente Cero canónico. */
function resolveActiveArtistId(cookieArtistId: string | null): string {
  if (cookieArtistId !== null && cookieArtistId.trim().length > 0) return cookieArtistId;
  const owner = process.env.CAREER_OWNER_ARTIST_ID;
  if (owner !== undefined && owner.trim().length > 0) return owner.trim();
  return CANONICAL_PATIENT_ZERO_ID;
}

export default async function ArtistStudioLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const cookieArtistId = cookieStore.get('career_artist_id')?.value ?? null;
  const activeArtistId = resolveActiveArtistId(cookieArtistId);

  // Datos del shell con degradación honesta: un fallo de BD no tumba el estudio,
  // pero se declara visiblemente (AF-5), sin inventar filas.
  let artists: NavArtistOption[] = [];
  let header: Awaited<ReturnType<typeof getCareerHeader>> = null;
  let dbHealthy = true;
  try {
    const [rows, headerRow] = await Promise.all([
      prisma.artistProfile.findMany({
        select: { id: true, stageName: true, displayName: true },
        orderBy: { stageName: 'asc' },
        take: 200,
      }),
      getCareerHeader(activeArtistId),
    ]);
    artists = rows.map((row) => ({
      id: row.id,
      label: row.stageName ?? row.displayName ?? row.id,
    }));
    header = headerRow;
  } catch {
    dbHealthy = false;
  }

  const activeLabel =
    artists.find((artist) => artist.id === activeArtistId)?.label ??
    header?.displayName ??
    header?.stageName ??
    activeArtistId;

  return (
    <div className="flex h-screen overflow-hidden bg-[#030305] text-white selection:bg-[#ecb613]/30">
      {/* ── Sidebar: comandancias del Career OS ───────────────────────────── */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-white/5 bg-[#050507]">
        <div className="space-y-5 px-5 pb-4 pt-6">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-[#ecb613]/10 p-2 text-[#ecb613]">
              <Mic2 size={16} aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.35em] text-white">
                Career OS Studio
              </p>
              <p className="text-[9px] font-bold uppercase tracking-widest text-white/25">
                Panel del artista
              </p>
            </div>
          </div>

          <CareerNav artists={artists} activeArtistId={activeArtistId} />
        </div>

        {/* Bloque inferior: estado de identidad y salida. */}
        <div className="mt-auto space-y-3 border-t border-white/5 px-5 py-4">
          <div className="rounded-xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-wider text-[#ecb613]">
                <Sparkles size={11} aria-hidden="true" />
                {dbHealthy ? 'Soberanía activa' : 'Base sin respuesta'}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[8px] font-black uppercase tracking-widest ${
                  dbHealthy ? 'bg-[#ecb613]/20 text-[#ecb613]' : 'bg-red-500/15 text-red-400'
                }`}
              >
                {dbHealthy ? 'Datos en vivo' : 'Degradado'}
              </span>
            </div>
            <p className="mt-2 truncate text-[10px] font-bold text-white/50" title={activeLabel}>
              {activeLabel}
            </p>
            {!dbHealthy && (
              <p className="mt-1 text-[9px] leading-relaxed text-white/30">
                No se pudo leer la base. Los datos mostrados no son reales.
              </p>
            )}
          </div>

          <a
            href="/"
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[11px] font-black uppercase tracking-wider text-white/40 transition-colors hover:bg-white/5 hover:text-white"
          >
            <LogOut size={14} aria-hidden="true" />
            <span>Salir a Productora EAR</span>
          </a>
        </div>
      </aside>

      {/* ── Main: vista activa del departamento ───────────────────────────── */}
      <main className="relative flex flex-1 flex-col overflow-hidden">
        <div
          className="pointer-events-none absolute right-0 top-0 h-[420px] w-[420px] rounded-full bg-[#ecb613]/5 blur-[120px]"
          aria-hidden="true"
        />
        <header className="relative z-10 flex h-16 shrink-0 items-center justify-between border-b border-white/5 bg-[#030305]/70 px-8 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <h4 className="text-sm font-black uppercase tracking-tighter">Career OS</h4>
            <p className="hidden text-[9px] font-bold uppercase tracking-widest text-white/25 sm:block">
              {activeLabel}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 font-mono text-[10px] font-bold text-emerald-400 sm:flex">
              <ShieldCheck size={12} aria-hidden="true" />
              <span>Split Soberano 80/10/10</span>
            </span>
            <span className="rounded-full border border-[#ecb613]/20 bg-[#ecb613]/10 px-3 py-1.5 font-mono text-[10px] font-black uppercase tracking-widest text-[#ecb613]">
              Modo Soberano
            </span>
          </div>
        </header>

        <div className="relative z-10 flex-1 overflow-y-auto p-8">{children}</div>
      </main>
    </div>
  );
}
