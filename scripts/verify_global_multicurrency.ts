#!/usr/bin/env node
/**
 * S-04: Reparto 80/10/10 en EUR, USD, MXN y COP; 1.000 iteraciones con discrepancia = 0 céntimos
 */

import type { GlobalCurrency } from '../src/lib/constants/global-ssot';

async function main(): Promise<void> {
  await import('tsx/esm');
  const { splitGlobalSovereignCents } = await import('../src/lib/constants/global-ssot');

  const CURRENCIES: readonly GlobalCurrency[] = ['EUR', 'USD', 'MXN', 'COP'];
  const TOTAL_ITERATIONS = 1000;

  let discrepancies = 0;

  for (let i = 1; i <= TOTAL_ITERATIONS; i += 1) {
    const currency = CURRENCIES[i % CURRENCIES.length];
    const amountCents = 10000 + i * 137 + (i % 7);
    const split = splitGlobalSovereignCents(amountCents, currency);
    const sum = split.artistaCents + split.earOsCents + split.vimumeCents;
    const residuo = split.totalCents - sum;

    if (residuo !== 0 || sum !== amountCents) {
      discrepancies += 1;
      console.error(
        `[FAIL] Iteración ${i} (${currency}): total=${amountCents} sum=${sum} residuo=${residuo}`,
      );
    }
  }

  if (discrepancies > 0) {
    console.error(`[FAIL] Discrepancias detectadas: ${discrepancies}`);
    process.exit(1);
  }

  console.log(
    '[PASS] 1.000/1.000 iteraciones multidivisa (EUR, USD, MXN, COP) verificadas con residuo = 0 céntimos.',
  );
  console.log('HARE_NIEMEYER=EXACT');
}

void main();
