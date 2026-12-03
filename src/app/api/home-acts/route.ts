import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  HomeActInputSchema,
  deleteHomeAct,
  listHomeActs,
  reorderHomeActs,
  setHomeActActive,
  upsertHomeAct,
} from '@/lib/home-acts/home-acts-store';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🏠 /api/home-acts — API DEL COCKPIT HOME VISUAL (DIRECTIVA CEO 2026-12-03)
 * ════════════════════════════════════════════════════════════════════════════
 * GET  → lectura pública (envelope AF-1: probed/source/mode/checkedAt).
 * POST → escritura SOLO admin (requireAdmin · SEC-1: caso negativo primero).
 *         Acciones: upsert | delete | reorder | toggle. Tras persistir,
 *         `revalidatePath('/')` invalida la caché de Next.js para que la Home
 *         refleje el cambio en vivo (DIRECTIVA §1.2).
 * ════════════════════════════════════════════════════════════════════════════
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ReorderSchema = z.object({
  action: z.literal('reorder'),
  ids: z.array(z.string().min(1)).min(1),
});

const DeleteSchema = z.object({
  action: z.literal('delete'),
  id: z.string().min(1),
});

const ToggleSchema = z.object({
  action: z.literal('toggle'),
  id: z.string().min(1),
  isActive: z.boolean(),
});

const UpsertSchema = HomeActInputSchema.extend({ action: z.literal('upsert') });

const PostSchema = z.discriminatedUnion('action', [
  UpsertSchema,
  DeleteSchema,
  ReorderSchema,
  ToggleSchema,
]);

export async function GET(): Promise<NextResponse> {
  const snapshot = await listHomeActs();
  return NextResponse.json({ ok: true, ...snapshot });
}

export async function POST(request: Request): Promise<NextResponse> {
  // SEC-1 · Ruta de escritura nace cerrada: primero el caso negativo (401/403).
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = PostSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Payload inválido', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    let snapshot;
    switch (parsed.data.action) {
      case 'upsert':
        snapshot = await upsertHomeAct(parsed.data);
        break;
      case 'delete':
        snapshot = await deleteHomeAct(parsed.data.id);
        break;
      case 'reorder':
        snapshot = await reorderHomeActs(parsed.data.ids);
        break;
      case 'toggle':
        snapshot = await setHomeActActive(parsed.data.id, parsed.data.isActive);
        break;
    }
    // Reflejo instantáneo en la Home (DIRECTIVA §1.2 · invalida la caché).
    revalidatePath('/');
    return NextResponse.json({ ok: true, ...snapshot });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
