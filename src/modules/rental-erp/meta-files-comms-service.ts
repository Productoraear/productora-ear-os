import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  assertSameTenant,
  assertTenantId,
  scopeByTenant,
} from '@/modules/rental-erp/tenant-context';

// =========================================================================
// VOCABULARIOS CERRADOS (RFC-OPS-11 · Meta, 13 Carpetas y Comunicación)
// =========================================================================

export const CUSTOM_FIELD_TYPES = [
  'text',
  'multitext',
  'number',
  'dropdown',
  'checkbox',
  'radio',
  'date',
  'contact',
  'item',
  'space',
  'staff_member',
  'vehicle',
] as const;

export const CUSTOM_FIELD_APPLY_AT = [
  'order',
  'project',
  'item',
  'serialized_item',
  'kit',
  'space',
  'vehicle',
  'staff',
  'service',
  'internal_service',
  'contact',
  'related_contact',
  'opportunity',
  'quote',
  'proforma',
  'contract',
  'invoice',
  'credit_note',
  'waybill',
  'incident',
  'repair_ticket',
  'subrental',
  'purchase_request',
  'purchase_order',
  'supplier_invoice',
  'task',
  'disposal',
] as const;

export const CUSTOM_FIELD_SHOW_ON = [
  'quote_pdf',
  'proforma_pdf',
  'contract_pdf',
  'invoice_pdf',
  'credit_note_pdf',
  'waybill_pdf',
  'repair_ticket_pdf',
  'purchase_order_pdf',
] as const;

export const SYSTEM_FILE_FOLDERS: ReadonlyArray<{
  readonly name: string;
  readonly slug: string;
  readonly entityType: string;
  readonly position: number;
}> = [
  { name: 'Inventario', slug: 'inventario', entityType: 'item', position: 0 },
  { name: 'Contactos', slug: 'contactos', entityType: 'contact', position: 1 },
  { name: 'Espacios', slug: 'espacios', entityType: 'space', position: 2 },
  { name: 'Trabajos', slug: 'trabajos', entityType: 'order', position: 3 },
  { name: 'Proyectos', slug: 'proyectos', entityType: 'project', position: 4 },
  { name: 'Oportunidades', slug: 'oportunidades', entityType: 'opportunity', position: 5 },
  { name: 'Servicios', slug: 'servicios', entityType: 'service', position: 6 },
  { name: 'Personal', slug: 'personal', entityType: 'staff', position: 7 },
  { name: 'Vehículos', slug: 'vehiculos', entityType: 'vehicle', position: 8 },
  { name: 'Incidencias', slug: 'incidencias', entityType: 'incident', position: 9 },
  { name: 'Partes de Reparación', slug: 'partes-reparacion', entityType: 'repair_ticket', position: 10 },
  { name: 'Órdenes de Compra', slug: 'ordenes-compra', entityType: 'purchase_order', position: 11 },
  { name: 'Facturas de Compra', slug: 'facturas-compra', entityType: 'supplier_invoice', position: 12 },
];

export const NOTIFICATION_AREAS = [
  'orders',
  'projects',
  'inventory',
  'incidents',
  'repairs',
  'fleet',
  'staff',
  'purchasing',
  'finance',
  'crm',
  'tasks',
  'messages',
] as const;

export class MetaFilesDomainError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 409) {
    super(message);
    this.name = 'MetaFilesDomainError';
    this.code = code;
    this.status = status;
  }
}

// =========================================================================
// FUNCIONES PURAS
// =========================================================================

