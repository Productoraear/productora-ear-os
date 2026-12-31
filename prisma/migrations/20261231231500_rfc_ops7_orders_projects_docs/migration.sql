-- RFC-OPS-7: Proyectos, Trabajos (Orders), Lineas Polimorficas, Rentabilidad 3 Capas
-- y Documentos de Venta Versionados (Quotes, Proformas, Contracts, CreditNotes, DocumentLines)
-- 100% aditiva e idempotente. Todos los importes en centimos enteros (INTEGER).

-- 1. Extensión aditiva de RentalFiscalDocument
ALTER TABLE "RentalFiscalDocument"
  ADD COLUMN IF NOT EXISTS "orderId" TEXT,
  ADD COLUMN IF NOT EXISTS "projectId" TEXT,
  ADD COLUMN IF NOT EXISTS "dueDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "productDiscountCents" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "globalDiscountCents" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "insuranceCents" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "depositCents" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totalPaidCents" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "paymentStatus" TEXT NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS "taxBreakdownJson" JSONB,
  ADD COLUMN IF NOT EXISTS "billingAddressJson" JSONB,
  ADD COLUMN IF NOT EXISTS "sourceQuoteIdsJson" JSONB,
  ADD COLUMN IF NOT EXISTS "sourceProformaIdsJson" JSONB,
  ADD COLUMN IF NOT EXISTS "voidedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "voidReason" TEXT;

CREATE INDEX IF NOT EXISTS "RentalFiscalDocument_tenantId_paymentStatus_idx" ON "RentalFiscalDocument"("tenantId", "paymentStatus");
CREATE INDEX IF NOT EXISTS "RentalFiscalDocument_tenantId_orderId_idx" ON "RentalFiscalDocument"("tenantId", "orderId");
CREATE INDEX IF NOT EXISTS "RentalFiscalDocument_tenantId_projectId_idx" ON "RentalFiscalDocument"("tenantId", "projectId");

-- 2. RentalProjectType
CREATE TABLE IF NOT EXISTS "RentalProjectType" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT '#E5412D',
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalProjectType_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalProjectType_tenantId_name_key" ON "RentalProjectType"("tenantId", "name");
CREATE INDEX IF NOT EXISTS "RentalProjectType_tenantId_idx" ON "RentalProjectType"("tenantId");

-- 3. RentalProject
CREATE TABLE IF NOT EXISTS "RentalProject" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "projectNumber" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT '#050609',
  "externalReference" TEXT,
  "projectTypeId" TEXT,
  "contactName" TEXT,
  "contactEmail" TEXT,
  "locationJson" JSONB,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "archived" BOOLEAN NOT NULL DEFAULT false,
  "tagsJson" JSONB,
  "customFieldsJson" JSONB,
  "source" TEXT DEFAULT 'manual',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalProject_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalProject_tenantId_projectNumber_key" ON "RentalProject"("tenantId", "projectNumber");
CREATE INDEX IF NOT EXISTS "RentalProject_tenantId_idx" ON "RentalProject"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalProject_tenantId_status_archived_idx" ON "RentalProject"("tenantId", "status", "archived");
CREATE INDEX IF NOT EXISTS "RentalProject_tenantId_startDate_endDate_idx" ON "RentalProject"("tenantId", "startDate", "endDate");

