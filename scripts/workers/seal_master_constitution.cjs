#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA CONSTITUCIONAL SUPREMA — SEAL MASTER CONSTITUTION (NIVEL 5)
 * ════════════════════════════════════════════════════════════════════════════
 * Régimen: Protocolo Halcón Peregrino · Zero-Token Black-Box Ledger
 * Actualiza idempotentemente:
 *   1. `AGENTS.md` (§4ter Taxonomía Polimórfica + §9 Black-Box Ledger)
 *   2. `.clinerules` (Regla de ejecución silenciosa y consulta de `.ear_state.json`)
 *   3. `src/lib/constants/ear-os-ssot.ts` (`UNIVERSAL_VERTICALS` + `CENTRALITA_EAR_OS`)
 *   4. `src/lib/security/ssotIntegrityGuard.ts` (invariante `UNIVERSAL_VERTICALS` + nuevo `KNOWN_GOOD_SSOT_HASH`)
 *   5. `.ear_state.json` en la raíz del repositorio
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const AGENTS_MD_PATH = path.join(ROOT, 'AGENTS.md');
const CLINERULES_PATH = path.join(ROOT, '.clinerules');
const SSOT_PATH = path.join(ROOT, 'src', 'lib', 'constants', 'ear-os-ssot.ts');
const GUARD_PATH = path.join(ROOT, 'src', 'lib', 'security', 'ssotIntegrityGuard.ts');
const EAR_STATE_PATH = path.join(ROOT, '.ear_state.json');

function updateAgentsMd() {
  let content = fs.readFileSync(AGENTS_MD_PATH, 'utf8');

  const section4Ter = [
    '### §4ter. DOCTRINA DE TAXONOMÍA POLIMÓRFICA (5 MACRO-VERTICALES)',
    '- Toda entidad (venue o artista) debe proyectarse dinámicamente en: `/bodas`, `/empresas`, `/gobiernos`, `/familia` y `/arsenal`.',
    '- Prohibido hardcodear rutas exclusivas de boda para entidades multiversales.',
  ].join('\n');

  const section9 = [
    '### §9. PROTOCOLO BLACK-BOX LEDGER (FINOPS)',
    '- Toda ejecución debe escribir su estado en `.ear_state.json`.',
    '- Prohibido emitir salidas verborrágicas en stdout que saturen la ventana de tokens.',
  ].join('\n');

  const nextjsMarker = '<!-- BEGIN:nextjs-agent-rules -->';
  const blocksToInsert = [];
  if (!content.includes('### §4ter. DOCTRINA DE TAXONOMÍA POLIMÓRFICA')) {
    blocksToInsert.push(section4Ter);
  }
  if (!content.includes('### §9. PROTOCOLO BLACK-BOX LEDGER (FINOPS)')) {
    blocksToInsert.push(section9);
  }

  if (blocksToInsert.length > 0) {
    const injection = `\n${blocksToInsert.join('\n\n')}\n\n`;
    if (content.includes(nextjsMarker)) {
      content = content.replace(nextjsMarker, `${injection}${nextjsMarker}`);
    } else {
      content = `${content.trimEnd()}\n${injection}`;
    }
    fs.writeFileSync(AGENTS_MD_PATH, content, 'utf8');
  }
}

function updateClineRules() {
  let content = fs.readFileSync(CLINERULES_PATH, 'utf8');
  const silentRuleMarker = 'PROTOCOLO BLACK-BOX LEDGER (EJECUCIÓN SILENCIOSA)';
  if (!content.includes(silentRuleMarker)) {
    const ruleBlock = [
      '',
      '## §15 · PROTOCOLO BLACK-BOX LEDGER (EJECUCIÓN SILENCIOSA)',
      '',
      'BBL-1. Al ejecutar comandos de verificación, redirigir salidas secundarias a log o /dev/null.',
      '       Consultar siempre `.ear_state.json` antes de iniciar cualquier razonamiento complejo.',
      'BBL-2. Salida permitida en terminal: línea única de control `SIGMA://ACK` o `SIGMA://STATE_V1`.',
      '',
    ].join('\n');

    const footerMarker = '# ════════════════════════════════════════════════════════════════════════════════\n# FIN OMEGA://DOCTRINE';
    if (content.includes(footerMarker)) {
      content = content.replace(footerMarker, `${ruleBlock}\n${footerMarker}`);
    } else {
      content = `${content.trimEnd()}\n${ruleBlock}`;
    }
    fs.writeFileSync(CLINERULES_PATH, content, 'utf8');
  }
}