export function extractAtMentions(body: string): string[] {
  const matches = body.match(/@([a-zA-Z0-9._-]{2,40})/g) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

export function validateCustomFieldValue(
  fieldType: string,
  value: unknown,
  isRequired: boolean,
): { ok: boolean; reason?: string } {
  if (value === null || value === undefined || value === '') {
    return isRequired ? { ok: false, reason: 'REQUIRED_FIELD_EMPTY' } : { ok: true };
  }
  if (fieldType === 'number' && typeof value !== 'number') {
    return { ok: false, reason: 'EXPECTED_NUMBER' };
  }
  if (fieldType === 'checkbox' && typeof value !== 'boolean') {
    return { ok: false, reason: 'EXPECTED_BOOLEAN' };
  }
  if (fieldType === 'date' && typeof value === 'string' && Number.isNaN(Date.parse(value))) {
    return { ok: false, reason: 'INVALID_DATE' };
  }
  return { ok: true };
}

function slugify(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'carpeta';
}

// =========================================================================
// SCHEMAS ZOD .STRICT()
// =========================================================================

export const CreateCustomFieldDefSchema = z
  .object({
    key: z.string().trim().min(2).max(60).regex(/^[a-z0-9_]+$/),
    label: z.string().trim().min(2).max(120),
    fieldType: z.enum(CUSTOM_FIELD_TYPES),
    applyAt: z.enum(CUSTOM_FIELD_APPLY_AT),
    showOn: z.array(z.enum(CUSTOM_FIELD_SHOW_ON)).max(8).default([]),
    options: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
    isRequired: z.boolean().default(false),
    position: z.number().int().min(0).max(1000).default(0),
  })
  .strict();

export const SetCustomFieldValueSchema = z
  .object({
    definitionId: z.string().min(1),
    entityType: z.enum(CUSTOM_FIELD_APPLY_AT),
    entityId: z.string().min(1),
    value: z.unknown(),
  })
  .strict();

export const UpsertCreationFormConfigSchema = z
  .object({
    entityType: z.enum(CUSTOM_FIELD_APPLY_AT),
    visibleFields: z.array(z.string().trim().min(1).max(80)).max(60),
    requiredFields: z.array(z.string().trim().min(1).max(80)).max(60),
    defaultValues: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const CreateTagSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#050609'),
    scope: z.string().trim().min(2).max(40).default('global'),
  })
  .strict();

export const AssignTagSchema = z
  .object({
    tagId: z.string().min(1),
    entityType: z.string().trim().min(2).max(40),
    entityId: z.string().min(1),
  })
  .strict();

export const CreateNoteSchema = z
  .object({
    entityType: z.string().trim().min(2).max(40),
    entityId: z.string().min(1),
    authorName: z.string().trim().min(2).max(120),
    authorEmail: z.string().trim().max(160).optional().nullable(),
    body: z.string().trim().min(1).max(2000),
    isPinned: z.boolean().default(false),
  })
  .strict();

export const CreateFileFolderSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    parentId: z.string().trim().max(120).optional().nullable(),
  })
  .strict();

export const CreateFileAssetSchema = z
  .object({
    folderId: z.string().min(1),
    fileName: z.string().trim().min(1).max(200),
    mimeType: z.string().trim().min(3).max(120).default('application/pdf'),
    sizeBytes: z.number().int().min(0).max(500_000_000).default(0),
    storageUrl: z.string().trim().min(1).max(500),
    entityType: z.string().trim().max(40).optional().nullable(),
    entityId: z.string().trim().max(120).optional().nullable(),
    uploadedBy: z.string().trim().max(160).optional().nullable(),
  })
  .strict();

export const UpdateNotificationPrefSchema = z
  .object({
    userEmail: z.string().trim().min(3).max(160),
    area: z.enum(NOTIFICATION_AREAS),
    inAppEnabled: z.boolean(),
    emailEnabled: z.boolean(),
    onlyAssigned: z.boolean().default(false),
  })
  .strict();

export const CreateChatChannelSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    channelType: z.enum(['team', 'client_inbox', 'order', 'dm']).default('team'),
    entityType: z.string().trim().max(40).optional().nullable(),
    entityId: z.string().trim().max(120).optional().nullable(),
  })
  .strict();

export const SendChatMessageSchema = z
  .object({
    channelId: z.string().min(1),
    senderName: z.string().trim().min(2).max(120),
    senderEmail: z.string().trim().max(160).optional().nullable(),
    senderRole: z.enum(['staff', 'client', 'system']).default('staff'),
    body: z.string().trim().min(1).max(2000),
  })
  .strict();

// =========================================================================
// 1. META-PLATAFORMA: CAMPOS, FORMULARIOS, TAGS, NOTAS Y ACTIVITY LOG
// =========================================================================

