#!/usr/bin/env node
'use strict';

/**
 * EAR OS — GRAFO FORENSE DINAMICO DE ARCHIVOS Y DESCONEXIONES (TIER-1)
 * Sin limites artificiales por tamano o numero de capacidades.
 * El peso y las lineas se registran como dato forense, nunca como penalizacion.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = process.cwd();
const INCLUDE_DATA = process.argv.includes('--include-data');

const SCAN_ROOTS = ['src', 'prisma', 'scripts'];
const EXCLUDE_DIRS = new Set([
  'node_modules', '.next', '.git', 'dist', 'build',
  'ALMACEN_DE_CUARENTENA_6M', 'legacy_brain_dump', 'adn_vault', 'adn_vault_staging',
]);
const ALLOWED_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.cjs', '.mjs', '.prisma', '.sql', '.json']);

const NEXT_ENTRY_FILES = new Set([
  'page.tsx', 'page.ts', 'page.jsx', 'page.js',
  'route.ts', 'route.js',
  'layout.tsx', 'layout.ts', 'template.tsx', 'template.ts',
  'loading.tsx', 'error.tsx', 'global-error.tsx', 'not-found.tsx',
  'default.tsx', 'sitemap.ts', 'robots.ts', 'manifest.ts',
  'opengraph-image.tsx', 'twitter-image.tsx', 'icon.tsx', 'apple-icon.tsx',
  'middleware.ts', 'instrumentation.ts',
]);

const REPORTS_DIR = path.join(ROOT, 'reports');
const ARCH_DIR = path.join(ROOT, 'docs', 'architecture');
const OUT_JSON = path.join(REPORTS_DIR, 'FORENSIC_PUZZLE_GRAPH.json');
const OUT_MD = path.join(ARCH_DIR, 'GRAFO_DESCONEXIONES_DINAMICO.md');

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (EXCLUDE_DIRS.has(entry.name)) continue;
    if (!INCLUDE_DATA && dir.endsWith(`${path.sep}src`) && entry.name === 'data') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (ALLOWED_EXTS.has(ext)) out.push(full);
    }
  }
  return out;
}

function toPosixRel(absPath) {
  return path.relative(ROOT, absPath).split(path.sep).join('/');
}

function detectLanguage(ext, rel) {
  if (rel.endsWith('.d.ts')) return 'TypeScript Declarations';
  switch (ext) {
    case '.ts': return 'TypeScript';
    case '.tsx': return 'TypeScript + React JSX';
    case '.js': return 'JavaScript';
    case '.jsx': return 'JavaScript + React JSX';
    case '.cjs': return 'Node.js CommonJS';
    case '.mjs': return 'Node.js ESM';
    case '.prisma': return 'Prisma Schema';
    case '.sql': return 'SQL';
    case '.json': return 'JSON';
    default: return 'Desconocido';
  }
}

function classifyCategory(rel, content) {
  const base = path.posix.basename(rel);
  if (/^src\/app\/api\/.*\/route\.(ts|js)$/.test(rel)) return 'API_ROUTE';
  if (/^src\/app\/.*\/page\.(tsx|ts|jsx|js)$/.test(rel)) return 'UI_PAGE';
  if (/^src\/app\/.*\/layout\.(tsx|ts)$/.test(rel)) return 'UI_LAYOUT';
  if (rel.startsWith('src/app/') && NEXT_ENTRY_FILES.has(base)) return 'NEXT_FRAMEWORK_ENTRY';
  if (rel.includes('ear-os-ssot') || rel.includes('ssotIntegrityGuard') || rel.includes('/security/')) return 'SSOT_SECURITY';
  if (rel.startsWith('prisma/') || rel.endsWith('.sql')) return 'DATA_SCHEMA';
  if (rel.startsWith('scripts/')) return 'SCRIPT_OPS';
  if (rel.endsWith('.d.ts')) return 'TYPE_DECLARATION';
  if (rel.endsWith('.json')) return 'CONFIG_DATA_JSON';
  if (/^\s*['"]use client['"];?/m.test(content)) return 'UI_CLIENT';
  if (rel.startsWith('src/components/') || rel.includes('/ui/')) return 'UI_SERVER';
  if (rel.startsWith('src/lib/') || rel.startsWith('src/features/') || rel.startsWith('src/services/')) return 'ENGINE_LIB';
  return 'MODULE_OTHER';
}

function routeFromAppPath(rel) {
  if (!rel.startsWith('src/app/')) return null;
  const parts = rel.replace(/^src\/app\//, '').split('/');
  const file = parts[parts.length - 1];
  if (!NEXT_ENTRY_FILES.has(file)) return null;
  const segments = parts.slice(0, -1).filter((s) => !(s.startsWith('(') && s.endsWith(')')));
  return '/' + segments.join('/');
}

function inferExpectedTarget(rel, content) {
  const txt = `${rel} ${content.slice(0, 2000)}`.toLowerCase();
  if (/presupuesto|blackbox|tinder|sovereignbudget/.test(txt)) return '/presupuesto';
  if (/seating|mesa|comensal|alergeno/.test(txt)) return '/seating-planner';
  if (/ezkertza|otzarreta|derio|asador/.test(txt)) return '/ezkertza-berria';
  if (/vimume|alzheimer|neuro|residen/.test(txt)) return '/vimume';
  if (/licitacion|b2g|lcsp|ayuntamiento|dir3/.test(txt)) return '/licitaciones/expediente';
  if (/solista|edwin|mariachi|artista/.test(txt)) return '/artistas/edwin-agudelo';
  if (/proveedor|finca|catering|blur-lock/.test(txt)) return '/proveedores';
  if (/admin|cockpit|sentinel|treasury/.test(txt)) return '/admin';
  if (/stripe|checkout|webhook|payment|price-lock/.test(txt)) return '/api/payments/checkout';
  if (/concierge|astra|rag|chat/.test(txt)) return '/api/agents/chat';
  return 'Nucleo interno / libreria compartida';
}

function extractImports(content) {
  const refs = [];
  const patterns = [
    /(?:import|export)\s+[\s\S]*?\s+from\s+['"]([^'"]+)['"]/g,
    /import\s+['"]([^'"]+)['"]/g,
    /import\s*\\(\s*['"]([^'"]+)['"]\s*\\)/g,
    /require\s*\\(\s*['"]([^'"]+)['"]\s*\\)/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(content)) !== null) {
      if (m && typeof m[1] === 'string') refs.push(m[1]);
    }
  }
  return refs;
}

function resolveInternalImport(fromRel, spec, allFilesSet) {
  if (typeof spec !== 'string') return null;
  let base = null;
  if (spec.startsWith('@/')) {
    base = 'src/' + spec.slice(2);
  } else if (spec.startsWith('.')) {
    base = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
  } else {
    return null;
  }

  const candidates = [
    base,
    `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, `${base}.cjs`, `${base}.mjs`, `${base}.json`,
    `${base}/index.ts`, `${base}/index.tsx`, `${base}/index.js`, `${base}/index.jsx`,
  ];
  for (const c of candidates) {
    if (allFilesSet.has(c)) return c;
  }
  return null;
}

function evaluateFile(rel, content, inDegree, outEdges) {
  const bytes = Buffer.byteLength(content, 'utf8');
  const lines = content.split(/\r?\n/).length;
  const ext = path.extname(rel).toLowerCase();
  const baseName = path.posix.basename(rel);
  const language = detectLanguage(ext, rel);
  const category = classifyCategory(rel, content);
  const isCode = ['.ts', '.tsx', '.js', '.jsx', '.cjs', '.mjs'].includes(ext) && !rel.endsWith('.d.ts');

  const isClient = /^\s*['"]use client['"];?/m.test(content);
  const anyMatches = isCode ? (content.match(/(?::\s*any\b|<any>|\bas\s+any\b)/g) || []).length : 0;
  const usesZod = /\bzod\b|z\.object\(|z\.string\(/.test(content);
  const usesFetch = /\bfetch\s*\(/.test(content);
  const hasAbortTimeout = /AbortController|AbortSignal\.timeout/.test(content);
  const usesSsot = /ear-os-ssot/.test(content);
  const exposesSecretInClient = isClient && /(STRIPE_SECRET_KEY|POSTGRES_PRISMA_URL|node:crypto)/.test(content);
  const leaksTechJargonInPublicUi =
    (category === 'UI_PAGE' || category === 'UI_CLIENT' || category === 'UI_SERVER') &&
    !rel.includes('/admin') &&
    /(Price-Lock SHA-256|Split Soberano 80\/10\/10|Split 80\/10\/10|PENDING_ACK|Hub M[eé]ntrida|\bSSOT\b)/.test(content.replace(/^\s*import[\s\S]*?from\s+['"][^'"]*ear-os-ssot[^'"]*['"];?/gm, ""));
  const mentionsOtzarretaInPublic =
    (category === 'UI_PAGE' || category === 'UI_CLIENT' || category === 'UI_SERVER') &&
    !rel.includes('/admin') &&
    /Otzarreta/i.test(content.replace(/^\s*import[\s\S]*?from\s+['"][^'"]+['"];?/gm, ""));

  let score = 100;
  const rules = [];
  const gaps = [];

  if (isCode) {
    if (anyMatches > 0) {
      const pen = Math.min(25, anyMatches * 5);
      score -= pen;
      gaps.push(`${anyMatches} uso(s) de any (-${pen})`);
    } else {
      rules.push('Tipado estricto sin any');
    }

    if (category === 'API_ROUTE') {
      if (usesZod) rules.push('Validacion Zod en entrada');
      else { score -= 20; gaps.push('API sin validacion Zod visible (-20)'); }
    }

    if (usesFetch) {
      if (hasAbortTimeout) rules.push('Fetch protegido con timeout');
      else { score -= 12; gaps.push('fetch() sin AbortController/timeout (-12)'); }
    }

    if (exposesSecretInClient) {
      score -= 40;
      gaps.push('CRITICO: Posible exposicion servidor/secreto en cliente (-40)');
    }

    if (leaksTechJargonInPublicUi) {
      score -= 10;
      gaps.push('Frontera de lenguaje: jerga tecnica visible en UI publica (-10)');
    }

    if (mentionsOtzarretaInPublic) {
      score -= 8;
      gaps.push('Marca heredada "Otzarreta" detectada en UI publica (-8)');
    }

    if (usesSsot) rules.push('Conectado a Zona Cero (ear-os-ssot)');
    if (isClient) rules.push('Componente interactivo cliente');
    if (category === 'UI_PAGE' && !isClient) rules.push('Server Component SSR/ISR');
  }

  const directRoute = routeFromAppPath(rel);
  const consumers = inDegree.get(rel) || [];
  const impactUrls = new Set();
  if (directRoute) impactUrls.add(directRoute);

  for (const c1 of consumers) {
    const r1 = routeFromAppPath(c1);
    if (r1) impactUrls.add(r1);
    const c2List = inDegree.get(c1) || [];
    for (const c2 of c2List) {
      const r2 = routeFromAppPath(c2);
      if (r2) impactUrls.add(r2);
    }
  }

  const isFrameworkEntry =
    Boolean(directRoute) ||
    NEXT_ENTRY_FILES.has(baseName) ||
    category === 'SCRIPT_OPS' ||
    category === 'DATA_SCHEMA' ||
    category === 'TYPE_DECLARATION' ||
    category === 'CONFIG_DATA_JSON' || /\.(test|spec)\.(ts|tsx|js|cjs|mjs)$/.test(baseName) || /^test_/.test(baseName);

  const isOrphan = !isFrameworkEntry && consumers.length === 0;

  if (isOrphan && isCode) {
    score -= 15;
    gaps.push('Archivo huerfano: ningun modulo o ruta lo importa (-15)');
  }

  const finalScore = Math.max(0, Math.min(100, score));
  const tierLevel =
    finalScore >= 90 ? 'TIER_1_S_CLASS'
      : finalScore >= 75 ? 'TIER_2_SOLIDO'
        : finalScore >= 55 ? 'TIER_3_MEJORABLE'
          : 'TIER_4_DEUDA_CRITICA';

  return {
    path: rel,
    category,
    language,
    ext,
    bytes,
    lines,
    tierScore: finalScore,
    tierLevel,
    isOrphan,
    inDegreeCount: consumers.length,
    outDegreeCount: outEdges.length,
    impactCurrent: impactUrls.size > 0 ? [...impactUrls] : (directRoute ? [directRoute] : []),
    impactExpected: isOrphan ? inferExpectedTarget(rel, content) : (impactUrls.size > 0 ? [...impactUrls] : inferExpectedTarget(rel, content)),
    rules,
    gaps,
    imports: outEdges,
  };
}

function main() {
  const files = [];
  for (const r of SCAN_ROOTS) {
    walk(path.join(ROOT, r), files);
  }

  files.sort((a, b) => { const ra = toPosixRel(a), rb = toPosixRel(b); return ra < rb ? -1 : ra > rb ? 1 : 0; });
  const relList = files.map(toPosixRel);
  const relSet = new Set(relList);
  const contentMap = new Map();
  const outGraph = new Map();
  const inGraph = new Map();

  for (const rel of relList) {
    inGraph.set(rel, []);
    outGraph.set(rel, []);
  }

  for (let i = 0; i < files.length; i++) {
    const rel = relList[i];
    const abs = files[i];
    const content = fs.readFileSync(abs, 'utf8');
    contentMap.set(rel, content);

    const ext = path.extname(rel).toLowerCase();
    if (['.ts', '.tsx', '.js', '.jsx', '.cjs', '.mjs'].includes(ext)) {
      const rawImports = extractImports(content);
      const resolved = new Set();
      for (const spec of rawImports) {
        const target = resolveInternalImport(rel, spec, relSet);
        if (target && target !== rel) resolved.add(target);
      }
      outGraph.set(rel, [...resolved]);
      for (const t of resolved) {
        inGraph.get(t).push(rel);
      }
    }
  }

  const nodes = [];
  for (let i = 0; i < relList.length; i++) {
    const rel = relList[i];
    nodes.push(evaluateFile(rel, contentMap.get(rel), inGraph, outGraph.get(rel)));
  }

  const totalEdges = nodes.reduce((acc, n) => acc + n.outDegreeCount, 0);
  const orphans = nodes.filter((n) => n.isOrphan);
  const avgScore = nodes.length > 0
    ? Math.round((nodes.reduce((acc, n) => acc + n.tierScore, 0) / nodes.length) * 10) / 10
    : 0;

  const byTier = {
    TIER_1_S_CLASS: nodes.filter((n) => n.tierLevel === 'TIER_1_S_CLASS').length,
    TIER_2_SOLIDO: nodes.filter((n) => n.tierLevel === 'TIER_2_SOLIDO').length,
    TIER_3_MEJORABLE: nodes.filter((n) => n.tierLevel === 'TIER_3_MEJORABLE').length,
    TIER_4_DEUDA_CRITICA: nodes.filter((n) => n.tierLevel === 'TIER_4_DEUDA_CRITICA').length,
  };

  const payload = {
    schema: 'ear-os/forensic-puzzle-graph/1.2',
    generatedAt: new Date().toISOString(),
    scope: INCLUDE_DATA ? 'src+prisma+scripts+data' : 'src(live)+prisma+scripts',
    totals: {
      files: nodes.length,
      edges: totalEdges,
      orphans: orphans.length,
      avgTierScore: avgScore,
      byTier,
    },
    nodes,
  };

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.mkdirSync(ARCH_DIR, { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(payload, null, 2), 'utf8');

  const topOrphans = [...orphans]
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 30);

  const lowestScore = [...nodes]
    .filter((n) => n.tierScore < 85)
    .sort((a, b) => a.tierScore - b.tierScore || b.bytes - a.bytes)
    .slice(0, 30);

  const mdLines = [
    '# GRAFO FORENSE DINAMICO DE ARCHIVOS Y DESCONEXIONES — EAR OS',
    '',
    `> **Generado:** ${payload.generatedAt} · **Perimetro:** \`${payload.scope}\` · **Politica:** Sin limites artificiales por tamano`,
    '',
    '## 1. Resumen Ejecutivo del Puzzle',
    '',
    '| Metrica | Valor |',
    '| :--- | :--- |',
    `| **Archivos analizados** | ${payload.totals.files} |`,
    `| **Conexiones reales (aristas)** | ${payload.totals.edges} |`,
    `| **Piezas desconectadas (huerfanos reales)** | ${payload.totals.orphans} |`,
    `| **Nivel Tecnico Medio (0-100)** | **${payload.totals.avgTierScore} / 100** |`,
    `| **Tier-1 S-Class (90-100)** | ${byTier.TIER_1_S_CLASS} |`,
    `| **Tier-2 Solido (75-89)** | ${byTier.TIER_2_SOLIDO} |`,
    `| **Tier-3 Mejorable (55-74)** | ${byTier.TIER_3_MEJORABLE} |`,
    `| **Tier-4 Deuda Critica (< 55)** | ${byTier.TIER_4_DEUDA_CRITICA} |`,
    '',
    '## 2. Top 30 Piezas Desconectadas (Donde deberian impactar)',
    '',
    '| Archivo | Categoria | Peso | Nivel | Impacto esperado | Reglas / Diagnostico |',
    '| :--- | :--- | ---: | ---: | :--- | :--- |',
    ...topOrphans.map((n) =>
      `| \`${n.path}\` | ${n.category} | ${(n.bytes / 1024).toFixed(1)} KB (${n.lines}L) | ${n.tierScore}/100 | \`${n.impactExpected}\` | ${n.gaps.join('; ') || 'Sin conexion entrante'} |`
    ),
    '',
    '## 3. Top 30 Archivos a Elevar al Nivel Tier-1 (< 85 puntos)',
    '',
    '| Archivo | Nivel | Impacto actual | Que falta para Tier-1 |',
    '| :--- | ---: | :--- | :--- |',
    ...lowestScore.map((n) =>
      `| \`${n.path}\` | **${n.tierScore}/100** | ${n.impactCurrent.slice(0, 2).join(', ') || n.impactExpected} | ${n.gaps.join('; ')} |`
    ),
    '',
    '---',
    '*Generado automaticamente por `npm run audit:puzzle` (`scripts/audit_forensic_puzzle_graph.cjs`). Fuente maquina: `reports/FORENSIC_PUZZLE_GRAPH.json`.*',
  ];

  fs.writeFileSync(OUT_MD, mdLines.join('\n') + '\n', 'utf8');

  console.log(`FORENSIC_PUZZLE_OK | FILES=${nodes.length} | EDGES=${totalEdges} | ORPHANS=${orphans.length} | AVG_SCORE=${avgScore}/100`);
  console.log(`OUT_JSON=${toPosixRel(OUT_JSON)}`);
  console.log(`OUT_MD=${toPosixRel(OUT_MD)}`);
}

main();