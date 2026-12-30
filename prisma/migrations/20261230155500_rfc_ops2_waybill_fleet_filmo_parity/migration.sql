-- RFC-OPS-2 · Paridad Filmo OS en albaranes (checklists, firma, rentabilidad) y flota ITV
-- 100% aditiva e idempotente (cero pérdida de datos, cero floats en dinero)

-- 1. Extensiones aditivas en "waybill"
ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "checklistOutJson" JSONB;
ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "checklistInJson" JSONB;
ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "signatureDataUrl" TEXT;
ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "signedAt" TIMESTAMP(3);
ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "signerName" TEXT;
ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "qrScanLogJson" JSONB;
ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "revenueCents" INTEGER;
ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "externalCostCents" INTEGER;
ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "internalCostCents" INTEGER;

-- 2. Extensiones aditivas en "fleetUnit"
ALTER TABLE "fleetUnit" ADD COLUMN IF NOT EXISTS "name" TEXT;
ALTER TABLE "fleetUnit" ADD COLUMN IF NOT EXISTS "registrationNumber" TEXT;
ALTER TABLE "fleetUnit" ADD COLUMN IF NOT EXISTS "payloadKg" INTEGER;
ALTER TABLE "fleetUnit" ADD COLUMN IF NOT EXISTS "seats" INTEGER;
ALTER TABLE "fleetUnit" ADD COLUMN IF NOT EXISTS "costPerKmCents" INTEGER;
ALTER TABLE "fleetUnit" ADD COLUMN IF NOT EXISTS "nextItvDate" TIMESTAMP(3);
