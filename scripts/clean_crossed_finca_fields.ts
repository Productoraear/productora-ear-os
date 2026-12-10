import 'dotenv/config';
import { prisma } from '../src/lib/prisma';
import { buildProviderFieldSet } from '../src/lib/providers/provider-field-catalog';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * LIMPIEZA DE CAMPOS CRUZADOS ENTRE CATEGORÍAS (ProviderProfileField)
 * ════════════════════════════════════════════════════════════════════════════
 * DESTRUCTIVO: borra filas de PostgreSQL (`deleteMany`).
 *
 * Guard obligatorio (SEC-1 / SEC-4):
 *   sin `--apply`  → DRY-RUN: sólo lee y reporta el plan. NO escribe.
 *   con `--apply`  → ejecuta el borrado real y verifica a cero.
 *
 * Uso:
 *   npx tsx scripts/clean_crossed_finca_fields.ts            # plan (seguro)
 *   npx tsx scripts/clean_crossed_finca_fields.ts --apply    # borra de verdad
 *
 * Exit codes: 0 = OK · 1 = aserción fallida o error · 2 = argumento inválido.
 * ════════════════════════════════════════════════════════════════════════════
 */

const EXIT_OK = 0;
const EXIT_FAIL = 1;
const EXIT_USAGE = 2;
const MAX_PLAN_ROWS = 40;

const USAGE = [
  'clean_crossed_finca_fields.ts — purga campos fuera de catálogo por categoría',
  '',
  '  (sin flags)   DRY-RUN: lee y reporta el plan, no escribe en la base',
  '  --apply       ejecuta el borrado real (deleteMany)',
  '  --help        muestra esta ayuda',
  '',
  'Exit: 0 = OK · 1 = error/aserción · 2 = argumento inválido.',
].join('\n');

interface CleanArgs {
  readonly apply: boolean;
}

function parseArgs(argv: readonly string[]): CleanArgs {
  let apply = false;
  for (const raw of argv) {
    const token = typeof raw === 'string' ? raw.trim() : '';
    if (token === '') continue;
    if (token === '--apply') {
      apply = true;
    } else if (token === '--help' || token === '-h') {
      console.log(USAGE);
      process.exit(EXIT_OK);
    } else if (token === '--dry-run') {
      apply = false;
    } else {
      console.error(`CLEAN_ARGS_ERROR argumento_no_reconocido=${token}`);
      console.error(USAGE);
      process.exit(EXIT_USAGE);
    }
  }
  return { apply };
}

async function main(): Promise<void> {
  const { apply } = parseArgs(process.argv.slice(2));
  console.log(`CLEAN_MODE=${apply ? 'APPLY' : 'DRY_RUN'}`);

  const profiles = await prisma.providerProfile.findMany({
    select: { slug: true, category: true },
  });
  const catBySlug = new Map<string, string>();
  for (const p of profiles) {
    if (!p.slug) continue;
    catBySlug.set(p.slug, p.category || 'finca');
  }

  const allFields = await prisma.providerProfileField.findMany({
    select: { id: true, providerSlug: true, fieldKey: true },
  });
  console.log(`CLEAN_SCANNED_PROFILES=${profiles.length} CLEAN_SCANNED_FIELDS=${allFields.length}`);

  const allowedCache = new Map<string, Set<string>>();
  const getAllowed = (cat: string): Set<string> => {
    let set = allowedCache.get(cat);
    if (!set) {
      set = new Set(buildProviderFieldSet(cat).map((f) => f.key));
      allowedCache.set(cat, set);
    }
    return set;
  };

  const toDeleteIds: string[] = [];
  const summaryBySlug = new Map<string, string[]>();

  for (const row of allFields) {
    const cat = catBySlug.get(row.providerSlug) ?? 'finca';
    if (!getAllowed(cat).has(row.fieldKey)) {
      toDeleteIds.push(row.id);
      const list = summaryBySlug.get(row.providerSlug) ?? [];
      list.push(row.fieldKey);
      summaryBySlug.set(row.providerSlug, list);
    }
  }

  const entries = [...summaryBySlug.entries()];
  for (const [slug, keys] of entries.slice(0, MAX_PLAN_ROWS)) {
    console.log(
      `CLEAN_TARGET slug=${slug} category=${catBySlug.get(slug) ?? 'finca'} count=${keys.length} sample=${keys.slice(0, 8).join(',')}`,
    );
  }
  if (entries.length > MAX_PLAN_ROWS) {
    console.log(`CLEAN_TARGET_TRUNCATED omitted=${entries.length - MAX_PLAN_ROWS}`);
  }

  console.log(
    `CLEAN_PLAN profiles=${summaryBySlug.size} rows=${toDeleteIds.length}`,
  );

  if (!apply) {
    console.log('CLEAN_DRY_RUN_OK escrituras=0 (añada --apply para ejecutar el borrado)');
    return;
  }

  if (toDeleteIds.length === 0) {
    console.log('DELETED_CROSSED_ROWS=0');
    return;
  }

  const res = await prisma.providerProfileField.deleteMany({
    where: { id: { in: toDeleteIds } },
  });
  console.log(`DELETED_CROSSED_ROWS=${res.count}`);

  // Verificación post-apply: releer y confirmar que no queda ningún residuo del plan.
  const survivors = await prisma.providerProfileField.count({
    where: { id: { in: toDeleteIds } },
  });
  if (survivors !== 0) {
    console.error(`CLEAN_VERIFY_FAILED survivors=${survivors}`);
    process.exitCode = EXIT_FAIL;
    return;
  }
  console.log(`CLEAN_VERIFY_OK survivors=0 expected_deleted=${toDeleteIds.length}`);
}

main()
  .catch((err) => {
    console.error('CLEAN_FAILED', err instanceof Error ? err.message : String(err));
    process.exitCode = EXIT_FAIL;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
