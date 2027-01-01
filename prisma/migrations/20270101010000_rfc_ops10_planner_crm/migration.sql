-- RFC-OPS-10 · Planner Gantt, Staff Completo, Servicios, Tareas y CRM Multi-Tenant (Idempotente)

-- 1. Extensiones aditivas StaffMember, StaffAssignment, TimeRegistration
ALTER TABLE "StaffMember" ADD COLUMN IF NOT EXISTS "staffType" TEXT NOT NULL DEFAULT 'employee';
ALTER TABLE "StaffMember" ADD COLUMN IF NOT EXISTS "hasDrivingLicense" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "StaffMember" ADD COLUMN IF NOT EXISTS "showInPlanner" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "StaffMember" ADD COLUMN IF NOT EXISTS "externalRef" TEXT;
ALTER TABLE "StaffMember" ADD COLUMN IF NOT EXISTS "collectionId" TEXT;
ALTER TABLE "StaffMember" ADD COLUMN IF NOT EXISTS "teamId" TEXT;

ALTER TABLE "StaffAssignment" ADD COLUMN IF NOT EXISTS "orderId" TEXT;
ALTER TABLE "StaffAssignment" ADD COLUMN IF NOT EXISTS "isProjectLeader" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "StaffAssignment" ADD COLUMN IF NOT EXISTS "plannedMinutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "StaffAssignment" ADD COLUMN IF NOT EXISTS "travelMode" TEXT;
ALTER TABLE "StaffAssignment" ADD COLUMN IF NOT EXISTS "travelMinutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "StaffAssignment" ADD COLUMN IF NOT EXISTS "visibility" TEXT NOT NULL DEFAULT 'published';

ALTER TABLE "TimeRegistration" ADD COLUMN IF NOT EXISTS "breakMinutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "TimeRegistration" ADD COLUMN IF NOT EXISTS "travelMinutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "TimeRegistration" ADD COLUMN IF NOT EXISTS "distanceKm" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "TimeRegistration" ADD COLUMN IF NOT EXISTS "lunch" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TimeRegistration" ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'web';
ALTER TABLE "TimeRegistration" ADD COLUMN IF NOT EXISTS "activitiesJson" JSONB;

-- 2. Nuevas tablas multi-tenant
CREATE TABLE IF NOT EXISTS "StaffTeam" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT '#050609',
  "description" TEXT,
  "leaderId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffTeam_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "StaffTeam_tenantId_name_key" ON "StaffTeam"("tenantId", "name");
CREATE INDEX IF NOT EXISTS "StaffTeam_tenantId_idx" ON "StaffTeam"("tenantId");

CREATE TABLE IF NOT EXISTS "HourType" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "systemKey" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "payrollCode" TEXT,
  "multiplierBps" INTEGER NOT NULL DEFAULT 10000,
  "countsAsWorked" BOOLEAN NOT NULL DEFAULT true,
  "requiresApproval" BOOLEAN NOT NULL DEFAULT true,
  "hasBalance" BOOLEAN NOT NULL DEFAULT false,
  "blocksAvailability" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HourType_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "HourType_tenantId_name_key" ON "HourType"("tenantId", "name");
CREATE INDEX IF NOT EXISTS "HourType_tenantId_idx" ON "HourType"("tenantId");

CREATE TABLE IF NOT EXISTS "LeaveBalance" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "staffId" TEXT NOT NULL,
  "year" INTEGER NOT NULL,
  "leaveType" TEXT NOT NULL DEFAULT 'VACACIONES',
  "entitledHours" INTEGER NOT NULL DEFAULT 176,
  "usedHours" INTEGER NOT NULL DEFAULT 0,
  "pendingHours" INTEGER NOT NULL DEFAULT 0,
  "balanceHours" INTEGER NOT NULL DEFAULT 176,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LeaveBalance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LeaveBalance_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffMember"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "LeaveBalance_tenantId_staffId_year_leaveType_key" ON "LeaveBalance"("tenantId", "staffId", "year", "leaveType");
