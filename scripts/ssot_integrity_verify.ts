/**
 * ════════════════════════════════════════════════════════════════════════════
 * SSOT_INTEGRITY_VERIFY.TS — CARGADOR TIPADO DE LA AUDITORÍA DEL SELLO
 * ════════════════════════════════════════════════════════════════════════════
 * `scripts/audit_ssot_integrity.cjs` es CJS y no puede cargar `@/lib/**` por
 * `import()` directo: el alias de rutas del proyecto y la resolución del grafo
 * de imports (Zona Cero → clasificación v15 → guard) se pierden y el resultado
 * es `ReferenceError`/cobertura 0. Este módulo es el punto de entrada TIPADO
 * que ejecuta `tsx`; la lógica de auditoría sigue viviendo en el guard.
 *
 * Solo lectura: no escribe nada en disco (F-15 · P-04).
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
    verifySsotIntegrity,
    type SsotIntegrityReport,
} from '../src/lib/security/ssotIntegrityGuard';

export { verifySsotIntegrity };
export type { SsotIntegrityReport };
