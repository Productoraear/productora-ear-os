/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · MERCHANDISING: STOCK, TALLAS Y MÁRGENES (W53_T23 · Merch)
 * ════════════════════════════════════════════════════════════════════════════
 * Núcleo puro (sin I/O) del departamento de Merch. El schema físico no expone
 * un modelo de producto, así que la persistencia vive en un ledger JSON
 * declarado (`merch/ledger.ts`, server-only) y ESTE fichero define SOLO el
 * dominio, testable y tipado:
 *
 *   1. CONTRATOS ZOD FAIL-CLOSED (SEC-4): producto, variantes de talla y
 *      operaciones de stock pasan por schemas estrictos. Un payload que no
 *      casa se REJECTA (AF-5). Precio por debajo de coste → rechazo, no aviso.
 *   2. DINERO EN CÉNTIMOS ENTEROS (INV-02 / doctrina Career): coste y precio
 *      unitarios viajan en céntimos (`Int`). Márgenes derivados en céntimos y
 *      puntos base enteros (10 000 = 100,00 %). Prohibido Float.
 *   3. CERO INVENTIVA: SKU o talla duplicados se rechazan; la valoración de
 *      stock es suma exacta (unidades × céntimos), sin redondeos.
 *   4. CERO `any`, tipado derivado de Zod. Seguro para Server Components.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';

// ── Clases de producto y variantes ──────────────────────────────────────────

export const MERCH_KINDS = ['PHYSICAL', 'DIGITAL'] as const;
export type MerchKind = (typeof MERCH_KINDS)[number];
export const merchKindSchema = z.enum(MERCH_KINDS);

export const MERCH_KIND_LABELS: Readonly<Record<MerchKind, string>> = {
  PHYSICAL: 'Físico',
  DIGITAL: 'Digital',
};

/** Variante con talla: `size` libre (S/M/L/Unisex/...), stock entero >= 0. */
export const merchSizeVariantSchema = z
  .object({
    size: z.string().trim().min(1).max(40),
    stock: z.number().int().min(0).max(1_000_000),
  })
  .strict();

export type MerchSizeVariant = z.infer<typeof merchSizeVariantSchema>;

/** Boundary Zod del alta/edición de producto (fail-closed, 0 `any`). */
export const merchProductInputSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    sku: z.string().trim().min(1).max(64),
    kind: merchKindSchema,
    unitCostCents: z.number().int().min(0).max(10_000_000_00),
    unitPriceCents: z.number().int().min(0).max(10_000_000_00),
    variants: z.array(merchSizeVariantSchema).max(40).default([]),
  })
  .strict()
  .refine((value) => value.unitPriceCents >= value.unitCostCents, {
    message: 'PRICE_BELOW_COST',
    path: ['unitPriceCents'],
  })
  .refine((value) => {
    const sizes = value.variants.map((variant) => variant.size.toLowerCase());
    return new Set(sizes).size === sizes.length;
  }, { message: 'DUPLICATE_SIZE', path: ['variants'] });

export type MerchProductInput = z.infer<typeof merchProductInputSchema>;

