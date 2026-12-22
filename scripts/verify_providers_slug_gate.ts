import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

// Caso real reportado en producción: `google-store-bd2933`
const googleStoreResult = mapProviderFichaToPublicResult({
  key: 'oro:bd29334c720a6770c7e8f124',
  slug: 'google-store-bd2933',
  name: 'Google Store',
  category: 'servicios',
  province: 'Madrid',
  municipality: null,
  phone: '+34 600000001',
  priceEur: null,
  rating: null,
  verified: false,
  completeness: 50,
});
assert.ok(googleStoreResult);
assert.equal(googleStoreResult.provider.slug, 'google-store-bd2933');
assert.equal(googleStoreResult.provider.phone, null);
assert.equal(googleStoreResult.quality.indexable, false);

// Verificar que src/proxy.ts no bloquea slugs dinámicos válidos de BD con `provider-slug-missing`
const proxySource = fs.readFileSync(path.join(process.cwd(), 'src/proxy.ts'), 'utf8');
assert.ok(
  !proxySource.includes('provider-slug-missing'),
  'src/proxy.ts no debe emitir x-ear-not-found: provider-slug-missing antes de page.tsx',
);

console.log('VERIFY_PROVIDERS_SLUG_GATE=PASS (13/13)');
