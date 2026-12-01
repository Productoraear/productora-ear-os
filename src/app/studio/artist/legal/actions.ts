/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SERVER ACTIONS DEL DEPARTAMENTO LEGAL (W53_T22)
 * ════════════════════════════════════════════════════════════════════════════
 * Capa fina "use server" que ata la UI a las filas reales de `Contract`.
 *
 * Contrato:
 *   1. La identidad del artista NO viene del cliente: se resuelve en servidor
 *      con `CAREER_OWNER_ARTIST_ID` (SEC-3, SEC-4). Sin variable → aborta.
 *   2. Toda mutación pasa por el mismo boundary Zod fail-closed de
 *      `src/lib/career/contracts.ts` (SEC-4): la transición de estado se
 *      valida contra la máquina de estados canónica, jamás en el cliente.
 *   3. Verificación de pertenencia (owner check) ANTES de escribir: una fila
 *      de otro artista responde FORBIDDEN, no se toca (SEC-1 default-deny).
 *   4. Éxito → `revalidatePath`. Error → `redirect` con el código en query
 *      (AF-1: nunca un verde por defecto). FormData acotado, 0 `any`.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import { prisma } from '@/lib/prisma';
import { contractStatusUpdateSchema } from '@/lib/career/contracts';

const LEGAL_PATH = '/studio/artist/legal';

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
  redirect(`${LEGAL_PATH}?error=${encodeURIComponent(code)}`);
}

/**
 * Avance del estado de firma de un contrato. La transición se valida en el
 * boundary Zod (`contractStatusUpdateSchema`) y la pertenencia en servidor; un
 * fallo devuelve el código exacto y no muta nada (fail-closed, AF-5).
 */
export async function updateContractStatusAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const id = field(formData, 'id');
  const currentStatus = field(formData, 'currentStatus');
  const nextStatus = field(formData, 'nextStatus');
  if (id === undefined || currentStatus === undefined || nextStatus === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }

  const parsed = contractStatusUpdateSchema.safeParse({ id, currentStatus, nextStatus });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? 'PAYLOAD_INVALID');
    return;
  }
  const input = parsed.data;

  let owned: { readonly artistId: string } | null = null;
  try {
    owned = await prisma.contract.findUnique({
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
    await prisma.contract.update({
      where: { id: input.id },
      data: {
        status: input.nextStatus,
        // El sello de firma solo se escribe en la transición a SIGNED.
        signedAt: input.nextStatus === 'SIGNED' ? new Date() : undefined,
      },
      select: { id: true },
    });
  } catch {
    redirectWithError('DB_ERROR');
    return;
  }

  revalidatePath(LEGAL_PATH);
}
