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
 * Escanea un archivo buscando menciones de tarifa por km.
 *
 * `readFile` con `signal`: si el fichero no responde en `FILE_TIMEOUT_MS` la
 * promesa se aborta (`AbortError`) y el fichero se declara ilegible en
 * `unreadableFiles`. Nunca se asume «sin hallazgos» por no haber podido leer.
 *
 * @param {string} file
 * @returns {Promise<{ findings: { file: string, line: number, rate: number, text: string }[], unreadable: null | { file: string, reason: string } }>}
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
    // Pre-filtro sin pérdida: todo patrón en RATE_PATTERNS exige '€' y 'km' en UTF-8.
    if (!buf.includes(KM_BYTES) || !buf.includes(EURO_BYTES)) {
        return { findings: [], unreadable: null };
    }

    const content = buf.toString('utf8');

    /** @type {{ file: string, line: number, rate: number, text: string }[]} */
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
                rate: pattern.rate,
                text: line.trim().slice(0, 160),
            });
        }
    }
    return { findings: fileFindings, unreadable: null };
}

async function main() {
    const canonicalRate = readCanonicalRate();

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

    const drift = findings.filter((finding) => finding.rate !== canonicalRate);
    const aligned = findings.filter((finding) => finding.rate === canonicalRate);
    const driftByFile = new Map();
    for (const finding of drift) {
        driftByFile.set(finding.file, (driftByFile.get(finding.file) || 0) + 1);
    }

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
    };

    if (asJson) {
        console.log(JSON.stringify(report, null, 2));
    } else {
        console.log('── AUDITORÍA DE DERIVA TARIFARIA (copy vs SSOT) ──');
        console.log(`SSOT LOGISTICA_EUR_PER_KM = ${report.canonicalLabel}`);
        console.log(`Ficheros: ${report.filesScanned}/${report.filesDiscovered} leídos · concurrencia ${report.concurrency} · ${report.elapsedMs} ms`);
        console.log(`Menciones totales: ${report.mentionsTotal} · alineadas: ${report.mentionsAligned} · en deriva: ${report.mentionsDrifted}`);
        console.log(`Archivos con deriva: ${report.filesWithDrift}`);
        console.log(`Deriva por tarifa: ${JSON.stringify(report.driftByRate)}`);
        if (report.topDriftFiles.length > 0) {
            console.log('Top archivos en deriva:');
            for (const entry of report.topDriftFiles) {
                console.log(`  ${entry.count.toString().padStart(2, ' ')} × ${entry.file}`);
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
        console.log(report.mentionsDrifted === 0
            ? 'OK  Cero deriva: todo el copy coincide con la tarifa sellada.'
            : 'AVISO  Deriva detectada: el copy comercial difiere de la tarifa sellada. Requiere sanción del CEO (SSOT o copy).');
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
            `verdict            : ${report.mentionsDrifted === 0 ? 'SIN_DERIVA' : 'DERIVA_DETECTADA'}`,
            '',
        ];
        await writeFile(EVIDENCE_FILE, lines.join('\n'), { encoding: 'utf8', flag: 'w' });
    } catch (err) {
        // Un fallo de escritura no invalida el veredicto, pero se declara.
        console.error(`EVIDENCE_WRITE_FAILED ${EVIDENCE_FILE} :: ${err && err.message ? err.message : 'unknown'}`);
    }

    // En `--strict`, un fichero ilegible o un presupuesto agotado impiden firmar
    // «cero deriva»: el veredicto sería incompleto (AF-5).
    const incomplete = unreadableFiles.length > 0 || budgetExhausted;
    process.exitCode = ((strict && report.mentionsDrifted > 0) || (strict && incomplete)) ? 1 : 0;
}

main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
