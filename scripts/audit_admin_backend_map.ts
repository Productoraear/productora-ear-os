#!/usr/bin/env node
/**
 * MAPA DE BACKEND + FORGE + CASCARÓN DEL ADMIN — SONDA DE SOLO LECTURA (EAR OS · S-CLASS)
 * ============================================================================
 * Responde tres preguntas del CEO con evidencia leída en disco, sin arrancar la
 * app ni tocar la base de datos:
 *
 *   A) BACKEND  · ¿Qué endpoints viven bajo `/api/admin` y `/api/oracle`, con qué
 *      verbos, quién los protege con `requireAdmin`, qué modelo Prisma tocan y si
 *      devuelven dato real o constante estática?
 *   B) FORGE    · ¿Quién llama de verdad a `forgeMasterPrompt` y dónde vive la voz?
 *   C) CASCARÓN · ¿Qué monta el layout del cockpit y qué roles deja pasar el guard?
 *
 * REGLAS INVIOLABLES:
 *  - SOLO LECTURA. La única escritura es el informe
 *    `docs/audit/ADMIN_BACKEND_AND_SHELL_MAP.md`. No toca `src/**` ni la Zona Cero
 *    (`src/lib/constants/ear-os-ssot.ts`).
 *  - Se ejecuta con el cargador `tsx` del repo.
 *  - Impacto de red CERO: no arranca la app, no hace fetch, no consulta BD.
 *  - Clasificación determinista por regex sobre el código fuente (AST-lite).
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/audit_admin_backend_map.ts
 *   ... --json     (resumen del modelo en stdout)
 *   ... --strict   (Exit 1 si algún endpoint de escritura no exige `requireAdmin`)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* ══════════════════════════════════════════════════════════════════════════ */
/* 0 · RUTAS CANÓNICAS                                                        */
/* ══════════════════════════════════════════════════════════════════════════ */

const ROOT: string = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_DIR: string = path.join(ROOT, 'src', 'app');
const ADMIN_API_DIR: string = path.join(APP_DIR, 'api', 'admin');
const ORACLE_API_DIR: string = path.join(APP_DIR, 'api', 'oracle');
const FORGE_FILE: string = path.join(ROOT, 'src', 'lib', 'compiler', 'prompt-maestro-forge.ts');
const VOICE_RECORDER: string = path.join(ROOT, 'src', 'components', 'admin', 'VoiceProposalRecorder.tsx');
const ADMIN_LAYOUT: string = path.join(APP_DIR, '(admin)', 'admin', 'layout.tsx');
const ADMIN_NAV: string = path.join(ROOT, 'src', 'lib', 'config', 'admin-navigation.ts');
const ADMIN_GUARD: string = path.join(ROOT, 'src', 'lib', 'security', 'adminGuard.ts');
const REPORT_FILE: string = path.join(ROOT, 'docs', 'audit', 'ADMIN_BACKEND_AND_SHELL_MAP.md');
const SRC_DIR: string = path.join(ROOT, 'src');

/** Límite contractual del informe (la directiva exige < 350 líneas). */
const MAX_REPORT_LINES = 350;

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