export async function getMetaOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [customFields, creationForms, tags, notes, activityLogs] = await Promise.all([
    prisma.customFieldDefinition.findMany({ where: scopeByTenant(tid), orderBy: [{ applyAt: 'asc' }, { position: 'asc' }] }),
    prisma.creationFormConfig.findMany({ where: scopeByTenant(tid), orderBy: { entityType: 'asc' } }),
    prisma.rentalTag.findMany({ where: scopeByTenant(tid), include: { _count: { select: { assignments: true } } }, orderBy: { name: 'asc' } }),
    prisma.rentalNote.findMany({ where: scopeByTenant(tid), orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.rentalActivityLog.findMany({ where: scopeByTenant(tid), orderBy: { createdAt: 'desc' }, take: 100 }),
  ]);

  return {
    tenantId: tid,
    customFields,
    creationForms,
    tags: tags.map((t) => ({ id: t.id, name: t.name, color: t.color, scope: t.scope, assignmentsCount: t._count.assignments })),
    notes: notes.map((n) => ({ ...n, mentions: Array.isArray(n.mentionsJson) ? (n.mentionsJson as string[]) : [], createdAt: n.createdAt.toISOString() })),
    activityLogs: activityLogs.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
  };
}

export async function createCustomFieldDefinition(
  input: z.infer<typeof CreateCustomFieldDefSchema>,
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  const def = await prisma.customFieldDefinition.create({
    data: {
      tenantId: tid,
      key: input.key,
      label: input.label,
      fieldType: input.fieldType,
      applyAt: input.applyAt,
      showOnJson: input.showOn,
      optionsJson: input.options,
      isRequired: input.isRequired,
      position: input.position,
    },
  });
  await prisma.rentalActivityLog.create({
    data: {
      tenantId: tid,
      entityType: 'custom_field',
      entityId: def.id,
      action: 'created',
      actorEmail: actorEmail ?? null,
      summary: `Campo personalizado "${def.label}" (${def.fieldType}) añadido a ${def.applyAt}`,
    },
  });
  return def;
}

export async function setCustomFieldValue(
  input: z.infer<typeof SetCustomFieldValueSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const def = await prisma.customFieldDefinition.findUnique({ where: { id: input.definitionId } });
  if (!def) throw new MetaFilesDomainError('FIELD_NOT_FOUND', 'Campo no encontrado.', 404);
  assertSameTenant(def.tenantId, tid);
  const check = validateCustomFieldValue(def.fieldType, input.value, def.isRequired);
  if (!check.ok) throw new MetaFilesDomainError(check.reason ?? 'INVALID_VALUE', 'Valor no válido para el tipo de campo.', 400);

  return prisma.customFieldValue.upsert({
    where: {
      tenantId_definitionId_entityType_entityId: {
        tenantId: tid,
        definitionId: def.id,
        entityType: input.entityType,
        entityId: input.entityId,
      },
    },
    create: {
      tenantId: tid,
      definitionId: def.id,
      entityType: input.entityType,
      entityId: input.entityId,
      valueJson: (input.value ?? null) as object,
    },
    update: { valueJson: (input.value ?? null) as object },
  });
}

export async function upsertCreationFormConfig(
  input: z.infer<typeof UpsertCreationFormConfigSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.creationFormConfig.upsert({
    where: { tenantId_entityType: { tenantId: tid, entityType: input.entityType } },
    create: {
      tenantId: tid,
      entityType: input.entityType,
      visibleFieldsJson: input.visibleFields,
      requiredFieldsJson: input.requiredFields,
      defaultValuesJson: (input.defaultValues ?? {}) as object,
    },
    update: {
      visibleFieldsJson: input.visibleFields,
      requiredFieldsJson: input.requiredFields,
      defaultValuesJson: (input.defaultValues ?? {}) as object,
    },
  });
}

export async function createTag(input: z.infer<typeof CreateTagSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalTag.create({
    data: { tenantId: tid, name: input.name, color: input.color, scope: input.scope },
  });
}

export async function assignTag(input: z.infer<typeof AssignTagSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const tag = await prisma.rentalTag.findUnique({ where: { id: input.tagId } });
  if (!tag) throw new MetaFilesDomainError('TAG_NOT_FOUND', 'Etiqueta no encontrada.', 404);
  assertSameTenant(tag.tenantId, tid);
  return prisma.rentalTagAssignment.upsert({
    where: {
      tenantId_tagId_entityType_entityId: {
        tenantId: tid,
        tagId: tag.id,
        entityType: input.entityType,
        entityId: input.entityId,
      },
    },
    create: { tenantId: tid, tagId: tag.id, entityType: input.entityType, entityId: input.entityId },
    update: {},
  });
}

export async function createNoteWithMentions(
  input: z.infer<typeof CreateNoteSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const mentions = extractAtMentions(input.body);
  const note = await prisma.rentalNote.create({
    data: {
      tenantId: tid,
      entityType: input.entityType,
      entityId: input.entityId,
      authorName: input.authorName,
      authorEmail: input.authorEmail ?? null,
      body: input.body,
      mentionsJson: mentions,
      isPinned: input.isPinned,
    },
  });
  await prisma.rentalActivityLog.create({
    data: {
      tenantId: tid,
      entityType: input.entityType,
      entityId: input.entityId,
      action: 'note_added',
      actorEmail: input.authorEmail ?? null,
      summary: `Nota añadida por ${input.authorName}${mentions.length ? ` (menciones: ${mentions.join(', ')})` : ''}`,
    },
  });
  return { ...note, mentions };
}

// =========================================================================
// 2. GESTOR DE ARCHIVOS (13 CARPETAS DEL SISTEMA + FAVORITOS)
// =========================================================================

export async function ensureSystemFileFolders(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const sysCount = await prisma.rentalFileFolder.count({ where: scopeByTenant(tid, { isSystem: true }) });
  if (sysCount < SYSTEM_FILE_FOLDERS.length) {
    await prisma.rentalFileFolder.createMany({
      data: SYSTEM_FILE_FOLDERS.map((f) => ({
        tenantId: tid,
        name: f.name,
        slug: f.slug,
        entityType: f.entityType,
        isSystem: true,
        position: f.position,
      })),
      skipDuplicates: true,
    });
  }
  return prisma.rentalFileFolder.findMany({
    where: scopeByTenant(tid),
    include: { _count: { select: { assets: true } } },
    orderBy: [{ isSystem: 'desc' }, { position: 'asc' }, { name: 'asc' }],
  });
}

export async function listFilesOverview(tenantId: string, folderId?: string, starredOnly = false) {
  const tid = assertTenantId(tenantId);
  const folders = await ensureSystemFileFolders(tid);
  const assets = await prisma.rentalFileAsset.findMany({
    where: scopeByTenant(tid, {
      ...(folderId ? { folderId } : {}),
      ...(starredOnly ? { isStarred: true } : {}),
    }),
    include: { folder: { select: { name: true, slug: true } } },
    orderBy: { createdAt: 'desc' },
    take: 300,
  });

  return {
    tenantId: tid,
    folders: folders.map((f) => ({
      id: f.id,
      name: f.name,
      slug: f.slug,
      entityType: f.entityType,
      isSystem: f.isSystem,
      assetsCount: f._count.assets,
    })),
    assets: assets.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    })),
    starredCount: assets.filter((a) => a.isStarred).length,
  };
}

