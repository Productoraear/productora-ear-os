import { fetchTedNotices } from './ted-connector';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  LIMITE_B2G_LCSP_EUR,
} from '@/lib/constants/ear-os-ssot';
import { OFFICIAL_B2G_CPV_CODES } from '@/lib/b2g/municipal-fast-track-engine';

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

const PLACSP_ATOM_FEEDS: readonly string[] = [
  'https://contrataciondelestado.es/sindicacion/sindicacion_1143/contratosMenoresPerfilesContratantes.atom',
  'https://contrataciondelestado.es/sindicacion/sindicacion_643/licitacionesPerfilesContratanteCompleto3.atom',
];

const OFFICIAL_CPV_SET = new Set<string>(OFFICIAL_B2G_CPV_CODES.map((entry) => entry.code));
const MAX_MINOR_CENTS = Math.round(AJUSTE_PREVENTIVO_B2G_EUR * 100); // 1_425_000 céntimos

export interface Licitacion {
  id: string;
  ayuntamiento: string;
  objeto: string;
  presupuestoMaximo: number;
  presupuestoCents?: number;
  cpv: string;
  tipoContrato: 'Menor (Art. 118)' | 'Abierto Simplificado' | 'Licitación Mayor Gran Formato';
  linkPliego: string;
  fuente?: 'PLACSP' | 'BOCM' | 'BOP_TOLEDO' | 'ACTA_PLENO' | 'SEDE_ELECTRONICA';
}

export interface PlacspScanResult {
  readonly ok: boolean;
  readonly source: 'PLACSP_ATOM_CODICE';
  readonly tenders: readonly Licitacion[];
  readonly failClosed: boolean;
  readonly error?: string;
}

export async function sendTelegramB2GAlert(item: Licitacion): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN || TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID || TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    console.warn('[HUNTER B2G] Falta TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID en el entorno.');
    return false;
  }

  const message = formatAlertMessageHtml(item);
  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML',
        disable_web_page_preview: false,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error(`[HUNTER B2G] Error enviando a Telegram (${res.status}):`, err);
      return false;
    }

    return true;
  } catch (error) {
    console.error('[HUNTER B2G] Error de red:', error);
    return false;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractTagValue(xmlBlock: string, tagPattern: string): string {
  const rx = new RegExp(`<${tagPattern}[^>]*>([\\s\\S]*?)<\\/${tagPattern}>`, 'i');
  const m = rx.exec(xmlBlock);
  return m?.[1]?.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').trim() ?? '';
}

function extractPlacspLink(xmlBlock: string): string {
  const m = /<link[^>]+href=["']([^"']+)["']/i.exec(xmlBlock);
  return m?.[1]?.trim() || 'https://contrataciondelestado.es';
}

export function parsePlacspAtomXml(xmlText: string): Licitacion[] {
  const entryRegex = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
  const tenders: Licitacion[] = [];
  let match: RegExpExecArray | null = null;

  while ((match = entryRegex.exec(xmlText)) !== null) {
    const block = match[1] ?? '';
    const cpvMatches = block.match(/\b(92312100-2|92312140-4|92300000-4|79952000-2|85311100-3|85312100-0|32342410-9|38652120-2|92000000-1|92331210-1|51310000-8|31527200-8|92312000-1|79952100-3)\b/g);
    const cpv = cpvMatches?.find((c) => OFFICIAL_CPV_SET.has(c)) ?? null;
    if (!cpv) continue;

    const rawAmountStr =
      extractTagValue(block, '(?:cbc:)?TaxExclusiveAmount') ||
      extractTagValue(block, '(?:cbc:)?EstimatedOverallContractAmount') ||
      extractTagValue(block, '(?:cbc:)?TotalAmount');
    const numericEur = rawAmountStr ? Number.parseFloat(rawAmountStr.replace(',', '.')) : NaN;
    const budgetCents = Number.isFinite(numericEur) && numericEur > 0 ? Math.round(numericEur * 100) : 0;

    if (budgetCents <= 0 || budgetCents > MAX_MINOR_CENTS) {
      continue;
    }

    const id = extractTagValue(block, 'id') || `PLACSP-${tenders.length + 1}`;
    const title = extractTagValue(block, 'title') || 'Contratación pública cultural o técnica';
    const buyer =
      extractTagValue(block, '(?:cbc:)?Name') ||
      extractTagValue(block, 'author') ||
      'Entidad del Sector Público';
    const linkPliego = extractPlacspLink(block);

    tenders.push({
      id,
      ayuntamiento: buyer.slice(0, 140),
      objeto: title.slice(0, 260),
      presupuestoCents: budgetCents,
      presupuestoMaximo: Number((budgetCents / 100).toFixed(2)),
      cpv,
      tipoContrato: 'Menor (Art. 118)',
      linkPliego,
      fuente: 'PLACSP',
    });
  }

  return tenders;
}

/**
 * Conector directo al feed Atom/CODICE abierto de PLACSP (`contrataciondelestado.es`).
 * Política estricta FAIL-CLOSED: nunca inventa ni fabrica expedientes si no hay respuesta o resultados.
 */
export async function fetchPlacspAtomTenders(): Promise<PlacspScanResult> {
  const aggregated: Licitacion[] = [];
  const seenIds = new Set<string>();
  const feedErrors: string[] = [];

  for (const feedUrl of PLACSP_ATOM_FEEDS) {
    try {
      const response = await fetch(feedUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/atom+xml, application/xml, text/xml;q=0.9',
          'User-Agent': 'ProductoraEAR-B2G-Scanner/1.0 (+https://www.productoraear.com)',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        feedErrors.push(`HTTP ${response.status} en ${feedUrl}`);
        continue;
      }
      const xml = await response.text();
      for (const item of parsePlacspAtomXml(xml)) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          aggregated.push(item);
        }
      }
    } catch (err: unknown) {
      feedErrors.push(err instanceof Error ? err.message : 'Timeout o error de red PLACSP');
    }
  }

  if (aggregated.length === 0) {
    return {
      ok: true,
      source: 'PLACSP_ATOM_CODICE',
      tenders: [],
      failClosed: true,
      error: feedErrors.length > 0 ? feedErrors.join(' | ') : undefined,
    };
  }

  return {
    ok: true,
    source: 'PLACSP_ATOM_CODICE',
    tenders: aggregated,
    failClosed: true,
  };
}

