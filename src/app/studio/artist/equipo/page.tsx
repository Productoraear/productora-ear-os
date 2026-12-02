/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · EQUIPO Y PERMISOS POR ROL (W53_T28) · Server Component, skeletons
 * ════════════════════════════════════════════════════════════════════════════
 * Gestor del equipo sobre las filas REALES de `TeamMember` (INV-20):
 *
 *   1. ESTADO HONESTO (AF-1): `probed` / `source` / `mode` / `checkedAt`. La
 *      sonda de BD falla → `source:"unavailable"`, jamás verde por defecto.
 *   2. MATRIZ DE PERMISOS: render de la matriz canónica rol × departamento
 *      de `src/lib/career/rbac.ts` (fail-closed, SEC-1). No se edita aquí.
 *   3. INVITACIONES: una invitación es un `TeamMember` con `isActive:false`
 *      (pendiente de activación). No se finge un envío real (AF-2).
 *   4. MUTACIONES: pasan por `actions.ts` (owner check + Zod fail-closed).
 *   5. Cero `any`, fondo #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import {
  Briefcase,
  KeyRound,
  ShieldCheck,
  UserPlus,
  Users,
  UserRound,
} from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  CAREER_CAPABILITIES,
  CAREER_DEPARTMENT_LABELS,
  CAREER_DEPARTMENTS,
  CAREER_TEAM_ROLE_LABELS,
  CAREER_TEAM_ROLE_TONE,
  CAREER_TEAM_ROLES,
  PERMISSIONS,
  isCareerTeamRole,
  summarizeTeam,
  type CareerCapability,
  type CareerTeamRole,
  type TeamSummary,
} from '@/lib/career/rbac';
import { createTeamMemberAction, toggleTeamMemberAction, updateTeamMemberRoleAction } from './actions';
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

/** Fila de miembro lista para la vista (select quirúrgico, INV-20). */
interface TeamMemberRowView {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly company: string | null;
  readonly role: string;
  readonly commissionBp: number | null;
  readonly isActive: boolean;
  readonly createdAt: string;
}

interface TeamPayload {
  readonly probed: boolean;
  readonly source: SourceState;
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly rows: readonly TeamMemberRowView[];
  readonly summary: TeamSummary;
}

