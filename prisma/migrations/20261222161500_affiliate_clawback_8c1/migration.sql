-- RFC-005 · Bloque 8C.1: Blindaje Financiero de Afiliados (Clawback Ledger + Saldo Deudor)
-- Estrictamente aditiva: 0 DROP, 0 alteraciones destructivas.

ALTER TABLE "AffiliateProfile"
  ADD COLUMN IF NOT EXISTS "clawbackBalanceCents" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "affiliate_clawback_ledger" (
  "id" TEXT NOT NULL,
  "stripeEventId" TEXT NOT NULL,
  "attributionId" TEXT,
  "orderId" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "entryType" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'APPLIED',
  "deltaCents" INTEGER NOT NULL,
  "refundedCents" INTEGER NOT NULL DEFAULT 0,
  "totalOrderCents" INTEGER NOT NULL DEFAULT 0,
  "commissionCents" INTEGER NOT NULL DEFAULT 0,
  "appliedToDebt" BOOLEAN NOT NULL DEFAULT false,
  "reason" TEXT NOT NULL,
  "actor" TEXT NOT NULL DEFAULT 'STRIPE_WEBHOOK',
  "traceId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "affiliate_clawback_ledger_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_clawback_ledger_stripeEventId_key"
  ON "affiliate_clawback_ledger"("stripeEventId");

CREATE INDEX IF NOT EXISTS "idx_aff_clawback_affiliate_date"
  ON "affiliate_clawback_ledger"("affiliateId", "createdAt");

CREATE INDEX IF NOT EXISTS "idx_aff_clawback_order"
  ON "affiliate_clawback_ledger"("orderId");

CREATE INDEX IF NOT EXISTS "idx_aff_clawback_type_status"
  ON "affiliate_clawback_ledger"("entryType", "status");
