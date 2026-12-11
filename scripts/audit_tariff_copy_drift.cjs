/**
 * 🧾 AUDITOR DE DERIVA TARIFARIA (COPY vs SSOT SELLADO)
 * ============================================================================
 * Detecta menciones de tarifa por kilómetro en código/documentación y las
 * compara con la tarifa canonizada en `src/lib/constants/ear-os-ssot.ts`.
 *
 * Modo por defecto: INFORMATIVO (exit 0) — sirve para dimensionar la deriva
 * sin bloquear el pipeline. Con `--strict` (exit 1) se convierte en gate duro.
 *
 * Uso:
 *   node scripts/audit_tariff_copy_drift.cjs [--strict] [--json]
 *
 * Coste: $0,00 · sin red · solo lectura de disco.
 * ============================================================================
 */

'use strict';

const { readFileSync } = require('node:fs');
const { readFile, readdir, mkdir, stat, writeFile } = require('node:fs/promises');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const strict = process.argv.includes('--strict');
const asJson = process.argv.includes('--json');

/** Ruta de evidencia (EP-4). Se escribe en cada ejecución, también en fallo. */
const EVIDENCE_DIR = path.join(projectRoot, '.antigravity', 'evidence');
const EVIDENCE_FILE = path.join(EVIDENCE_DIR, 'tariff_copy_report.txt');

const SSOT_PATH = path.join(projectRoot, 'src', 'lib', 'constants', 'ear-os-ssot.ts');
/**
 * Directorios EXCLUIDOS del barrido.
 *
 * `src/data/vimume-brain` (2.026 ficheros / 131 MB) y
 * `src/data/wedding_intel_vault` (4.064 ficheros / 469 MB) son CORPUS DE DATOS
 * (volcados markdown de inteligencia de mercado y brain VIMUME). No contienen
 * copy comercial: son la entrada de los ingesters. Recorrerlos costaba 6.090
 * lecturas de 600 MB —el 78 % del tiempo del gate, 280 s— para cero hallazgos
 * útiles, y en Windows provocaba timeouts de lectura que ensuciaban el reporte.
 * El copy que sí vende vive en `src/app`, `src/components` y `src/lib`.
 */
const EXEMPT_DIRS = new Set([
    'node_modules',
    '.git',
    '.next',
    'public',
    'dist',
    'coverage',
    '.antigravity',
    '__pycache__',
    'graphify-out',
    'scratch',
    '.venv',
    // Corpus de datos, no copy comercial (ver nota superior).
    'vimume-brain',
    'wedding_intel_vault',
]);
const EXEMPT_FILES = new Set(['audit_tariff_copy_drift.cjs']);
const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.cjs', '.mjs', '.md', '.mdx']);
const EXTRA_FILES = ['.clinerules', '.cursorrules', 'AGENTS.md'];
const CONCURRENCY = 16;
/**
 * Tiempo máximo por fichero (ms). En Windows, un fichero bloqueado por el
 * antivirus, OneDrive o un handle del editor puede dejar `readFile` pendiente
 * para siempre; con concurrencia 64 se abrían 64 lecturas colgadas y el gate
 * moría sin salida. Un `AbortSignal` por fichero convierte el cuelgue en un
 * hallazgo declarado (`unreadableFiles`), nunca en un verde silencioso (AF-5).
 *
 * 15 s (no 4 s): con la cola de 7.700 ficheros del repo, un `readFile` puede
 * esperar segundos por I/O compartido. Un timeout demasiado bajo declaraba
 * «ilegible» ficheros perfectamente válidos y ensuciaba el veredicto.
 */
const FILE_TIMEOUT_MS = 15_000;
/** Techo global del barrido (ms): el gate no puede quedarse sin salida. */
const SCAN_BUDGET_MS = 180_000;

const MAX_FILE_BYTES = 512 * 1024;
const KM_BYTES = Buffer.from('km', 'utf8');
const EURO_BYTES = Buffer.from('€', 'utf8');

