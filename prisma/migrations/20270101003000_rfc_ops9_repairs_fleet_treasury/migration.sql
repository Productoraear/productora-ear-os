-- RFC-OPS-9: Incidencias Kanban + RepairTickets, Flota extendida, Compras multi-linea,
-- Consignaciones, Arqueos de caja, Prevision tesoreria, Metodos de pago y Plan contable.
-- 100% aditiva e idempotente. Importes en centimos enteros (INTEGER).

ALTER TABLE "fleetUnit"
  ADD COLUMN IF NOT EXISTS "widthCm" INTEGER,
  ADD COLUMN IF NOT EXISTS "heightCm" INTEGER,
  ADD COLUMN IF NOT EXISTS "lengthCm" INTEGER,
  ADD COLUMN IF NOT EXISTS "areaM2" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "internalCostCents" INTEGER,
  ADD COLUMN IF NOT EXISTS "fixedRateCents" INTEGER,
  ADD COLUMN IF NOT EXISTS "subrentalCostCents" INTEGER,
  ADD COLUMN IF NOT EXISTS "collectionId" TEXT,
  ADD COLUMN IF NOT EXISTS "showInPlanner" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "tagsJson" JSONB;

ALTER TABLE "EquipmentIncident"
  ADD COLUMN IF NOT EXISTS "scope" TEXT NOT NULL DEFAULT 'item',
  ADD COLUMN IF NOT EXISTS "priority" TEXT NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS "incidentType" TEXT NOT NULL DEFAULT 'damage',
  ADD COLUMN IF NOT EXISTS "serializedItemId" TEXT,
  ADD COLUMN IF NOT EXISTS "spaceId" TEXT,
  ADD COLUMN IF NOT EXISTS "vehicleId" TEXT,
  ADD COLUMN IF NOT EXISTS "orderId" TEXT,
  ADD COLUMN IF NOT EXISTS "orderLineId" TEXT,
  ADD COLUMN IF NOT EXISTS "projectId" TEXT,
  ADD COLUMN IF NOT EXISTS "dueDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "clientVisible" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "reminderEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "annotationsJson" JSONB;

ALTER TABLE "PurchaseOrder"
  ADD COLUMN IF NOT EXISTS "customTypeId" TEXT,
  ADD COLUMN IF NOT EXISTS "orderId" TEXT,
  ADD COLUMN IF NOT EXISTS "projectId" TEXT,
  ADD COLUMN IF NOT EXISTS "repairTicketId" TEXT,
  ADD COLUMN IF NOT EXISTS "supplierQuoteRef" TEXT,
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'EUR',
  ADD COLUMN IF NOT EXISTS "exchangeRateBps" INTEGER NOT NULL DEFAULT 10000,
  ADD COLUMN IF NOT EXISTS "isLocked" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "SupplierInvoice"
  ADD COLUMN IF NOT EXISTS "supplierInvoiceNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "isLocked" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "accountingDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "purchaseRequestId" TEXT,
  ADD COLUMN IF NOT EXISTS "orderId" TEXT,
  ADD COLUMN IF NOT EXISTS "projectId" TEXT,
  ADD COLUMN IF NOT EXISTS "ledgerBreakdownJson" JSONB,
  ADD COLUMN IF NOT EXISTS "voidedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "voidReason" TEXT;

ALTER TABLE "TreasuryAccount"
  ADD COLUMN IF NOT EXISTS "accountType" TEXT NOT NULL DEFAULT 'bank',
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'EUR',
  ADD COLUMN IF NOT EXISTS "accountStatus" TEXT NOT NULL DEFAULT 'active';

CREATE TABLE IF NOT EXISTS "IncidentComment" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "incidentId" TEXT NOT NULL,
  "authorName" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "IncidentComment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "IncidentComment_tenantId_idx" ON "IncidentComment"("tenantId");
CREATE INDEX IF NOT EXISTS "IncidentComment_tenantId_incidentId_idx" ON "IncidentComment"("tenantId", "incidentId");

