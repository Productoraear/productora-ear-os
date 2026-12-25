#!/usr/bin/env node
/**
 * ============================================================================
 * EAR OS · AST COHERENCE GUARD (scripts/audit_repo_coherence.ts)
 * ============================================================================
 * Auditoría determinista basada en AST de TypeScript (cero regex sobre código
 * crudo) para impedir regresiones de deuda oculta:
 *
 *   COH-1 · Jerga interna visible al cliente en JSX (`JsxText`, `aria-label`,
 *           `title`, `alt`, `placeholder`) de superficies públicas
 *           (`src/components/**` excluyendo `admin/`, y `src/app/(public)/**`).
 *   COH-2 · Fugas de jerga en respuestas directas de `src/app/api/agents/**`
 *           (excluyendo bloques de reglas negativas del system prompt y
 *           sanitizadores).
 *   COH-3 · Descuentos hardcoded (> 0) o tarifas/techos canónicos hardcodeados
 *           en `src/lib/agents/**` y `src/lib/governance/**` sin importar de
 *           `@/lib/constants/ear-os-ssot`.
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/audit_repo_coherence.ts
 *   node ./node_modules/tsx/dist/cli.mjs scripts/audit_repo_coherence.ts --report
 *
 * Salida: Exit 0 = PASS · Exit 1 = violaciones bloqueantes.
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

interface CoherenceViolation {
  readonly rule: 'COH-1' | 'COH-2' | 'COH-3';
  readonly file: string;
  readonly line: number;
  readonly term: string;
  readonly snippet: string;
}

const VISIBLE_JSX_ATTRS = new Set([
  'aria-label',
  'title',
  'alt',
  'placeholder',
]);

/** Términos de jerga interna prohibidos en texto visible al cliente. */
const FORBIDDEN_PUBLIC_JARGON: ReadonlyArray<{ readonly label: string; readonly re: RegExp; readonly allowInB2g?: boolean }> = [
  { label: 'Price-Lock', re: /\bPrice-Lock\b/i },
  { label: 'S-Class', re: /\bS-Class\b/i },
  { label: 'SSOT', re: /\bSSOT\b/ },
  { label: 'SHA-256', re: /\bSHA-256\b/i },
  { label: 'W/pax', re: /\bW\/pax\b/i },
  { label: 'Split Soberano', re: /\bSplit\s+Soberano\b/i },
  { label: 'PENDING_ACK', re: /\bPENDING_ACK\b/ },
  { label: 'LCSP', re: /\bLCSP\b/, allowInB2g: true },
  { label: 'Zarautz', re: /\bZarautz\b/i },
];

/**
 * Superficies donde mencionar la Ley 9/2017 LCSP o términos institucionales
 * forma parte del dominio legal público B2G (ayuntamientos/licitaciones).
 */
function isB2gLegalPath(relFile: string): boolean {
  return /(^|\/)(b2g|licitaciones|ayuntamientos|gobiernos|instituciones|legal|transparencia|soberania-tecnica)(\/|$)/i.test(
    relFile,
  );
}

/** Rutas internas (no cara al cliente final) dentro de `src/components/**`. */
function isInternalComponentPath(relFile: string): boolean {
  return (
    relFile.startsWith('src/components/admin/') ||
    relFile.startsWith('src/components/sandbox/') ||
    relFile.startsWith('src/components/studio/') ||
    relFile.startsWith('src/components/vendor/') ||
    relFile.startsWith('src/components/dev/') ||
    relFile.startsWith('src/components/debug/') ||
    relFile.startsWith('src/components/oracle/') ||
    relFile.startsWith('src/components/dashboard/') ||
    relFile.startsWith('src/components/panel/')
  );
}

function rel(filePath: string): string {
  return path.relative(ROOT, filePath).replace(/\\/g, '/');
}

