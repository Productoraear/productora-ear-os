/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · ONBOARDING EN 5 PASOS (W53_T32) · Server Component, skeletons
 * ════════════════════════════════════════════════════════════════════════════
 * Viaje Descubrir → Reservar → Studio. El progreso NO se finge: cada paso se
 * deriva de filas REALES y durables ya existentes del artista (INV-20):
 *
 *   1. Perfil      → `artistProfile` con stageName/displayName declarados.
 *   2. Conectar    → `PlatformConnection` (>0 filas).
 *   3. Catálogo    → `Release` (>0 filas).
 *   4. Equipo      → `TeamMember` (>0 filas).
 *   5. Analítica   → `MetricSnapshot` (>0 filas).
 *
 * ESTADO HONESTO (AF-1): `probed` / `source` / `mode` / `checkedAt`. La sonda
 * de BD falla → `source:"unavailable"`, jamás verde por defecto (AF-5). El
 * progreso persiste de forma durable porque vive en las tablas canónicas; no
 * se añade ninguna tabla ni migración (degradación declarada).
 *
 * Cero `any`, fondo #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Circle,
  FolderOpen,
  Plug,
  Rocket,
  UserRound,
  Users,
} from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  Card,
  CareerSkeleton,
  KpiHint,
  KpiLabel,
  KpiValue,
  SectionCard,
  StatusBadge,
  type SourceState,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

// ── Tipos del payload ────────────────────────────────────────────────────────

export type OnboardingStepId = 'perfil' | 'conexiones' | 'catalogo' | 'equipo' | 'analitica';

interface OnboardingStepView {
  readonly id: OnboardingStepId;
  readonly label: string;
  readonly description: string;
  readonly href: string;
  readonly done: boolean;
  readonly detail: string;
}

interface OnboardingPayload {
  readonly probed: boolean;
  readonly source: SourceState;
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly steps: readonly OnboardingStepView[];
  readonly doneCount: number;
  readonly totalCount: number;
}

const STEP_DEFS: readonly {
  readonly id: OnboardingStepId;
  readonly label: string;
  readonly description: string;
  readonly href: string;
}[] = [
  {
    id: 'perfil',
    label: 'Perfil',
    description: 'Declara tu identidad pública (nombre artístico y biografía).',
    href: '/studio/artist',
  },
  {
    id: 'conexiones',
    label: 'Conectar redes',
    description: 'Conecta tus plataformas (Spotify, YouTube, Instagram, ticketing).',
    href: '/studio/artist/conexiones',
  },
  {
    id: 'catalogo',
    label: 'Importar catálogo',
    description: 'Da de alta releases, tracks y códigos ISRC/UPC.',
    href: '/studio/artist/catalogo',
  },
  {
    id: 'equipo',
    label: 'Equipo',
    description: 'Invita a manager, booker, prensa o contabilidad.',
    href: '/studio/artist/equipo',
  },
  {
    id: 'analitica',
    label: 'Primera analítica',
    description: 'Recibe métricas de 30 días (MetricSnapshot) en el panel.',
    href: '/studio/artist/analitica',
  },
];

/**
 * Construye el estado de cada paso a partir de filas REALES. Cero `any` y
 * select quirúrgico: solo se cuentan las filas del artista dueño.
 */
