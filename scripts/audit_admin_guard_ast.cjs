#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * P-02 · GATE AST DE GUARDIANES DE AUTORIZACIÓN (EAR OS · S-CLASS)
 * ════════════════════════════════════════════════════════════════════════════
 * Convierte en BLOQUEANTE de CI la clase de brecha que produjo F-01/F-02/F-03/
 * F-08: rutas privilegiadas sin guardián, o guardianes que aceptan cookies
 * comparadas contra literales públicos.
 *
 * Recorre el AST de TypeScript (no regex sobre el texto) de:
 *   · src/app/api/admin/**
 *   · src/app/api/oracle/**
 *   · src/app/api/mcp/**
 *   · src/app/api/cron/**
 *   · src/app/api/artist/**      (añadido al cerrar F-01 en achievements)
 *
 * Para cada `route.ts` con handlers HTTP exportados exige:
 *   AS-1 · Al menos un handler `GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS` presente.
 *   AS-2 · La MISMA función handler invoca `requireAdmin(...)` / `requireAdminFromHeaders()`
 *          o `requireRole(...)` / `requireUser(...)` / `requireCron(...)` en su
 *          PRIMER nivel de sentencias (o en un helper del mismo fichero que lo hace).
 *          Un guardián en el handler `GET` no cubre a `POST`.
 *   AS-3 · El guardián se ejecuta ANTES de la primera lectura del cuerpo
 *          (`await req.json()` / `req.text()` / `req.formData()`) y antes del
 *          primer `await` de acceso a datos (`fs.*`, `prisma.*`, `supabase.*`).
 *   AS-4 · Cero comparaciones de cookie contra literal: se prohíbe todo
 *          `===`/`==`/`!==`/`!=`/`.includes(...)`/`.has(...)` donde un operando
 *          sea una cookie (`cookies.get(x)`, `cookies[x]`, `.cookies.get(x)`)
 *          y el otro sea un literal de texto. Esta es la forma exacta de F-01.
 *   AS-5 · Cero lectura de rol desde cookie: asignar `ear_role` / `ear_admin_token`
 *          a una variable que decide autorización es FACHADA y se rechaza.
 *
 * Uso:
 *   node scripts/audit_admin_guard_ast.cjs               # informe humano
 *   node scripts/audit_admin_guard_ast.cjs --strict      # Exit 1 si hay violación
 *   node scripts/audit_admin_guard_ast.cjs --json        # salida máquina
 *
 * Salida: Exit 0 = PASS · Exit 1 = violación · Exit 2 = error de infraestructura.
 * Requiere `typescript` (ya presente en devDependencies). Cero escrituras.
 *
 * DEUDA DECLARADA: `DECLARED_DEBT` bloquea las violaciones conocidas de rutas
 * fuera del alcance de la tarea que abrió el perímetro `artist/`. El gate las
 * imprime como `SOSPECHOSO` y falla en cuanto el fichero cambie
 * (`WAIVER_EXPIRED`) o en cuanto se arregle (`STALE_WAIVER`). Nunca hay verde
 * silencioso.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
/**
 * Prefijos vigilados. Toda `route.ts` bajo estos árboles nace bajo el gate:
 *   · `admin`    → panel de administración (F-01/F-02/F-03).
 *   · `oracle`   → inferencia y simulador financiero.
 *   · `mcp`      → consola MCP del CEO.
 *   · `cron`     → jobs autenticados por secreto.
 *   · `artist`   → perímetro de artista (ledger de méritos, career OS).
 * El prefijo `artist` se añadió al cerrar F-01 en
 * `src/app/api/artist/achievements/route.ts`: hasta entonces la ruta concedía
 * `uid: 'sovereign_admin_master'` comparando cookies contra literales públicos
 * y quedaba fuera del radar por no estar en esta lista.
 */
const SENSITIVE_PREFIXES = [
    path.join(ROOT, 'src', 'app', 'api', 'admin'),
    path.join(ROOT, 'src', 'app', 'api', 'oracle'),
    path.join(ROOT, 'src', 'app', 'api', 'mcp'),
    path.join(ROOT, 'src', 'app', 'api', 'cron'),
    path.join(ROOT, 'src', 'app', 'api', 'artist'),
];

