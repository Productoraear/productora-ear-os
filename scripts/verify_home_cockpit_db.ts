#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * Ω ARNÉS DB DEL COCKPIT HOME VISUAL — CRUD CONTRA POSTGRESQL REAL
 * ════════════════════════════════════════════════════════════════════════════
 * Invocado por `scripts/verify_home_cockpit.cjs` (bloque B) con las URLs de
 * entorno apuntando al PostgreSQL efímero F-6. Prueba FALSABLE del store:
 *   B1. listHomeActs() → mode:"REAL", source:"live", probed:true, 7 actos.
 *   B2. upsertHomeAct() persiste el título editado (releído de la BD).
 *   B3. reorderHomeActs() reescribe orderIndex 0..n-1 en una transacción.
 *   B4. setHomeActActive(false) persiste el switch de activación.
 *   B5. deleteHomeAct() elimina la fila (7 → 6).
 *
 * PROHIBIDO: SQLite, memoria o mock. `mode:"SIMULADO"` en B1 = Exit 1 (AF-5).
 * ════════════════════════════════════════════════════════════════════════════
 */
import {
  deleteHomeAct,
  listHomeActs,
  reorderHomeActs,
  setHomeActActive,
  upsertHomeAct,
} from '../src/lib/home-acts/home-acts-store';

let failures = 0;

function check(label: string, ok: boolean, detail?: string): void {
  if (!ok) failures += 1;
  process.stdout.write(`[B] ${ok ? 'PASS' : 'FAIL'} · ${label}${detail ? ` · ${detail}` : ''}\n`);
}

async function main(): Promise<void> {
  // ── B1 · Lectura real (siembra canónica si la tabla está vacía) ──────────
  const initial = await listHomeActs();
  check('B1 mode REAL', initial.mode === 'REAL', `mode=${initial.mode}`);
  check('B1b source live', initial.source === 'live', `source=${initial.source}`);
  check('B1c probed true', initial.probed === true, `probed=${initial.probed}`);
  check('B1d 7 actos canónicos', initial.acts.length === 7, `count=${initial.acts.length}`);

  if (initial.mode !== 'REAL' || initial.acts.length === 0) {
    // Sin PostgreSQL real no se sigue: un falso verde aquí sería fraude (AF-5).
    process.exit(1);
  }

  const firstId = initial.acts[0].id;
  const stampedTitle = `${initial.acts[0].title} · SELLO-HARNESS`;

  // ── B2 · Upsert persiste ────────────────────────────────────────────────
  const afterUpsert = await upsertHomeAct({
    id: firstId,
    orderIndex: initial.acts[0].orderIndex,
    verticalKey: initial.acts[0].verticalKey,
    title: stampedTitle,
    subtitle: initial.acts[0].subtitle,
    badgeText: initial.acts[0].badgeText,
    imageUrl: initial.acts[0].imageUrl,
    destinationUrl: initial.acts[0].destinationUrl,
    kpiMetrics: initial.acts[0].kpiMetrics.map((kpi) => ({ ...kpi })),
    isActive: initial.acts[0].isActive,
  });
  const persisted = afterUpsert.acts.find((act) => act.id === firstId);
  check('B2 upsert persiste título', persisted?.title === stampedTitle, stampedTitle);

  // ── B3 · Reorder atómico (invierte el orden) ────────────────────────────
  const reversedIds = [...afterUpsert.acts].reverse().map((act) => act.id);
  const afterReorder = await reorderHomeActs(reversedIds);
  const orderOk = afterReorder.acts.every((act, index) => act.orderIndex === index);
  const firstAfterReorder = afterReorder.acts[0]?.id === reversedIds[0];
  check('B3 orderIndex 0..n-1', orderOk, `n=${afterReorder.acts.length}`);
  check('B3b orden aplicado (primero invertido)', firstAfterReorder, reversedIds[0] ?? 'n/a');

  // ── B4 · Toggle de activación ───────────────────────────────────────────
  const afterToggle = await setHomeActActive(firstId, false);
  const toggled = afterToggle.acts.find((act) => act.id === firstId);
  check('B4 toggle persiste isActive=false', toggled?.isActive === false, `isActive=${toggled?.isActive}`);

  // ── B5 · Delete ─────────────────────────────────────────────────────────
  const afterDelete = await deleteHomeAct(firstId);
  const gone = afterDelete.acts.every((act) => act.id !== firstId);
  check('B5 delete persiste', gone, `count=${afterDelete.acts.length}`);
  check('B5b queda 6 filas', afterDelete.acts.length === 6, `count=${afterDelete.acts.length}`);
}

main()
  .then(() => {
    process.stdout.write(`[B] HOME_COCKPIT_DB=${failures === 0 ? 'PASS' : 'FAIL'} failures=${failures}\n`);
    process.exit(failures === 0 ? 0 : 1);
  })
  .catch((err: unknown) => {
    process.stderr.write(`[B] EXCEPCION: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
