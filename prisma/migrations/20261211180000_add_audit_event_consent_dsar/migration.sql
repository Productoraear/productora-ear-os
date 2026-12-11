-- T5 · FASE 3 · AUDITORÍA APPEND-ONLY + RGPD (CONSENT / DSAR)
-- Migración puramente ADITIVA: 3 CREATE TABLE + índices. Cero ALTER, cero DROP.
-- Aprobación CEO 2026-12-11: incluye las 2 `CREATE RULE` para que la
-- inmutabilidad de `audit_events` la garantice PostgreSQL, no solo el código.
-- Rollback: DROP TABLE "audit_events", "consent_records", "dsar_requests";

-- CreateTable
CREATE TABLE "audit_events" (
    "id" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "traceId" TEXT NOT NULL,
    "spanId" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor" TEXT NOT NULL DEFAULT 'system',
    "decision" TEXT NOT NULL,
    "autonomyPct" INTEGER NOT NULL DEFAULT 0,
    "humanInTheLoopState" TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
    "payloadSha256" TEXT NOT NULL,
    "previousHash" TEXT NOT NULL,
    "eventHash" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'live',
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_records" (
    "id" TEXT NOT NULL,
    "subjectRef" TEXT NOT NULL,
    "subjectType" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "policySha256" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "source" TEXT NOT NULL DEFAULT 'live',
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "lawfulBasis" TEXT NOT NULL DEFAULT 'CONSENT',

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dsar_requests" (
    "id" TEXT NOT NULL,
    "subjectRef" TEXT NOT NULL,
    "requestType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "channel" TEXT NOT NULL,
    "detailRedacted" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "evidenceSha256" TEXT,
    "source" TEXT NOT NULL DEFAULT 'live',

    CONSTRAINT "dsar_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "audit_events_seq_key" ON "audit_events"("seq");

-- CreateIndex
CREATE UNIQUE INDEX "uniq_auditevent_trace_step" ON "audit_events"("traceId", "spanId", "action");

-- CreateIndex
CREATE INDEX "idx_auditevent_trace" ON "audit_events"("traceId");

-- CreateIndex
CREATE INDEX "idx_auditevent_decided" ON "audit_events"("decidedAt");

-- CreateIndex
CREATE INDEX "idx_auditevent_decision" ON "audit_events"("decision");

-- CreateIndex
CREATE INDEX "idx_auditevent_hitl" ON "audit_events"("humanInTheLoopState");

-- CreateIndex
CREATE UNIQUE INDEX "uniq_consent_subject_policy" ON "consent_records"("subjectRef", "policyId", "policyVersion");

-- CreateIndex
CREATE INDEX "idx_consent_subject" ON "consent_records"("subjectRef");

-- CreateIndex
CREATE INDEX "idx_consent_policy" ON "consent_records"("policyId", "policyVersion");

-- CreateIndex
CREATE INDEX "idx_consent_granted" ON "consent_records"("grantedAt");

-- CreateIndex
CREATE UNIQUE INDEX "uniq_dsar_subject_type_time" ON "dsar_requests"("subjectRef", "requestType", "receivedAt");

-- CreateIndex
CREATE INDEX "idx_dsar_status_due" ON "dsar_requests"("status", "dueAt");

-- CreateIndex
CREATE INDEX "idx_dsar_subject" ON "dsar_requests"("subjectRef");

-- T5 · APPEND-ONLY EN EL MOTOR (EP-4 · aprobación CEO 2026-12-11).
-- Un ledger de auditoría que se puede editar no es un ledger: es un borrador.
-- Con estas reglas, UPDATE y DELETE sobre `audit_events` no hacen nada.
CREATE RULE "audit_events_no_update" AS ON UPDATE TO "audit_events" DO INSTEAD NOTHING;
CREATE RULE "audit_events_no_delete" AS ON DELETE TO "audit_events" DO INSTEAD NOTHING;