CREATE TABLE IF NOT EXISTS "RepairTicket" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "ticketNumber" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "orderId" TEXT,
  "projectId" TEXT,
  "contactName" TEXT NOT NULL,
  "contactNif" TEXT,
  "subTotalCents" INTEGER NOT NULL DEFAULT 0,
  "taxTotalCents" INTEGER NOT NULL DEFAULT 0,
  "totalCents" INTEGER NOT NULL DEFAULT 0,
  "taxKind" TEXT NOT NULL DEFAULT 'IVA_21',
  "sourceIncidentIdsJson" JSONB,
  "convertedInvoiceId" TEXT,
  "convertedQuoteId" TEXT,
  "convertedPurchaseOrderId" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RepairTicket_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RepairTicket_tenantId_ticketNumber_key" ON "RepairTicket"("tenantId", "ticketNumber");
CREATE INDEX IF NOT EXISTS "RepairTicket_tenantId_idx" ON "RepairTicket"("tenantId");
CREATE INDEX IF NOT EXISTS "RepairTicket_tenantId_status_idx" ON "RepairTicket"("tenantId", "status");

CREATE TABLE IF NOT EXISTS "RepairTicketLine" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "ticketId" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "unitPriceCents" INTEGER NOT NULL DEFAULT 0,
  "lineTotalCents" INTEGER NOT NULL DEFAULT 0,
  "incidentId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RepairTicketLine_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "RepairTicketLine_tenantId_idx" ON "RepairTicketLine"("tenantId");
CREATE INDEX IF NOT EXISTS "RepairTicketLine_tenantId_ticketId_idx" ON "RepairTicketLine"("tenantId", "ticketId");

CREATE TABLE IF NOT EXISTS "VehicleServiceLog" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "vehicleId" TEXT NOT NULL,
  "serviceDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "serviceType" TEXT NOT NULL DEFAULT 'maintenance',
  "costCents" INTEGER NOT NULL DEFAULT 0,
  "odometerKm" INTEGER,
  "provider" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VehicleServiceLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "VehicleServiceLog_tenantId_idx" ON "VehicleServiceLog"("tenantId");
CREATE INDEX IF NOT EXISTS "VehicleServiceLog_tenantId_vehicleId_serviceDate_idx" ON "VehicleServiceLog"("tenantId", "vehicleId", "serviceDate");

CREATE TABLE IF NOT EXISTS "PurchaseRequest" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "requestNumber" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "supplierName" TEXT,
  "equipmentId" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "estNetCents" INTEGER NOT NULL DEFAULT 0,
  "orderId" TEXT,
  "projectId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'open',
  "convertedPoId" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseRequest_tenantId_requestNumber_key" ON "PurchaseRequest"("tenantId", "requestNumber");
CREATE INDEX IF NOT EXISTS "PurchaseRequest_tenantId_idx" ON "PurchaseRequest"("tenantId");
CREATE INDEX IF NOT EXISTS "PurchaseRequest_tenantId_status_idx" ON "PurchaseRequest"("tenantId", "status");

CREATE TABLE IF NOT EXISTS "PurchaseOrderLine" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "purchaseOrderId" TEXT NOT NULL,
  "lineType" TEXT NOT NULL DEFAULT 'STOCK_PURCHASE',
  "description" TEXT NOT NULL,
  "equipmentId" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "unitCostCents" INTEGER NOT NULL DEFAULT 0,
  "lineTotalCents" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseOrderLine_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PurchaseOrderLine_tenantId_idx" ON "PurchaseOrderLine"("tenantId");
CREATE INDEX IF NOT EXISTS "PurchaseOrderLine_tenantId_purchaseOrderId_idx" ON "PurchaseOrderLine"("tenantId", "purchaseOrderId");

CREATE TABLE IF NOT EXISTS "PurchaseOrderCustomType" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseOrderCustomType_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrderCustomType_tenantId_code_key" ON "PurchaseOrderCustomType"("tenantId", "code");
CREATE INDEX IF NOT EXISTS "PurchaseOrderCustomType_tenantId_idx" ON "PurchaseOrderCustomType"("tenantId");

