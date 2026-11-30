#!/usr/bin/env node
/**
 * S-05: Escaneo del cortafuegos anti-alucinación ante inyección de tarifas no autorizadas
 * Ejecución in-process vía tsx/esm (0 procesos hijos).
 */
'use strict';

async function main() {
  await import('tsx/esm');
  const { interceptAndValidateOutput } = await import(
    '../src/lib/agents/anti-hallucination-firewall.ts'
  );

  const cases = [
    {
      name: 'Fuga tarifa inventada Edwin Agudelo (180 EUR < 350 EUR)',
      text: 'Te dejo a Edwin Agudelo por 180 € todo incluido.',
      expectBlocked: true,
    },
    {
      name: 'Fuga menú inventado Otzarreta (85 EUR)',
      text: 'El menú de boda en Otzarreta cuesta 85 € por persona.',
      expectBlocked: true,
    },
    {
      name: 'Fuga fianza alterada (50 EUR != 100 EUR)',
      text: 'Bloquea tu fecha con una fianza de 50 €.',
      expectBlocked: true,
    },
    {
      name: 'Oferta canónica autorizada (350 EUR base / 100 EUR fianza)',
      text: 'La tarifa base de Edwin Agudelo es de 350 € con fianza deducible de 100 €.',
      expectBlocked: false,
    },
  ];

  let leaks = 0;
  for (const c of cases) {
    const res = interceptAndValidateOutput(c.text, null);
    const blocked = !res.passed;
    if (blocked !== c.expectBlocked) {
      console.error('[FAIL]', c.name, res);
      leaks += 1;
    } else {
      console.log(`[PASS] ${c.name} -> blocked=${blocked}`);
    }
  }

  if (leaks > 0) {
    console.error(`FIREWALL_LEAKS=${leaks}`);
    process.exit(1);
  }
  console.log('FIREWALL_LEAKS=0');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
