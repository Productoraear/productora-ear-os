'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface StaffOverviewData {
  tenantId: string;
  staff: Array<{
    id: string;
    fullName: string;
    roleType: string;
    specialty: string;
    hourlyCostCents: number;
    dailyRateCents: number;
    phone: string | null;
    isActive: boolean;
  }>;
  assignments: Array<{
    id: string;
    staffId: string;
    eventId: string;
    waybillId: string | null;
    startsAt: string;
    endsAt: string;
    roleInEvent: string;
    status: string;
    hasConflict: boolean;
    staff: { id: string; fullName: string; roleType: string; specialty: string };
  }>;
  timeRegistrations: Array<{
    id: string;
    staffId: string;
    clockInAt: string;
    clockOutAt: string;
    hourType: string;
    totalMinutes: number;
    costCents: number;
    approvalStatus: string;
    staff: { id: string; fullName: string; roleType: string; hourlyCostCents: number };
  }>;
  leaveRequests: Array<{
    id: string;
    staffId: string;
    type: string;
    startsAt: string;
    endsAt: string;
    status: string;
    notes: string | null;
    staff: { id: string; fullName: string; roleType: string };
  }>;
  rolePresets: Array<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    scopes: Record<string, string>;
  }>;
  members: Array<{
    id: string;
    email: string;
    role: string;
    rolePreset: string;
    permissions: Record<string, string> | null;
    isActive: boolean;
  }>;
  summary: {
    totalStaff: number;
    plantillaCount: number;
    freelanceCount: number;
    pendingHoursCount: number;
    totalApprovedLaborCostCents: number;
    pendingLeavesCount: number;
    activeConflictsCount: number;
  };
}

type TabKey = 'cuadrante' | 'tecnicos' | 'fichajes' | 'ausencias' | 'roles';

function eur(cents: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  }).format((cents || 0) / 100);
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
}

const SCOPE_LABELS: Record<string, string> = {
  operations: 'Operaciones',
  resources: 'Recursos',
  sales: 'Ventas',
  purchasing: 'Compras',
  treasury: 'Tesorería',
  incidents: 'Incidencias',
  admin: 'Admin',
};