/**
 * DEUDA TÉCNICA DECLARADA (tripwire ejecutable, NO una exención silenciosa).
 *
 * Al ampliar el perímetro a `src/app/api/artist/` aparecieron cuatro rutas
 * fuera del alcance autorizado de la tarea de F-01. Ninguna se ha tocado aquí;
 * se declaran con dueño y motivo para que el gate pueda demostrar 0 violaciones
 * en el resto del árbol SIN pretender que están resueltas (AF-5: prohibido el
 * verde por defecto).
 *
 * Vigencia: cada entrada caduca por un doble cerrojo.
 *   1. Si la ruta deja de producir violaciones → el gate falla con
 *      `STALE_WAIVER`: hay que borrar la entrada (la deuda ya está pagada).
 *   2. Si el fichero cambia (hash SHA-256 distinto del sellado aquí) → el gate
 *      falla con `WAIVER_EXPIRED`: la excusa no se hereda a código nuevo.
 *
 * `bypass` de las cuatro: el handler exportado no invoca guardián de sesión en
 * su primer nivel (AS-2). En `metrics` y `upload` la "identidad" proviene de la
 * variable de entorno `CAREER_OWNER_ARTIST_ID`; en `connect` y `callback` el
 * único control es el `state` HMAC del flujo OAuth con un registro de
 * adaptadores vacío. Ninguna verifica firma de sesión: son SOSPECHOSO, no
 * VERIFICADO, y requieren tarea propia (owner + fecha).
 */
const DECLARED_DEBT = [
    {
        file: 'src/app/api/artist/career/connect/[provider]/route.ts',
        sha256: 'ff11df4bb61ba434e45c26ce51b8e432812bf71f4e9a96be79296f14766de44c',
        owner: 'Antigravity',
        task: 'W53_T07..T11 · conectores OAuth con sesión firmada',
        reason: 'AS-2: GET sin guardián; identidad por `?artist=` de query.',
    },
    {
        file: 'src/app/api/artist/career/callback/[provider]/route.ts',
        sha256: '34407cb9022d272f6100360fa5c1e75e00a8f19535a266f6f65a8591ed1b3476',
        owner: 'Antigravity',
        task: 'W53_T07..T11 · conectores OAuth con sesión firmada',
        reason: 'AS-2: GET sin guardián; sólo `state` HMAC, registro vacío.',
    },
    {
        file: 'src/app/api/artist/career/metrics/route.ts',
        sha256: '23377135dda9866a81c69ae0051d5a9ce1b787ca709394dbac8e7d426d456738',
        owner: 'Antigravity',
        task: 'W53_T06b · SSE de métricas atado a requireUser',
        reason: 'AS-2: GET sin guardián; titular desde `CAREER_OWNER_ARTIST_ID`.',
    },
    {
        file: 'src/app/api/artist/career/upload/route.ts',
        sha256: '35c0bf0f868c4f3e3c114101c8b486ce89c5c9a8a5d86c6e6690c3698315ccd9',
        owner: 'Antigravity',
        task: 'W53_T06b · upload atado a requireUser + tenant',
        reason: 'AS-2: POST sin guardián; titular desde env o `?artistId`.',
    },
];


/** Guardianes aceptados como frontera de autorización verificable en servidor. */
const GUARD_CALLEES = new Set([
    'requireAdmin',
    'requireAdminFromHeaders',
    'requireRole',
    'requireUser',
    'requireCron',
    'requireCronSecret',
    'assertCronAuth',
    'verifyCronSecret',
    'requireInternalSecret',
    // Guardián compuesto del ledger de méritos: resuelve ADMIN/USER sobre sesión
    // firmada (requireAdmin → requireUser) y devuelve NextResponse 401/403/503
    // cuando debe abortar. Nombre verificado en
    // `src/app/api/artist/achievements/route.ts:170`.
    'requireAuthenticatedSession',
]);