function walkTsFiles(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__tests__' || entry.name === '.next') {
        continue;
      }
      walkTsFiles(full, acc);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) {
      if (/\.(test|spec)\.tsx?$/.test(entry.name)) continue;
      acc.push(full);
    }
  }
  return acc;
}

function parseSource(filePath: string): { sf: ts.SourceFile; content: string } {
  const content = fs.readFileSync(filePath, 'utf8');
  const kind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return {
    sf: ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, kind),
    content,
  };
}

function lineOf(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

function cleanSnippet(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 110);
}

function checkJargonText(
  text: string,
  relFile: string,
  line: number,
  rule: 'COH-1' | 'COH-2',
  violations: CoherenceViolation[],
): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  const b2g = isB2gLegalPath(relFile);

  for (const item of FORBIDDEN_PUBLIC_JARGON) {
    if (item.allowInB2g && b2g) continue;
    if (item.re.test(trimmed)) {
      violations.push({
        rule,
        file: relFile,
        line,
        term: item.label,
        snippet: cleanSnippet(trimmed),
      });
    }
  }
}

/** COH-1: Solo JSX visible (`JsxText` y atributos visibles) en componentes/páginas públicas. */
function auditPublicUiFile(filePath: string, violations: CoherenceViolation[]): void {
  const relFile = rel(filePath);
  if (isInternalComponentPath(relFile)) return;

  const { sf } = parseSource(filePath);

  const inspectStringExpr = (expr: ts.Expression, line: number): void => {
    if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
      checkJargonText(expr.text, relFile, line, 'COH-1', violations);
    } else if (ts.isTemplateExpression(expr)) {
      checkJargonText(expr.head.text, relFile, line, 'COH-1', violations);
      for (const span of expr.templateSpans) {
        checkJargonText(span.literal.text, relFile, line, 'COH-1', violations);
      }
    } else if (ts.isConditionalExpression(expr)) {
      inspectStringExpr(expr.whenTrue, lineOf(sf, expr.whenTrue));
      inspectStringExpr(expr.whenFalse, lineOf(sf, expr.whenFalse));
    } else if (ts.isParenthesizedExpression(expr)) {
      inspectStringExpr(expr.expression, line);
    }
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      const txt = node.getText(sf);
      if (txt.trim().length > 0) {
        checkJargonText(txt, relFile, lineOf(sf, node), 'COH-1', violations);
      }
    } else if (ts.isJsxExpression(node) && node.expression && node.parent && ts.isJsxElement(node.parent)) {
      inspectStringExpr(node.expression, lineOf(sf, node.expression));
    } else if (ts.isJsxAttribute(node)) {
      const attrName = node.name.getText(sf);
      if (VISIBLE_JSX_ATTRS.has(attrName) && node.initializer) {
        if (ts.isStringLiteral(node.initializer)) {
          checkJargonText(node.initializer.text, relFile, lineOf(sf, node.initializer), 'COH-1', violations);
        } else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
          inspectStringExpr(node.initializer.expression, lineOf(sf, node.initializer.expression));
        }
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
}

/** COH-2: Respuestas literales en `src/app/api/agents/**` (solo `aiReply`/`reply`). */
function auditAgentApiFile(filePath: string, violations: CoherenceViolation[]): void {
  const relFile = rel(filePath);
  const { sf } = parseSource(filePath);

  const checkLiteral = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      // Omitir líneas de regla negativa en prompts ("PROHIBIDO decir ...")
      if (/prohibido\s+(decir|usar|escribir|citar)/i.test(node.text)) return;
      checkJargonText(node.text, relFile, lineOf(sf, node), 'COH-2', violations);
    } else if (ts.isTemplateExpression(node)) {
      const combined = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(' ');
      if (/prohibido\s+(decir|usar|escribir|citar)/i.test(combined)) return;
      checkJargonText(combined, relFile, lineOf(sf, node), 'COH-2', violations);
    } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      checkLiteral(node.left);
      checkLiteral(node.right);
    } else if (ts.isConditionalExpression(node)) {
      checkLiteral(node.whenTrue);
      checkLiteral(node.whenFalse);
    } else if (ts.isParenthesizedExpression(node)) {
      checkLiteral(node.expression);
    }
  };

  const visit = (node: ts.Node): void => {
    // Asignación directa a `aiReply = ...` o `aiReply += ...`
    if (
      ts.isBinaryExpression(node) &&
      (node.operatorToken.kind === ts.SyntaxKind.EqualsToken ||
        node.operatorToken.kind === ts.SyntaxKind.PlusEqualsToken) &&
      ts.isIdentifier(node.left) &&
      /^(aiReply|replyText|reply)$/i.test(node.left.text)
    ) {
      checkLiteral(node.right);
    }
    // Propiedad `{ reply: '...' }`
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'reply'
    ) {
      checkLiteral(node.initializer);
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
}

