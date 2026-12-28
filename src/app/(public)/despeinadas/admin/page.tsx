import React from 'react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import DespeinadasAdminPanel from '@/components/despeinadas/DespeinadasAdminPanel';
import {
  DESPEINADAS_SESSION_COOKIE,
  verifyDespeinadasSessionToken,
} from '@/lib/despeinadas/despeinadas-auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Panel de Tere · Gestión de Equipo | Productora EAR',
  description:
    'Panel privado de gestión de equipo, trabajadoras, asignación manual o automática y agenda diaria para Despeinadas Estilistas en Méntrida (Toledo).',
  robots: { index: false, follow: false },
};

export default async function DespeinadasAdminPage(): Promise<React.JSX.Element> {
  const cookieStore = await cookies();
  const token = cookieStore.get(DESPEINADAS_SESSION_COOKIE)?.value;
  const session = verifyDespeinadasSessionToken(token);

  return (
    <DespeinadasAdminPanel
      initialAuthenticated={session.authenticated}
      initialUserEmail={session.email}
    />
  );
}
