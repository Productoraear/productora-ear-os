import assert from 'node:assert/strict';
import {
  mapProviderFichaToPublicResult,
  type ProviderFichaSlugRow,
} from '../src/lib/providers/directory-search-server';

/**
 * Verifica que una ficha `GHOST_UNCLAIMED` Tier C proveniente de `ProviderFicha`:
 *  1. Resuelve sin `null` (permite HTTP 200 bajo Contact-Gate sin `404`).
 *  2. Jamás expone el teléfono directo real (`phone === null`).
 *  3. Queda marcada como `indexable === false` (`robots: noindex, follow`),
 *     fuera del sitemap y fuera del matchmaker.
 */
const ghostFicha: ProviderFichaSlugRow = {
  key: 'oro:test1234567890',
  slug: 'ficha-ghost-demo-62dcff',
  name: 'Proveedor Ghost Demo',
  category: 'servicios',
  province: 'Madrid',
  municipality: 'Madrid',
  phone: '+34 611222333',
  priceEur: null,
  rating: null,
  verified: false,
  completeness: 50,
};

const result = mapProviderFichaToPublicResult(ghostFicha);

assert.ok(result, 'La ficha GHOST_UNCLAIMED Tier C debe resolver sin null (HTTP 200)');
assert.equal(result.provider.slug, 'ficha-ghost-demo-62dcff');
assert.equal(result.provider.phone, null, 'Contact-Gate: phone directo debe ser null');
assert.equal(result.provider.verified, false);
assert.equal(result.provider.isClaimed, false);
assert.equal(result.quality.tier, 'C');
assert.equal(result.quality.indexable, false, 'Tier C debe tener indexable === false (noindex)');
assert.equal(result.quality.inSitemap, false);
assert.equal(result.quality.inMatchmaker, false);

console.log('VERIFY_PROVIDERS_SLUG_GATE=PASS (8/8)');
