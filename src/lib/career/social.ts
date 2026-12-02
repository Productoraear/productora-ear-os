/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SOCIAL: CONTRATOS COMPARTIDOS DE CONTENIDO (W53_T25)
 * ════════════════════════════════════════════════════════════════════════════
 * Fuente ÚNICA de verdad de los contratos de `ContentPost`, compartida por:
 *   · la API `/api/career/posts` (GET/POST/PATCH) y
 *   · las server actions del panel `/studio/artist/social`.
 * La vista y la API hablan el MISMO esquema Zod (SEC-4): un payload que no
 * casa se REJECTA en ambos lados con el mismo criterio.
 *
 *   1. ESTADOS CERRADOS: DRAFT | SCHEDULED | PUBLISHED | ARCHIVED.
 *   2. HONESTIDAD (AF-5): un post solo es "Publicado" si existe `publishedUrl`
 *      real; "Programado" exige `scheduledAt`. Las transiciones que violan
 *      esto se rechazan (`TRANSITION_REQUIRES_URL` / `TRANSITION_REQUIRES_DATE`).
 *   3. `publishedUrl` se valida como URL absoluta (`z.string().url()`).
 *   4. CERO `any`, tipado derivado de Zod. Seguro para Server y Client.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';

export const POST_STATUSES = ['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];
export const postStatusSchema = z.enum(POST_STATUSES);

export const POST_STATUS_LABELS: Readonly<Record<PostStatus, string>> = {
  DRAFT: 'Borrador',
  SCHEDULED: 'Programado',
  PUBLISHED: 'Publicado',
  ARCHIVED: 'Archivado',
};

export const POST_STATUS_TONES: Readonly<Record<PostStatus, string>> = {
  PUBLISHED: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  SCHEDULED: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  DRAFT: 'border-white/10 bg-white/5 text-white/50',
  ARCHIVED: 'border-white/10 bg-white/5 text-white/40',
};

/** Boundary Zod del alta/edición de un post (fail-closed, 0 `any`). */
export const postInputSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    body: z.string().trim().min(1).max(100_000),
    status: postStatusSchema.default('DRAFT'),
    scheduledAt: z.string().datetime().nullable().optional(),
  })
  .strict();

export type PostInput = z.infer<typeof postInputSchema>;

/** Boundary Zod de una transición de estado vía PATCH/action (SEC-4). */
export const postTransitionSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    status: postStatusSchema,
    scheduledAt: z.string().datetime().nullable().optional(),
    publishedUrl: z.string().trim().url().max(2000).nullable().optional(),
  })
  .strict();

export type PostTransitionInput = z.infer<typeof postTransitionSchema>;

/** Código de rechazo de una transición, o null si es válida (AF-5). */
export type TransitionErrorCode =
  | 'TRANSITION_REQUIRES_URL'
  | 'TRANSITION_REQUIRES_DATE'
  | null;

export function validateTransition(input: PostTransitionInput): TransitionErrorCode {
  if (input.status === 'PUBLISHED') {
    const url = input.publishedUrl ?? null;
    if (url === null || url.trim().length === 0) return 'TRANSITION_REQUIRES_URL';
  }
  if (input.status === 'SCHEDULED') {
    const at = input.scheduledAt ?? null;
    if (at === null) return 'TRANSITION_REQUIRES_DATE';
  }
  return null;
}

/** Honestidad AF-5: publicado solo con URL real. Cero verde por defecto. */
export function isActuallyPublished(status: string, publishedUrl: string | null): boolean {
  return status === 'PUBLISHED' && publishedUrl !== null && publishedUrl.trim().length > 0;
}
