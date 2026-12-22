-- RFC-005 · Bloque 8C.3: Remesas SEPA pain.001.001.03, Gate Fiscal NIF/CIF y Autofacturación
-- Estrictamente aditiva: 0 DROP, 0 alteraciones destructivas.

ALTER TABLE "AffiliateProfile"
  ADD COLUMN IF NOT EXISTS "taxId" TEXT,
  ADD COLUMN IF NOT EXISTS "taxIdVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "taxCountry" TEXT NOT NULL DEFAULT 'ES',
  ADD COLUMN IF NOT EXISTS "legalName" TEXT,
  ADD COLUMN IF NOT EXISTS "ibanChangedAt" TIMESTAMP(3);

ALTER TABLE "affiliate_order_attributions"
  ADD COLUMN IF NOT EXISTS "payoutBatchId" TEXT,
  ADD COLUMN IF NOT EXISTS "selfInvoiceNumber" TEXT;

CREATE INDEX IF NOT EXISTS "idx_aff_attr_payout_batch"
  ON "affiliate_order_attributions"("payoutBatchId");

CREATE TABLE IF NOT EXISTS "affiliate_payout_batches" (
  "id" TEXT NOT NULL,
  "batchNumber" TEXT NOT NULL,
  "selfInvoicePrefix" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'EXPORTED',
  "executionDate" TEXT NOT NULL,
  "recipientCount" INTEGER NOT NULL DEFAULT 0,
  "totalCents" INTEGER NOT NULL DEFAULT 0,
  "xmlFilename" TEXT NOT NULL,
  "xmlSha256" TEXT NOT NULL,
  "xmlPayload" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL DEFAULT 'ADMIN',
  "paidAt" TIMESTAMP(3),
  "paidBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "affiliate_payout_batches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_payout_batches_batchNumber_key"
  ON "affiliate_payout_batches"("batchNumber");

CREATE INDEX IF NOT EXISTS "idx_aff_payout_batch_status_date"
  ON "affiliate_payout_batches"("status", "createdAt");
