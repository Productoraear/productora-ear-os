/**
 * ════════════════════════════════════════════════════════════════════════════
 * VITEST · CONFIGURACIÓN MÍNIMA PARA LA SUITE PBT (F-22 / P-12)
 * ════════════════════════════════════════════════════════════════════════════
 * Sólo resuelve el alias `@/` de Next (que Vitest no hereda de `tsconfig.json`)
 * y acota la recolección a `tests/`. Cero plugins, cero transformaciones
 * especiales: las propiedades se ejecutan contra el código REAL de `src/lib`.
 * ════════════════════════════════════════════════════════════════════════════
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(ROOT, 'src'),
    },
  },
  test: {
    // Sólo la suite PBT: los `tests/e2e/**` son arneses propios con su runner y
    // no declaran suites de Vitest (recolectarlos aquí los convierte en falsos FAIL).
    include: ['tests/pbt/**/*.test.ts'],
    environment: 'node',
    testTimeout: 120_000,
    hookTimeout: 120_000,
    // El volumen es el contrato: 10 000 casos por propiedad, sin atajos.
    reporters: ['default'],
  },
});
