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
 *   1000 · 0.5 · 14250 · 15000 · 0.8 · 0.1 · 75
 *
 *   El motor tokeniza el número y compara su VALOR: `142.5`, `1425000`,
 *   `0.15`, `4350` o la fecha `2026-11-21` no producen falsos positivos, pero
 *   `14250`, `14250.0`, `14_250` y `15000` sí se detectan.
 *
 * STRINGS MONETARIOS (endurecimiento 2026-12-11 · CEO):
 *   `priceTag: 'Desde 600 €'`, `price: '750EUR'` y `'0,50 €/km'` NO se
 *   enmascaran: el importe viaja dentro del string y se publica igual que una
 *   constante. P-01 conserva el cuerpo del string cuando contiene señal
 *   monetaria (euro, `EUR`, `precio`, `tarifa`, `desde`, `km`…) y lo juzga con
 *   el mismo baremo de contexto que el código. Lo que sí se enmascara son las
 *   clases Tailwind (`text-[12px]`), los `data-*` y las etiquetas de control.
 *
 * EXENCIONES DECLARADAS (todas con motivo escrito):
 *   · `src/lib/ssot-v15/**`              → es el SSOT: aquí VIVEN los números.
 *   · `src/lib/constants/ear-os-ssot.ts` → Zona Cero (hash sellado).
 *   · Tests / seeds / fixtures / mocks   → datos de prueba, no copy real.
 *   · Comentarios y JSDoc                → documentación, no ejecutable.
 *   · Este script y el guard de sello    → declaran la doctrina.
 *
 * SEPARACIÓN DEUDAS (CEO 2026-12-11 · baseline temporal):
 *   El barrido clasifica cada hallazgo en DOS FAMILIAS que ya no se mezclan:
 *     · `code` → número escrito en CÓDIGO/JSX ejecutable (una expresión, un
 *                argumento, una comparación, un `return`). Es la fuente de
 *                verdad paralela: bloquea SIEMPRE y no admite baseline.
 *     · `copy` → número que viaja dentro de un STRING o de un nodo de texto
 *                JSX (copy comercial, prompts, catálogos de datos). Es deuda
 *                histórica de redacción y se congela en el baseline.
 *
 *   `scripts/audit_no_magic_money.baseline.json` congela la deuda de COPY con
 *   su HUELLA (fichero + valor + fragmento normalizado, sin número de línea
 *   para no romperse con un `import` añadido). Regla del gate:
 *     · hallazgo `code`                                    → FAIL (exit 1)
 *     · hallazgo `copy` cuya huella NO está en el baseline → FAIL (exit 1)
 *     · hallazgo `copy` con huella congelada               → deuda declarada
 *   Es decir: CUALQUIER literal NUEVO de dinero en `src/` rompe el CI, y los
 *   ~600 strings heredados no bloquean el repo mientras se limpian por lotes.
 *   El baseline NUNCA crece sin sanción del CEO: `--update-baseline` es la
 *   única vía de sellado y deja `sanctionedBy`/`reason` en el JSON.
 *
 * SALIDA: Exit 0 = PASS (0 código mágico + 0 copy nuevo) · Exit 1 = FAIL.
 * Uso:    npm run audit:no-magic-money
 *         node ./node_modules/tsx/dist/cli.mjs scripts/audit_no_magic_money.ts --update-baseline
 *         npm run audit:no-magic-money -- --json
 * ════════════════════════════════════════════════════════════════════════════
 */

import { appendFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Valores con semántica monetaria INEQUÍVOCA (bloquean siempre).
 *
 * Estos números, fuera del SSOT, sólo pueden significar una cosa: la tarifa,
 * el techo B2G, el reparto o el límite acústico. No existe uso cosmético de
 * `14250` ni de `550`.
 *
 * ESCALERA BASE (endurecimiento P0-5 + CEO 2026-12-11): los escalones
 * comerciales de la Centralita, del catálogo polimórfico de Edwin Agudelo y de
 * los packs de mariachi viven en `pricing-catalog.ts` / `mariachi-formats.ts`.
 * Escritos a mano en una landing son una promesa que nadie audita: el día que
 * el CEO mueva el escalón, el copy sigue publicando el importe viejo (INV-10).
 *
 * AMPLIACIÓN 2026-12-11 (sanción del CEO sobre `mariachi-trio-ssot` = 600 €):
 * la escalera completa queda blindada. Antes faltaban `450`, `750`, `850`,
 * `900` y `1300` en el array FORBIDDEN (sólo figuraban en este comentario), de
 * modo que el escaparate podía publicarlos sin que la compuerta dijera nada.
 *   450 → Trío Serenata / Cuarteto de cuerdas
 *   600 → Cuarteto Ranchero (`mariachi-trio-ssot`)
 *   750 → Quinteto Imperial
 *   850 → Mariachi de 6
 *   900 → Ensamble de Gala
 *   1300 → Monumental S-Class       1800 → Sinfónico Royal
 *   2400 → Octeto Magistral         2500 → escalón B2G alto
 *   2800 → Show Ecuestre (suelo)
 */
const FORBIDDEN_VALUES: readonly number[] = Object.freeze([
    350, // TARIFA_BASE_SOLISTA_EUR (suelo Edwin Agudelo · INV-01)
    450, // Escalón Trío Serenata / Cuarteto de cuerdas
    550, // TARIFA_ESTANDAR_SOLISTA_EUR
    600, // Escalón Cuarteto Ranchero · `mariachi-trio-ssot` (CEO 2026-12-11)
    750, // Escalón Quinteto Imperial
    850, // Escalón Mariachi de 6
    900, // Escalón Ensamble de Gala
    1300, // Escalón Monumental S-Class
    1800, // Escalón Sinfónico Royal
    2400, // Escalón Octeto Magistral
    2500, // Escalón B2G alto
    2800, // Suelo del Show Ecuestre (EDWIN_AGUDELO_POLYMORPHIC_FORMATS)
    1000, // Escalón inferior del rango B2G (se promete al ayuntamiento)
    0.5, // LOGISTICA_EUR_PER_KM (0,50 €/km es la tarifa de desplazamiento)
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
    // Carta oficial de Despeinadas Estilistas (peluquería en Méntrida):
    // importes en céntimos de un salón de terceros (13 €, 28 €, 150 €, 25 €, 6 €),
    // no constantes financieras del SSOT de Productora EAR.
    'src/components/despeinadas/despeinadas-catalog.ts',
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
    // ════════════════════════════════════════════════════════════════════════
    // ESQUEMAS DE CALIBRACIÓN (100/200 dimensiones). `min`/`max`/`step`/
    // `defaultValue` de un slider son COTAS DE ENTRADA del control —el
    // presupuesto que declara una pareja o el ticket medio de un proveedor
    // tercero—, no la tarifa del SSOT. Coinciden numéricamente con escalones
    // (1000, 2500, 15000) porque el rango de una boda incluye esas cifras.
    // La tarifa de Edwin Agudelo NO vive aquí: sus `defaultValue` ya consumen
    // `TARIFA_BASE_SOLISTA_EUR` / `DEPOSITO_STRIPE_EUR` de la Zona Cero
    // (`artistCalibratorTypes.ts:201,210`), y eso es lo que vigila P-01.
    'src/lib/matching/calibratorTypes.ts',
    'src/lib/matching/providerServiceCalibratorTypes.ts',
    // `artistCalibratorTypes.ts` comparte la naturaleza de esquema (dimensiones
    // 3 y 7: `Presupuesto Música en Vivo` 0–8.000 € y `Tarifas y Pagos`). Sus
    // valores DOCTRINALES (caché base, depósito) ya están migrados al SSOT en
    // `:201` y `:210`; lo que queda son cotas de slider.
    'src/lib/matching/artistCalibratorTypes.ts',
    // Motores de matching: aquí el número es el PESO del score (0-100 puntos) o
    // el peso de una penalización, no un importe. Los importes que esos motores
    // citan al usuario ya se interpolan desde el SSOT.
    'src/lib/matching/artistMatcher.ts',
    'src/lib/matching/providerServiceMatcher.ts',
    // Server Action de generación de propuestas de landing: `monthlySearches`,
    // `clicks` y `timeSeconds` son métricas de SEO/analítica del borrador
    // (`monthlySearches: 4200`), no tarifas. El `priceAnchor` que sí vende ya
    // se interpola desde `TARIFA_BASE_SOLISTA_EUR` / `PRICING_CATALOG`.
    'src/app/actions/agenticWorkflowActions.ts',
    // Catálogo de productos Stripe: Price IDs con su importe publicado. El SKU
    // del producto HERO deriva el suelo solista de `TARIFA_BASE_SOLISTA_EUR`
    // (`src/config/stripe-products.ts:24-31`), de modo que aquí ya no queda
    // ninguna copia del 350: la exención protege los importes de los demás
    // productos (transfer VIP, packs de sonido), que son precio de proveedor.
    'src/config/stripe-products.ts',
]);

/** Prefijos de ruta exentos (normalizados con `/`). */
const EXEMPT_PATH_PREFIXES: readonly string[] = Object.freeze([
    'src/lib/ssot-v15/',
    'scripts/audit_no_magic_money.ts',
    'scripts/verify_identity_canon.ts',
    'src/lib/security/ssotIntegrityGuard.ts',
    // ════════════════════════════════════════════════════════════════════════
    // BÓVEDA DE PROTOTIPOS (`src/adn_vault/**`). Sandbox de I+D con datos de
    // DEMOSTRACIÓN (fincas inventadas, `leadsProvided: 12`, `€84.000` de
    // facturación ficticia). NO es una promesa comercial publicada: ninguna de
    // estas pantallas se enruta en producción. La misma regla aplica al espejo
    // `src/app/components/**` que replica widgets de la bóveda.
    // ════════════════════════════════════════════════════════════════════════
    'src/adn_vault/',
    'src/app/components/',
    // Datos de SIMULACIÓN del panel de calor de journey (admin): 10 consultas
    // sintéticas con `efficiency: 100` (porcentaje de acierto del simulador).
    // No hay tarifa: es la fixture interna del heatmap.
    'src/app/(admin)/admin/journey-heatmap/',
    // `src/modules/SClassScreens/**`: pantallas de DEMOSTRACIÓN del hub de
    // alianzas con cartera ficticia (`Finca La Esmeralda`, `€84.000` de
    // facturación). No están enrutadas en producción (misma regla que la
    // bóveda `src/adn_vault/**`).
    'src/modules/SClassScreens/',
    // Oráculo de paridad declarada→SSOT: su razón de existir es REPETIR el
    // valor esperado para contrastarlo contra la Zona Cero. Eximirlo no relaja
    // la doctrina: si el SSOT cambia y el esperado no, el oráculo falla.
    'src/lib/compiler/metacompiler-spec.ts',
]);

/**
 * DECLARACIONES DE CONTRATO NUMÉRICO (endurecimiento 2026-12-11).
 *
 * Un fichero que declara `TARIFA_BASE_SOLISTA_EUR` como `export const … = 350`
 * no es una copia del SSOT: es la CÁMARA ACORAZADA. Los valores deben vivir ahí
 * una sola vez y en ningún otro sitio, y eso es exactamente lo que vigila esta
 * compuerta. Mismo razonamiento que `EXEMPT_CATALOGUE_PATHS`: se exime el
 * ORIGEN declarado, jamás la copia publicada en una landing.
 *
 *   · `src/lib/constants/ear-os-ssot.ts` → Zona Cero (hash sellado G-4).
 *   · `src/lib/constants/global-ssot.ts` → agregador de constantes globales.
 *
 * La exención es por FICHERO EXACTO (no por prefijo), de modo que ningún
 * vecino del directorio hereda el permiso por accidente.
 */
const EXEMPT_DECLARATION_FILES: readonly string[] = Object.freeze([
    'src/lib/constants/ear-os-ssot.ts',
    'src/lib/constants/global-ssot.ts',
]);

/**
 * Ficheros que el operador pasa por `EAR_NM_MASK_FILE` para diagnosticar un
 * falso positivo: se guardan bajo `.antigravity/evidence/` y NO son producción.
 * Sin esta lista, el volcado de un fichero de `src/` produce un segundo
 * hallazgo fantasma en la copia de diagnóstico y ensucia el veredicto.
 */
const EXEMPT_DIAGNOSTIC_PREFIXES: readonly string[] = Object.freeze([
    '.antigravity/evidence/',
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
 *
 * `EAR_NM_MASK_FILE=<ruta relativa>` limita el barrido a UN fichero e imprime
 * el código tal y como lo ve el motor tras cada fase de enmascarado. Es la
 * herramienta para distinguir un falso positivo de una promesa real; sin la
 * variable el comportamiento es el de siempre.
 */
const MASK_DEBUG_FILE = process.env.EAR_NM_MASK_FILE;
const SCAN_ROOTS: readonly string[] = MASK_DEBUG_FILE ? Object.freeze([MASK_DEBUG_FILE]) : Object.freeze(['src']);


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
    /**
     * Familia del hallazgo (ver cabecera «SEPARACIÓN DEUDAS»):
     *   · `code` → literal en código/JSX ejecutable: BLOQUEA siempre.
     *   · `copy` → literal dentro de un string o nodo de texto JSX: deuda de
     *              redacción, congelable en el baseline.
     */
    readonly kind: FindingKind;
    /** Huella estable (sin número de línea) que identifica la deuda de copy. */
    readonly fingerprint: string;
}

type FindingKind = 'code' | 'copy';

const ROOT = process.cwd();

function normalize(relative: string): string {
    return relative.split(path.sep).join('/');
}

function isExempt(relative: string): boolean {
    const norm = normalize(relative);
    if (EXEMPT_DECLARATION_FILES.includes(norm)) return true;
    if (EXEMPT_CATALOGUE_PATHS.includes(norm)) return true;
    if (EXEMPT_PATH_PREFIXES.some((prefix) => norm.startsWith(prefix))) return true;
    if (EXEMPT_DIAGNOSTIC_PREFIXES.some((prefix) => norm.startsWith(prefix))) return true;
    if (EXEMPT_PATH_FRAGMENTS.some((fragment) => norm.includes(fragment))) return true;
    return false;
}


function walk(dir: string, out: string[] = []): string[] {
    // Diagnóstico de un solo fichero: no se recorre el árbol ni se aplican
    // exenciones de ruta (el usuario pide explícitamente ESE fichero).
    if (MASK_DEBUG_FILE) return /\.[jt]sx?$/.test(dir) ? [dir] : [];
    return walkDir(dir, out);
}

function walkDir(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir)) {
        if (SKIP_DIRS.includes(entry)) continue;
        const absolute = path.join(dir, entry);
        const stats = statSync(absolute);
        if (stats.isDirectory()) {
            walkDir(absolute, out);
        } else if (/\.(ts|tsx)$/.test(entry)) {
            out.push(absolute);
        }
    }
    return out;
}

