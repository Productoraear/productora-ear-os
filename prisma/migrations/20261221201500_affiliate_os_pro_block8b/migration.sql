-- RFC-008 · BLOQUE 8B: Affiliate OS Pro (STRICTLY ADDITIVE, ZERO DROPS)

CREATE TABLE IF NOT EXISTS "affiliate_campaigns" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "vertical" TEXT NOT NULL,
  "visibility" TEXT NOT NULL DEFAULT 'PUBLIC',
  "inviteToken" TEXT,
  "commissionType" TEXT NOT NULL DEFAULT 'PERCENT_BPS',
  "commissionValue" INTEGER NOT NULL DEFAULT 1000,
  "recurrenceBps" INTEGER NOT NULL DEFAULT 500,
  "cookieDays" INTEGER NOT NULL DEFAULT 90,
  "holdHours" INTEGER NOT NULL DEFAULT 48,
  "minTier" TEXT NOT NULL DEFAULT 'BRONZE',
  "minHealthScore" INTEGER NOT NULL DEFAULT 0,
  "requireKyc" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "affiliate_campaigns_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_campaigns_slug_key" ON "affiliate_campaigns"("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_campaigns_inviteToken_key" ON "affiliate_campaigns"("inviteToken");
CREATE INDEX IF NOT EXISTS "idx_aff_campaign_vertical_active" ON "affiliate_campaigns"("vertical", "isActive");
CREATE INDEX IF NOT EXISTS "idx_aff_campaign_visibility" ON "affiliate_campaigns"("visibility");

CREATE TABLE IF NOT EXISTS "affiliate_rules" (
  "id" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "commissionType" TEXT NOT NULL DEFAULT 'PERCENT_BPS',
  "commissionValue" INTEGER NOT NULL DEFAULT 1000,
  "maxCents" INTEGER,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "affiliate_rules_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_aff_rule_target" ON "affiliate_rules"("targetType", "targetId");
CREATE INDEX IF NOT EXISTS "idx_aff_rule_type_active" ON "affiliate_rules"("targetType", "isActive");

CREATE TABLE IF NOT EXISTS "affiliate_clicks" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "campaignId" TEXT,
  "subId1" TEXT,
  "subId2" TEXT,
  "channel" TEXT NOT NULL DEFAULT 'web',
  "ipHash" TEXT NOT NULL,
  "landingPath" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "affiliate_clicks_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_aff_click_affiliate_date" ON "affiliate_clicks"("affiliateId", "createdAt");
CREATE INDEX IF NOT EXISTS "idx_aff_click_ip_hash_dedup" ON "affiliate_clicks"("ipHash", "affiliateId", "createdAt");

CREATE TABLE IF NOT EXISTS "affiliate_coupons" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "discountType" TEXT NOT NULL DEFAULT 'FIXED_CENTS',
  "discountValue" INTEGER NOT NULL DEFAULT 0,
  "minBudgetCents" INTEGER NOT NULL DEFAULT 0,
  "respectsEdwinFloor" BOOLEAN NOT NULL DEFAULT true,
  "usedCount" INTEGER NOT NULL DEFAULT 0,
  "maxUses" INTEGER NOT NULL DEFAULT 100,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "affiliate_coupons_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_coupons_code_key" ON "affiliate_coupons"("code");
CREATE INDEX IF NOT EXISTS "idx_aff_coupon_affiliate_active" ON "affiliate_coupons"("affiliateId", "isActive");

CREATE TABLE IF NOT EXISTS "affiliate_lifetime_links" (
  "id" TEXT NOT NULL,
  "customerHash" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "sourceOrderId" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "unlinkedAt" TIMESTAMP(3),
  "unlinkedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "affiliate_lifetime_links_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_lifetime_links_customerHash_key" ON "affiliate_lifetime_links"("customerHash");
CREATE INDEX IF NOT EXISTS "idx_aff_lifetime_affiliate_active" ON "affiliate_lifetime_links"("affiliateId", "isActive");

CREATE TABLE IF NOT EXISTS "affiliate_order_attributions" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "affiliateId" TEXT,
  "source" TEXT NOT NULL,
  "notCreditedReason" TEXT,
  "commissionCents" INTEGER NOT NULL DEFAULT 0,
  "tierSnapshot" TEXT NOT NULL DEFAULT 'BRONZE',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "holdUntil" TIMESTAMP(3),
  "lockedAt" TIMESTAMP(3),
  "lockedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "affiliate_order_attributions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_order_attributions_orderId_key" ON "affiliate_order_attributions"("orderId");
CREATE INDEX IF NOT EXISTS "idx_aff_attr_affiliate_status" ON "affiliate_order_attributions"("affiliateId", "status");
CREATE INDEX IF NOT EXISTS "idx_aff_attr_status_hold" ON "affiliate_order_attributions"("status", "holdUntil");

CREATE TABLE IF NOT EXISTS "affiliate_assets" (
  "id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "bodyOrHtml" TEXT NOT NULL,
  "shortcodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "campaignId" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "affiliate_assets_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_aff_asset_type_active" ON "affiliate_assets"("type", "isActive");
CREATE INDEX IF NOT EXISTS "idx_aff_asset_campaign" ON "affiliate_assets"("campaignId");

CREATE TABLE IF NOT EXISTS "affiliate_fraud_flags" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT,
  "orderId" TEXT,
  "flagType" TEXT NOT NULL,
  "trustScore" INTEGER NOT NULL DEFAULT 0,
  "traceId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "resolved" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "affiliate_fraud_flags_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_aff_fraud_affiliate_type" ON "affiliate_fraud_flags"("affiliateId", "flagType", "resolved");
CREATE INDEX IF NOT EXISTS "idx_aff_fraud_trace" ON "affiliate_fraud_flags"("traceId");

CREATE TABLE IF NOT EXISTS "affiliate_activity_logs" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT,
  "orderId" TEXT,
  "action" TEXT NOT NULL,
  "actor" TEXT NOT NULL DEFAULT 'SYSTEM',
  "traceId" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "affiliate_activity_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_aff_activity_affiliate_date" ON "affiliate_activity_logs"("affiliateId", "createdAt");
CREATE INDEX IF NOT EXISTS "idx_aff_activity_order" ON "affiliate_activity_logs"("orderId");

CREATE TABLE IF NOT EXISTS "affiliate_inbound_commissions" (
  "id" TEXT NOT NULL,
  "partnerName" TEXT NOT NULL,
  "programUrl" TEXT,
  "referenceCode" TEXT NOT NULL,
  "orderRef" TEXT,
  "commissionCents" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "paidAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "affiliate_inbound_commissions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_aff_inbound_status" ON "affiliate_inbound_commissions"("status");
