-- RFC-OPS-8: Colecciones jerarquicas, SerializedItem individual, BulkStockEntry,
-- StockAddition, StockCount, StockTransfer, RentalSpace, WarehouseLocation y ResourceUnavailability.
-- 100% aditiva e idempotente. Importes en centimos enteros (INTEGER).

ALTER TABLE "EquipmentInventory"
  ADD COLUMN IF NOT EXISTS "itemType" TEXT NOT NULL DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS "collectionId" TEXT,
  ADD COLUMN IF NOT EXISTS "bufferBeforeUnit" TEXT NOT NULL DEFAULT 'hour',
  ADD COLUMN IF NOT EXISTS "bufferAfterUnit" TEXT NOT NULL DEFAULT 'hour',
  ADD COLUMN IF NOT EXISTS "lengthCm" INTEGER,
  ADD COLUMN IF NOT EXISTS "widthCm" INTEGER,
  ADD COLUMN IF NOT EXISTS "heightCm" INTEGER,
  ADD COLUMN IF NOT EXISTS "volumeM3" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "salePriceCents" INTEGER,
  ADD COLUMN IF NOT EXISTS "depositValueCents" INTEGER;

CREATE INDEX IF NOT EXISTS "EquipmentInventory_tenantId_collectionId_idx" ON "EquipmentInventory"("tenantId", "collectionId");

ALTER TABLE "EquipmentKit"
  ADD COLUMN IF NOT EXISTS "collectionId" TEXT,
  ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;

CREATE TABLE IF NOT EXISTS "RentalCollection" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "entityType" TEXT NOT NULL DEFAULT 'item',
  "parentId" TEXT,
  "depth" INTEGER NOT NULL DEFAULT 0,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "checklistOutJson" JSONB,
  "checklistInJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalCollection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalCollection_tenantId_entityType_path_key" ON "RentalCollection"("tenantId", "entityType", "path");
CREATE INDEX IF NOT EXISTS "RentalCollection_tenantId_idx" ON "RentalCollection"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalCollection_tenantId_entityType_parentId_idx" ON "RentalCollection"("tenantId", "entityType", "parentId");

CREATE TABLE IF NOT EXISTS "RentalSpace" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "internalReference" TEXT,
  "isWarehouse" BOOLEAN NOT NULL DEFAULT false,
  "collectionId" TEXT,
  "building" TEXT,
  "floor" INTEGER,
  "locationLabel" TEXT,
  "description" TEXT,
  "capacity" INTEGER,
  "areaM2" DOUBLE PRECISION,
  "dimensions" TEXT,
  "amenitiesJson" JSONB,
  "equipmentsJson" JSONB,
  "dailyRateCents" INTEGER NOT NULL DEFAULT 0,
  "depositValueCents" INTEGER NOT NULL DEFAULT 0,
  "insuranceEnabled" BOOLEAN NOT NULL DEFAULT false,
  "discountEnabled" BOOLEAN NOT NULL DEFAULT true,
  "bufferBeforeHours" INTEGER NOT NULL DEFAULT 0,
  "bufferAfterHours" INTEGER NOT NULL DEFAULT 0,
  "bufferBeforeUnit" TEXT NOT NULL DEFAULT 'hour',
  "bufferAfterUnit" TEXT NOT NULL DEFAULT 'hour',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalSpace_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalSpace_tenantId_name_key" ON "RentalSpace"("tenantId", "name");
CREATE INDEX IF NOT EXISTS "RentalSpace_tenantId_idx" ON "RentalSpace"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalSpace_tenantId_isWarehouse_isActive_idx" ON "RentalSpace"("tenantId", "isWarehouse", "isActive");

CREATE TABLE IF NOT EXISTS "WarehouseLocation" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "spaceId" TEXT NOT NULL,
  "aisle" TEXT NOT NULL,
  "rack" TEXT NOT NULL,
  "level" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WarehouseLocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WarehouseLocation_tenantId_spaceId_code_key" ON "WarehouseLocation"("tenantId", "spaceId", "code");
