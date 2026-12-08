'use server';

import {
  matchBlackBoxPack,
  type BlackBoxInput,
  type BlackBoxPackResult,
} from '@/lib/presupuesto/blackbox-matcher';

export async function computeBlackBoxPackAction(
  input: BlackBoxInput,
): Promise<BlackBoxPackResult> {
  return matchBlackBoxPack(input);
}