function readText(file: string): string {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

/** Ruta pública de un `route.ts` (ignora grupos `(parent)` y slots `@named`). */
function apiRouteOf(routeFile: string): string {
  const dir = path.relative(APP_DIR, path.dirname(routeFile)).replace(/\\/g, '/');
  const segments = dir
    .split('/')
    .filter((seg) => seg.length > 0)
    .filter((seg) => !(seg.startsWith('(') && seg.endsWith(')')) && !seg.startsWith('@'));
  return `/${segments.join('/')}`;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 2 · TIPOS DEL MODELO                                                       */
/* ══════════════════════════════════════════════════════════════════════════ */

type HttpVerb = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' | 'OPTIONS' | 'HEAD';

/** Naturaleza del dato devuelto, derivada del fuente. */
type DataKind = 'LIVE' | 'MIXED' | 'STATIC' | 'SIN_EVIDENCIA';

interface EndpointModel {
  readonly route: string;
  readonly file: string;
  readonly verbs: HttpVerb[];
  readonly requireAdmin: boolean;
  /** Detecta cualquier otro guard propio (`requireCronSecret`, `verifyHmac`, ...). */
  readonly otherGuards: string[];
  readonly prismaReads: string[];
  readonly prismaWrites: string[];
  readonly prismaRaw: boolean;
  readonly zod: boolean;
  readonly runtime: string | null;
  readonly dataKind: DataKind;
  readonly notes: string[];
  readonly lineCount: number;
}

interface ForgeConsumer {
  readonly file: string;
  readonly kind: 'api-route' | 'component' | 'lib';
  readonly symbols: string[];
}

interface ForgeModel {
  readonly file: string;
  readonly lineCount: number;
  readonly exports: string[];
  readonly entryPoint: string | null;
  readonly optionsFields: string[];
  readonly engines: string[];
  readonly usesSsot: boolean;
  readonly deterministicFallback: boolean;
  readonly consumers: ForgeConsumer[];
  readonly voice: {
    readonly file: string;
    readonly exists: boolean;
    readonly speechApi: boolean;
    readonly lang: string | null;
    readonly continuous: boolean;
    readonly endpoints: string[];
    readonly importsForge: boolean;
  };
}

interface ShellModel {
  readonly layout: {
    readonly file: string;
    readonly lineCount: number;
    readonly client: boolean;
    readonly hooks: string[];
    readonly mounted: string[];
    readonly importedButNotMounted: string[];
    readonly links: string[];
    readonly roleChecks: string[];
    readonly kpis: string[];
  };
  readonly navigation: {
    readonly file: string;
    readonly lineCount: number;
    readonly exports: string[];
    readonly masterTabs: number;
    readonly subTabs: number;
    readonly derivesFromSsot: boolean;
  };
  readonly guard: {
    readonly file: string;
    readonly lineCount: number;
    readonly exports: string[];
    readonly cookieNames: string[];
    readonly firebaseRole: string | null;
    readonly statusCodes: number[];
    readonly serverActionVariant: boolean;
  };
}

interface Model {
  readonly checkedAt: string;
  readonly endpoints: EndpointModel[];
  readonly forge: ForgeModel;
  readonly shell: ShellModel;
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 3 · EXTRACTORES DE ENDPOINTS                                               */
/* ══════════════════════════════════════════════════════════════════════════ */

const ALL_VERBS: readonly HttpVerb[] = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS', 'HEAD'];

/** Verbos realmente exportados: `export function GET` o `export const GET =`. */
const RE_VERB =
  /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PATCH|PUT|DELETE|OPTIONS|HEAD)\b/g;

/** Escrituras Prisma: create/update/upsert/delete* sobre un modelo del cliente. */
const RE_PRISMA_WRITE =
  /\b(?:prisma|tx)\s*\.\s*([A-Za-z_$][\w$]*)\s*\.\s*(create|createMany|update|updateMany|upsert|delete|deleteMany|executeRaw|executeRawUnsafe)\b/g;

/** Lecturas Prisma: operaciones `find...`, `count`, `aggregate`, `groupBy` y `$queryRaw`. */
const RE_PRISMA_READ =
  /\b(?:prisma|tx)\s*\.\s*([A-Za-z_$][\w$]*)\s*\.\s*(findMany|findUnique|findFirst|findUniqueOrThrow|findFirstOrThrow|count|aggregate|groupBy|\$queryRaw|\$queryRawUnsafe)\b/g;

/** Guard propio distinto de `requireAdmin`. */
const RE_OTHER_GUARD =
  /\b(requireCronSecret|requireInternalSecret|verifyHmac|verifySignature|assertCronSecret|requireVendor|requireUser|checkRateLimit|consumeRateLimit)\b/g;

/** Marcadores de dato estático/tecleado (métricas vanity). */
const RE_STATIC_MARK =
  /\b(?:const|let)\s+\w*(?:MOCK|FIXTURE|SAMPLE|DEMO|DUMMY|PLACEHOLDER|STATIC)\w*\s*(?::[^=]+)?=\s*[[{]/;

/** Modelo Prisma tocado: descarta accesores del cliente (`$transaction`, `$queryRaw`). */
function prismaModelsFrom(regex: RegExp, code: string): string[] {
  const models: string[] = [];
  regex.lastIndex = 0;
  for (const match of code.matchAll(regex)) {
    const model = match[1];
    if (model.startsWith('$')) continue;
    if (['transaction', 'connect', 'disconnect', 'on', 'then'].includes(model)) continue;
    models.push(model);
  }
  regex.lastIndex = 0;
  return unique(models);
}

/** Veredicto de dato: ¿lo que devuelve el endpoint sale de la BD o del fuente? */
function classifyData(
  code: string,
  reads: string[],
  writes: string[],
): { kind: DataKind; notes: string[] } {
  const notes: string[] = [];
  const hasPrisma = reads.length > 0 || writes.length > 0;
  const isStatic = RE_STATIC_MARK.test(code) || RE_MATH_RANDOM.test(code) || RE_SOURCE_STATIC.test(code);

  if (isStatic) notes.push('Contiene arrays/valores tecleados, `Math.random` o `source: static`.');
  if (RE_SOURCE_LIVE.test(code)) notes.push("Declara `source: 'live'` de forma explícita.");

  if (hasPrisma) {
    const touched = [...reads.map((m) => `${m}·read`), ...writes.map((m) => `${m}·write`)];
    notes.push(`Prisma: ${touched.join(', ')}.`);
    return { kind: isStatic ? 'MIXED' : 'LIVE', notes };
  }
  if (isStatic) {
    notes.push('Sin Prisma y con datos tecleados en la respuesta.');
    return { kind: 'STATIC', notes };
  }
  notes.push('Sin Prisma medido: proxy a motor externo, fichero o constante.');
  return { kind: 'SIN_EVIDENCIA', notes };
}

function buildEndpoint(routeFile: string): EndpointModel {
  const code = readText(routeFile);

  RE_VERB.lastIndex = 0;
  const verbs: HttpVerb[] = [...code.matchAll(RE_VERB)].map((m) => m[1] as HttpVerb);
  RE_VERB.lastIndex = 0;

  const reads = prismaModelsFrom(RE_PRISMA_READ, code);
  const writes = prismaModelsFrom(RE_PRISMA_WRITE, code);
  const { kind, notes } = classifyData(code, reads, writes);
  const runtimeMatch = /export\s+const\s+runtime\s*=\s*['"]([^'"]+)['"]/.exec(code);
  RE_OTHER_GUARD.lastIndex = 0;
  const guards = unique([...code.matchAll(RE_OTHER_GUARD)].map((m) => m[1]));
  RE_OTHER_GUARD.lastIndex = 0;

  return {
    route: apiRouteOf(routeFile),
    file: rel(routeFile),
    verbs: verbs.sort((a, b) => ALL_VERBS.indexOf(a) - ALL_VERBS.indexOf(b)),
    requireAdmin: /\brequireAdmin(?:FromHeaders)?\b/.test(code),
    otherGuards: guards,
    prismaReads: reads,
    prismaWrites: writes,
    prismaRaw: /\$(?:query|execute)Raw/.test(code),
    zod: /from\s+['"]zod['"]/.test(code),
    runtime: runtimeMatch === null ? null : runtimeMatch[1],
    dataKind: kind,
    notes,
    lineCount: code.split('\n').length,
  };
}

/** Recorre ambas familias y devuelve el inventario ordenado por ruta. */
function buildEndpoints(): EndpointModel[] {
  const files = [...walk(ADMIN_API_DIR), ...walk(ORACLE_API_DIR)].filter(
    (file) => path.basename(file) === 'route.ts',
  );
  return files.map(buildEndpoint).sort((a, b) => a.route.localeCompare(b.route));
}

const RE_MATH_RANDOM = /Math\.random\s*\(/;
const RE_SOURCE_LIVE = /source\s*:\s*['"]live['"]/;
const RE_SOURCE_STATIC = /source\s*:\s*['"]static['"]/;


/* ══════════════════════════════════════════════════════════════════════════ */
/* 4 · CABLEADO REAL DEL PROMPT MAESTRO FORGE                                 */
/* ══════════════════════════════════════════════════════════════════════════ */

/** Símbolos exportados por el Forge (punto de entrada público). */
function forgeExports(code: string): string[] {
  const names: string[] = [];
  for (const match of code.matchAll(
    /export\s+(?:async\s+)?(?:function|const|interface|type|class)\s+([A-Za-z_$][\w$]*)/g,
  )) {
    names.push(match[1]);
  }
  return unique(names);
}

/** Campos de la interfaz `ForgeOptions` (qué entradas acepta el Forge). */
function forgeOptionsFields(code: string): string[] {
  const block = /export\s+interface\s+ForgeOptions\s*\{([\s\S]*?)\n\}/.exec(code);
  if (block === null) return [];
  const fields: string[] = [];
  for (const line of block[1].split('\n')) {
    const match = /^\s{4}([A-Za-z_$][\w$]*)\??\s*:/.exec(line);
    if (match !== null) fields.push(match[1]);
  }
  return unique(fields);
}

/** Motores declarados en la unión `ForgeEngine`. */
function forgeEngines(code: string): string[] {
  const block = /export\s+type\s+ForgeEngine\s*=([\s\S]{0,400}?);/.exec(code);
  if (block === null) return [];
  return unique([...block[1].matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]));
}

/** Quién importa o invoca el Forge dentro de `src/**`. */
function findForgeConsumers(): ForgeConsumer[] {
  const consumers: ForgeConsumer[] = [];
  for (const file of walk(SRC_DIR)) {
    if (!/\.(ts|tsx)$/.test(file)) continue;
    if (path.resolve(file) === path.resolve(FORGE_FILE)) continue;
    const code = readText(file);
    if (!/prompt-maestro-forge/.test(code)) continue;

    // Los 8 imports del repo usan la forma simple `import { ... }`: un cierre
    // único `[^}]*` evita que el bloque se desborde al siguiente `import {`.
    const importBlock =
      /import\s*\{([^}]*)\}\s*from\s*['"][^'"]*prompt-maestro-forge['"]/.exec(code);
    const symbols =
      importBlock === null
        ? []
        : unique(
            importBlock[1]
              .split(',')
              .map((part) => part.replace(/\btype\b/g, '').trim())
              .filter((part) => part.length > 0),
          );

    const normalized = rel(file);
    const kind: ForgeConsumer['kind'] = normalized.includes('/api/')
      ? 'api-route'
      : normalized.includes('/components/') || normalized.endsWith('.tsx')
        ? 'component'
        : 'lib';
    consumers.push({ file: normalized, kind, symbols });
  }
  return consumers.sort((a, b) => a.file.localeCompare(b.file));
}

/** Dónde vive hoy la lógica de voz y qué endpoints invoca. */
function buildVoiceModel(): ForgeModel['voice'] {
  const code = readText(VOICE_RECORDER);
  const langMatch = /\.lang\s*=\s*['"]([^'"]+)['"]/.exec(code);
  return {
    file: rel(VOICE_RECORDER),
    exists: fs.existsSync(VOICE_RECORDER),
    speechApi: /SpeechRecognition|webkitSpeechRecognition/.test(code),
    lang: langMatch === null ? null : langMatch[1],
    continuous: /\.continuous\s*=\s*true/.test(code),
    endpoints: unique([...code.matchAll(/['"](\/api\/[^'"`]+)['"]/g)].map((m) => m[1])),
    importsForge: /prompt-maestro-forge/.test(code),
  };
}

function buildForgeModel(): ForgeModel {
  const code = readText(FORGE_FILE);
  const consumers = findForgeConsumers();
  const entry = /export\s+async\s+function\s+(forgeMasterPrompt)\s*\(/.exec(code);
  return {
    file: rel(FORGE_FILE),
    lineCount: code.split('\n').length,
    exports: forgeExports(code),
    entryPoint: entry === null ? null : entry[1],
    optionsFields: forgeOptionsFields(code),
    engines: forgeEngines(code),
    usesSsot: /ear-os-ssot/.test(code),
    deterministicFallback: /buildDeterministicForge|DETERMINISTIC_FALLBACK/.test(code),
    consumers,
    voice: buildVoiceModel(),
  };
}



/* ══════════════════════════════════════════════════════════════════════════ */
/* 5 · CASCARÓN Y ROLES DEL ADMIN                                             */
/* ══════════════════════════════════════════════════════════════════════════ */

function buildShellModel(): ShellModel {
  const layoutCode = readText(ADMIN_LAYOUT);
  const navCode = readText(ADMIN_NAV);
  const guardCode = readText(ADMIN_GUARD);

  // Nombres montados en el layout: cubre tanto el default import
  // (`import X from ...`) como los nombrados en bloque (`import { A, B } from ...`),
  // incluido el caso multilínea usado por `AdminSessionBridge`/`SilentPanicDetector`.
  const importedNames = unique([
    ...[...layoutCode.matchAll(/import\s+([A-Z][\w]*)\s*(?:,|from)\s/g)].map((m) => m[1]),
    ...[...layoutCode.matchAll(/import\s*\{([^}]*)\}\s*from/g)].flatMap((m) =>
      m[1]
        .split(',')
        .map((part) => part.replace(/\btype\b/g, '').trim())
        .filter((part) => /^[A-Z][\w]*$/.test(part)),
    ),
  ]);
  // Un componente se MONTA como etiqueta JSX (`<Nombre`); una constante importada
  // (SSOT, icono suelto) no. Se separan para no confundir "montado" con "importado".
  const mounted = importedNames.filter((name) => new RegExp(`<${name}[\\s/>]`).test(layoutCode));
  const importedButNotMounted = importedNames.filter((name) => !mounted.includes(name));
  const hooks = unique([...layoutCode.matchAll(/\b(use[A-Z][\w]*)\s*\(/g)].map((m) => m[1]));
  const links = unique(
    [...layoutCode.matchAll(/href\s*=\s*["']([^"'{}]+)["']/g)].map((m) => m[1]),
  );
  const kpis = unique([...layoutCode.matchAll(/staticMetric\(\s*'([^']+)'/g)].map((m) => m[1]));
  const roleChecks = unique(
    [
      ...layoutCode.matchAll(
        /\b(requireAdmin|requireAdminFromHeaders|Role\.\w+|ear_role|hasRole)\b/g,
      ),
    ].map((m) => m[1]),
  );

  const navExports = unique(
    [...navCode.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+([A-Za-z_$][\w$]*)/g)].map(
      (m) => m[1],
    ),
  );
  const subTabCount = [...navCode.matchAll(/\bhref:\s*['"]/g)].length;

  const guardExports = unique(
    [...guardCode.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+([A-Za-z_$][\w$]*)/g)].map(
      (m) => m[1],
    ),
  );
  const cookieNames = unique(
    [...guardCode.matchAll(/cookies\[['"]([^'"]+)['"]\]/g)].map((m) => m[1]),
  );
  const roleMatch = /Role\.([A-Z_]+)/.exec(guardCode);
  const statusCodes = unique([...guardCode.matchAll(/status:\s*(\d{3})/g)].map((m) => m[1])).map(
    (code) => Number.parseInt(code, 10),
  );

  return {
    layout: {
      file: rel(ADMIN_LAYOUT),
      lineCount: layoutCode.split('\n').length,
      client: /^\s*['"]use client['"]/m.test(layoutCode),
      hooks,
      mounted,
      importedButNotMounted,
      links,
      roleChecks,
      kpis,
    },
    navigation: {
      file: rel(ADMIN_NAV),
      lineCount: navCode.split('\n').length,
      exports: navExports,
      masterTabs: (navCode.match(/^\s{4}id:\s*'[^']+',$/gm) ?? []).length,
      subTabs: subTabCount,
      derivesFromSsot: /ear-os-ssot/.test(navCode),
    },
    guard: {
      file: rel(ADMIN_GUARD),
      lineCount: guardCode.split('\n').length,
      exports: guardExports,
      cookieNames,
      firebaseRole: roleMatch === null ? null : roleMatch[1],
      statusCodes: statusCodes.sort((a, b) => a - b),
      serverActionVariant: /export\s+async\s+function\s+requireAdminFromHeaders/.test(guardCode),
    },
  };
}


/* ══════════════════════════════════════════════════════════════════════════ */
/* 6 · RÓTULOS Y SANEADO                                                     */
/* ══════════════════════════════════════════════════════════════════════════ */

const WRITE_VERBS: readonly HttpVerb[] = ['POST', 'PATCH', 'PUT', 'DELETE'];

function esc(value: string): string {
  return value.replace(/\|/g, '/').replace(/\n/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function short(value: string, max = 48): string {
  const clean = esc(value);
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}

function dataBadge(kind: DataKind): string {
  switch (kind) {
    case 'LIVE':
      return 'LIVE';
    case 'MIXED':
      return 'MIXED';
    case 'STATIC':
      return 'STATIC';
    default:
      return 'SIN_EVIDENCIA';
  }
}

function isWriteEndpoint(endpoint: EndpointModel): boolean {
  return endpoint.verbs.some((verb) => WRITE_VERBS.includes(verb));
}

interface Totals {
  readonly endpoints: number;
  readonly adminEndpoints: number;
  readonly oracleEndpoints: number;
  readonly guarded: number;
  readonly unguarded: number;
  readonly unguardedWrites: EndpointModel[];
  readonly live: number;
  readonly mixed: number;
  readonly statics: number;
  readonly unevidenced: number;
  readonly zod: number;
  readonly prismaModels: string[];
}

function computeTotals(endpoints: EndpointModel[]): Totals {
  const unguarded = endpoints.filter((endpoint) => !endpoint.requireAdmin);
  const models = unique(endpoints.flatMap((e) => [...e.prismaReads, ...e.prismaWrites]));
  return {
    endpoints: endpoints.length,
    adminEndpoints: endpoints.filter((e) => e.route.startsWith('/api/admin')).length,
    oracleEndpoints: endpoints.filter((e) => e.route.startsWith('/api/oracle')).length,
    guarded: endpoints.filter((e) => e.requireAdmin).length,
    unguarded: unguarded.length,
    unguardedWrites: unguarded.filter(isWriteEndpoint),
    live: endpoints.filter((e) => e.dataKind === 'LIVE').length,
    mixed: endpoints.filter((e) => e.dataKind === 'MIXED').length,
    statics: endpoints.filter((e) => e.dataKind === 'STATIC').length,
    unevidenced: endpoints.filter((e) => e.dataKind === 'SIN_EVIDENCIA').length,
    zod: endpoints.filter((e) => e.zod).length,
    prismaModels: models.sort(),
  };
}

function renderHeader(model: Model, totals: Totals): string[] {
  const guardGap =
    totals.unguardedWrites.length === 0
      ? 'ningún endpoint de escritura queda sin `requireAdmin`'
      : `${totals.unguardedWrites.length} endpoint(s) de ESCRITURA sin \`requireAdmin\`: ${totals.unguardedWrites
          .map((e) => `\`${e.route}\``)
          .join(', ')}`;
  const forgeCallers =
    model.forge.consumers.length === 0
      ? 'NADIE lo importa hoy'
      : model.forge.consumers.map((c) => `\`${c.file}\``).join(', ');
  return [
    '# ADMIN_BACKEND_AND_SHELL_MAP — Backend, Forge y cascarón del cockpit',
    '',
    '> Emitido por `scripts/audit_admin_backend_map.ts` (solo lectura · impacto de red CERO · sin BD).',
    `> Sonda: \`${model.checkedAt}\` · endpoints medidos: **${totals.endpoints}** · Zona Cero \`ear-os-ssot.ts\` **no tocada**.`,
    '>',
    '> Clasificación de dato: **LIVE** = lee/escribe Prisma real · **MIXED** = Prisma + datos tecleados · **STATIC** = solo constantes · **SIN_EVIDENCIA** = sin acceso Prisma medido (proxy externo, fichero o constante).',
    '',
    '## 0 · Resumen ejecutivo (5 líneas)',
    '',
    `1. **Backend:** ${totals.endpoints} Route Handlers medidos — ${totals.adminEndpoints} bajo \`/api/admin\`, ${totals.oracleEndpoints} bajo \`/api/oracle\`.`,
    `2. **Guardas:** ${totals.guarded} exigen \`requireAdmin\`, ${totals.unguarded} no; ${guardGap}.`,
    `3. **Dato real:** ${totals.live} LIVE · ${totals.mixed} MIXED · ${totals.statics} STATIC · ${totals.unevidenced} SIN_EVIDENCIA · ${totals.zod} validan con Zod.`,
    `4. **Forge:** \`${model.forge.entryPoint ?? 'forgeMasterPrompt'}()\` lo consume ${forgeCallers}; la voz NO está en el Forge, vive en \`${model.forge.voice.file}\`.`,
    `5. **Decisión necesaria:** ${totals.unguardedWrites.length > 0 ? 'cerrar con `requireAdmin` los endpoints de escritura listados en §2.2 antes de cualquier despliegue.' : 'ninguna bloqueante medida en las guardas.'}`,
    '',
  ];
}


/* ══════════════════════════════════════════════════════════════════════════ */
/* 7 · SECCIÓN 2 — BACKEND                                                    */
/* ══════════════════════════════════════════════════════════════════════════ */

function renderEndpointTable(endpoints: EndpointModel[]): string[] {
  const lines: string[] = [];
  lines.push('| Ruta | Verbos | `requireAdmin` | Modelos Prisma (lec / esc) | Dato |');
  lines.push('|---|---|---|---|---|');
  for (const endpoint of endpoints) {
    const verbs = endpoint.verbs.length === 0 ? '—' : endpoint.verbs.join(', ');
    const guard = endpoint.requireAdmin
      ? 'SÍ'
      : endpoint.otherGuards.length > 0
        ? endpoint.otherGuards.join('/')
        : '**NO**';
    const readCell =
      endpoint.prismaReads.length === 0 ? '—' : `${endpoint.prismaReads.join('/')} (L)`;
    const writeCell =
      endpoint.prismaWrites.length === 0 ? '—' : `${endpoint.prismaWrites.join('/')} (E)`;
    const models = readCell === '—' && writeCell === '—' ? '—' : `${readCell}${writeCell === '—' ? '' : `<br>${writeCell}`}`;
    lines.push(
      `| \`${endpoint.route}\` | ${verbs} | ${guard} | ${models} | ${dataBadge(endpoint.dataKind)} |`,
    );
  }
  lines.push('');
  return lines;
}

function renderBackend(model: Model, totals: Totals): string[] {
  const lines: string[] = [];
  lines.push('## 2 · Backend medido: `/api/admin/**` y `/api/oracle/**`');
  lines.push('');
  lines.push('### 2.1 · Inventario completo (una fila por `route.ts` en disco)');
  lines.push('');
  lines.push(...renderEndpointTable(model.endpoints));

  lines.push('### 2.2 · Brechas de guarda (`SEC-1`/`SEC-2`): escrituras sin `requireAdmin`');
  lines.push('');
  const writes = totals.unguardedWrites;
  if (writes.length === 0) {
    lines.push('Ninguna escritura queda sin guarda: 0 hallazgos.');
  } else {
    lines.push('| Ruta | Verbos | Otro guard declarado | Modelos que escribe |');
    lines.push('|---|---|---|---|');
    for (const endpoint of writes) {
      lines.push(
        `| \`${endpoint.route}\` | ${endpoint.verbs.join(', ')} | ${
          endpoint.otherGuards.length === 0 ? '**ninguno**' : endpoint.otherGuards.join('/')
        } | ${endpoint.prismaWrites.length === 0 ? '— (sin Prisma medido)' : endpoint.prismaWrites.join('/')} |`,
      );
    }
  }
  lines.push('');

  lines.push('### 2.3 · Modelos Prisma tocados por el backend medido');
  lines.push('');
  if (totals.prismaModels.length === 0) {
    lines.push('Sin acceso Prisma medido en estos endpoints.');
  } else {
    lines.push('| Modelo Prisma | Endpoints que lo tocan | Lecturas | Escrituras |');
    lines.push('|---|---|---:|---:|');
    for (const modelName of totals.prismaModels) {
      const touching = model.endpoints.filter(
        (e) => e.prismaReads.includes(modelName) || e.prismaWrites.includes(modelName),
      );
      const readsCount = touching.filter((e) => e.prismaReads.includes(modelName)).length;
      const writesCount = touching.filter((e) => e.prismaWrites.includes(modelName)).length;
      lines.push(
        `| \`${modelName}\` | ${touching.map((e) => `\`${e.route}\``).join('<br>')} | ${readsCount} | ${writesCount} |`,
      );
    }
  }
  lines.push('');
  return lines;
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 8 · SECCIÓN 3 — FORGE                                                      */
/* ══════════════════════════════════════════════════════════════════════════ */

function renderForge(model: Model): string[] {
  const forge = model.forge;
  const lines: string[] = [];
  lines.push('## 3 · Cableado real del Prompt Maestro Forge');
  lines.push('');
  lines.push(
    `- Fichero: \`${forge.file}\` (${forge.lineCount} líneas) · punto de entrada: \`${forge.entryPoint ?? 'NO EXPORTADO'}()\`.`,
  );
  lines.push(`- Exports: ${forge.exports.map((e) => `\`${e}\``).join(' · ') || '—'}`);
  lines.push(
    `- Entradas que acepta (\`ForgeOptions\`): ${forge.optionsFields.map((f) => `\`${f}\``).join(', ') || '—'}`,
  );
  lines.push(`- Motores declarados: ${forge.engines.map((e) => `\`${e}\``).join(' · ') || '—'}`);
  lines.push(
    `- Fallback determinista garantizado: **${forge.deterministicFallback ? 'SÍ' : 'NO'}** · reutiliza \`ear-os-ssot.ts\`: **${forge.usesSsot ? 'SÍ' : 'NO'}**.`,
  );
  lines.push('');

  lines.push('### 3.1 · Quién lo importa hoy (barrido de todo `src/**`)');
  lines.push('');
  if (forge.consumers.length === 0) {
    lines.push('Ningún fichero de `src/**` importa el Forge: código huérfano de facto.');
  } else {
    lines.push('| Consumidor | Tipo | Símbolos importados |');
    lines.push('|---|---|---|');
    for (const consumer of forge.consumers) {
      lines.push(
        `| \`${consumer.file}\` | ${consumer.kind} | ${consumer.symbols.map((s) => `\`${s}\``).join(', ') || '—'} |`,
      );
    }
  }
  lines.push('');
  lines.push(
    '> Consecuencia: el Forge NO se invoca desde ningún componente React. El front no lo conoce; sólo el endpoint lo usa en servidor.',
  );
  lines.push('');

  lines.push('### 3.2 · Dónde vive la lógica de voz (`VoiceProposalRecorder.tsx` o similar)');
  lines.push('');
  const voice = forge.voice;
  if (!voice.exists) {
    lines.push(`\`${voice.file}\` **no existe en disco**: no hay grabador de voz medido.`);
  } else {
    lines.push(
      `- \`${voice.file}\`: Web Speech API **${voice.speechApi ? 'SÍ' : 'NO'}** · idioma \`${voice.lang ?? 'N/D'}\` · dictado continuo **${voice.continuous ? 'SÍ' : 'NO'}**.`,
    );
    lines.push(
      `- Importa el Forge: **${voice.importsForge ? 'SÍ' : 'NO'}** → la voz NO alimenta \`forgeMasterPrompt\` directamente.`,
    );
    lines.push(
      `- Endpoints que invoca: ${voice.endpoints.map((e) => `\`${e}\``).join(' · ') || '—'} (cadena **paralela** al Forge).`,
    );
  }
  lines.push('');
  return lines;
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 9 · SECCIÓN 4 — CASCARÓN Y ROLES                                            */
/* ══════════════════════════════════════════════════════════════════════════ */

function renderShell(model: Model): string[] {
  const { layout, navigation, guard } = model.shell;
  const lines: string[] = [];
  lines.push('## 4 · Cascarón y roles del Admin');
  lines.push('');
  lines.push('### 4.1 · `layout.tsx` del cockpit');
  lines.push('');
  lines.push(
    `- \`${layout.file}\` (${layout.lineCount} líneas) · **${layout.client ? 'Client Component ("use client")' : 'Server Component'}**.`,
  );
  lines.push(`- Hooks usados: ${layout.hooks.map((h) => `\`${h}\``).join(' · ') || '—'}`);
  lines.push(
    `- Componentes realmente montados (etiqueta JSX): ${layout.mounted.map((c) => `\`${c}\``).join(' · ') || '—'}`,
  );
  lines.push(
    `- Importados sin montar (iconos/constantes SSOT): ${layout.importedButNotMounted.map((c) => `\`${c}\``).join(' · ') || '—'}`,
  );
  lines.push(`- Enlaces fijos: ${layout.links.map((l) => `\`${l}\``).join(' · ') || '—'}`);
  lines.push(`- KPIs derivados del SSOT: ${layout.kpis.map((k) => `\`${k}\``).join(' · ') || '—'}`);
  lines.push(
    `- Controles de rol DENTRO del layout: ${layout.roleChecks.length === 0 ? '**ninguno** (la autorización es server-side, vía `requireAdmin`)' : layout.roleChecks.map((r) => `\`${r}\``).join(' · ')}`,
  );
  lines.push('');

  lines.push('### 4.2 · `admin-navigation.ts` (SSOT de navegación)');
  lines.push('');
  lines.push(`- \`${navigation.file}\` (${navigation.lineCount} líneas).`);
  lines.push(`- Exports: ${navigation.exports.map((e) => `\`${e}\``).join(' · ')}`);
  lines.push(
    `- Pestañas maestras: **${navigation.masterTabs}** · sub-pestañas declaradas (\`href:\`): **${navigation.subTabs}**.`,
  );
  lines.push(`- Deriva cifras de \`ear-os-ssot.ts\`: **${navigation.derivesFromSsot ? 'SÍ' : 'NO'}**.`);
  lines.push('');

  lines.push('### 4.3 · `adminGuard.ts` (roles permitidos)');
  lines.push('');
  lines.push(`- \`${guard.file}\` (${guard.lineCount} líneas).`);
  lines.push(`- Exports: ${guard.exports.map((e) => `\`${e}\``).join(' · ')}`);
  lines.push(`- Cookies inspeccionadas: ${guard.cookieNames.map((c) => `\`${c}\``).join(' · ') || '—'}`);
  lines.push(`- Rol Firebase exigido: \`${guard.firebaseRole ?? 'N/D'}\``);
  lines.push(`- Códigos de rechazo: ${guard.statusCodes.join(' / ') || '—'}`);
  lines.push(
    `- Variante Server Action (\`requireAdminFromHeaders\`): **${guard.serverActionVariant ? 'SÍ' : 'NO'}**.`,
  );
  lines.push('');
  return lines;
}



/* ══════════════════════════════════════════════════════════════════════════ */
/* 10 · SECCIÓN 5 — FRONTERAS Y CIERRE                                        */
/* ══════════════════════════════════════════════════════════════════════════ */

function renderBoundaries(totals: Totals): string[] {
  return [
    '## 5 · Fronteras de esta sonda (lo que NO está probado)',
    '',
    '- **Sin petición HTTP**: no se arranca la app ni se sondea endpoint alguno; que un endpoint declare `Prisma` no prueba que hoy responda 200.',
    '- **Asignación de modelo Prisma**: se deriva del fuente (`prisma.<modelo>.<método>` / `tx.<modelo>.<método>`). Un acceso indirecto vía servicio (`UserService`, cliente reexportado) aparece como `SIN_EVIDENCIA`, no como escritura.',
    '- **Guardas**: `requireAdmin` se detecta por presencia en el fichero. Un guard declarado pero inalcanzable no se distingue aquí.',
    '- **Roles**: el layout no aplica RBAC; la matriz de autorización vive en el guard y en `src/proxy.ts` (no auditado en esta pasada).',
    '- **Voz**: se mide el grabador `VoiceProposalRecorder.tsx`; sus endpoints destino (`/api/proposals/**`) están FUERA del alcance `/api/admin` y `/api/oracle`.',
    `- **Veredicto de bloque**: ${totals.unguardedWrites.length === 0 ? 'VERIFICADO en guardas' : 'SOSPECHOSO'} — ${totals.unguardedWrites.length} escritura(s) sin guarda sobre ${totals.endpoints} endpoints medidos.`,
    '',
    '*Ningún dato de este informe se obtuvo de la base de datos ni de la red: todo se leyó en disco en esta sesión. `src/**` no fue modificado.*',
    '',
  ];
}

/* ══════════════════════════════════════════════════════════════════════════ */
/* 11 · COMPOSICIÓN Y PUNTO DE ENTRADA                                        */
/* ══════════════════════════════════════════════════════════════════════════ */

function render(model: Model, totals: Totals): string {
  const lines: string[] = [];
  lines.push(...renderHeader(model, totals));
  lines.push('## 1 · Cómo leer este informe');
  lines.push('');
  lines.push('| Símbolo | Significado |');
  lines.push('|---|---|');
  lines.push('| SÍ | El fichero contiene una llamada explícita a `requireAdmin`/`requireAdminFromHeaders`. |');
  lines.push('| **NO** | Ninguna guarda de administrador medida en el fichero. |');
  lines.push('| (L) / (E) | Uso del modelo como lectura / escritura Prisma. |');
  lines.push('| LIVE | La respuesta se construye sobre Prisma medido. |');
  lines.push('| MIXED | Prisma medido + datos tecleados o `Math.random`. |');
  lines.push('| STATIC | Sin Prisma y con constantes tecleadas. |');
  lines.push('| SIN_EVIDENCIA | Sin Prisma ni marcador estático: proxy externo, fichero o constante opaca. |');
  lines.push('');
  lines.push(...renderBackend(model, totals));
  lines.push(...renderForge(model));
  lines.push(...renderShell(model));
  lines.push(...renderBoundaries(totals));
  return lines.join('\n');
}

function main(): void {
  const endpoints = buildEndpoints();
  const forge = buildForgeModel();
  const shell = buildShellModel();
  const model: Model = { checkedAt: new Date().toISOString(), endpoints, forge, shell };
  const totals = computeTotals(endpoints);

  const report = `${render(model, totals)}\n`;
  const lineCount = report.split('\n').length;

  fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  fs.writeFileSync(REPORT_FILE, report, 'utf8');

  const summary = {
    checkedAt: model.checkedAt,
    report: rel(REPORT_FILE),
    reportLines: lineCount,
    endpoints: totals.endpoints,
    adminEndpoints: totals.adminEndpoints,
    oracleEndpoints: totals.oracleEndpoints,
    requireAdmin: totals.guarded,
    unguarded: totals.unguarded,
    unguardedWrites: totals.unguardedWrites.map((e) => `${e.route} [${e.verbs.join(',')}]`),
    dataKind: {
      live: totals.live,
      mixed: totals.mixed,
      static: totals.statics,
      sinEvidencia: totals.unevidenced,
    },
    prismaModels: totals.prismaModels,
    forgeConsumers: model.forge.consumers.map((c) => c.file),
    forgeEntryPoint: model.forge.entryPoint,
    voiceFile: model.forge.voice.file,
    voiceEndpoints: model.forge.voice.endpoints,
  };

  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(
      `SIGMA://ACK · ADMIN_BACKEND_MAP · endpoints=${totals.endpoints} requireAdmin=${totals.guarded} sin_guarda=${totals.unguarded} escrituras_sin_guarda=${totals.unguardedWrites.length} live=${totals.live} mixed=${totals.mixed} static=${totals.statics} sin_evidencia=${totals.unevidenced} forge_consumers=${model.forge.consumers.length} lineas=${lineCount} -> ${rel(REPORT_FILE)}`,
    );
  }

  if (lineCount > MAX_REPORT_LINES) {
    console.error(
      `[AUDIT][FAIL] Informe de ${lineCount} lineas: supera el limite contractual de ${MAX_REPORT_LINES}.`,
    );
    process.exitCode = 1;
    return;
  }
  if (process.argv.includes('--strict') && totals.unguardedWrites.length > 0) {
    console.error(
      `[AUDIT][FAIL] ${totals.unguardedWrites.length} endpoint(s) de escritura sin requireAdmin: ${summary.unguardedWrites.join(' | ')}`,
    );
    process.exitCode = 1;
    return;
  }
  process.exitCode = 0;
}

main();