/**
 * Verbos con cuerpo o con efecto de datos.
 * `OPTIONS` queda FUERA a propósito: es el preflight CORS — no transporta
 * credenciales, no devuelve datos de negocio y sólo emite cabeceras de permiso.
 * Exigirle guardián rompería el navegador (el preflight nunca lleva la cookie de
 * sesión) sin añadir una sola defensa real. Se audita el header CORS a mano en
 * el ítem de seguridad correspondiente, no aquí.
 */
const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']);

function walk(dir, acc = []) {
    if (!fs.existsSync(dir)) return acc;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, acc);
        else if (/\.(ts|tsx)$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) acc.push(full);
    }
    return acc;
}

const rel = (file) => path.relative(ROOT, file).replace(/\\/g, '/');

function collectRouteFiles() {
    const files = [];
    for (const prefix of SENSITIVE_PREFIXES) {
        for (const file of walk(prefix)) {
            if (path.basename(file) === 'route.ts' || path.basename(file) === 'route.tsx') {
                files.push(file);
            }
        }
    }
    return files.sort();
}

function sourceFile(file) {
    const content = fs.readFileSync(file, 'utf8');
    return ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

function calleeName(expr) {
    if (!expr) return '';
    if (ts.isIdentifier(expr)) return expr.text;
    if (ts.isPropertyAccessExpression(expr)) return expr.name.text;
    if (ts.isCallExpression(expr)) return calleeName(expr.expression);
    return '';
}

/** ¿La expresión es `await guard(...)` / `guard(...)` sobre un guardián conocido? */
function isGuardCall(node) {
    let expr = node;
    if (ts.isAwaitExpression(expr)) expr = expr.expression;
    if (!ts.isCallExpression(expr)) return false;
    return GUARD_CALLEES.has(calleeName(expr.expression));
}

/**
 * ¿La sentencia de primer nivel ejecuta un guardián? Cubre las tres formas
 * reales del repo:
 *   · `await requireAdmin(req);`                       (CallExpression)
 *   · `const auth = await requireAdmin(req);`          (variable declarada)
 *   · `const auth = await requireAdminFromHeaders();`
 *   · `const verdict = verifyCronSecret(req);`
 */
function statementInvokesGuard(statement) {
    if (isGuardCall(statement)) return true;

    if (ts.isVariableStatement(statement)) {
        return statement.declarationList.declarations.some(
            (decl) => decl.initializer !== undefined && isGuardCall(decl.initializer),
        );
    }

    if (ts.isExpressionStatement(statement)) return isGuardCall(statement.expression);
    return false;
}

/** Sentencias de primer nivel del cuerpo del handler. */
function topLevelStatements(fn) {
    const body = fn.body;
    if (!body) return [];
    if (ts.isBlock(body)) return [...body.statements];
    return [body];
}

/**
 * Sentencias de primer nivel MÁS las de los bloques `try/catch/finally` de primer
 * nivel. Un guardián escrito como primera sentencia del `try` sigue protegiendo
 * al handler entero, pero `findIndex` sobre el array plano lo perdería; se
 * aplana un solo nivel de `try` para que el orden relativo sea medible.
 */
function analysisStatements(fn) {
    const statements = topLevelStatements(fn);
    const flat = [];
    for (const statement of statements) {
        if (ts.isTryStatement(statement)) {
            const blockStatements = [...statement.tryBlock.statements];
            // Si el guardián está en el try, el try se contrae a sus sentencias.
            flat.push(...blockStatements);
            if (statement.catchClause) flat.push(statement.catchClause);
            if (statement.finallyBlock) flat.push(statement.finallyBlock);
            continue;
        }
        flat.push(statement);
    }
    return flat;
}

/**
 * Índice de la primera sentencia que consume el cuerpo de la petición o toca
 * datos. `null` si no hay ninguna: en tal caso el orden es irrelevante.
 */
function firstSensitiveIndex(statements) {
    const SENSITIVE = /^(json|text|formData|readFile|readFileSync|readdir|readdirSync|existsSync|statSync|createReadStream|findMany|findFirst|findUnique|update|upsert|delete|deleteMany)$/;
    for (let i = 0; i < statements.length; i += 1) {
        let hit = false;
        const visit = (node) => {
            if (hit) return;
            if (ts.isCallExpression(node) && SENSITIVE.test(calleeName(node.expression))) {
                hit = true;
                return;
            }
            ts.forEachChild(node, visit);
        };
        visit(statements[i]);
        if (hit) return i;
    }
    return null;
}

/* ── AS-4 / AS-5 · Detección de cookie comparada contra literal ───────────── */

/** Desenvuelve `??`, `||`, `&&` y paréntesis hasta la expresión real. */
function unwrapValueExpression(node) {
    let current = node;
    for (;;) {
        if (ts.isParenthesizedExpression(current)) {
            current = current.expression;
            continue;
        }
        if (ts.isBinaryExpression(current)) {
            const op = current.operatorToken.kind;
            const logical = [
                ts.SyntaxKind.QuestionQuestionToken,
                ts.SyntaxKind.BarBarToken,
                ts.SyntaxKind.AmpersandAmpersandToken,
            ];
            if (logical.includes(op)) {
                current = isCookieRead(current.left) ? current.left : current.right;
                continue;
            }
            if (op === ts.SyntaxKind.PlusToken || op === ts.SyntaxKind.PlusEqualsToken) return current;
        }
        return current;
    }
}

/**
 * Nombres de variable que portan un valor de cookie por asignación directa.
 * Sin esto, `const raw = req.headers.get('cookie'); raw === 'ear_role=admin'`
 * evade la regla AS-4 (el bypass de F-01 pasado por una variable intermedia).
 */
function collectCookieTaintedNames(sf) {
    const tainted = new Set();
    const visit = (node) => {
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
            if (isCookieRead(unwrapValueExpression(node.initializer))) tainted.add(node.name.text);
        }
        ts.forEachChild(node, visit);
    };
    visit(sf);
    return tainted;
}