CREATE INDEX IF NOT EXISTS "WarehouseLocation_tenantId_idx" ON "WarehouseLocation"("tenantId");
CREATE INDEX IF NOT EXISTS "WarehouseLocation_tenantId_spaceId_idx" ON "WarehouseLocation"("tenantId", "spaceId");

CREATE TABLE IF NOT EXISTS "SerializedItem" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "equipmentId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "serialNumber" TEXT,
  "status" TEXT NOT NULL DEFAULT 'available',
  "condition" TEXT NOT NULL DEFAULT 'OK',
  "inventoryType" TEXT NOT NULL DEFAULT 'rental',
  "variantName" TEXT,
  "warehouseId" TEXT,
  "locationId" TEXT,
  "currentOrderId" TEXT,
  "purchaseDate" TIMESTAMP(3),
  "depreciationStartDate" TIMESTAMP(3),
  "usefulLifeMonths" INTEGER DEFAULT 60,
  "costCents" INTEGER,
  "residualValueCents" INTEGER NOT NULL DEFAULT 0,
  "ownedPercentBps" INTEGER NOT NULL DEFAULT 10000,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SerializedItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SerializedItem_tenantId_code_key" ON "SerializedItem"("tenantId", "code");
CREATE INDEX IF NOT EXISTS "SerializedItem_tenantId_idx" ON "SerializedItem"("tenantId");
CREATE INDEX IF NOT EXISTS "SerializedItem_tenantId_equipmentId_status_idx" ON "SerializedItem"("tenantId", "equipmentId", "status");
CREATE INDEX IF NOT EXISTS "SerializedItem_tenantId_warehouseId_idx" ON "SerializedItem"("tenantId", "warehouseId");

CREATE TABLE IF NOT EXISTS "BulkStockEntry" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "equipmentId" TEXT NOT NULL,
  "spaceId" TEXT NOT NULL,
  "locationId" TEXT,
  "variantName" TEXT NOT NULL DEFAULT 'DEFAULT',
  "stockType" TEXT NOT NULL DEFAULT 'rental',
  "quantity" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BulkStockEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BulkStockEntry_tenantId_equipmentId_spaceId_variantName_sto_key" ON "BulkStockEntry"("tenantId", "equipmentId", "spaceId", "variantName", "stockType");
CREATE INDEX IF NOT EXISTS "BulkStockEntry_tenantId_idx" ON "BulkStockEntry"("tenantId");
CREATE INDEX IF NOT EXISTS "BulkStockEntry_tenantId_equipmentId_idx" ON "BulkStockEntry"("tenantId", "equipmentId");
CREATE INDEX IF NOT EXISTS "BulkStockEntry_tenantId_spaceId_idx" ON "BulkStockEntry"("tenantId", "spaceId");

CREATE TABLE IF NOT EXISTS "StockAddition" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "equipmentId" TEXT NOT NULL,
  "spaceId" TEXT NOT NULL,
  "locationId" TEXT,
  "quantity" INTEGER NOT NULL,
  "unitCostCents" INTEGER NOT NULL DEFAULT 0,
  "reason" TEXT NOT NULL DEFAULT 'Entrada manual',
  "referenceCode" TEXT,
  "actorEmail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockAddition_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "StockAddition_tenantId_idx" ON "StockAddition"("tenantId");
CREATE INDEX IF NOT EXISTS "StockAddition_tenantId_equipmentId_createdAt_idx" ON "StockAddition"("tenantId", "equipmentId", "createdAt");

CREATE TABLE IF NOT EXISTS "StockCount" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "equipmentId" TEXT NOT NULL,
  "spaceId" TEXT NOT NULL,
  "expectedQty" INTEGER NOT NULL,
  "countedQty" INTEGER NOT NULL,
  "deltaQty" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "actorEmail" TEXT,
  "countedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockCount_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "StockCount_tenantId_idx" ON "StockCount"("tenantId");
CREATE INDEX IF NOT EXISTS "StockCount_tenantId_equipmentId_countedAt_idx" ON "StockCount"("tenantId", "equipmentId", "countedAt");

