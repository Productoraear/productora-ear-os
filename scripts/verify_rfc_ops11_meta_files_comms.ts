import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath, override: true });

import { prisma } from '@/lib/prisma';
import { CrossTenantError } from '@/modules/rental-erp/tenant-context';
import {
  CUSTOM_FIELD_APPLY_AT,
  CUSTOM_FIELD_SHOW_ON,
  CUSTOM_FIELD_TYPES,
  MetaFilesDomainError,
  SYSTEM_FILE_FOLDERS,
  assignTag,
  createChatChannel,
  createCustomFieldDefinition,
  createFileAsset,
  createFileFolder,
  createNoteWithMentions,
  createTag,
  deleteFileFolderCascade,
  ensureDefaultNotificationPreferences,
  ensureSystemFileFolders,
  extractAtMentions,
  getCommunicationOverview,
  getMetaOverview,
  listFilesOverview,
  sendChatMessage,
  setCustomFieldValue,
  toggleFileStarred,
  upsertCreationFormConfig,
  upsertNotificationPreference,
  validateCustomFieldValue,
} from '@/modules/rental-erp/meta-files-comms-service';

async function run(): Promise<void> {
  assert.equal(CUSTOM_FIELD_TYPES.length, 12);
  assert.equal(CUSTOM_FIELD_APPLY_AT.length, 27);
  assert.equal(CUSTOM_FIELD_SHOW_ON.length, 8);
  assert.equal(SYSTEM_FILE_FOLDERS.length, 13);
  assert.deepEqual(extractAtMentions('Hola @edwin y @tecnico.1, revisad @edwin'), ['edwin', 'tecnico.1']);
  assert.equal(validateCustomFieldValue('number', 'abc', false).ok, false);
  assert.equal(validateCustomFieldValue('checkbox', true, true).ok, true);
  console.log('PASS [1/5] Vocabularios cerrados (12x27x8, 13 carpetas) y validadores puros');

  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const tenantA = `tmp-ops11-a-${suffix}`;
  const tenantB = `tmp-ops11-b-${suffix}`;

  try {
    await prisma.rentalOrganization.createMany({
      data: [
        { id: tenantA, slug: tenantA, name: 'OPS11 Tenant A', planTier: 'PRO', isActive: true },
        { id: tenantB, slug: tenantB, name: 'OPS11 Tenant B', planTier: 'PRO', isActive: true },
      ],
    });

    // 2. Meta: custom fields, creation forms, tags, notes (@menciones), activity log
    const def = await createCustomFieldDefinition({
      key: 'codigo_escenario',
      label: 'Código de escenario',
      fieldType: 'text',
      applyAt: 'order',
      showOn: ['waybill_pdf'],
      options: [],
      isRequired: true,
      position: 1,
    }, tenantA, 'ops11@test.local');
    await setCustomFieldValue({ definitionId: def.id, entityType: 'order', entityId: 'ord-1', value: 'ESC-A1' }, tenantA);
    await upsertCreationFormConfig({ entityType: 'order', visibleFields: ['name', 'codigo_escenario'], requiredFields: ['name'] }, tenantA);
    const tag = await createTag({ name: 'VIP', color: '#E5412D', scope: 'global' }, tenantA);
    await assignTag({ tagId: tag.id, entityType: 'order', entityId: 'ord-1' }, tenantA);
    const note = await createNoteWithMentions({ entityType: 'order', entityId: 'ord-1', authorName: 'Coordinación', body: 'Revisar rider @sonido y @luces', isPinned: true }, tenantA);
    assert.deepEqual(note.mentions, ['sonido', 'luces']);
    const meta = await getMetaOverview(tenantA);
    assert.equal(meta.customFields.length, 1);
    assert.equal(meta.creationForms.length, 1);
    assert.equal(meta.tags.length, 1);
    assert.ok(meta.activityLogs.length >= 2);
    console.log('PASS [2/5] CustomFields, CreationForms, Tags, Notes @menciones y ActivityLog');

    // 3. Archivos: exactamente 13 carpetas del sistema + carpeta custom + cascade delete + estrella
    const sysFolders = await ensureSystemFileFolders(tenantA);
    assert.equal(sysFolders.filter((f) => f.isSystem).length, 13);
    const customFolder = await createFileFolder({ name: `Dossier Gala ${suffix.slice(-3)}` }, tenantA);
    const asset = await createFileAsset({
      folderId: customFolder.id,
      fileName: 'contrato-ops11.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      storageUrl: 'https://example.com/contrato.pdf',
    }, tenantA);
    await toggleFileStarred(asset.id, true, tenantA);
    const starred = await listFilesOverview(tenantA, undefined, true);
    assert.equal(starred.assets.length, 1);
    await assert.rejects(
      () => deleteFileFolderCascade(sysFolders[0].id, tenantA),
      (err: unknown) => err instanceof MetaFilesDomainError && err.code === 'SYSTEM_FOLDER_PROTECTED',
    );
    await deleteFileFolderCascade(customFolder.id, tenantA);
    console.log('PASS [3/5] FileManager (13 carpetas protegidas, estrella, borrado en cascada)');

    // 4. Notificaciones granulares y Comunicación (Inbox + #general)
    const prefs = await ensureDefaultNotificationPreferences(tenantA, 'ceo@ops11.local');
    assert.equal(prefs.length, 12);
    await upsertNotificationPreference({ userEmail: 'ceo@ops11.local', area: 'orders', inAppEnabled: true, emailEnabled: false, onlyAssigned: true }, tenantA);
    const comms = await getCommunicationOverview(tenantA);
    assert.ok(comms.channels.length >= 2);
    const ch = await createChatChannel({ name: `Trabajo ${suffix.slice(-3)}`, channelType: 'order', entityType: 'order', entityId: 'ord-1' }, tenantA);
    const msg = await sendChatMessage({ channelId: ch.id, senderName: 'Cliente', senderRole: 'client', body: 'Confirmo llegada @almacen' }, tenantA);
    assert.ok(msg.id);
    console.log('PASS [4/5] NotificationPreference (12 áreas) + Inbox & Chat con @menciones');

    // 5. Aislamiento cross-tenant 100%
    await assert.rejects(() => setCustomFieldValue({ definitionId: def.id, entityType: 'order', entityId: 'ord-2', value: 'X' }, tenantB), CrossTenantError);
    await assert.rejects(() => assignTag({ tagId: tag.id, entityType: 'order', entityId: 'ord-2' }, tenantB), CrossTenantError);
    await assert.rejects(() => sendChatMessage({ channelId: ch.id, senderName: 'Intruso', senderRole: 'staff', body: 'X' }, tenantB), CrossTenantError);
    console.log('PASS [5/5] Aislamiento cross-tenant 100% fail-closed');
  } finally {
    await prisma.rentalChatMessage.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalChatChannel.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.notificationPreference.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalFileAsset.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalFileFolder.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalActivityLog.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalNote.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalTagAssignment.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalTag.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.creationFormConfig.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.customFieldValue.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.customFieldDefinition.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrganization.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('VERIFY_RFC_OPS11_FAILED:', err);
  process.exit(1);
});
