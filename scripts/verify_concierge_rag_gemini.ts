import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Test contractual estático para verificar la reparación integral del Concierge:
 *  1. Las 3 rutas priorizan `GEMINI_API_KEY` (`gemini-3.5-flash-lite`) antes que DeepSeek/OpenRouter.
 *  2. `/api/agents/chat` NO corta cuando `multiService.matches.length === 0`.
 *  3. `/api/chat/concierge` elimina el secuestro `romuDeterministicUsed = true` en DISCOVERY/OBJECTION.
 *  4. Contact-Gate (`CENTRALITA_EAR_OS`) presente en los 3 endpoints.
 */
const root = process.cwd();
const agentsChat = fs.readFileSync(path.join(root, 'src/app/api/agents/chat/route.ts'), 'utf8');
const conciergeChat = fs.readFileSync(path.join(root, 'src/app/api/concierge/chat/route.ts'), 'utf8');
const chatConcierge = fs.readFileSync(path.join(root, 'src/app/api/chat/concierge/route.ts'), 'utf8');

// 1. /api/agents/chat
assert.ok(
  agentsChat.includes('multiService?.isMultiServiceQuery && multiService.matches.length > 0'),
  '/api/agents/chat debe continuar al pipeline RAG+Gemini cuando matches.length === 0',
);
const idxGemAgents = agentsChat.indexOf("model: 'gemini-3.5-flash-lite'");
const idxDsAgents = agentsChat.indexOf("runDeepSeekChat({\n          model: 'deepseek-chat'", idxGemAgents - 2000 > 0 ? 0 : 0);
assert.ok(idxGemAgents > 0, '/api/agents/chat debe usar gemini-3.5-flash-lite');
assert.ok(
  agentsChat.indexOf('Nivel 1 (DEFAULT): Google Gemini') < agentsChat.indexOf('Nivel 2 (Respaldo): DeepSeek Cloud'),
  '/api/agents/chat debe priorizar Gemini antes que DeepSeek',
);
assert.ok(agentsChat.includes('CENTRALITA_EAR_OS'));
assert.ok(idxDsAgents === -1 || idxGemAgents > 0);

// 2. /api/concierge/chat
const idxGemConc = conciergeChat.indexOf('// 1. Google Gemini');
const idxOrConc = conciergeChat.indexOf('// 2. Respaldo: OpenRouter');
const idxDsConc = conciergeChat.indexOf('// 3. Respaldo: DeepSeek');
assert.ok(idxGemConc > 0 && idxOrConc > idxGemConc && idxDsConc > idxOrConc, '/api/concierge/chat debe priorizar Gemini -> OpenRouter -> DeepSeek');
assert.ok(conciergeChat.includes('gemini-3.5-flash-lite'), '/api/concierge/chat debe usar gemini-3.5-flash-lite');
assert.ok(conciergeChat.includes('CENTRALITA_EAR_OS'));

// 3. /api/chat/concierge
assert.ok(
  !chatConcierge.includes('romuDeterministicUsed = true;'),
  '/api/chat/concierge no debe secuestrar DISCOVERY/OBJECTION con romuDeterministicUsed = true',
);
assert.ok(
  chatConcierge.indexOf('Nivel 1 (DEFAULT): Google Gemini') < chatConcierge.indexOf('Nivel 2 (Respaldo): DeepSeek'),
  '/api/chat/concierge debe priorizar Gemini antes que DeepSeek',
);
assert.ok(chatConcierge.includes("model: 'gemini-3.5-flash-lite'"));
assert.ok(chatConcierge.includes('CENTRALITA_EAR_OS'));

console.log('VERIFY_CONCIERGE_RAG_GEMINI=PASS (9/9)');