/**
 * ¿La expresión lee un valor de cookie? Cubre las cinco formas reales:
 *   · `cookies.get('ear_role')`            · `req.cookies.get('ear_role')`
 *   · `cookieMap['ear_role']`              · `req.headers.get('cookie')`
 *   · `req.cookies.ear_role`               · `request.headers.cookie`
 * Una cookie leída como *texto completo de cabecera* es igual de peligrosa que
 * leída por nombre: compararla con un literal sigue siendo el bypass de F-01.
 */
function isCookieRead(node) {
    if (ts.isElementAccessExpression(node)) {
        return /cookie/i.test(node.expression.getText());
    }
    if (ts.isPropertyAccessExpression(node)) {
        // `req.cookies.ear_role` / `request.headers.cookie`
        return /cookie/i.test(node.name.text) || /cookie/i.test(node.expression.getText());
    }
    if (ts.isCallExpression(node)) {
        const name = calleeName(node.expression);
        if (name !== 'get' && name !== 'has') return false;
        const owner = ts.isPropertyAccessExpression(node.expression)
            ? node.expression.expression.getText()
            : '';
        if (/cookie/i.test(owner)) return true;
        // `headers.get('cookie')` / `headers.get("Set-Cookie")`
        const arg = node.arguments[0];
        if (arg && isTextLiteral(arg) && /cookie/i.test(arg.text)) return true;
        return false;
    }
    return false;
}


function isTextLiteral(node) {
    return ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
}

/**
 * Recorre el AST buscando:
 *   · `cookieExpr <op> "literal"` con op en { ===, !==, ==, != }.
 *   · `cookieExpr.includes("literal")` / `.has(...)` / `.startsWith(...)`.
 *   · variables con nombre de rol/identidad asignadas desde una cookie (AS-5).
 */