export function AlmacenPersonalClient({
  initialData,
  apiBase = '/api/admin/almacen/personal',
  showAdminNav = true,
}: {
  initialData: StaffOverviewData;
  apiBase?: string;
  showAdminNav?: boolean;
}) {
  const [data, setData] = useState<StaffOverviewData>(initialData);
  const [tab, setTab] = useState<TabKey>('cuadrante');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [staffForm, setStaffForm] = useState({
    fullName: '',
    roleType: 'STAFF_PLANTILLA',
    specialty: 'Técnico de sonido',
    hourlyCostEur: '24',
    dailyRateEur: '190',
    phone: '',
  });

  const [asgForm, setAsgForm] = useState({
    staffId: initialData.staff[0]?.id ?? '',
    eventId: 'EVT-DEMO-01',
    startsAt: '2027-01-15T09:00',
    endsAt: '2027-01-15T18:00',
    roleInEvent: 'Responsable de audio',
  });

  const [timeForm, setTimeForm] = useState({
    staffId: initialData.staff[0]?.id ?? '',
    clockInAt: '2027-01-15T09:00',
    clockOutAt: '2027-01-15T17:00',
    hourType: 'NORMAL',
  });

  const [leaveForm, setLeaveForm] = useState({
    staffId: initialData.staff[0]?.id ?? '',
    type: 'VACACIONES',
    startsAt: '2027-02-01T00:00',
    endsAt: '2027-02-05T23:59',
    notes: '',
  });

  const refresh = async () => {
    setBusy(true);
    try {
      const res = await fetch(apiBase, { signal: AbortSignal.timeout(8000) });
      const json = (await res.json()) as { ok?: boolean } & StaffOverviewData;
      if (res.ok && json.ok) {
        setData(json);
      }
    } catch {
      setFeedback({ kind: 'err', text: 'No se pudo actualizar el panel de personal.' });
    } finally {
      setBusy(false);
    }
  };

  const mutate = async (method: 'POST' | 'PATCH', entity: string, payload: unknown, okMsg: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity, data: payload }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; errorCode?: string };
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'err', text: json.message ?? json.errorCode ?? 'Operación no permitida.' });
        return;
      }
      setFeedback({ kind: 'ok', text: okMsg });
      await refresh();
    } catch {
      setFeedback({ kind: 'err', text: 'Error de conexión. Inténtalo de nuevo.' });
    } finally {
      setBusy(false);
    }
  };

  const totalPendingCostCents = useMemo(
    () =>
      data.timeRegistrations
        .filter((t) => t.approvalStatus === 'PENDING')
        .reduce((acc, t) => acc + t.costCents, 0),
    [data.timeRegistrations],
  );

  return (
    <div className="space-y-6 bg-[#F9F9F9] text-[#050609]">
      <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
              Equipo y turnos · {data.tenantId}
            </p>
            <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em] text-[#050609]">
              Personal, cuadrantes, fichajes y roles
            </h1>
            <p className="mt-1 text-sm text-[#52565E]">
              Asigna técnicos de plantilla o freelance con control automático de solapes, horas reales y permisos.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 font-mono text-xs uppercase text-[#050609] hover:border-[#E5412D] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {showAdminNav ? <AlmacenSubNav active="personal" /> : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Plantilla activa', value: String(data.summary.plantillaCount) },
            { label: 'Freelance activos', value: String(data.summary.freelanceCount) },
            { label: 'Solapes activos', value: String(data.summary.activeConflictsCount), alert: data.summary.activeConflictsCount > 0 },
            { label: 'Horas pendientes', value: String(data.summary.pendingHoursCount) },
            { label: 'Coste aprobado', value: eur(data.summary.totalApprovedLaborCostCents) },
          ].map((k) => (
            <div key={k.label} className="rounded-none border border-black/10 bg-[#F9F9F9] p-3">
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#52565E]">{k.label}</div>
              <div className={`mt-1 font-mono text-lg font-semibold ${k.alert ? 'text-[#E5412D]' : 'text-[#050609]'}`}>
                {k.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-[2px] border px-4 py-2.5 text-xs font-mono ${
            feedback.kind === 'ok'
              ? 'border-emerald-700/30 bg-emerald-50 text-emerald-800'
              : 'border-red-700/30 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'cuadrante', label: `Cuadrante (${data.assignments.length})`, icon: CalendarDays },
            { id: 'tecnicos', label: `Técnicos (${data.staff.length})`, icon: Users },
            { id: 'fichajes', label: `Fichajes (${data.timeRegistrations.length})`, icon: Clock },
            { id: 'ausencias', label: `Ausencias (${data.leaveRequests.length})`, icon: AlertTriangle },
            { id: 'roles', label: `Roles y permisos (${data.rolePresets.length})`, icon: ShieldCheck },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-2 font-mono text-xs uppercase tracking-[0.06em] cursor-pointer ${
                active
                  ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                  : 'border-black/15 bg-[#FFFFFF] text-[#52565E] hover:border-[#E5412D] hover:text-[#050609]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'cuadrante' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate(
                'POST',
                'assignment',
                {
                  staffId: asgForm.staffId || data.staff[0]?.id,
                  eventId: asgForm.eventId,
                  startsAt: asgForm.startsAt,
                  endsAt: asgForm.endsAt,
                  roleInEvent: asgForm.roleInEvent,
                },
                'Turno asignado sin conflictos horarios.',
              );
            }}
            className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-3"
          >
            <h2 className="font-mono text-xs uppercase tracking-[0.08em] text-[#050609]">Nueva asignación</h2>
            <select
              value={asgForm.staffId || data.staff[0]?.id || ''}
              onChange={(e) => setAsgForm((s) => ({ ...s, staffId: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            >
              {data.staff.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({m.specialty})
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Código de evento"
              value={asgForm.eventId}
              onChange={(e) => setAsgForm((s) => ({ ...s, eventId: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Rol en evento"
              value={asgForm.roleInEvent}
              onChange={(e) => setAsgForm((s) => ({ ...s, roleInEvent: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="datetime-local"
                value={asgForm.startsAt}
                onChange={(e) => setAsgForm((s) => ({ ...s, startsAt: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-2 py-2 text-xs"
              />
              <input
                type="datetime-local"
                value={asgForm.endsAt}
                onChange={(e) => setAsgForm((s) => ({ ...s, endsAt: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-2 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy || data.staff.length === 0}
              className="w-full rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] hover:bg-[#c93523] disabled:opacity-50 cursor-pointer"
            >
              Asignar turno
            </button>
          </form>

          <div className="lg:col-span-2 rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
                <tr>
                  <th className="p-3">Técnico</th>
                  <th className="p-3">Evento / Rol</th>
                  <th className="p-3">Horario</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.assignments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-[#52565E]">
                      Sin turnos asignados aún.
                    </td>
                  </tr>
                ) : (
                  data.assignments.map((a) => (
                    <tr key={a.id} className={a.hasConflict ? 'bg-red-50' : ''}>
                      <td className="p-3 font-medium text-[#050609]">
                        {a.staff.fullName}
                        {a.hasConflict ? (
                          <span className="ml-2 inline-block rounded-[2px] bg-[#E5412D] px-1.5 py-0.5 font-mono text-[9px] text-[#FFFFFF]">
                            SOLAPE
                          </span>
                        ) : null}
                      </td>
                      <td className="p-3">
                        <div className="font-mono text-[#050609]">{a.eventId}</div>
                        <div className="text-[#52565E]">{a.roleInEvent}</div>
                      </td>
                      <td className="p-3 font-mono text-[11px] text-[#52565E]">
                        {fmtDate(a.startsAt)} → {fmtDate(a.endsAt)}
                      </td>
                      <td className="p-3 font-mono text-[10px]">{a.status}</td>
                      <td className="p-3">
                        <select
                          aria-label="Cambiar estado de asignación"
                          value={a.status}
                          onChange={(e) =>
                            void mutate('PATCH', 'assignment', { id: a.id, status: e.target.value }, 'Estado actualizado.')
                          }
                          className="rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px]"
                        >
                          {['ASSIGNED', 'CONFIRMED', 'ACCEPTED', 'COMPLETED', 'CANCELLED'].map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'tecnicos' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate(
                'POST',
                'staff',
                {
                  fullName: staffForm.fullName,
                  roleType: staffForm.roleType,
                  specialty: staffForm.specialty,
                  hourlyCostCents: Math.round(Number(staffForm.hourlyCostEur || '0') * 100),
                  dailyRateCents: Math.round(Number(staffForm.dailyRateEur || '0') * 100),
                  phone: staffForm.phone || null,
                },
                'Técnico añadido al equipo.',
              );
              setStaffForm((s) => ({ ...s, fullName: '', phone: '' }));
            }}
            className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-3"
          >
            <h2 className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.08em] text-[#050609]">
              <UserPlus className="h-3.5 w-3.5 text-[#E5412D]" /> Alta de técnico
            </h2>
            <input
              required
              placeholder="Nombre completo"
              value={staffForm.fullName}
              onChange={(e) => setStaffForm((s) => ({ ...s, fullName: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            />
            <select
              value={staffForm.roleType}
              onChange={(e) => setStaffForm((s) => ({ ...s, roleType: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            >
              <option value="STAFF_PLANTILLA">Plantilla interna</option>
              <option value="FREELANCE_TECNICO">Freelance técnico</option>
            </select>
            <input
              required
              placeholder="Especialidad"
              value={staffForm.specialty}
              onChange={(e) => setStaffForm((s) => ({ ...s, specialty: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] font-mono text-[#52565E]">
                Coste €/h
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={staffForm.hourlyCostEur}
                  onChange={(e) => setStaffForm((s) => ({ ...s, hourlyCostEur: e.target.value }))}
                  className="mt-1 w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
                />
              </label>
              <label className="text-[11px] font-mono text-[#52565E]">
                Jornada €/día
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={staffForm.dailyRateEur}
                  onChange={(e) => setStaffForm((s) => ({ ...s, dailyRateEur: e.target.value }))}
                  className="mt-1 w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
                />
              </label>
            </div>
            <input
              placeholder="Teléfono (opcional)"
              value={staffForm.phone}
              onChange={(e) => setStaffForm((s) => ({ ...s, phone: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] hover:bg-[#c93523] cursor-pointer"
            >
              Guardar técnico
            </button>
          </form>

          <div className="lg:col-span-2 rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
                <tr>
                  <th className="p-3">Nombre</th>
                  <th className="p-3">Tipo</th>
                  <th className="p-3">Especialidad</th>
                  <th className="p-3 text-right">Coste/h</th>
                  <th className="p-3 text-right">Jornada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.staff.map((m) => (
                  <tr key={m.id}>
                    <td className="p-3 font-medium text-[#050609]">{m.fullName}</td>
                    <td className="p-3 font-mono text-[10px]">
                      <span className="rounded-[2px] border border-black/10 bg-[#F9F9F9] px-1.5 py-0.5">
                        {m.roleType === 'STAFF_PLANTILLA' ? 'PLANTILLA' : 'FREELANCE'}
                      </span>
                    </td>
                    <td className="p-3 text-[#52565E]">{m.specialty}</td>
                    <td className="p-3 text-right font-mono">{eur(m.hourlyCostCents)}</td>
                    <td className="p-3 text-right font-mono">{eur(m.dailyRateCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'fichajes' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate(
                'POST',
                'time',
                {
                  staffId: timeForm.staffId || data.staff[0]?.id,
                  clockInAt: timeForm.clockInAt,
                  clockOutAt: timeForm.clockOutAt,
                  hourType: timeForm.hourType,
                },
                'Fichaje registrado con cálculo de coste real.',
              );
            }}
            className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-3"
          >
            <h2 className="font-mono text-xs uppercase tracking-[0.08em] text-[#050609]">Registrar horas</h2>
            <select
              value={timeForm.staffId || data.staff[0]?.id || ''}
              onChange={(e) => setTimeForm((s) => ({ ...s, staffId: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            >
              {data.staff.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({eur(m.hourlyCostCents)}/h)
                </option>
              ))}
            </select>
            <select
              value={timeForm.hourType}
              onChange={(e) => setTimeForm((s) => ({ ...s, hourType: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            >
              <option value="NORMAL">Normal (100 %)</option>
              <option value="EXTRA">Extra (125 %)</option>
              <option value="NOCTURNA">Nocturna (130 %)</option>
              <option value="FESTIVO">Festivo (150 %)</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="datetime-local"
                value={timeForm.clockInAt}
                onChange={(e) => setTimeForm((s) => ({ ...s, clockInAt: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-2 py-2 text-xs"
              />
              <input
                type="datetime-local"
                value={timeForm.clockOutAt}
                onChange={(e) => setTimeForm((s) => ({ ...s, clockOutAt: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-2 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy || data.staff.length === 0}
              className="w-full rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
            >
              Guardar fichaje
            </button>
          </form>

          <div className="lg:col-span-2 rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
                <tr>
                  <th className="p-3">Técnico</th>
                  <th className="p-3">Tipo</th>
                  <th className="p-3 text-right">Minutos</th>
                  <th className="p-3 text-right">Coste</th>
                  <th className="p-3">Aprobación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.timeRegistrations.map((t) => (
                  <tr key={t.id}>
                    <td className="p-3 font-medium">{t.staff.fullName}</td>
                    <td className="p-3 font-mono text-[10px]">{t.hourType}</td>
                    <td className="p-3 text-right font-mono">{t.totalMinutes} min</td>
                    <td className="p-3 text-right font-mono font-semibold">{eur(t.costCents)}</td>
                    <td className="p-3">
                      {t.approvalStatus === 'APPROVED' ? (
                        <span className="inline-flex items-center gap-1 rounded-[2px] bg-emerald-50 px-2 py-0.5 font-mono text-[10px] text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" /> APROBADO
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void mutate('PATCH', 'time', { id: t.id, approvalStatus: 'APPROVED' }, 'Fichaje aprobado.')
                          }
                          className="rounded-[2px] border border-[#050609] px-2.5 py-1 font-mono text-[10px] uppercase hover:bg-[#050609] hover:text-[#FFFFFF] cursor-pointer"
                        >
                          Aprobar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-black/15 bg-[#F9F9F9] font-mono text-xs">
                <tr>
                  <td colSpan={3} className="p-3 text-[#52565E]">
                    Pendiente de aprobar: {eur(totalPendingCostCents)}
                  </td>
                  <td className="p-3 text-right font-semibold text-[#050609]">
                    Aprobado: {eur(data.summary.totalApprovedLaborCostCents)}
                  </td>
                  <td className="p-3" />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'ausencias' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate(
                'POST',
                'leave',
                {
                  staffId: leaveForm.staffId || data.staff[0]?.id,
                  type: leaveForm.type,
                  startsAt: leaveForm.startsAt,
                  endsAt: leaveForm.endsAt,
                  notes: leaveForm.notes || null,
                },
                'Solicitud de ausencia registrada.',
              );
            }}
            className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-3"
          >
            <h2 className="font-mono text-xs uppercase tracking-[0.08em] text-[#050609]">Registrar ausencia</h2>
            <select
              value={leaveForm.staffId || data.staff[0]?.id || ''}
              onChange={(e) => setLeaveForm((s) => ({ ...s, staffId: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            >
              {data.staff.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                </option>
              ))}
            </select>
            <select
              value={leaveForm.type}
              onChange={(e) => setLeaveForm((s) => ({ ...s, type: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            >
              {['VACACIONES', 'BAJA_MEDICA', 'ASUNTOS_PROPIOS', 'FORMACION', 'OTRO'].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="datetime-local"
                value={leaveForm.startsAt}
                onChange={(e) => setLeaveForm((s) => ({ ...s, startsAt: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-2 py-2 text-xs"
              />
              <input
                type="datetime-local"
                value={leaveForm.endsAt}
                onChange={(e) => setLeaveForm((s) => ({ ...s, endsAt: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-2 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy || data.staff.length === 0}
              className="w-full rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
            >
              Solicitar ausencia
            </button>
          </form>

          <div className="lg:col-span-2 rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
                <tr>
                  <th className="p-3">Técnico</th>
                  <th className="p-3">Tipo</th>
                  <th className="p-3">Periodo</th>
                  <th className="p-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.leaveRequests.map((l) => (
                  <tr key={l.id}>
                    <td className="p-3 font-medium">{l.staff.fullName}</td>
                    <td className="p-3 font-mono text-[10px]">{l.type}</td>
                    <td className="p-3 font-mono text-[11px] text-[#52565E]">
                      {fmtDate(l.startsAt)} → {fmtDate(l.endsAt)}
                    </td>
                    <td className="p-3">
                      <select
                        value={l.status}
                        aria-label="Cambiar estado de ausencia"
                        onChange={(e) =>
                          void mutate('PATCH', 'leave', { id: l.id, status: e.target.value }, 'Estado de ausencia actualizado.')
                        }
                        className="rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px]"
                      >
                        {['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'roles' ? (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {data.rolePresets.map((preset) => (
              <div key={preset.id} className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#050609]">{preset.name}</h3>
                  <span className="font-mono text-[10px] text-[#E5412D]">{preset.code}</span>
                </div>
                <p className="text-xs text-[#52565E]">{preset.description}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {Object.entries(preset.scopes).map(([scope, level]) => (
                    <span
                      key={scope}
                      className="rounded-[2px] border border-black/10 bg-[#F9F9F9] px-1.5 py-0.5 font-mono text-[10px] text-[#050609]"
                    >
                      {SCOPE_LABELS[scope] ?? scope}: {level}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
                <tr>
                  <th className="p-3">Correo</th>
                  <th className="p-3">Perfil asignado</th>
                  <th className="p-3">Cambiar perfil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.members.map((m) => (
                  <tr key={m.id}>
                    <td className="p-3 font-mono">{m.email}</td>
                    <td className="p-3 font-mono text-[11px]">{m.rolePreset}</td>
                    <td className="p-3">
                      <select
                        value={m.rolePreset}
                        aria-label={`Asignar perfil a ${m.email}`}
                        onChange={(e) =>
                          void mutate(
                            'PATCH',
                            'role',
                            { memberId: m.id, presetCode: e.target.value },
                            'Perfil de permisos actualizado.',
                          )
                        }
                        className="rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[11px]"
                      >
                        {data.rolePresets.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
