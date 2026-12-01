/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SERVER ACTIONS DEL DEPARTAMENTO MERCH (W53_T23)
 * ════════════════════════════════════════════════════════════════════════════
 * Capa fina "use server" que ata la UI al dominio puro `src/lib/career/merch.ts`
 * y al ledger declarado (`./ledger.ts`).
 *
 * Contrato:
 *   1. La identidad del artista NO viene del cliente: `CAREER_OWNER_ARTIST_ID`
 *      se resuelve en servidor (SEC-3, SEC-4). Sin variable → aborta.
 *   2. TODO pasa por Zod fail-closed (SEC-4): producto, tallas y ajuste de
 *      stock se validan en el boundary; un payload que no casa se REJECTA.
 *   3. Un ledger corrupto NO se reescribe en silencio: la mutación aborta con
 *      LEDGER_READ_ERROR (AF-5), jamás un "verde" que borre datos reales.
 *   4. Éxito → `revalidatePath`. Error → `redirect` con el código en query.
 *      FormData acotado, 0 `any`.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use server';

import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  eurosStringToCents,
  merchKindSchema,
  merchProductDeleteSchema,
  merchProductInputSchema,
  parseVariantsCsv,
  stockAdjustSchema,
  type MerchProduct,
} from '@/lib/career/merch';
import { readMerchLedger, writeMerchLedger } from './ledger';

const MERCH_PATH = '/studio/artist/merch';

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
  redirect(`${MERCH_PATH}?error=${encodeURIComponent(code)}`);
}

/** Alta de un producto con variantes de talla y márgenes (céntimos enteros). */
export async function createMerchProductAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const name = field(formData, 'name');
  const sku = field(formData, 'sku');
  const kindRaw = field(formData, 'kind') ?? 'PHYSICAL';
  const costEuros = field(formData, 'unitCostEuros');
  const priceEuros = field(formData, 'unitPriceEuros');
  const variantsCsv = field(formData, 'variantsCsv') ?? '';

  if (name === undefined || sku === undefined || costEuros === undefined || priceEuros === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const kind = merchKindSchema.safeParse(kindRaw);
  if (!kind.success) {
    redirectWithError('KIND_INVALID');
    return;
  }
  const unitCostCents = eurosStringToCents(costEuros);
  const unitPriceCents = eurosStringToCents(priceEuros);
  if (unitCostCents === null || unitPriceCents === null) {
    redirectWithError('AMOUNT_INVALID');
    return;
  }
  const parsed = merchProductInputSchema.safeParse({
    name,
    sku,
    kind: kind.data,
    unitCostCents,
    unitPriceCents,
    variants: parseVariantsCsv(variantsCsv).variants,
  });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? 'PRODUCT_INVALID');
    return;
  }

  const ledger = await readMerchLedger(artistId);
  if (!ledger.ok || ledger.status === 'CORRUPT') {
    redirectWithError('LEDGER_READ_ERROR');
    return;
  }
  const now = new Date();
  const product: MerchProduct = {
    ...parsed.data,
    id: randomUUID(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  const write = await writeMerchLedger(artistId, [...ledger.products, product]);
  if (!write.ok) {
    redirectWithError('LEDGER_IO_ERROR');
    return;
  }
  revalidatePath(MERCH_PATH);
}

/** Ajuste absoluto de stock de una variante (talla) de un producto existente. */
export async function adjustStockAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const id = field(formData, 'id');
  const size = field(formData, 'size');
  const stockRaw = field(formData, 'stock');
  if (id === undefined || size === undefined || stockRaw === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const parsed = stockAdjustSchema.safeParse({ id, size, stock: stockRaw });
  if (!parsed.success) {
    redirectWithError('STOCK_INVALID');
    return;
  }

  const ledger = await readMerchLedger(artistId);
  if (!ledger.ok || ledger.status === 'CORRUPT') {
    redirectWithError('LEDGER_READ_ERROR');
    return;
  }
  const target = ledger.products.find((product) => product.id === parsed.data.id);
  if (target === undefined) {
    redirectWithError('NOT_FOUND');
    return;
  }
  const variantIndex = target.variants.findIndex(
    (variant) => variant.size.toLowerCase() === parsed.data.size.toLowerCase(),
  );
  if (variantIndex < 0) {
    redirectWithError('SIZE_NOT_FOUND');
    return;
  }

  const now = new Date().toISOString();
  const next = ledger.products.map((product) => {
    if (product.id !== parsed.data.id) return product;
    const variants = product.variants.map((variant, index) =>
      index === variantIndex ? { ...variant, stock: parsed.data.stock } : variant,
    );
    return { ...product, variants, updatedAt: now };
  });
  const write = await writeMerchLedger(artistId, next);
  if (!write.ok) {
    redirectWithError('LEDGER_IO_ERROR');
    return;
  }
  revalidatePath(MERCH_PATH);
}

/** Retirada del registro del producto del ledger (acción humana manual). */
export async function deleteMerchProductAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const id = field(formData, 'id');
  if (id === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const parsed = merchProductDeleteSchema.safeParse({ id });
  if (!parsed.success) {
    redirectWithError('PRODUCT_INVALID');
    return;
  }

  const ledger = await readMerchLedger(artistId);
  if (!ledger.ok || ledger.status === 'CORRUPT') {
    redirectWithError('LEDGER_READ_ERROR');
    return;
  }
  if (!ledger.products.some((product) => product.id === parsed.data.id)) {
    redirectWithError('NOT_FOUND');
    return;
  }
  const next = ledger.products.filter((product) => product.id !== parsed.data.id);
  const write = await writeMerchLedger(artistId, next);
  if (!write.ok) {
    redirectWithError('LEDGER_IO_ERROR');
    return;
  }
  revalidatePath(MERCH_PATH);
}

