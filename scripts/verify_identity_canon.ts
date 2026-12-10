/**
 * ════════════════════════════════════════════════════════════════════════════
 * VERIFY_IDENTITY_CANON.TS — COMPUERTA P-08 (T3 · F-12 / F-13)
 * ════════════════════════════════════════════════════════════════════════════
 * Prueba BINARIA de que no vuelve a existir una segunda identidad operativa.
 *
 * QUÉ COMPRUEBA:
 *   A1  `EZKERTZA_BERRIA_IDENTITY` declara la identidad canónica
 *       (`restaurante-ezkertza-berria` / `Restaurante Ezkertza Berria`).
 *   A2  Coherencia `id === slug` (P-08: un proveedor = una URL de checkout).
 *   A3  `slug` es kebab-case y `commercialName` empieza por marca comercial.
 *   A4  `EZKERTZA_BERRIA_ENTITY` DERIVA su identidad del bloque canónico: no la
 *       reescribe (id/slug/commercialName/legalName idénticos).
 *   A5  `OTZARRETA_ENTITY` es el MISMO objeto (adaptador, no ficha paralela).
 *   A6  El adaptador está marcado `@deprecated` con fecha de retirada.
 *   A7  Ningún módulo de producción declara `id: 'restaurante-otzarreta'`.
 *   A8  El directorio admin no mezcla marcas (`Banquete Otzarreta` prohibido).
 *   A9  Todos los menús de gala tienen nombre e importe coherente (>= 0).
 *
 * SALIDA: Exit 0 = PASS · Exit 1 = FAIL.
 * Uso:    npm run verify:identity-canon
 * ════════════════════════════════════════════════════════════════════════════
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import {
    EZKERTZA_BERRIA_ENTITY,
    EZKERTZA_BERRIA_IDENTITY,
    EZKERTZA_BERRIA_WEDDING_MENUS,
} from '../src/lib/constants/ezkertza-berria-entity';
import { OTZARRETA_ENTITY } from '../src/lib/constants/otzarreta-entity';

const EXPECTED_ID = 'restaurante-ezkertza-berria';
const EXPECTED_COMMERCIAL_NAME = 'Restaurante Ezkertza Berria';
const ADAPTER_RETIREMENT = '2027-03-31';

let checks = 0;
let failures = 0;

function ok(label: string, condition: boolean, detail = ''): void {
    checks += 1;
    if (condition) {
        console.log(`  PASS ${label}`);
    } else {
        failures += 1;
        console.log(`  FAIL ${label}${detail ? ` -> ${detail}` : ''}`);
    }
}

const ROOT = process.cwd();

/* ── A1 · identidad canónica declarada ─────────────────────────────────────── */
console.log('=== A1 · F-12 identidad canónica única ===');
ok(`id = ${EXPECTED_ID}`, EZKERTZA_BERRIA_IDENTITY.id === EXPECTED_ID, EZKERTZA_BERRIA_IDENTITY.id);
ok(
    `commercialName = ${EXPECTED_COMMERCIAL_NAME}`,
    EZKERTZA_BERRIA_IDENTITY.commercialName === EXPECTED_COMMERCIAL_NAME,
    EZKERTZA_BERRIA_IDENTITY.commercialName,
);

/* ── A2 · coherencia id/slug ───────────────────────────────────────────────── */
console.log('\n=== A2 · P-08 coherencia id === slug ===');
ok('slug === id', EZKERTZA_BERRIA_IDENTITY.slug === EZKERTZA_BERRIA_IDENTITY.id, EZKERTZA_BERRIA_IDENTITY.slug);

/* ── A3 · forma de slug y nombre comercial ─────────────────────────────────── */
console.log('\n=== A3 · P-08 forma de slug y nombre comercial ===');
ok(
    'slug es kebab-case [a-z0-9-]',
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(EZKERTZA_BERRIA_IDENTITY.slug),
    EZKERTZA_BERRIA_IDENTITY.slug,
);
ok(
    'commercialName conserva la marca "Ezkertza Berria"',
    EZKERTZA_BERRIA_IDENTITY.commercialName.includes('Ezkertza Berria'),
    EZKERTZA_BERRIA_IDENTITY.commercialName,
);
ok(
    'commercialName NO contiene "Otzarreta"',
    !/otzarreta/i.test(EZKERTZA_BERRIA_IDENTITY.commercialName),
    EZKERTZA_BERRIA_IDENTITY.commercialName,
);

/* ── A4 · la ficha deriva la identidad ─────────────────────────────────────── */
console.log('\n=== A4 · F-12 la ficha DERIVA la identidad ===');
ok('ENTITY.id === IDENTITY.id', EZKERTZA_BERRIA_ENTITY.id === EZKERTZA_BERRIA_IDENTITY.id);
ok('ENTITY.slug === IDENTITY.slug', EZKERTZA_BERRIA_ENTITY.slug === EZKERTZA_BERRIA_IDENTITY.slug);
ok(
    'ENTITY.commercialName === IDENTITY.commercialName',
    EZKERTZA_BERRIA_ENTITY.commercialName === EZKERTZA_BERRIA_IDENTITY.commercialName,
);
ok(
    'ENTITY.legalName === IDENTITY.legalName',
    EZKERTZA_BERRIA_ENTITY.legalName === EZKERTZA_BERRIA_IDENTITY.legalName,
);

