/**
 * Saneamiento de catálogo para /presupuesto (puro, sin I/O, seguro en cliente y servidor).
 * Excluye registros mal categorizados que contaminan las partidas de catering/servicios:
 * agencias de viajes (Atrapaviajes), detalles de boda (CreatiZarte), fotógrafos (Crtn),
 * guías/artículos tipo "100 canciones".
 */

/** Patrones fuertes: si aparecen en nombre O descripción, el registro se descarta. */
const STRONG_CORRUPT_RE =
  /atrapaviajes|creatizarte|crtn\b|100\s+canciones|agencias?\s+de\s+viajes|\bviatges?\b/i;

/** Patrones sólo de nombre: evitan falsos positivos en descripciones legítimas. */
const NAME_ONLY_CORRUPT_RE =
  /fot[oó]grafos?|detalles\s+de\s+boda|reportaje\s+de\s+boda|gu[ií]a\s+de\b|cruceros?\b|travel\b/i;

export function isCorruptProviderEntry(
  name: string | null | undefined,
  description?: string | null,
): boolean {
  const n = (name ?? '').trim();
  const d = (description ?? '').trim();
  if (STRONG_CORRUPT_RE.test(n) || STRONG_CORRUPT_RE.test(d)) return true;
  return NAME_ONLY_CORRUPT_RE.test(n);
}