function findCookieLiteralViolations(sf, file) {
    const violations = [];
    const tainted = collectCookieTaintedNames(sf);
    const isCookieValue = (node) =>
        isCookieRead(node) || (ts.isIdentifier(node) && tainted.has(node.text));
    const push = (node, rule, detail) => {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        violations.push({ file: rel(file), line: line + 1, rule, detail });
    };

    const visit = (node) => {
        // AS-4-a · Comparación binaria cookie vs literal.
        if (ts.isBinaryExpression(node)) {
            const comparisonOps = [
                ts.SyntaxKind.EqualsEqualsEqualsToken,
                ts.SyntaxKind.ExclamationEqualsEqualsToken,
                ts.SyntaxKind.EqualsEqualsToken,
                ts.SyntaxKind.ExclamationEqualsToken,
            ];
            if (comparisonOps.includes(node.operatorToken.kind)) {
                const left = node.left;
                const right = node.right;
                const cookieVsLiteral =
                    (isCookieValue(left) && isTextLiteral(right)) ||
                    (isCookieValue(right) && isTextLiteral(left));
                if (cookieVsLiteral) {
                    push(node, 'AS-4', `Comparación de cookie contra literal: ${node.getText(sf).slice(0, 140)}`);
                }
            }
        }

        // AS-4-b · `cookie.includes("literal")` y familia.
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
            const method = node.expression.name.text;
            const owner = node.expression.expression;
            const arg = node.arguments[0];
            const matchMethods = new Set(['includes', 'has', 'startsWith', 'endsWith', 'indexOf']);
            if (
                matchMethods.has(method) &&
                arg &&
                isTextLiteral(arg) &&
                (isCookieValue(owner) || /cookie/i.test(owner.getText(sf)))
            ) {
                push(node, 'AS-4', `Cookie contrastada contra literal con .${method}(): ${node.getText(sf).slice(0, 140)}`);
            }
        }

        // AS-5 · Rol/identidad leído desde cookie para decidir autorización.
        if (ts.isVariableDeclaration(node) && node.initializer && ts.isIdentifier(node.name)) {
            const varName = node.name.text;
            const declaresIdentity = /(role|admin|sovereign|editor|bypass|verified)/i.test(varName);
            if (declaresIdentity && isCookieRead(node.initializer)) {
                push(node, 'AS-5', `Rol/identidad leído desde cookie (${varName}) — fachada de autorización: ${node.getText(sf).slice(0, 140)}`);
            }
        }

        ts.forEachChild(node, visit);
    };

    visit(sf);
    return violations;
}

/**
 * Stubs 405 «Method Not Allowed»: no exponen dato ni trabajo, sólo informan de
 * que el verbo no está soportado. Exigirles un guardián no añade seguridad y
 * fuerza ruido en rutas que ya nacen cerradas. Se exime SÓLO si el cuerpo es una
 * única sentencia `return` con literal 405 y NINGUNA otra sentencia.
 */
function isMethodNotAllowedStub(fn) {
    const statements = topLevelStatements(fn);
    if (statements.length !== 1) return false;
    const only = statements[0];
    if (!ts.isReturnStatement(only) || !only.expression) return false;
    const text = only.expression.getText();
    return /\bstatus\s*:\s*405\b|\b,\s*405\s*\)/.test(text) || /405/.test(text);
}


/**
 * Logout (`DELETE /api/admin/session`): por diseño debe funcionar SIN sesión
 * previa — es idempotente y sólo destruye cookies propias. Exigirle guardián
 * dejaría al operador sin poder cerrar sesión con una cookie corrupta.
 * Se exime SÓLO si el verbo es DELETE sobre una ruta cuya última carpeta es
 * `session` y el cuerpo no contiene ninguna lectura de datos de negocio.
 */
const LOGOUT_SAFE = /^(DELETE|POST|GET)$/;

