'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Files,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors,
  Shuffle,
  Trash2,
  Undo2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  OFFICIAL_SERVICES,
  type CatalogCategoryId,
} from './despeinadas-catalog';

type AssignmentMode = 'manual' | 'balanced' | 'random';
type AppointmentStatus = 'pendiente' | 'confirmada' | 'completada' | 'cancelada';
type Specialty = Exclude<CatalogCategoryId, 'Todas'>;

interface SalonStaffMember {
  id: string;
  name: string;
  role: string;
  specialties: Specialty[];
  active: boolean;
}

interface SalonAppointment {
  id: string;
  clientName: string;
  clientPhone: string;
  serviceId: string;
  serviceLabel: string;
  category: Specialty;
  priceLabel: string;
  dateIso: string;
  timeSlot: string;
  assignedStaffId: string | null;
  status: AppointmentStatus;
  note: string;
}

const STORAGE_STAFF = 'despeinadas_admin_staff_v2';
const STORAGE_APPTS = 'despeinadas_admin_appts_v1';
const STORAGE_MODE = 'despeinadas_admin_mode_v1';

const ALL_SPECIALTIES: Specialty[] = [
  'Corte',
  'Brushing y Moldeado',
  'Tinte y Mechas',
  'Recogidos y Novias',
  'Tratamientos Capilares',
  'Corporales',
  'Faciales',
  'Belleza y Estética',
  'Relajantes',
  'Otros',
];

const DEFAULT_STAFF: SalonStaffMember[] = [
  {
    id: 'staff-tere',
    name: 'María Teresa (Tere)',
    role: 'Directora · Colorimetría y Corte',
    specialties: ['Corte', 'Brushing y Moldeado', 'Tinte y Mechas', 'Recogidos y Novias', 'Tratamientos Capilares'],
    active: true,
  },
  {
    id: 'staff-2',
    name: 'Trabajadora 2',
    role: 'Estilista · Peluquería y Color',
    specialties: ['Corte', 'Brushing y Moldeado', 'Tinte y Mechas', 'Recogidos y Novias'],
    active: true,
  },
  {
    id: 'staff-3',
    name: 'Trabajadora 3',
    role: 'Estilista · Corte y Brushing',
    specialties: ['Corte', 'Brushing y Moldeado', 'Tratamientos Capilares'],
    active: true,
  },
  {
    id: 'staff-4',
    name: 'Trabajadora 4',
    role: 'Estética Integral y Faciales',
    specialties: ['Corporales', 'Faciales', 'Relajantes'],
    active: true,
  },
  {
    id: 'staff-5',
    name: 'Trabajadora 5',
    role: 'Uñas, Mirada y Depilación',
    specialties: ['Belleza y Estética', 'Otros'],
    active: true,
  },
];

