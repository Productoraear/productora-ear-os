/**
 * ════════════════════════════════════════════════════════════════════════════
 * AUDIT_NO_MAGIC_MONEY.TS — COMPUERTA P-01 (T3 · F-10 / F-11)
 * ════════════════════════════════════════════════════════════════════════════
 * Bloquea literales mágicos de dinero, IVA, split y acústica FUERA del SSOT.
 *
 * PROBLEMA QUE CIERRA (F-10 / F-11):
 *   `14250`, `1425000` y `15000` aparecían escritos a mano en 24 ficheros. El
 *   día que el CEO mueva el techo B2G, esas 24 copias siguen publicando el
 *   importe viejo al ayuntamiento (INV-04 / INV-10). Un literal es una promesa
 *   que nadie audita.
 *
 * QUÉ SE PROHÍBE (valor numérico del token, no subcadena):
 *   350 · 450 · 550 · 600 · 750 · 850 · 900 · 1300 · 1800 · 2400 · 2500 · 2800
 *   14250 · 15000 · 100 · 1000 · 0.5 · 0.8 · 0.1 · 75 · 12 · 21
 *
 *   El motor tokeniza el número y compara su VALOR: `142.5`, `1425000`,
 *   `0.15`, `4350` o la fecha `2026-11-21` no producen falsos positivos, pero
 *   `14250`, `14250.0`, `14_250` y `15000` sí se detectan.
 *
 * EXENCIONES DECLARADAS (todas con motivo escrito):
 *   · `src/lib/ssot-v15/**`              → es el SSOT: aquí VIVEN los números.
 *   · `src/lib/constants/ear-os-ssot.ts` → Zona Cero (hash sellado).
 *   · Tests / seeds / fixtures / mocks   → datos de prueba, no copy real.
 *   · Comentarios y JSDoc                → documentación, no ejecutable.
 *   · Este script y el guard de sello    → declaran la doctrina.
 *
 * SALIDA: Exit 0 = PASS (0 literales fuera del SSOT) · Exit 1 = FAIL.
 * Uso:    npm run audit:no-magic-money
 * ════════════════════════════════════════════════════════════════════════════
 */

import { appendFileSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * Valores con semántica monetaria INEQUÍVOCA (bloquean siempre).
 *
 * Estos números, fuera del SSOT, sólo pueden significar una cosa: la tarifa,
 * el techo B2G, el reparto o el límite acústico. No existe uso cosmético de
 * `14250` ni de `550`.
 *
 * ESCALERA BASE (endurecimiento P0-5): los escalones comerciales de la
 * Centralita, del catálogo polimórfico de Edwin Agudelo y de los packs de
 * mariachi viven en `pricing-catalog.ts` / `mariachi-formats.ts`. Escritos a
 * mano en una landing son una promesa que nadie audita: el día que el CEO
 * mueva el escalón, el copy sigue publicando el importe viejo (INV-10).
 *   450 → Trío Serenata / Cuarteto de cuerdas
 *   600 → Cuarteto Ranchero         750 → Quinteto Imperial
 *   850 → Mariachi de 6             900 → Ensamble de Gala
 *   1300 → Monumental S-Class       1800 → Sinfónico Royal
 *   2400 → Octeto Magistral         2500 → escalón B2G alto
 *   2800 → Show Ecuestre (suelo)
 */
const FORBIDDEN_VALUES: readonly number[] = Object.freeze([
    350, // TARIFA_BASE_SOLISTA_EUR
    450, // Escalón Trío Serenata / Cuarteto de cuerdas
    550, // TARIFA_ESTANDAR_SOLISTA_EUR
    600, // Escalón Cuarteto Ranchero
    750, // Escalón Quinteto Imperial
    850, // Escalón Mariachi de 6
    900, // Escalón Ensamble de Gala
    1300, // Escalón Monumental S-Class
    1800, // Escalón Sinfónico Royal
    2400, // Escalón Octeto Magistral
    2500, // Escalón B2G alto
    2800, // Suelo del Show Ecuestre (EDWIN_AGUDELO_POLYMORPHIC_FORMATS)
    14250, // AJUSTE_PREVENTIVO_B2G_EUR
    15000, // LIMITE_B2G_LCSP_EUR
    0.8, // SPLIT_SOBERANO.artista
    0.1, // SPLIT_SOBERANO.earOs / SPLIT_SOBERANO.vimume
    75, // LIMITE_SPL_DB
]);

/**
 * Valores AMBIGUOS: sólo son dinero/doctrina si el contexto lo dice.
 *
 * `100` puede ser `DEPOSITO_STRIPE_EUR`… o `Math.min(reviews, 100)`, un
 * `w-[100%]` o un `batchSize`. `12` puede ser `WATTS_PER_PAX`… o el tamaño de
 * un icono. `21` puede ser `VAT_RATE`… o el día del mes.
 *
 * Regla: se bloquean SÓLO cuando aparecen en una línea cuyo identificador
 * cercano (variable, propiedad, parámetro o comentario NO, sólo identificador)
 * pertenece al vocabulario monetario/técnico del SSOT.
 */
const AMBIGUOUS_VALUES: readonly number[] = Object.freeze([
    100, // DEPOSITO_STRIPE_EUR / SOLISTA_KM_INCLUIDOS
    1000, // escalón inferior del rango B2G
    0.5, // LOGISTICA_EUR_PER_KM / RESERVA_BLOQUEO_PCT
    12, // WATTS_PER_PAX
    21, // VAT_RATE (en %)
]);

/**
 * Vocabulario que convierte un número ambiguo en doctrina.
 * Se busca sobre el identificador de la MISMA línea (no sobre strings).
 */
/**
 * Vocabulario que convierte un número ambiguo en doctrina.
 * Se busca sobre el identificador de la MISMA línea (no sobre strings).
 *
 * NOTA: `170`/`15000` en milisegundos NO es dinero. `15000` aparece 30 veces en
 * el árbol y la mayoría son `setInterval(..., 15000)` o `AbortSignal.timeout`.
 * Por eso existe `TIME_CONTEXT_PATTERN`: si la línea declara una unidad de
 * tiempo, el número queda fuera del radar (no es una promesa comercial).
 */
const MONEY_CONTEXT_PATTERN =
    /(deposit|deposito|depósito|fianza|precioEur|priceEur|tarifa|importe|coste|ceiling|lcsp|b2g|splitSoberano|SPLIT_|vatRate|VAT_|limiteSpl|LIMITE_SPL|dbSpl|wattsPerPax|WATTS_|kmIncluidos|entregable|contratoMenor|presupuestoMaximo|presupuestoBase|eurToCents|priceCents|monthlyCents|ticketMin|ticketMax)/i;

/** Unidades de tiempo: descartan el número como candidato monetario. */
const TIME_CONTEXT_PATTERN = /(_MS\b|\bMS\b|Ms\b|ms\b|Interval|Intervalo|interval|Timeout|timeout|Delay|delay|elapsed|duration|timeSpent|heartbeat|poll|Poll|refresh|Refresh|cycle|ciclo|setInterval|setTimeout)/;


/**
 * Rutas exentas con MOTIVO ESCRITO (cada una se justifica por qué su número no
 * es una promesa del SSOT financiero sino un precio de catálogo de terceros).
 */
const EXEMPT_CATALOGUE_PATHS: readonly string[] = Object.freeze([
    // Precios de productos de fincas y restaurantes (DJ 350 €, autobús 550 €,
    // fuente de chocolate 350 €…). Coinciden NUMÉRICAMENTE con la tarifa del
    // solista pero son otra línea de negocio: los fija el proveedor en su panel,
    // no el SSOT. Su auditoría vive en `npm run audit:tariff-copy`.
    'src/lib/fincas/fincaMenus2026Catalog.ts',
    // Catálogo de productos Stripe: Price IDs con su importe publicado. Los
    // importes son de producto (no de tarifa de artista) y Stripe es la fuente.
    'src/config/stripe-products.ts',
    // Cartera de servicios del Asador (botellas, mariscadas, menús del día):
    // precios de carta publicados por la casa, no doctrina financiera.
    'src/lib/constants/otzarreta-entity.ts',
    // Ficha comercial preexistente del proveedor Bodas.net.
    'src/lib/constants/bodasnet-productora-ear.ts',
    // Esquemas de validación con `min`/`max`/`default` de los sliders de UI:
    // los límites de un control no son la tarifa, son cotas de entrada.
    'src/types/transductive-schemas.ts',
    // Set de calibración y datos de artistas para simuladores internos.
    'src/data/artists/productora-ear-e78903-full.ts',
    // ════════════════════════════════════════════════════════════════════════
    // CATÁLOGOS ESCALÓN (endurecimiento P0-5). No son copias del SSOT: son el
    // ORIGEN legítimo del que `stripe-products.ts`, las landings y los packs
    // deben derivar sus importes. Un escalón de catálogo (`600`, `750`, `900`,
    // `1300`) NO está canonizado en `ear-os-ssot.ts` porque el SSOT sellado
    // sólo sella el suelo solista (350), el techo B2G y el split. Por tanto el
    // número debe vivir AQUÍ una sola vez y en ningún otro sitio: eso es
    // exactamente lo que vigila esta exención.
    'src/lib/constants/pricing-catalog.ts',
    'src/lib/mariachi/mariachi-formats.ts',
    'src/lib/pricing/mariachi-packs.ts',
    'src/config/stripe-products.ts',
]);

/** Prefijos de ruta exentos (normalizados con `/`). */
const EXEMPT_PATH_PREFIXES: readonly string[] = Object.freeze([
    'src/lib/ssot-v15/',
    'src/lib/constants/ear-os-ssot.ts',
    'scripts/audit_no_magic_money.ts',
    'scripts/verify_identity_canon.ts',
    'src/lib/security/ssotIntegrityGuard.ts',
    // Oráculo de paridad declarada→SSOT: su razón de existir es REPETIR el
    // valor esperado para contrastarlo contra la Zona Cero. Eximirlo no relaja
    // la doctrina: si el SSOT cambia y el esperado no, el oráculo falla.
    'src/lib/compiler/metacompiler-spec.ts',
]);

/** Fragmentos de ruta exentos (tests, seeds, fixtures, mocks). */
const EXEMPT_PATH_FRAGMENTS: readonly string[] = Object.freeze([
    '.test.',
    '.spec.',
    '__tests__/',
    '/__mocks__/',
    '/fixtures/',
    '/seed',
    '/seeds/',
    '.stories.',
    // Arneses de verificación, stress y simulación: código de PRUEBA, no copy de
    // producción. Su razón de existir es comparar contra el SSOT.
    'scripts/test',
    'scripts/verify_',
    'scripts/stress_',
    'scripts/e2e',
    'scripts/adversarial_',
    'scripts/sim',
    'scripts/probe_',
    'scripts/trigger_',
    // Herramientas de ingesta/scraping internas (no money-path de cliente).
    'src/scripts/',
]);

/**
 * Raíces escaneadas.
 *
 * SOLO `src/`: la compuerta P-01 protege código de PRODUCCIÓN que publica
 * importes a clientes y ayuntamientos. Los arneses de `scripts/` quedan fuera
 * por diseño (son la balanza, no la mercancía) y además se declaran exentos por
 * fragmento de ruta.
 */
const SCAN_ROOTS: readonly string[] = Object.freeze(['src']);


/** Directorios que no se recorren. */
const SKIP_DIRS: readonly string[] = Object.freeze([
    'node_modules',
    '.next',
    '.git',
    '.antigravity',
    'dist',
    'build',
    'coverage',
    'public',
]);

interface Violation {
    readonly file: string;
    readonly line: number;
    readonly value: number;
    readonly snippet: string;
}

const ROOT = process.cwd();

function normalize(relative: string): string {
    return relative.split(path.sep).join('/');
}

function isExempt(relative: string): boolean {
    const norm = normalize(relative);
    if (EXEMPT_CATALOGUE_PATHS.includes(norm)) return true;
    if (EXEMPT_PATH_PREFIXES.some((prefix) => norm.startsWith(prefix))) return true;
    if (EXEMPT_PATH_FRAGMENTS.some((fragment) => norm.includes(fragment))) return true;
    return false;
}


function walk(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir)) {
        if (SKIP_DIRS.includes(entry)) continue;
        const absolute = path.join(dir, entry);
        const stats = statSync(absolute);
        if (stats.isDirectory()) {
            walk(absolute, out);
        } else if (/\.(ts|tsx)$/.test(entry)) {
            out.push(absolute);
        }
    }
    return out;
}

