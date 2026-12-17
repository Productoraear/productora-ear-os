-- CABALLO DE TROYA TOTAL — OLEADA 1 (MIGRACIÓN ESTRICTAMENTE ADITIVA)
-- Cero DROP, cero TRUNCATE, cero pérdida de datos existentes.
-- Corrección #1 & #2: Separa ClientCreditBalance (10,00 EUR) de ProviderLeadCreditAccount (5-15 créditos/lead).

-- CreateEnum
CREATE TYPE "CancellationPolicy" AS ENUM ('FLEXIBLE', 'MODERATE', 'STRICT');

-- CreateEnum
CREATE TYPE "ClientContactUnlockStatus" AS ENUM ('PENDING', 'UNLOCKED', 'CREDITED_48H', 'REDEEMED');

-- Additive columns on ServiceOffer
ALTER TABLE "ServiceOffer"
  ADD COLUMN IF NOT EXISTS "verticalScope" TEXT NOT NULL DEFAULT 'ALL',
  ADD COLUMN IF NOT EXISTS "vatRateBps" INTEGER NOT NULL DEFAULT 2100;

-- CreateTable
CREATE TABLE IF NOT EXISTS "provider_marketplace_meta" (
    "id" TEXT NOT NULL,
    "providerSlug" TEXT NOT NULL,
    "canonicalVertical" TEXT NOT NULL,
    "subsector" TEXT,
    "membershipTier" TEXT NOT NULL DEFAULT 'DIRECTORY_UNCLAIMED',
    "completionPct" INTEGER NOT NULL DEFAULT 0,
    "dailyConcurrentCapacity" INTEGER NOT NULL DEFAULT 1,
    "cancellationPolicy" "CancellationPolicy" NOT NULL DEFAULT 'MODERATE',
    "additionalProvinces" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "serviceRadiusKm" INTEGER NOT NULL DEFAULT 100,
    "hqLat" DOUBLE PRECISION,
    "hqLng" DOUBLE PRECISION,
    "stripeConnectAccountId" TEXT,
    "avgResponseMinutes" INTEGER,
    "responseRatePct" INTEGER,
    "verified2025" BOOLEAN NOT NULL DEFAULT false,
    "pausedVisibility" BOOLEAN NOT NULL DEFAULT false,
    "vatRateBps" INTEGER NOT NULL DEFAULT 2100,
    "verticalRatesJson" JSONB NOT NULL DEFAULT '{}',
    "teamProfilesJson" JSONB NOT NULL DEFAULT '[]',
    "faqMapJson" JSONB NOT NULL DEFAULT '{}',
    "facetsJson" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "provider_marketplace_meta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "vendor_endorsements" (
    "id" TEXT NOT NULL,
    "sourceProviderSlug" TEXT NOT NULL,
    "targetProviderSlug" TEXT NOT NULL,
    "relationshipType" TEXT NOT NULL DEFAULT 'RECIPROCAL_PARTNER',
    "verifiedMutual" BOOLEAN NOT NULL DEFAULT false,
    "affinityBoostPct" INTEGER NOT NULL DEFAULT 8,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_endorsements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "provider_promotions" (
    "id" TEXT NOT NULL,
    "providerSlug" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "discountType" TEXT NOT NULL DEFAULT 'PERCENT',
    "discountValue" INTEGER NOT NULL,
    "minBudgetCents" INTEGER NOT NULL DEFAULT 0,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "maxUses" INTEGER NOT NULL DEFAULT 100,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "provider_promotions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "provider_showcase_events" (
    "id" TEXT NOT NULL,
    "providerSlug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "eventType" TEXT NOT NULL DEFAULT 'OPEN_DAY',
    "eventDate" TIMESTAMP(3) NOT NULL,
    "municipality" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "maxSeats" INTEGER NOT NULL DEFAULT 20,
    "bookedSeats" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "provider_showcase_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "real_wedding_chronicles" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "leadProviderSlug" TEXT NOT NULL,
    "collaboratorSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "title" TEXT NOT NULL,
    "storySummary" TEXT NOT NULL,
    "galleryWebp" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "province" TEXT NOT NULL,
    "eventYear" INTEGER NOT NULL DEFAULT 2026,
    "published" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "real_wedding_chronicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "client_credit_balances" (
    "id" TEXT NOT NULL,
    "clientToken" TEXT NOT NULL,
    "clientEmail" TEXT,
    "balanceCents" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_credit_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "client_contact_unlocks" (
    "id" TEXT NOT NULL,
    "traceId" TEXT NOT NULL,
    "providerSlug" TEXT NOT NULL,
    "clientToken" TEXT NOT NULL,
    "clientEmail" TEXT,
    "stripeSessionId" TEXT,
    "stripePaymentIntent" TEXT,
    "amountCents" INTEGER NOT NULL DEFAULT 1000,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "status" "ClientContactUnlockStatus" NOT NULL DEFAULT 'PENDING',
    "unlockedAt" TIMESTAMP(3),
    "guaranteeDeadlineAt" TIMESTAMP(3),
    "providerRespondedAt" TIMESTAMP(3),
    "redeemedQuoteId" TEXT,
    "redeemedAt" TIMESTAMP(3),
    "walletId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_contact_unlocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "client_credit_entries" (
    "id" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "deltaCents" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "referenceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_credit_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "provider_lead_credit_accounts" (
    "id" TEXT NOT NULL,
    "providerSlug" TEXT NOT NULL,
    "creditsBalance" INTEGER NOT NULL DEFAULT 0,
    "totalPurchased" INTEGER NOT NULL DEFAULT 0,
    "totalSpent" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "provider_lead_credit_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "provider_lead_credit_entries" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "deltaCredits" INTEGER NOT NULL,
    "vertical" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "leadRef" TEXT,
    "referenceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_lead_credit_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "provider_invoice_records" (
    "id" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "fiscalYear" INTEGER NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "providerSlug" TEXT,
    "orderId" TEXT,
    "stripeSessionId" TEXT,
    "netCents" INTEGER NOT NULL,
    "vatRateBps" INTEGER NOT NULL DEFAULT 2100,
    "vatCents" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "accountingBucket" TEXT NOT NULL DEFAULT 'INTERMEDIATION_FEE',
    "integritySha256" TEXT NOT NULL,
    "verifactuPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_invoice_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "provider_marketplace_meta_providerSlug_key" ON "provider_marketplace_meta"("providerSlug");
CREATE INDEX IF NOT EXISTS "idx_pmm_vertical" ON "provider_marketplace_meta"("canonicalVertical");
CREATE INDEX IF NOT EXISTS "idx_pmm_tier" ON "provider_marketplace_meta"("membershipTier");
CREATE INDEX IF NOT EXISTS "idx_pmm_completion" ON "provider_marketplace_meta"("completionPct");

CREATE UNIQUE INDEX IF NOT EXISTS "uniq_vendor_endorsement" ON "vendor_endorsements"("sourceProviderSlug", "targetProviderSlug");
CREATE INDEX IF NOT EXISTS "idx_endorsement_source" ON "vendor_endorsements"("sourceProviderSlug");
CREATE INDEX IF NOT EXISTS "idx_endorsement_target" ON "vendor_endorsements"("targetProviderSlug");

CREATE UNIQUE INDEX IF NOT EXISTS "uniq_provider_promotion_code" ON "provider_promotions"("providerSlug", "code");
CREATE INDEX IF NOT EXISTS "idx_promo_provider_active" ON "provider_promotions"("providerSlug", "isActive");

CREATE INDEX IF NOT EXISTS "idx_showcase_provider_date" ON "provider_showcase_events"("providerSlug", "eventDate");
CREATE INDEX IF NOT EXISTS "idx_showcase_province_date" ON "provider_showcase_events"("province", "eventDate");

CREATE UNIQUE INDEX IF NOT EXISTS "real_wedding_chronicles_slug_key" ON "real_wedding_chronicles"("slug");
CREATE INDEX IF NOT EXISTS "idx_chronicle_lead" ON "real_wedding_chronicles"("leadProviderSlug");
CREATE INDEX IF NOT EXISTS "idx_chronicle_province" ON "real_wedding_chronicles"("province");

CREATE UNIQUE INDEX IF NOT EXISTS "client_credit_balances_clientToken_key" ON "client_credit_balances"("clientToken");
CREATE UNIQUE INDEX IF NOT EXISTS "client_credit_balances_clientEmail_key" ON "client_credit_balances"("clientEmail");
CREATE INDEX IF NOT EXISTS "idx_client_credit_email" ON "client_credit_balances"("clientEmail");

CREATE UNIQUE INDEX IF NOT EXISTS "client_contact_unlocks_traceId_key" ON "client_contact_unlocks"("traceId");
CREATE UNIQUE INDEX IF NOT EXISTS "client_contact_unlocks_stripeSessionId_key" ON "client_contact_unlocks"("stripeSessionId");
CREATE UNIQUE INDEX IF NOT EXISTS "client_contact_unlocks_stripePaymentIntent_key" ON "client_contact_unlocks"("stripePaymentIntent");
CREATE INDEX IF NOT EXISTS "idx_unlock_token_provider" ON "client_contact_unlocks"("clientToken", "providerSlug");
CREATE INDEX IF NOT EXISTS "idx_unlock_status_deadline" ON "client_contact_unlocks"("status", "guaranteeDeadlineAt");

CREATE UNIQUE INDEX IF NOT EXISTS "client_credit_entries_referenceId_key" ON "client_credit_entries"("referenceId");
CREATE INDEX IF NOT EXISTS "idx_client_credit_entry_wallet" ON "client_credit_entries"("walletId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "provider_lead_credit_accounts_providerSlug_key" ON "provider_lead_credit_accounts"("providerSlug");
CREATE UNIQUE INDEX IF NOT EXISTS "provider_lead_credit_entries_referenceId_key" ON "provider_lead_credit_entries"("referenceId");
CREATE INDEX IF NOT EXISTS "idx_provider_lead_credit_acct" ON "provider_lead_credit_entries"("accountId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "provider_invoice_records_invoiceNumber_key" ON "provider_invoice_records"("invoiceNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_invoice_fiscal_seq" ON "provider_invoice_records"("fiscalYear", "sequenceNumber");
CREATE INDEX IF NOT EXISTS "idx_invoice_provider_slug" ON "provider_invoice_records"("providerSlug");
CREATE INDEX IF NOT EXISTS "idx_invoice_stripe_session" ON "provider_invoice_records"("stripeSessionId");

-- AddForeignKey
ALTER TABLE "client_contact_unlocks"
  ADD CONSTRAINT "client_contact_unlocks_walletId_fkey"
  FOREIGN KEY ("walletId") REFERENCES "client_credit_balances"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "client_credit_entries"
  ADD CONSTRAINT "client_credit_entries_walletId_fkey"
  FOREIGN KEY ("walletId") REFERENCES "client_credit_balances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "provider_lead_credit_entries"
  ADD CONSTRAINT "provider_lead_credit_entries_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "provider_lead_credit_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