function cloneDefaultStaff(): SalonStaffMember[] {
  return DEFAULT_STAFF.map((m) => ({ ...m, specialties: [...m.specialties] }));
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatPriceLabel(priceCents: number | null, isFrom: boolean): string {
  if (priceCents === null) return 'Consultar';
  const eur = priceCents / 100;
  const txt = Number.isInteger(eur) ? `${eur} €` : `${eur.toFixed(2).replace('.', ',')} €`;
  return isFrom ? `desde ${txt}` : txt;
}

function makeStaffId(): string {
  return `staff-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isValidSpecialty(val: unknown): val is Specialty {
  return typeof val === 'string' && ALL_SPECIALTIES.includes(val as Specialty);
}

interface DespeinadasAdminPanelProps {
  initialAuthenticated?: boolean;
  initialUserEmail?: string | null;
}

export default function DespeinadasAdminPanel({
  initialAuthenticated = false,
  initialUserEmail = null,
}: DespeinadasAdminPanelProps = {}): React.JSX.Element {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState<boolean>(initialAuthenticated);
  const [userEmail, setUserEmail] = useState<string | null>(initialUserEmail);
  const [loginEmail, setLoginEmail] = useState<string>(initialUserEmail ?? 'tere@despeinadas.es');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState<boolean>(false);

  const [staff, setStaff] = useState<SalonStaffMember[]>(cloneDefaultStaff);
  const [appointments, setAppointments] = useState<SalonAppointment[]>([]);
  const [assignmentMode, setAssignmentMode] = useState<AssignmentMode>('balanced');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso());
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('Estilista');
  const [newApptName, setNewApptName] = useState('');
  const [newApptPhone, setNewApptPhone] = useState('');
  const [newApptServiceId, setNewApptServiceId] = useState(OFFICIAL_SERVICES[0]?.id ?? 'corte-senora');
  const [newApptTime, setNewApptTime] = useState('11:00');
  const [hydrated, setHydrated] = useState(false);

  // Clipboard / Undo / Bulk paste states
  const [copiedStaff, setCopiedStaff] = useState<SalonStaffMember | null>(null);
  const [deletedUndo, setDeletedUndo] = useState<{ member: SalonStaffMember; index: number } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');

  const showToast = (msg: string) => {
    setFeedback(msg);
  };

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 3500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  useEffect(() => {
    try {
      const s = window.localStorage.getItem(STORAGE_STAFF);
      if (s) {
        const parsed = JSON.parse(s) as SalonStaffMember[];
        if (Array.isArray(parsed) && parsed.length > 0) setStaff(parsed);
      }
      const a = window.localStorage.getItem(STORAGE_APPTS);
      if (a) {
        const parsed = JSON.parse(a) as SalonAppointment[];
        if (Array.isArray(parsed)) setAppointments(parsed);
      } else {
        const today = getTodayIso();
        setAppointments([
          {
            id: 'demo-1',
            clientName: 'Laura Gómez (Demo)',
            clientPhone: '',
            serviceId: 'mechas-balayage',
            serviceLabel: 'Balayage o Babylight',
            category: 'Tinte y Mechas',
            priceLabel: 'desde 46 €',
            dateIso: today,
            timeSlot: '10:00',
            assignedStaffId: 'staff-tere',
            status: 'pendiente',
            note: 'Requiere diagnóstico previo de color',
          },
          {
            id: 'demo-2',
            clientName: 'Carlos Pérez (Demo)',
            clientPhone: '',
            serviceId: 'corte-hombre',
            serviceLabel: 'Corte de hombre',
            category: 'Corte',
            priceLabel: '11,50 €',
            dateIso: today,
            timeSlot: '11:00',
            assignedStaffId: 'staff-2',
            status: 'confirmada',
            note: '',
          },
        ]);
      }
      const m = window.localStorage.getItem(STORAGE_MODE);
      if (m === 'manual' || m === 'balanced' || m === 'random') setAssignmentMode(m);
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_STAFF, JSON.stringify(staff));
      window.localStorage.setItem(STORAGE_APPTS, JSON.stringify(appointments));
      window.localStorage.setItem(STORAGE_MODE, assignmentMode);
    } catch {
      // ignore storage errors
    }
  }, [hydrated, staff, appointments, assignmentMode]);

  const activeStaff = useMemo(() => staff.filter((m) => m.active), [staff]);

  const pickWorker = (
    category: Specialty,
    dateIso: string,
    timeSlot: string,
    mode: AssignmentMode,
    currentAppointments: SalonAppointment[]
  ): string | null => {
    if (mode === 'manual') return null;
    const eligible = activeStaff.filter((member) => {
      const hasSpecialty = member.specialties.includes(category);
      const busyAtSlot = currentAppointments.some(
        (appt) =>
          appt.dateIso === dateIso &&
          appt.timeSlot === timeSlot &&
          appt.status !== 'cancelada' &&
          appt.assignedStaffId === member.id
      );
      return hasSpecialty && !busyAtSlot;
    });
    const pool =
      eligible.length > 0
        ? eligible
        : activeStaff.filter(
            (member) =>
              !currentAppointments.some(
                (appt) =>
                  appt.dateIso === dateIso &&
                  appt.timeSlot === timeSlot &&
                  appt.status !== 'cancelada' &&
                  appt.assignedStaffId === member.id
              )
          );
    if (pool.length === 0) return null;
    if (mode === 'random') {
      return pool[Math.floor(Math.random() * pool.length)].id;
    }
    const loadMap = new Map<string, number>();
    for (const m of pool) loadMap.set(m.id, 0);
    for (const a of currentAppointments) {
      if (a.dateIso === dateIso && a.status !== 'cancelada' && a.assignedStaffId && loadMap.has(a.assignedStaffId)) {
        loadMap.set(a.assignedStaffId, (loadMap.get(a.assignedStaffId) ?? 0) + 1);
      }
    }
    return [...pool].sort((a, b) => (loadMap.get(a.id) ?? 0) - (loadMap.get(b.id) ?? 0))[0].id;
  };

  const updateStaffField = (staffId: string, patch: Partial<Pick<SalonStaffMember, 'name' | 'role' | 'active'>>) => {
    setStaff((prev) => prev.map((m) => (m.id === staffId ? { ...m, ...patch } : m)));
  };

  const toggleStaffSpecialty = (staffId: string, spec: Specialty) => {
    setStaff((prev) =>
      prev.map((m) => {
        if (m.id !== staffId) return m;
        const exists = m.specialties.includes(spec);
        return {
          ...m,
          specialties: exists ? m.specialties.filter((s) => s !== spec) : [...m.specialties, spec],
        };
      })
    );
  };

  const setAllSpecialties = (staffId: string, all: boolean) => {
    setStaff((prev) =>
      prev.map((m) => (m.id === staffId ? { ...m, specialties: all ? [...ALL_SPECIALTIES] : [] } : m))
    );
  };

  const moveStaff = (index: number, direction: -1 | 1) => {
    setStaff((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const copyStaffMember = async (member: SalonStaffMember) => {
    const clone: SalonStaffMember = { ...member, specialties: [...member.specialties] };
    setCopiedStaff(clone);
    const payload = JSON.stringify({
      earSalonStaff: true,
      name: clone.name,
      role: clone.role,
      specialties: clone.specialties,
      active: clone.active,
    });
    try {
      await navigator.clipboard.writeText(payload);
      showToast(`Copiada: ${member.name}`);
    } catch {
      showToast(`Copiada en memoria: ${member.name}`);
    }
  };

  const copyAllStaffNames = async () => {
    const text = staff.map((m) => `${m.name} | ${m.role}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Lista de ${staff.length} trabajadoras copiada`);
    } catch {
      setPasteDraft(text);
      setShowPasteBox(true);
      showToast('Copia la lista desde el cuadro inferior');
    }
  };

  const duplicateStaffMember = (member: SalonStaffMember, index: number) => {
    const copy: SalonStaffMember = {
      id: makeStaffId(),
      name: `${member.name} (copia)`,
      role: member.role,
      specialties: [...member.specialties],
      active: member.active,
    };
    setStaff((prev) => {
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
    showToast(`Duplicada: ${member.name}`);
  };

  const deleteStaffMember = (member: SalonStaffMember, index: number) => {
    setDeletedUndo({ member, index });
    setStaff((prev) => prev.filter((m) => m.id !== member.id));
    setAppointments((prev) =>
      prev.map((a) => (a.assignedStaffId === member.id ? { ...a, assignedStaffId: null, status: 'pendiente' } : a))
    );
    showToast(`Eliminada: ${member.name}`);
  };

  const undoDeleteStaff = () => {
    if (!deletedUndo) return;
    setStaff((prev) => {
      const next = [...prev];
      const insertAt = Math.min(deletedUndo.index, next.length);
      next.splice(insertAt, 0, deletedUndo.member);
      return next;
    });
    showToast(`Restaurada: ${deletedUndo.member.name}`);
    setDeletedUndo(null);
  };

  const parseAndAppendPastedText = (raw: string): number => {
    const trimmed = raw.trim();
    if (!trimmed) return 0;

    // 1. JSON copiado desde botón "Copiar"
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        const list = Array.isArray(parsed) ? parsed : [parsed];
        const created: SalonStaffMember[] = [];
        for (const item of list) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          const name = typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : null;
          if (!name) continue;
          const role = typeof rec.role === 'string' && rec.role.trim() ? rec.role.trim() : 'Estilista';
          const specs: Specialty[] = Array.isArray(rec.specialties)
            ? rec.specialties.filter(isValidSpecialty)
            : ['Corte', 'Brushing y Moldeado'];
          created.push({
            id: makeStaffId(),
            name,
            role,
            specialties: specs,
            active: typeof rec.active === 'boolean' ? rec.active : true,
          });
        }
        if (created.length > 0) {
          setStaff((prev) => [...prev, ...created]);
          return created.length;
        }
      } catch {
        // Fallback a texto plano por líneas
      }
    }

    // 2. Texto plano: 1 trabajadora por línea ("Nombre" o "Nombre | Rol")
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const created: SalonStaffMember[] = lines.map((line) => {
      const [namePart, rolePart] = line.split(/[|,;]/);
      return {
        id: makeStaffId(),
        name: (namePart ?? line).trim(),
        role: rolePart?.trim() || 'Estilista',
        specialties: ['Corte', 'Brushing y Moldeado', 'Tinte y Mechas'],
        active: true,
      };
    });
    if (created.length > 0) {
      setStaff((prev) => [...prev, ...created]);
    }
    return created.length;
  };

  const handlePasteStaff = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      const added = parseAndAppendPastedText(clipText);
      if (added > 0) {
        showToast(`${added === 1 ? '1 trabajadora pegada' : `${added} trabajadoras pegadas`} desde portapapeles`);
        return;
      }
    } catch {
      // Sin permiso de lectura de portapapeles -> usar buffer interno o abrir cuadro manual
    }
    if (copiedStaff) {
      const clone: SalonStaffMember = {
        ...copiedStaff,
        id: makeStaffId(),
        name: `${copiedStaff.name} (pegada)`,
        specialties: [...copiedStaff.specialties],
      };
      setStaff((prev) => [...prev, clone]);
      showToast(`Pegada desde memoria: ${copiedStaff.name}`);
      return;
    }
    setShowPasteBox(true);
  };

  const handleRestoreDefaults = () => {
    setStaff(cloneDefaultStaff());
    setDeletedUndo(null);
    showToast('Equipo restaurado a las 5 trabajadoras editables');
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newStaffName.trim();
    if (!trimmed) return;
    setStaff((prev) => [
      ...prev,
      {
        id: makeStaffId(),
        name: trimmed,
        role: newStaffRole.trim() || 'Estilista',
        specialties: ['Corte', 'Brushing y Moldeado', 'Tinte y Mechas'],
        active: true,
      },
    ]);
    setNewStaffName('');
    showToast(`Añadida: ${trimmed}`);
  };

  const handleCreateAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    const svc = OFFICIAL_SERVICES.find((s) => s.id === newApptServiceId) ?? OFFICIAL_SERVICES[0];
    if (!svc) return;
    const assignedStaffId = pickWorker(svc.category, selectedDate, newApptTime, assignmentMode, appointments);
    const appt: SalonAppointment = {
      id: `appt-${Date.now()}`,
      clientName: newApptName.trim() || 'Clienta sin nombre',
      clientPhone: newApptPhone.trim(),
      serviceId: svc.id,
      serviceLabel: svc.label,
      category: svc.category,
      priceLabel: formatPriceLabel(svc.priceCents, svc.isFrom),
      dateIso: selectedDate,
      timeSlot: newApptTime,
      assignedStaffId,
      status: assignedStaffId ? 'confirmada' : 'pendiente',
      note:
        assignmentMode === 'manual'
          ? 'Asignación manual pendiente'
          : assignedStaffId
            ? `Auto-asignada (${assignmentMode === 'random' ? 'aleatoria' : 'equitativa'})`
            : 'Sin trabajadora libre en esta franja',
    };
    setAppointments((prev) => [appt, ...prev]);
    setNewApptName('');
    setNewApptPhone('');
  };

  const autoAssignPending = () => {
    const modeToUse: AssignmentMode = assignmentMode === 'manual' ? 'balanced' : assignmentMode;
    setAppointments((prev) => {
      const next = [...prev];
      for (let i = 0; i < next.length; i += 1) {
        if (!next[i].assignedStaffId && next[i].status !== 'cancelada') {
          const picked = pickWorker(next[i].category, next[i].dateIso, next[i].timeSlot, modeToUse, next);
          if (picked) {
            next[i] = {
              ...next[i],
              assignedStaffId: picked,
              status: 'confirmada',
              note: `Auto-asignada (${modeToUse === 'random' ? 'aleatoria' : 'equitativa'})`,
            };
          }
        }
      }
      return next;
    });
  };

  const dayAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.dateIso === selectedDate)
        .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot)),
    [appointments, selectedDate]
  );

  const countForStaffToday = (staffId: string) =>
    dayAppointments.filter((a) => a.assignedStaffId === staffId && a.status !== 'cancelada').length;

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError(null);
    if (!loginPassword.trim()) {
      setLoginError('Introduce tu clave de acceso.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/despeinadas/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail.trim() || 'tere@despeinadas.es',
          password: loginPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        email?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setLoginError(data.message ?? 'No se pudo iniciar sesión.');
        return;
      }
      setUserEmail(data.email ?? (loginEmail.trim() || 'tere@despeinadas.es'));
      setLoginPassword('');
      setAuthenticated(true);
      router.refresh();
    } catch {
      setLoginError('Error de conexión con el servidor.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    setAuthBusy(true);
    try {
      await fetch('/api/despeinadas/auth', { method: 'DELETE' });
    } finally {
      setAuthenticated(false);
      setUserEmail(null);
      setLoginPassword('');
      setLoginError(null);
      setAuthBusy(false);
      router.refresh();
    }
  };

  if (!authenticated) {
    return (
      <div className="spector-root flex min-h-screen flex-col items-center justify-center bg-[#050609] px-4 py-12 text-[#F2F2F2]">
        <div className="w-full max-w-md space-y-6 rounded-[2px] border border-white/12 bg-[#0D0F14] p-7">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-[2px] border border-[#E5412D]/40 bg-[#11141B] text-[#E5412D]">
              <Lock className="h-5 w-5" />
            </span>
            <Link
              href="/despeinadas"
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-white/12 bg-[#050609] px-3 py-1.5 text-xs font-medium text-[#ADADAD] transition hover:border-[#E5412D]/40 hover:text-[#E5412D]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a la web pública
            </Link>
          </div>

          <div className="space-y-1.5">
            <p className="spector-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
              Despeinadas Estilistas · Méntrida
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Acceso Privado · Panel de Tere
            </h1>
            <p className="text-sm text-[#ADADAD]">
              Inicia sesión para gestionar el equipo, la agenda diaria y la asignación de citas.
            </p>
          </div>

          <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="despeinadas-login-email"
                className="block text-xs font-medium text-[#ADADAD]"
              >
                Usuario o correo
              </label>
              <input
                id="despeinadas-login-email"
                type="text"
                autoComplete="username"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="tere@despeinadas.es"
                className="w-full rounded-[2px] border border-white/15 px-3 py-2.5 text-sm text-[#F2F2F2] outline-none placeholder:text-[#6B7280] focus:border-[#E5412D]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="despeinadas-login-password"
                className="block text-xs font-medium text-[#ADADAD]"
              >
                Clave de acceso
              </label>
              <div className="relative">
                <input
                  id="despeinadas-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Introduce tu clave o PIN"
                  className="w-full rounded-[2px] border border-white/15 py-2.5 pl-3 pr-10 text-sm text-[#F2F2F2] outline-none placeholder:text-[#6B7280] focus:border-[#E5412D]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar clave' : 'Mostrar clave'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#ADADAD] hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {loginError && (
              <div
                role="alert"
                className="rounded-[2px] border border-[#E5412D]/50 bg-[#E5412D]/10 px-3 py-2 text-xs text-[#F2F2F2]"
              >
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-4 text-sm font-bold text-white transition hover:bg-[#FF5540] disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {authBusy ? 'Verificando...' : 'Entrar al panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="spector-root min-h-screen bg-[#050609] text-[#F2F2F2]">
      <header className="sticky top-0 z-20 border-b border-white/12 bg-[#050609]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/despeinadas"
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-white/12 bg-[#0D0F14] px-3 py-1.5 text-xs font-medium text-[#ADADAD] transition hover:border-[#E5412D]/40 hover:text-[#E5412D]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Ver web pública
            </Link>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#F2F2F2] sm:text-lg">
                Panel de Tere · Despeinadas Estilistas
              </h1>
              <p className="text-xs text-[#9CA3AF]">
                Equipo editable (5 trabajadoras), copiar/pegar/duplicar/borrar y asignación manual o automática
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E5412D]/35 bg-[#11141B] px-3 py-1 text-[11px] font-semibold text-[#E5412D]">
              <Scissors className="h-3.5 w-3.5" />
              {OFFICIAL_SERVICES.length} servicios oficiales
            </span>
            <span className="spector-mono rounded-[2px] border border-white/12 bg-[#0D0F14] px-2.5 py-1 text-[11px] text-[#ADADAD]">
              {userEmail || 'tere@despeinadas.es'}
            </span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#0D0F14] px-3 py-1.5 text-xs font-semibold text-[#F2F2F2] transition hover:border-[#E5412D] hover:text-[#E5412D] disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" />
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {(feedback || deletedUndo) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#E5412D]/35 bg-[#11141B] px-4 py-2.5 text-xs text-[#F2F2F2]">
            <span>{feedback ?? `Eliminada: ${deletedUndo?.member.name}`}</span>
            {deletedUndo && (
              <button
                type="button"
                onClick={undoDeleteStaff}
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#E5412D]/50 bg-[#E5412D]/15 px-2.5 py-1 font-semibold text-[#E5412D] hover:bg-[#E5412D]/25"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Deshacer borrado
              </button>
            )}
          </div>
        )}

        {/* Modo de Asignación */}
        <section className="rounded-[2px] border border-white/12 bg-[#0D0F14] p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#E5412D]">
                <Shuffle className="h-4 w-4" />
                Modo de asignación de citas
              </h2>
              <p className="mt-1 text-xs text-[#ADADAD]">
                Elige si tú asignas cada cita a mano o si el sistema reparte entre las trabajadoras libres y con esa especialidad.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'manual', label: 'Manual (Tere elige)' },
                  { id: 'balanced', label: 'Automática equitativa' },
                  { id: 'random', label: 'Automática aleatoria' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAssignmentMode(opt.id)}
                  className={`rounded-[2px] border px-3.5 py-2 text-xs font-semibold transition ${
                    assignmentMode === opt.id
                      ? 'border-[#E5412D] bg-[#E5412D] text-white'
                      : 'border-white/12 bg-[#11141B] text-[#D4D4D4] hover:border-[#E5412D]/40'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Equipo / 5 Trabajadoras Editables */}
          <section className="space-y-4 rounded-[2px] border border-white/12 bg-[#0D0F14] p-5 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#E5412D]">
                <Users className="h-4 w-4" />
                Equipo ({activeStaff.length}/{staff.length} activas)
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handlePasteStaff()}
                  className="inline-flex items-center gap-1 rounded-[2px] border border-[#E5412D]/35 bg-[#E5412D]/10 px-2.5 py-1 text-[11px] font-semibold text-[#E5412D] hover:bg-[#E5412D]/20"
                  title="Pegar trabajadora desde portapapeles o memoria"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Pegar
                </button>
                <button
                  type="button"
                  onClick={() => setShowPasteBox((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-[2px] border border-white/12 bg-[#11141B] px-2.5 py-1 text-[11px] text-[#D4D4D4] hover:border-[#E5412D]/40"
                >
                  Pegar varias
                </button>
                <button
                  type="button"
                  onClick={() => void copyAllStaffNames()}
                  className="inline-flex items-center gap-1 rounded-[2px] border border-white/12 bg-[#11141B] px-2.5 py-1 text-[11px] text-[#D4D4D4] hover:border-[#E5412D]/40"
                  title="Copiar lista completa"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar todo
                </button>
                <button
                  type="button"
                  onClick={handleRestoreDefaults}
                  className="inline-flex items-center gap-1 rounded-[2px] border border-white/12 bg-[#11141B] px-2.5 py-1 text-[11px] text-[#ADADAD] hover:border-[#E5412D]/40"
                  title="Restaurar 5 trabajadoras por defecto"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar 5
                </button>
              </div>
            </div>

            {showPasteBox && (
              <div className="space-y-2 rounded-[2px] border border-[#E5412D]/30 bg-[#11141B] p-3">
                <p className="text-[11px] text-[#D4D4D4]">
                  Pega nombres aquí (una por línea, opcional <code className="text-[#E5412D]">Nombre | Rol</code>) o JSON copiado:
                </p>
                <textarea
                  id="bulk-paste-staff"
                  name="bulkPasteStaff"
                  rows={3}
                  value={pasteDraft}
                  onChange={(e) => setPasteDraft(e.target.value)}
                  placeholder={'Ana López | Colorista\nLucía Martín | Esteticista'}
                  className="w-full rounded-[2px] border border-white/12 bg-[#050609] px-3 py-2 text-xs text-[#F2F2F2] placeholder:text-[#6B7280] focus:border-[#E5412D] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPasteBox(false);
                      setPasteDraft('');
                    }}
                    className="rounded-[2px] border border-white/12 px-2.5 py-1 text-[11px] text-[#ADADAD]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const added = parseAndAppendPastedText(pasteDraft);
                      if (added > 0) {
                        showToast(`${added} trabajadora(s) añadida(s)`);
                        setPasteDraft('');
                        setShowPasteBox(false);
                      }
                    }}
                    className="rounded-[2px] bg-[#E5412D] px-3 py-1 text-[11px] font-bold text-white"
                  >
                    Importar pegado
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {staff.map((member, index) => (
                <div
                  key={member.id}
                  className={`rounded-[2px] border p-3.5 transition ${
                    member.active
                      ? 'border-white/12 bg-[#11141B]'
                      : 'border-white/12/60 bg-[#0D0F14]/60 opacity-65'
                  }`}
                >
                  <div className="grid gap-2 sm:grid-cols-12 sm:items-center">
                    <div className="space-y-1.5 sm:col-span-7">
                      <input
                        id={`staff-name-${member.id}`}
                        name={`staffName-${member.id}`}
                        type="text"
                        value={member.name}
                        onChange={(e) => updateStaffField(member.id, { name: e.target.value })}
                        placeholder="Nombre editable..."
                        aria-label={`Nombre de trabajadora ${index + 1}`}
                        className="w-full rounded-[2px] border border-transparent bg-[#050609] px-2.5 py-1 text-sm font-semibold text-[#F2F2F2] focus:border-[#E5412D] focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          id={`staff-role-${member.id}`}
                          name={`staffRole-${member.id}`}
                          type="text"
                          value={member.role}
                          onChange={(e) => updateStaffField(member.id, { role: e.target.value })}
                          placeholder="Especialidad / rol..."
                          aria-label={`Rol de trabajadora ${index + 1}`}
                          className="min-w-0 flex-1 rounded-[2px] border border-transparent bg-[#050609] px-2.5 py-1 text-xs text-[#ADADAD] focus:border-[#E5412D] focus:outline-none"
                        />
                        <span className="shrink-0 font-mono text-[10px] text-[#E5412D]">
                          {countForStaffToday(member.id)} citas
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1 sm:col-span-5">
                      <button
                        type="button"
                        onClick={() => moveStaff(index, -1)}
                        disabled={index === 0}
                        className="rounded-[2px] border border-white/12 p-1 text-[#ADADAD] hover:border-[#E5412D]/40 disabled:opacity-30"
                        title="Subir orden"
                        aria-label={`Subir ${member.name}`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStaff(index, 1)}
                        disabled={index === staff.length - 1}
                        className="rounded-[2px] border border-white/12 p-1 text-[#ADADAD] hover:border-[#E5412D]/40 disabled:opacity-30"
                        title="Bajar orden"
                        aria-label={`Bajar ${member.name}`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyStaffMember(member)}
                        className="rounded-[2px] border border-white/12 p-1 text-[#ADADAD] hover:border-[#E5412D]/40 hover:text-[#E5412D]"
                        title="Copiar trabajadora"
                        aria-label={`Copiar ${member.name}`}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateStaffMember(member, index)}
                        className="rounded-[2px] border border-white/12 p-1 text-[#ADADAD] hover:border-[#E5412D]/40 hover:text-[#E5412D]"
                        title="Duplicar trabajadora"
                        aria-label={`Duplicar ${member.name}`}
                      >
                        <Files className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStaffField(member.id, { active: !member.active })}
                        className={`rounded-[2px] border px-2 py-1 text-[10px] font-semibold uppercase ${
                          member.active
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-zinc-700 bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {member.active ? 'Activa' : 'Pausa'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteStaffMember(member, index)}
                        className="rounded-[2px] p-1 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                        title="Borrar trabajadora"
                        aria-label={`Borrar ${member.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {ALL_SPECIALTIES.map((spec) => {
                      const active = member.specialties.includes(spec);
                      return (
                        <button
                          key={spec}
                          type="button"
                          onClick={() => toggleStaffSpecialty(member.id, spec)}
                          className={`rounded border px-2 py-0.5 text-[10px] transition ${
                            active
                              ? 'border-[#E5412D]/40 bg-[#E5412D]/15 text-[#E5412D]'
                              : 'border-white/12 text-[#6B7280] hover:text-[#ADADAD]'
                          }`}
                        >
                          {spec}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setAllSpecialties(member.id, true)}
                      className="ml-auto text-[10px] text-[#E5412D]/80 underline-offset-2 hover:underline"
                    >
                      Todas
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllSpecialties(member.id, false)}
                      className="text-[10px] text-[#9CA3AF] underline-offset-2 hover:underline"
                    >
                      Ninguna
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddStaff} className="space-y-2 border-t border-white/12 pt-4">
              <p className="text-xs font-semibold text-[#D4D4D4]">Añadir trabajadora</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  id="new-staff-name"
                  name="newStaffName"
                  type="text"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder="Nombre (ej. Ana)"
                  className="rounded-[2px] border border-white/12 bg-[#050609] px-3 py-2 text-xs text-[#F2F2F2] placeholder:text-[#6B7280] focus:border-[#E5412D] focus:outline-none"
                />
                <input
                  id="new-staff-role"
                  name="newStaffRole"
                  type="text"
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value)}
                  placeholder="Rol (ej. Color y Uñas)"
                  className="rounded-[2px] border border-white/12 bg-[#050609] px-3 py-2 text-xs text-[#F2F2F2] placeholder:text-[#6B7280] focus:border-[#E5412D] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-[2px] bg-[#E5412D] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#FF5540]"
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir al equipo
              </button>
            </form>
          </section>

          {/* Agenda y Asignación de Citas */}
          <section className="space-y-4 rounded-[2px] border border-white/12 bg-[#0D0F14] p-5 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#E5412D]">
                <Calendar className="h-4 w-4" />
                Agenda y citas ({dayAppointments.length})
              </h2>
              <div className="flex items-center gap-2">
                <input
                  id="admin-selected-date"
                  name="adminSelectedDate"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-[2px] border border-white/12 bg-[#050609] px-2.5 py-1.5 text-xs text-[#F2F2F2] focus:border-[#E5412D] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={autoAssignPending}
                  className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E5412D]/40 bg-[#E5412D]/15 px-3 py-1.5 text-xs font-semibold text-[#E5412D] transition hover:bg-[#E5412D]/25"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Auto-asignar
                </button>
              </div>
            </div>

            {/* Alta rápida de cita para probar asignación */}
            <form onSubmit={handleCreateAppointment} className="grid gap-2 rounded-[2px] border border-white/12 bg-[#11141B] p-3.5 sm:grid-cols-12">
              <input
                id="appt-client-name"
                name="apptClientName"
                type="text"
                value={newApptName}
                onChange={(e) => setNewApptName(e.target.value)}
                placeholder="Nombre clienta"
                className="rounded-[2px] border border-white/12 bg-[#050609] px-3 py-2 text-xs text-[#F2F2F2] placeholder:text-[#6B7280] focus:border-[#E5412D] focus:outline-none sm:col-span-4"
              />
              <select
                id="appt-service"
                name="apptService"
                value={newApptServiceId}
                onChange={(e) => setNewApptServiceId(e.target.value)}
                className="rounded-[2px] border border-white/12 bg-[#050609] px-2.5 py-2 text-xs text-[#F2F2F2] focus:border-[#E5412D] focus:outline-none sm:col-span-5"
              >
                {OFFICIAL_SERVICES.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.label} ({formatPriceLabel(svc.priceCents, svc.isFrom)})
                  </option>
                ))}
              </select>
              <input
                id="appt-time"
                name="apptTime"
                type="time"
                value={newApptTime}
                onChange={(e) => setNewApptTime(e.target.value)}
                className="rounded-[2px] border border-white/12 bg-[#050609] px-2 py-2 text-xs text-[#F2F2F2] focus:border-[#E5412D] focus:outline-none sm:col-span-3"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-[2px] bg-[#E5412D] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#FF5540] sm:col-span-12"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Añadir cita ({assignmentMode === 'manual' ? 'quedará pendiente para asignar' : `auto-${assignmentMode === 'random' ? 'aleatoria' : 'equitativa'}`})
              </button>
            </form>

            {/* Listado de citas del día */}
            <div className="space-y-2.5">
              {dayAppointments.length === 0 ? (
                <div className="rounded-[2px] border border-dashed border-white/12 p-8 text-center text-xs text-[#9CA3AF]">
                  No hay citas para el {selectedDate}. Crea una arriba para probar la asignación automática o manual.
                </div>
              ) : (
                dayAppointments.map((appt) => (
                  <div
                    key={appt.id}
                    className="flex flex-col gap-3 rounded-[2px] border border-white/12 bg-[#11141B] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded bg-[#E5412D]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#E5412D]">
                          <Clock className="h-3 w-3" />
                          {appt.timeSlot}
                        </span>
                        <span className="text-sm font-semibold text-[#F2F2F2]">{appt.clientName}</span>
                        <span className="rounded border border-white/12 px-2 py-0.5 text-[10px] text-[#ADADAD]">
                          {appt.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#D4D4D4]">
                        {appt.serviceLabel} · <span className="text-[#E5412D]">{appt.priceLabel}</span> · {appt.category}
                      </p>
                      {appt.note && <p className="text-[11px] text-[#9CA3AF]">{appt.note}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Asignar trabajadora a ${appt.clientName}`}
                        value={appt.assignedStaffId ?? ''}
                        onChange={(e) => {
                          const val = e.target.value || null;
                          setAppointments((prev) =>
                            prev.map((a) =>
                              a.id === appt.id
                                ? {
                                    ...a,
                                    assignedStaffId: val,
                                    status: val ? 'confirmada' : 'pendiente',
                                    note: val ? 'Asignada manualmente por Tere' : 'Pendiente de asignar',
                                  }
                                : a
                            )
                          );
                        }}
                        className="rounded-[2px] border border-white/12 bg-[#050609] px-2.5 py-1.5 text-xs text-[#F2F2F2] focus:border-[#E5412D] focus:outline-none"
                      >
                        <option value="">Sin asignar</option>
                        {staff.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          setAppointments((prev) =>
                            prev.map((a) => (a.id === appt.id ? { ...a, status: 'confirmada' } : a))
                          )
                        }
                        className="rounded-[2px] p-1.5 text-emerald-400 hover:bg-emerald-500/10"
                        title="Confirmar cita"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAppointments((prev) =>
                            prev.map((a) => (a.id === appt.id ? { ...a, status: 'cancelada' } : a))
                          )
                        }
                        className="rounded-[2px] p-1.5 text-red-400 hover:bg-red-500/10"
                        title="Cancelar cita"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