/**
 * COH-3: Descuentos hardcoded (> 0) o tarifas/techos canónicos hardcodeados
 * en `src/lib/agents/**` y `src/lib/governance/**` sin importar de `ear-os-ssot`.
 */
const DISCOUNT_NAME_RE = /(discountPct|discountEur|descuentoPct|descuentoEur|discountRate)/i;
const TARIFF_CONST_NAME_RE =
  /(TARIFA|PRECIO|CACHE|CACH[EÉ]|DEPOSITO|FIANZA|SUPLEMENTO|HOTEL|TECHO|CEILING|LCSP|RANCHERA|SOLISTA|B2G).*(EUR|PRICE|COST|PCT|LIMIT|CEILING)?/i;
const FORBIDDEN_TARIFF_NUMBERS = new Set([180, 350, 550, 750, 14250, 14500, 15000]);

function extractNumericLiteral(expr: ts.Expression): number | null {
  if (ts.isNumericLiteral(expr)) {
    const val = Number(expr.text.replace(/_/g, ''));
    return Number.isFinite(val) ? val : null;
  }
  if (ts.isParenthesizedExpression(expr)) {
    return extractNumericLiteral(expr.expression);
  }
  return null;
}

function auditAgentsAndGovernanceFile(filePath: string, violations: CoherenceViolation[]): void {
  const relFile = rel(filePath);
  const { sf, content } = parseSource(filePath);
  const importsSsot = /from\s+['"]@\/lib\/constants\/ear-os-ssot['"]/.test(content);

  const checkDiscountExpr = (name: string, expr: ts.Expression): void => {
    const visitVal = (n: ts.Node): void => {
      if (ts.isNumericLiteral(n)) {
        const val = Number(n.text.replace(/_/g, ''));
        if (val > 0) {
          violations.push({
            rule: 'COH-3',
            file: relFile,
            line: lineOf(sf, n),
            term: `hardcoded-discount:${name}=${val}`,
            snippet: cleanSnippet(n.parent.getText(sf)),
          });
        }
      } else {
        ts.forEachChild(n, visitVal);
      }
    };
    visitVal(expr);
  };

  const visit = (node: ts.Node): void => {
    // 1. VariableDeclaration: const discountPct = ... o const RANCHERA_EXCLUSIVA_EUR = 180
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const varName = node.name.text;
      if (DISCOUNT_NAME_RE.test(varName)) {
        checkDiscountExpr(varName, node.initializer);
      } else if (!importsSsot && TARIFF_CONST_NAME_RE.test(varName)) {
        const val = extractNumericLiteral(node.initializer);
        if (val !== null && FORBIDDEN_TARIFF_NUMBERS.has(val)) {
          violations.push({
            rule: 'COH-3',
            file: relFile,
            line: lineOf(sf, node),
            term: `hardcoded-tariff:${varName}=${val}`,
            snippet: cleanSnippet(node.getText(sf)),
          });
        }
      }
    }

    // 2. PropertyAssignment: { discountPct: 10 }
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)) {
      const propName = node.name.text;
      if (DISCOUNT_NAME_RE.test(propName)) {
        const val = extractNumericLiteral(node.initializer);
        if (val !== null && val > 0) {
          violations.push({
            rule: 'COH-3',
            file: relFile,
            line: lineOf(sf, node),
            term: `hardcoded-discount:${propName}=${val}`,
            snippet: cleanSnippet(node.getText(sf)),
          });
        }
      }
    }

    // 3. String literal en governance con techo B2G incorrecto ("14.500" / "14500")
    if (
      relFile.startsWith('src/lib/governance/') &&
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      /\b14[.,]?500\b/.test(node.text)
    ) {
      violations.push({
        rule: 'COH-3',
        file: relFile,
        line: lineOf(sf, node),
        term: 'b2g-ceiling-drift:14500',
        snippet: cleanSnippet(node.text),
      });
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);
}