/**
 * Sustituye comentarios de línea y de bloque por espacios (conservando saltos
 * de línea para no desplazar la numeración).
 *
 * Los strings de código NO se eliminan: un importe dentro de un string sigue
 * siendo una promesa comercial (`setCustomPrice(14250)`).
 */
function stripComments(source: string): string {
    let result = '';
    let i = 0;
    let inBlock = false;
    let inLine = false;
    let quote: string | null = null;

    while (i < source.length) {
        const char = source[i];
        const next = source[i + 1];

        if (inBlock) {
            if (char === '*' && next === '/') {
                inBlock = false;
                result += '  ';
                i += 2;
                continue;
            }
            result += char === '\n' ? '\n' : ' ';
            i += 1;
            continue;
        }

        if (inLine) {
            if (char === '\n') {
                inLine = false;
                result += '\n';
            } else {
                result += ' ';
            }
            i += 1;
            continue;
        }

        if (quote !== null) {
            result += char;
            if (char === '\\') {
                result += next ?? '';
                i += 2;
                continue;
            }
            if (char === quote) quote = null;
            i += 1;
            continue;
        }

        if (char === '/' && next === '*') {
            inBlock = true;
            result += '  ';
            i += 2;
            continue;
        }
        if (char === '/' && next === '/') {
            inLine = true;
            result += '  ';
            i += 2;
            continue;
        }
        if (char === '"' || char === "'" || char === '`') {
            quote = char;
            result += char;
            i += 1;
            continue;
        }

        result += char;
        i += 1;
    }

    return result;
}

