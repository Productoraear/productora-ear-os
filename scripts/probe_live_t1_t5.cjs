#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * SONDA EXTERNA DE SOLO LECTURA / NEGATIVA — cierre T1..T5 en produccion.
 * No muta nada: solo emite peticiones no autorizadas y compara con el
 * contrato que declara el codigo en eb7e3dc5.
 */
'use strict';

const BASE = 'https://www.productoraear.com';
const TIMEOUT_MS = 20_000;

async function probe(name, path, method, headers, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { 'user-agent': 'EAR-Probe/1.0', ...headers },
      body: body === null ? undefined : body,
      signal: controller.signal,
      redirect: 'manual',
    });
    const text = await res.text();
    console.log(`${name}`);
    console.log(`  STATUS=${res.status}`);
    console.log(`  BODY=${text.replace(/\s+/g, ' ').slice(0, 300)}`);
    return { name, status: res.status, body: text };
  } catch (error) {
    console.log(`${name}`);
    console.log(`  ERROR=${error.message}`);
    return { name, status: 0, body: error.message };
  } finally {
    clearTimeout(timer);
  }
}

(async () => {
  const json = { 'content-type': 'application/json' };
  const forged = {
    cookie:
      '__session=eyJhbGciOiJub25lIn0.eyJ1aWQiOiJmYWtlIn0.forged; ear_role=sovereign_admin_master; ear_admin_token=1',
  };

  const results = [];
  results.push(await probe('P1 /api/mcp GET anonimo', '/api/mcp', 'GET', {}, null));
  results.push(await probe('P2 /api/mcp GET cookie forjada', '/api/mcp', 'GET', forged, null));
  results.push(
    await probe('P3 /api/mcp POST anonimo', '/api/mcp', 'POST', json, '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'),
  );
  results.push(await probe('P4 /api/admin/cockpit anonimo', '/api/admin/cockpit', 'GET', {}, null));
  results.push(await probe('P5 /api/admin/treasury anonimo', '/api/admin/treasury', 'GET', {}, null));
  results.push(await probe('P6 /api/admin/session anonimo', '/api/admin/session', 'GET', {}, null));
  results.push(
    await probe('P7 /api/admin/cockpit cookie forjada', '/api/admin/cockpit', 'GET', forged, null),
  );
  results.push(
    await probe(
      'P8 B2G ceiling 99999',
      '/api/b2g/generate-offer',
      'POST',
      json,
      JSON.stringify({ expediente_id: 'PROBE-CEILING-001', amount: 99999 }),
    ),
  );
  results.push(
    await probe(
      'P9 B2G ceiling 14251',
      '/api/b2g/generate-offer',
      'POST',
      json,
      JSON.stringify({ expediente_id: 'PROBE-CEILING-002', amount: 14251 }),
    ),
  );
  results.push(
    await probe(
      'P10 B2G ceiling 14250 (limite exacto)',
      '/api/b2g/generate-offer',
      'POST',
      json,
      JSON.stringify({ expediente_id: 'PROBE-CEILING-003', amount: 14250 }),
    ),
  );
  results.push(await probe('P11 home /', '/', 'GET', {}, null));

  console.log('\n--- RESUMEN ---');
  for (const r of results) console.log(`${String(r.status).padStart(4)}  ${r.name}`);
})();
