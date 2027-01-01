import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  assertSameTenant,
  assertTenantId,
  scopeByTenant,
} from '@/modules/rental-erp/tenant-context';
import {
  API_SCOPES_63,
  MCP_TOOLS_177,
  REST_V1_OPERATIONS_177,
  WORKFLOW_TEMPLATES_68,
  WORKFLOW_TRIGGER_TYPES,
} from '@/modules/rental-erp/catalogs-v1';

// =========================================================================
// ERRORES & HELPERS PUROS (RFC-OPS-12)
// =========================================================================

export class WorkflowsApiDomainError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 409) {
    super(message);
    this.name = 'WorkflowsApiDomainError';
    this.code = code;
    this.status = status;
  }
}

export const DEFAULT_AI_SKILLS: ReadonlyArray<{
  readonly slashCommand: string;
  readonly description: string;
  readonly prompt: string;
}> = [
  { slashCommand: '/unpaid', description: 'Facturas vencidas e impagos', prompt: 'Resume el saldo pendiente de cobro por antigüedad y sugiere seguimientos.' },
  { slashCommand: '/weekly', description: 'Resumen semanal de operaciones', prompt: 'Resume salidas, retornos, incidencias y tareas vencidas de los próximos 7 días.' },
  { slashCommand: '/profitability', description: 'Margen real por proyecto', prompt: 'Analiza el margen real frente a la previsión por proyecto y alerta de desviaciones.' },
  { slashCommand: '/tasks', description: 'Prioridades y bloqueos del equipo', prompt: 'Lista las tareas urgentes y vencidas asignadas al equipo y propone orden de ejecución.' },
];

export const INTEGRATION_PROVIDERS = ['xero', 'holded', 'quickbooks'] as const;

export function hashApiKeySha256(plaintext: string): string {
  return createHash('sha256').update(plaintext).digest('hex');
}

export function hashPayloadSha256(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload ?? null)).digest('hex');
}

export function buildProblemJson(
  status: number,
  title: string,
  detail: string,
  requestId: string,
  type = 'about:blank',
): Record<string, unknown> {
  return { type, title, status, detail, requestId };
}

// Sliding window in-memory rate limiter (120 rpm global, 30 rpm availability)
const RATE_BUCKETS = new Map<string, number[]>();

export function checkSlidingRateLimit(
  bucketKey: string,
  limitPerMin: number,
  nowMs = Date.now(),
): { allowed: boolean; remaining: number; resetSec: number; retryAfterSec: number } {
  const windowStart = nowMs - 60_000;
  const prev = (RATE_BUCKETS.get(bucketKey) ?? []).filter((ts) => ts > windowStart);
  if (prev.length >= limitPerMin) {
    RATE_BUCKETS.set(bucketKey, prev);
    const oldest = prev[0] ?? nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + 60_000 - nowMs) / 1000));
    return { allowed: false, remaining: 0, resetSec: retryAfterSec, retryAfterSec };
  }
  prev.push(nowMs);
  RATE_BUCKETS.set(bucketKey, prev);
  return {
    allowed: true,
    remaining: Math.max(0, limitPerMin - prev.length),
    resetSec: 60,
    retryAfterSec: 0,
  };
}

// =========================================================================
// SCHEMAS ZOD .STRICT()
// =========================================================================

export const CreateWorkflowSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(500).optional().nullable(),
    templateId: z.string().trim().max(40).optional().nullable(),
    triggerType: z.enum(WORKFLOW_TRIGGER_TYPES).default('manual'),
    actions: z.array(z.object({ type: z.string().min(1), config: z.record(z.string(), z.unknown()).default({}) })).default([]),
    isActive: z.boolean().default(true),
  })
  .strict();

export const CreateApiKeySchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    scopes: z.array(z.string().min(3).max(80)).min(1).max(63),
    rateLimitPerMin: z.number().int().min(10).max(600).default(120),
  })
  .strict();

export const CreateDocumentTemplateSchema = z
  .object({
    docType: z.enum(['quote', 'proforma', 'contract', 'invoice', 'credit_note', 'waybill']),
    name: z.string().trim().min(2).max(120),
    headerHtml: z.string().max(4000).optional().nullable(),
    footerText: z.string().max(1000).optional().nullable(),
    accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#E5412D'),
    showLogo: z.boolean().default(true),
    showBankDetails: z.boolean().default(true),
    isDefault: z.boolean().default(false),
  })
  .strict();

export const UpsertIntegrationSchema = z
  .object({
    provider: z.enum(INTEGRATION_PROVIDERS),
    status: z.enum(['connected', 'disconnected', 'needs_reauth']),
    externalTenantId: z.string().trim().max(120).optional().nullable(),
  })
  .strict();

