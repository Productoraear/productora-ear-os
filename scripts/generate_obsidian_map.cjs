#!/usr/bin/env node
/**
 * GENERADOR OBSIDIAN MAP (0 TOKENS · SOLO DISCO)
 * Ingiere:
 *   - docs/audit/ADMIN_REALITY_MAP.md
 *   - docs/audit/ADMIN_BACKEND_AND_SHELL_MAP.md
 *   - src/app (rutas públicas clave)
 *   - src/lib/ (motores core)
 * Emite:
 *   - docs/EAR_OS_OBSIDIAN_MAP.html (mapa interactivo arrastrable estilo Obsidian)
 */

const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const REALITY_PATH = path.join(ROOT, 'docs', 'audit', 'ADMIN_REALITY_MAP.md');
const BACKEND_PATH = path.join(ROOT, 'docs', 'audit', 'ADMIN_BACKEND_AND_SHELL_MAP.md');
const OUT_HTML = path.join(ROOT, 'docs', 'EAR_OS_OBSIDIAN_MAP.html');

function safeRead(p) {
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
}

function parseAdminReality(md) {
  const nodes = [];
  const headerRe = /^#### `([^`]+)`\s+—\s*(.*)$/gm;
  const matches = [...md.matchAll(headerRe)];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const route = m[1].trim();
    const rawTitle = m[2].replace(/<[^>]+>/g, '').trim();
    const start = m.index + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : md.length;
    const block = md.slice(start, end);

    const fileMatch = block.match(/fichero `([^`]+)`/);
    const ribbonMatch = block.match(/ribbon:\s*([^·\n]+)/);
    const verdictMatch = block.match(/veredicto \*\*([^*]+)\*\*/);
    const verdict = verdictMatch ? verdictMatch[1].trim() : 'NO MEDIDO';

    let status = 'LOCAL';
    if (verdict === 'REAL' || verdict === 'VERIFICADO') status = 'REAL';
    else if (verdict.includes('MOCK') || verdict.includes('ROTO')) status = 'MOCK';
    else if (verdict === 'NO MEDIDO') status = 'STATIC';

    nodes.push({
      id: `admin:${route}`,
      label: route,
      title: rawTitle || route,
      layer: 'ADMIN',
      status,
      verdict,
      ribbon: ribbonMatch ? ribbonMatch[1].trim() : '',
      file: fileMatch ? fileMatch[1].trim() : '',
      details: `Ribbon: ${ribbonMatch ? ribbonMatch[1].trim() : '—'} | Veredicto: ${verdict}`,
      ceoCore: [
        '/admin/compiler',
        '/admin/sourcing',
        '/admin/voice-studio',
        '/admin/call-center',
        '/admin/afiliados',
        '/admin/directorio',
        '/admin/calibrador-proveedores',
      ].includes(route),
    });
  }
  return nodes;
}

function parseBackendMap(md) {
  const nodes = [];
  const lines = md.split(/\r?\n/);
  let inTable = false;
  for (const line of lines) {
    if (line.startsWith('| Ruta | Verbos |')) {
      inTable = true;
      continue;
    }
    if (inTable) {
      if (!line.startsWith('|')) {
        if (nodes.length > 0) break;
        continue;
      }
      if (line.startsWith('|---')) continue;
      const cols = line
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());
      if (cols.length < 5) continue;

      const route = cols[0].replace(/`/g, '').trim();
      const verbs = cols[1];
      const reqAdminRaw = cols[2].replace(/\*/g, '').trim().toUpperCase();
      const hasRequireAdmin = reqAdminRaw === 'SÍ' || reqAdminRaw === 'SI';
      const prismaModels = cols[3].replace(/<br>/g, ', ');
      const dataClass = cols[4].replace(/\*/g, '').trim();

      const hasWriteVerb = /\b(POST|PATCH|PUT|DELETE)\b/i.test(verbs);
      const writeWithoutGuard = hasWriteVerb && !hasRequireAdmin;

      let status = 'LOCAL';
      if (!hasRequireAdmin) {
        status = 'SIN_GUARDA';
      } else if (dataClass === 'LIVE' || dataClass === 'MIXED') {
        status = 'REAL';
      } else if (dataClass === 'STATIC') {
        status = 'STATIC';
      } else {
        status = 'LOCAL';
      }

      nodes.push({
        id: `api:${route}`,
        label: route,
        title: `${route} (${verbs})`,
        layer: 'API',
        status,
        verdict: `${dataClass}${hasRequireAdmin ? ' · requireAdmin=SÍ' : ' · requireAdmin=NO'}`,
        verbs,
        requireAdmin: hasRequireAdmin,
        writeWithoutGuard,
        prismaModels,
        file: `src/app${route}/route.ts`,
        details: `Verbos: ${verbs} | requireAdmin: ${hasRequireAdmin ? 'SÍ' : 'NO'} | Prisma: ${prismaModels} | Dato: ${dataClass}`,
        ceoCore:
          route === '/api/admin/automation-config' ||
          route === '/api/admin/media' ||
          route === '/api/admin/legal' ||
          route === '/api/admin/affiliates' ||
          route === '/api/admin/dispatch',
      });
    }
  }
  return nodes;
}