function main(): void {
  const reportOnly = process.argv.includes('--report');
  const asJson = process.argv.includes('--json');
  const violations: CoherenceViolation[] = [];

  const publicDirs = [
    path.join(ROOT, 'src', 'components'),
    path.join(ROOT, 'src', 'app', '(public)'),
  ];
  const publicFiles = publicDirs.flatMap((d) => walkTsFiles(d));
  for (const f of publicFiles) {
    auditPublicUiFile(f, violations);
  }

  const agentApiFiles = walkTsFiles(path.join(ROOT, 'src', 'app', 'api', 'agents'));
  for (const f of agentApiFiles) {
    auditAgentApiFile(f, violations);
  }

  const logicFiles = [
    ...walkTsFiles(path.join(ROOT, 'src', 'lib', 'agents')),
    ...walkTsFiles(path.join(ROOT, 'src', 'lib', 'governance')),
  ];
  for (const f of logicFiles) {
    auditAgentsAndGovernanceFile(f, violations);
  }

  if (asJson) {
    console.log(JSON.stringify({ total: violations.length, violations }, null, 2));
    process.exit(0);
  }

  const byRule = {
    'COH-1': violations.filter((v) => v.rule === 'COH-1').length,
    'COH-2': violations.filter((v) => v.rule === 'COH-2').length,
    'COH-3': violations.filter((v) => v.rule === 'COH-3').length,
  };

  console.log('==============================================================================');
  console.log('EAR OS · AST COHERENCE GUARD (COH-1 / COH-2 / COH-3)');
  console.log('==============================================================================');
  console.log(`Public UI files    : ${publicFiles.length}`);
  console.log(`Agent API files    : ${agentApiFiles.length}`);
  console.log(`Agents/Gov files   : ${logicFiles.length}`);
  console.log(`Violaciones        : ${violations.length} (COH-1=${byRule['COH-1']}, COH-2=${byRule['COH-2']}, COH-3=${byRule['COH-3']})`);
  console.log('------------------------------------------------------------------------------');

  if (violations.length === 0) {
    console.log('  OK  0 fugas de jerga visible en JSX/API de agentes.');
    console.log('  OK  0 descuentos hardcoded ni deriva de tarifas/techos en agents/governance.');
  } else {
    for (const v of violations.slice(0, 80)) {
      console.log(`  FAIL ${v.rule} - ${v.file}:${v.line} [${v.term}]`);
      console.log(`       ${v.snippet}`);
    }
    if (violations.length > 80) {
      console.log(`  ... y ${violations.length - 80} violaciones adicionales.`);
    }
  }

  console.log('------------------------------------------------------------------------------');
  console.log(
    violations.length === 0
      ? 'VEREDICTO: PASS (0 violaciones)'
      : `VEREDICTO: FAIL (${violations.length} violaciones)`,
  );
  console.log('==============================================================================');

  if (!reportOnly && violations.length > 0) {
    process.exit(1);
  }
  process.exit(0);
}

main();