export const CreateAiSkillSchema = z
  .object({
    slashCommand: z.string().trim().min(2).max(40).regex(/^\/[a-z0-9_-]+$/),
    description: z.string().trim().max(240).optional().nullable(),
    prompt: z.string().trim().min(5).max(2000),
  })
  .strict();

export const RunAiSkillSchema = z
  .object({
    slashCommand: z.string().trim().min(2).max(40),
    contextNote: z.string().trim().max(500).optional(),
  })
  .strict();

// =========================================================================
// 1. WORKFLOWS (68 TEMPLATES + EJECUTOR + RUNS/FAILING)
// =========================================================================

export async function listWorkflowsOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [workflows, runs] = await Promise.all([
    prisma.rentalWorkflow.findMany({ where: scopeByTenant(tid), orderBy: { createdAt: 'desc' } }),
    prisma.rentalWorkflowRun.findMany({
      where: scopeByTenant(tid),
      include: { workflow: { select: { name: true } } },
      orderBy: { startedAt: 'desc' },
      take: 100,
    }),
  ]);
  return {
    tenantId: tid,
    templatesCount: WORKFLOW_TEMPLATES_68.length,
    templates: WORKFLOW_TEMPLATES_68,
    workflows: workflows.map((w) => ({
      ...w,
      lastRunAt: w.lastRunAt?.toISOString() ?? null,
      createdAt: w.createdAt.toISOString(),
    })),
    runs: runs.map((r) => ({
      ...r,
      startedAt: r.startedAt.toISOString(),
      finishedAt: r.finishedAt?.toISOString() ?? null,
    })),
    failingCount: runs.filter((r) => r.status === 'failed').length,
  };
}

export async function createWorkflowFromInput(input: z.infer<typeof CreateWorkflowSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const tpl = input.templateId ? WORKFLOW_TEMPLATES_68.find((t) => t.id === input.templateId) : undefined;
  return prisma.rentalWorkflow.create({
    data: {
      tenantId: tid,
      name: input.name || tpl?.name || 'Automatización',
      description: input.description ?? tpl?.description ?? null,
      templateId: tpl?.id ?? input.templateId ?? null,
      triggerType: input.triggerType ?? tpl?.triggerType ?? 'manual',
      actionsJson: (input.actions.length > 0 ? input.actions : (tpl?.defaultActions ?? [])) as object,
      isActive: input.isActive,
    },
  });
}

export async function instantiateWorkflowTemplate(templateId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const tpl = WORKFLOW_TEMPLATES_68.find((t) => t.id === templateId);
  if (!tpl) throw new WorkflowsApiDomainError('TEMPLATE_NOT_FOUND', 'Plantilla no encontrada.', 404);
  return createWorkflowFromInput(
    {
      name: tpl.name,
      description: tpl.description,
      templateId: tpl.id,
      triggerType: tpl.triggerType,
      actions: tpl.defaultActions.map((a) => ({ type: a.type, config: { ...a.config } })),
      isActive: true,
    },
    tid,
  );
}

export async function executeWorkflowRun(
  workflowId: string,
  tenantId: string,
  payload?: Record<string, unknown>,
  simulateFailure = false,
) {
  const tid = assertTenantId(tenantId);
  const started = Date.now();
  const wf = await prisma.rentalWorkflow.findUnique({ where: { id: workflowId } });
  if (!wf) throw new WorkflowsApiDomainError('WORKFLOW_NOT_FOUND', 'Automatización no encontrada.', 404);
  assertSameTenant(wf.tenantId, tid);

  const actions = Array.isArray(wf.actionsJson) ? (wf.actionsJson as Array<{ type?: string }>) : [];
  if (!simulateFailure && actions.some((a) => a.type === 'log_activity' || a.type)) {
    await prisma.rentalActivityLog.create({
      data: {
        tenantId: tid,
        entityType: 'workflow',
        entityId: wf.id,
        action: 'executed',
        summary: `Flujo "${wf.name}" ejecutado (${actions.length} acciones)`,
      },
    });
  }

  const run = await prisma.rentalWorkflowRun.create({
    data: {
      tenantId: tid,
      workflowId: wf.id,
      status: simulateFailure ? 'failed' : 'success',
      triggerPayloadJson: (payload ?? {}) as object,
      outputJson: simulateFailure ? {} : { executedActions: actions.length },
      errorMessage: simulateFailure ? 'SIMULATED_ACTION_FAILURE' : null,
      durationMs: Math.max(1, Date.now() - started),
      finishedAt: new Date(),
    },
  });

  await prisma.rentalWorkflow.update({ where: { id: wf.id }, data: { lastRunAt: new Date() } });
  return run;
}