function indexAppRoutes() {
  const appDir = path.join(ROOT, 'src', 'app');
  const routeMap = new Map();
  if (!fs.existsSync(appDir)) return routeMap;

  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === 'api') continue;
        walk(full);
      } else if (ent.name === 'page.tsx') {
        const relDir = path.relative(appDir, path.dirname(full)).replace(/\\/g, '/');
        const segments = relDir
          ? relDir.split('/').filter((seg) => seg && !/^\([^)]+\)$/.test(seg))
          : [];
        const routePath = '/' + segments.join('/');
        const relFile = path.relative(ROOT, full).replace(/\\/g, '/');
        if (!routeMap.has(routePath)) {
          routeMap.set(routePath, relFile);
        }
      }
    }
  }
  walk(appDir);
  return routeMap;
}

function scanPublicAndWebhooks() {
  const appRouteMap = indexAppRoutes();
  const hasCatchAllSlug = appRouteMap.has('/[...slug]');

  const publicRoutes = [
    { route: '/', title: 'Home 7 Actos + Portal Centralita', ceoCore: true, status: 'REAL' },
    { route: '/mariachis', title: 'Vertical Mariachis (Caja #1)', ceoCore: true, status: 'REAL' },
    { route: '/cotizador', title: 'Cotizador Unificado SSOT', ceoCore: true, status: 'REAL' },
    { route: '/seating-planner', title: 'Estudio Espacial CAD 2D', ceoCore: true, status: 'REAL' },
    { route: '/artistas', title: 'Escaparate Artistas', ceoCore: true, status: 'REAL' },
    { route: '/vimume', title: 'VIMUME Impacto & B2G', ceoCore: true, status: 'REAL' },
    { route: '/academia', title: 'Academia EAR', ceoCore: true, status: 'REAL' },
    { route: '/proveedores', title: 'Directorio Proveedores', ceoCore: true, status: 'REAL' },
    { route: '/fincas', title: 'Red de Fincas B2B', ceoCore: true, status: 'REAL' },
    { route: '/ezkertza-berria', title: 'Restaurante Ezkertza Berria (Derio)', ceoCore: true, status: 'REAL' },
    { route: '/profesionales', title: 'Puerta Profesionales', ceoCore: false, status: 'REAL' },
    { route: '/afiliados', title: 'Portal Afiliados', ceoCore: false, status: 'REAL' },
    { route: '/reservar/solista', title: 'Checkout Edwin Paciente Cero (50%)', ceoCore: true, status: 'REAL' },
  ];

  const webhookRoutes = [
    { route: '/api/webhooks/call-center-intake', file: 'src/app/api/webhooks/call-center-intake/route.ts', title: 'Ingesta Centralita -> n8n (DLQ)', verbs: 'POST', requireAdmin: false, status: 'REAL', ceoCore: true },
    { route: '/api/stripe/webhook', file: 'src/app/api/stripe/webhook/route.ts', title: 'Webhook Stripe HMAC -> CommissionLedger', verbs: 'POST', requireAdmin: false, status: 'REAL', ceoCore: true },
    { route: '/api/legal/contrato-blindado', file: 'src/app/api/legal/contrato-blindado/route.ts', title: 'Lead Magnet Contrato Blindado', verbs: 'GET, POST', requireAdmin: false, status: 'REAL', ceoCore: true },
    { route: '/api/health', file: 'src/app/api/health/route.ts', title: 'Healthcheck & buildSha', verbs: 'GET', requireAdmin: false, status: 'REAL', ceoCore: false },
  ];

  const nodes = [];
  for (const r of publicRoutes) {
    const resolvedFile = appRouteMap.get(r.route) || (hasCatchAllSlug ? appRouteMap.get('/[...slug]') : null);
    const exists = Boolean(resolvedFile);
    const isCatchAll = !appRouteMap.has(r.route) && hasCatchAllSlug;
    nodes.push({
      id: `pub:${r.route}`,
      label: r.route,
      title: r.title,
      layer: 'PUBLICO',
      status: exists ? r.status : 'MOCK',
      verdict: appRouteMap.has(r.route) ? 'VIVA EN DISCO' : (isCatchAll ? 'VIVA VÍA [...slug]' : 'FALTA EN DISCO'),
      file: resolvedFile || `src/app${r.route === '/' ? '' : r.route}/page.tsx`,
      details: `${r.title} | Archivo: ${resolvedFile || 'no encontrado'} (${exists ? 'presente' : 'ausente'})`,
      ceoCore: r.ceoCore,
    });
  }
  for (const w of webhookRoutes) {
    const exists = fs.existsSync(path.join(ROOT, w.file));
    nodes.push({
      id: `api:${w.route}`,
      label: w.route,
      title: w.title,
      layer: 'API',
      status: exists ? w.status : 'MOCK',
      verdict: `${w.verbs} · Ruta pública verificada`,
      verbs: w.verbs,
      requireAdmin: false,
      writeWithoutGuard: false,
      file: w.file,
      details: `${w.title} | ${w.verbs} | ${exists ? 'presente' : 'ausente'}`,
      ceoCore: w.ceoCore,
    });
  }
  return nodes;
}

