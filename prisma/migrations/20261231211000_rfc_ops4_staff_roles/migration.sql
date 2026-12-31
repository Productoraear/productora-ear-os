-- RFC-OPS-4: Personal, Cuadrantes, Fichajes, Ausencias y Roles Granulares (Multi-Tenant)
-- 100% aditiva e idempotente. Importes en centimos enteros (INTEGER).

ALTER TABLE "RentalMember" ADD COLUMN IF NOT EXISTS "rolePreset" TEXT NOT NULL DEFAULT 'OPERATOR';
ALTER TABLE "RentalMember" ADD COLUMN IF NOT EXISTS "permissionsJson" JSONB;

CREATE TABLE IF NOT EXISTS "StaffMember" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "fullName" TEXT NOT NULL,
  "roleType" TEXT NOT NULL DEFAULT 'STAFF_PLANTILLA',
  "specialty" TEXT NOT NULL,
  "hourlyCostCents" INTEGER NOT NULL DEFAULT 0,
  "dailyRateCents" INTEGER NOT NULL DEFAULT 0,
  "phone" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffMember_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "StaffMember_tenantId_idx" ON "StaffMember"("tenantId");
CREATE INDEX IF NOT EXISTS "StaffMember_tenantId_roleType_isActive_idx" ON "StaffMember"("tenantId", "roleType", "isActive");

CREATE TABLE IF NOT EXISTS "StaffAssignment" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "staffId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "waybillId" TEXT,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "roleInEvent" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ASSIGNED',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffAssignment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "StaffAssignment_tenantId_idx" ON "StaffAssignment"("tenantId");
CREATE INDEX IF NOT EXISTS "StaffAssignment_tenantId_staffId_startsAt_endsAt_idx" ON "StaffAssignment"("tenantId", "staffId", "startsAt", "endsAt");
CREATE INDEX IF NOT EXISTS "StaffAssignment_tenantId_eventId_idx" ON "StaffAssignment"("tenantId", "eventId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'StaffAssignment_staffId_fkey'
  ) THEN
    ALTER TABLE "StaffAssignment"
      ADD CONSTRAINT "StaffAssignment_staffId_fkey"
      FOREIGN KEY ("staffId") REFERENCES "StaffMember"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "TimeRegistration" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "staffId" TEXT NOT NULL,
  "assignmentId" TEXT,
  "clockInAt" TIMESTAMP(3) NOT NULL,
  "clockOutAt" TIMESTAMP(3) NOT NULL,
  "hourType" TEXT NOT NULL DEFAULT 'NORMAL',
  "totalMinutes" INTEGER NOT NULL,
  "costCents" INTEGER NOT NULL,
  "approvalStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TimeRegistration_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TimeRegistration_tenantId_idx" ON "TimeRegistration"("tenantId");
CREATE INDEX IF NOT EXISTS "TimeRegistration_tenantId_staffId_clockInAt_idx" ON "TimeRegistration"("tenantId", "staffId", "clockInAt");
CREATE INDEX IF NOT EXISTS "TimeRegistration_tenantId_approvalStatus_idx" ON "TimeRegistration"("tenantId", "approvalStatus");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'TimeRegistration_staffId_fkey'
  ) THEN
    ALTER TABLE "TimeRegistration"
      ADD CONSTRAINT "TimeRegistration_staffId_fkey"
      FOREIGN KEY ("staffId") REFERENCES "StaffMember"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "LeaveRequest" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "staffId" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'VACACIONES',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LeaveRequest_tenantId_idx" ON "LeaveRequest"("tenantId");
CREATE INDEX IF NOT EXISTS "LeaveRequest_tenantId_staffId_startsAt_endsAt_idx" ON "LeaveRequest"("tenantId", "staffId", "startsAt", "endsAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'LeaveRequest_staffId_fkey'
  ) THEN
    ALTER TABLE "LeaveRequest"
      ADD CONSTRAINT "LeaveRequest_staffId_fkey"
      FOREIGN KEY ("staffId") REFERENCES "StaffMember"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "RentalRolePreset" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "scopesJson" JSONB NOT NULL,
  "isSystem" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalRolePreset_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RentalRolePreset_tenantId_code_key" ON "RentalRolePreset"("tenantId", "code");
CREATE INDEX IF NOT EXISTS "RentalRolePreset_tenantId_idx" ON "RentalRolePreset"("tenantId");

INSERT INTO "RentalRolePreset" ("id", "tenantId", "code", "name", "description", "scopesJson", "isSystem")
VALUES
  ('preset-ear-propietario', 'ear-core', 'PROPIETARIO', 'Propietario', 'Acceso total a operaciones, finanzas, personal y administracion.', '{"operations":"FULL","resources":"FULL","sales":"FULL","purchasing":"FULL","treasury":"FULL","incidents":"FULL","admin":"FULL"}'::jsonb, true),
  ('preset-ear-avanzado', 'ear-core', 'USUARIO_AVANZADO', 'Usuario avanzado', 'Gestion completa de operativa, inventario, compras e incidencias.', '{"operations":"FULL","resources":"FULL","sales":"WRITE","purchasing":"WRITE","treasury":"READ","incidents":"FULL","admin":"READ"}'::jsonb, true),
  ('preset-ear-lectura', 'ear-core', 'USUARIO_LECTURA', 'Usuario de lectura', 'Consulta sin edicion en modulos operativos y de catalogo.', '{"operations":"READ","resources":"READ","sales":"READ","purchasing":"READ","treasury":"NONE","incidents":"READ","admin":"NONE"}'::jsonb, true),
  ('preset-ear-tecnico', 'ear-core', 'TECNICO_ALMACEN', 'Técnico de almacén', 'Preparacion, albaranes, stock QR, flota e incidencias tecnicas.', '{"operations":"WRITE","resources":"WRITE","sales":"NONE","purchasing":"READ","treasury":"NONE","incidents":"WRITE","admin":"NONE"}'::jsonb, true),
  ('preset-ear-comercial', 'ear-core', 'COMERCIAL', 'Comercial', 'Gestion de clientes, presupuestos, disponibilidad y ventas.', '{"operations":"READ","resources":"READ","sales":"WRITE","purchasing":"NONE","treasury":"NONE","incidents":"READ","admin":"NONE"}'::jsonb, true),
  ('preset-ear-dir-comercial', 'ear-core', 'DIRECTOR_COMERCIAL', 'Director comercial', 'Supervision comercial completa, compras de subalquiler y lectura de tesoreria.', '{"operations":"WRITE","resources":"READ","sales":"FULL","purchasing":"WRITE","treasury":"READ","incidents":"READ","admin":"NONE"}'::jsonb, true)
ON CONFLICT ("tenantId", "code") DO NOTHING;
