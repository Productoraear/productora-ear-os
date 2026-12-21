/**
 * Límite `<Suspense>` silencioso para rutas cliente con `useSearchParams()`
 * dentro de `(public)` (p. ej. `/acg`, `/vimume/clinica`).
 * Sin texto de carga visible; los 404 reales de `/proveedores/[slug]` se
 * emiten antes del streaming desde `src/proxy.ts` (RFC-004 · Bloque 2).
 */
export default function PublicLoading(): null {
  return null;
}
