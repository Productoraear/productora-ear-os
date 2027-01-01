import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, ensureDefaultNotificationPreferences } from '@/modules/rental-erp';
import { AlmacenAjustesNotificacionesClient, type NotificationPrefRow } from '@/components/admin/almacen/AlmacenAjustesNotificacionesClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenAjustesNotificacionesPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/ajustes/notificaciones');
  const userEmail = auth.email ?? 'admin@ear-os.local';
  let prefs: NotificationPrefRow[] = [];
  try {
    prefs = await ensureDefaultNotificationPreferences(ROOT_TENANT_ID, userEmail);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_NOTIFICACIONES]', err);
    }
  }
  return <AlmacenAjustesNotificacionesClient initialPrefs={prefs} userEmail={userEmail} />;
}
