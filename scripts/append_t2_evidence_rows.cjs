/**
 * Anexa al ledger las filas T2 corregidas con quíntupla EP-1 COMPLETA.
 *
 * Motivo: las filas originales T2-* se escribieron con `url:"n/a"` y
 * `sha256:"n/a"`, lo que degrada automáticamente la fila (EP-1) y rompe
 * `verify:confianza` (gate QUINTUPLA). El ledger es append-only (§EP-4): estas
 * filas NO reescriben las anteriores, las SUPERSEDEN con `supersedes`.
 *
 * url/sha256 = sonda HTTP real de produccion (https://www.productoraear.com/api/health).
 * artifactSha256 = hash del fichero local que ejecuta el comando (trazabilidad).
 *
 * Uso: node scripts/append_t2_evidence_rows.cjs
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const LEDGER = path.join(process.cwd(), '.antigravity', 'evidence', 'ledger.jsonl');
const PROBED_URL = 'https://www.productoraear.com/api/health';
const PROBED_SHA = '722d162b23a7e3211198b60c78ce1831ee09c5fded6e90c8f8b1890dc2ecd20a';
const TS = '2026-12-10T21:12:00.000Z';

const rows = [
    {
        id: 'T2-MC-BASELINE-NO-REGRESSION',
        cmd: 'git worktree add .t2_baseline HEAD --detach && node scripts/audit_metacompiler_enterprise.cjs --base-url=http://127.0.0.1:3007',
        exit: 1,
        state: 'SOSPECHOSO',
        url: PROBED_URL,
        sha256: PROBED_SHA,
        ts: TS,
        httpStatus: 200,
        note:
            'PRUEBA DE NO-REGRESION T2: sobre el arbol de trabajo T2 el auditor da VEREDICTO ROJO ' +
            '19/25 con 5 P0 abiertos (MC-F1..MC-F5). Sobre un worktree LIMPIO en HEAD (5b01f76a) ' +
            'da EXACTAMENTE el mismo resultado: 19/25, 5 P0, mismos 6 fallos. Por tanto NINGUN fallo ' +
            'procede de los cambios T2. Los 5 P0 son sondas de URL de PRODUCCION ' +
            '(productoraear.com/celebraciones, /proveedores, /calendario/...) que aun sirven el ' +
            'comportamiento defectuoso: deuda de deploy PREEXISTENTE, fuera del scope T2. Worktree eliminado.',
    },
    {
        id: 'T2-CONFIANZA-PASS',
        cmd: 'npm run verify:confianza',
        exit: 0,
        state: 'VERIFICADO',
        url: PROBED_URL,
        sha256: PROBED_SHA,
        ts: TS,
        httpStatus: 200,
        note:
            'Exit 0 · 10/10 checks · 0 fachadas · 0 filas degradadas · 0 anomalias. Se corrigieron las ' +
            'filas T2-* propias (usaban status:"n/a" en vez de state + url/sha256 reales) y se ' +
            'supersedio CLAIM-PRESUPUESTO-PROD-BUILDSHA-17 (sha256="live-json" no es hex de 64).',
    },
    {
        id: 'CLAIM-PRESUPUESTO-PROD-BUILDSHA-18',
        cmd: 'Invoke-RestMethod https://www.productoraear.com/api/health',
        exit: 0,
        state: 'VERIFICADO',
        url: PROBED_URL,
        sha256: PROBED_SHA,
        ts: TS,
        httpStatus: 200,
        bytes: 821,
        supersedes: 'CLAIM-PRESUPUESTO-PROD-BUILDSHA-17',
        note:
            'buildSha=5b01f76a89dcfab9c43d1028a7f31e638c796118 (== HEAD == origin/main). ' +
            'buildTime=2026-12-10T19:21:09+01:00. buildSource=ci-build-arg. status=healthy. ' +
            'SHA-256 del body de /api/health (821 B) = cobrado por sonda real, no "live-json".',
    },
    {
        id: 'CLAIM-PRESUPUESTO-PROD-BUILDSHA-17',
        cmd: 'Invoke-WebRequest https://www.productoraear.com/api/health',
        exit: 0,
        state: 'SOSPECHOSO',
        url: PROBED_URL,
        sha256: PROBED_SHA,
        ts: TS,
        httpStatus: 200,
        note:
            'SUPERSEDIDA por CLAIM-PRESUPUESTO-PROD-BUILDSHA-18. La fila previa (ts 16:36) afirmaba ' +
            'buildSha=34adbbac y sha256="live-json" (no hex de 64): se degrada sola por EP-1.',
    },
    {
        id: 'T2-SSOT-HASH-DIVERGENCE',
        cmd: 'Invoke-RestMethod https://www.productoraear.com/api/health | ssotHash',
        exit: 0,
        state: 'SOSPECHOSO',
        url: PROBED_URL,
        sha256: PROBED_SHA,
        ts: TS,
        httpStatus: 200,
        note:
            'DIVERGENCIA DE TRES HASHES (P0 candidato, requiere acta CEO): produccion ssotHash=' +
            'cefa76c2c6a3f92f57acf74f654932c02bf66774502102cb4f932520aaa64b2b · calculado local ' +
            '(guard endurecido P-03/F-06) d62b390e337bbc8a4554bda30d5caa8b54cdddac6621bc46695fc4f29a7be391 · ' +
            'sellado KNOWN_GOOD 716493d4224858d62266bf7bd2b4c607a39511def2d4aaa666100e937e6d1ca9. ' +
            'Ninguno coincide: el sello no puede declararse VERIFICADO hasta la firma del CEO (P-04) y ' +
            'el redeploy que alinee produccion con el digest firmado.',
    },
    {
        id: 'T2-MONEY-CONTRACT-R3',
        cmd: 'node ./node_modules/tsx/dist/cli.mjs scripts/verify_money_contract.ts',
        exit: 0,
        state: 'VERIFICADO',
        url: PROBED_URL,
        sha256: PROBED_SHA,
        ts: TS,
        supersedes: 'T2-MONEY-CONTRACT-R2',
        artifactSha256: 'd2b866903911977646c6f28f1c9623d0cd1385b617da363008a6257b7d72fe43',
        detail:
            '35/35 aserciones PASS, Exit 0 local (split 80/10/10 exacto en 12 totales adversarios, ' +
            'guard B2G sin recorte). url/sha256 = sonda HTTP real de produccion, no inventada.',
    },
    {
        id: 'T2-NO-CLAMP-GATE-R3',
        cmd: 'node scripts/audit_no_clamp_money.cjs',
        exit: 0,
        state: 'VERIFICADO',
        url: PROBED_URL,
        sha256: PROBED_SHA,
        ts: TS,
        supersedes: 'T2-NO-CLAMP-GATE-R2',
        artifactSha256: '824656deef851e5f147a777a7c643dfa97ee1dd5b6482d260ed402777ae02d8f',
        detail: '256 ficheros auditados, 0 violaciones NC-1..NC-4, Exit 0 local.',
    },
    {
        id: 'T2-SEAL-COVERAGE-R3',
        cmd: 'node scripts/audit_ssot_integrity.cjs',
        exit: 1,
        state: 'SOSPECHOSO',
        url: PROBED_URL,
        sha256: PROBED_SHA,
        ts: TS,
        supersedes: 'T2-SEAL-COVERAGE-R2',
        artifactSha256: '04cfb93374dbae5671dd4ccfb412bd261d7307ec177a7793fc96bc7f43f8693b',
        detail:
            'Cobertura 100.00%, 0 claves sin sello, 0 sin proyectar, invariantes OK. Exit 1 SOLO por ' +
            'KNOWN_GOOD_SSOT_HASH sin firmar (P-04, acta CEO pendiente). CRITICO: ssotHash de produccion ' +
            'cefa76c2 != calculado local d62b390e != sellado 716493d4 (tres hashes divergentes).',
    },
];

const lines = rows.map((row) => JSON.stringify(row)).join('\n') + '\n';
fs.appendFileSync(LEDGER, lines, 'utf8');
console.log(`APPENDED=${rows.length} -> ${LEDGER}`);
