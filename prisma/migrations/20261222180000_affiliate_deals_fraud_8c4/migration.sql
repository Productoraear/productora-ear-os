-- RFC-005 · Bloque 8C.4: Deal Registration B2B/B2G, Contratos Versionados y Antifraude Activo
-- Estrictamente aditiva: 0 DROP, 0 alteraciones destructivas.

ALTER TABLE "affiliate_campaigns"
  ADD COLUMN IF NOT EXISTS "requiresContract" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "affiliate_deal_registrations" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "vertical" TEXT NOT NULL,
  "organizationName" TEXT NOT NULL,
  "leadDedupeHash" TEXT NOT NULL,
  "contactMasked" TEXT NOT NULL,
  "estimatedBudgetCents" INTEGER NOT NULL,
  "b2gThresholdAlert" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
  "protectionDays" INTEGER NOT NULL DEFAULT 90,
  "protectedUntil" TIMESTAMP(3),
  "linkedOrderId" TEXT,
  "decisionReason" TEXT,
  "decidedBy" TEXT,
  "decidedAt" TIMESTAMP(3),
  "traceId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "affiliate_deal_registrations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_aff_deal_hash_status"
  ON "affiliate_deal_registrations"("leadDedupeHash", "status");
CREATE INDEX IF NOT EXISTS "idx_aff_deal_affiliate_date"
  ON "affiliate_deal_registrations"("affiliateId", "createdAt");
CREATE INDEX IF NOT EXISTS "idx_aff_deal_status_until"
  ON "affiliate_deal_registrations"("status", "protectedUntil");

CREATE TABLE IF NOT EXISTS "affiliate_contract_versions" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT,
  "termsVersion" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "bodyText" TEXT NOT NULL,
  "bodySha256" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "affiliate_contract_versions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_contract_versions_termsVersion_key"
  ON "affiliate_contract_versions"("termsVersion");
CREATE INDEX IF NOT EXISTS "idx_aff_contract_campaign_active"
  ON "affiliate_contract_versions"("campaignId", "isActive");

CREATE TABLE IF NOT EXISTS "affiliate_contract_acceptances" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "termsVersion" TEXT NOT NULL,
  "contractSha256" TEXT NOT NULL,
  "ipHash" TEXT NOT NULL,
  "userAgent" TEXT,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "affiliate_contract_acceptances_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "uniq_aff_contract_acceptance"
  ON "affiliate_contract_acceptances"("affiliateId", "termsVersion");
CREATE INDEX IF NOT EXISTS "idx_aff_contract_acc_version"
  ON "affiliate_contract_acceptances"("termsVersion");