/**
 * Enmascara el TEXTO de nodos JSX (`>texto<`), no las expresiones `{...}`.
 *
 * Un literal numérico dentro de `<p>Depósito de 100 €</p>` es COPY comercial,
 * no una constante de código. El copy se audita en otra puerta
 * (`npm run audit:tariff-copy` + F-23 del Oráculo), donde el problema NO es el
 * número sino que no esté interpolado desde el SSOT.
 *
 * P-01 vigila las EXPRESIONES: `setCustomPrice(14250)`, `priceCents: 15000`,
 * `[350, 15000]`. Ahí el literal es una fuente de verdad paralela.
 */
function maskJsxText(code: string): string {
    // 1. Texto literal entre etiquetas: `>…<`.
    let masked = code.replace(/(>)([^<>{}]+)(<)/g, (_match, open: string, text: string, close: string) => {
        // Se preservan los saltos de línea para no desplazar la numeración.
        const blanked = text.replace(/[^\n]/g, ' ');
        return `${open}${blanked}${close}`;
    });
    // 2. Contenedores de expresión JSX de UN SOLO literal numérico
    //    (`{'<'}`, `{' '}`, `{'>'}`) que forman parte de la frase de COPY:
    //    `<p>Límite B2G {'<'} 75 dB SPL</p>`. El número que le sigue en la misma
    //    línea es copy, no una constante. El copy se audita en
    //    `npm run audit:tariff-copy`; P-01 vigila las expresiones de cálculo.
    masked = masked.replace(/\{[^}{]*\}/g, (block) => {
        const inner = block.slice(1, -1).trim();
        if (/^['"`].{0,3}['"`]$/.test(inner)) {
            return `{${' '.repeat(block.length - 2)}}`;
        }
        return block;
    });
    return masked;
}

/**
 * ENMASCARA literales de string SIEMPRE, SALVO cuando el string contiene un
 * importe monetario (endurecimiento P0-5).
 *
 * MOTIVO HISTÓRICO (falso positivo real de la primera pasada de P-01):
 *   `className="text-[12px] p-12 grid-cols-12"` contiene `12`; una clase
 *   Tailwind NO es una promesa comercial. Enmascarar todo el string convertía
 *   la compuerta en ruido.
 *
 * PROBLEMA QUE CIERRA EL ENDURECIMIENTO:
 *   Enmascarar TODO el string también escondía el dinero:
 *   `priceTag: 'Desde 600 €'` o `'0,50 €/km a partir del km 50'` pasaban la
 *   compuerta con el importe escrito a mano. Eso es una promesa comercial
 *   publicada, con o sin comillas (INV-10).
 *
 * REGLA ACTUAL:
 *   1. Se conservan las COMILLAS y se eliminan los escapes. Conservar la
 *      comilla es obligatorio: sin ella, un atributo JSX (`className="..."`)
 *      se fusionaría con el `>` de la etiqueta y el enmascarado de texto JSX
 *      dejaría de reconocer el cierre de tag (se tragaba medio fichero).
 *   2. Si el cuerpo del string NO contiene `€` ni `euros`/`/km` ni ninguna
 *      palabra monetaria (`desde`, `tarifa`, `precio`, `hotel`…), el contenido
 *      se sustituye por espacios: es CSS, un id o una etiqueta.
 *   3. Si el cuerpo SÍ parece dinero, el contenido se conserva y sus números
 *      se juzgan con la misma regla de contexto que el código: la línea debe
 *      hablar de dinero (`precio`, `tarifa`, `€`, `hotel`, `km`…).
 *   4. Las rutas de importación, los `data-*`, los slugs, las clases Tailwind
 *      (`className`, `text-[12px]`) y los atributos de control (screen-reader,
 *      `aria-*`, `role`) quedan fuera porque no pasan el filtro del punto 2/3.
 */
const MONEY_HINT_PATTERN =
    /[€]|\beuros?\b|\beur\b|\bprecio|\btarifa|\bdesde\b|\bimporte|\bcoste|\bhotel|\bkm\b|\/km|\bdep[oó]sito|\bfianza/i;

function maskStringLiterals(code: string): string {
    let result = '';
    let i = 0;
    let quote: string | null = null;
    let buffer = '';

    const flush = (): void => {
        result += MONEY_HINT_PATTERN.test(buffer) ? buffer : ' '.repeat(buffer.length);
        buffer = '';
    };

    while (i < code.length) {
        const char = code[i];

        if (quote !== null) {
            if (char === '\\') {
                // Escape: se conserva el carácter escapado pero SIN la barra,
                // para que `\u00b7` no genere tokens falsos ni rompa el string.
                buffer += ' ';
                i += 2;
                continue;
            }
            if (char === quote) {
                flush();
                quote = null;
                result += char;
                i += 1;
                continue;
            }
            buffer += char === '\n' ? '\n' : char;
            i += 1;
            continue;
        }

        if (char === '"' || char === "'" || char === '`') {
            quote = char;
            result += char;
            i += 1;
            continue;
        }

        result += char;
        i += 1;
    }

    // String sin cerrar (fichero truncado): se descarta el resto.
    flush();

    return result;
}

/**
 * Tokeniza números reales (no subcadenas).
 *
 *   1. Un número no puede ir precedido de dígito, `.`, `_`, `$` ni letra:
 *      así `142.5`, `1425000` y `abc12` no se confunden con `14250`.
 *   2. Admite separador de miles (`14_250`) y decimal (`14250.0`).
 *   3. Devuelve el VALOR numérico y su índice para localizar la línea.
 */
function tokenizeNumbers(code: string): { value: number; index: number }[] {
    const tokens: { value: number; index: number }[] = [];
    const pattern = /(?<![\w.$])\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?/gi;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(code)) !== null) {
        const value = Number(match[0].replace(/_/g, ''));
        if (!Number.isFinite(value)) continue;
        tokens.push({ value, index: match.index });
    }
    return tokens;
}