function scanLibMotors() {
  const libDir = path.join(ROOT, 'src', 'lib');
  if (!fs.existsSync(libDir)) return [];

  const curated = [
    { key: 'constants/ear-os-ssot.ts', label: 'SSOT Zona Cero', title: 'src/lib/constants/ear-os-ssot.ts (Tarifas 350€/550€, 80/10/10, 14.250€)', status: 'REAL', ceoCore: true },
    { key: 'pricing-engine.ts', label: 'Motor Pricing Acústico', title: 'src/lib/pricing-engine.ts (Céntimos + SHA-256 Price-Lock)', status: 'REAL', ceoCore: true },
    { key: 'services/n8n-dispatcher.ts', label: 'Dispatcher n8n + DLQ', title: 'src/lib/services/n8n-dispatcher.ts (HMAC-SHA256 + Retry DLQ)', status: 'REAL', ceoCore: true },
    { key: 'security/adminGuard.ts', label: 'Guarda requireAdmin', title: 'src/lib/security/adminGuard.ts (RBAC + Fail-Closed)', status: 'REAL', ceoCore: true },
    { key: 'admin/automation-config-ssot.ts', label: 'Deslizador 5%-90% SSOT', title: 'src/lib/admin/automation-config-ssot.ts (Autonomía HITL)', status: 'REAL', ceoCore: true },
    { key: 'sovereign-legal-kyc.ts', label: 'Motor Legal & KYC eIDAS', title: 'src/lib/sovereign-legal-kyc.ts (Contratos blindados + KYC)', status: 'REAL', ceoCore: true },
    { key: 'b2g-tender-engine.ts', label: 'Compilador B2G LCSP 118', title: 'src/lib/b2g-tender-engine.ts (DIR3/FACe <= 14.250 €)', status: 'REAL', ceoCore: false },
    { key: 'b2b-billing-engine.ts', label: 'Motor Facturación B2B', title: 'src/lib/b2b-billing-engine.ts (Split 80/10/10)', status: 'REAL', ceoCore: false },
    { key: 'oracle/quantum-oracle-engine.ts', label: 'Oráculo Multirrol 8x', title: 'src/lib/oracle/quantum-oracle-engine.ts', status: 'REAL', ceoCore: true },
    { key: 'compiler/prompt-maestro-forge.ts', label: 'Prompt Maestro Forge', title: 'src/lib/compiler/prompt-maestro-forge.ts (Solo servidor)', status: 'REAL', ceoCore: true },
    { key: 'prisma.ts', label: 'Prisma PostgreSQL', title: 'src/lib/prisma.ts (BD Producción)', status: 'REAL', ceoCore: true },
    { key: 'hungarianAlgorithm.ts', label: 'Matching Húngaro (Huérfano)', title: 'Matching algorítmico sin importaciones UI activas detectadas', status: 'LOCAL', ceoCore: false },
  ];

  const nodes = [];
  const seen = new Set();
  for (const c of curated) {
    const full = path.join(libDir, c.key);
    const exists = fs.existsSync(full);
    seen.add(c.key.split('/')[0]);
    nodes.push({
      id: `lib:${c.key}`,
      label: c.label,
      title: c.title,
      layer: 'MOTORES',
      status: exists ? c.status : 'LOCAL',
      verdict: exists ? (c.status === 'REAL' ? 'MOTOR ACTIVO' : 'HUÉRFANO / SIN CABLEAR') : 'REVISAR RUTA',
      file: `src/lib/${c.key}`,
      details: c.title,
      ceoCore: c.ceoCore,
    });
  }

  // Also group top-level src/lib directories into summary motor nodes if not already represented
  const entries = fs.readdirSync(libDir, { withFileTypes: true });
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    if (seen.has(ent.name) || ['recovered', 'NUCLEO_DATA', 'types'].includes(ent.name)) continue;
    const dirFiles = fs.readdirSync(path.join(libDir, ent.name));
    if (dirFiles.length === 0) continue;
    nodes.push({
      id: `lib:dir/${ent.name}`,
      label: `lib/${ent.name} (${dirFiles.length})`,
      title: `Módulo src/lib/${ent.name} (${dirFiles.length} archivos)`,
      layer: 'MOTORES',
      status: 'STATIC',
      verdict: `${dirFiles.length} archivos`,
      file: `src/lib/${ent.name}`,
      details: `Contiene: ${dirFiles.slice(0, 6).join(', ')}${dirFiles.length > 6 ? '...' : ''}`,
      ceoCore: false,
    });
  }
  return nodes;
}