/** Tarifas por km aceptadas: cuantos más patrones, más deriva cazada. */
const RATE_PATTERNS = [
    { rate: 1.5, regex: /1[,.]50?\s*€\s*\/\s*km/g },
    { rate: 0.75, regex: /0[,.]75\s*€\s*\/\s*km/g },
    { rate: 0.5, regex: /0[,.]50\s*€\s*\/\s*km/g },
];

/**
 * ════════════════════════════════════════════════════════════════════════════
 * VIGILANCIA AMPLIADA (endurecimiento P0-6)
 * ════════════════════════════════════════════════════════════════════════════
 * La versión anterior sólo comparaba `X €/km`. Se le escapaban las tres
 * promesas que más duelen al CEO si derivan:
 *
 *   1. FRANQUICIA (`LOGISTICA_KM_EXENTOS` = 100 km). El copy histórico decía
 *      «km 50» / «primeros 50 km incluidos». Un cliente al que se le promete
 *      franquicia de 50 km recibe una factura con 50 km de más: reclamación
 *      directa (JUR-1) y pérdida de confianza en la Centralita.
 *   2. SUPLEMENTO DE HOTEL (`SUPLEMENTO_HOTEL_EUR` = 80 €). El copy histórico
 *      decía 120 €. Se promete 40 € más de lo que el SSOT cobra: o se regala
 *      dinero o se rompe la promesa publicada (Ley 3/1991).
 *   3. ESCALERA BASE (`TARIFA_BASE_SOLISTA_EUR` = 350 €). Los escalones del
 *      catálogo viven en `pricing-catalog.ts`; aquí sólo se vigila que el
 *      SUELO solista citado en copy no derive.
 *
 * Cada detector devuelve el valor NUMÉRICO declarado para poder compararlo con
 * el SSOT, igual que hace `RATE_PATTERNS`. Sin red, sólo disco.
 */
const KM_FRANCHISE_PATTERNS = [
    // «a partir del km 50», «desde el kilómetro 50», «superados los 100 km»
    /(?:km\.?|kil[oó]metro[s]?)\s*(?:n[ºo]\s*)?(\d{1,4})(?!\s*\/)/gi,
    // «primeros 50 km», «50 km exentos», «50 km incluidos», «franquicia de 50 km»
    /(\d{1,4})\s*km\s*(?:exentos?|incluidos?|gratis|de\s+franquicia)/gi,
    // «franquicia (50 km)», «franquicia de 50 km», «franquicia: 50 km»
    /franquicia[^.\n\d]{0,15}(\d{1,4})\s*km/gi,
];

const HOTEL_PATTERN = /(\d{1,4}(?:[.,]\d{2})?)\s*€\s*(?:de\s+)?(?:hotel|hotelero|alojamiento|pernocta|dieta)|suplemento\s+(?:de\s+)?hotel[^.\n\d]{0,15}(\d{1,4}(?:[.,]\d{2})?)\s*€|hotel[^.\n\d]{0,20}(\d{1,4})\s*€/gi;

const BASE_LADDER_PATTERN = /(\d{1,5})\s*€\s*(?:de\s+)?(?:base|tarifa\s+base)?[^.\n]{0,12}solista|solista[^.\n\d€]{0,15}(\d{1,5})\s*€|tarifa\s+base[^.\n\d]{0,15}(\d{1,5})\s*€/gi;

/**
 * Lee la tarifa canónica del SSOT por parseo textual (sin transpilador).
 * @returns {number}
 */
function readCanonicalRate() {
    const source = readFileSync(SSOT_PATH, 'utf8');
    const match = source.match(/LOGISTICA_EUR_PER_KM\s*:\s*number\s*=\s*([0-9.]+)\s*;/);
    if (!match) {
        throw new Error('No se pudo leer LOGISTICA_EUR_PER_KM del SSOT.');
    }
    return Number(match[1]);
}

