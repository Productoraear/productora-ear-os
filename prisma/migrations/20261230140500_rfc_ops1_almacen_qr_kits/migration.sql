-- RFC-OPS-1 · Almacén QR, Kits, Reservas Sweep-Line, Incidencias y Subalquileres
-- 100% aditiva e idempotente (cero pérdida de datos, cero floats en dinero)

-- 1. Preparación firma SHA-256 en albaranes
ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "signatureHash" TEXT;

-- 2. Extensiones aditivas en EquipmentInventory
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "sku" TEXT;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "qrCode" TEXT;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "isSerialized" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "quantityTotal" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "minStock" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "bufferBeforeHours" INTEGER NOT NULL DEFAULT 12;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "bufferAfterHours" INTEGER NOT NULL DEFAULT 12;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "weightKg" DOUBLE PRECISION;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "powerWatts" INTEGER;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "purchaseDate" TIMESTAMP(3);
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "usefulLifeMonths" INTEGER DEFAULT 60;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "costCents" INTEGER;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "residualValueCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "dailyRateCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "replacementCents" INTEGER;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "condition" TEXT NOT NULL DEFAULT 'OK';
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "checklistOutJson" JSONB;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "checklistInJson" JSONB;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "accessoriesJson" JSONB;
ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "alternativesJson" JSONB;

CREATE UNIQUE INDEX IF NOT EXISTS "EquipmentInventory_sku_key" ON "EquipmentInventory"("sku");
CREATE UNIQUE INDEX IF NOT EXISTS "EquipmentInventory_qrCode_key" ON "EquipmentInventory"("qrCode");

-- 3. EquipmentKit & EquipmentKitItem
CREATE TABLE IF NOT EXISTS "EquipmentKit" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "dailyCents" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EquipmentKit_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "EquipmentKit_code_key" ON "EquipmentKit"("code");

CREATE TABLE IF NOT EXISTS "EquipmentKitItem" (
    "id" TEXT NOT NULL,
    "kitId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "EquipmentKitItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "EquipmentKitItem_kitId_equipmentId_key" ON "EquipmentKitItem"("kitId", "equipmentId");
CREATE INDEX IF NOT EXISTS "EquipmentKitItem_equipmentId_idx" ON "EquipmentKitItem"("equipmentId");

DO $$ BEGIN
  ALTER TABLE "EquipmentKitItem"
    ADD CONSTRAINT "EquipmentKitItem_kitId_fkey"
    FOREIGN KEY ("kitId") REFERENCES "EquipmentKit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "EquipmentKitItem"
    ADD CONSTRAINT "EquipmentKitItem_equipmentId_fkey"
    FOREIGN KEY ("equipmentId") REFERENCES "EquipmentInventory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 4. InventoryReservation
CREATE TABLE IF NOT EXISTS "InventoryReservation" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "waybillId" TEXT,
    "equipmentId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "effectiveStart" TIMESTAMP(3) NOT NULL,
    "effectiveEnd" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "statusHistoryJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InventoryReservation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "InventoryReservation_equipmentId_effectiveStart_effectiveEnd_idx"
  ON "InventoryReservation"("equipmentId", "effectiveStart", "effectiveEnd");
CREATE INDEX IF NOT EXISTS "InventoryReservation_eventId_status_idx"
  ON "InventoryReservation"("eventId", "status");

DO $$ BEGIN
  ALTER TABLE "InventoryReservation"
    ADD CONSTRAINT "InventoryReservation_equipmentId_fkey"
    FOREIGN KEY ("equipmentId") REFERENCES "EquipmentInventory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 5. EquipmentIncident
CREATE TABLE IF NOT EXISTS "EquipmentIncident" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "eventId" TEXT,
    "waybillId" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "detectedIn" TEXT NOT NULL DEFAULT 'RETURN',
    "blocksAvailability" BOOLEAN NOT NULL DEFAULT true,
    "affectedQty" INTEGER NOT NULL DEFAULT 1,
    "description" TEXT NOT NULL,
    "imageMarkersJson" JSONB,
    "estimatedCostCents" INTEGER,
    "actualCostCents" INTEGER,
    "billableCents" INTEGER,
    "chargeToClient" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EquipmentIncident_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "EquipmentIncident_code_key" ON "EquipmentIncident"("code");
CREATE INDEX IF NOT EXISTS "EquipmentIncident_equipmentId_status_blocksAvailability_idx"
  ON "EquipmentIncident"("equipmentId", "status", "blocksAvailability");

DO $$ BEGIN
  ALTER TABLE "EquipmentIncident"
    ADD CONSTRAINT "EquipmentIncident_equipmentId_fkey"
    FOREIGN KEY ("equipmentId") REFERENCES "EquipmentInventory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 6. SubrentalOrder
CREATE TABLE IF NOT EXISTS "SubrentalOrder" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "providerFichaKey" TEXT,
    "supplierName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "supplierCostCents" INTEGER NOT NULL,
    "pickupAt" TIMESTAMP(3) NOT NULL,
    "returnAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'TO_RECEIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SubrentalOrder_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "SubrentalOrder_eventId_status_idx" ON "SubrentalOrder"("eventId", "status");
CREATE INDEX IF NOT EXISTS "SubrentalOrder_equipmentId_pickupAt_returnAt_idx"
  ON "SubrentalOrder"("equipmentId", "pickupAt", "returnAt");

DO $$ BEGIN
  ALTER TABLE "SubrentalOrder"
    ADD CONSTRAINT "SubrentalOrder_equipmentId_fkey"
    FOREIGN KEY ("equipmentId") REFERENCES "EquipmentInventory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