// =========================================================================
// 2. API KEYS (`fk_live_*`), BEARER AUTH, IDEMPOTENCY-KEY 24H, PLANTILLAS
// =========================================================================

export async function createRentalApiKey(
  input: z.infer<typeof CreateApiKeySchema>,
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  const invalid = input.scopes.find((s) => !API_SCOPES_63.includes(s));
  if (invalid) {
    throw new WorkflowsApiDomainError('INVALID_API_SCOPE', `Scope no permitido: ${invalid}`, 400);
  }
  const secretBody = randomBytes(24).toString('hex');
  const plaintextKey = `fk_live_${secretBody}`;
  const prefix = plaintextKey.slice(0, 14);
  const keyHashSha256 = hashApiKeySha256(plaintextKey);

  const created = await prisma.rentalApiKey.create({
    data: {
      tenantId: tid,
      name: input.name,
      prefix,
      keyHashSha256,
      scopesJson: input.scopes,
      rateLimitPerMin: input.rateLimitPerMin,
      createdByEmail: actorEmail ?? null,
    },
  });

  return {
    id: created.id,
    name: created.name,
    prefix: created.prefix,
    scopes: input.scopes,
    rateLimitPerMin: created.rateLimitPerMin,
    plaintextKey, // Se muestra una sola vez
  };
}