/** Producto persistido en el ledger (extiende el input con identidad y sello). */
export const merchProductSchema = merchProductInputSchema.extend({
  id: z.string().min(1).max(64),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type MerchProduct = z.infer<typeof merchProductSchema>;

export const merchProductListSchema = z.array(merchProductSchema);

// ── Márgenes (aritmética exacta en céntimos / puntos base) ───────────────────

export interface PriceableCents {
  readonly unitCostCents: number;
  readonly unitPriceCents: number;
}

/** Margen unitario en céntimos enteros (precio − coste). */
export function unitMarginCents(product: PriceableCents): number {
  return product.unitPriceCents - product.unitCostCents;
}

/** Margen unitario en puntos base del precio (10 000 bp = 100,00 %). */
export function marginBp(product: PriceableCents): number {
  if (product.unitPriceCents <= 0) return 0;
  return Math.floor((unitMarginCents(product) * 10_000) / product.unitPriceCents);
}

// ── Stock: sumas exactas y alertas ──────────────────────────────────────────

export function totalStockUnits(product: MerchProduct): number {
  return product.variants.reduce((sum, variant) => sum + variant.stock, 0);
}

/** Valor a coste: Σ (unidades × coste unitario), céntimos enteros. */
export function stockValueCents(product: MerchProduct): number {
  return product.variants.reduce(
    (sum, variant) => sum + variant.stock * product.unitCostCents,
    0,
  );
}

/** Valor a precio de venta (retail): Σ (unidades × precio unitario). */
export function retailValueCents(product: MerchProduct): number {
  return product.variants.reduce(
    (sum, variant) => sum + variant.stock * product.unitPriceCents,
    0,
  );
}

export const LOW_STOCK_THRESHOLD = 5;

/** Variantes en riesgo de rotura (stock <= umbral). Incluye stock 0 (agotada). */
export function lowStockVariants(
  product: MerchProduct,
  threshold: number = LOW_STOCK_THRESHOLD,
): readonly MerchSizeVariant[] {
  return product.variants.filter((variant) => variant.stock <= threshold);
}

export function hasLowStock(
  product: MerchProduct,
  threshold: number = LOW_STOCK_THRESHOLD,
): boolean {
  return product.variants.some((variant) => variant.stock <= threshold);
}

// ── Totales del inventario (agregación pura) ─────────────────────────────────

export interface InventoryTotals {
  readonly products: number;
  readonly variants: number;
  readonly totalUnits: number;
  readonly stockValueCents: number;
  readonly retailValueCents: number;
  readonly potentialMarginCents: number;
  /** Margen ponderado en puntos base del retail (0 si no hay unidades). */
  readonly weightedMarginBp: number;
}

export function inventoryTotals(products: readonly MerchProduct[]): InventoryTotals {
  let variants = 0;
  let totalUnits = 0;
  let stockValueTotal = 0;
  let retailValueTotal = 0;
  let potentialMargin = 0;
  for (const product of products) {
    const units = totalStockUnits(product);
    variants += product.variants.length;
    totalUnits += units;
    stockValueTotal += stockValueCents(product);
    retailValueTotal += retailValueCents(product);
    potentialMargin += units * unitMarginCents(product);
  }
  const weightedMarginBp =
    retailValueTotal > 0
      ? Math.floor((potentialMargin * 10_000) / retailValueTotal)
      : 0;
  return {
    products: products.length,
    variants,
    totalUnits,
    stockValueCents: stockValueTotal,
    retailValueCents: retailValueTotal,
    potentialMarginCents: potentialMargin,
    weightedMarginBp,
  };
}

// ── Parsers de entrada puros (boundary Zod, 0 `any`) ─────────────────────────

/**
 * Convierte un texto de euros ("29,99" / "29.99") a céntimos enteros.
 * Devuelve null cuando el texto no es una cifra exacta al céntimo (fail-closed).
 */
export function eurosStringToCents(raw: string): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (normalized.length === 0) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  const cents = Math.round(value * 100);
  if (Math.abs(value * 100 - cents) > 1e-6) return null;
  return cents;
}

export interface ParsedVariants {
  readonly variants: readonly MerchSizeVariant[];
  /** Tokens rechazados (formato inválido o talla duplicada). */
  readonly rejected: number;
}

/**
 * Parsea un textarea "S:10, M:8, L:0" en variantes tipadas. Un token sin el
 * formato `talla:stock` o con talla ya declarada se rechaza y se cuenta.
 */
export function parseVariantsCsv(raw: string): ParsedVariants {
  const tokens = raw
    .split(/[,;\n]/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
  const variants: MerchSizeVariant[] = [];
  const seen = new Set<string>();
  let rejected = 0;
  for (const token of tokens) {
    const index = token.search(/[:：]/);
    const sizeToken = index >= 0 ? token.slice(0, index).trim() : token.trim();
    const stockToken = index >= 0 ? token.slice(index + 1).trim() : '';
    const stockNumber = Number.parseInt(stockToken, 10);
    const parsed = merchSizeVariantSchema.safeParse({
      size: sizeToken,
      stock: Number.isNaN(stockNumber) ? -1 : stockNumber,
    });
    if (!parsed.success || seen.has(sizeToken.toLowerCase())) {
      rejected += 1;
      continue;
    }
    seen.add(sizeToken.toLowerCase());
    variants.push(parsed.data);
  }
  return { variants, rejected };
}

// ── Boundaries Zod de operaciones de stock (SEC-4) ──────────────────────────

export const stockAdjustSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    size: z.string().trim().min(1).max(40),
    stock: z.coerce.number().int().min(0).max(1_000_000),
  })
  .strict();

export type StockAdjustInput = z.infer<typeof stockAdjustSchema>;

export const merchProductDeleteSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
  })
  .strict();

export type MerchProductDeleteInput = z.infer<typeof merchProductDeleteSchema>;