function buildEdges(nodes) {
  const byId = new Set(nodes.map((n) => n.id));
  const candidates = [
    // Hilo 1: Centralita del Mariachi (Prioridad #1)
    ['pub:/', 'pub:/mariachis', 'Entrada Mariachi'],
    ['pub:/mariachis', 'pub:/cotizador', 'Calcula tarifa'],
    ['pub:/mariachis', 'api:/api/webhooks/call-center-intake', 'Click Tel/WA'],
    ['pub:/', 'api:/api/webhooks/call-center-intake', 'HUD Móvil / Flotante'],
    ['pub:/cotizador', 'lib:pricing-engine.ts', 'Calcula SHA-256'],
    ['pub:/cotizador', 'pub:/reservar/solista', 'Reserva 50% Edwin'],
    ['pub:/reservar/solista', 'api:/api/stripe/webhook', 'Pago Stripe'],
    ['api:/api/stripe/webhook', 'lib:prisma.ts', 'CommissionLedger'],
    ['api:/api/webhooks/call-center-intake', 'lib:services/n8n-dispatcher.ts', 'Despacho HMAC + DLQ'],
    ['admin:/admin/call-center', 'api:/api/admin/automation-config', 'Deslizador 5%-90%'],
    ['admin:/admin/call-center', 'lib:services/n8n-dispatcher.ts', 'Seguimiento Leads'],

    // Hilo 2: Clon Bodas.net / Fincas / Seating
    ['pub:/proveedores', 'pub:/fincas', 'Red B2B'],
    ['pub:/fincas', 'pub:/seating-planner', 'Diseño CAD 2D'],
    ['pub:/fincas', 'api:/api/legal/contrato-blindado', 'Contrato eIDAS'],
    ['api:/api/legal/contrato-blindado', 'lib:sovereign-legal-kyc.ts', 'Valida KYC/Legal'],
    ['admin:/admin/afiliados', 'api:/api/admin/affiliates', 'Split 80/10/10'],
    ['api:/api/admin/affiliates', 'lib:prisma.ts', 'affiliateProfile'],

    // Hilo 3: Cabina CEO & Motores
    ['admin:/admin/compiler', 'api:/api/admin/compile-intent', 'Forja Intención'],
    ['admin:/admin/compiler', 'api:/api/oracle/chat', 'Oráculo 8 Roles'],
    ['api:/api/admin/compile-intent', 'lib:compiler/prompt-maestro-forge.ts', 'Forge Cloud'],
    ['api:/api/oracle/chat', 'lib:oracle/quantum-oracle-engine.ts', 'Reglas Oráculo'],
    ['admin:/admin/home-cockpit', 'api:/api/admin/media', 'Divi Media WebP'],
    ['admin:/admin/automation-config', 'api:/api/admin/automation-config', 'Control HITL'],
    ['api:/api/admin/automation-config', 'lib:admin/automation-config-ssot.ts', 'Persiste SSOT'],
    ['admin:/admin/dispatch', 'api:/api/admin/dispatch', 'Despacho Eventos'],
    ['api:/api/admin/dispatch', 'lib:prisma.ts', 'productionEvent'],
    ['admin:/admin/treasury', 'api:/api/admin/treasury', 'Tesorería 80/10/10'],
    ['api:/api/admin/treasury', 'lib:prisma.ts', 'commissionLedger'],
    ['admin:/admin/sourcing', 'api:/api/admin/managed-vendors', 'Captación'],
    ['api:/api/admin/managed-vendors', 'lib:prisma.ts', 'vendorLead'],
    ['pub:/vimume', 'lib:b2g-tender-engine.ts', 'Art. 118 LCSP'],
    ['lib:pricing-engine.ts', 'lib:constants/ear-os-ssot.ts', 'Zona Cero'],
    ['lib:admin/automation-config-ssot.ts', 'lib:constants/ear-os-ssot.ts', 'Reglas SSOT'],
    ['api:/api/admin/legal', 'lib:sovereign-legal-kyc.ts', 'Auditoría Legal'],
  ];

  // Auto-connect any /api/admin/* that uses Prisma to lib:prisma.ts, and to lib:security/adminGuard.ts if guarded
  for (const n of nodes) {
    if (n.layer === 'API' && n.id.startsWith('api:/api/admin/')) {
      if (n.prismaModels && n.prismaModels !== '—') {
        candidates.push([n.id, 'lib:prisma.ts', 'Prisma']);
      }
      if (n.requireAdmin) {
        candidates.push([n.id, 'lib:security/adminGuard.ts', 'requireAdmin']);
      }
    }
  }

  const edges = [];
  const edgeKeys = new Set();
  for (const [from, to, label] of candidates) {
    if (!byId.has(from) || !byId.has(to)) continue;
    const k = `${from}->${to}`;
    if (edgeKeys.has(k)) continue;
    edgeKeys.add(k);
    edges.push({ from, to, label });
  }
  return edges;
}