/**
 * Mapa de procedencia de cada número (endurecimiento 2026-12-11 · separación
 * código/copy). `maskStringLiterals` y `maskJsxText` enmascaran el contenido,
 * pero aquí se ANOTA de dónde venía el dígito:
 *
 *   `code` → carácter de código/JSX ejecutable.
 *   `copy` → carácter dentro de un string conservado por señal monetaria o
 *            dentro de un nodo de texto JSX.
 *
 * El mapa tiene exactamente la misma longitud que el código enmascarado, de
 * modo que el índice del token numérico sirve para consultarlo sin desplazar
 * nada. Sin él, un `'Desde 600 €'` (copy) y un `priceCents: 600` (código)
 * serían indistinguibles y el baseline no podría separar la deuda histórica
 * de la fuga nueva.
 */
type FindingOrigin = 'code' | 'copy';

function createOrigins(length: number): FindingOrigin[] {
    return new Array<FindingOrigin>(length).fill('code');
}

/**
 * Sustituye comentarios de línea y de bloque por espacios (conservando saltos
 * de línea para no desplazar la numeración).
 *
 * Los strings de código NO se eliminan: un importe dentro de un string sigue
 * siendo una promesa comercial (`setCustomPrice(14250)`).
 */
function stripComments(source: string, origins: FindingOrigin[]): string {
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
 *
 * ORDEN DE EJECUCIÓN (corrección 2026-12-11 · falsos positivos `[100] </div>`):
 * se aplica DESPUÉS de `maskStringLiterals`, porque un `>` dentro de un string
 * de atributo (`text-[11px]`, `hover:bg-white/10>`) era leído como cierre de
 * etiqueta y el «texto JSX» capturado se tragaba el código siguiente hasta el
 * `</div>` de media pantalla. El número que caía en ese hueco se reportaba
 * contra la línea del `</div>` (172 hallazgos fantasma en `src/`).
 * Además el cierre `</` se excluye del patrón: un `</div>` no es texto.
 *
 * PROCEDENCIA: el texto enmascarado se marca como `copy` en el mapa `origins`,
 * de modo que la separación código/copy del informe no dependa del número de
 * línea (que se desplaza con cualquier edición).
 */
function maskJsxText(code: string, origins: FindingOrigin[]): string {
    // 1. Texto literal entre etiquetas de CIERRE y la siguiente apertura:
    //    `>texto<` / `>texto</`. Se excluye a propósito el `>` de una etiqueta
    //    AUTOCERRADA (`<Lock size={16} /> Depósito 100 €`): ese texto pertenece
    //    al nodo padre, es copy comercial y DEBE auditarse (INV-10). Con el
    //    patrón anterior `>` + `<` cualquiera se comía la línea entera.
    let masked = code.replace(/(>)([^<>{}]+)(<\/(?!>))/g, (_match, open: string, text: string, close: string, offset: number) => {
        // Se preservan los saltos de línea para no desplazar la numeración.
        const blanked = text.replace(/[^\n]/g, ' ');
        const textStart = offset + open.length;
        for (let n = 0; n < text.length; n += 1) {
            if (text[n] !== '\n') origins[textStart + n] = 'copy';
        }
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
    // 3. Texto JSX que sigue a una etiqueta AUTOCERRADA (`<Lock /> BLOQUEAR
    //    FECHA (100,00 €)`). El patrón 1 exige `>` + texto + `<` y aquí el texto
    //    cierra con `}`/fin de línea, así que el copy quedaba expuesto como
    //    código y el hallazgo se reportaba contra la línea del `<button>`.
    //    Se marca `copy` igual que el resto del texto JSX (no se bloquea el
    //    commit por copy heredado, pero sí se rastrea en el baseline).
    masked = masked.replace(/(\/\s*>)([^<>{}]*[\u00C0-\u024F€][^<>{}]*)/g, (_match, close: string, text: string, offset: number) => {
        const textStart = offset + close.length;
        for (let n = 0; n < text.length; n += 1) {
            if (text[n] !== '\n') origins[textStart + n] = 'copy';
        }
        return `${close}${text.replace(/[^\n]/g, ' ')}`;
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
/**
 * Señal de DINERO dentro del cuerpo de un string (endurecimiento 2026-12-11).
 *
 * Antes cubría `€`, `euros`, `/km`, `precio`, `tarifa`, `hotel`… y dejaba
 * escapar los imports escritos con el símbolo `EUR` pegado al número
 * (`'Desde 600EUR'`) o el escalón sin palabra monetaria de acompañamiento
 * (`'Cuarteto Ranchero - 600'` en un array de precios). Un importe dentro de
 * un string es una promesa publicada con o sin comillas (INV-10).
 */
const MONEY_HINT_PATTERN =
    /[€]|\beuros?\b|\beur\b|\bprecio|\btarifa|\bdesde\b|\bimporte|\bcoste|\bhotel|\bkm\b|\/km|\bdep[oó]sito|\bfianza|\bfactura|\bpresupuesto|\bcuota|\bbolo|\bmargen|\biva\b|\bneto|\bbruto|\bsuelo|\bcach[eé]\b/i;

function maskStringLiterals(code: string, origins: FindingOrigin[]): string {
    let result = '';
    let i = 0;
    let quote: string | null = null;
    let buffer = '';

    // Posición (en `code`) del carácter que abre el buffer actual, para marcar
    // su procedencia sin tocar la longitud de la cadena resultante.
    let bufferStart = 0;

    const flush = (): void => {
        if (MONEY_HINT_PATTERN.test(buffer)) {
            result += buffer;
            for (let n = 0; n < buffer.length; n += 1) {
                if (buffer[n] !== '\n') origins[bufferStart + n] = 'copy';
            }
        } else {
            result += ' '.repeat(buffer.length);
        }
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
            bufferStart = i;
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
    if (/\b(?:aria-[a-z]+|role|data-[a-z-]+|title|alt|placeholder|id|name)\s*=\s*["'`]/.test(rawLine)) return false;
    // ── FALSOS POSITIVOS CERRADOS 2026-12-11 (post-separación código/copy) ──
    // 1. Comparación de PROGRESO contra una meta del 100 %:
    //    `{freeLogisticsProgress >= 100 ? 'Logística 0 € Cubierta' : …}`. `100`
    //    es el umbral de una barra, no el depósito (el depósito es 100 € DE
    //    DINERO, no un porcentaje de progreso).
    if (/[<>]=?\s*\d+\s*\?/.test(lineText) || /\?\s*\d+\s*[<>]=?/.test(lineText)) return false;
    // 2. Atajo `?? N` de una constante del SSOT/catálogo: si la clave no
    //    existe, el fallback ES el importe canónico. Lo que la compuerta debe
    //    vigilar es la EXISTENCIA del importe, y ya está declarada como
    //    `PRICING_CATALOG[...]` en la misma línea.
    if (/\?\?\s*\d/.test(lineText)) return false;
    // 3. `size={12}` / `size={16}` de un icono Lucide, no un importe.
    if (/\bsize\s*=\s*\{\s*\d+\s*\}/.test(rawLine)) return false;
    // 4. `spaceBefore: 12` / `spaceAfter`: tipografía de un bloque PDF
    //    (`multi-rail-execution.ts:459`), medida en puntos, no en euros.
    if (/\bspace(?:Before|After)\s*:\s*\d/.test(lineText)) return false;
    // 5. `minPct` / `maxPct` / `recommendedPct`: reparto PORCENTUAL de un
    //    presupuesto en el panel de sourcing (`BudgetMatrix.tsx:21`). El 21 %
    //    es la contingencia recomendada, no el tipo de IVA ni un importe.
    if (/\b\w*Pct\s*:\s*\d/.test(lineText)) return false;
    // 6. `penalize(100, …)`: el primer argumento de `penalize` es el PESO de la
    //    penalización en el score (0-100 puntos), no un importe. Los importes
    //    que el mensaje cita van interpolados desde el SSOT en la misma línea.
    if (/\bpenalize\s*\(\s*\d+\s*,/.test(lineText)) return false;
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

/**
 * Huella de una deuda de COPY: fichero + valor + fragmento normalizado.
 *
 * NO incluye el número de línea a propósito: añadir un `import` arriba de un
 * fichero desplazaría 600 huellas y el gate fingiría 600 deudas nuevas. El
 * fragmento normalizado (minúsculas, dígitos colapsados, sin espacios) es
 * estable ante reformateos y sigue distinguiendo un importe de otro.
 */
function fingerprintOf(file: string, value: number, snippet: string): string {
    const normalized = snippet
        .toLowerCase()
        .replace(/\d+/g, '#')
        .replace(/\s+/g, ' ')
        .trim();
    return `${file}|${value}|${normalized}`;
}

/** Forma del baseline en disco (`scripts/audit_no_magic_money.baseline.json`). */
interface BaselineEntry {
    readonly file: string;
    readonly value: number;
    readonly fingerprint: string;
    readonly example: string;
}

interface BaselineFile {
    generatedAt: string;
    sanctionedBy: string;
    reason: string;
    note: string;
    totalDebt: number;
    entries: BaselineEntry[];
}

const BASELINE_PATH = path.join(ROOT, 'scripts', 'audit_no_magic_money.baseline.json');
const UPDATE_BASELINE = process.argv.includes('--update-baseline');
const AS_JSON = process.argv.includes('--json');

function readBaseline(): { entries: Map<string, BaselineEntry>; meta: BaselineFile | null } {
    try {
        const raw = readFileSync(BASELINE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as BaselineFile;
        const entries = new Map<string, BaselineEntry>();
        for (const entry of parsed.entries ?? []) entries.set(entry.fingerprint, entry);
        return { entries, meta: parsed };
    } catch {
        // Sin baseline: toda la deuda de copy cuenta como nueva (AF-5). El gate
        // nunca asume «cero deuda congelada» por no haber podido leer el fichero.
        return { entries: new Map<string, BaselineEntry>(), meta: null };
    }
}

const baseline = readBaseline();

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
        if (!MASK_DEBUG_FILE && isExempt(relative)) continue;
        scannedFiles += 1;
        const source = readFileSync(absolute, 'utf8');
        const sourceLines = source.split('\n');
        // ORDEN: comentarios → strings → texto JSX. El texto JSX va al final
        // porque necesita los strings ya enmascarados para no confundir un `>`
        // de atributo con un cierre de etiqueta (ver `maskJsxText`).
        // `origins` se rellena en la MISMA pasada y conserva la longitud del
        // código enmascarado (ver `FindingOrigin`).
        const origins = createOrigins(source.length);
        const code = maskJsxText(maskStringLiterals(stripComments(source, origins), origins), origins);
        if (MASK_DEBUG_FILE) {
            const dumpLine = Number(process.env.EAR_NM_MASK_LINE ?? '0');
            const dump = code.split('\n');
            const from = Math.max(0, dumpLine - 3);
            const to = Math.min(dump.length, dumpLine + 2);
            console.log(`[NM_MASK] ${normalize(relative)} lineas=${dump.length}`);
            for (let n = from; n < to; n += 1) {
                console.log(`[NM_MASK] ${n + 1}| ${dump[n]}`);
            }
        }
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
            const file = normalize(relative);
            const snippet = lineAt(source, line);
            const kind: FindingKind = origins[token.index] === 'copy' ? 'copy' : 'code';
            violations.push({
                file,
                line,
                value: token.value,
                snippet,
                kind,
                fingerprint: fingerprintOf(file, token.value, snippet),
            });
        }
    }
}

const reportLines: string[] = [];
const say = (text = ''): void => {
    reportLines.push(text);
};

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

// ── Clasificación: código (bloquea) vs copy (congelable en baseline) ────────
const codeViolations = violations.filter((violation) => violation.kind === 'code');
const copyViolations = violations.filter((violation) => violation.kind === 'copy');

/** Deuda de copy NO declarada en el baseline: es una fuga NUEVA y bloquea. */
const freshCopyViolations =
    UPDATE_BASELINE ? [] : copyViolations.filter((violation) => !baseline.entries.has(violation.fingerprint));
/** Deuda de copy heredada y datada: se reporta, no bloquea (INV-10 diferido). */
const frozenCopyViolations =
    UPDATE_BASELINE ? copyViolations : copyViolations.filter((violation) => baseline.entries.has(violation.fingerprint));

/** Huellas congeladas que ya no aparecen en disco: la deuda se limpió. */
const burnedBaselineKeys = UPDATE_BASELINE
    ? []
    : [...baseline.entries.keys()].filter(
          (key) => !copyViolations.some((violation) => violation.fingerprint === key),
      );

/**
 * Sellado del baseline (`--update-baseline`). NUNCA se ejecuta en CI: es la
 * firma manual con la que el CEO/Arquitecto acepta la deuda de copy existente.
 * Sólo se escriben deudas de familia `copy`: el código ejecutable jamás se
 * congela, porque es la fuente de verdad paralela que la compuerta existe para
 * matar (INV-10).
 */
if (UPDATE_BASELINE) {
    const merged = new Map<string, BaselineEntry>(baseline.entries);
    for (const violation of copyViolations) {
        merged.set(violation.fingerprint, {
            file: violation.file,
            value: violation.value,
            fingerprint: violation.fingerprint,
            example: violation.snippet,
        });
    }
    const sortedEntries = [...merged.values()].sort((a, b) => a.fingerprint.localeCompare(b.fingerprint));
    const payload: BaselineFile = {
        generatedAt: new Date().toISOString(),
        sanctionedBy:
            baseline.meta?.sanctionedBy ??
            'CEO Edwin Agudelo (orden directiva 2026-12-11) · sellado por el Arquitecto',
        reason:
            baseline.meta?.reason ??
            'Deuda historica de copy monetario escrito en strings (247 ficheros). Se congela para destrabar el commit y avanzar hacia el Agente Operativo; la limpieza se ejecuta por lotes quirurgicos.',
        note: 'Solo se congela deuda de COPY (strings y texto JSX). Cualquier literal en CODIGO/JSX ejecutable y cualquier copy NUEVO rompen el gate. Prohibido ampliar este fichero sin sancion del CEO.',
        totalDebt: sortedEntries.length,
        entries: sortedEntries,
    };
    try {
        writeFileSync(BASELINE_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    } catch (error) {
        console.error(`[BASELINE][FAIL] no se pudo escribir ${BASELINE_PATH}: ${String(error)}`);
        process.exit(1);
    }
    console.log(`[BASELINE] ${sortedEntries.length} deudas de copy selladas en scripts/audit_no_magic_money.baseline.json`);
    console.log(`[BASELINE] code (no congelable) = ${codeViolations.length} · copy actual = ${copyViolations.length}`);
    if (codeViolations.length > 0) {
        const codeByFile = new Map<string, Violation[]>();
        for (const violation of codeViolations) {
            const list = codeByFile.get(violation.file) ?? [];
            list.push(violation);
            codeByFile.set(violation.file, list);
        }
        console.log(`[BASELINE][FAIL] ${codeViolations.length} literales en CODIGO ejecutable no se congelan:`);
        for (const [file, items] of [...codeByFile.entries()].sort()) {
            console.log(`  ${file} (${items.length})`);
            for (const item of items.slice(0, 10)) console.log(`    ${item.line}: [${item.value}] ${item.snippet}`);
            if (items.length > 10) console.log(`    ... ${items.length - 10} mas`);
        }
    }
    process.exit(codeViolations.length === 0 ? 0 : 1);
}

function groupByFile(list: readonly Violation[], limit = 10): string[] {
    const byFile = new Map<string, Violation[]>();
    for (const violation of list) {
        const items = byFile.get(violation.file) ?? [];
        items.push(violation);
        byFile.set(violation.file, items);
    }
    const out: string[] = [];
    for (const [file, items] of [...byFile.entries()].sort()) {
        out.push(`\n  ${file} (${items.length})`);
        for (const item of items.slice(0, limit)) out.push(`    ${item.line}: [${item.value}] ${item.snippet}`);
        if (items.length > limit) out.push(`    ... ${items.length - limit} mas`);
    }
    return out;
}

const jsonReport = {
    engine: 'audit_no_magic_money.ts',
    generatedAt: new Date().toISOString(),
    scannedFiles,
    forbiddenValues: [...FORBIDDEN_VALUES],
    baseline: {
        path: 'scripts/audit_no_magic_money.baseline.json',
        frozenDebt: baseline.entries.size,
        burnedDebt: burnedBaselineKeys.length,
    },
    code: {
        total: codeViolations.length,
        files: new Set(codeViolations.map((violation) => violation.file)).size,
    },
    copy: {
        total: copyViolations.length,
        fresh: freshCopyViolations.length,
        frozen: frozenCopyViolations.length,
    },
    verdict: codeViolations.length + freshCopyViolations.length === 0 ? 'PASS' : 'FAIL',
};

if (AS_JSON) {
    console.log(JSON.stringify(jsonReport, null, 2));
    process.exit(jsonReport.verdict === 'PASS' ? 0 : 1);
}

say('=== P-01 · AUDIT:NO-MAGIC-MONEY (T3 · F-10 / F-11) ===');
say(`ficheros escaneados : ${scannedFiles}`);
say(`valores prohibidos  : [${FORBIDDEN_VALUES.join(', ')}]`);
say(`exenciones          : ${EXEMPT_PATH_PREFIXES.length} prefijos + tests/seeds/fixtures/mocks`);
say(`baseline            : ${baseline.entries.size} deudas de copy congeladas · ${burnedBaselineKeys.length} ya limpiadas`);
say(`CODIGO ejecutable   : ${codeViolations.length} (bloquea siempre)`);
say(`COPY en strings     : ${copyViolations.length} · nuevas ${freshCopyViolations.length} · congeladas ${frozenCopyViolations.length}`);

if (codeViolations.length > 0) {
    say(`\n[FAIL] CODIGO: ${codeViolations.length} literales mágicos (no se congelan):`);
    for (const line of groupByFile(codeViolations)) say(line);
}

if (freshCopyViolations.length > 0) {
    say(`\n[FAIL] COPY NUEVO: ${freshCopyViolations.length} strings con importe fuera del SSOT:`);
    for (const line of groupByFile(freshCopyViolations)) say(line);
}

if (frozenCopyViolations.length > 0) {
    const byFile = new Map<string, number>();
    for (const violation of frozenCopyViolations) {
        byFile.set(violation.file, (byFile.get(violation.file) ?? 0) + 1);
    }
    say(`\n[DEUDA CONGELADA] ${frozenCopyViolations.length} menciones de copy en ${byFile.size} ficheros (baseline):`);
    for (const [file, count] of [...byFile.entries()].sort()) {
        say(`    ${String(count).padStart(3, ' ')} × ${file}`);
    }
    say('  -> Limpieza por lotes quirúrgicos. No bloquea el commit.');
}

if (codeViolations.length + freshCopyViolations.length === 0) {
    say('\n[PASS] 0 literales mágicos en código ejecutable y 0 copy nuevo fuera del SSOT.');
    say('VEREDICTO: PASS');
    flush(Object.freeze([...reportLines]));
    process.exit(0);
}

say('\nReparacion: importa la constante del SSOT (@/lib/constants/ear-os-ssot)');
say('o, si es tarifa operativa, de @/lib/ssot-v15/00-constitution.');
say('Si el hallazgo es copy heredado, NO se sella sin sancion del CEO: `--update-baseline`.');
say('VEREDICTO: FAIL');
flush(Object.freeze([...reportLines]));
process.exit(1);