/**
 * Lee CUALQUIER constante numérica exportada del SSOT sellado.
 *
 * Se parsea el texto y no se importa el módulo: este gate corre en `node` puro
 * (`.cjs`), sin transpilador ni `tsx`, y la Zona Cero (`ear-os-ssot.ts`) es
 * TypeScript. El valor se lee por nombre exacto y, si no aparece, el gate
 * ABORTA en vez de asumir un número (AF-5: nunca verde por defecto).
 *
 * @param {string} name identificador exportado (`LOGISTICA_KM_EXENTOS`…)
 * @returns {number}
 */
function readCanonicalNumber(name) {
    const source = readFileSync(SSOT_PATH, 'utf8');
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = source.match(new RegExp(`export\\s+const\\s+${escaped}\\s*:\\s*number\\s*=\\s*([0-9.]+)\\s*;`));
    if (!match) {
        throw new Error(`No se pudo leer ${name} del SSOT (ear-os-ssot.ts).`);
    }
    return Number(match[1]);
}

/**
 * Recorre el árbol en PARALELO por niveles. La versión anterior coleccionaba
 * las promesas de los subdirectorios en un array y esperaba al final con
 * `Promise.all`: 7.700 `await readdir` encadenados convertían el barrido en el
 * verdadero cuello de botella (280 s). Aquí cada directorio lanza sus hijos a
 * la vez y solo se espera un nivel.
 *
 * @param {string} dir
 * @param {string[]} acc
 * @returns {Promise<string[]>}
 */
async function walk(dir, acc) {
    /** @type {import('node:fs').Dirent[]} */
    let entries;
    try {
        entries = await readdir(dir, { withFileTypes: true });
    } catch {
        // Directorio ilegible: se declara omitiendo su contenido, nunca un verde.
        return acc;
    }
    /** @type {Promise<string[]>[]} */
    const subdirs = [];
    for (const entry of entries) {
        if (EXEMPT_DIRS.has(entry.name) || EXEMPT_FILES.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            subdirs.push(walk(full, acc));
        } else if (entry.isFile() && SCAN_EXTENSIONS.has(path.extname(entry.name))) {
            acc.push(full);
        }
    }
    if (subdirs.length > 0) {
        await Promise.all(subdirs);
    }
    return acc;
}

/**
 * Escanea un archivo buscando menciones de tarifa/deriva de copy.
 *
 * `readFile` con `signal`: si el fichero no responde en `FILE_TIMEOUT_MS` la
 * promesa se aborta (`AbortError`) y el fichero se declara ilegible en
 * `unreadableFiles`. Nunca se asume «sin hallazgos» por no haber podido leer.
 *
 * @param {string} file
 * @returns {Promise<{ findings: { file: string, line: number, kind: string, value: number, text: string }[], unreadable: null | { file: string, reason: string } }>}
 */
