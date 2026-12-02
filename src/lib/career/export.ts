/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · EXPORTADOR / DATA TAKEOUT RGPD (W53_T27)
 * ════════════════════════════════════════════════════════════════════════════
 * Serializadores PUROS (sin I/O) del paquete de datos del artista: catálogo,
 * métricas, fans y contratos en CSV y JSON. El endpoint
 * `/api/career/export` usa estos builders y hace el streaming.
 *
 *   1. SEPARADOR `;` (locale es-ES, Excel): RFC 4180 adaptado al mercado.
 *      Celdas con `;`/`"`/saltos de línea se entrecomillan (escape correcto).
 *   2. DINERO EN CÉNTIMOS ENTEROS: toda columna monetaria exporta `*Cents`
 *      (Int), jamás euros flotantes (INV-02).
 *   3. DATOS PERSONALES (fans): el email/teléfono se exportan porque el
 *      artista es el controlador de su base (portabilidad RGPD Art. 20).
 *      Jamás se vuelcan a logs ni a URLs (INV-14); solo al fichero descargado.
 *   4. LÍMITES POR ALCANCE (streaming seguro): cada sección acota filas para
 *      no agotar memoria ni el driver de BD.
 *   5. CERO `any`, tipado estricto, cero inventiva: columna vacía = dato
 *      ausente declarado (AF-5).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';

export const EXPORT_SCOPES = ['all', 'catalog', 'metrics', 'fans', 'contracts'] as const;
export type ExportScope = (typeof EXPORT_SCOPES)[number];
export const exportScopeSchema = z.enum(EXPORT_SCOPES);

export const EXPORT_FORMATS = ['csv', 'json'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export const exportFormatSchema = z.enum(EXPORT_FORMATS);

/** Límite de filas por sección (streaming seguro, memoria acotada). */
export const SCOPE_LIMITS: Readonly<Record<Exclude<ExportScope, 'all'>, number>> = {
  catalog: 2_000,
  metrics: 50_000,
  fans: 100_000,
  contracts: 5_000,
};

export const SCOPE_LABELS: Readonly<Record<Exclude<ExportScope, 'all'>, string>> = {
  catalog: 'Catálogo (releases y tracks)',
  metrics: 'Métricas (MetricSnapshot)',
  fans: 'Fans (FanContact)',
  contracts: 'Contratos (Contract)',
};

// ── Filas tipadas por sección (lo que selecciona la ruta en la BD) ─────────

export interface CatalogRow {
  readonly releaseTitle: string;
  readonly releaseType: string;
  readonly upc: string | null;
  readonly releaseDate: string | null;
  readonly trackTitle: string;
  readonly trackNumber: number;
  readonly isrc: string | null;
  readonly iswc: string | null;
  readonly durationSec: number;
}

export interface MetricRow {
  readonly platformId: string;
  readonly metric: string;
  readonly value: number;
  readonly capturedAt: string;
  readonly source: string;
}

export interface FanRow {
  readonly displayName: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly city: string | null;
  readonly country: string;
  readonly consent: string;
  readonly consentAt: string | null;
  readonly source: string;
  readonly lastSeenAt: string | null;
  readonly createdAt: string;
}

export interface ContractRow {
  readonly title: string;
  readonly counterparty: string | null;
  readonly status: string;
  readonly amountCents: number;
  readonly currency: string;
  readonly signedAt: string | null;
  readonly expiresAt: string | null;
  readonly documentUrl: string | null;
  readonly createdAt: string;
}

// ── Serialización CSV (separador ';', escape RFC 4180 adaptado) ────────────

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = typeof value === 'string' ? value : String(value);
  if (/[";\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function csvLine(cells: readonly unknown[]): string {
  return `${cells.map(csvCell).join(';')}\r\n`;
}

export function csvHeadersForScope(scope: Exclude<ExportScope, 'all'>): readonly string[] {
  switch (scope) {
    case 'catalog':
      return [
        'releaseTitle', 'releaseType', 'upc', 'releaseDate',
        'trackNumber', 'trackTitle', 'isrc', 'iswc', 'durationSec',
      ];
    case 'metrics':
      return ['platformId', 'metric', 'value', 'capturedAt', 'source'];
    case 'fans':
      return [
        'displayName', 'email', 'phone', 'city', 'country',
        'consent', 'consentAt', 'source', 'lastSeenAt', 'createdAt',
      ];
    case 'contracts':
      return [
        'title', 'counterparty', 'status', 'amountCents', 'currency',
        'signedAt', 'expiresAt', 'documentUrl', 'createdAt',
      ];
  }
}

export function csvRowForScope(
  scope: Exclude<ExportScope, 'all'>,
  row: unknown,
): readonly unknown[] {
  switch (scope) {
    case 'catalog': {
      const item = row as CatalogRow;
      return [
        item.releaseTitle, item.releaseType, item.upc, item.releaseDate,
        item.trackNumber, item.trackTitle, item.isrc, item.iswc, item.durationSec,
      ];
    }
    case 'metrics': {
      const item = row as MetricRow;
      return [item.platformId, item.metric, item.value, item.capturedAt, item.source];
    }
    case 'fans': {
      const item = row as FanRow;
      return [
        item.displayName, item.email, item.phone, item.city, item.country,
        item.consent, item.consentAt, item.source, item.lastSeenAt, item.createdAt,
      ];
    }
    case 'contracts': {
      const item = row as ContractRow;
      return [
        item.title, item.counterparty, item.status, item.amountCents, item.currency,
        item.signedAt, item.expiresAt, item.documentUrl, item.createdAt,
      ];
    }
  }
}

/** Cabecera de comentario para CSV 'all' (secciones en un único fichero). */
export function csvSectionComment(scope: Exclude<ExportScope, 'all'>): string {
  return `# Sección: ${SCOPE_LABELS[scope]}\r\n`;
}

// ── Serialización JSON (paquete estructurado, RGPD Art. 20) ─────────────────

export interface ExportPackage {
  readonly generatedAt: string;
  readonly artistId: string;
  readonly schema: 'career_os_data_takeout_v1';
  readonly catalog: readonly CatalogRow[];
  readonly metrics: readonly MetricRow[];
  readonly fans: readonly FanRow[];
  readonly contracts: readonly ContractRow[];
}

export function buildPackageJson(pkg: ExportPackage): string {
  return JSON.stringify(pkg, null, 2);
}

