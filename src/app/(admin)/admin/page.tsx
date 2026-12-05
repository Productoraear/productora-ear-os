import React from 'react';
import { redirect } from 'next/navigation';
import MesaDeMando from '@/components/admin/cockpit/MesaDeMando';
import { buildAdminCockpitSnapshot } from '@/lib/admin/cockpit-aggregator';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * 🏛️ MESA DE MANDO HUMANA Y DETERMINISTA
 * ────────────────────────────────────────────────────────────────────────────
 * `/admin` deja de ser una vitrina técnica: monta el tablero elástico con sus
 * cuatro bloques esenciales (voz, caja, agenda y contactos) y suma módulos según
 * el modo elegido (Operación / Dirección).
 *
 * La sonda de base de datos se ejecuta UNA vez en el servidor y se declara en la
 * cabecera (`dataMode`). Si la base no responde, el panel lo dice y las cifras
 * nacen a cero: jamás se pintan números de demostración (AF-1 / AF-5).
 */
export default async function AdminDashboardPage() {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin');
  }

  const snapshot = await buildAdminCockpitSnapshot();

  return <MesaDeMando dataMode={snapshot.dataMode} />;
}