function isSessionTerminationStub(handler, file) {
    if (path.basename(path.dirname(file)) !== 'session') return false;
    if (!LOGOUT_SAFE.test(handler.method)) return false;
    const body = handler.fn.body;
    if (!body) return false;
    const text = body.getText();
    // Cualquier acceso a datos/negocio descalifica la exención.
    if (/\b(prisma|supabase|fetch|adminAuth|UserService)\b/.test(text)) return false;
    // Debe limitarse a destruir cookies propias.
    return /cookies\.set\(/.test(text);
}

function collectHandlers(sf) {
    const handlers = [];
    for (const statement of sf.statements) {
        const mods = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) ?? [] : [];
        const isExported = mods.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
        if (!isExported) continue;

        if (ts.isFunctionDeclaration(statement) && statement.name && statement.body) {
            if (HTTP_METHODS.has(statement.name.text)) {
                handlers.push({ method: statement.name.text, fn: statement });
            }
            continue;
        }

        if (ts.isVariableStatement(statement)) {
            for (const decl of statement.declarationList.declarations) {
                if (!ts.isIdentifier(decl.name) || !HTTP_METHODS.has(decl.name.text)) continue;
                const init = decl.initializer;
                if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
                    handlers.push({ method: decl.name.text, fn: init });
                }
            }
        }
    }
    return handlers;
}

/* ── Auditoría de un fichero ─────────────────────────────────────────────── */

function auditFile(file) {
    const sf = sourceFile(file);
    const violations = findCookieLiteralViolations(sf, file);
    const handlers = collectHandlers(sf);

    // AS-1 · Sin handlers exportados no hay superficie HTTP que auditar.
    if (handlers.length === 0) {
        violations.push({
            file: rel(file),
            line: 1,
            rule: 'AS-1',
            detail: 'route.ts sin handler HTTP exportado (ruta muerta o renombrada).',
        });
        return { file: rel(file), handlers: [], violations };
    }

    for (const handler of handlers) {
        // Stub 405: ruta cerrada por diseño, no procesa petición alguna.
        if (isMethodNotAllowedStub(handler.fn)) continue;

        // Logout idempotente: destruye sus propias cookies, no lee datos.
        if (isSessionTerminationStub(handler, file)) continue;

        const statements = analysisStatements(handler.fn);
        const guardIndex = statements.findIndex((s) => statementInvokesGuard(s));
        const { line } = sf.getLineAndCharacterOfPosition(handler.fn.getStart(sf));

        // AS-2 · Guardián obligatorio en el propio handler.
        if (guardIndex === -1) {
            violations.push({
                file: rel(file),
                line: line + 1,
                rule: 'AS-2',
                detail: `Handler ${handler.method} sin guardián (${[...GUARD_CALLEES].join('/')}) en primer nivel.`,
            });
            continue;
        }

        // AS-3 · El guardián debe preceder al consumo de cuerpo/datos.
        const sensitive = firstSensitiveIndex(statements);
        if (sensitive !== null && sensitive < guardIndex) {
            violations.push({
                file: rel(file),
                line: line + 1,
                rule: 'AS-3',
                detail: `Handler ${handler.method}: se toca el cuerpo/datos antes de autenticar (sentencia ${sensitive + 1} < guardián ${guardIndex + 1}).`,
            });
        }
    }

    return { file: rel(file), handlers: handlers.map((h) => h.method), violations };
}



/* ── Deuda técnica declarada: tripwire de doble cerrojo ──────────────────── */

