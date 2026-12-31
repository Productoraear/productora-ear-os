-- RFC-OPS-6: Finanzas, Impuestos, Cierre Fiscal, Tesoreria y Portal Cliente Configurable (Multi-Tenant)
-- 100% aditiva e idempotente. Todos los importes en centimos enteros (INTEGER) y tipos impositivos en bps (INTEGER).

CREATE TABLE IF NOT EXISTS "CompanyTaxProfile" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "taxName" TEXT NOT NULL,
  "rateBps" INTEGER NOT NULL,
  "taxKind" TEXT NOT NULL,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CompanyTaxProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CompanyTaxProfile_tenantId_taxKind_key" ON "CompanyTaxProfile"("tenantId", "taxKind");
CREATE INDEX IF NOT EXISTS "CompanyTaxProfile_tenantId_idx" ON "CompanyTaxProfile"("tenantId");

CREATE TABLE IF NOT EXISTS "CompanyFiscalSettings" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "legalName" TEXT NOT NULL,
  "nif" TEXT NOT NULL,
  "vat" TEXT,
  "fiscalAddress" TEXT NOT NULL,
  "paperSize" TEXT NOT NULL DEFAULT 'A4',
  "unitSystem" TEXT NOT NULL DEFAULT 'METRIC',
  "seriesConfigJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CompanyFiscalSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CompanyFiscalSettings_tenantId_key" ON "CompanyFiscalSettings"("tenantId");
CREATE INDEX IF NOT EXISTS "CompanyFiscalSettings_tenantId_idx" ON "CompanyFiscalSettings"("tenantId");

CREATE TABLE IF NOT EXISTS "TreasuryAccount" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "iban" TEXT,
  "isOpen" BOOLEAN NOT NULL DEFAULT true,
  "balanceCents" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TreasuryAccount_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TreasuryAccount_tenantId_idx" ON "TreasuryAccount"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalFiscalDocument" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "series" TEXT NOT NULL,
  "docNumber" TEXT NOT NULL,
  "customerName" TEXT NOT NULL,
  "customerNif" TEXT,
  "eventId" TEXT,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "netCents" INTEGER NOT NULL,
  "taxCents" INTEGER NOT NULL,
  "retentionCents" INTEGER NOT NULL DEFAULT 0,
  "grossCents" INTEGER NOT NULL,
  "taxKind" TEXT NOT NULL DEFAULT 'IVA_21',
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "rectifiesDocId" TEXT,
  "verifactuStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "outboxEventId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalFiscalDocument_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalFiscalDocument_tenantId_docNumber_key" ON "RentalFiscalDocument"("tenantId", "docNumber");
CREATE INDEX IF NOT EXISTS "RentalFiscalDocument_tenantId_idx" ON "RentalFiscalDocument"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalFiscalDocument_tenantId_series_issuedAt_idx" ON "RentalFiscalDocument"("tenantId", "series", "issuedAt");

CREATE TABLE IF NOT EXISTS "RentalPaymentLink" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "treasuryAccountId" TEXT,
  "fiscalDocumentId" TEXT,
  "eventId" TEXT,
  "amountCents" INTEGER NOT NULL,
  "method" TEXT NOT NULL DEFAULT 'TRANSFER',
  "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalPaymentLink_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "RentalPaymentLink_tenantId_idx" ON "RentalPaymentLink"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalPaymentLink_tenantId_paidAt_idx" ON "RentalPaymentLink"("tenantId", "paidAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'RentalPaymentLink_treasuryAccountId_fkey'
  ) THEN
    ALTER TABLE "RentalPaymentLink"
      ADD CONSTRAINT "RentalPaymentLink_treasuryAccountId_fkey"
      FOREIGN KEY ("treasuryAccountId") REFERENCES "TreasuryAccount"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'RentalPaymentLink_fiscalDocumentId_fkey'
  ) THEN
    ALTER TABLE "RentalPaymentLink"
      ADD CONSTRAINT "RentalPaymentLink_fiscalDocumentId_fkey"
      FOREIGN KEY ("fiscalDocumentId") REFERENCES "RentalFiscalDocument"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "FiscalPeriodLock" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "lockedUntil" TIMESTAMP(3) NOT NULL,
  "lockedByEmail" TEXT,
  "notes" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FiscalPeriodLock_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "FiscalPeriodLock_tenantId_key" ON "FiscalPeriodLock"("tenantId");
CREATE INDEX IF NOT EXISTS "FiscalPeriodLock_tenantId_idx" ON "FiscalPeriodLock"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalPortalConfig" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "visibleSectionsJson" JSONB NOT NULL,
  "onlinePaymentsEnabled" BOOLEAN NOT NULL DEFAULT true,
  "digitalSignatureEnabled" BOOLEAN NOT NULL DEFAULT true,
  "digitalWaybillEnabled" BOOLEAN NOT NULL DEFAULT true,
  "brandAccentHex" TEXT NOT NULL DEFAULT '#E5412D',
  "welcomeHeadline" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalPortalConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalPortalConfig_tenantId_key" ON "RentalPortalConfig"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalPortalConfig_tenantId_idx" ON "RentalPortalConfig"("tenantId");

INSERT INTO "CompanyTaxProfile" ("id", "tenantId", "taxName", "rateBps", "taxKind", "isDefault")
VALUES
  ('tax-ear-iva21', 'ear-core', 'IVA General 21%', 2100, 'IVA_21', true),
  ('tax-ear-iva10', 'ear-core', 'IVA Reducido 10%', 1000, 'IVA_10', false),
  ('tax-ear-iva75', 'ear-core', 'Tipo 7,5%', 750, 'IVA_7_5', false),
  ('tax-ear-iva5',  'ear-core', 'IVA 5%', 500, 'IVA_5', false),
  ('tax-ear-iva4',  'ear-core', 'IVA Superreducido 4%', 400, 'IVA_4', false),
  ('tax-ear-iva2',  'ear-core', 'IVA 2%', 200, 'IVA_2', false),
  ('tax-ear-iva0',  'ear-core', 'IVA Exento 0%', 0, 'IVA_0', false),
  ('tax-ear-ret19', 'ear-core', 'Retención 19%', -1900, 'RET_19', false),
  ('tax-ear-ret15', 'ear-core', 'Retención Profesional 15%', -1500, 'RET_15', false),
  ('tax-ear-ret7',  'ear-core', 'Retención Inicio 7%', -700, 'RET_7', false)
ON CONFLICT ("tenantId", "taxKind") DO NOTHING;

INSERT INTO "RentalPortalConfig" ("id", "tenantId", "visibleSectionsJson", "onlinePaymentsEnabled", "digitalSignatureEnabled", "digitalWaybillEnabled", "brandAccentHex", "welcomeHeadline")
VALUES (
  'portal-cfg-ear-core',
  'ear-core',
  '{"Inicio":true,"Facturas":true,"Presupuestos":true,"Proformas":true,"Contratos":true,"Abonos":true,"Trabajos":true,"Material":true,"Mensajes":true,"Catálogo":true}'::jsonb,
  true,
  true,
  true,
  '#E5412D',
  'Espacio operativo y documental'
)
ON CONFLICT ("tenantId") DO NOTHING;
