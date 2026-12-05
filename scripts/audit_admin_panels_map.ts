#!/usr/bin/env node
/**
 * MAPA DE REALIDAD DEL ADMIN — INVENTARIO DE SOLO LECTURA (EAR OS · S-CLASS)
 * ============================================================================
 * Entrega al CEO un inventario verificable de QUÉ hay realmente en cada
 * pantalla del cockpit `/admin`, qué botones escriben de verdad y qué jerga
 * técnica ve hoy en pantalla.
 *
 * REGLAS INVIOLABLES:
 *  - SOLO LECTURA. La única escritura es el informe `docs/audit/ADMIN_REALITY_MAP.md`.
 *    No toca `src/**` ni la Zona Cero (`src/lib/constants/ear-os-ssot.ts`).
 *  - Se ejecuta con el cargador `tsx` del repo (resuelve el alias `@/`).
 *  - Impacto de red CERO: no arranca la app, no hace fetch, no consulta BD.
 *  - Clasificación determinista por regex sobre el código fuente:
 *      REAL     = handler conectado a `/api/**`, server action, Prisma o descarga.
 *      LOCAL    = reacción puramente de estado (setState, reload, portapapeles).
 *      MOCK     = botón sin handler, deshabilitado o con dato aleatorio.
 *      ROTO     = `href` a un destino que no tiene page.tsx en disco.
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/audit_admin_panels_map.ts
 *   ... --json     (resumen del modelo en stdout)
 *   ... --strict   (Exit 1 si hay enlaces rotos)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ADMIN_MODULE_DIRECTORY } from '@/lib/config/admin-navigation';
import { ADMIN_SYSTEM_SCRIPTS } from '@/lib/constants/admin-system-scripts';

/* ══════════════════════════════════════════════════════════════════════════ */
/* 0 · RUTAS CANÓNICAS                                                        */
/* ══════════════════════════════════════════════════════════════════════════ */

const ROOT: string = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_DIR: string = path.join(ROOT, 'src', 'app');
const ADMIN_DIR: string = path.join(APP_DIR, '(admin)', 'admin');
const COMPONENTS_ADMIN_DIR: string = path.join(ROOT, 'src', 'components', 'admin');
const COMPILER_PAGE: string = path.join(ADMIN_DIR, 'compiler', 'page.tsx');
const FORGE_FILE: string = path.join(ROOT, 'src', 'lib', 'compiler', 'prompt-maestro-forge.ts');
const REPORT_FILE: string = path.join(ROOT, 'docs', 'audit', 'ADMIN_REALITY_MAP.md');

const rel = (file: string): string => path.relative(ROOT, file).replace(/\\/g, '/');

/* ══════════════════════════════════════════════════════════════════════════ */
/* 1 · UTILIDADES DE DISCO                                                    */
/* ══════════════════════════════════════════════════════════════════════════ */

function walk(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      walk(full, acc);
    } else {
      acc.push(full);
    }
  }
  return acc;
}

/** Convierte `src/app/.../page.tsx` en su ruta pública (ignora (grupos) y @slots). */
function routeOf(pageFile: string): string {
  const dir = path.relative(APP_DIR, path.dirname(pageFile)).replace(/\\/g, '/');
  const segments =
    dir === ''
      ? []
      : dir
          .split('/')
          .filter((seg) => !(seg.startsWith('(') && seg.endsWith(')')) && !seg.startsWith('@'));
  return `/${segments.join('/')}`;
}

/** Universo real de rutas servidas por el árbol `src/app`. */
function buildRouteSet(): Set<string> {
  const set = new Set<string>();
  for (const file of walk(APP_DIR)) {
    if (path.basename(file) === 'page.tsx') set.add(routeOf(file));
  }
  return set;
}

/** Universo real de Route Handlers bajo `src/app/api`. */
function buildApiSet(): Set<string> {
  const set = new Set<string>();
  for (const file of walk(path.join(APP_DIR, 'api'))) {
    if (path.basename(file) !== 'route.ts') continue;
    const dir = path.relative(APP_DIR, path.dirname(file)).replace(/\\/g, '/');
    const segments = dir.split('/').filter((seg) => !(seg.startsWith('(') && seg.endsWith(')')));
    set.add(`/${segments.join('/')}`);
  }
  return set;
}