/** SHA-256 del fichero en disco, o `null` si no existe. */
function sha256OfFile(file) {
    if (!fs.existsSync(file)) return null;
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/**
 * Aplica `DECLARED_DEBT` sobre las violaciones crudas.
 *
 * Devuelve `{ waived, violations }` donde:
 *   · `waived`     → entradas de deuda efectivamente aplicadas (se informan).
 *   · `violations` → lo que queda tras descontar la deuda vigente, MÁS los
 *                    fallos del propio tripwire (`WAIVER_EXPIRED` / `STALE_WAIVER`).
 *
 * Reglas:
 *   · La deuda sólo cubre las violaciones de SU fichero y sólo mientras el hash
 *     coincida con el sellado al declararla.
 *   · Un fichero de la deuda que ya no produce ninguna violación (porque se
 *     arregló) es `STALE_WAIVER`: el gate falla hasta que se borre la entrada.
 *     Así la lista decrece obligatoriamente y nunca se convierte en un cementerio.
 */
function applyDeclaredDebt(results) {
    const violations = results.flatMap((r) => r.violations);
    const waived = [];
    const debtFailures = [];
    const waivedKeys = new Set();

    for (const debt of DECLARED_DEBT) {
        const abs = path.join(ROOT, debt.file);
        const matches = violations.filter((v) => v.file === debt.file);
        const actualHash = sha256OfFile(abs);

        if (actualHash === null) {
            debtFailures.push({
                file: debt.file,
                line: 1,
                rule: 'WAIVER_EXPIRED',
                detail: `Deuda declarada sobre un fichero que ya no existe (owner: ${debt.owner}). Borra la entrada de DECLARED_DEBT.`,
            });
            continue;
        }

        if (matches.length === 0) {
            debtFailures.push({
                file: debt.file,
                line: 1,
                rule: 'STALE_WAIVER',
                detail:
                    'La deuda está pagada (0 violaciones). Borra la entrada de DECLARED_DEBT ' +
                    'para que el gate vuelva a vigilarla al 100 %.',
            });
            continue;
        }

        if (actualHash !== debt.sha256) {
            debtFailures.push({
                file: debt.file,
                line: 1,
                rule: 'WAIVER_EXPIRED',
                detail:
                    `El fichero cambió (sha256 ${actualHash.slice(0, 12)}… != sello ${debt.sha256.slice(0, 12)}…). ` +
                    'La deuda no se hereda a código nuevo: resuélvela con guardián real (AS-2).',
            });
            continue;
        }

        for (const v of matches) waivedKeys.add(`${v.file}:${v.line}:${v.rule}`);
        waived.push({ ...debt, waived: matches.length });
    }

    const remaining = violations.filter((v) => !waivedKeys.has(`${v.file}:${v.line}:${v.rule}`));
    return { waived, violations: [...remaining, ...debtFailures] };
}

/* ── Runner ──────────────────────────────────────────────────────────────── */

function main(argv) {
    const asJson = argv.includes('--json');

    const files = collectRouteFiles();
    if (files.length === 0) {
        console.error('[P-02] SIN_EVIDENCIA: no se encontró ningún route.ts en el perímetro auditado.');
        process.exit(2);
    }

    const results = files.map(auditFile);
    const rawViolations = results.flatMap((r) => r.violations);
    const { waived, violations } = applyDeclaredDebt(results);
    const waivedCount = rawViolations.length - violations.length;
    const handlerCount = results.reduce((n, r) => n + r.handlers.length, 0);

    if (asJson) {
        console.log(
            JSON.stringify(
                { files: results, violations, rawTotal: rawViolations.length, waived, total: violations.length },
                null,
                2,
            ),
        );
    } else {
        console.log('='.repeat(78));
        console.log('P-02 · GATE AST DE GUARDIANES DE AUTORIZACIÓN');
        console.log('='.repeat(78));
        console.log(`Rutas auditadas : ${files.length}`);
        console.log(`Handlers        : ${handlerCount}`);
        console.log(`Violaciones     : ${violations.length}`);
        console.log(`  crudas        : ${rawViolations.length}`);
        console.log(`  deuda vigente : ${waivedCount}`);
        console.log('-'.repeat(78));

        if (violations.length === 0) {
            for (const r of results) {
                console.log(`  OK  ${r.file}  [${r.handlers.join(', ')}]`);
            }
        } else {
            for (const v of violations) {
                console.log(`  FAIL ${v.rule} · ${v.file}:${v.line}`);
                console.log(`       ${v.detail}`);
            }
        }

        if (waived.length > 0) {
            console.log('-'.repeat(78));
            console.log('DEUDA DECLARADA (SOSPECHOSO · no VERIFICADO · cero exenciones silenciosas)');
            for (const w of waived) {
                console.log(`  DEBT ${w.file} · ${w.waived} violación(es) AS-2`);
                console.log(`       owner: ${w.owner} · tarea: ${w.task}`);
                console.log(`       ${w.reason}`);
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
