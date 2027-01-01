-- RFC-OPS-12 · Workflows (68), API v1 (177), MCP (177), Plantillas, Integraciones & Skills IA (Idempotente)

CREATE TABLE IF NOT EXISTS "RentalWorkflow" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "description" TEXT,
  "templateId" TEXT,
  "triggerType" TEXT NOT NULL DEFAULT 'manual',
  "triggerConfigJson" JSONB,
  "actionsJson" JSONB,
  "version" INTEGER NOT NULL DEFAULT 1,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastRunAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalWorkflow_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "RentalWorkflow_tenantId_idx" ON "RentalWorkflow"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalWorkflow_tenantId_isActive_triggerType_idx" ON "RentalWorkflow"("tenantId", "isActive", "triggerType");

CREATE TABLE IF NOT EXISTS "RentalWorkflowRun" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "workflowId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'success',
  "triggerPayloadJson" JSONB,
  "outputJson" JSONB,
  "errorMessage" TEXT,
  "durationMs" INTEGER NOT NULL DEFAULT 0,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "RentalWorkflowRun_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RentalWorkflowRun_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "RentalWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "RentalWorkflowRun_tenantId_idx" ON "RentalWorkflowRun"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalWorkflowRun_tenantId_workflowId_status_idx" ON "RentalWorkflowRun"("tenantId", "workflowId", "status");

CREATE TABLE IF NOT EXISTS "RentalApiKey" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "prefix" TEXT NOT NULL,
  "keyHashSha256" TEXT NOT NULL,
  "scopesJson" JSONB,
  "rateLimitPerMin" INTEGER NOT NULL DEFAULT 120,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastUsedAt" TIMESTAMP(3),
  "createdByEmail" TEXT,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalApiKey_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RentalApiKey_keyHashSha256_key" ON "RentalApiKey"("keyHashSha256");
CREATE INDEX IF NOT EXISTS "RentalApiKey_tenantId_idx" ON "RentalApiKey"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalApiIdempotency" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "idempotencyKey" TEXT NOT NULL,
  "payloadSha256" TEXT NOT NULL,
  "responseStatus" INTEGER NOT NULL,
  "responseJson" JSONB,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalApiIdempotency_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RentalApiIdempotency_tenantId_idempotencyKey_key" ON "RentalApiIdempotency"("tenantId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "RentalApiIdempotency_tenantId_idx" ON "RentalApiIdempotency"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalDocumentTemplate" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "docType" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "headerHtml" TEXT,
  "footerText" TEXT,
  "accentHex" TEXT NOT NULL DEFAULT '#E5412D',
  "showLogo" BOOLEAN NOT NULL DEFAULT true,
  "showBankDetails" BOOLEAN NOT NULL DEFAULT true,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalDocumentTemplate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "RentalDocumentTemplate_tenantId_idx" ON "RentalDocumentTemplate"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalIntegrationConnection" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "provider" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'disconnected',
  "externalTenantId" TEXT,
  "syncSettingsJson" JSONB,
  "lastSyncedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalIntegrationConnection_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RentalIntegrationConnection_tenantId_provider_key" ON "RentalIntegrationConnection"("tenantId", "provider");
CREATE INDEX IF NOT EXISTS "RentalIntegrationConnection_tenantId_idx" ON "RentalIntegrationConnection"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalAiSkill" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "slashCommand" TEXT NOT NULL,
  "description" TEXT,
  "prompt" TEXT NOT NULL,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalAiSkill_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RentalAiSkill_tenantId_slashCommand_key" ON "RentalAiSkill"("tenantId", "slashCommand");
CREATE INDEX IF NOT EXISTS "RentalAiSkill_tenantId_idx" ON "RentalAiSkill"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalAiProposal" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "skillId" TEXT,
  "slashCommand" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "actionType" TEXT NOT NULL,
  "payloadJson" JSONB,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "appliedByEmail" TEXT,
  "appliedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalAiProposal_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RentalAiProposal_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "RentalAiSkill"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "RentalAiProposal_tenantId_idx" ON "RentalAiProposal"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalAiProposal_tenantId_status_idx" ON "RentalAiProposal"("tenantId", "status");
