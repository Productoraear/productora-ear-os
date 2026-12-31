-- RFC-OPS-3: Multi-Tenant Rental ERP (RentalOrganization + RentalMember + tenantId)
-- 100% aditiva y retrocompatible con todos los registros existentes (default 'ear-core').

CREATE TABLE IF NOT EXISTS "RentalOrganization" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "cif" TEXT,
  "planTier" TEXT NOT NULL DEFAULT 'STARTER',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalOrganization_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalOrganization_slug_key" ON "RentalOrganization"("slug");

CREATE TABLE IF NOT EXISTS "RentalMember" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "userId" TEXT,
  "email" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'OPERATOR',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalMember_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalMember_organizationId_email_key" ON "RentalMember"("organizationId", "email");
CREATE INDEX IF NOT EXISTS "RentalMember_userId_idx" ON "RentalMember"("userId");
CREATE INDEX IF NOT EXISTS "RentalMember_email_idx" ON "RentalMember"("email");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'RentalMember_organizationId_fkey'
  ) THEN
    ALTER TABLE "RentalMember"
      ADD CONSTRAINT "RentalMember_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "RentalOrganization"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

INSERT INTO "RentalOrganization" ("id", "slug", "name", "planTier", "isActive")
VALUES ('ear-core', 'ear-core', 'Productora EAR', 'SOVEREIGN', true)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "RentalMember" ("id", "organizationId", "email", "role", "isActive")
VALUES ('ear-core-owner', 'ear-core', 'productoraear@gmail.com', 'OWNER', true)
ON CONFLICT ("organizationId", "email") DO NOTHING;

ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT 'ear-core';
CREATE INDEX IF NOT EXISTS "EquipmentInventory_tenantId_idx" ON "EquipmentInventory"("tenantId");

ALTER TABLE "EquipmentKit" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT 'ear-core';
CREATE INDEX IF NOT EXISTS "EquipmentKit_tenantId_idx" ON "EquipmentKit"("tenantId");

ALTER TABLE "InventoryReservation" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT 'ear-core';
CREATE INDEX IF NOT EXISTS "InventoryReservation_tenantId_idx" ON "InventoryReservation"("tenantId");

ALTER TABLE "EquipmentIncident" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT 'ear-core';
CREATE INDEX IF NOT EXISTS "EquipmentIncident_tenantId_idx" ON "EquipmentIncident"("tenantId");

ALTER TABLE "SubrentalOrder" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT 'ear-core';
CREATE INDEX IF NOT EXISTS "SubrentalOrder_tenantId_idx" ON "SubrentalOrder"("tenantId");

ALTER TABLE "fleetUnit" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT 'ear-core';
CREATE INDEX IF NOT EXISTS "fleetUnit_tenantId_idx" ON "fleetUnit"("tenantId");

ALTER TABLE "waybill" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT 'ear-core';
CREATE INDEX IF NOT EXISTS "waybill_tenantId_idx" ON "waybill"("tenantId");
