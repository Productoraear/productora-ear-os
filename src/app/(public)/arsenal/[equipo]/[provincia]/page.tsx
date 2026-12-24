import { permanentRedirect } from 'next/navigation';

/**
 * Redirección permanente: esta ruta contenía un clon legacy de /arroces.
 * Canonicaliza todo el tráfico hacia el catálogo real de equipamiento (/arsenal).
 */
export default function ArsenalEquipoProvinciaRedirect(): never {
  permanentRedirect('/arsenal');
}