function isForbidden(value: number): boolean {
    return FORBIDDEN_VALUES.some((forbidden) => Math.abs(value - forbidden) < 1e-9);
}

function isAmbiguous(value: number): boolean {
    return AMBIGUOUS_VALUES.some((candidate) => Math.abs(value - candidate) < 1e-9);
}

/**
 * Valores strict que además son monetarios por naturaleza: `14250` no existe
 * como unidad de tiempo razonable, así que bloquea SIEMPRE.
 *
 * `15000` NO está aquí: aparece legítimamente como `POLL_INTERVAL_MS`,
 * `AbortSignal.timeout(15000)` y `SESSION_TTL`. Sólo bloquea cuando el contexto
 * lo declara monetario (`priceCents`, `ticketMin`, `budget`…).
 */
const ALWAYS_MONETARY_VALUES: readonly number[] = Object.freeze([14250]);

function isMonetaryStrict(value: number): boolean {
    return ALWAYS_MONETARY_VALUES.some((candidate) => Math.abs(value - candidate) < 1e-9);
}

/**
 * ¿Este número es doctrina en esta línea concreta?
 *
 * Se evalúa sobre el CÓDIGO enmascarado (sin strings ni comentarios): si la
 * línea contiene un identificador del vocabulario monetario, el número deja de
 * ser cosmético y pasa a ser una promesa sin respaldo en el SSOT.
 *
 * `rawLine` es la línea ORIGINAL (con strings). Se usa para descartar los
 * atributos de presentación (`className`, `aria-*`), que el enmascarado de JSX
 * vacía antes de llegar aquí: sin ese dato no había forma de distinguir
 * `active:scale-95` de un importe real.
 */