function formatAlertMessageHtml(item: Licitacion): string {
  const budgetCents = item.presupuestoCents ?? Math.round(item.presupuestoMaximo * 100);
  const legalCeilingCents = Math.round(LIMITE_B2G_LCSP_EUR * 100);
  const isMenor = budgetCents <= legalCeilingCents;
  const suggestedCents = Math.round(budgetCents * (isMenor ? 0.95 : 0.92));
  const ofertaSugeridaEur = Number((suggestedCents / 100).toFixed(2));

  const earCommandUrl = `https://www.productoraear.com/ayuntamientos?municipio=${encodeURIComponent(
    item.ayuntamiento,
  )}&objeto=${encodeURIComponent(item.objeto)}&presupuesto=${item.presupuestoMaximo}&cpv=${encodeURIComponent(
    item.cpv,
  )}`;

  return `<b>NUEVA OPORTUNIDAD B2G DETECTADA (HUNTER PLACSP)</b>
--------------------------------------------------
<b>Entidad Pública:</b> ${escapeHtml(item.ayuntamiento)}
<b>Objeto:</b> ${escapeHtml(item.objeto)}
<b>Presupuesto Base de Licitación:</b> <b>${item.presupuestoMaximo.toLocaleString('es-ES')} € + IVA</b>
<b>Oferta Sugerida Competitiva:</b> <b>${ofertaSugeridaEur.toLocaleString('es-ES')} € + IVA</b>
<b>Modalidad:</b> ${item.tipoContrato} (CPV: ${item.cpv})
<b>Fuente Verificable:</b> ${item.fuente || 'PLACSP'}

<b>ACCESO DIRECTO PRODUCTORA EAR:</b>
<a href="${earCommandUrl}">Generar Memoria Técnica LCSP y Expediente</a>

<a href="${item.linkPliego}">Auditar Perfil de Contratante en PLACSP</a>
--------------------------------------------------
<i>Productora EAR :: Radar Institucional B2G</i>`;
}

/**
 * Radar de Oportunidades Multiescala — PRIORIDAD PLACSP Atom/CODICE (contrataciondelestado.es)
 * y respaldo TED API v3. Política estricta FAIL-CLOSED (0 licitaciones simuladas).
 */
export async function runHunterB2GScan(): Promise<void> {
  const placsp = await fetchPlacspAtomTenders();
  const candidates: Licitacion[] = [...placsp.tenders];

  if (candidates.length === 0) {
    const tedScan = await fetchTedNotices(50);
    if (!tedScan.ok || tedScan.notices.length === 0) {
      console.warn('[HUNTER B2G] FAIL-CLOSED: PLACSP y TED sin resultados válidos. 0 licitaciones fabricadas.');
      return;
    }

    for (const notice of tedScan.notices) {
      const cpvCode = notice.classificationCpvs.find((c) => OFFICIAL_CPV_SET.has(c)) ?? null;
      const baseValue = notice.baseValueEur ?? 0;
      const baseCents = Math.round(baseValue * 100);
      if (!cpvCode || baseCents <= 0 || baseCents > MAX_MINOR_CENTS) continue;

      candidates.push({
        id: `TED-${notice.publicationNumber || 'UNKNOWN'}`,
        ayuntamiento: notice.buyer,
        objeto: notice.subject,
        presupuestoCents: baseCents,
        presupuestoMaximo: Number((baseCents / 100).toFixed(2)),
        cpv: cpvCode,
        tipoContrato: 'Menor (Art. 118)',
        linkPliego: notice.noticeUrl ?? 'https://ted.europa.eu',
        fuente: 'PLACSP',
      });
    }
  }

  for (const item of candidates) {
    await sendTelegramB2GAlert(item);
  }
}