async function buildPayload(artistId: string): Promise<OnboardingPayload> {
  const now = new Date();
  let probed = true;
  let profileDone = false;
  let connections = 0;
  let releases = 0;
  let teamMembers = 0;
  let snapshots = 0;

  try {
    const [profile, connectionCount, releaseCount, teamCount, snapshotCount] =
      await prisma.$transaction([
        prisma.artistProfile.findUnique({
          where: { id: artistId },
          select: { stageName: true, displayName: true },
        }),
        prisma.platformConnection.count({ where: { artistId } }),
        prisma.release.count({ where: { artistId } }),
        prisma.teamMember.count({ where: { artistId } }),
        prisma.metricSnapshot.count({ where: { artistId } }),
      ]);
    profileDone =
      profile !== null &&
      ((profile.stageName ?? '').trim().length > 0 ||
        (profile.displayName ?? '').trim().length > 0);
    connections = connectionCount;
    releases = releaseCount;
    teamMembers = teamCount;
    snapshots = snapshotCount;
  } catch {
    probed = false;
  }

  const counters: Readonly<Record<OnboardingStepId, number>> = {
    perfil: profileDone ? 1 : 0,
    conexiones: connections,
    catalogo: releases,
    equipo: teamMembers,
    analitica: snapshots,
  };

  const steps: OnboardingStepView[] = STEP_DEFS.map((step) => ({
    ...step,
    done: counters[step.id] > 0,
    detail:
      step.id === 'perfil'
        ? profileDone
          ? 'Identidad pública declarada'
          : 'Sin nombre artístico ni biografía'
        : `${counters[step.id]} fila(s) real(es)`,
  }));

  const doneCount = steps.filter((step) => step.done).length;
  const source: SourceState = probed ? (doneCount > 0 ? 'live' : 'demo') : 'unavailable';

  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    steps,
    doneCount,
    totalCount: steps.length,
  };
}

// ── Vista ─────────────────────────────────────────────────────────────────────

async function OnboardingSection() {
  const artistId = resolveOwnerArtistId();

  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Onboarding</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: sin identidad de artista no
          se declara ningún paso. No se simula un viaje de onboarding
          (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const percent = Math.round((payload.doneCount / payload.totalCount) * 100);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">Onboarding</h1>
          <p className="mt-1 text-xs text-white/40">
            Descubrir → Reservar → Studio · {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin pasos completados todavía: el progreso se deriva de filas reales,
          no se marca nada por defecto (source=demo).
        </div>
      )}

      {/* Progreso global (transición continua, geometría fija). */}
      <Card icon={<Rocket size={18} />}>
        <KpiLabel>Progreso del estudio</KpiLabel>
        <KpiValue>
          {payload.probed ? `${payload.doneCount}/${payload.totalCount}` : '—'}
        </KpiValue>
        <KpiHint>pasos completados sobre filas reales durables</KpiHint>
        {payload.probed && (
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/[0.04]">
            <div
              className="h-full rounded-full bg-[#ecb613]/70 transition-all duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
        )}
      </Card>


      {/* Lista de pasos. */}
      <SectionCard
        icon={<UserRound size={16} />}
        title={`Viaje en ${payload.totalCount} pasos`}
        footer="El estado de cada paso proviene de las tablas canónicas (artistProfile, PlatformConnection, Release, TeamMember, MetricSnapshot). Sin filas reales no hay paso completado (AF-5)."
      >
        {!payload.probed ? (
          <p className="text-xs leading-relaxed text-white/35">
            La sonda de base de datos falló: no se declara el estado del viaje.
          </p>
        ) : (
          <ol className="space-y-3">
            {payload.steps.map((step, index) => (
              <li key={step.id}>
                <a
                  href={step.href}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-4 transition hover:border-[#ecb613]/30"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/5 text-[10px] font-black text-white/40">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-xs font-black uppercase tracking-wider">
                        {step.label}
                      </h3>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-white/40">
                        {step.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[9px] font-mono text-white/35">{step.detail}</span>
                    {step.done ? (
                      <CheckCircle2 size={16} className="text-emerald-400" aria-label="Completado" />
                    ) : (
                      <Circle size={16} className="text-white/20" aria-label="Pendiente" />
                    )}
                  </div>
                </a>
              </li>
            ))}
          </ol>
        )}
      </SectionCard>

      {/* Iconos de departamento (cero emojis, INV-21). */}
      <div className="flex flex-wrap items-center gap-3 text-[#ecb613]/60">
        <UserRound size={16} aria-hidden="true" />
        <Plug size={16} aria-hidden="true" />
        <FolderOpen size={16} aria-hidden="true" />
        <Users size={16} aria-hidden="true" />
        <BarChart3 size={16} aria-hidden="true" />
      </div>
    </div>
  );
}

// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default async function OnboardingPage() {
  return (
    <Suspense fallback={<CareerSkeleton />}>
      <OnboardingSection />
    </Suspense>
  );
}

