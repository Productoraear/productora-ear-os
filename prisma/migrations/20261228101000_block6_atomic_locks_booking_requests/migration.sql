-- Bloque 6 (P0): Atomic activeLockKey on ProductionEvent + persistent booking_requests (idempotent, additive, 0 DROP)

ALTER TABLE "ProductionEvent" ADD COLUMN IF NOT EXISTS "activeLockKey" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "ProductionEvent_activeLockKey_key" ON "ProductionEvent"("activeLockKey");

CREATE TABLE IF NOT EXISTS "booking_requests" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "providerName" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "eventDate" TEXT NOT NULL,
    "eventLocation" TEXT NOT NULL,
    "guests" INTEGER NOT NULL DEFAULT 100,
    "budgetEur" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "depositPct" INTEGER,
    "depositCents" INTEGER,
    "depositEur" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "clientName" TEXT NOT NULL,
    "clientPhone" TEXT NOT NULL,
    "notes" TEXT,
    "startTime" TEXT,
    "durationHours" INTEGER,
    "eventType" TEXT,
    "venueAddress" TEXT,
    "city" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDIENTE_PROVEEDOR',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "checkoutUrl" TEXT,
    "stripeSessionId" TEXT,
    "fallbackProviderId" TEXT,
    "fallbackProviderName" TEXT,
    "excludeProviderIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cascadeJson" JSONB,
    "oneClickPayUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "booking_requests_requestId_key" ON "booking_requests"("requestId");
CREATE UNIQUE INDEX IF NOT EXISTS "booking_requests_stripeSessionId_key" ON "booking_requests"("stripeSessionId");
CREATE INDEX IF NOT EXISTS "idx_booking_request_status" ON "booking_requests"("status");
CREATE INDEX IF NOT EXISTS "idx_booking_request_provider_status" ON "booking_requests"("providerId", "status");
CREATE INDEX IF NOT EXISTS "idx_booking_request_date" ON "booking_requests"("eventDate");