CREATE TABLE IF NOT EXISTS "StockTransfer" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "code" TEXT NOT NULL,
  "equipmentId" TEXT NOT NULL,
  "fromSpaceId" TEXT NOT NULL,
  "toSpaceId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'completed',
  "notes" TEXT,
  "transferredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorEmail" TEXT,
  CONSTRAINT "StockTransfer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StockTransfer_tenantId_code_key" ON "StockTransfer"("tenantId", "code");
CREATE INDEX IF NOT EXISTS "StockTransfer_tenantId_idx" ON "StockTransfer"("tenantId");
CREATE INDEX IF NOT EXISTS "StockTransfer_tenantId_equipmentId_idx" ON "StockTransfer"("tenantId", "equipmentId");

CREATE TABLE IF NOT EXISTS "ResourceUnavailability" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "resourceType" TEXT NOT NULL,
  "resourceId" TEXT NOT NULL,
  "resourceName" TEXT,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "state" TEXT NOT NULL DEFAULT 'active',
  "absenceType" TEXT NOT NULL DEFAULT 'maintenance',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ResourceUnavailability_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ResourceUnavailability_tenantId_idx" ON "ResourceUnavailability"("tenantId");
CREATE INDEX IF NOT EXISTS "ResourceUnavailability_tenantId_resourceType_resourceId_sta_idx" ON "ResourceUnavailability"("tenantId", "resourceType", "resourceId", "state");
CREATE INDEX IF NOT EXISTS "ResourceUnavailability_tenantId_startsAt_endsAt_idx" ON "ResourceUnavailability"("tenantId", "startsAt", "endsAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EquipmentInventory_collectionId_fkey') THEN
    ALTER TABLE "EquipmentInventory"
      ADD CONSTRAINT "EquipmentInventory_collectionId_fkey"
      FOREIGN KEY ("collectionId") REFERENCES "RentalCollection"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalCollection_parentId_fkey') THEN
    ALTER TABLE "RentalCollection"
      ADD CONSTRAINT "RentalCollection_parentId_fkey"
      FOREIGN KEY ("parentId") REFERENCES "RentalCollection"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalSpace_collectionId_fkey') THEN
    ALTER TABLE "RentalSpace"
      ADD CONSTRAINT "RentalSpace_collectionId_fkey"
      FOREIGN KEY ("collectionId") REFERENCES "RentalCollection"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WarehouseLocation_spaceId_fkey') THEN
    ALTER TABLE "WarehouseLocation"
      ADD CONSTRAINT "WarehouseLocation_spaceId_fkey"
      FOREIGN KEY ("spaceId") REFERENCES "RentalSpace"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SerializedItem_equipmentId_fkey') THEN
    ALTER TABLE "SerializedItem"
      ADD CONSTRAINT "SerializedItem_equipmentId_fkey"
      FOREIGN KEY ("equipmentId") REFERENCES "EquipmentInventory"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BulkStockEntry_equipmentId_fkey') THEN
    ALTER TABLE "BulkStockEntry"
      ADD CONSTRAINT "BulkStockEntry_equipmentId_fkey"
      FOREIGN KEY ("equipmentId") REFERENCES "EquipmentInventory"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BulkStockEntry_spaceId_fkey') THEN
    ALTER TABLE "BulkStockEntry"
      ADD CONSTRAINT "BulkStockEntry_spaceId_fkey"
      FOREIGN KEY ("spaceId") REFERENCES "RentalSpace"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockAddition_equipmentId_fkey') THEN
    ALTER TABLE "StockAddition"
      ADD CONSTRAINT "StockAddition_equipmentId_fkey"
      FOREIGN KEY ("equipmentId") REFERENCES "EquipmentInventory"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockCount_equipmentId_fkey') THEN
    ALTER TABLE "StockCount"
      ADD CONSTRAINT "StockCount_equipmentId_fkey"
      FOREIGN KEY ("equipmentId") REFERENCES "EquipmentInventory"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransfer_equipmentId_fkey') THEN
    ALTER TABLE "StockTransfer"
      ADD CONSTRAINT "StockTransfer_equipmentId_fkey"
      FOREIGN KEY ("equipmentId") REFERENCES "EquipmentInventory"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