function main() {
  const realityMd = safeRead(REALITY_PATH);
  const backendMd = safeRead(BACKEND_PATH);

  const adminNodes = parseAdminReality(realityMd);
  const backendNodes = parseBackendMap(backendMd);
  const publicAndWebhookNodes = scanPublicAndWebhooks();
  const motorNodes = scanLibMotors();

  // Deduplicate by id preserving priority
  const nodeMap = new Map();
  for (const n of [...publicAndWebhookNodes, ...adminNodes, ...backendNodes, ...motorNodes]) {
    if (!nodeMap.has(n.id)) nodeMap.set(n.id, n);
  }
  const nodes = Array.from(nodeMap.values());
  const edges = buildEdges(nodes);

  // Assign clean initial Obsidian radial/layered positions so graph opens organized immediately
  const layerOrder = { PUBLICO: 0, API: 1, MOTORES: 2, ADMIN: 3 };
  const grouped = { PUBLICO: [], API: [], MOTORES: [], ADMIN: [] };
  for (const n of nodes) {
    (grouped[n.layer] || grouped.ADMIN).push(n);
  }

  for (const [layer, list] of Object.entries(grouped)) {
    const colIdx = layerOrder[layer] ?? 0;
    const baseX = 220 + colIdx * 430;
    const cols = list.length > 18 ? 2 : 1;
    list.forEach((n, i) => {
      const subCol = i % cols;
      const row = Math.floor(i / cols);
      const spacingY = cols === 2 ? 78 : 88;
      n.x = baseX + subCol * 195 + ((row % 2) * 28 - 14);
      n.y = 140 + row * spacingY;
    });
  }

  const stats = {
    generatedAt: new Date().toISOString(),
    totalNodes: nodes.length,
    totalEdges: edges.length,
    realCount: nodes.filter((n) => n.status === 'REAL').length,
    localCount: nodes.filter((n) => n.status === 'LOCAL').length,
    noGuardCount: nodes.filter((n) => n.status === 'SIN_GUARDA').length,
    writeNoGuardCount: nodes.filter((n) => n.writeWithoutGuard).length,
    mockCount: nodes.filter((n) => n.status === 'MOCK').length,
  };

  const payloadJson = JSON.stringify({ stats, nodes, edges });

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>EAR OS · Mapa Vivo Obsidian (Arquitectura & Flujos)</title>
  <style>
    :root {
      --bg: #09090d;
      --panel: #111118;
      --border: rgba(255,255,255,0.1);
      --gold: #ecb613;
      --green: #10b981;
      --amber: #f59e0b;
      --red: #ef4444;
      --cyan: #38bdf8;
      --muted: #9ca3af;
      --text: #f4f4f5;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      overflow: hidden;
      height: 100vh;
      display: flex;
      flex-direction: column;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      padding: 10px 16px;
      background: #0d0d14;
      border-bottom: 1px solid var(--border);
      z-index: 20;
    }
    .brand {
      font-weight: 800;
      letter-spacing: 0.04em;
      color: var(--gold);
      font-size: 14px;
      margin-right: 8px;
    }
    .stat-pill {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      padding: 4px 8px;
      border-radius: 999px;
      background: rgba(255,255,255,0.05);
      border: 1px solid var(--border);
    }
    .stat-pill.real { color: var(--green); border-color: rgba(16,185,129,0.4); }
    .stat-pill.local { color: var(--amber); border-color: rgba(245,158,11,0.4); }
    .stat-pill.danger { color: var(--red); border-color: rgba(239,68,68,0.4); }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      margin-left: auto;
    }
    input[type="search"], select, button, textarea {
      background: #171722;
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12px;
      outline: none;
    }
    input[type="search"]:focus, textarea:focus, select:focus {
      border-color: var(--gold);
    }
    button {
      cursor: pointer;
      font-weight: 600;
      transition: all 0.15s ease;
    }
    button:hover { border-color: var(--gold); color: var(--gold); }
    button.active { background: rgba(236,182,19,0.16); border-color: var(--gold); color: var(--gold); }
    button.primary { background: var(--gold); color: #09090d; border-color: var(--gold); }
    button.primary:hover { filter: brightness(1.08); color: #09090d; }
    .workspace {
      position: relative;
      flex: 1;
      display: flex;
      overflow: hidden;
    }
    #graphCanvas {
      flex: 1;
      width: 100%;
      height: 100%;
      display: block;
      cursor: grab;
      background-image: radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px);
      background-size: 28px 28px;
    }
    #graphCanvas:active { cursor: grabbing; }
    aside#inspector {
      width: 360px;
      max-width: 92vw;
      background: var(--panel);
      border-left: 1px solid var(--border);
      padding: 16px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      z-index: 15;
    }
    .tag {
      display: inline-block;
      font-family: ui-monospace, monospace;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 6px;
      text-transform: uppercase;
    }
    .tag-REAL { background: rgba(16,185,129,0.15); color: var(--green); border: 1px solid rgba(16,185,129,0.4); }
    .tag-LOCAL, .tag-STATIC { background: rgba(245,158,11,0.15); color: var(--amber); border: 1px solid rgba(245,158,11,0.4); }
    .tag-SIN_GUARDA, .tag-MOCK { background: rgba(239,68,68,0.15); color: var(--red); border: 1px solid rgba(239,68,68,0.4); }
    .card {
      background: rgba(255,255,255,0.03);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px;
      font-size: 12px;
      line-height: 1.45;
    }
    .card h4 {
      margin: 0 0 6px 0;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
    }
    .conn-btn {
      display: block;
      width: 100%;
      text-align: left;
      margin-top: 4px;
      font-family: ui-monospace, monospace;
      font-size: 11px;
      padding: 5px 8px;
      background: rgba(255,255,255,0.03);
    }
    .legend {
      position: absolute;
      left: 14px;
      bottom: 14px;
      background: rgba(17,17,24,0.9);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 8px 12px;
      font-size: 11px;
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      pointer-events: none;
    }
    .dot {
      display: inline-block;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      margin-right: 4px;
    }
  </style>