-- 4. RentalOrder
CREATE TABLE IF NOT EXISTS "RentalOrder" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "orderNumber" TEXT NOT NULL,
  "externalReference" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "planningStatus" TEXT NOT NULL DEFAULT 'unplanned',
  "warehouseId" TEXT,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "deliveryDate" TIMESTAMP(3),
  "returnDate" TIMESTAMP(3),
  "rentalDays" INTEGER NOT NULL DEFAULT 1,
  "projectId" TEXT,
  "customerName" TEXT NOT NULL,
  "customerNif" TEXT,
  "contactPersonJson" JSONB,
  "billingAddressJson" JSONB,
  "shippingAddressJson" JSONB,
  "subTotalCents" INTEGER NOT NULL DEFAULT 0,
  "discountCents" INTEGER NOT NULL DEFAULT 0,
  "insuranceCents" INTEGER NOT NULL DEFAULT 0,
  "depositCents" INTEGER NOT NULL DEFAULT 0,
  "taxesCents" INTEGER NOT NULL DEFAULT 0,
  "netCents" INTEGER NOT NULL DEFAULT 0,
  "grossCents" INTEGER NOT NULL DEFAULT 0,
  "manualDeposit" BOOLEAN NOT NULL DEFAULT false,
  "manualInsurance" BOOLEAN NOT NULL DEFAULT false,
  "manualTax" BOOLEAN NOT NULL DEFAULT false,
  "taxKind" TEXT NOT NULL DEFAULT 'IVA_21',
  "ledgerAccountId" TEXT,
  "deliveryGroupsJson" JSONB,
  "returnGroupsJson" JSONB,
  "tagsJson" JSONB,
  "customFieldsJson" JSONB,
  "source" TEXT DEFAULT 'manual',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalOrder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalOrder_tenantId_orderNumber_key" ON "RentalOrder"("tenantId", "orderNumber");
CREATE INDEX IF NOT EXISTS "RentalOrder_tenantId_idx" ON "RentalOrder"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalOrder_tenantId_status_idx" ON "RentalOrder"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "RentalOrder_tenantId_projectId_idx" ON "RentalOrder"("tenantId", "projectId");
CREATE INDEX IF NOT EXISTS "RentalOrder_tenantId_startDate_endDate_idx" ON "RentalOrder"("tenantId", "startDate", "endDate");

-- 5. RentalOrderLine
CREATE TABLE IF NOT EXISTS "RentalOrderLine" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "orderId" TEXT NOT NULL,
  "resourceType" TEXT NOT NULL DEFAULT 'item',
  "transactionType" TEXT NOT NULL DEFAULT 'rental',
  "status" TEXT NOT NULL DEFAULT 'draft',
  "statusHistoryJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "position" INTEGER NOT NULL DEFAULT 0,
  "addedDuringDelivery" BOOLEAN NOT NULL DEFAULT false,
  "itemId" TEXT,
  "itemName" TEXT NOT NULL,
  "variantId" TEXT,
  "spaceId" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "serialsJson" JSONB,
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "rentalDays" INTEGER NOT NULL DEFAULT 1,
  "unitPriceCents" INTEGER NOT NULL DEFAULT 0,
  "unitInternalCostCents" INTEGER NOT NULL DEFAULT 0,
  "unitExternalCostCents" INTEGER NOT NULL DEFAULT 0,
  "linePriceCents" INTEGER NOT NULL DEFAULT 0,
  "free" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalOrderLine_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "RentalOrderLine_tenantId_idx" ON "RentalOrderLine"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalOrderLine_tenantId_orderId_position_idx" ON "RentalOrderLine"("tenantId", "orderId", "position");
CREATE INDEX IF NOT EXISTS "RentalOrderLine_tenantId_status_idx" ON "RentalOrderLine"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "RentalOrderLine_tenantId_resourceType_idx" ON "RentalOrderLine"("tenantId", "resourceType");

-- 6. RentalDocumentLine
CREATE TABLE IF NOT EXISTS "RentalDocumentLine" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "documentType" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "resourceType" TEXT NOT NULL DEFAULT 'item',
  "transactionType" TEXT NOT NULL DEFAULT 'rental',
  "position" INTEGER NOT NULL DEFAULT 0,
  "itemId" TEXT,
  "itemName" TEXT NOT NULL,
  "variantId" TEXT,
  "variantName" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "orderId" TEXT,
  "orderNumber" TEXT,
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "rentalDays" INTEGER NOT NULL DEFAULT 1,
  "unitPriceCents" INTEGER NOT NULL DEFAULT 0,
  "linePriceCents" INTEGER NOT NULL DEFAULT 0,
  "free" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalDocumentLine_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "RentalDocumentLine_tenantId_idx" ON "RentalDocumentLine"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalDocumentLine_tenantId_documentType_documentId_positio_idx" ON "RentalDocumentLine"("tenantId", "documentType", "documentId", "position");

