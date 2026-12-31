-- RFC-OPS-5: Compras, Facturas Proveedor, Consignas y Bajas de Equipo (Multi-Tenant)
-- 100% aditiva e idempotente. Todos los importes en centimos enteros (INTEGER).

ALTER TABLE "EquipmentInventory" ADD COLUMN IF NOT EXISTS "consignedUnits" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "PurchaseOrder" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "type" TEXT NOT NULL DEFAULT 'STOCK_PURCHASE',
  "providerFichaKey" TEXT,
  "supplierName" TEXT NOT NULL,
  "equipmentId" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "sourceIncidentId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "approvedNetCents" INTEGER NOT NULL DEFAULT 0,
  "approvedGrossCents" INTEGER NOT NULL DEFAULT 0,
  "receivedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrder_code_key" ON "PurchaseOrder"("code");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_tenantId_idx" ON "PurchaseOrder"("tenantId");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_tenantId_status_idx" ON "PurchaseOrder"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_tenantId_type_idx" ON "PurchaseOrder"("tenantId", "type");

CREATE TABLE IF NOT EXISTS "SupplierInvoice" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "purchaseOrderId" TEXT,
  "invoiceNumber" TEXT NOT NULL,
  "supplierName" TEXT NOT NULL,
  "netCents" INTEGER NOT NULL,
  "taxCents" INTEGER NOT NULL,
  "grossCents" INTEGER NOT NULL,
  "dueDate" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "paymentStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "paidAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierInvoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SupplierInvoice_tenantId_invoiceNumber_key" ON "SupplierInvoice"("tenantId", "invoiceNumber");
CREATE INDEX IF NOT EXISTS "SupplierInvoice_tenantId_idx" ON "SupplierInvoice"("tenantId");
CREATE INDEX IF NOT EXISTS "SupplierInvoice_tenantId_status_paymentStatus_idx" ON "SupplierInvoice"("tenantId", "status", "paymentStatus");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SupplierInvoice_purchaseOrderId_fkey'
  ) THEN
    ALTER TABLE "SupplierInvoice"
      ADD CONSTRAINT "SupplierInvoice_purchaseOrderId_fkey"
      FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "EquipmentDisposal" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "equipmentId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "proceedsCents" INTEGER NOT NULL DEFAULT 0,
  "netBookValueAtDisposalCents" INTEGER NOT NULL DEFAULT 0,
  "disposalResultCents" INTEGER NOT NULL DEFAULT 0,
  "disposedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EquipmentDisposal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "EquipmentDisposal_tenantId_idx" ON "EquipmentDisposal"("tenantId");
CREATE INDEX IF NOT EXISTS "EquipmentDisposal_tenantId_equipmentId_idx" ON "EquipmentDisposal"("tenantId", "equipmentId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'EquipmentDisposal_equipmentId_fkey'
  ) THEN
    ALTER TABLE "EquipmentDisposal"
      ADD CONSTRAINT "EquipmentDisposal_equipmentId_fkey"
      FOREIGN KEY ("equipmentId") REFERENCES "EquipmentInventory"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
