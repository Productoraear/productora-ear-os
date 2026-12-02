/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · RBAC DEL EQUIPO (W53_T28 · Equipo y permisos por rol)
 * ════════════════════════════════════════════════════════════════════════════
 * Núcleo puro (sin I/O) de la matriz de permisos del estudio. Reglas:
 *
 *   1. ROLES = espejo del enum Prisma `CareerTeamRole` (ARTIST | MANAGER |
 *      LABEL | BOOKER | PR | LEGAL | ACCOUNTANT). Prohibido inventar roles.
 *   2. DEPARTAMENTOS = los verticales reales del Career OS (analítica,
 *      catálogo, distribución, social, giras, finanzas, legal, marketing,
 *      merch, equipo). Cada uno mapea a una ruta de `studio/artist`.
 *   3. CAPABILITIES: `VIEW` (lectura) y `MANAGE` (mutación). MANAGE implica
 *      VIEW. La matriz es fail-closed: un rol sin entrada NO tiene acceso
 *      (SEC-1 default-deny, SEC-2 autorización server-side).
 *   4. INVITACIONES: no existe tabla dedicada en el schema; una invitación se
 *      modela como `TeamMember` con `isActive:false` (pendiente de activación).
 *      Se declara en la UI, no se finge un envío real (AF-2).
 *   5. CERO `any`, tipado derivado de Zod (SEC-4). Seguro para Server
 *      Components y para el guard de las rutas API del dominio career.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';

// ── Roles (espejo del enum Prisma CareerTeamRole) ─────────────────────────────

export const CAREER_TEAM_ROLES = [
  'ARTIST',
  'MANAGER',
  'LABEL',
  'BOOKER',
  'PR',
  'LEGAL',
  'ACCOUNTANT',
] as const;

export type CareerTeamRole = (typeof CAREER_TEAM_ROLES)[number];

export const careerTeamRoleSchema = z.enum(CAREER_TEAM_ROLES);

export function isCareerTeamRole(value: string): value is CareerTeamRole {
  return (CAREER_TEAM_ROLES as readonly string[]).includes(value);
}

export const CAREER_TEAM_ROLE_LABELS: Readonly<Record<CareerTeamRole, string>> = {
  ARTIST: 'Artista',
  MANAGER: 'Manager',
  LABEL: 'Sello',
  BOOKER: 'Booker',
  PR: 'Prensa y marketing',
  LEGAL: 'Legal',
  ACCOUNTANT: 'Contabilidad',
};

export const CAREER_TEAM_ROLE_TONE: Readonly<Record<CareerTeamRole, string>> = {
  ARTIST: 'border-[#ecb613]/30 bg-[#ecb613]/10 text-[#ecb613]',
  MANAGER: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
  LABEL: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  BOOKER: 'border-violet-400/30 bg-violet-400/10 text-violet-300',
  PR: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  LEGAL: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  ACCOUNTANT: 'border-teal-400/30 bg-teal-400/10 text-teal-300',
};

// ── Departamentos del Career OS (verticales reales) ───────────────────────────

export const CAREER_DEPARTMENTS = [
  'ANALYTICS',
  'CATALOG',
  'DISTRIBUTION',
  'SOCIAL',
  'GIGS',
  'FINANCE',
  'LEGAL',
  'MARKETING',
  'MERCH',
  'TEAM',
] as const;

export type CareerDepartment = (typeof CAREER_DEPARTMENTS)[number];

export const CAREER_DEPARTMENT_LABELS: Readonly<Record<CareerDepartment, string>> = {
  ANALYTICS: 'Analítica',
  CATALOG: 'Catálogo',
  DISTRIBUTION: 'Distribución',
  SOCIAL: 'Social',
  GIGS: 'Giras',
  FINANCE: 'Finanzas',
  LEGAL: 'Legal',
  MARKETING: 'Marketing',
  MERCH: 'Merch',
  TEAM: 'Equipo',
};

// ── Capabilities (fail-closed) ────────────────────────────────────────────────

export const CAREER_CAPABILITIES = ['VIEW', 'MANAGE'] as const;