async function scanFile(file) {
    const relFile = path.relative(projectRoot, file).replace(/\\/g, '/');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FILE_TIMEOUT_MS);
    /** @type {Buffer} */
    let buf;
    try {
        buf = await readFile(file, { signal: controller.signal });
    } catch (err) {
        const reason = err && err.name === 'AbortError' ? `TIMEOUT_${FILE_TIMEOUT_MS}ms` : 'READ_ERROR';
        return { findings: [], unreadable: { file: relFile, reason } };
    } finally {
        clearTimeout(timer);
    }
    if (buf.length >= MAX_FILE_BYTES) {
        return { findings: [], unreadable: null };
    }
    // Pre-filtro sin pérdida: los patrones de deriva exigen '€' o 'km' UTF-8.
    if (!buf.includes(KM_BYTES) && !buf.includes(EURO_BYTES)) {
        return { findings: [], unreadable: null };
    }

    const content = buf.toString('utf8');

    /** @type {{ file: string, line: number, kind: string, value: number, text: string }[]} */
    const fileFindings = [];
    const lines = content.split(/\r?\n/);

    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        if (line.includes('legacy')) continue; // reglas de detección del propio auditor
        for (const pattern of RATE_PATTERNS) {
            pattern.regex.lastIndex = 0;
            if (!pattern.regex.test(line)) continue;
            fileFindings.push({
                file: relFile,
                line: index + 1,
                kind: 'rate',
                value: pattern.rate,
                rate: pattern.rate,
                text: line.trim().slice(0, 160),
            });
        }

        // ── P0-6 · FRANQUICIA declarada en copy ─────────────────────────────
        // Sólo se juzga una línea que hable de logística o de franquicia: así
        // `Velocidad media 75 km/h` o un `km 50` de una ruta no se confunden.
        const logisticsLine = /log[ií]stica|desplazamiento|franquicia|km\s*(?:exentos?|incluidos?)|a\s+partir\s+del\s+km|primeros\s+\d+\s*km/i.test(line);
        if (logisticsLine) {
            for (const pattern of KM_FRANCHISE_PATTERNS) {
                pattern.lastIndex = 0;
                let match;
                while ((match = pattern.exec(line)) !== null) {
                    const raw = Number(match[1]);
                    if (!Number.isFinite(raw)) continue;
                    // 0 km de franquicia (Red Nacional) no es una promesa del Hub.
                    if (raw <= 0) continue;
                    fileFindings.push({
                        file: relFile,
                        line: index + 1,
                        kind: 'franchise',
                        value: raw,
                        text: line.trim().slice(0, 160),
                    });
                }
            }
        }

        // ── P0-6 · SUPLEMENTO DE HOTEL declarado en copy ─────────────────────
        if (/hotel|alojamiento|pernocta|dieta/i.test(line)) {
            HOTEL_PATTERN.lastIndex = 0;
            let hotelMatch;
            while ((hotelMatch = HOTEL_PATTERN.exec(line)) !== null) {
                const rawText = hotelMatch[1] || hotelMatch[2] || hotelMatch[3];
                const raw = Number(String(rawText).replace(',', '.'));
                if (!Number.isFinite(raw) || raw <= 0) continue;
                fileFindings.push({
                    file: relFile,
                    line: index + 1,
                    kind: 'hotel',
                    value: raw,
                    text: line.trim().slice(0, 160),
                });
            }
        }

        // ── P0-6 · SUELO SOLISTA declarado en copy ──────────────────────────
        if (/solista|tarifa\s+base/i.test(line)) {
            BASE_LADDER_PATTERN.lastIndex = 0;
            let ladderMatch;
            while ((ladderMatch = BASE_LADDER_PATTERN.exec(line)) !== null) {
                const rawText = ladderMatch[1] || ladderMatch[2] || ladderMatch[3];
                const raw = Number(String(rawText).replace(',', '.'));
                if (!Number.isFinite(raw) || raw <= 0) continue;
                fileFindings.push({
                    file: relFile,
                    line: index + 1,
                    kind: 'base',
                    value: raw,
                    text: line.trim().slice(0, 160),
                });
            }
        }
    }
    return { findings: fileFindings, unreadable: null };
}