CREATE INDEX IF NOT EXISTS "LeaveBalance_tenantId_idx" ON "LeaveBalance"("tenantId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StaffMember_teamId_fkey') THEN
    ALTER TABLE "StaffMember" ADD CONSTRAINT "StaffMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "StaffTeam"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "StaffMember_tenantId_teamId_idx" ON "StaffMember"("tenantId", "teamId");
CREATE INDEX IF NOT EXISTS "StaffAssignment_tenantId_visibility_idx" ON "StaffAssignment"("tenantId", "visibility");

CREATE TABLE IF NOT EXISTS "RentalService" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "code" TEXT,
  "category" TEXT NOT NULL DEFAULT 'TECHNICAL',
  "description" TEXT,
  "collectionId" TEXT,
  "unitPriceCents" INTEGER NOT NULL DEFAULT 0,
  "internalCostCents" INTEGER NOT NULL DEFAULT 0,
  "defaultQty" INTEGER NOT NULL DEFAULT 1,
  "showInPlanner" BOOLEAN NOT NULL DEFAULT true,
  "includeInPrice" BOOLEAN NOT NULL DEFAULT true,
  "requirementsJson" JSONB,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalService_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "RentalService_tenantId_idx" ON "RentalService"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalService_tenantId_isActive_showInPlanner_idx" ON "RentalService"("tenantId", "isActive", "showInPlanner");

CREATE TABLE IF NOT EXISTS "InternalService" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "description" TEXT,
  "defaultMinutes" INTEGER NOT NULL DEFAULT 60,
  "showInPlanner" BOOLEAN NOT NULL DEFAULT true,
  "includeInPrice" BOOLEAN NOT NULL DEFAULT false,
  "requirementsJson" JSONB,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InternalService_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "InternalService_tenantId_idx" ON "InternalService"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalTaskType" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT '#E5412D',
  "description" TEXT,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalTaskType_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RentalTaskType_tenantId_name_key" ON "RentalTaskType"("tenantId", "name");
CREATE INDEX IF NOT EXISTS "RentalTaskType_tenantId_idx" ON "RentalTaskType"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalTask" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "title" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'open',
  "priority" TEXT NOT NULL DEFAULT 'medium',
  "taskTypeId" TEXT,
  "assigneeStaffId" TEXT,
  "assigneeEmail" TEXT,
  "dueDate" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "isRecurring" BOOLEAN NOT NULL DEFAULT false,
  "recurrencePattern" TEXT,
  "parentTaskId" TEXT,
  "relatedDocumentType" TEXT,
  "relatedDocumentId" TEXT,
  "estimatedMinutes" INTEGER NOT NULL DEFAULT 0,
  "tagsJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalTask_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RentalTask_taskTypeId_fkey" FOREIGN KEY ("taskTypeId") REFERENCES "RentalTaskType"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "RentalTask_tenantId_idx" ON "RentalTask"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalTask_tenantId_status_dueDate_idx" ON "RentalTask"("tenantId", "status", "dueDate");
CREATE INDEX IF NOT EXISTS "RentalTask_tenantId_relatedDocumentType_relatedDocumentId_idx" ON "RentalTask"("tenantId", "relatedDocumentType", "relatedDocumentId");

CREATE TABLE IF NOT EXISTS "RentalContact" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "contactType" TEXT NOT NULL DEFAULT 'company',
  "name" TEXT NOT NULL,
  "commercialName" TEXT,
  "nif" TEXT,
  "rolesJson" JSONB,
  "status" TEXT NOT NULL DEFAULT 'active',
  "emailsJson" JSONB,
  "billingEmail" TEXT,
  "phoneNumbersJson" JSONB,
  "addressesJson" JSONB,
  "website" TEXT,
  "folder" TEXT,
  "discountBps" INTEGER NOT NULL DEFAULT 0,
  "preferredLanguage" TEXT NOT NULL DEFAULT 'es',
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "paymentMethod" TEXT,
  "paymentDaysJson" JSONB,
  "expirationDays" INTEGER NOT NULL DEFAULT 30,
  "subscribedToMarketing" BOOLEAN NOT NULL DEFAULT false,
  "isAppUser" BOOLEAN NOT NULL DEFAULT false,
  "source" TEXT,
  "notes" TEXT,
  "tagsJson" JSONB,
  "customFieldsJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalContact_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "RentalContact_tenantId_idx" ON "RentalContact"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalContact_tenantId_status_contactType_idx" ON "RentalContact"("tenantId", "status", "contactType");

CREATE TABLE IF NOT EXISTS "RentalRelatedContact" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "contactId" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "position" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalRelatedContact_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RentalRelatedContact_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "RentalContact"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "RentalRelatedContact_tenantId_idx" ON "RentalRelatedContact"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalRelatedContact_tenantId_contactId_idx" ON "RentalRelatedContact"("tenantId", "contactId");

CREATE TABLE IF NOT EXISTS "CrmPipeline" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "description" TEXT,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CrmPipeline_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CrmPipeline_tenantId_name_key" ON "CrmPipeline"("tenantId", "name");
CREATE INDEX IF NOT EXISTS "CrmPipeline_tenantId_idx" ON "CrmPipeline"("tenantId");

CREATE TABLE IF NOT EXISTS "CrmStage" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "pipelineId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT '#050609',
  "position" INTEGER NOT NULL DEFAULT 0,
  "probabilityPct" INTEGER NOT NULL DEFAULT 20,
  "isWonStage" BOOLEAN NOT NULL DEFAULT false,
  "isLostStage" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CrmStage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CrmStage_pipelineId_fkey" FOREIGN KEY ("pipelineId") REFERENCES "CrmPipeline"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "CrmStage_tenantId_idx" ON "CrmStage"("tenantId");
CREATE INDEX IF NOT EXISTS "CrmStage_tenantId_pipelineId_position_idx" ON "CrmStage"("tenantId", "pipelineId", "position");

CREATE TABLE IF NOT EXISTS "CrmOpportunity" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "identifier" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'open',
  "contactId" TEXT,
  "contactName" TEXT,
  "pipelineId" TEXT NOT NULL,
  "stageId" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "effectiveProbabilityPct" INTEGER NOT NULL DEFAULT 20,
  "weightedAmountCents" INTEGER NOT NULL DEFAULT 0,
  "daysInStage" INTEGER NOT NULL DEFAULT 0,
  "stageEnteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expectedCloseDate" TIMESTAMP(3),
  "closedAt" TIMESTAMP(3),
  "lostReason" TEXT,
  "source" TEXT NOT NULL DEFAULT 'inbound',
  "ownerEmail" TEXT,
  "collaboratorStaffIdsJson" JSONB,
  "quoteIdsJson" JSONB,
  "orderId" TEXT,
  "projectId" TEXT,
  "tagsJson" JSONB,
  "stageHistoryJson" JSONB,
  "customFieldsJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CrmOpportunity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CrmOpportunity_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "RentalContact"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "CrmOpportunity_pipelineId_fkey" FOREIGN KEY ("pipelineId") REFERENCES "CrmPipeline"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CrmOpportunity_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "CrmStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CrmOpportunity_tenantId_identifier_key" ON "CrmOpportunity"("tenantId", "identifier");
CREATE INDEX IF NOT EXISTS "CrmOpportunity_tenantId_idx" ON "CrmOpportunity"("tenantId");
CREATE INDEX IF NOT EXISTS "CrmOpportunity_tenantId_pipelineId_stageId_status_idx" ON "CrmOpportunity"("tenantId", "pipelineId", "stageId", "status");