export async function createFileFolder(input: z.infer<typeof CreateFileFolderSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalFileFolder.create({
    data: {
      tenantId: tid,
      name: input.name,
      slug: slugify(input.name),
      parentId: input.parentId ?? null,
      isSystem: false,
      position: 100,
    },
  });
}

export async function createFileAsset(input: z.infer<typeof CreateFileAssetSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const folder = await prisma.rentalFileFolder.findUnique({ where: { id: input.folderId } });
  if (!folder) throw new MetaFilesDomainError('FOLDER_NOT_FOUND', 'Carpeta no encontrada.', 404);
  assertSameTenant(folder.tenantId, tid);
  return prisma.rentalFileAsset.create({
    data: {
      tenantId: tid,
      folderId: folder.id,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      storageUrl: input.storageUrl,
      entityType: input.entityType ?? folder.entityType ?? null,
      entityId: input.entityId ?? null,
      uploadedBy: input.uploadedBy ?? null,
    },
  });
}

export async function toggleFileStarred(assetId: string, isStarred: boolean, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const asset = await prisma.rentalFileAsset.findUnique({ where: { id: assetId } });
  if (!asset) throw new MetaFilesDomainError('ASSET_NOT_FOUND', 'Archivo no encontrado.', 404);
  assertSameTenant(asset.tenantId, tid);
  return prisma.rentalFileAsset.update({ where: { id: asset.id }, data: { isStarred } });
}

export async function deleteFileAsset(assetId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const asset = await prisma.rentalFileAsset.findUnique({ where: { id: assetId } });
  if (!asset) throw new MetaFilesDomainError('ASSET_NOT_FOUND', 'Archivo no encontrado.', 404);
  assertSameTenant(asset.tenantId, tid);
  await prisma.rentalFileAsset.delete({ where: { id: asset.id } });
  return { deletedId: asset.id };
}

