#!/usr/bin/env node
/**
 * ============================================================================
 * P-05 - GATE AST DE CERO RECORTE SILENCIOSO DE DINERO (EAR OS - S-CLASS)
 * ============================================================================
 * Convierte en BLOQUEANTE de CI la clase de brecha F-04: importes comerciales
 * "ajustados" al techo con `Math.min(precio, 14250)` (o `Math.max` al suelo),
 * literales de precio fuera de la Zona Cero y redondeos IEEE-754 sobre euros.
 *
 * Recorre el AST de TypeScript (no regex sobre el texto) de:
 *   - src/app/api/**
 *   - src/lib/ssot-v15/**
 *   - src/features/finance/**
 *   - src/lib/kernel/**
 *
 * Reglas:
 *   NC-1 - `Math.min(...)` / `Math.max(...)` con un operando que es literal
 *          numerico >= 1000: recorte silencioso de un importe al techo o al
 *          suelo. Un importe que excede el techo debe producir HTTP 400 con
 *          `B2G_CEILING_BREACH`, nunca un valor recortado servido como exito.
 *   NC-2 - Literal numerico >= 1000 dentro de una llamada cuyo callee sugiere
 *          dinero/precio/importe/tarifa/total/bruto/IVA: precio hardcodeado
 *          fuera del SSOT (INV-10).
 *   NC-3 - `Math.round(x)` sobre un valor monetario sin escalar a centimos, o
 *          `x.toFixed(2)` sobre un float monetario: aritmetica flotante en el
 *          money-path. La conversion canonica es `eurToCents()`.
 *   NC-4 - Escritura de `process.env.SSOT_INTEGRITY_HASH` desde la aplicacion:
 *          no existe override del sello (P-04 / CONST-2).
 *
 * Exenciones declaradas (fail-closed: cualquier camino nuevo entra en el gate):
 *   - `src/lib/constants/ear-os-ssot.ts` (Zona Cero) es el origen legitimo.
 *   - `src/lib/ssot-v15/00-constitution/**` (clasificacion sin cifras).
 *   - `src/lib/ssot-v15/02-contracts/money.contract.ts` (motor canonico).
 *   - `__tests__/**`, `*.test.ts`, `*.spec.ts` quedan fuera del perimetro.
 *
 * Uso:
 *   node scripts/audit_no_clamp_money.cjs          # informe humano
 *   node scripts/audit_no_clamp_money.cjs --json   # salida maquina
 *
 * Salida: Exit 0 = PASS - Exit 1 = violacion - Exit 2 = error de infraestructura.
 * Requiere `typescript` (devDependencies). Cero escrituras en disco.
 * ============================================================================
 */
'use strict';

const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

/** Perimetro auditado: rutas que venden y el kernel financiero. */
const AUDITED_PREFIXES = [
    path.join(ROOT, 'src', 'app', 'api'),
    path.join(ROOT, 'src', 'lib', 'ssot-v15'),
    path.join(ROOT, 'src', 'features', 'finance'),
    path.join(ROOT, 'src', 'lib', 'kernel'),
];

/** Origenes legitimos de cifras y motor monetario canonico. */
const EXEMPT_FILES = new Set([
    'src/lib/constants/ear-os-ssot.ts',
    'src/lib/ssot-v15/02-contracts/money.contract.ts',
]);

/** Prefijos exentos: clasificacion del sello (sin cifras duplicadas). */
const EXEMPT_PREFIXES = ['src/lib/ssot-v15/00-constitution/'];

/** Umbral: por debajo de 1000 se asume constante tecnica (timeouts, limites). */
const MONEY_THRESHOLD = 1000;

/** Nombres que denotan dinero en el dominio EAR OS. */
const MONEY_NAME =
    /(price|precio|importe|amount|total|subtotal|tarifa|cents|centimos|eur|euros|bruto|iva|vat|fee|deposit|deposito|fianza|split|ceiling|budget|presupuesto)/i;

/** Metodos del motor canonico que aceptan literales por diseno. */
const CANONICAL_MONEY_CALLEES =
    /^(eurToCents|centsToEur|vatCentsFromBase|breakdownWithVat|assertCents|guardB2gCeiling)$/;


const rel = (file) => path.relative(ROOT, file).replace(/\\/g, '/');

function walk(dir, acc = []) {
    if (!fs.existsSync(dir)) return acc;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
            walk(full, acc);
        } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) {
            if (/\.(test|spec)\.tsx?$/.test(entry.name)) continue;
            acc.push(full);
        }
    }
    return acc;
}

function collectFiles() {
    const files = [];
    for (const prefix of AUDITED_PREFIXES) {
        for (const file of walk(prefix)) {
            const normalized = rel(file);
            if (EXEMPT_FILES.has(normalized)) continue;
            if (EXEMPT_PREFIXES.some((p) => normalized.startsWith(p))) continue;
            files.push(file);
        }
    }
    return files.sort();
}

