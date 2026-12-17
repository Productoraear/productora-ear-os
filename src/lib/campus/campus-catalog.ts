import rawCatalog from '@/data/catalogo_61_campus.json';

export interface CampusAsset {
  readonly id: string;
  readonly slug: string;
  readonly titulo: string;
  readonly categoria: string;
  readonly targetAudience: 'parejas' | 'proveedores';
  readonly seoAngle: string;
  readonly resumenEjecutivo: string;
  readonly checklist: readonly string[];
  readonly estimatedMinutes: number;
  readonly sizeMB: string;
}

function sanitizePublicText(input: string): string {
  return input
    .replace(/Documentos_/gi, 'Guía_')
    .replace(/Bodas\.net\s*PRO?/gi, 'Productora EAR')
    .replace(/Bodas\.net/gi, 'Productora EAR')
    .replace(/Zankyou/gi, 'directorios sectoriales')
    .replace(/\bS-Class\b/gi, 'Alto Nivel')
    .replace(/\bSSOT\b/g, 'estándares oficiales')
    .replace(/\bSHA-256\b/g, 'verificación digital')
    .trim();
}

const ALL_CAMPUS_ASSETS: readonly CampusAsset[] = (
  Array.isArray(rawCatalog) ? rawCatalog : []
).map((item, idx) => {
  const row = item as Record<string, unknown>;
  const targetAudience: 'parejas' | 'proveedores' =
    row.targetAudience === 'parejas' ? 'parejas' : 'proveedores';
  return {
    id: String(row.id ?? `doc-${idx + 1}`),
    slug: String(row.slug ?? `guia-${idx + 1}`),
    titulo: sanitizePublicText(String(row.titulo ?? 'Guía de Planificación EAR')),
    categoria: sanitizePublicText(String(row.categoria ?? 'Guías Editoriales')),
    targetAudience,
    seoAngle: sanitizePublicText(String(row.seoAngle ?? '')),
    resumenEjecutivo: sanitizePublicText(String(row.resumenEjecutivo ?? '')),
    checklist: Array.isArray(row.checklist)
      ? row.checklist.map((entry) => sanitizePublicText(String(entry)))
      : [],
    estimatedMinutes: Number(row.estimatedMinutes ?? 6) || 6,
    sizeMB: String(row.sizeMB ?? '4.50'),
  };
});

export function getSanitizedCampusAssets(): readonly CampusAsset[] {
  return ALL_CAMPUS_ASSETS;
}

/**
 * Devuelve 10 Lead Magnets curados (5 para parejas y 5 para profesionales)
 * listos para captura de lead en /blog y entrega por Centralita / WhatsApp.
 */
export function getTopCampusLeadMagnets(limit = 10): readonly CampusAsset[] {
  const couples = ALL_CAMPUS_ASSETS.filter((item) => item.targetAudience === 'parejas').slice(
    0,
    Math.ceil(limit / 2),
  );
  const pros = ALL_CAMPUS_ASSETS.filter((item) => item.targetAudience === 'proveedores').slice(
    0,
    Math.floor(limit / 2),
  );
  const merged: CampusAsset[] = [];
  const maxLen = Math.max(couples.length, pros.length);
  for (let i = 0; i < maxLen && merged.length < limit; i += 1) {
    if (couples[i]) merged.push(couples[i]);
    if (merged.length < limit && pros[i]) merged.push(pros[i]);
  }
  return merged;
}

export function searchCampusAssets(query: string, limit = 6): readonly (CampusAsset & { score: number })[] {
  const terms = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter((t) => t.length > 2);

  if (terms.length === 0) {
    return ALL_CAMPUS_ASSETS.slice(0, limit).map((item) => ({ ...item, score: 1 }));
  }

  return ALL_CAMPUS_ASSETS.map((item) => {
    const haystack = [
      item.titulo,
      item.categoria,
      item.resumenEjecutivo,
      item.seoAngle,
      ...item.checklist,
    ]
      .join(' ')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    let score = 0;
    for (const term of terms) {
      if (haystack.includes(term)) score += 1;
    }
    return { ...item, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