export async function deleteFileFolderCascade(folderId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const folder = await prisma.rentalFileFolder.findUnique({ where: { id: folderId } });
  if (!folder) throw new MetaFilesDomainError('FOLDER_NOT_FOUND', 'Carpeta no encontrada.', 404);
  assertSameTenant(folder.tenantId, tid);
  if (folder.isSystem) throw new MetaFilesDomainError('SYSTEM_FOLDER_PROTECTED', 'No se pueden eliminar las 13 carpetas del sistema.', 409);
  await prisma.rentalFileFolder.delete({ where: { id: folder.id } });
  return { deletedFolderId: folder.id };
}

// =========================================================================
// 3. NOTIFICACIONES GRANULARES Y COMUNICACIÓN (INBOX + CHAT)
// =========================================================================

export async function ensureDefaultNotificationPreferences(tenantId: string, userEmail: string) {
  const tid = assertTenantId(tenantId);
  const count = await prisma.notificationPreference.count({ where: scopeByTenant(tid, { userEmail }) });
  if (count < NOTIFICATION_AREAS.length) {
    await prisma.notificationPreference.createMany({
      data: NOTIFICATION_AREAS.map((area) => ({
        tenantId: tid,
        userEmail,
        area,
        inAppEnabled: true,
        emailEnabled: area === 'orders' || area === 'incidents' || area === 'messages',
        onlyAssigned: false,
      })),
      skipDuplicates: true,
    });
  }
  return prisma.notificationPreference.findMany({ where: scopeByTenant(tid, { userEmail }), orderBy: { area: 'asc' } });
}

export async function upsertNotificationPreference(
  input: z.infer<typeof UpdateNotificationPrefSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.notificationPreference.upsert({
    where: {
      tenantId_userEmail_area: { tenantId: tid, userEmail: input.userEmail, area: input.area },
    },
    create: { tenantId: tid, ...input },
    update: {
      inAppEnabled: input.inAppEnabled,
      emailEnabled: input.emailEnabled,
      onlyAssigned: input.onlyAssigned,
    },
  });
}

export async function ensureDefaultChatChannels(tenantId: string) {
  const tid = assertTenantId(tenantId);
  await prisma.rentalChatChannel.createMany({
    data: [
      { tenantId: tid, slug: 'general', name: '#general', channelType: 'team' },
      { tenantId: tid, slug: 'bandeja-clientes', name: 'Bandeja Portal Cliente', channelType: 'client_inbox' },
    ],
    skipDuplicates: true,
  });
  return prisma.rentalChatChannel.findMany({
    where: scopeByTenant(tid, { isArchived: false }),
    include: {
      messages: { orderBy: { createdAt: 'desc' }, take: 30 },
    },
    orderBy: { name: 'asc' },
  });
}

export async function getCommunicationOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const channels = await ensureDefaultChatChannels(tid);
  return {
    tenantId: tid,
    channels: channels.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      channelType: c.channelType,
      messages: c.messages.slice().reverse().map((m) => ({
        id: m.id,
        senderName: m.senderName,
        senderRole: m.senderRole,
        body: m.body,
        mentions: Array.isArray(m.mentionsJson) ? (m.mentionsJson as string[]) : [],
        createdAt: m.createdAt.toISOString(),
      })),
    })),
  };
}

export async function createChatChannel(input: z.infer<typeof CreateChatChannelSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalChatChannel.create({
    data: {
      tenantId: tid,
      slug: slugify(input.name),
      name: input.name,
      channelType: input.channelType,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
    },
  });
}

export async function sendChatMessage(input: z.infer<typeof SendChatMessageSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const ch = await prisma.rentalChatChannel.findUnique({ where: { id: input.channelId } });
  if (!ch) throw new MetaFilesDomainError('CHANNEL_NOT_FOUND', 'Canal no encontrado.', 404);
  assertSameTenant(ch.tenantId, tid);
  const mentions = extractAtMentions(input.body);
  return prisma.rentalChatMessage.create({
    data: {
      tenantId: tid,
      channelId: ch.id,
      senderName: input.senderName,
      senderEmail: input.senderEmail ?? null,
      senderRole: input.senderRole,
      body: input.body,
      mentionsJson: mentions,
    },
  });
}
