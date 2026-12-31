import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { AlmacenImportClient } from '@/components/admin/almacen/AlmacenImportClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Importar Excel y CSV · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

export default async function AdminAlmacenImportarPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/importar');
  }
  return <AlmacenImportClient />;
}