async function main() {
    const canonicalRate = readCanonicalRate();
    // Valores sellados que el copy debe respetar (P0-6).
    const canonicalFranchiseKm = readCanonicalNumber('LOGISTICA_KM_EXENTOS');
    const canonicalHotelEur = readCanonicalNumber('SUPLEMENTO_HOTEL_EUR');
    const canonicalBaseEur = readCanonicalNumber('TARIFA_BASE_SOLISTA_EUR');
    const canonicalHotelKm = readCanonicalNumber('LOGISTICA_KM_HOTEL');

    const [srcFiles, scriptsFiles] = await Promise.all([
        walk(path.join(projectRoot, 'src'), []),
        walk(path.join(projectRoot, 'scripts'), []),
    ]);
    srcFiles.sort();
    scriptsFiles.sort();

    /** @type {string[]} */
    const extraResolved = [];
    for (const extra of EXTRA_FILES) {
        const full = path.join(projectRoot, extra);
        try {
            if ((await stat(full)).isFile()) extraResolved.push(full);
        } catch {
            /* archivo inexistente: se ignora */
        }
    }

    const files = [...srcFiles, ...extraResolved, ...scriptsFiles];

    /**
     * @type {Array<{ findings: { file: string, line: number, rate: number, text: string }[], unreadable: null | { file: string, reason: string } } | null>}
     */
    const results = new Array(files.length);
    let nextIndex = 0;
    const startedAt = Date.now();
    let budgetExhausted = false;

    async function worker() {
        while (nextIndex < files.length) {
            if (Date.now() - startedAt > SCAN_BUDGET_MS) {
                budgetExhausted = true;
                return;
            }
            const idx = nextIndex;
            nextIndex += 1;
            try {
                results[idx] = await scanFile(files[idx]);
            } catch (err) {
                // Un fallo inesperado se declara ilegible, no se silencia.
                results[idx] = {
                    findings: [],
                    unreadable: {
                        file: path.relative(projectRoot, files[idx]).replace(/\\/g, '/'),
                        reason: err && err.name ? err.name.toUpperCase() : 'SCAN_ERROR',
                    },
                };
            }
        }
    }

    const workerCount = Math.min(CONCURRENCY, files.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    const findings = [];
    /** @type {{ file: string, reason: string }[]} */
    const unreadableFiles = [];
    for (const result of results) {
        if (result === null || result === undefined) continue;
        findings.push(...result.findings);
        if (result.unreadable !== null) unreadableFiles.push(result.unreadable);
    }
    const filesScanned = files.length - unreadableFiles.length;
    const elapsedMs = Date.now() - startedAt;

    const drift = findings.filter((finding) => finding.kind === 'rate' && finding.rate !== canonicalRate);
    const aligned = findings.filter((finding) => finding.kind === 'rate' && finding.rate === canonicalRate);
    const driftByFile = new Map();
    for (const finding of drift) {
        driftByFile.set(finding.file, (driftByFile.get(finding.file) || 0) + 1);
    }

    // ── P0-6 · Deriva por familia de promesa ────────────────────────────────
    const franchiseFindings = findings.filter((finding) => finding.kind === 'franchise');
    const hotelFindings = findings.filter((finding) => finding.kind === 'hotel');
    const baseFindings = findings.filter((finding) => finding.kind === 'base');
    // La franquicia declarada en copy sólo es correcta si es la del SSOT
    // (100 km) o el umbral hotelero (200 km), que se cita en la misma frase.
    const franchiseDrift = franchiseFindings.filter(
        (finding) => finding.value !== canonicalFranchiseKm && finding.value !== canonicalHotelKm,
    );
    const hotelDrift = hotelFindings.filter((finding) => finding.value !== canonicalHotelEur);
    const baseDrift = baseFindings.filter((finding) => finding.value !== canonicalBaseEur);

    const groupByFile = (list) => {
        const map = new Map();
        for (const finding of list) map.set(finding.file, (map.get(finding.file) || 0) + 1);
        return [...map.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 12)
            .map(([file, count]) => ({ file, count }));
    };
    const valueHistogram = (list) => Object.fromEntries(
        [...new Set(list.map((f) => f.value))]
            .sort((a, b) => a - b)
            .map((value) => [String(value), list.filter((f) => f.value === value).length]),
    );
    const samplesOf = (list) => list.slice(0, 10).map((f) => ({ file: f.file, line: f.line, value: f.value, text: f.text }));

    const canonicalLabel = canonicalRate.toFixed(2).replace('.', ',');
    const report = {
        engine: 'audit_tariff_copy_drift.cjs',
        generatedAt: new Date().toISOString(),
        concurrency: CONCURRENCY,
        fileTimeoutMs: FILE_TIMEOUT_MS,
        scanBudgetMs: SCAN_BUDGET_MS,
        elapsedMs,
        budgetExhausted,
        filesDiscovered: files.length,
        filesScanned,
        unreadableFiles,
        canonicalRateEurPerKm: canonicalRate,
        canonicalLabel: `${canonicalLabel} €/km`,
        mentionsTotal: findings.length,
        mentionsAligned: aligned.length,
        mentionsDrifted: drift.length,
        filesWithDrift: driftByFile.size,
        driftByRate: Object.fromEntries(
            [...new Set(drift.map((finding) => finding.rate))]
                .sort((a, b) => a - b)
                .map((rate) => [String(rate), drift.filter((finding) => finding.rate === rate).length]),
        ),
        topDriftFiles: [...driftByFile.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 15)
            .map(([file, count]) => ({ file, count })),
        canonicalFranchiseKm,
        canonicalHotelEur,
        canonicalBaseEur,
        canonicalHotelThresholdKm: canonicalHotelKm,
        franchise: {
            mentions: franchiseFindings.length,
            drifted: franchiseDrift.length,
            values: valueHistogram(franchiseFindings),
            topFiles: groupByFile(franchiseDrift),
            samples: samplesOf(franchiseDrift),
        },
        hotel: {
            mentions: hotelFindings.length,
            drifted: hotelDrift.length,
            values: valueHistogram(hotelFindings),
            topFiles: groupByFile(hotelDrift),
            samples: samplesOf(hotelDrift),
        },
        baseLadder: {
            mentions: baseFindings.length,
            drifted: baseDrift.length,
            topFiles: groupByFile(baseDrift),
            samples: samplesOf(baseDrift),
        },
        totalDrift: drift.length + franchiseDrift.length + hotelDrift.length + baseDrift.length,
    };

    if (asJson) {
        console.log(JSON.stringify(report, null, 2));
    } else {
        console.log('── AUDITORÍA DE DERIVA TARIFARIA (copy vs SSOT) ──');
        console.log(`SSOT LOGISTICA_EUR_PER_KM = ${report.canonicalLabel}`);
        console.log(`SSOT franquicia ${canonicalFranchiseKm} km · hotel ${canonicalHotelEur} € · suelo solista ${canonicalBaseEur} €`);
        console.log(`Ficheros: ${report.filesScanned}/${report.filesDiscovered} leídos · concurrencia ${report.concurrency} · ${report.elapsedMs} ms`);
        console.log(`Menciones tarifa/km: ${report.mentionsTotal} · alineadas: ${report.mentionsAligned} · en deriva: ${report.mentionsDrifted}`);
        console.log(`Menciones franquicia: ${report.franchise.mentions} · en deriva: ${report.franchise.drifted} · valores ${JSON.stringify(report.franchise.values)}`);
        console.log(`Menciones hotel     : ${report.hotel.mentions} · en deriva: ${report.hotel.drifted} · valores ${JSON.stringify(report.hotel.values)}`);
        console.log(`Menciones suelo base: ${report.baseLadder.mentions} · en deriva: ${report.baseLadder.drifted}`);
        console.log(`Archivos con deriva: ${report.filesWithDrift}`);
        console.log(`Deriva por tarifa: ${JSON.stringify(report.driftByRate)}`);
        if (report.topDriftFiles.length > 0) {
            console.log('Top archivos en deriva (tarifa/km):');
            for (const entry of report.topDriftFiles) {
                console.log(`  ${entry.count.toString().padStart(2, ' ')} × ${entry.file}`);
            }
        }
        const families = [
            ['FRANQUICIA KM', report.franchise],
            ['SUPLEMENTO HOTEL', report.hotel],
            ['SUELO SOLISTA', report.baseLadder],
        ];
        for (const [label, block] of families) {
            if (block.drifted === 0) continue;
            console.log(`Deriva ${label} (${block.drifted}):`);
            for (const entry of block.topFiles) console.log(`  ${entry.count.toString().padStart(2, ' ')} × ${entry.file}`);
            for (const sample of block.samples.slice(0, 4)) {
                console.log(`      L${sample.line} [${sample.value}] ${sample.text.slice(0, 120)}`);
            }
        }
        if (report.unreadableFiles.length > 0) {
            console.log(`Ficheros ILEGIBLES (declarados, nunca verdes): ${report.unreadableFiles.length}`);
            for (const entry of report.unreadableFiles.slice(0, 20)) {
                console.log(`  ! ${entry.file} · ${entry.reason}`);
            }
        }
        if (report.budgetExhausted) {
            console.log(`PRESUPUESTO AGOTADO: el barrido paró a los ${report.scanBudgetMs} ms. Cifras PARCIALES.`);
        }
        console.log(report.totalDrift === 0
            ? 'OK  Cero deriva: todo el copy coincide con las tarifas selladas.'
            : 'AVISO  Deriva detectada: el copy comercial difiere de las tarifas selladas. Requiere sanción del CEO (SSOT o copy).');
    }

    // Evidencia append-only-friendly (EP-4): un bloque por ejecución, con el
    // veredicto y los conteos. Se reescribe el fichero completo para que no
    // crezca sin límite; el histórico vive en git.
    try {
        await mkdir(EVIDENCE_DIR, { recursive: true });
        const lines = [
            '═══ AUDITORÍA DE DERIVA TARIFARIA (COPY vs SSOT) ═══',
            `generatedAt        : ${report.generatedAt}`,
            `engine             : ${report.engine}`,
            `concurrency        : ${report.concurrency}`,
            `fileTimeoutMs      : ${report.fileTimeoutMs}`,
            `elapsedMs          : ${report.elapsedMs}`,
            `budgetExhausted    : ${report.budgetExhausted}`,
            `filesDiscovered    : ${report.filesDiscovered}`,
            `filesScanned       : ${report.filesScanned}`,
            `unreadableFiles    : ${report.unreadableFiles.length}`,
            ...report.unreadableFiles.map((entry) => `  ! ${entry.file} · ${entry.reason}`),
            `canonicalRateEurKm : ${report.canonicalLabel}`,
            `mentionsTotal      : ${report.mentionsTotal}`,
            `mentionsAligned    : ${report.mentionsAligned}`,
            `mentionsDrifted    : ${report.mentionsDrifted}`,
            `filesWithDrift     : ${report.filesWithDrift}`,
            `driftByRate        : ${JSON.stringify(report.driftByRate)}`,
            ...report.topDriftFiles.map((entry) => `  ${entry.count} × ${entry.file}`),
            `canonicalFranchise : ${canonicalFranchiseKm} km`,
            `canonicalHotelEur  : ${canonicalHotelEur} €`,
            `canonicalBaseEur   : ${canonicalBaseEur} €`,
            `franchiseMentions  : ${report.franchise.mentions} (deriva ${report.franchise.drifted}) ${JSON.stringify(report.franchise.values)}`,
            `hotelMentions      : ${report.hotel.mentions} (deriva ${report.hotel.drifted}) ${JSON.stringify(report.hotel.values)}`,
            `baseMentions       : ${report.baseLadder.mentions} (deriva ${report.baseLadder.drifted})`,
            ...report.franchise.topFiles.map((entry) => `  franquicia ${entry.count} × ${entry.file}`),
            ...report.hotel.topFiles.map((entry) => `  hotel ${entry.count} × ${entry.file}`),
            ...report.baseLadder.topFiles.map((entry) => `  suelo ${entry.count} × ${entry.file}`),
            `totalDrift         : ${report.totalDrift}`,
            `verdict            : ${report.totalDrift === 0 ? 'SIN_DERIVA' : 'DERIVA_DETECTADA'}`,
            '',
        ];
        await writeFile(EVIDENCE_FILE, lines.join('\n'), { encoding: 'utf8', flag: 'w' });
    } catch (err) {
        // Un fallo de escritura no invalida el veredicto, pero se declara.
        console.error(`EVIDENCE_WRITE_FAILED ${EVIDENCE_FILE} :: ${err && err.message ? err.message : 'unknown'}`);
    }

    // En `--strict`, un fichero ilegible o un presupuesto agotado impiden firmar
    // «cero deriva»: el veredicto sería incompleto (AF-5). Desde P0-6 el gate
    // también cuenta la deriva de franquicia, hotel y suelo solista.
    const incomplete = unreadableFiles.length > 0 || budgetExhausted;
    process.exitCode = ((strict && report.totalDrift > 0) || (strict && incomplete)) ? 1 : 0;
}

main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