async function buildPayload(artistId: string): Promise<TeamPayload> {
  const now = new Date();
  let probed = true;
  let rows: TeamMemberRowView[] = [];
  try {
    const found = await prisma.teamMember.findMany({
      where: { artistId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        company: true,
        role: true,
        commissionBp: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      take: 200,
    });
    rows = found.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      company: row.company,
      role: row.role,
      commissionBp: row.commissionBp,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch {
    probed = false;
  }
  const source: SourceState = probed ? (rows.length > 0 ? 'live' : 'demo') : 'unavailable';
  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    rows,
    summary: summarizeTeam(rows),
  };
}

/** Feedback de una acción (query params error/notice, patrón del panel). */
interface PageMeta {
  readonly error?: string;
  readonly notice?: string;
}

/** Celda de la matriz: punto visible por capability. */
function CapabilityDot({ capability }: { capability: CareerCapability }) {
  return (
    <span
      aria-label={capability}
      className={`inline-block h-2 w-2 rounded-full ${
        capability === 'MANAGE' ? 'bg-[#ecb613]' : 'bg-emerald-400/70'
      }`}
    />
  );
}

async function TeamSection({ meta }: { meta: PageMeta }) {
  const artistId = resolveOwnerArtistId();

  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Equipo</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: sin identidad de artista no
          se declara ningún miembro del equipo. No se simula plantilla
          (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const disabled = !payload.probed;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">Equipo</h1>
          <p className="mt-1 text-xs text-white/40">
            Permisos por rol · {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {meta.error !== undefined && (
        <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          No se pudo completar la operación (código{' '}
          <span className="font-mono">{meta.error}</span>): revisa el payload y
          reinténtalo. No se declara un éxito (AF-1).
        </div>
      )}

      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin miembros declarados: el gestor de equipo no fabrica filas
          (source=demo). Da de alta a la primera persona con el formulario inferior.
        </div>
      )}

      {/* KPIs de la plantilla real. */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card icon={<Users size={18} />}>
          <KpiLabel>Miembros</KpiLabel>
          <KpiValue>{disabled ? '—' : String(payload.summary.total)}</KpiValue>
          <KpiHint>filas reales de TeamMember</KpiHint>
        </Card>
        <Card icon={<UserRound size={18} />}>
          <KpiLabel>Activos</KpiLabel>
          <KpiValue>{disabled ? '—' : String(payload.summary.active)}</KpiValue>
          <KpiHint>con acceso habilitado</KpiHint>
        </Card>
        <Card icon={<ShieldCheck size={18} />}>
          <KpiLabel>Invitaciones</KpiLabel>
          <KpiValue>{disabled ? '—' : String(payload.summary.pendingInvites)}</KpiValue>
          <KpiHint>pendientes de activación</KpiHint>
        </Card>
        <Card icon={<Briefcase size={18} />}>
          <KpiLabel>Comisiones</KpiLabel>
          <KpiValue>{disabled ? '—' : `${(payload.summary.commissionTotalBp / 100).toFixed(2)} %`}</KpiValue>
          <KpiHint>
            {payload.summary.commissionDeclaredCount} declarada(s) en bps
          </KpiHint>
        </Card>
      </div>

      {/* Matriz canónica de permisos (fail-closed, SEC-1). */}
      <SectionCard
        icon={<KeyRound size={16} />}
        title="Matriz de permisos por rol"
        footer="MANAGE implica VIEW. Cero entrada = cero acceso (fail-closed). La matriz vive en src/lib/career/rbac.ts y es la misma que usan los guards de servidor."
      >
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-white/10">
                <th className="px-3 py-2 text-[9px] font-black uppercase tracking-widest text-white/40">
                  Rol
                </th>
                {CAREER_DEPARTMENTS.map((department) => (
                  <th
                    key={department}
                    className="px-2 py-2 text-center text-[8px] font-black uppercase tracking-widest text-white/40"
                  >
                    {CAREER_DEPARTMENT_LABELS[department]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CAREER_TEAM_ROLES.map((role) => (
                <tr key={role} className="border-b border-white/5">
                  <td
                    className={`whitespace-nowrap px-3 py-2 text-[10px] font-black uppercase tracking-wider ${CAREER_TEAM_ROLE_TONE[role]}`}
                  >
                    {CAREER_TEAM_ROLE_LABELS[role]}
                  </td>
                  {CAREER_DEPARTMENTS.map((department) => {
                    const caps = PERMISSIONS[role][department];
                    return (
                      <td key={department} className="px-2 py-2 text-center">
                        {caps.length === 0 ? (
                          <span className="text-[9px] text-white/20">—</span>
                        ) : (
                          <span className="inline-flex items-center justify-center gap-1">
                            {CAREER_CAPABILITIES.filter((cap) => caps.includes(cap)).map((cap) => (
                              <CapabilityDot key={cap} capability={cap} />
                            ))}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>


      {/* Alta e invitación. */}
      <SectionCard
        icon={<UserPlus size={16} />}
        title="Alta o invitación"
        footer="Una invitación se modela como miembro inactivo (pendiente de activación). Sin pasarela de email real no se envía nada: se declara en el panel (AF-2)."
      >
        <form action={createTeamMemberAction} className="grid gap-3 md:grid-cols-2">
          <input type="hidden" name="mode" value="direct" />
          <label className="block">
            <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-white/40">
              Nombre *
            </span>
            <input
              name="name"
              required
              maxLength={120}
              placeholder="Nombre y apellidos"
              className={FIELD_CLASS}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-white/40">
              Rol *
            </span>
            <select name="role" required className={FIELD_CLASS} defaultValue="MANAGER">
              {CAREER_TEAM_ROLES.map((role) => (
                <option key={role} value={role} className="bg-[#0a0a0f]">
                  {CAREER_TEAM_ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-white/40">
              Email
            </span>
            <input
              name="email"
              type="email"
              maxLength={254}
              placeholder="persona@estudio.com"
              className={FIELD_CLASS}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-white/40">
              Teléfono
            </span>
            <input
              name="phone"
              maxLength={40}
              placeholder="+34 600 000 000"
              className={FIELD_CLASS}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-white/40">
              Empresa
            </span>
            <input
              name="company"
              maxLength={120}
              placeholder="Sello / oficina"
              className={FIELD_CLASS}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-white/40">
              Comisión (bps)
            </span>
            <input
              name="commissionBp"
              type="number"
              min={0}
              max={10000}
              step={1}
              placeholder="2000 = 20,00 %"
              className={FIELD_CLASS}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2 md:col-span-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ecb613] px-4 py-2 text-[10px] font-black uppercase tracking-wider text-[#030305] transition hover:bg-[#f5c933]"
            >
              <UserPlus size={12} aria-hidden="true" />
              Añadir al equipo
            </button>
          </div>
        </form>
      </SectionCard>


      {/* Plantilla real de miembros. */}
      <SectionCard
        icon={<Users size={16} />}
        title={`Miembros declarados (${payload.rows.length})`}
        footer="Las acciones de activar, invitar y cambiar rol se validan en servidor (owner check + Zod fail-closed)."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declara la plantilla." />
        ) : payload.rows.length === 0 ? (
          <EmptyInline message="Sin miembros declarados para este artista." />
        ) : (
          <div className="space-y-4">
            {payload.rows.map((row) => (
              <article key={row.id} className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="truncate text-sm font-black uppercase tracking-tight">
                        {row.name}
                      </h4>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${
                          isCareerTeamRole(row.role)
                            ? CAREER_TEAM_ROLE_TONE[row.role as CareerTeamRole]
                            : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                        }`}
                      >
                        {isCareerTeamRole(row.role)
                          ? CAREER_TEAM_ROLE_LABELS[row.role as CareerTeamRole]
                          : row.role}
                      </span>
                      {!row.isActive && (
                        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest text-white/50">
                          invitación
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[10px] text-white/40">
                      {row.company ?? 'Sin empresa'}
                      {row.email !== null && row.email.length > 0 ? ` · ${row.email}` : ''}
                      {row.phone !== null && row.phone.length > 0 ? ` · ${row.phone}` : ''}
                    </p>
                  </div>
                  <span className="text-[9px] text-white/30">
                    desde {formatDateOnly(row.createdAt)}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[10px] text-white/40">
                  <span>
                    Comisión:{' '}
                    {row.commissionBp === null || row.commissionBp === 0
                      ? 'sin declarar'
                      : `${(row.commissionBp / 100).toFixed(2)} %`}
                  </span>
                  <span className={row.isActive ? 'text-emerald-400/80' : 'text-amber-400/80'}>
                    {row.isActive ? 'acceso activo' : 'pendiente de activación'}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <form action={updateTeamMemberRoleAction} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={row.id} />
                    <select
                      name="role"
                      aria-label={`Rol de ${row.name}`}
                      className="w-auto rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[10px] font-bold text-white/80 outline-none focus:border-[#ecb613]/50"
                      defaultValue={isCareerTeamRole(row.role) ? row.role : 'MANAGER'}
                    >
                      {CAREER_TEAM_ROLES.map((role) => (
                        <option key={role} value={role} className="bg-[#0a0a0f]">
                          {CAREER_TEAM_ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white/70 transition hover:border-[#ecb613]/40 hover:text-[#ecb613]"
                    >
                      <KeyRound size={11} aria-hidden="true" />
                      Cambiar rol
                    </button>
                  </form>
                  <form action={toggleTeamMemberAction}>
                    <input type="hidden" name="id" value={row.id} />
                    <button
                      type="submit"
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[10px] font-black uppercase tracking-wider transition ${
                        row.isActive
                          ? 'border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20'
                          : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                      }`}
                    >
                      <ShieldCheck size={11} aria-hidden="true" />
                      {row.isActive ? 'Desactivar' : 'Activar'}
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


// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const read = (key: string): string | undefined => {
    const value = sp[key];
    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const meta: PageMeta = { error: read('error'), notice: read('notice') };

  return (
    <Suspense fallback={<CareerSkeleton />}>
      <TeamSection meta={meta} />
    </Suspense>
  );
}