function updateSsotAndGuard() {
  let ssot = fs.readFileSync(SSOT_PATH, 'utf8');

  if (!ssot.includes("export const CENTRALITA_EAR_OS: string = '+34 693 693 048';")) {
    throw new Error('CENTRALITA_EAR_OS missing or altered in ear-os-ssot.ts');
  }

  if (!ssot.includes('export const UNIVERSAL_VERTICALS =')) {
    const targetAnchor = "export const CENTRALITA_EAR_OS: string = '+34 693 693 048';";
    const verticalConst = [
      targetAnchor,
      '',
      '/** Las 5 Macro-Verticales universales soberanas de EAR OS (Nivel 1 Taxonómico). */',
      "export const UNIVERSAL_VERTICALS = ['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal'] as const;",
      'export type UniversalVertical = (typeof UNIVERSAL_VERTICALS)[number];',
    ].join('\n');
    ssot = ssot.replace(targetAnchor, verticalConst);
  }

  if (!ssot.includes('  UNIVERSAL_VERTICALS,')) {
    ssot = ssot.replace(
      '  CENTRALITA_EAR_OS,\n  VAT_RATE,',
      '  CENTRALITA_EAR_OS,\n  UNIVERSAL_VERTICALS,\n  VAT_RATE,',
    );
  }

  fs.writeFileSync(SSOT_PATH, ssot, 'utf8');

  // Reproducir exactamente `canonicalizeSsot()` + `stringifyCanonical()` de `ssotIntegrityGuard.ts`
  let guard = fs.readFileSync(GUARD_PATH, 'utf8');
  const prevHashMatch = guard.match(/export const KNOWN_GOOD_SSOT_HASH = '([a-f0-9]{64})';/);
  const oldHash = prevHashMatch ? prevHashMatch[1] : null;

  if (!guard.includes('UNIVERSAL_VERTICALS,')) {
    guard = guard.replace(
      '    CENTRALITA_EAR_OS,\n} from \'@/lib/constants/ear-os-ssot\';',
      '    CENTRALITA_EAR_OS,\n    UNIVERSAL_VERTICALS,\n} from \'@/lib/constants/ear-os-ssot\';',
    );
  }

  if (!guard.includes('UNIVERSAL_VERTICALS: { value: UNIVERSAL_VERTICALS.join(\',\') },')) {
    guard = guard.replace(
      '        CENTRALITA_EAR_OS: { value: CENTRALITA_EAR_OS },',
      "        CENTRALITA_EAR_OS: { value: CENTRALITA_EAR_OS },\n        UNIVERSAL_VERTICALS: { value: UNIVERSAL_VERTICALS.join(',') },",
    );
  }

  if (!guard.includes('UNIVERSAL_VERTICALS alterado')) {
    const invariantCheck = [
      '    if (VAT_RATE !== 0.21) {',
      "        violations.push('VAT_RATE alterado (debe ser 21%).');",
      '    }',
      '',
      "    if (UNIVERSAL_VERTICALS.join(',') !== 'bodas,empresas,gobiernos,familia,arsenal') {",
      "        violations.push('UNIVERSAL_VERTICALS alterado (debe contener las 5 macro-verticales canónicas).');",
      '    }',
    ].join('\n');
    guard = guard.replace(
      "    if (VAT_RATE !== 0.21) {\n        violations.push('VAT_RATE alterado (debe ser 21%).');\n    }",
      invariantCheck,
    );
  }

  const ordered = {
    TARIFA_BASE_SOLISTA_EUR: { value: 350.0 },
    TARIFA_ESTANDAR_SOLISTA_EUR: { value: 550.0 },
    SOLISTA_KM_INCLUIDOS: { value: 100 },
    RESERVA_BLOQUEO_PCT: { value: 0.5 },
    LOGISTICA_EUR_PER_KM: { value: 1.5 },
    LOGISTICA_KM_EXENTOS: { value: 100 },
    LOGISTICA_KM_HOTEL: { value: 200 },
    SUPLEMENTO_HOTEL_EUR: { value: 120.0 },
    HORA_FIN_HOTEL: { value: 3 },
    HUB_MENTRIDA_POSTAL_CODE: { value: '45214' },
    HUB_MENTRIDA_COORDINATES: {
      latitude: 40.2378,
      longitude: -4.1953,
    },
    DEPOSITO_STRIPE_EUR: { value: 100.0 },
    LIMITE_B2G_LCSP_EUR: { value: 15000.0 },
    SAFE_LCSP_CEILING_EUR: { value: 14250.0 },
    LIMITE_SPL_DB: { value: 75 },
    WATTS_PER_PAX: { value: 12 },
    VAT_RATE: { value: 0.21 },
    CENTRALITA_EAR_OS: { value: '+34 693 693 048' },
    UNIVERSAL_VERTICALS: { value: 'bodas,empresas,gobiernos,familia,arsenal' },
    SPLIT_SOBERANO: {
      artista: 0.8,
      earOs: 0.1,
      vimume: 0.1,
    },
  };

  const entries = Object.entries(ordered).map(([key, value]) => {
    if ('value' in value) {
      const numeric = typeof value.value === 'number' ? value.value.toFixed(2) : value.value;
      return `${key}:${numeric}`;
    }
    const sortedSplit = Object.keys(value)
      .sort()
      .map((k) => `${k}:${value[k].toFixed(4)}`)
      .join(',');
    return `${key}:{${sortedSplit}}`;
  });
  const canonicalStr = entries.sort().join('|');
  const newHash = crypto.createHash('sha256').update(canonicalStr).digest('hex');

  guard = guard.replace(
    /export const KNOWN_GOOD_SSOT_HASH = '[a-f0-9]{64}';/,
    `export const KNOWN_GOOD_SSOT_HASH = '${newHash}';`,
  );
  fs.writeFileSync(GUARD_PATH, guard, 'utf8');

  // Actualizar cualquier test en src/ o scripts/ que compare contra el hash sellado previo
  if (oldHash && oldHash !== newHash) {
    const scanDirs = [path.join(ROOT, 'src'), path.join(ROOT, 'scripts')];
    const walk = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|js|cjs|mjs)$/.test(entry.name) && full !== GUARD_PATH) {
          const text = fs.readFileSync(full, 'utf8');
          if (text.includes(oldHash)) {
            fs.writeFileSync(full, text.split(oldHash).join(newHash), 'utf8');
          }
        }
      }
    };
    for (const d of scanDirs) walk(d);
  }

  return newHash;
}

function initializeEarState() {
  const initialState = {
    system: 'EAR_OS_V2',
    level: 'NIVEL_5_SPEC_DRIVEN',
    activeCommit: 'fd588218',
    prodStatus: 'FRESH',
    activeVerticals: ['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal'],
    centralita: '+34693693048',
    finopsProtocol: 'BLACK_BOX_LEDGER',
    nextMilestone: 'MASS_VENDOR_INGESTION',
  };
  fs.writeFileSync(EAR_STATE_PATH, `${JSON.stringify(initialState, null, 2)}\n`, 'utf8');
}

function main() {
  updateAgentsMd();
  updateClineRules();
  updateSsotAndGuard();
  initializeEarState();
  process.stdout.write('SIGMA://STATE_V1 | STATUS:OK | PHASE:CONSTITUTION_SEALED | NEXT:READY\n');
}

main();
