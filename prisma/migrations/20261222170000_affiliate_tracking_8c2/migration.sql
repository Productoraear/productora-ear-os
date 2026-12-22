-- RFC-005 · Bloque 8C.2: Tracking First-Party (ClickID, Sub1..Sub5, Modelos de Atribución)
-- Estrictamente aditiva: 0 DROP, 0 alteraciones destructivas.

ALTER TABLE "affiliate_campaigns"
  ADD COLUMN IF NOT EXISTS "attributionModel" TEXT NOT NULL DEFAULT 'LAST_CLICK',
  ADD COLUMN IF NOT EXISTS "windowDays" INTEGER NOT NULL DEFAULT 90;

ALTER TABLE "affiliate_clicks"
  ADD COLUMN IF NOT EXISTS "clickId" TEXT,
  ADD COLUMN IF NOT EXISTS "sub1" TEXT,
  ADD COLUMN IF NOT EXISTS "sub2" TEXT,
  ADD COLUMN IF NOT EXISTS "sub3" TEXT,
  ADD COLUMN IF NOT EXISTS "sub4" TEXT,
  ADD COLUMN IF NOT EXISTS "sub5" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "affiliate_clicks_clickId_key"
  ON "affiliate_clicks"("clickId");

CREATE INDEX IF NOT EXISTS "idx_aff_click_campaign_date"
  ON "affiliate_clicks"("campaignId", "createdAt");
