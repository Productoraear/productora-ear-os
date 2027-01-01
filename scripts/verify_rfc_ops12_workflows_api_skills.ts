import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath, override: true });

import { prisma } from '@/lib/prisma';
import { CrossTenantError } from '@/modules/rental-erp/tenant-context';
import {
  API_SCOPES_63,
  MCP_TOOLS_177,
  REST_V1_OPERATIONS_177,
  WORKFLOW_TEMPLATES_68,
  WORKFLOW_TRIGGER_TYPES,
} from '@/modules/rental-erp/catalogs-v1';
import {
  WorkflowsApiDomainError,
  applyAiProposal,
  buildProblemJson,
  checkOrStoreIdempotency,
  checkSlidingRateLimit,
  createCustomAiSkill,
  createDocumentTemplate,
  createRentalApiKey,
  executeWorkflowRun,
  getRentalAnalyticsOverview,
  instantiateWorkflowTemplate,
  listAiSkillsAndProposals,
  listDocumentTemplatesAndIntegrations,
  listWorkflowsOverview,
  revokeApiKey,
  runAiSkill,
  upsertIntegrationConnection,
  verifyApiKeyBearer,
} from '@/modules/rental-erp/workflows-api-skills-service';

async function run(): Promise<void> {
  // 1. Catálogos exactos Nivel 5
  assert.equal(WORKFLOW_TRIGGER_TYPES.length, 7);
  assert.equal(WORKFLOW_TEMPLATES_68.length, 68);
  assert.equal(API_SCOPES_63.length, 63);
  assert.equal(REST_V1_OPERATIONS_177.length, 177);
  assert.equal(MCP_TOOLS_177.length, 177);

  const prob = buildProblemJson(429, 'Too Many Requests', 'Excedido', 'req-1');
  assert.equal(prob.status, 429);
  const rl1 = checkSlidingRateLimit('test-ops12-rl', 2, 1000);
  const rl2 = checkSlidingRateLimit('test-ops12-rl', 2, 1100);
  const rl3 = checkSlidingRateLimit('test-ops12-rl', 2, 1200);
  assert.equal(rl1.allowed, true);
  assert.equal(rl2.allowed, true);
  assert.equal(rl3.allowed, false);
  console.log('PASS [1/5] Catálogos exactos (7 triggers, 68 templates, 63 scopes, 177 ops, 177 MCP) + RFC 9457 + rate limit');

  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const tenantA = `tmp-ops12-a-${suffix}`;
  const tenantB = `tmp-ops12-b-${suffix}`;

  try {
    await prisma.rentalOrganization.createMany({
      data: [
        { id: tenantA, slug: tenantA, name: 'OPS12 Tenant A', planTier: 'PRO', isActive: true },
        { id: tenantB, slug: tenantB, name: 'OPS12 Tenant B', planTier: 'PRO', isActive: true },
      ],
    });

    // 2. Workflows (68 templates) + ejecución OK + ejecución failed
    const wf = await instantiateWorkflowTemplate('wf-tpl-01', tenantA);
    const rOk = await executeWorkflowRun(wf.id, tenantA, { orderId: 'ord-1' }, false);
    const rFail = await executeWorkflowRun(wf.id, tenantA, { orderId: 'ord-1' }, true);
    assert.equal(rOk.status, 'success');
    assert.equal(rFail.status, 'failed');
    const wfOverview = await listWorkflowsOverview(tenantA);
    assert.equal(wfOverview.failingCount, 1);
    console.log('PASS [2/5] Motor Workflows (instanciación desde 68 templates, runs OK/failed)');

    // 3. API Keys fk_live_* + Bearer + Idempotency-Key 24h (replay y 409) + plantillas + integraciones
    const apiKey = await createRentalApiKey({ name: 'Key Test', scopes: ['orders:read', 'workflows:execute'], rateLimitPerMin: 120 }, tenantA, 'ops12@test.local');
    assert.ok(apiKey.plaintextKey.startsWith('fk_live_'));
    const verified = await verifyApiKeyBearer(`Bearer ${apiKey.plaintextKey}`);
    assert.equal(verified?.tenantId, tenantA);

    const idem1 = await checkOrStoreIdempotency(tenantA, `idem-ops12-${suffix}`, { a: 1 }, async () => ({ status: 201, body: { created: true } }));
    const idem2 = await checkOrStoreIdempotency(tenantA, `idem-ops12-${suffix}`, { a: 1 });
    assert.equal(idem1.replay, false);
    assert.equal(idem2.replay, true);
    await assert.rejects(
      () => checkOrStoreIdempotency(tenantA, `idem-ops12-${suffix}`, { a: 2 }),
      (err: unknown) => err instanceof WorkflowsApiDomainError && err.status === 409,
    );
    await assert.rejects(
      () => checkOrStoreIdempotency(tenantA, 'bad', {}),
      (err: unknown) => err instanceof WorkflowsApiDomainError && err.status === 422,
    );

    await revokeApiKey(apiKey.id, tenantA);
    assert.equal(await verifyApiKeyBearer(`Bearer ${apiKey.plaintextKey}`), null);

    await createDocumentTemplate({ docType: 'invoice', name: 'Factura Gala', accentHex: '#E5412D', showLogo: true, showBankDetails: true, isDefault: true }, tenantA);
    await upsertIntegrationConnection({ provider: 'holded', status: 'connected', externalTenantId: 'h-123' }, tenantA);
    const tplInt = await listDocumentTemplatesAndIntegrations(tenantA);
    assert.equal(tplInt.templates.length, 1);
    assert.equal(tplInt.integrations[0].provider, 'holded');
    console.log('PASS [3/5] API Key fk_live_*, Idempotency-Key 24h (422/409/replay), plantillas e integraciones');

    // 4. Analítica + 4 Skills por defecto + custom + HITL Aplicar (prohibido DELETE)
    const analytics = await getRentalAnalyticsOverview(tenantA);
    assert.equal(typeof analytics.kpis.invoicedGrossCents, 'number');
    const skillsList = await listAiSkillsAndProposals(tenantA);
    assert.equal(skillsList.skills.length, 4);
    await createCustomAiSkill({ slashCommand: '/cierre', description: 'Cierre semanal', prompt: 'Resume pendientes de cierre.' }, tenantA);
    const prop = await runAiSkill({ slashCommand: '/unpaid', contextNote: 'Prioridad alta' }, tenantA);
    await applyAiProposal(prop.id, tenantA, 'ops12@test.local');
    const spawnedTasks = await prisma.rentalTask.count({ where: { tenantId: tenantA } });
    assert.equal(spawnedTasks, 1);

    const evilProp = await prisma.rentalAiProposal.create({
      data: { tenantId: tenantA, slashCommand: '/hack', summary: 'Intento borrar', actionType: 'delete_order', status: 'pending' },
    });
    await assert.rejects(
      () => applyAiProposal(evilProp.id, tenantA, 'ops12@test.local'),
      (err: unknown) => err instanceof WorkflowsApiDomainError && err.code === 'DELETE_FORBIDDEN_IN_AI_PROPOSAL',
    );
    console.log('PASS [4/5] Analítica + 4 Skills IA + custom + HITL Aplicar (DELETE bloqueado 403)');

    // 5. Aislamiento cross-tenant 100%
    await assert.rejects(() => executeWorkflowRun(wf.id, tenantB), CrossTenantError);
    await assert.rejects(() => revokeApiKey(apiKey.id, tenantB), CrossTenantError);
    await assert.rejects(() => applyAiProposal(prop.id, tenantB), CrossTenantError);
    console.log('PASS [5/5] Aislamiento cross-tenant 100% fail-closed');
  } finally {
    await prisma.rentalAiProposal.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalAiSkill.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalTask.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalIntegrationConnection.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalDocumentTemplate.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalApiIdempotency.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalApiKey.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalWorkflowRun.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalWorkflow.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalActivityLog.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrganization.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('VERIFY_RFC_OPS12_FAILED:', err);
  process.exit(1);
});
