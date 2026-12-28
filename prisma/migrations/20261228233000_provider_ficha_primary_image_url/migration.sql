-- Additive nullable column for real verified vendor primary image URL (no stock URLs)
ALTER TABLE "ProviderFicha" ADD COLUMN IF NOT EXISTS "primaryImageUrl" TEXT;