-- 7. RentalQuote
CREATE TABLE IF NOT EXISTS "RentalQuote" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "quoteNumber" TEXT NOT NULL,
  "versionNumber" INTEGER NOT NULL DEFAULT 1,
  "parentQuoteId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "operativeStatus" TEXT NOT NULL DEFAULT 'pending',
  "issueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "validUntil" TIMESTAMP(3),
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "customerName" TEXT NOT NULL,
  "customerNif" TEXT,
  "orderId" TEXT,
  "projectId" TEXT,
  "subTotalCents" INTEGER NOT NULL DEFAULT 0,
  "discountCents" INTEGER NOT NULL DEFAULT 0,
  "taxesCents" INTEGER NOT NULL DEFAULT 0,
  "netCents" INTEGER NOT NULL DEFAULT 0,
  "grossCents" INTEGER NOT NULL DEFAULT 0,
  "totalPaidCents" INTEGER NOT NULL DEFAULT 0,
  "taxKind" TEXT NOT NULL DEFAULT 'IVA_21',
  "taxBreakdownJson" JSONB,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalQuote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalQuote_tenantId_quoteNumber_versionNumber_key" ON "RentalQuote"("tenantId", "quoteNumber", "versionNumber");
CREATE INDEX IF NOT EXISTS "RentalQuote_tenantId_idx" ON "RentalQuote"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalQuote_tenantId_operativeStatus_idx" ON "RentalQuote"("tenantId", "operativeStatus");
CREATE INDEX IF NOT EXISTS "RentalQuote_tenantId_orderId_idx" ON "RentalQuote"("tenantId", "orderId");
CREATE INDEX IF NOT EXISTS "RentalQuote_tenantId_projectId_idx" ON "RentalQuote"("tenantId", "projectId");

-- 8. RentalProforma
CREATE TABLE IF NOT EXISTS "RentalProforma" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "proformaNumber" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "operativeStatus" TEXT NOT NULL DEFAULT 'pending',
  "issueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "customerName" TEXT NOT NULL,
  "customerNif" TEXT,
  "orderId" TEXT,
  "projectId" TEXT,
  "sourceQuoteId" TEXT,
  "subTotalCents" INTEGER NOT NULL DEFAULT 0,
  "discountCents" INTEGER NOT NULL DEFAULT 0,
  "taxesCents" INTEGER NOT NULL DEFAULT 0,
  "netCents" INTEGER NOT NULL DEFAULT 0,
  "grossCents" INTEGER NOT NULL DEFAULT 0,
  "totalPaidCents" INTEGER NOT NULL DEFAULT 0,
  "taxKind" TEXT NOT NULL DEFAULT 'IVA_21',
  "taxBreakdownJson" JSONB,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalProforma_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalProforma_tenantId_proformaNumber_key" ON "RentalProforma"("tenantId", "proformaNumber");
CREATE INDEX IF NOT EXISTS "RentalProforma_tenantId_idx" ON "RentalProforma"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalProforma_tenantId_status_idx" ON "RentalProforma"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "RentalProforma_tenantId_orderId_idx" ON "RentalProforma"("tenantId", "orderId");

-- 9. RentalContract
CREATE TABLE IF NOT EXISTS "RentalContract" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "contractNumber" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "operativeStatus" TEXT NOT NULL DEFAULT 'pending',
  "signed" BOOLEAN NOT NULL DEFAULT false,
  "signedAt" TIMESTAMP(3),
  "signerName" TEXT,
  "signatureDataUrl" TEXT,
  "signatureHash" TEXT,
  "customerName" TEXT NOT NULL,
  "customerNif" TEXT,
  "orderId" TEXT,
  "projectId" TEXT,
  "contractDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "grossCents" INTEGER NOT NULL DEFAULT 0,
  "termsText" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalContract_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalContract_tenantId_contractNumber_key" ON "RentalContract"("tenantId", "contractNumber");