export type CareerCapability = (typeof CAREER_CAPABILITIES)[number];

export const careerCapabilitySchema = z.enum(CAREER_CAPABILITIES);

/** MANAGE implica VIEW: si un rol gestiona un departamento, también lo lee. */
const withView = (capabilities: readonly CareerCapability[]): readonly CareerCapability[] => {
  if (capabilities.includes('MANAGE') && !capabilities.includes('VIEW')) {
    return ['VIEW', ...capabilities];
  }
  return capabilities;
};

/**
 * Matriz canónica rol × departamento. Cero entradas = cero acceso (SEC-1).
 * Cada lista se normaliza con `withView` para que MANAGE implique VIEW de
 * forma declarativa, no por convención no escrita.
 */
const PERMISSION_MATRIX = {
  ARTIST: {
    ANALYTICS: ['MANAGE'],
    CATALOG: ['MANAGE'],
    DISTRIBUTION: ['MANAGE'],
    SOCIAL: ['MANAGE'],
    GIGS: ['MANAGE'],
    FINANCE: ['MANAGE'],
    LEGAL: ['MANAGE'],
    MARKETING: ['MANAGE'],
    MERCH: ['MANAGE'],
    TEAM: ['MANAGE'],
  },
  MANAGER: {
    ANALYTICS: ['MANAGE'],
    CATALOG: ['MANAGE'],
    DISTRIBUTION: ['MANAGE'],
    SOCIAL: ['MANAGE'],
    GIGS: ['MANAGE'],
    FINANCE: ['MANAGE'],
    LEGAL: ['VIEW'],
    MARKETING: ['MANAGE'],
    MERCH: ['MANAGE'],
    TEAM: ['MANAGE'],
  },
  LABEL: {
    ANALYTICS: ['VIEW'],
    CATALOG: ['MANAGE'],
    DISTRIBUTION: ['MANAGE'],
    SOCIAL: ['VIEW'],
    GIGS: ['VIEW'],
    FINANCE: ['VIEW'],
    LEGAL: ['VIEW'],
    MARKETING: ['VIEW'],
    MERCH: ['VIEW'],
    TEAM: [],
  },
  BOOKER: {
    ANALYTICS: ['VIEW'],
    CATALOG: ['VIEW'],
    DISTRIBUTION: [],
    SOCIAL: ['VIEW'],
    GIGS: ['MANAGE'],
    FINANCE: ['VIEW'],
    LEGAL: [],
    MARKETING: ['VIEW'],
    MERCH: [],
    TEAM: [],
  },
  PR: {
    ANALYTICS: ['VIEW'],
    CATALOG: ['VIEW'],
    DISTRIBUTION: [],
    SOCIAL: ['MANAGE'],
    GIGS: ['VIEW'],
    FINANCE: [],
    LEGAL: [],
    MARKETING: ['MANAGE'],
    MERCH: ['VIEW'],
    TEAM: [],
  },
  LEGAL: {
    ANALYTICS: [],
    CATALOG: ['VIEW'],
    DISTRIBUTION: ['VIEW'],
    SOCIAL: [],
    GIGS: ['VIEW'],
    FINANCE: ['VIEW'],
    LEGAL: ['MANAGE'],
    MARKETING: [],
    MERCH: [],
    TEAM: [],
  },
  ACCOUNTANT: {
    ANALYTICS: ['VIEW'],
    CATALOG: [],
    DISTRIBUTION: ['VIEW'],
    SOCIAL: [],
    GIGS: ['VIEW'],
    FINANCE: ['MANAGE'],
    LEGAL: ['VIEW'],
    MARKETING: [],
    MERCH: ['VIEW'],
    TEAM: [],
  },
} as const satisfies Record<CareerTeamRole, Record<CareerDepartment, readonly CareerCapability[]>>;

export type PermissionMatrix = Readonly<
  Record<CareerTeamRole, Readonly<Record<CareerDepartment, readonly CareerCapability[]>>>
>;

