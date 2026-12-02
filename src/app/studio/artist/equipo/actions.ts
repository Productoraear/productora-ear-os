/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SERVER ACTIONS DEL DEPARTAMENTO EQUIPO (W53_T28)
 * ════════════════════════════════════════════════════════════════════════════
 * Capa fina "use server" que ata la UI a las filas reales de `TeamMember`.
 *
 * Contrato:
 *   1. La identidad del artista NO viene del cliente: se resuelve en servidor
 *      con `CAREER_OWNER_ARTIST_ID` (SEC-3, SEC-4). Sin variable → aborta.
 *   2. Toda mutación pasa por el boundary Zod fail-closed de
 *      `src/lib/career/rbac.ts` (SEC-4): role e ids se validan, jamás en el
 *      cliente.
 *   3. Verificación de pertenencia (owner check) ANTES de escribir: una fila
 *      de otro artista responde FORBIDDEN, no se toca (SEC-1 default-deny).
 *   4. Invitación = `TeamMember` con `isActive:false` (pendiente de
 *      activación). No se finge un envío real de email (AF-2).
 *   5. Éxito → `revalidatePath`. Error → `redirect` con el código en query
 *      (AF-1: nunca un verde por defecto). FormData acotado, 0 `any`.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import { prisma } from '@/lib/prisma';
import {
  teamMemberCreateSchema,
  teamMemberRoleUpdateSchema,
  teamMemberToggleSchema,
} from '@/lib/career/rbac';

const TEAM_PATH = '/studio/artist/equipo';

/** Devuelve el id del artista dueño o aborta si no está configurado. */
function requireArtistId(): string {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    throw new Error(
      'CAREER_OWNER_ARTIST_ID no está configurada en el servidor. No se autoriza la mutación.',
    );
  }
  return artistId;
}

/** Lee un campo de FormData acotado: ausente o vacío → undefined (0 `any`). */
function field(formData: FormData, name: string): string | undefined {
  const raw = formData.get(name);
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function redirectWithError(code: string): never {
  redirect(`${TEAM_PATH}?error=${encodeURIComponent(code)}`);
}

/** Comisión en puntos base desde FormData; no numérica → undefined. */
function commissionFrom(formData: FormData): number | undefined {
  const raw = field(formData, 'commissionBp');
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Alta de un miembro del equipo (o invitación si `mode=invite`). La pertenencia
 * se resuelve en servidor y el payload se valida con Zod antes de escribir.
 */
export async function createTeamMemberAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const name = field(formData, 'name');
  const role = field(formData, 'role');
  const email = field(formData, 'email');
  const phone = field(formData, 'phone');
  const company = field(formData, 'company');
  const mode = field(formData, 'mode');

  if (name === undefined || role === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }

  const parsed = teamMemberCreateSchema.safeParse({
    name,
    role,
    email,
    phone,
    company,
    commissionBp: commissionFrom(formData),
    isActive: mode === 'direct',
  });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? 'PAYLOAD_INVALID');
    return;
  }
  const input = parsed.data;

  try {
    await prisma.teamMember.create({
      data: {
        artistId,
        name: input.name,
        role: input.role,
        email: input.email,
        phone: input.phone,
        company: input.company,
        commissionBp: input.commissionBp,
        isActive: input.isActive ?? false,
      },
      select: { id: true },
    });
  } catch {
    redirectWithError('DB_ERROR');
    return;
  }

  revalidatePath(TEAM_PATH);
}

/**
 * Activa/desactiva un miembro (invitación → activa, o baja). La fila debe
 * pertenecer al artista dueño (SEC-1) o responde FORBIDDEN.
 */
export async function toggleTeamMemberAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const id = field(formData, 'id');
  if (id === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }

  const parsed = teamMemberToggleSchema.safeParse({ id });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? 'PAYLOAD_INVALID');
    return;
  }
  const input = parsed.data;

  let owned: { readonly artistId: string; readonly isActive: boolean } | null = null;
  try {
    owned = await prisma.teamMember.findUnique({
      where: { id: input.id },
      select: { artistId: true, isActive: true },
    });
  } catch {
    redirectWithError('DB_ERROR');
    return;
  }
  if (owned === null) {
    redirectWithError('NOT_FOUND');
    return;
  }
  if (owned.artistId !== artistId) {
    redirectWithError('FORBIDDEN');
    return;
  }

  try {
    await prisma.teamMember.update({
      where: { id: input.id },
      data: { isActive: !owned.isActive },
      select: { id: true },
    });
  } catch {
    redirectWithError('DB_ERROR');
    return;
  }

  revalidatePath(TEAM_PATH);
}

/**
 * Cambio de rol de un miembro. El rol se valida contra el enum canónico y la
 * fila debe pertenecer al artista dueño.
 */
export async function updateTeamMemberRoleAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const id = field(formData, 'id');
  const role = field(formData, 'role');
  if (id === undefined || role === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }

  const parsed = teamMemberRoleUpdateSchema.safeParse({ id, role });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? 'PAYLOAD_INVALID');
    return;
  }
  const input = parsed.data;

  let owned: { readonly artistId: string } | null = null;
  try {
    owned = await prisma.teamMember.findUnique({
      where: { id: input.id },
      select: { artistId: true },
    });
  } catch {
    redirectWithError('DB_ERROR');
    return;
  }
  if (owned === null) {
    redirectWithError('NOT_FOUND');
    return;
  }
  if (owned.artistId !== artistId) {
    redirectWithError('FORBIDDEN');
    return;
  }

  try {
    await prisma.teamMember.update({
      where: { id: input.id },
      data: { role: input.role },
      select: { id: true },
    });
  } catch {
    redirectWithError('DB_ERROR');
    return;
  }

  revalidatePath(TEAM_PATH);
}