CREATE INDEX IF NOT EXISTS "RentalContract_tenantId_idx" ON "RentalContract"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalContract_tenantId_operativeStatus_idx" ON "RentalContract"("tenantId", "operativeStatus");
CREATE INDEX IF NOT EXISTS "RentalContract_tenantId_orderId_idx" ON "RentalContract"("tenantId", "orderId");

-- 10. RentalCreditNote
CREATE TABLE IF NOT EXISTS "RentalCreditNote" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "creditNoteNumber" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "issueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "customerName" TEXT NOT NULL,
  "customerNif" TEXT,
  "fiscalDocumentId" TEXT,
  "orderId" TEXT,
  "projectId" TEXT,
  "subTotalCents" INTEGER NOT NULL DEFAULT 0,
  "taxesCents" INTEGER NOT NULL DEFAULT 0,
  "netCents" INTEGER NOT NULL DEFAULT 0,
  "grossCents" INTEGER NOT NULL DEFAULT 0,
  "taxKind" TEXT NOT NULL DEFAULT 'IVA_21',
  "reason" TEXT,
  "verifactuStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "outboxEventId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalCreditNote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalCreditNote_tenantId_creditNoteNumber_key" ON "RentalCreditNote"("tenantId", "creditNoteNumber");
CREATE INDEX IF NOT EXISTS "RentalCreditNote_tenantId_idx" ON "RentalCreditNote"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalCreditNote_tenantId_status_idx" ON "RentalCreditNote"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "RentalCreditNote_tenantId_fiscalDocumentId_idx" ON "RentalCreditNote"("tenantId", "fiscalDocumentId");

-- 11. Foreign Keys idempotentes
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalProject_projectTypeId_fkey') THEN
    ALTER TABLE "RentalProject"
      ADD CONSTRAINT "RentalProject_projectTypeId_fkey"
      FOREIGN KEY ("projectTypeId") REFERENCES "RentalProjectType"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalOrder_projectId_fkey') THEN
    ALTER TABLE "RentalOrder"
      ADD CONSTRAINT "RentalOrder_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "RentalProject"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalOrderLine_orderId_fkey') THEN
    ALTER TABLE "RentalOrderLine"
      ADD CONSTRAINT "RentalOrderLine_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "RentalOrder"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalQuote_orderId_fkey') THEN
    ALTER TABLE "RentalQuote"
      ADD CONSTRAINT "RentalQuote_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "RentalOrder"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalQuote_projectId_fkey') THEN
    ALTER TABLE "RentalQuote"
      ADD CONSTRAINT "RentalQuote_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "RentalProject"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalProforma_orderId_fkey') THEN
    ALTER TABLE "RentalProforma"
      ADD CONSTRAINT "RentalProforma_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "RentalOrder"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalProforma_projectId_fkey') THEN
    ALTER TABLE "RentalProforma"
      ADD CONSTRAINT "RentalProforma_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "RentalProject"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalContract_orderId_fkey') THEN
    ALTER TABLE "RentalContract"
      ADD CONSTRAINT "RentalContract_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "RentalOrder"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalContract_projectId_fkey') THEN
    ALTER TABLE "RentalContract"
      ADD CONSTRAINT "RentalContract_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "RentalProject"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalCreditNote_fiscalDocumentId_fkey') THEN
    ALTER TABLE "RentalCreditNote"
      ADD CONSTRAINT "RentalCreditNote_fiscalDocumentId_fkey"
      FOREIGN KEY ("fiscalDocumentId") REFERENCES "RentalFiscalDocument"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalCreditNote_orderId_fkey') THEN
    ALTER TABLE "RentalCreditNote"
      ADD CONSTRAINT "RentalCreditNote_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "RentalOrder"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RentalCreditNote_projectId_fkey') THEN
    ALTER TABLE "RentalCreditNote"
      ADD CONSTRAINT "RentalCreditNote_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "RentalProject"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