export async function listApiKeys(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const keys = await prisma.rentalApiKey.findMany({
    where: scopeByTenant(tid),
    select: { id: true, name: true, prefix: true, scopesJson: true, rateLimitPerMin: true, isActive: true, lastUsedAt: true, revokedAt: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  return {
    tenantId: tid,
    scopesCount: API_SCOPES_63.length,
    operationsCount: REST_V1_OPERATIONS_177.length,
    mcpToolsCount: MCP_TOOLS_177.length,
    keys: keys.map((k) => ({
      ...k,
      scopes: Array.isArray(k.scopesJson) ? (k.scopesJson as string[]) : [],
      lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
      revokedAt: k.revokedAt?.toISOString() ?? null,
      createdAt: k.createdAt.toISOString(),
    })),
  };
}

export async function revokeApiKey(keyId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const k = await prisma.rentalApiKey.findUnique({ where: { id: keyId } });
  if (!k) throw new WorkflowsApiDomainError('API_KEY_NOT_FOUND', 'Clave no encontrada.', 404);
  assertSameTenant(k.tenantId, tid);
  return prisma.rentalApiKey.update({ where: { id: k.id }, data: { isActive: false, revokedAt: new Date() } });
}

export async function verifyApiKeyBearer(authHeader: string | null) {
  if (!authHeader || !authHeader.startsWith('Bearer fk_live_')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  const keyHashSha256 = hashApiKeySha256(token);
  const record = await prisma.rentalApiKey.findUnique({ where: { keyHashSha256 } });
  if (!record || !record.isActive || record.revokedAt) return null;
  await prisma.rentalApiKey.update({ where: { id: record.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return {
    id: record.id,
    tenantId: record.tenantId,
    scopes: Array.isArray(record.scopesJson) ? (record.scopesJson as string[]) : [],
    rateLimitPerMin: record.rateLimitPerMin,
  };
}

export async function checkOrStoreIdempotency(
  tenantId: string,
  idempotencyKey: string,
  payload: unknown,
  createResponse?: () => Promise<{ status: number; body: Record<string, unknown> }>,
): Promise<{ replay: boolean; status: number; body: Record<string, unknown> }> {
  const tid = assertTenantId(tenantId);
  if (!/^[a-zA-Z0-9._:-]{8,128}$/.test(idempotencyKey)) {
    throw new WorkflowsApiDomainError('INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key inválido (8..128 caracteres).', 422);
  }
  const payloadSha256 = hashPayloadSha256(payload);
  const existing = await prisma.rentalApiIdempotency.findUnique({
    where: { tenantId_idempotencyKey: { tenantId: tid, idempotencyKey } },
  });
  if (existing && existing.expiresAt.getTime() > Date.now()) {
    if (existing.payloadSha256 !== payloadSha256) {
      throw new WorkflowsApiDomainError('IDEMPOTENCY_CONFLICT', 'Idempotency-Key reutilizado con distinto payload.', 409);
    }
    return {
      replay: true,
      status: existing.responseStatus,
      body: (existing.responseJson ?? {}) as Record<string, unknown>,
    };
  }
  const created = createResponse ? await createResponse() : { status: 200, body: { ok: true } };
  await prisma.rentalApiIdempotency.upsert({
    where: { tenantId_idempotencyKey: { tenantId: tid, idempotencyKey } },
    create: {
      tenantId: tid,
      idempotencyKey,
      payloadSha256,
      responseStatus: created.status,
      responseJson: created.body as object,
      expiresAt: new Date(Date.now() + 24 * 3_600_000),
    },
    update: {
      payloadSha256,
      responseStatus: created.status,
      responseJson: created.body as object,
      expiresAt: new Date(Date.now() + 24 * 3_600_000),
    },
  });
  return { replay: false, status: created.status, body: created.body };
}

export async function listDocumentTemplatesAndIntegrations(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [templates, integrations] = await Promise.all([
    prisma.rentalDocumentTemplate.findMany({ where: scopeByTenant(tid), orderBy: [{ docType: 'asc' }, { name: 'asc' }] }),
    prisma.rentalIntegrationConnection.findMany({ where: scopeByTenant(tid), orderBy: { provider: 'asc' } }),
  ]);
  return { tenantId: tid, templates, integrations };
}

export async function createDocumentTemplate(input: z.infer<typeof CreateDocumentTemplateSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalDocumentTemplate.create({ data: { ...input, tenantId: tid, headerHtml: input.headerHtml ?? null, footerText: input.footerText ?? null } });
}

export async function upsertIntegrationConnection(input: z.infer<typeof UpsertIntegrationSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalIntegrationConnection.upsert({
    where: { tenantId_provider: { tenantId: tid, provider: input.provider } },
    create: { tenantId: tid, provider: input.provider, status: input.status, externalTenantId: input.externalTenantId ?? null, lastSyncedAt: input.status === 'connected' ? new Date() : null },
    update: { status: input.status, externalTenantId: input.externalTenantId ?? null, ...(input.status === 'connected' ? { lastSyncedAt: new Date() } : {}) },
  });
}

// =========================================================================
// 3. ANALÍTICA & INFORMES (CÉNTIMOS ENTEROS INT + CSV)
// =========================================================================

export async function getRentalAnalyticsOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [invoices, orders, opportunities, equipment, tasks] = await Promise.all([
    prisma.rentalFiscalDocument.findMany({ where: scopeByTenant(tid), select: { grossCents: true, totalPaidCents: true, status: true } }),
    prisma.rentalOrder.findMany({ where: scopeByTenant(tid), select: { netCents: true, subTotalCents: true, discountCents: true, status: true } }),
    prisma.crmOpportunity.findMany({ where: scopeByTenant(tid), select: { amountCents: true, weightedAmountCents: true, status: true } }),
    prisma.equipmentInventory.findMany({ where: scopeByTenant(tid), select: { id: true, modelName: true, category: true, quantityTotal: true, dailyRateCents: true, costCents: true } }),
    prisma.rentalTask.count({ where: scopeByTenant(tid, { status: { in: ['open', 'in_progress'] } }) }),
  ]);

  const invoicedGrossCents = invoices.filter((i) => i.status !== 'VOIDED').reduce((s, i) => s + i.grossCents, 0);
  const collectedCents = invoices.filter((i) => i.status !== 'VOIDED').reduce((s, i) => s + i.totalPaidCents, 0);
  const pendingCollectionCents = Math.max(0, invoicedGrossCents - collectedCents);
  const avgMarginPct = orders.length > 0
    ? Math.round(
        orders.reduce((s, o) => s + (o.subTotalCents > 0 ? Math.round((o.netCents * 100) / o.subTotalCents) : 0), 0) /
          orders.length,
      )
    : 0;
  const crmOpenWeightedCents = opportunities.filter((o) => o.status === 'open').reduce((s, o) => s + o.weightedAmountCents, 0);
  const crmWonCents = opportunities.filter((o) => o.status === 'won').reduce((s, o) => s + o.amountCents, 0);
  const inventoryPotentialDayCents = equipment.reduce((s, e) => s + e.quantityTotal * e.dailyRateCents, 0);

  return {
    tenantId: tid,
    kpis: {
      invoicedGrossCents,
      collectedCents,
      pendingCollectionCents,
      ordersCount: orders.length,
      avgMarginPct,
      crmOpenWeightedCents,
      crmWonCents,
      inventoryPotentialDayCents,
      openTasksCount: tasks,
    },
    equipmentCount: equipment.length,
    csvHeader: 'metrica,valor_centimos',
  };
}

// =========================================================================
// 4. SKILLS IA `/comando` & PROPUESTAS HITL (NUNCA ELIMINAN REGISTROS)
// =========================================================================

export async function ensureDefaultAiSkills(tenantId: string) {
  const tid = assertTenantId(tenantId);
  await prisma.rentalAiSkill.createMany({
    data: DEFAULT_AI_SKILLS.map((s) => ({ ...s, tenantId: tid, isSystem: true })),
    skipDuplicates: true,
  });
  return prisma.rentalAiSkill.findMany({ where: scopeByTenant(tid), orderBy: [{ isSystem: 'desc' }, { slashCommand: 'asc' }] });
}

export async function listAiSkillsAndProposals(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [skills, proposals] = await Promise.all([
    ensureDefaultAiSkills(tid),
    prisma.rentalAiProposal.findMany({ where: scopeByTenant(tid), orderBy: { createdAt: 'desc' }, take: 50 }),
  ]);
  return {
    tenantId: tid,
    skills,
    proposals: proposals.map((p) => ({
      ...p,
      appliedAt: p.appliedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
    })),
  };
}

export async function createCustomAiSkill(input: z.infer<typeof CreateAiSkillSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalAiSkill.create({
    data: {
      tenantId: tid,
      slashCommand: input.slashCommand,
      description: input.description ?? null,
      prompt: input.prompt,
      isSystem: false,
    },
  });
}

export async function runAiSkill(input: z.infer<typeof RunAiSkillSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const skills = await ensureDefaultAiSkills(tid);
  const skill = skills.find((s) => s.slashCommand === input.slashCommand);
  if (!skill) throw new WorkflowsApiDomainError('SKILL_NOT_FOUND', `Skill ${input.slashCommand} no encontrado.`, 404);

  const analytics = await getRentalAnalyticsOverview(tid);
  let summary = `Ejecutado ${skill.slashCommand}: ${skill.description ?? skill.prompt}`;
  let actionType = 'create_followup_task';

  if (skill.slashCommand === '/unpaid') {
    summary = `Saldo pendiente de cobro: ${(analytics.kpis.pendingCollectionCents / 100).toFixed(2)} €. Se propone crear tarea de seguimiento comercial.`;
  } else if (skill.slashCommand === '/weekly') {
    summary = `Resumen semanal: ${analytics.kpis.ordersCount} trabajos, ${analytics.kpis.openTasksCount} tareas activas, cartera ponderada ${(analytics.kpis.crmOpenWeightedCents / 100).toFixed(2)} €.`;
  } else if (skill.slashCommand === '/profitability') {
    summary = `Margen medio actual: ${analytics.kpis.avgMarginPct} % sobre ${analytics.kpis.ordersCount} trabajos.`;
  } else if (skill.slashCommand === '/tasks') {
    summary = `${analytics.kpis.openTasksCount} tareas abiertas pendientes de priorización.`;
  }

  const proposal = await prisma.rentalAiProposal.create({
    data: {
      tenantId: tid,
      skillId: skill.id,
      slashCommand: skill.slashCommand,
      summary,
      actionType,
      payloadJson: { title: `Seguimiento ${skill.slashCommand}`, note: input.contextNote ?? '' },
      status: 'pending',
    },
  });
  return proposal;
}

export async function applyAiProposal(proposalId: string, tenantId: string, actorEmail?: string) {
  const tid = assertTenantId(tenantId);
  const proposal = await prisma.rentalAiProposal.findUnique({ where: { id: proposalId } });
  if (!proposal) throw new WorkflowsApiDomainError('PROPOSAL_NOT_FOUND', 'Propuesta no encontrada.', 404);
  assertSameTenant(proposal.tenantId, tid);

  if (/delete|destroy|drop|purge/i.test(proposal.actionType)) {
    throw new WorkflowsApiDomainError('DELETE_FORBIDDEN_IN_AI_PROPOSAL', 'Las propuestas del copiloto nunca pueden eliminar registros.', 403);
  }
  if (proposal.status === 'applied') return proposal;

  const payload = (proposal.payloadJson ?? {}) as { title?: string; note?: string };
  if (proposal.actionType === 'create_followup_task') {
    await prisma.rentalTask.create({
      data: {
        tenantId: tid,
        title: payload.title || `Acción desde ${proposal.slashCommand}`,
        description: `${proposal.summary}${payload.note ? ` · ${payload.note}` : ''}`,
        priority: 'medium',
      },
    });
  }

  return prisma.rentalAiProposal.update({
    where: { id: proposal.id },
    data: { status: 'applied', appliedByEmail: actorEmail ?? null, appliedAt: new Date() },
  });
}
