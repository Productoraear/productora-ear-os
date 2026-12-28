-- Bloque 8 (Aditivo, idempotente): Outbox/DLQ de n8n, idempotencia persistente y deduplicación inbound.

CREATE TABLE IF NOT EXISTS "n8n_outbox_events" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_RETRY',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "lastStatus" INTEGER,
    "lastError" TEXT,
    "nextRetryAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "traceId" TEXT,
    "workflowRunId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "n8n_outbox_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_n8n_outbox_status_retry" ON "n8n_outbox_events"("status", "nextRetryAt");
CREATE INDEX IF NOT EXISTS "idx_n8n_outbox_slug_created" ON "n8n_outbox_events"("slug", "createdAt");

CREATE TABLE IF NOT EXISTS "idempotency_key_records" (
    "idempotencyKey" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "payloadSha256" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "resultJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_key_records_pkey" PRIMARY KEY ("idempotencyKey")
);

CREATE INDEX IF NOT EXISTS "idx_idempotency_domain_status" ON "idempotency_key_records"("domain", "status");

CREATE TABLE IF NOT EXISTS "n8n_inbound_dedup" (
    "workflowRunId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACCEPTED',
    "responseJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "n8n_inbound_dedup_pkey" PRIMARY KEY ("workflowRunId")
);

CREATE INDEX IF NOT EXISTS "idx_n8n_inbound_dedup_action" ON "n8n_inbound_dedup"("action", "createdAt");