function readText(file: string): string {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 2 · TIPOS DEL MODELO                                                       */
/* ══════════════════════════════════════════════════════════════════════════ */

type Surface = 'módulo' | 'suplente' | 'oculta';

type TruthClass = 'REAL' | 'LOCAL' | 'ESTÁTICO' | 'ROTO' | 'NO MEDIDO';

interface ActionItem {
  readonly label: string;
  readonly source: string;
  readonly kind: string;
  readonly cls: 'REAL' | 'LOCAL' | 'MOCK' | 'ROTO';
}

interface CardItem {
  readonly title: string;
  readonly evidence: string;
}

interface Counts {
  real: number;
  local: number;
  mock: number;
  broken: number;
}

interface RouteModel {
  route: string;
  pageFile: string;
  lineCount: number;
  serverComponent: boolean;
  metadataTitle: string | null;
  heroTitle: string | null;
  navName: string | null;
  surface: Surface;
  cards: CardItem[];
  actions: ActionItem[];
  states: string[];
  jargon: string[];
  counts: Counts;
  truth: TruthClass;
  notes: string[];
}

interface CompilerModel {
  pageFile: string;
  tabs: string[];
  actions: ActionItem[];
  jargon: string[];
  counts: Counts;
  forge: {
    file: string;
    engines: string[];
    fallbackGuaranteed: boolean;
    usesSsot: boolean;
    notes: string[];
  };
}

interface AdminComponentModel {
  file: string;
  panels: number;
  actions: ActionItem[];
  hardcoded: number;
  truth: TruthClass;
  consumedBy: string[];
}

interface Model {
  routes: RouteModel[];
  compiler: CompilerModel;
  components: AdminComponentModel[];
  apiCount: number;
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 3 · EXTRACTORES (AST-lite determinista)                                    */
/* ══════════════════════════════════════════════════════════════════════════ */

const RE_EXPORT_TITLE =
  /export\s+const\s+metadata\s*(?::\s*Metadata)?\s*=\s*\{[\s\S]*?title:\s*['"`]([^'"`]+)['"`]/;
const RE_H1 = /<h1\b[^>]*>([\s\S]{0,400}?)<\/h1>/;
const RE_H2 = /<h2\b[^>]*>([\s\S]{0,400}?)<\/h2>/g;
const RE_TAG_LITERAL = />([^<>{}\n][^<>{}\n]{1,90})</g;
const RE_HREF = /\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|\{\s*[`'"]([^`'"]+)[`'"]\s*\})/g;
const RE_BUTTON_BLOCK = /<button\b((?:(?!<\/button>)[\s\S])*)<\/button>/g;
const RE_HANDLER_ATTR =
  /\b(onClick|onSubmit|onChange|onAction|onConfirm|onRun|onExecute|onExport|onGenerate)\s*=\s*\{([\s\S]*?)\}\s*(?=[a-zA-Z-]+\s*=|>)/g;
const RE_FORM = /<form\b/g;
const RE_CLIENT = /^\s*['"]use client['"]/m;
const RE_PRISMA = /\bprisma\.\w+/g;
const RE_SERVER_ACTION = /from\s+['"][^'"]*(?:actions?|server-actions?)[^'"]*['"]/g;
const RE_MATH_RANDOM = /Math\.random\s*\(/;

/** Limpia el texto de un bloque JSX y devuelve etiquetas legibles. */
function cleanLabel(raw: string): string[] {
  const stripped = raw
    .replace(/className\s*=\s*(?:"[^"]*"|\{[\s\S]{0,300}?\})/g, ' ')
    .replace(/\{[^{}]*\}/g, ' ')
    .replace(/&#?\w+;/g, ' ')
    .replace(/\\u[0-9a-fA-F]{4}/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return stripped
    .split(/\s{2,}|\s\|\s/)
    .map((chunk) => chunk.replace(/^[\s·•|:,-]+|[\s·•|:,-]+$/g, ''))
    .filter((chunk) => chunk.length >= 3 && /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2}/.test(chunk));
}

/** Etiquetas visibles de un bloque: `aria-label`, luego titular, luego texto JSX. */
function extractTagText(block: string): string[] {
  const aria = /\baria-label="([^"{}]{3,80})"/.exec(block);
  const title = /<h([123])\b[^>]*>([\s\S]{0,400}?)<\/h\1>/.exec(block);
  if (title !== null) {
    const labels = cleanLabel(title[2]);
    if (labels.length > 0) return labels;
  }
  const literals: string[] = [];
  for (const match of block.matchAll(RE_TAG_LITERAL)) {
    const raw = match[1].trim();
    if (isTailwindFragment(raw)) continue;
    literals.push(...cleanLabel(raw));
  }
  if (literals.length === 0) {
    // Estrategia 2: se retiran atributos/tags/expresiones y se lee el texto plano.
    const plain = block
      .replace(/\b(?:className|onClick|type|disabled|aria-\w+|key|style|href)\s*=\s*(?:"[^"]*"|\{[\s\S]{0,400}?\})/g, ' ')
      .replace(/\{[^{}]*\}/g, ' ')
      .replace(/<\/?[A-Za-z][^>]*>/g, '\n')
      .replace(/[ \t]{2,}/g, '\n')
      .split('\n')
      .map((chunk) => chunk.trim())
      .filter((chunk) => chunk.length >= 3 && chunk.length <= 70 && /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{3}/.test(chunk))
      .filter((chunk) => !isTailwindFragment(chunk));
    literals.push(...plain);
  }
  if (literals.length > 0) return [literals[literals.length - 1]];
  if (aria !== null) return [aria[1]];
  return [];
}

/** ¿El fragmento es basura de Tailwind y no un rótulo humano? */
function isTailwindFragment(raw: string): boolean {
  return /\b(?:flex|grid|inline|rounded|border|hover|focus|text-\[|bg-\[|px-|py-|gap-|shrink|uppercase|tracking|leading|font-|animate-|items-|justify-|w-\[|h-\[|w-\d|h-\d|mt-|mb-|ml-|mr-|space-|overflow-|transition|duration-|shadow-|cursor-|whitespace-|break-|text-xs|text-sm|text-\[1)/.test(
    raw,
  );
}

/** Clasificador de un handler cualquiera. */
function classifyHandler(
  handlerSource: string,
  resolver?: (name: string) => string,
): { cls: ActionItem['cls']; kind: string } {
  let source = handlerSource;
  if (resolver !== undefined) {
    // `onClick={askOracle}` o `onClick={() => void askOracle()}`: se resuelve
    // cada identificador invocado y se concatena el cuerpo real declarado.
    const names = new Set<string>();
    for (const match of handlerSource.matchAll(/([A-Za-z_$][\w$]*)\s*\(/g)) names.add(match[1]);
    const bare = /^\s*([A-Za-z_$][\w$]*)\s*$/.exec(handlerSource);
    if (bare !== null) names.add(bare[1]);
    for (const name of names) {
      if (name === 'fetch' || name === 'void') continue;
      const body = resolver(name);
      if (body.length > 0) source = `${source} ${body}`;
    }
  }

  const hasApi = /\/api\//.test(source);
  const hasFetch = /\b(?:fetch|axios(?:\.\w+)?)\s*\(/.test(source);
  const hasDownload = /createObjectURL|toBlob|new\s+Blob|download\s*=|window\.print/.test(source);
  if (hasApi && hasFetch) return { cls: 'REAL', kind: 'HTTP API' };
  if (hasApi) return { cls: 'REAL', kind: 'API (ruta literal)' };
  if (hasDownload) return { cls: 'REAL', kind: 'descarga/impresión' };
  if (hasFetch && /redirect|no-store|credentials/.test(source)) {
    return { cls: 'REAL', kind: 'sonda HTTP same-origin' };
  }
  if (/Math\.random/.test(source)) return { cls: 'MOCK', kind: 'dato aleatorio' };
  if (/setTimeout/.test(source) && /reload/.test(source)) {
    return { cls: 'LOCAL', kind: 'recarga de página' };
  }
  if (/clipboard/.test(source)) return { cls: 'LOCAL', kind: 'portapapeles' };
  if (/^[\s()=>{};]*$/.test(handlerSource)) return { cls: 'MOCK', kind: 'handler vacío' };
  return { cls: 'LOCAL', kind: 'estado en cliente' };
}

/** Extrae el cuerpo de una función declarada en el fichero (`function f(){}` o `const f = async () => {}`). */
function extractFunctionBody(code: string, name: string): string {
  const escaped = name.replace(/[$]/g, '\\$');
  const fn = new RegExp(`(?:async\\s+)?function\\s+${escaped}\\s*\\([^)]*\\)[^{]*\\{`, 'g').exec(code);
  const arrow = new RegExp(`(?:const|let)\\s+${escaped}\\s*=\\s*(?:useCallback\\s*\\(\\s*)?(?:async\\s*)?\\([^)]*\\)[^=]*=>\\s*\\{`, 'g').exec(code);
  const start = fn ?? arrow;
  if (start === null) return '';
  let depth = 1;
  let index = start.index + start[0].length;
  const begin = index;
  while (index < code.length && depth > 0) {
    const char = code[index];
    if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    index += 1;
  }
  return code.slice(begin, index);
}

/** Acciones visibles: `<button>`, `<form>` y handlers sueltos. */
function extractActions(code: string, sourceLabel: string): ActionItem[] {
  const items: ActionItem[] = [];
  const seen = new Set<string>();

  for (const block of code.matchAll(RE_BUTTON_BLOCK)) {
    const inner = block[0];
    const labels = extractTagText(inner);
    const label = labels.length > 0 ? labels[0] : '(sin rótulo)';
    RE_HANDLER_ATTR.lastIndex = 0;
    const handler = RE_HANDLER_ATTR.exec(inner);
    RE_HANDLER_ATTR.lastIndex = 0;
    let cls: ActionItem['cls'] = 'MOCK';
    let kind = 'sin handler (maqueta)';
    if (handler !== null) {
      const verdict = classifyHandler(handler[2], (name) => extractFunctionBody(code, name));
      cls = verdict.cls;
      kind = verdict.kind;
    } else if (/href\s*=/.test(inner)) {
      cls = 'LOCAL';
      kind = 'navegación';
    } else if (/\bdisabled\b/.test(inner)) {
      cls = 'MOCK';
      kind = 'deshabilitado';
    }
    const key = `${label}|${kind}|${handler === null ? '' : handler[2].slice(0, 40)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ label, source: sourceLabel, kind, cls });
  }

  for (const _form of code.matchAll(RE_FORM)) {
    const key = 'formulario|submit';
    if (seen.has(key)) continue;
    seen.add(key);
    const isAction = RE_SERVER_ACTION.test(code);
    RE_SERVER_ACTION.lastIndex = 0;
    items.push({
      label: 'formulario de mutación',
      source: sourceLabel,
      kind: isAction ? 'server action' : 'submit en cliente',
      cls: isAction ? 'REAL' : 'LOCAL',
    });
  }

  return items;
}

/** Tarjetas/secciones/cabeceras visibles (paneles de la pantalla). */
function extractCards(code: string, limit = 8): CardItem[] {
  const cards: CardItem[] = [];
  const seen = new Set<string>();
  for (const match of code.matchAll(RE_H2)) {
    for (const title of cleanLabel(match[1])) {
      if (seen.has(title)) continue;
      seen.add(title);
      cards.push({ title, evidence: 'h2' });
    }
  }
  if (cards.length < 3) {
    for (const match of code.matchAll(RE_TAG_LITERAL)) {
      const label = match[1].trim();
      if (label.length < 4 || label.length > 80) continue;
      if (/^[\d.,\s€%]+$/.test(label)) continue;
      if (seen.has(label)) continue;
      seen.add(label);
      cards.push({ title: label, evidence: 'texto' });
      if (cards.length >= limit) break;
    }
  }
  return cards.slice(0, limit);
}

/** Estados de interfaz declarados en el código. */
function extractStates(code: string): string[] {
  const states: string[] = [];
  if (/\b(loading|isLoading|Loader2|animate-spin|aria-busy)\b/.test(code)) states.push('cargando');
  if (/\b(error|isError|setError|ErrorBoundary)\b/.test(code) || /role=["']alert["']/.test(code)) {
    states.push('error');
  }
  if (/\b(No hay|Sin datos|sin datos|SIN_EVIDENCIA|isEmpty|length === 0)\b/i.test(code)) {
    states.push('vacío');
  }
  return states;
}

/**
 * Jerga técnica visible: tokens de ingeniería que aparecen en el TEXTO que el
 * CEO lee (se descartan comentarios y atributos técnicos).
 */
const JARGON_CATALOG: ReadonlyArray<{ readonly term: RegExp; readonly label: string }> = [
  { term: /\bFSM\b/, label: 'FSM' },
  { term: /\bSHA-?256\b/i, label: 'SHA-256' },
  { term: /\bHMAC\b/, label: 'HMAC' },
  { term: /\bISO[-\s]?8601\b/i, label: 'ISO-8601' },
  { term: /\bPrisma\b|\bnpx\s+prisma\b/, label: 'Prisma' },
  { term: /\bPostgreSQL\b|\bpostgres\b/i, label: 'PostgreSQL' },
  { term: /\bOllama\b/i, label: 'Ollama' },
  { term: /\bGPU\b/, label: 'GPU' },
  { term: /\bOpenTelemetry\b|\bOTel\b/, label: 'OpenTelemetry' },
  { term: /\bCEL\b/, label: 'CEL' },
  { term: /\bSRE\b/, label: 'SRE' },
  { term: /\bOLAP\b/, label: 'OLAP' },
  { term: /\bMTTD\b|\bMTTR\b|\bRPO\b|\bRTO\b/, label: 'MTTD/MTTR/RPO/RTO' },
  { term: /\bLLM\b/, label: 'LLM' },
  { term: /\bP95\b|\bp95\b|\bQPS\b/, label: 'percentiles' },
  { term: /\bpreflight\b|\bschema\b|\bpayload\b|\bwebhook\b/i, label: 'vocabulario API' },
  { term: /\bnpx\b|\bnpm run\b/, label: 'comandos npm/npx' },
  { term: /\bExit\s*Code\b/i, label: 'Exit Code' },
  { term: /\bZod\b/, label: 'Zod' },
  { term: /\bSSOT\b/, label: 'SSOT' },
  { term: /\bDAG\b/, label: 'DAG' },
  { term: /\bP0\b|\bKPI\b/, label: 'siglas KPI' },
  { term: /\bZTM\b/, label: 'ZTM' },
  { term: /\bBare-Metal\b|\bCDN\b|\bOOM\b|\bcron\b/i, label: 'infraestructura' },
];

/** Texto realmente visible: se quitan comentarios y atributos técnicos. */
function visibleText(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ')
    .replace(/className\s*=\s*(?:"[^"]*"|\{[\s\S]{0,400}?\})/g, ' ')
    .replace(/\b(?:title|aria-label|placeholder|href|alt)\s*=\s*"[^"]*"/g, ' ');
}

function extractJargon(code: string): string[] {
  const text = visibleText(code);
  const hits = new Set<string>();
  for (const entry of JARGON_CATALOG) {
    if (entry.term.test(text)) hits.add(entry.label);
  }
  return [...hits];
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 4 · INVENTARIO DE RUTAS DEL ADMIN                                          */
/* ══════════════════════════════════════════════════════════════════════════ */

const NAV_BY_ROUTE = new Map<string, string>();
for (const entry of ADMIN_MODULE_DIRECTORY) NAV_BY_ROUTE.set(entry.url, entry.name);
if (!NAV_BY_ROUTE.has('/admin')) NAV_BY_ROUTE.set('/admin', 'Dashboard Central');

function heroTitleOf(code: string): string | null {
  const h1 = RE_H1.exec(code);
  if (h1 !== null) {
    const labels = cleanLabel(h1[1]);
    if (labels.length > 0) return labels.join(' · ');
  }
  return null;
}

function resolveSurface(route: string): Surface {
  if (NAV_BY_ROUTE.has(route)) return 'módulo';
  const parent = route.split('/').slice(0, 3).join('/');
  if (parent !== route && NAV_BY_ROUTE.has(parent)) return 'suplente';
  return 'oculta';
}

/** `href` internos sin `page.tsx` en disco (0 clics muertos, INV-09). */
function brokenHrefs(code: string, routeSet: Set<string>): string[] {
  const broken: string[] = [];
  RE_HREF.lastIndex = 0;
  for (const match of code.matchAll(RE_HREF)) {
    const href = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (href.length === 0 || !href.startsWith('/') || href.includes('${')) continue;
    const clean = href.split('#')[0].split('?')[0];
    if (clean.length === 0) continue;
    if (clean.endsWith('.html') || clean.startsWith('/downloads/')) {
      const target = path.join(ROOT, 'public', clean.replace(/^\//, ''));
      if (!fs.existsSync(target)) broken.push(href);
      continue;
    }
    if (!routeSet.has(clean)) broken.push(href);
  }
  RE_HREF.lastIndex = 0;
  return [...new Set(broken)];
}

function countActions(actions: ActionItem[]): Counts {
  return {
    real: actions.filter((a) => a.cls === 'REAL').length,
    local: actions.filter((a) => a.cls === 'LOCAL').length,
    mock: actions.filter((a) => a.cls === 'MOCK').length,
    broken: actions.filter((a) => a.cls === 'ROTO').length,
  };
}

function verdictOf(actions: ActionItem[], counts: Counts): TruthClass {
  if (actions.length === 0) return 'NO MEDIDO';
  if (counts.real > 0 && counts.mock === 0 && counts.broken === 0) return 'REAL';
  if (counts.broken > 0 && counts.real === 0) return 'ROTO';
  if (counts.real > 0) return 'LOCAL';
  if (counts.mock > 0) return 'ESTÁTICO';
  return 'LOCAL';
}

function buildRouteModel(pageFile: string, routeSet: Set<string>): RouteModel {
  const code = readText(pageFile);
  const route = routeOf(pageFile);
  const actions = extractActions(code, rel(pageFile));
  const cards = extractCards(code);

  for (const href of brokenHrefs(code, routeSet)) {
    actions.push({
      label: `enlace a ${href}`,
      source: rel(pageFile),
      kind: 'destino inexistente',
      cls: 'ROTO',
    });
  }

  const counts = countActions(actions);
  const notes: string[] = [];
  const isServer = !RE_CLIENT.test(code);
  if (isServer) notes.push('Server Component: resuelve datos al renderizar (sin botón).');
  if (RE_PRISMA.test(code)) notes.push('Lee PostgreSQL vía Prisma en el propio render.');
  if (RE_MATH_RANDOM.test(code)) notes.push('Usa `Math.random` en el render.');
  if (/\bmock\b|fixture|SAMPLE_|DEMO_/.test(code)) notes.push('Contiene marcadores de datos de demostración.');

  const metadataMatch = RE_EXPORT_TITLE.exec(code);
  return {
    route,
    pageFile: rel(pageFile),
    lineCount: code.split('\n').length,
    serverComponent: isServer,
    metadataTitle: metadataMatch === null ? null : metadataMatch[1].trim(),
    heroTitle: heroTitleOf(code),
    navName: NAV_BY_ROUTE.get(route) ?? null,
    surface: resolveSurface(route),
    cards,
    actions,
    states: extractStates(code),
    jargon: extractJargon(code),
    counts,
    truth: verdictOf(actions, counts),
    notes,
  };
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 5 · ESTADO DE /admin/compiler Y DEL PROMPT MAESTRO FORGE                   */
/* ══════════════════════════════════════════════════════════════════════════ */

function buildCompilerModel(routeSet: Set<string>): CompilerModel {
  const code = readText(COMPILER_PAGE);
  const actions = extractActions(code, rel(COMPILER_PAGE));
  for (const href of brokenHrefs(code, routeSet)) {
    actions.push({
      label: `enlace a ${href}`,
      source: rel(COMPILER_PAGE),
      kind: 'destino inexistente',
      cls: 'ROTO',
    });
  }

  const tabs = [...code.matchAll(/\{\s*id:\s*'[^']+',\s*label:\s*'([^']+)'/g)].map((m) => m[1]);

  const forgeCode = readText(FORGE_FILE);
  const enginesDeclared = [
    ...new Set(
      [...forgeCode.matchAll(/export\s+type\s+ForgeEngine\s*=\s*([\s\S]{0,300}?);/g)].flatMap((m) =>
        [...m[1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]),
      ),
    ),
  ];
  const enginesAssigned = [...new Set([...forgeCode.matchAll(/forgeEngine:\s*'([A-Z_]+)'/g)].map((m) => m[1]))];

  return {
    pageFile: rel(COMPILER_PAGE),
    tabs,
    actions,
    jargon: extractJargon(code),
    counts: countActions(actions),
    forge: {
      file: rel(FORGE_FILE),
      engines: enginesDeclared.length > 0 ? enginesDeclared : enginesAssigned,
      fallbackGuaranteed:
        forgeCode.includes('DETERMINISTIC_FALLBACK') && forgeCode.includes('buildDeterministicForge'),
      usesSsot: forgeCode.includes('ear-os-ssot'),
      notes: [
        `Forge: ${forgeCode.split('\n').length} líneas con compilador determinista por dominio.`,
        forgeCode.includes('FORGE_SYSTEM_PROMPT')
          ? 'Declara SYSTEM PROMPT de 7 capas para GPU/cloud.'
          : 'Sin SYSTEM PROMPT declarado.',
        /isDeepSeekConfigured|isGeminiConfigured/.test(forgeCode)
          ? 'Depende de credenciales cloud opcionales (Gemini/DeepSeek).'
          : 'Sin dependencias cloud.',
        /runGpuChat/.test(forgeCode) ? 'Puede invocar GPU local (Ollama) si responde.' : 'Sin GPU declarada.',
      ],
    },
  };
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 6 · INVENTARIO DE COMPONENTES DE src/components/admin                      */
/* ══════════════════════════════════════════════════════════════════════════ */

function buildComponentModels(): AdminComponentModel[] {
  const files = walk(COMPONENTS_ADMIN_DIR).filter((file) => /\.(tsx|ts)$/.test(file));
  const consumers = new Map<string, string[]>();

  for (const pageFile of walk(ADMIN_DIR).filter((file) => file.endsWith('.tsx'))) {
    const code = readText(pageFile);
    for (const match of code.matchAll(/from\s+'@\/components\/admin\/([^']+)'/g)) {
      const base = path.basename(match[1]);
      const list = consumers.get(base) ?? [];
      if (!list.includes(rel(pageFile))) list.push(rel(pageFile));
      consumers.set(base, list);
    }
  }

  const models: AdminComponentModel[] = [];
  for (const file of files) {
    const code = readText(file);
    const base = path.basename(file).replace(/\.(tsx|ts)$/, '');
    const actions = extractActions(code, rel(file));
    const panels = [...code.matchAll(/<section\b|<article\b|<h2\b/g)].length;
    const hardcoded = [
      ...code.matchAll(
        /\b(?:const|let)\s+\w*(?:data|rows|items|entries|cards|locks|events|transactions)\w*\s*(?::[^=]+)?=\s*\[\s*\{/gi,
      ),
    ].length;
    const counts = countActions(actions);
    let truth: TruthClass = 'NO MEDIDO';
    if (actions.length > 0) truth = verdictOf(actions, counts);
    else if (panels >= 3) truth = 'ESTÁTICO';
    models.push({
      file: rel(file),
      panels,
      actions,
      hardcoded,
      truth,
      consumedBy: consumers.get(base) ?? [],
    });
  }
  return models;
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 7 · RÓTULOS DE GOBERNANZA                                                  */
/* ══════════════════════════════════════════════════════════════════════════ */

const CENTRALITA = '+34 693 693 048';

function truthBadge(truth: TruthClass): string {
  switch (truth) {
    case 'REAL':
      return 'REAL';
    case 'LOCAL':
      return 'LOCAL';
    case 'ESTÁTICO':
      return 'ESTÁTICO';
    case 'ROTO':
      return 'ROTO';
    default:
      return 'NO MEDIDO';
  }
}

function actionBadge(cls: ActionItem['cls']): string {
  switch (cls) {
    case 'REAL':
      return 'REAL';
    case 'LOCAL':
      return 'LOCAL';
    case 'ROTO':
      return 'ROTO';
    default:
      return 'MOCK';
  }
}

function esc(value: string): string {
  return value.replace(/\|/g, '/').replace(/\n/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function short(value: string, max = 56): string {
  const clean = esc(value);
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 8 · RENDER DEL INFORME                                                     */
/* ══════════════════════════════════════════════════════════════════════════ */

function jargonRanking(routes: RouteModel[]): Array<[string, number]> {
  const counter = new Map<string, number>();
  for (const route of routes) {
    for (const term of route.jargon) counter.set(term, (counter.get(term) ?? 0) + 1);
  }
  return [...counter.entries()].sort((a, b) => b[1] - a[1]);
}

function renderHeader(model: Model): string[] {
  const totals = countActions(model.routes.flatMap((r) => r.actions));
  const ranking = jargonRanking(model.routes).slice(0, 6);
  const risk = model.routes.filter((r) => r.truth === 'ESTÁTICO' || r.truth === 'ROTO');
  return [
    '# ADMIN_REALITY_MAP — Inventario real del cockpit `/admin` para diseño CEO',
    '',
    '> Emitido por `scripts/audit_admin_panels_map.ts` (solo lectura · impacto de red CERO · sin BD).',
    `> Sonda: \`${new Date().toISOString()}\` · pantallas medidas: **${model.routes.length}** · componentes \`src/components/admin\`: **${model.components.length}** · Route Handlers en disco: **${model.apiCount}**`,
    '>',
    '> Clasificación: **REAL** = escribe/lee por API, Prisma o descarga · **LOCAL** = solo estado del navegador · **MOCK** = botón sin handler o con dato aleatorio · **ROTO** = destino o handler inexistente.',
    '> Veredicto de bloque: **VERIFICADO** si todo lo visible escribe · **SOSPECHOSO** si mezcla · **FACHADA** si nada escribe.',
    '',
    '## 0 · Resumen ejecutivo (5 líneas)',
    '',
    `1. **Qué hay:** ${model.routes.length} pantallas bajo \`/admin\`, ${model.components.length} componentes compartidos y ${model.apiCount} endpoints en disco.`,
    `2. **Acciones medidas:** ${totals.real} REAL · ${totals.local} LOCAL · ${totals.mock} MOCK · ${totals.broken} ROTAS.`,
    `3. **Jerga dominante:** ${ranking.map(([t, n]) => `${t} (${n} pantallas)`).join(' · ') || 'sin jerga relevante'}.`,
    `4. **Zonas de riesgo:** ${risk.length === 0 ? 'ninguna pantalla puramente estática o rota' : risk.map((r) => `\`${r.route}\` (${r.truth})`).join(', ')}.`,
    `5. **Decisión necesaria:** ${totals.broken > 0 ? 'retirar o reparar los destinos rotos antes de rediseñar; el resto puede rediseñarse sin tocar motores.' : 'ninguna bloqueante: no hay enlaces rotos medidos en estas pantallas.'}`,
    '',
  ];
}

function renderRouteBlock(route: RouteModel): string[] {
  const title = route.heroTitle ?? route.metadataTitle ?? '(sin título visible propio)';
  const lines: string[] = [];
  lines.push(`#### \`${route.route}\` — ${short(title, 70)}`);
  lines.push('');
  lines.push(
    `Título visible: **${esc(title)}** · ribbon: ${esc(route.navName ?? 'NO REGISTRADA')} · fichero \`${route.pageFile}\` (${route.lineCount} líneas, ${route.serverComponent ? 'servidor' : 'cliente'}) · veredicto **${truthBadge(route.truth)}** · estados: ${route.states.length > 0 ? route.states.join('/') : 'ninguno'}${route.notes.length > 0 ? ` · ${route.notes.join(' ')}` : ''}`,
  );
  lines.push('');
  lines.push(
    '| Paneles / tarjetas que contiene | Acciones REALES (API · BD · descarga) | Solo texto, estático, mock o enlace roto | Jerga técnica visible |',
  );
  lines.push('|---|---|---|---|');

  const cardsCell =
    route.cards.length === 0
      ? '— sin paneles con rótulo propio'
      : route.cards.map((c) => `${esc(short(c.title, 44))} (${c.evidence})`).join('<br>');

  const real = route.actions.filter((a) => a.cls === 'REAL');
  const realCell =
    real.length === 0
      ? '— ninguna'
      : real.map((a) => `\`${short(a.label, 30)}\` → ${esc(a.kind)}`).join('<br>');

  const rest = route.actions.filter((a) => a.cls !== 'REAL');
  const restCell =
    rest.length === 0
      ? '— ninguno'
      : rest.map((a) => `${actionBadge(a.cls)} \`${short(a.label, 30)}\` (${esc(a.kind)})`).join('<br>');

  const jargonCell = route.jargon.length === 0 ? '— sin jerga' : route.jargon.map(esc).join(', ');
  lines.push(`| ${cardsCell} | ${realCell} | ${restCell} | ${jargonCell} |`);
  lines.push('');
  return lines;
}

function renderCompiler(model: CompilerModel): string[] {
  const lines: string[] = [];
  lines.push('## 2 · `/admin/compiler` — estado real y Prompt Maestro Forge');
  lines.push('');
  lines.push(`- Fichero: \`${model.pageFile}\` · **Jerga visible:** ${model.jargon.join(', ') || '—'}`);
  lines.push(
    `- Pestañas declaradas: ${model.tabs.length === 0 ? '—' : model.tabs.map((t) => `\`${esc(t)}\``).join(' · ')}`,
  );
  lines.push(
    `- Acciones: ${model.counts.real} REAL · ${model.counts.local} LOCAL · ${model.counts.mock} MOCK · ${model.counts.broken} ROTO`,
  );
  lines.push('');
  lines.push('| Acción visible del compilador | Qué hace | Dónde está declarada | Veredicto |');
  lines.push('|---|---|---|---|');
  for (const action of model.actions) {
    lines.push(
      `| ${short(action.label, 40)} | ${esc(action.kind)} | \`${short(action.source, 44)}\` | ${actionBadge(action.cls)} |`,
    );
  }
  lines.push('');
  lines.push('### Prompt Maestro Forge (`src/lib/compiler/prompt-maestro-forge.ts`)');
  lines.push('');
  lines.push(`- Motores declarados: ${model.forge.engines.map((e) => `\`${esc(e)}\``).join(' · ') || '—'}`);
  lines.push(
    `- Garantía de respuesta no vacía: ${model.forge.fallbackGuaranteed ? 'SÍ — compilador determinista por dominio' : 'NO'}`,
  );
  lines.push(
    `- Reutiliza el SSOT de negocio (\`ear-os-ssot.ts\`): ${model.forge.usesSsot ? 'SÍ (lee tarifas, split y depósito, no los duplica)' : 'NO'}`,
  );
  lines.push(`- Notas: ${model.forge.notes.map(esc).join(' ')}`);
  lines.push('');
  lines.push(
    '> El Forge produce un **prompt maestro**, no dinero: no escribe en BD ni cobra. Toda cifra que muestre la UI debe seguir viniendo de `src/lib/constants/ear-os-ssot.ts` (Zona Cero intacta).',
  );
  lines.push('');
  return lines;
}

function renderComponents(components: AdminComponentModel[]): string[] {
  const lines: string[] = [];
  const withActions = components.filter((c) => c.actions.length > 0);
  lines.push('## 3 · Componentes de `src/components/admin` (paneles, acciones, datos tecleados)');
  lines.push('');
  lines.push(
    `> ${components.length} componentes · ${withActions.length} con acciones propias · el resto son contenedores o maquetas que heredan el comportamiento de su ruta. Prefijo \`src/components/admin/\` omitido.`,
  );
  lines.push('');
  lines.push('| Componente | Paneles | Acciones | Arrays tecleados | Veredicto | Consumido por |');
  lines.push('|---|---:|---:|---:|---|---|');
  for (const comp of components) {
    const consumers =
      comp.consumedBy.length === 0
        ? '—'
        : comp.consumedBy
            .slice(0, 3)
            .map((c) => `\`${short(c.replace('src/app/(admin)/admin/', ''), 30)}\``)
            .join('<br>');
    lines.push(
      `| \`${short(comp.file.replace('src/components/admin/', ''), 40)}\` | ${comp.panels} | ${comp.actions.length} | ${comp.hardcoded} | ${truthBadge(comp.truth)} | ${consumers} |`,
    );
  }
  lines.push('');
  return lines;
}

function renderJargon(model: Model): string[] {
  const ranking = jargonRanking(model.routes).slice(0, 12);
  const translations: Record<string, string> = {
    FSM: 'flujo de estados del proceso',
    'SHA-256': 'sello de integridad del fichero',
    HMAC: 'firma cifrada del enlace',
    'ISO-8601': 'fecha normalizada',
    Prisma: 'capa de base de datos',
    PostgreSQL: 'base de datos',
    Ollama: 'motor de IA local',
    GPU: 'tarjeta gráfica del servidor',
    SSOT: 'cifra oficial única',
    Zod: 'validación de datos',
    DAG: 'grafo de tareas encadenadas',
    ZTM: 'memoria sin gasto de tokens',
    'comandos npm/npx': 'órdenes de terminal',
    'vocabulario API': 'jerga de integración',
    infraestructura: 'nombres de servidor',
  };
  const lines: string[] = [];
  lines.push('## 4 · Jerga técnica que hoy ve el CEO en pantalla');
  lines.push('');
  if (ranking.length === 0) {
    lines.push('Sin jerga técnica detectada en el texto visible.');
    lines.push('');
    return lines;
  }
  lines.push('| Término en pantalla | Pantallas | Ejemplo de ruta | Traducción CEO propuesta |');
  lines.push('|---|---:|---|---|');
  for (const [term, count] of ranking) {
    const sample = model.routes.find((r) => r.jargon.includes(term));
    lines.push(
      `| ${esc(term)} | ${count} | ${sample === undefined ? '—' : `\`${sample.route}\``} | ${esc(translations[term] ?? 'definir glosa CEO')} |`,
    );
  }
  lines.push('');
  lines.push(
    `> Contact-Gate INV-12: toda pantalla del cockpit debe ofrecer salida humana a la Centralita oficial **${CENTRALITA}**.`,
  );
  lines.push('');
  return lines;
}

function renderUiNotes(model: Model): string[] {
  const lines: string[] = [];
  const loadingNoError = model.routes.filter(
    (r) => r.states.includes('cargando') && !r.states.includes('error'),
  );
  const noStates = model.routes.filter((r) => r.states.length === 0);
  const mocked = model.routes.filter((r) => r.counts.mock > 0);
  const brokenRoutes = model.routes.filter((r) => r.counts.broken > 0);
  const offNav = model.routes.filter((r) => r.surface !== 'módulo');

  const titles = new Map<string, string[]>();
  for (const route of model.routes) {
    const key = route.heroTitle ?? route.metadataTitle ?? '';
    if (key.length === 0) continue;
    const list = titles.get(key) ?? [];
    list.push(route.route);
    titles.set(key, list);
  }
  const duplicates = [...titles.entries()].filter(([, routes]) => routes.length > 1);
  const list = (routes: RouteModel[]): string =>
    routes.length === 0 ? '—' : routes.map((r) => `\`${r.route}\``).join(', ');

  lines.push('## 5 · Ajustes de UI detectados (para el rediseño)');
  lines.push('');
  lines.push(`- **Cargando sin error visible** (INV-18, el fallo también se pinta): ${list(loadingNoError)}.`);
  lines.push(`- **Sin estados declarados**: ${list(noStates)}.`);
  lines.push(`- **Botones maqueta** (sin handler o con dato aleatorio): ${list(mocked)}.`);
  lines.push(`- **Enlaces a destino inexistente**: ${list(brokenRoutes)}.`);
  lines.push(
    `- **Títulos duplicados entre pantallas**: ${duplicates.length === 0 ? '—' : duplicates.map(([t, r]) => `«${esc(t)}» → ${r.join(' / ')}`).join('; ')}.`,
  );
  lines.push(
    `- **Pantallas fuera del ribbon** (suplentes u ocultas): ${offNav.length === 0 ? '—' : offNav.map((r) => `\`${r.route}\` (${r.surface})`).join(', ')}.`,
  );
  lines.push('');
  return lines;
}

function renderBoundaries(model: Model): string[] {
  return [
    '## 6 · Fronteras de esta sonda (lo que NO está probado)',
    '',
    '- **Sin petición HTTP**: no se arranca la app ni se sondea endpoint alguno; la clasificación REAL depende de que el handler llame a `/api/**` en el código fuente, no de que hoy responda 200.',
    '- **Componentes hijos**: los de `src/components/**` se miden por separado (sección 3); una ruta puede heredar acciones REALES no replicadas en su tabla.',
    '- **Terceros**: Stripe Checkout, la Command Palette (Ctrl+K) y portales externos no se auditan en esta pasada.',
    `- **Datos estáticos derivados del SSOT**: scripts catalogados en la consola de rescate = ${ADMIN_SYSTEM_SCRIPTS.length}.`,
    `- **Veredicto de bloque** por conteo determinista: REAL si todo escribe · LOCAL si mezcla · ESTÁTICO si solo hay maqueta · ROTO si solo hay destinos inexistentes · NO MEDIDO si la pantalla no expone acciones (Server Component con datos en render). Pantallas medidas: ${model.routes.length}.`,
    '',
    '*Ningún dato de este informe se obtuvo de la base de datos ni de la red: todo se leyó en disco en esta sesión.*',
    '',
  ];
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 9 · COMPOSICIÓN Y PUNTO DE ENTRADA                                         */
/* ══════════════════════════════════════════════════════════════════════════ */

function render(model: Model): string {
  const lines: string[] = [];
  lines.push(...renderHeader(model));
  lines.push('## 1 · Inventario por ruta (una tabla por pantalla)');
  lines.push('');
  for (const route of model.routes) lines.push(...renderRouteBlock(route));
  lines.push(...renderCompiler(model.compiler));
  lines.push(...renderComponents(model.components));
  lines.push(...renderJargon(model));
  lines.push(...renderUiNotes(model));
  lines.push(...renderBoundaries(model));
  return lines.join('\n');
}

function main(): void {
  const routeSet = buildRouteSet();
  const apiSet = buildApiSet();
  const pageFiles = walk(ADMIN_DIR).filter((file) => path.basename(file) === 'page.tsx');
  const routes = pageFiles
    .map((file) => buildRouteModel(file, routeSet))
    .sort((a, b) => a.route.localeCompare(b.route));
  const compiler = buildCompilerModel(routeSet);
  const components = buildComponentModels();

  const model: Model = { routes, compiler, components, apiCount: apiSet.size };
  const report = `${render(model)}\n`;
  const lineCount = report.split('\n').length;

  fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  fs.writeFileSync(REPORT_FILE, report, 'utf8');

  const totals = countActions(routes.flatMap((r) => r.actions));
  const summary = {
    checkedAt: new Date().toISOString(),
    report: rel(REPORT_FILE),
    reportLines: lineCount,
    routes: routes.length,
    components: components.length,
    endpoints: apiSet.size,
    actions: totals,
  };

  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(
      `SIGMA://ACK · ADMIN_REALITY_MAP · rutas=${summary.routes} · componentes=${summary.components} · endpoints=${summary.endpoints} · real=${totals.real} local=${totals.local} mock=${totals.mock} roto=${totals.broken} · lineas=${lineCount} → ${rel(REPORT_FILE)}`,
    );
  }

  if (lineCount > 450) {
    console.error(`[AUDIT][FAIL] Informe de ${lineCount} líneas: supera el límite contractual de 450.`);
    process.exitCode = 1;
    return;
  }
  if (process.argv.includes('--strict') && totals.broken > 0) {
    console.error(`[AUDIT][FAIL] ${totals.broken} enlaces rotos en el cockpit.`);
    process.exitCode = 1;
    return;
  }
  process.exitCode = 0;
}

main();