/** Matriz normalizada (MANAGE → incluye VIEW) lista para render y guard. */
export const PERMISSIONS: PermissionMatrix = Object.fromEntries(
  Object.entries(PERMISSION_MATRIX).map(([role, departments]) => [
    role,
    Object.fromEntries(
      Object.entries(departments).map(([department, caps]) => [
        department,
        withView(caps),
      ]),
    ),
  ]),
) as PermissionMatrix;


/**
 * Guard fail-closed: ¿el rol puede `capability` sobre `department`?
 * Cualquier clave desconocida (rol, departamento o capability) responde false.
 */
export function canAccess(
  role: CareerTeamRole,
  department: CareerDepartment,
  capability: CareerCapability,
): boolean {
  const byDepartment = PERMISSIONS[role];
  if (byDepartment === undefined) return false;
  const caps = byDepartment[department];
  if (caps === undefined) return false;
  return caps.includes(capability);
}

/** Evaluación para guards de servidor: OK o código FORBIDDEN (SEC-1). */
export function evaluateCapability(
  role: CareerTeamRole,
  department: CareerDepartment,
  capability: CareerCapability,
): 'OK' | 'FORBIDDEN' {
  return canAccess(role, department, capability) ? 'OK' : 'FORBIDDEN';
}

// ── Boundaries Zod de las mutaciones de equipo (SEC-4, fail-closed) ───────────

export const teamMemberCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    role: careerTeamRoleSchema,
    email: z.string().trim().email().max(254).optional(),
    phone: z.string().trim().max(40).optional(),
    company: z.string().trim().max(120).optional(),
    /** Comisión en puntos base (2 000 = 20,00 %). 0 = sin comisión declarada. */
    commissionBp: z.number().int().min(0).max(10_000).optional(),
    /** true = alta directa activa · false = invitación pendiente de activación. */
    isActive: z.boolean().optional(),
  })
  .strict();

export type TeamMemberCreateInput = z.infer<typeof teamMemberCreateSchema>;

export const teamMemberToggleSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
  })
  .strict();

export type TeamMemberToggleInput = z.infer<typeof teamMemberToggleSchema>;

export const teamMemberRoleUpdateSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    role: careerTeamRoleSchema,
  })
  .strict();

export type TeamMemberRoleUpdateInput = z.infer<typeof teamMemberRoleUpdateSchema>;

// ── Resumen del equipo (agregación pura sobre filas reales) ───────────────────

export interface TeamSummary {
  readonly total: number;
  readonly active: number;
  /** Invitaciones pendientes = miembros con isActive:false. */
  readonly pendingInvites: number;
  readonly roles: Readonly<Record<CareerTeamRole, number>>;
  /** Suma de comisiones declaradas en puntos base (visión agregada). */
  readonly commissionTotalBp: number;
  /** Miembros con comisión declarada. */
  readonly commissionDeclaredCount: number;
}

const EMPTY_ROLE_COUNTS: Readonly<Record<CareerTeamRole, number>> = {
  ARTIST: 0,
  MANAGER: 0,
  LABEL: 0,
  BOOKER: 0,
  PR: 0,
  LEGAL: 0,
  ACCOUNTANT: 0,
};

/**
 * Agrega filas reales de `TeamMember`. Un rol fuera del enum se ignora (AF-5):
 * no se reasigna a otro rol para maquillar el recuento.
 */
export function summarizeTeam(
  rows: readonly { readonly role: string; readonly isActive: boolean; readonly commissionBp: number | null }[],
): TeamSummary {
  const roles: Record<CareerTeamRole, number> = { ...EMPTY_ROLE_COUNTS };
  let total = 0;
  let active = 0;
  let pendingInvites = 0;
  let commissionTotalBp = 0;
  let commissionDeclaredCount = 0;

  for (const row of rows) {
    total += 1;
    if (row.isActive) active += 1;
    else pendingInvites += 1;
    if (row.commissionBp !== null && row.commissionBp > 0) {
      commissionTotalBp += row.commissionBp;
      commissionDeclaredCount += 1;
    }
    if (isCareerTeamRole(row.role)) {
      roles[row.role] += 1;
    }
  }

  return {
    total,
    active,
    pendingInvites,
    roles,
    commissionTotalBp,
    commissionDeclaredCount,
  };
}