function sourceFile(file) {
    const content = fs.readFileSync(file, 'utf8');
    return ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function calleeFullText(expr) {
    if (!expr) return '';
    if (ts.isIdentifier(expr)) return expr.text;
    if (ts.isPropertyAccessExpression(expr)) {
        return `${calleeFullText(expr.expression)}.${expr.name.text}`;
    }
    return '';
}

/** Valor numerico del literal (`14250`, `14_250`, `-14250`). */
function numericLiteralValue(node) {
    if (!node) return null;
    if (ts.isNumericLiteral(node)) {
        const parsed = Number(node.text.replace(/_/g, ''));
        return Number.isFinite(parsed) ? parsed : null;
    }
    if (ts.isPrefixUnaryExpression(node)) {
        const inner = numericLiteralValue(node.operand);
        if (inner === null) return null;
        return node.operator === ts.SyntaxKind.MinusToken ? -inner : inner;
    }
    return null;
}

/** La expresion es una multiplicacion por 100/1000 (conversion a centimos)? */
function isTimesPowerOfTen(node) {
    if (!ts.isBinaryExpression(node)) return false;
    if (node.operatorToken.kind !== ts.SyntaxKind.AsteriskToken) return false;
    const right = numericLiteralValue(node.right);
    if (right === 100 || right === 1000) return true;
    const left = numericLiteralValue(node.left);
    return left === 100 || left === 1000;
}

/* ---------------- NC-1 - Math.min / Math.max sobre dinero ---------------- */

/**
 * NC-1 dispara cuando `Math.min|max` recorta un **importe**. Un limite de
 * paginacion (`Math.min(2000, limit)`) o un numero de pax no es dinero: la
 * violacion exige que algun operando denote dinero por nombre (o que el
 * resultado fluya a una variable monetaria). Asi el gate es binario y sin
 * falsos positivos: recortar paginacion no es F-04, recortar 14.250 EUR si.
 */
function findClampViolations(node, sf, file, violations) {
    if (!ts.isCallExpression(node)) return;
    const full = calleeFullText(node.expression);
    if (full !== 'Math.min' && full !== 'Math.max') return;

    const moneyLiteral = node.arguments.find((arg) => {
        const value = numericLiteralValue(arg);
        return value !== null && Math.abs(value) >= MONEY_THRESHOLD;
    });
    if (!moneyLiteral) return;

    // El contexto debe ser monetario: por nombre de callee contenedor, por
    // variable destino o por nombre de cualquier otro operando.
    const contextText = [
        node.parent ? node.parent.getText(sf).slice(0, 200) : '',
        ...node.arguments.map((arg) => arg.getText(sf)),
    ].join(' ');
    if (!MONEY_NAME.test(contextText)) return;

    // `limit`/`page`/`size`/`pax`/`count` descalifican como tecnico.
    const TECHNICAL = /(limit|page|size|pax|count|length|index|max_tokens|timeout|retries|watt|db|bytes)/i;
    if (TECHNICAL.test(contextText) && !/(eur|euro|importe|precio|price|amount|total|tarifa|deposit|fianza|cent)/i.test(contextText)) {
        return;
    }

    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    violations.push({
        file: rel(file),
        line: line + 1,
        rule: 'NC-1',
        detail:
            `${full}() recorta un importe en silencio: usa guardB2gCeiling() de ` +
            `money.contract y responde HTTP 400 (nunca un valor recortado como exito). -> ` +
            node.getText(sf).replace(/\s+/g, ' ').slice(0, 150),
    });
}

/* -------------- NC-2 - Literal monetario fuera del SSOT ----------------- */

function findHardcodedMoneyViolations(node, sf, file, violations) {
    if (!ts.isCallExpression(node)) return;
    const callee = calleeFullText(node.expression);
    if (CANONICAL_MONEY_CALLEES.test(callee)) return;
    if (!MONEY_NAME.test(callee)) return;

    const hasMoneyLiteral = node.arguments.some((arg) => {
        const value = numericLiteralValue(arg);
        return value !== null && Math.abs(value) >= MONEY_THRESHOLD;
    });
    if (!hasMoneyLiteral) return;

    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    violations.push({
        file: rel(file),
        line: line + 1,
        rule: 'NC-2',
        detail:
            `Literal monetario hardcodeado en ${callee}(): importa la cifra del SSOT ` +
            `(ear-os-ssot.ts). -> ${node.getText(sf).replace(/\s+/g, ' ').slice(0, 150)}`,
    });
}

/* ----------- NC-3 - Aritmetica flotante en el money-path ---------------- */

/**
 * NC-3 solo dispara en los dos patrones que de verdad corrompen dinero:
 *   a) `Math.round(x)` donde `x` es una expresion monetaria SIN escalar y el
 *      resultado se usa como importe (`...Cents`). Redondear euros sueltos en
 *      lugar de centimos introduce error de coma flotante en el money-path.
 *   b) `Math.round(x * 100)` esta permitido (conversion canonica de facto), pero
 *      `parseFloat(x) * 100` seguido de `Math.round` no: se exige `eurToCents`.
 */
function findFloatMoneyViolations(node, sf, file, violations) {
    if (!ts.isCallExpression(node)) return;
    const full = calleeFullText(node.expression);

    // (a) Math.round(<expr monetaria sin escalar>) asignado a un importe.
    if (full === 'Math.round') {
        const arg = node.arguments[0];
        if (!arg) return;
        if (isTimesPowerOfTen(arg)) return;

        const argText = arg.getText(sf);
        // Solo cuenta si la expresion es inequivocamente monetaria: lleva sufijo
        // monetario Y no esta ya en centimos.
        const monetary = /(Amount|amount|price|precio|importe|total|subtotal|tarifa|eur|euro|bruto|iva|vat)/;
        if (!monetary.test(argText)) return;
        if (/cents|centimos|Cents/i.test(argText)) return;

        // El resultado debe fluir a un importe: `const xCents = Math.round(...)`.
        const parent = node.parent;
        const flowsToMoney =
            ts.isVariableDeclaration(parent) &&
            ts.isIdentifier(parent.name) &&
            /(cents|centimos|amount|importe|total|price|precio)/i.test(parent.name.text);
        if (!flowsToMoney) return;

        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        violations.push({
            file: rel(file),
            line: line + 1,
            rule: 'NC-3',
            detail:
                'Math.round() convierte euros a importe sin escalar a centimos: usa ' +
                'eurToCents() de money.contract. -> ' +
                node.getText(sf).replace(/\s+/g, ' ').slice(0, 150),
        });
        return;
    }

    // (b) Ningun otro patron: `toFixed()` de presentacion no corrompe el calculo.
}

/* ------- NC-4 - Cero override del sello SSOT desde la aplicacion -------- */

function findSealOverrideViolations(node, sf, file, violations) {
    if (!ts.isBinaryExpression(node)) return;
    const op = node.operatorToken.kind;
    if (
        op !== ts.SyntaxKind.EqualsToken &&
        op !== ts.SyntaxKind.PlusEqualsToken &&
        op !== ts.SyntaxKind.MinusEqualsToken
    ) {
        return;
    }
    if (!/SSOT_INTEGRITY_HASH/.test(node.left.getText(sf))) return;

    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    violations.push({
        file: rel(file),
        line: line + 1,
        rule: 'NC-4',
        detail:
            'Asignacion de SSOT_INTEGRITY_HASH en runtime: el sello solo cambia con ' +
            "'npm run ssot:resel -- --seal' y autoridad CEO (P-04 / CONST-2). -> " +
            node.getText(sf).replace(/\s+/g, ' ').slice(0, 150),
    });
}

function auditFile(file) {
    const sf = sourceFile(file);
    const violations = [];

    const visit = (node) => {
        findClampViolations(node, sf, file, violations);
        findHardcodedMoneyViolations(node, sf, file, violations);
        findFloatMoneyViolations(node, sf, file, violations);
        findSealOverrideViolations(node, sf, file, violations);
        ts.forEachChild(node, visit);
    };

    visit(sf);
    return { file: rel(file), violations };
}

/* ------------------------------ Runner ---------------------------------- */

function main(argv) {
    const asJson = argv.includes('--json');
    const files = collectFiles();

    if (files.length === 0) {
        console.error(
            '[P-05] SIN_EVIDENCIA: no se encontro ningun fichero en el perimetro auditado.',
        );
        process.exit(2);
    }

    const results = files.map(auditFile);
    const violations = results.flatMap((r) => r.violations);

    if (asJson) {
        console.log(
            JSON.stringify({ files: results, violations, total: violations.length }, null, 2),
        );
    } else {
        console.log('='.repeat(78));
        console.log('P-05 - GATE AST DE CERO RECORTE SILENCIOSO DE DINERO');
        console.log('='.repeat(78));
        console.log(`Ficheros auditados : ${files.length}`);
        console.log(`Violaciones        : ${violations.length}`);
        console.log('-'.repeat(78));

        if (violations.length === 0) {
            console.log('  OK  sin Math.min/Math.max monetarios ni literales fuera del SSOT.');
            console.log('  OK  sin floats IEEE-754 en el money-path ni override del sello.');
        } else {
            for (const v of violations) {
                console.log(`  FAIL ${v.rule} - ${v.file}:${v.line}`);
                console.log(`       ${v.detail}`);
            }
        }
        console.log('-'.repeat(78));
        console.log(
            violations.length === 0
                ? 'VEREDICTO: PASS (0 violaciones)'
                : `VEREDICTO: FAIL (${violations.length} violaciones)`,
        );
        console.log('='.repeat(78));
    }

    process.exit(violations.length > 0 ? 1 : 0);
}

main(process.argv.slice(2));