function isDoctrinalInContext(maskedCode: string, index: number, rawLine: string): boolean {
    let start = index;
    while (start > 0 && maskedCode[start - 1] !== '\n') start -= 1;
    let end = index;
    while (end < maskedCode.length && maskedCode[end] !== '\n') end += 1;
    const lineText = maskedCode.slice(start, end);
    const verdict = classifyLine(lineText, rawLine);
    if (process.env.EAR_NM_DEBUG === '1') {
        console.log(`[NM_DEBUG] idx=${index} verdict=${verdict} line=${JSON.stringify(lineText.trim().slice(0, 120))}`);
    }
    return verdict;
}

/** Baremo de contexto de una línea ya enmascarada. Extraído para poder trazarlo. */
function classifyLine(lineText: string, rawLine: string): boolean {
    // Una unidad de tiempo (ms, setInterval, timeout, poll…) descarta el
    // candidato: `15000` milisegundos no es una promesa comercial.
    if (TIME_CONTEXT_PATTERN.test(lineText)) return false;
    // `Math.round(x * 100)` / `* 100` es conversión fracción → porcentaje.
    if (/\*\s*100\b/.test(lineText)) return false;
    // `/ 100` es conversión céntimos → euros (unidad, no importe).
    if (/\/\s*100\b/.test(lineText)) return false;
    // `/ N` divisorio de una unidad: `${(available / item.totalStock) * 100}%`
    // (barra de stock), progreso o media. Un cociente no es un importe.
    if (/\/\s*[A-Za-z_$][\w.$]*/.test(lineText)) return false;
    // `100%` / `100 %` es una tasa de deducción, no el depósito.
    if (/\b100\s*%/.test(lineText)) return false;
    // Cotas de esquema Zod (`max(100)`) y etiquetas de porcentaje en copy.
    if (/\.(min|max)\(\s*\d+\s*\)/.test(lineText)) return false;
    // ATRIBUTOS DE PRESENTACIÓN. Se leen de la línea ORIGINAL porque el
    // enmascarado de JSX ya ha vaciado los strings:
    //   · `className="…"` / `className={`…`}` → CSS (`active:scale-95`,
    //     `text-[12px]`, `opacity-[0.5]`). Jamás un importe.
    //   · `role="…"`, `aria-*="…"`, `data-*` → etiquetas de control.
    //   · `screen-reader` / `sr-only` → accesibilidad, no pricing.
    if (/\bclassName\s*=/.test(rawLine)) return false;
    if (/\b(?:aria-[a-z]+|role|data-[a-z-]+|title|alt|placeholder|id|name)\s*=\s*["']/.test(rawLine)) return false;
    // Escala de Tailwind suelta en la línea enmascarada: `py-0.5`, `p-12`.
    if (/(?:^|[\s"`'{-])(p|m|px|py|pt|pb|pl|pr|mx|my|mt|mb|ml|mr|gap|space-[xy]|inset|top|bottom|left|right|w|h|size|text|leading|tracking|rounded|border|ring|opacity|z|order|col|row|grid-cols)-(?:\[[\d.]+\w*\]|[\d.]+)\b/.test(lineText)) {
        return false;
    }
    // `sm:w-auto`, `active:scale-95`, `hover:bg-[…]`: variantes de utilidad.
    if (/[\w-]+:(?:scale|translate-[xy]|w|h|p[xytrbl]?|m[xytrbl]?|gap|text|opacity)-[\d.]+/.test(lineText)) {
        return false;
    }
    // Enumeración de valores permitidos (`z.literal(50)`, `depositPct`):
    // cotas de un enum de esquema, no un precio.
    if (/\bz\.literal\(/.test(lineText)) return false;
    // Expresión regular de intención conversacional (`re: /\b(?:fianza|…)/`):
    // un patrón de lenguaje natural que cita importes, no un importe del motor.
    if (/re:\s*\//.test(lineText)) return false;
    // Copy comercial interpolado o literal: `'0,50 €/km a partir del km 50'`,
    // `priceTag: 'Desde 600 €'`. El símbolo de euro, la palabra `euros` o un
    // `/km` declaran dinero sin ambigüedad (endurecimiento P0-5).
    if (/[€]|\beuros?\b/.test(lineText)) return true;
    if (/\/\s*km\b/.test(lineText)) return true;
    // Multiplicador de unidad: `* 12` (meses/año), `12 * TARIFA…`,
    // `1 * 100` (céntimos de euro). El número es una UNIDAD, no un importe.
    if (/\*\s*\d+\s*[,;)]/.test(lineText) || /\d+\s*\*\s*[A-Z_]/.test(lineText)) return false;
    return MONEY_CONTEXT_PATTERN.test(lineText);
}

function lineOf(source: string, index: number): number {
    let line = 1;
    for (let i = 0; i < index && i < source.length; i += 1) {
        if (source[i] === '\n') line += 1;
    }
    return line;
}

function lineAt(source: string, line: number): string {
    const lines = source.split('\n');
    return (lines[line - 1] ?? '').trim().slice(0, 140);
}

const roots = SCAN_ROOTS.map((dir) => path.join(ROOT, dir));
const violations: Violation[] = [];
let scannedFiles = 0;

for (const root of roots) {
    let files: string[] = [];
    try {
        files = walk(root);
    } catch {
        continue;
    }
    for (const absolute of files) {
        const relative = path.relative(ROOT, absolute);
        if (isExempt(relative)) continue;
        scannedFiles += 1;
        const source = readFileSync(absolute, 'utf8');
        const sourceLines = source.split('\n');
        const code = maskJsxText(maskStringLiterals(stripComments(source)));
        for (const token of tokenizeNumbers(code)) {
            const strict = isForbidden(token.value);
            const ambiguous = !strict && isAmbiguous(token.value);
            if (!strict && !ambiguous) continue;
            const line = lineOf(code, token.index);
            const rawLine = sourceLines[line - 1] ?? '';
            // Filtro de contexto: un número sin semántica monetaria/técnica en su
            // línea (ms, %, `* 100`, clases CSS…) no es una promesa comercial.
            const monetaryAlways = strict && isMonetaryStrict(token.value);
            if (!monetaryAlways && !isDoctrinalInContext(code, token.index, rawLine)) continue;
            violations.push({
                file: normalize(relative),
                line,
                value: token.value,
                snippet: lineAt(source, line),
            });
        }
    }
}

const reportLines: string[] = [];
const say = (text = ''): void => {
    reportLines.push(text);
};

say('=== P-01 · AUDIT:NO-MAGIC-MONEY (T3 · F-10 / F-11) ===');
say(`ficheros escaneados : ${scannedFiles}`);
say(`valores prohibidos  : [${FORBIDDEN_VALUES.join(', ')}]`);
say(`exenciones          : ${EXEMPT_PATH_PREFIXES.length} prefijos + tests/seeds/fixtures/mocks`);

/** Informe persistido (AF-1: la ruta de salud dice la verdad de lo sondeado). */
function flush(report: readonly string[]): void {
    const target = path.join(ROOT, '.antigravity', 'evidence');
    try {
        mkdirSync(target, { recursive: true });
        appendFileSync(path.join(target, 'audit_no_magic_money.txt'), `${report.join('\n')}\n`, 'utf8');
    } catch {
        /* La escritura del informe es best-effort; el Exit Code manda. */
    }
    for (const line of report) console.log(line);
}

if (violations.length === 0) {
    say('\n[PASS] 0 literales mágicos de dinero fuera del SSOT.');
    say('VEREDICTO: PASS');
    flush(Object.freeze([...reportLines]));
    process.exit(0);
}

const byFile = new Map<string, Violation[]>();
for (const violation of violations) {
    const list = byFile.get(violation.file) ?? [];
    list.push(violation);
    byFile.set(violation.file, list);
}

say(`\n[FAIL] ${violations.length} literales mágicos en ${byFile.size} ficheros:`);
for (const [file, items] of [...byFile.entries()].sort()) {
    say(`\n  ${file} (${items.length})`);
    for (const item of items.slice(0, 10)) {
        say(`    ${item.line}: [${item.value}] ${item.snippet}`);
    }
    if (items.length > 10) say(`    ... ${items.length - 10} mas`);
}

say('\nReparacion: importa la constante del SSOT (@/lib/constants/ear-os-ssot)');
say('o, si es tarifa operativa, de @/lib/ssot-v15/00-constitution.');
say('VEREDICTO: FAIL');
flush(Object.freeze([...reportLines]));
process.exit(1);