/* ── A5 · el adaptador es una referencia, no una ficha ─────────────────────── */
console.log('\n=== A5 · F-12 el adaptador NO duplica la ficha ===');
ok('OTZARRETA_ENTITY === EZKERTZA_BERRIA_ENTITY (misma referencia)', OTZARRETA_ENTITY === EZKERTZA_BERRIA_ENTITY);

/* ── A6 · el adaptador declara su retirada ─────────────────────────────────── */
console.log('\n=== A6 · F-12 el adaptador declara @deprecated y fecha ===');
const adapterSource = readFileSync(
    path.join(ROOT, 'src', 'lib', 'constants', 'otzarreta-entity.ts'),
    'utf8',
);
ok('el adaptador está marcado @deprecated', adapterSource.includes('@deprecated'));
ok(
    `el adaptador declara la fecha de retirada ${ADAPTER_RETIREMENT}`,
    adapterSource.includes(ADAPTER_RETIREMENT),
    'falta la fecha en la cabecera JSDoc',
);
ok(
    'el adaptador NO declara id/slug propios',
    !/^\s*(readonly\s+)?(id|slug)\s*:\s*'restaurante-otzarreta'/m.test(adapterSource),
);

/* ── A7 · nadie reintroduce el id histórico ────────────────────────────────── */
console.log('\n=== A7 · F-12 ningún módulo de producción usa el id histórico ===');
const SKIP_DIRS = new Set(['node_modules', '.next', '.git', '.antigravity', 'dist', 'build', 'coverage']);

function walk(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir)) {
        if (SKIP_DIRS.has(entry)) continue;
        const absolute = path.join(dir, entry);
        if (statSync(absolute).isDirectory()) {
            walk(absolute, out);
        } else if (/\.(ts|tsx)$/.test(entry)) {
            out.push(absolute);
        }
    }
    return out;
}

const LEGACY_ID = /(id|slug)\s*:\s*['"]restaurante-otzarreta['"]/;
const offenders: string[] = [];
for (const absolute of walk(path.join(ROOT, 'src'))) {
    const relative = path.relative(ROOT, absolute).split(path.sep).join('/');
    if (relative.includes('/constants/otzarreta-entity.ts')) continue;
    if (LEGACY_ID.test(readFileSync(absolute, 'utf8'))) offenders.push(relative);
}
ok(
    `0 módulos declaran id/slug 'restaurante-otzarreta' (recibido ${offenders.length})`,
    offenders.length === 0,
    offenders.join(', '),
);

/* ── A8 · el directorio admin no mezcla marcas ─────────────────────────────── */
console.log('\n=== A8 · F-13 el directorio admin no mezcla marcas ===');
const directorioPath = path.join(ROOT, 'src', 'app', '(admin)', 'admin', 'directorio', 'page.tsx');
const directorioSource = readFileSync(directorioPath, 'utf8');
ok(
    "no aparece la marca cruzada 'Banquete Otzarreta'",
    !/Banquete Otzarreta/i.test(directorioSource),
);
ok(
    "no aparece 'Restaurante Otzarreta' como nombre comercial",
    !/clientName:\s*['"]Eduardo Martínez \/ Restaurante Otzarreta['"]/.test(directorioSource),
);
ok(
    'importa la ficha canónica, no el adaptador',
    directorioSource.includes("@/lib/constants/ezkertza-berria-entity") &&
        !directorioSource.includes("@/lib/constants/otzarreta-entity"),
);

/* ── A9 · coherencia del catálogo de gala ─────────────────────────────────── */
console.log('\n=== A9 · F-13 catálogo de gala coherente ===');
ok(
    `la carta declara ${EZKERTZA_BERRIA_WEDDING_MENUS.length} menús`,
    EZKERTZA_BERRIA_WEDDING_MENUS.length === 4,
    String(EZKERTZA_BERRIA_WEDDING_MENUS.length),
);
ok(
    'todos los menús tienen nombre no vacío',
    EZKERTZA_BERRIA_WEDDING_MENUS.every((menu) => menu.name.trim().length > 0),
);
ok(
    'todos los importes publicados son > 0 (o null declarado)',
    EZKERTZA_BERRIA_WEDDING_MENUS.every((menu) => menu.priceEur === null || menu.priceEur > 0),
);
ok(
    'el suelo de gala se DERIVA del primer menú',
    EZKERTZA_BERRIA_ENTITY.weddingPriceFromEur === EZKERTZA_BERRIA_WEDDING_MENUS[0]?.priceEur,
    String(EZKERTZA_BERRIA_ENTITY.weddingPriceFromEur),
);

console.log('\n-------------------------------------------------------------------');
console.log(`Aserciones: ${checks} - Fallos: ${failures}`);
console.log(failures === 0 ? 'VEREDICTO: PASS' : 'VEREDICTO: FAIL');
console.log('-------------------------------------------------------------------');
process.exit(failures === 0 ? 0 : 1);

ok(`el adaptador declara la fecha de retirada ${ADAPTER_RETIREMENT}`, adapterSource.includes(ADAPTER_RETIREMENT));
ok(
    'el adaptador NO declara id/slug propios',
    !/^\s*(readonly\s+)?(id|slug):\s*'restaurante-otzarreta'/m.test(adapterSource),
);