</head>
<body>
  <header>
    <div class="brand">EAR OS · OBSIDIAN LIVE MAP</div>
    <span class="stat-pill" id="statTotal">Nodos: —</span>
    <span class="stat-pill real" id="statReal">REAL: —</span>
    <span class="stat-pill local" id="statLocal">LOCAL: —</span>
    <span class="stat-pill danger" id="statNoGuard">Sin requireAdmin: —</span>
    <div class="toolbar">
      <input type="search" id="searchInput" placeholder="Buscar ruta, API o motor..." />
      <select id="layerFilter">
        <option value="ALL">Todas las capas</option>
        <option value="PUBLICO">Escaparate Público</option>
        <option value="API">APIs &amp; Webhooks</option>
        <option value="MOTORES">Motores src/lib/</option>
        <option value="ADMIN">Panel /admin</option>
      </select>
      <select id="statusFilter">
        <option value="ALL">Todos los estados</option>
        <option value="REAL">Solo REAL / Activo</option>
        <option value="LOCAL">Solo LOCAL / Estático</option>
        <option value="SIN_GUARDA">Sin requireAdmin / MOCK</option>
        <option value="CEO_CORE">Foco CEO (Centralita + 6 Tabs)</option>
      </select>
      <button id="btnResetView">Centrar</button>
      <button id="btnExportMd" class="primary">Exportar Plan Markdown</button>
    </div>
  </header>

  <div class="workspace">
    <canvas id="graphCanvas"></canvas>
    <aside id="inspector">
      <div class="card">
        <h4>Inspector Obsidian</h4>
        <div id="inspectorEmpty" style="color:var(--muted)">
          Haz clic en cualquier nodo del grafo para ver su archivo en disco, si es <b>REAL</b> o <b>LOCAL</b>, si exige <code>requireAdmin</code>, sus conexiones y editar su prioridad para el plan de convergencia.<br><br>
          Puedes <b>arrastrar nodos</b>, hacer <b>zoom con la rueda</b> y mover el lienzo arrastrando el fondo.
        </div>
        <div id="inspectorBody" style="display:none">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
            <span class="tag" id="insTag">REAL</span>
            <span style="font-size:11px;color:var(--gold);font-family:monospace" id="insLayer">ADMIN</span>
          </div>
          <div style="font-weight:700;font-size:14px;word-break:break-all" id="insLabel"></div>
          <div style="font-size:12px;color:var(--muted);margin-top:4px" id="insTitle"></div>
          <div style="font-family:monospace;font-size:11px;color:var(--cyan);margin-top:8px;word-break:break-all" id="insFile"></div>
          <div style="font-size:11px;margin-top:8px;color:#d4d4d8" id="insDetails"></div>
        </div>
      </div>

      <div class="card" id="insControlCard" style="display:none">
        <h4>Decisión CEO (Guardada en Navegador)</h4>
        <label style="font-size:11px;color:var(--muted);display:block;margin-bottom:4px">Prioridad / Acción</label>
        <select id="insPriority" style="width:100%;margin-bottom:8px">
          <option value="">— Sin etiqueta —</option>
          <option value="P0_CAJA_HOY">P0 · Caja Hoy (Centralita Mariachi)</option>
          <option value="CABLEAR_A_BD">Cablear a BD / API Real</option>
          <option value="CERRAR_SEGURIDAD">Blindar requireAdmin / Seguridad</option>
          <option value="RESCATE_COMPILER">Rescate / Fusión</option>
          <option value="OCULTAR_PURGAR">Ocultar del menú / Purgar</option>
          <option value="OK_PRODUCCION">OK Producción</option>
        </select>
        <label style="font-size:11px;color:var(--muted);display:block;margin-bottom:4px">Notas del CEO</label>
        <textarea id="insNotes" rows="3" style="width:100%" placeholder="Ej. Conectar este botón a PostgreSQL..."></textarea>
      </div>

      <div class="card" id="insConnCard" style="display:none">
        <h4>Conexiones en el Ecosistema</h4>
        <div id="insConns"></div>
      </div>
    </aside>

    <div class="legend">
      <span><i class="dot" style="background:var(--green)"></i>REAL / Conectado</span>
      <span><i class="dot" style="background:var(--amber)"></i>LOCAL / Estático</span>
      <span><i class="dot" style="background:var(--red)"></i>Sin requireAdmin / MOCK</span>
      <span><i class="dot" style="background:var(--gold)"></i>Foco CEO (borde dorado)</span>
    </div>
  </div>

  <script>
    const DATA = ${payloadJson};
    const STORAGE_KEY = 'ear_os_obsidian_ceo_notes_v1';
    let ceoMeta = {};
    try { ceoMeta = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { ceoMeta = {}; }

    document.getElementById('statTotal').textContent = 'Nodos: ' + DATA.stats.totalNodes + ' · Conexiones: ' + DATA.stats.totalEdges;
    document.getElementById('statReal').textContent = 'REAL: ' + DATA.stats.realCount;
    document.getElementById('statLocal').textContent = 'LOCAL: ' + DATA.stats.localCount;
    document.getElementById('statNoGuard').textContent = 'Sin requireAdmin: ' + DATA.stats.noGuardCount + ' (escrituras: ' + DATA.stats.writeNoGuardCount + ')';

    const canvas = document.getElementById('graphCanvas');
    const ctx = canvas.getContext('2d');
    let width = 0, height = 0;
    let cam = { x: 40, y: 20, scale: 0.72 };
    let selectedId = null;
    let hoveredId = null;
    let dragNode = null;
    let panStart = null;

    const searchInput = document.getElementById('searchInput');
    const layerFilter = document.getElementById('layerFilter');
    const statusFilter = document.getElementById('statusFilter');

    function nodeColor(n) {
      if (n.status === 'SIN_GUARDA' || n.status === 'MOCK') return '#ef4444';
      if (n.status === 'REAL') return '#10b981';
      if (n.status === 'LOCAL' || n.status === 'STATIC') return '#f59e0b';
      return '#38bdf8';
    }

    function matchesFilters(n) {
      const q = searchInput.value.trim().toLowerCase();
      const lf = layerFilter.value;
      const sf = statusFilter.value;
      if (lf !== 'ALL' && n.layer !== lf) return false;
      if (sf === 'REAL' && n.status !== 'REAL') return false;
      if (sf === 'LOCAL' && n.status !== 'LOCAL' && n.status !== 'STATIC') return false;
      if (sf === 'SIN_GUARDA' && n.status !== 'SIN_GUARDA' && n.status !== 'MOCK') return false;
      if (sf === 'CEO_CORE' && !n.ceoCore) return false;
      if (q) {
        const hay = (n.label + ' ' + n.title + ' ' + (n.file || '') + ' ' + (n.details || '')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = width * window.devicePixelRatio;
      canvas.height = height * window.devicePixelRatio;
      ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
      draw();
    }
    window.addEventListener('resize', resize);

    function screenToWorld(sx, sy) {
      return {
        x: (sx - cam.x) / cam.scale,
        y: (sy - cam.y) / cam.scale,
      };
    }

    function findNodeAt(wx, wy) {
      for (let i = DATA.nodes.length - 1; i >= 0; i--) {
        const n = DATA.nodes[i];
        if (!matchesFilters(n)) continue;
        const r = n.ceoCore ? 15 : 11;
        const dx = wx - n.x;
        const dy = wy - n.y;
        if (dx * dx + dy * dy <= (r + 5) * (r + 5)) return n;
      }
      return null;
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(cam.x, cam.y);
      ctx.scale(cam.scale, cam.scale);

      const visibleSet = new Set(DATA.nodes.filter(matchesFilters).map(n => n.id));
      const focusId = hoveredId || selectedId;
      const neighborSet = new Set();
      if (focusId) {
        neighborSet.add(focusId);
        for (const e of DATA.edges) {
          if (e.from === focusId) neighborSet.add(e.to);
          if (e.to === focusId) neighborSet.add(e.from);
        }
      }

      const byId = new Map(DATA.nodes.map(n => [n.id, n]));

      // Column headers
      ctx.font = '700 13px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(236,182,19,0.55)';
      ctx.fillText('1 · ESCAPARATE PÚBLICO', 140, 80);
      ctx.fillText('2 · APIs & WEBHOOKS', 570, 80);
      ctx.fillText('3 · MOTORES src/lib/', 1010, 80);
      ctx.fillText('4 · PANELES /admin', 1450, 80);

      // Edges
      for (const e of DATA.edges) {
        if (!visibleSet.has(e.from) || !visibleSet.has(e.to)) continue;
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b) continue;
        const isLit = focusId && (e.from === focusId || e.to === focusId);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        const cx = (a.x + b.x) / 2;
        ctx.bezierCurveTo(cx, a.y, cx, b.y, b.x, b.y);
        ctx.strokeStyle = isLit ? 'rgba(236,182,19,0.85)' : (focusId ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.16)');
        ctx.lineWidth = isLit ? 2.2 : 1;
        ctx.stroke();

        if (isLit && e.label) {
          ctx.font = '10px ui-monospace, monospace';
          ctx.fillStyle = '#ecb613';
          ctx.fillText(e.label, cx - 24, (a.y + b.y) / 2 - 4);
        }
      }

      // Nodes
      for (const n of DATA.nodes) {
        if (!visibleSet.has(n.id)) continue;
        const dimmed = focusId && !neighborSet.has(n.id);
        const col = nodeColor(n);
        const r = n.ceoCore ? 12 : 8.5;
        const meta = ceoMeta[n.id];

        ctx.globalAlpha = dimmed ? 0.2 : 1;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();

        if (n.ceoCore || n.id === selectedId || (meta && meta.priority)) {
          ctx.lineWidth = n.id === selectedId ? 3.5 : 2;
          ctx.strokeStyle = n.id === selectedId ? '#ffffff' : '#ecb613';
          ctx.stroke();
        }

        if (cam.scale > 0.45 || n.ceoCore || neighborSet.has(n.id)) {
          ctx.font = (n.ceoCore ? '700 ' : '500 ') + '11px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = n.id === selectedId ? '#ecb613' : '#e4e4e7';
          const shortLbl = n.label.length > 34 ? n.label.slice(0, 32) + '…' : n.label;
          ctx.fillText(shortLbl, n.x + r + 6, n.y + 4);
        }
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    function selectNode(id) {
      selectedId = id;
      const n = DATA.nodes.find(x => x.id === id);
      const emptyEl = document.getElementById('inspectorEmpty');
      const bodyEl = document.getElementById('inspectorBody');
      const ctrlEl = document.getElementById('insControlCard');
      const connEl = document.getElementById('insConnCard');

      if (!n) {
        emptyEl.style.display = 'block';
        bodyEl.style.display = 'none';
        ctrlEl.style.display = 'none';
        connEl.style.display = 'none';
        draw();
        return;
      }

      emptyEl.style.display = 'none';
      bodyEl.style.display = 'block';
      ctrlEl.style.display = 'block';
      connEl.style.display = 'block';

      const tag = document.getElementById('insTag');
      tag.textContent = n.status;
      tag.className = 'tag tag-' + n.status;
      document.getElementById('insLayer').textContent = n.layer + (n.ceoCore ? ' · FOCO CEO' : '');
      document.getElementById('insLabel').textContent = n.label;
      document.getElementById('insTitle').textContent = n.title;
      document.getElementById('insFile').textContent = n.file || '—';
      document.getElementById('insDetails').textContent = n.details || '';

      const meta = ceoMeta[n.id] || {};
      document.getElementById('insPriority').value = meta.priority || '';
      document.getElementById('insNotes').value = meta.notes || '';

      const connsBox = document.getElementById('insConns');
      connsBox.innerHTML = '';
      const relEdges = DATA.edges.filter(e => e.from === n.id || e.to === n.id);
      if (relEdges.length === 0) {
        connsBox.innerHTML = '<div style="color:var(--muted);font-size:11px">Sin conexiones registradas aún.</div>';
      } else {
        for (const e of relEdges) {
          const otherId = e.from === n.id ? e.to : e.from;
          const dir = e.from === n.id ? '→' : '←';
          const btn = document.createElement('button');
          btn.className = 'conn-btn';
          btn.textContent = dir + ' ' + otherId.replace(/^[a-z]+:/, '') + ' (' + e.label + ')';
          btn.onclick = () => selectNode(otherId);
          connsBox.appendChild(btn);
        }
      }
      draw();
    }

    function saveCeoMeta() {
      if (!selectedId) return;
      ceoMeta[selectedId] = {
        priority: document.getElementById('insPriority').value,
        notes: document.getElementById('insNotes').value,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(ceoMeta));
      draw();
    }
    document.getElementById('insPriority').addEventListener('change', saveCeoMeta);
    document.getElementById('insNotes').addEventListener('input', saveCeoMeta);

    canvas.addEventListener('mousedown', (ev) => {
      const rect = canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      const w = screenToWorld(sx, sy);
      const hit = findNodeAt(w.x, w.y);
      if (hit) {
        dragNode = hit;
        selectNode(hit.id);
      } else {
        panStart = { x: ev.clientX - cam.x, y: ev.clientY - cam.y };
      }
    });

    window.addEventListener('mousemove', (ev) => {
      const rect = canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      if (dragNode) {
        const w = screenToWorld(sx, sy);
        dragNode.x = w.x;
        dragNode.y = w.y;
        draw();
      } else if (panStart) {
        cam.x = ev.clientX - panStart.x;
        cam.y = ev.clientY - panStart.y;
        draw();
      } else {
        const w = screenToWorld(sx, sy);
        const hit = findNodeAt(w.x, w.y);
        const nextHover = hit ? hit.id : null;
        if (nextHover !== hoveredId) {
          hoveredId = nextHover;
          canvas.style.cursor = hit ? 'pointer' : 'grab';
          draw();
        }
      }
    });

    window.addEventListener('mouseup', () => {
      dragNode = null;
      panStart = null;
    });

    canvas.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      const factor = ev.deltaY < 0 ? 1.1 : 0.9;
      const nextScale = Math.min(2.2, Math.max(0.28, cam.scale * factor));
      cam.x = sx - ((sx - cam.x) / cam.scale) * nextScale;
      cam.y = sy - ((sy - cam.y) / cam.scale) * nextScale;
      cam.scale = nextScale;
      draw();
    }, { passive: false });

    searchInput.addEventListener('input', draw);
    layerFilter.addEventListener('change', draw);
    statusFilter.addEventListener('change', draw);

    document.getElementById('btnResetView').addEventListener('click', () => {
      cam = { x: 40, y: 20, scale: 0.72 };
      draw();
    });

    document.getElementById('btnExportMd').addEventListener('click', () => {
      const lines = [
        '# PLAN DE ACCIÓN CEO — EAR OS OBSIDIAN MAP',
        '- Generado: ' + new Date().toISOString(),
        '- Resumen disco: ' + DATA.stats.totalNodes + ' nodos (' + DATA.stats.realCount + ' REAL · ' + DATA.stats.localCount + ' LOCAL · ' + DATA.stats.noGuardCount + ' sin requireAdmin)',
        '',
        '## Nodos con Decisión / Nota del CEO',
      ];
      for (const n of DATA.nodes) {
        const m = ceoMeta[n.id];
        if (m && (m.priority || m.notes)) {
          lines.push('- **' + n.label + '** [' + (m.priority || 'SIN_ETIQUETA') + '] (' + n.file + '): ' + (m.notes || 'Sin nota'));
        }
      }
      const md = lines.join('\\n');
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'PLAN_CONVERGENCIA_EAR_OS.md';
      a.click();
    });

    resize();
  </script>
</body>
</html>`;

  fs.mkdirSync(path.dirname(OUT_HTML), { recursive: true });
  fs.writeFileSync(OUT_HTML, html, 'utf8');
  console.log(`OBSIDIAN_MAP_OK -> ${OUT_HTML} (${stats.totalNodes} nodos, ${stats.totalEdges} conexiones, ${Buffer.byteLength(html)} bytes)`);
}

main();
