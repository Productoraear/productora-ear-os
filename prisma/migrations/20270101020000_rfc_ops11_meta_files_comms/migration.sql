-- RFC-OPS-11 · Meta-Plataforma, Gestor de Archivos (13 Carpetas) y Comunicación (Idempotente)

CREATE TABLE IF NOT EXISTS "CustomFieldDefinition" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "key" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "fieldType" TEXT NOT NULL DEFAULT 'text',
  "applyAt" TEXT NOT NULL DEFAULT 'order',
  "showOnJson" JSONB,
  "optionsJson" JSONB,
  "isRequired" BOOLEAN NOT NULL DEFAULT false,
  "position" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomFieldDefinition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CustomFieldDefinition_tenantId_applyAt_key_key" ON "CustomFieldDefinition"("tenantId", "applyAt", "key");
CREATE INDEX IF NOT EXISTS "CustomFieldDefinition_tenantId_idx" ON "CustomFieldDefinition"("tenantId");

CREATE TABLE IF NOT EXISTS "CustomFieldValue" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "definitionId" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "valueJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomFieldValue_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomFieldValue_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "CustomFieldDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CustomFieldValue_tenantId_definitionId_entityType_entityId_key" ON "CustomFieldValue"("tenantId", "definitionId", "entityType", "entityId");
CREATE INDEX IF NOT EXISTS "CustomFieldValue_tenantId_idx" ON "CustomFieldValue"("tenantId");

CREATE TABLE IF NOT EXISTS "CreationFormConfig" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "entityType" TEXT NOT NULL,
  "visibleFieldsJson" JSONB,
  "requiredFieldsJson" JSONB,
  "defaultValuesJson" JSONB,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CreationFormConfig_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CreationFormConfig_tenantId_entityType_key" ON "CreationFormConfig"("tenantId", "entityType");
CREATE INDEX IF NOT EXISTS "CreationFormConfig_tenantId_idx" ON "CreationFormConfig"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalTag" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT '#050609',
  "scope" TEXT NOT NULL DEFAULT 'global',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalTag_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RentalTag_tenantId_name_key" ON "RentalTag"("tenantId", "name");
CREATE INDEX IF NOT EXISTS "RentalTag_tenantId_idx" ON "RentalTag"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalTagAssignment" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "tagId" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalTagAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RentalTagAssignment_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "RentalTag"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "RentalTagAssignment_tenantId_tagId_entityType_entityId_key" ON "RentalTagAssignment"("tenantId", "tagId", "entityType", "entityId");
CREATE INDEX IF NOT EXISTS "RentalTagAssignment_tenantId_idx" ON "RentalTagAssignment"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalNote" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "authorName" TEXT NOT NULL,
  "authorEmail" TEXT,
  "body" TEXT NOT NULL,
  "mentionsJson" JSONB,
  "isPinned" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalNote_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "RentalNote_tenantId_idx" ON "RentalNote"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalNote_tenantId_entityType_entityId_idx" ON "RentalNote"("tenantId", "entityType", "entityId");

CREATE TABLE IF NOT EXISTS "RentalActivityLog" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "actorEmail" TEXT,
  "summary" TEXT NOT NULL,
  "diffJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalActivityLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "RentalActivityLog_tenantId_idx" ON "RentalActivityLog"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalActivityLog_tenantId_entityType_entityId_idx" ON "RentalActivityLog"("tenantId", "entityType", "entityId");

CREATE TABLE IF NOT EXISTS "RentalFileFolder" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "entityType" TEXT,
  "parentId" TEXT,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "position" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalFileFolder_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RentalFileFolder_tenantId_slug_key" ON "RentalFileFolder"("tenantId", "slug");
CREATE INDEX IF NOT EXISTS "RentalFileFolder_tenantId_idx" ON "RentalFileFolder"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalFileAsset" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "folderId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL DEFAULT 'application/octet-stream',
  "sizeBytes" INTEGER NOT NULL DEFAULT 0,
  "storageUrl" TEXT NOT NULL,
  "entityType" TEXT,
  "entityId" TEXT,
  "isStarred" BOOLEAN NOT NULL DEFAULT false,
  "uploadedBy" TEXT,
  "tagsJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalFileAsset_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RentalFileAsset_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "RentalFileFolder"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "RentalFileAsset_tenantId_idx" ON "RentalFileAsset"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalFileAsset_tenantId_folderId_isStarred_idx" ON "RentalFileAsset"("tenantId", "folderId", "isStarred");

CREATE TABLE IF NOT EXISTS "NotificationPreference" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "userEmail" TEXT NOT NULL,
  "area" TEXT NOT NULL,
  "inAppEnabled" BOOLEAN NOT NULL DEFAULT true,
  "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
  "onlyAssigned" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NotificationPreference_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NotificationPreference_tenantId_userEmail_area_key" ON "NotificationPreference"("tenantId", "userEmail", "area");
CREATE INDEX IF NOT EXISTS "NotificationPreference_tenantId_idx" ON "NotificationPreference"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalChatChannel" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "channelType" TEXT NOT NULL DEFAULT 'team',
  "entityType" TEXT,
  "entityId" TEXT,
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalChatChannel_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RentalChatChannel_tenantId_slug_key" ON "RentalChatChannel"("tenantId", "slug");
CREATE INDEX IF NOT EXISTS "RentalChatChannel_tenantId_idx" ON "RentalChatChannel"("tenantId");

CREATE TABLE IF NOT EXISTS "RentalChatMessage" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL DEFAULT 'ear-core',
  "channelId" TEXT NOT NULL,
  "senderName" TEXT NOT NULL,
  "senderEmail" TEXT,
  "senderRole" TEXT NOT NULL DEFAULT 'staff',
  "body" TEXT NOT NULL,
  "mentionsJson" JSONB,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RentalChatMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RentalChatMessage_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "RentalChatChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "RentalChatMessage_tenantId_idx" ON "RentalChatMessage"("tenantId");
CREATE INDEX IF NOT EXISTS "RentalChatMessage_tenantId_channelId_createdAt_idx" ON "RentalChatMessage"("tenantId", "channelId", "createdAt");