CREATE TABLE IF NOT EXISTS "ConsignmentSettlement" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "settlementNumber" TEXT NOT NULL,
  "ownerName" TEXT NOT NULL,
  "ownerNif" TEXT,
  "orderId" TEXT,
  "periodLabel" TEXT,
  "grossRevenueCents" INTEGER NOT NULL,
  "commissionBps" INTEGER NOT NULL DEFAULT 2000,
  "companyFeeCents" INTEGER NOT NULL,
  "ownerShareCents" INTEGER NOT NULL,
  "lockedLineIdsJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "supplierInvoiceId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "settledAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConsignmentSettlement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ConsignmentSettlement_tenantId_settlementNumber_key" ON "ConsignmentSettlement"("tenantId", "settlementNumber");
CREATE INDEX IF NOT EXISTS "ConsignmentSettlement_tenantId_idx" ON "ConsignmentSettlement"("tenantId");
CREATE INDEX IF NOT EXISTS "ConsignmentSettlement_tenantId_status_idx" ON "ConsignmentSettlement"("tenantId", "status");

CREATE TABLE IF NOT EXISTS "CashSession" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "treasuryAccountId" TEXT NOT NULL,
  "openedByEmail" TEXT,
  "closedByEmail" TEXT,
  "status" TEXT NOT NULL DEFAULT 'open',
  "openingBalanceCents" INTEGER NOT NULL DEFAULT 0,
  "cashInCents" INTEGER NOT NULL DEFAULT 0,
  "cashOutCents" INTEGER NOT NULL DEFAULT 0,
  "expectedClosingCents" INTEGER NOT NULL DEFAULT 0,
  "countedClosingCents" INTEGER,
  "discrepancyCents" INTEGER,
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CashSession_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CashSession_tenantId_idx" ON "CashSession"("tenantId");
CREATE INDEX IF NOT EXISTS "CashSession_tenantId_status_openedAt_idx" ON "CashSession"("tenantId", "status", "openedAt");

CREATE TABLE IF NOT EXISTS "RentalPaymentMethod" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "methodType" TEXT NOT NULL DEFAULT 'bank_transfer',
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalPaymentMethod_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RentalPaymentMethod_tenantId_name_key" ON "RentalPaymentMethod"("tenantId", "name");
CREATE INDEX IF NOT EXISTS "RentalPaymentMethod_tenantId_idx" ON "RentalPaymentMethod"("tenantId");

CREATE TABLE IF NOT EXISTS "LedgerAccount" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "accountClass" TEXT NOT NULL DEFAULT 'income',
  "isDefaultSales" BOOLEAN NOT NULL DEFAULT false,
  "isDefaultPurchases" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "LedgerAccount_tenantId_code_key" ON "LedgerAccount"("tenantId", "code");
CREATE INDEX IF NOT EXISTS "LedgerAccount_tenantId_idx" ON "LedgerAccount"("tenantId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'IncidentComment_incidentId_fkey') THEN
    ALTER TABLE "IncidentComment"
      ADD CONSTRAINT "IncidentComment_incidentId_fkey"
      FOREIGN KEY ("incidentId") REFERENCES "EquipmentIncident"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RepairTicketLine_ticketId_fkey') THEN
    ALTER TABLE "RepairTicketLine"
      ADD CONSTRAINT "RepairTicketLine_ticketId_fkey"
      FOREIGN KEY ("ticketId") REFERENCES "RepairTicket"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'VehicleServiceLog_vehicleId_fkey') THEN
    ALTER TABLE "VehicleServiceLog"
      ADD CONSTRAINT "VehicleServiceLog_vehicleId_fkey"
      FOREIGN KEY ("vehicleId") REFERENCES "fleetUnit"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseOrderLine_purchaseOrderId_fkey') THEN
    ALTER TABLE "PurchaseOrderLine"
      ADD CONSTRAINT "PurchaseOrderLine_purchaseOrderId_fkey"
      FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CashSession_treasuryAccountId_fkey') THEN
    ALTER TABLE "CashSession"
      ADD CONSTRAINT "CashSession_treasuryAccountId_fkey"
      FOREIGN KEY ("treasuryAccountId") REFERENCES "TreasuryAccount"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
