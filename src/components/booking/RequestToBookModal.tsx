'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { usePathname } from 'next/navigation';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Euro,
  ExternalLink,
  LayoutGrid,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  User,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import { createIntakeKey, submitFormToAgents } from '@/lib/agents/formIntakeClient';
import type { FormIntakeResult } from '@/lib/agents/formIntakeTypes';
import { AgentIntakeReceipt } from '@/components/agents/AgentIntakeReceipt';
import {
  LEGACY_STORAGE_KEY as SEATING_LEGACY_STORAGE_KEY,
  STORAGE_KEY as SEATING_STORAGE_KEY,
  URL_HASH_PREFIX as SEATING_URL_HASH_PREFIX,
  decodePlan,
  encodePlan,
  readTokenFromHash,
} from '@/lib/seating/seating-codec';
import type { SeatingPlan } from '@/lib/seating/seating-plan';

// ─── Tipos (cero `any` implícito) ─────────────────────────────────────────────

export interface RequestToBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  providerId: string;
  providerName: string;
  category: string;
  defaultBudget?: number;
  location?: string;
  initialGuests?: number;
  initialChildrenCount?: number;
  initialMenuName?: string;
  initialBudgetEur?: number;
  initialSeatingPlanToken?: string;
}

export type DietaryTag =
  | 'celiaco'
  | 'vegano'
  | 'vegetariano'
  | 'sin_lactosa'
  | 'alergia_grave'
  | 'menu_infantil';

interface FormState {
  eventDate: string;
  eventLocation: string;
  eventStartTime: string;
  eventDuration: string;
  eventType: string;
  venueAddress: string;
  venueCity: string;
  guests: string;
  childrenCount: string;
  menuName: string;
  dietaryTags: DietaryTag[];
  budgetEur: string;
  clientName: string;
  clientPhone: string;
  notes: string;
}

interface BookingRequestPayload {
  providerId: string;
  providerName: string;
  category: string;
  eventDate: string;
  eventLocation: string;
  startTime: string;
  durationHours: number;
  eventType: string;
  venueAddress: string;
  city: string;
  guests: number;
  childrenCount?: number;
  menuName?: string;
  dietaryTags?: DietaryTag[];
  budgetEur: number;
  clientName: string;
  clientPhone: string;
  notes?: string;
  seatingPlanToken?: string;
}

interface BookingRequestSuccess {
  requestId: string;
  status: 'PENDING_PROVIDER';
  acceptWindowHours: number;
  acceptUrl?: string | null;
  message: string;
}

interface BookingRequestErrorBody {
  error?: string;
  invalidFields?: string[];
}

type FieldErrors = Partial<Record<keyof FormState, string>>;

// ─── Constantes de negocio (reglas del modal) ────────────────────────────────

const API_ENDPOINT = '/api/booking/request';
const SEATING_PLANNER_ROLES = [
  'finca',
  'restaurante',
  'catering',
  'wedding',
  'coordinador',
  'FINCA_ALQUILER',
  'CATERING_BODA',
  'WEDDING_PLANNER',
] as const;
const MIN_GUESTS = 10;
const MAX_GUESTS = 1500;
const MAX_CHILDREN = 500;
const PHONE_REGEX = /^\+?\d{9,15}$/;
const WHATSAPP_E164 = CENTRALITA_EAR_OS.replace(/\D/g, '');
const DEFAULT_MENU_NAME = 'A la carta / Por definir';

const MENU_CHOICES: readonly string[] = [
  DEFAULT_MENU_NAME,
  'Menú Soberano',
  'Menú Degustación',
  'Menú Celebración',
  'Menú Ejecutivo',
] as const;

const DIETARY_OPTIONS: readonly { id: DietaryTag; label: string }[] = [
  { id: 'celiaco', label: 'Celíaco' },
  { id: 'vegano', label: 'Vegano' },
  { id: 'vegetariano', label: 'Vegetariano' },
  { id: 'sin_lactosa', label: 'Sin lactosa' },
  { id: 'alergia_grave', label: 'Alergia grave' },
  { id: 'menu_infantil', label: 'Menú infantil' },
] as const;

const FORM_FIELDS: readonly (keyof FormState)[] = [
  'eventDate',
  'eventLocation',
  'eventStartTime',
  'eventDuration',
  'eventType',
  'venueAddress',
  'venueCity',
  'guests',
  'childrenCount',
  'menuName',
  'dietaryTags',
  'budgetEur',
  'clientName',
  'clientPhone',
  'notes',
] as const;

const FIELD_ERROR_MESSAGES: Record<string, string> = {
  providerId: 'No se pudo identificar al proveedor.',
  providerName: 'El nombre del proveedor no es válido.',
  category: 'La categoría del servicio no es válida.',
  eventDate: 'La fecha del evento no es válida o no es futura.',
  eventLocation: 'La ubicación del evento es obligatoria.',
  eventStartTime: 'Indica la hora de inicio del servicio.',
  eventDuration: 'Indica una duración entre 1 y 12 horas.',
  eventType: 'Selecciona el tipo de evento.',
  venueAddress: 'Indica la dirección exacta (calle y número).',
  venueCity: 'Indica el municipio del evento.',
  guests: `El aforo debe estar entre ${MIN_GUESTS} y ${MAX_GUESTS} invitados.`,
  childrenCount: `El número de niños debe ser un entero entre 0 y ${MAX_CHILDREN}.`,
  menuName: 'El menú seleccionado contiene caracteres no permitidos.',
  dietaryTags: 'Las preferencias alimentarias seleccionadas no son válidas.',
  budgetEur: 'El presupuesto debe ser un importe mayor que 0.',
  clientName: 'El nombre del cliente es obligatorio.',
  clientPhone: 'El teléfono debe tener entre 9 y 15 dígitos (opcional +).',
  notes: 'Las notas contienen caracteres no permitidos.',
};

/** Tipos de evento que el proveedor necesita conocer antes de aceptar. */
const EVENT_TYPES: readonly string[] = [
  'Boda',
  'Cumpleaños',
  'Aniversario',
  'Bautizo / Comunión',
  'Evento de empresa',
  'Homenaje',
  'Fiesta popular',
  'Otro',
] as const;

// ─── Utilidades puras ─────────────────────────────────────────────────────────

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getMinEventDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return toDateInputValue(tomorrow);
}

interface InitialFormOptions {
  defaultBudget?: number;
  location?: string;
  initialGuests?: number;
  initialChildrenCount?: number;
  initialMenuName?: string;
  initialBudgetEur?: number;
}

function buildInitialForm(options: InitialFormOptions): FormState {
  const {
    defaultBudget,
    location,
    initialGuests,
    initialChildrenCount,
    initialMenuName,
    initialBudgetEur,
  } = options;
  const resolvedGuests =
    initialGuests !== undefined && Number.isFinite(initialGuests) && initialGuests > 0
      ? String(Math.round(initialGuests))
      : '';
  const resolvedChildren =
    initialChildrenCount !== undefined && Number.isFinite(initialChildrenCount) && initialChildrenCount >= 0
      ? String(Math.round(initialChildrenCount))
      : '0';
  const resolvedMenu =
    initialMenuName && initialMenuName.trim().length > 0 ? initialMenuName.trim() : DEFAULT_MENU_NAME;
  const resolvedBudget =
    initialBudgetEur !== undefined && Number.isFinite(initialBudgetEur) && initialBudgetEur > 0
      ? String(Math.round(initialBudgetEur))
      : defaultBudget !== undefined
        ? String(defaultBudget)
        : '';

  return {
    eventDate: '',
    eventLocation: location ?? '',
    eventStartTime: '',
    eventDuration: '',
    eventType: '',
    venueAddress: '',
    venueCity: '',
    guests: resolvedGuests,
    childrenCount: resolvedChildren,
    menuName: resolvedMenu,
    dietaryTags: [],
    budgetEur: resolvedBudget,
    clientName: '',
    clientPhone: '',
    notes: '',
  };
}

function isFormField(field: string): field is keyof FormState {
  return (FORM_FIELDS as readonly string[]).includes(field);
}

function hasAngleBrackets(value: string): boolean {
  return value.includes('<') || value.includes('>');
}

function isSeatingPlannerEligible(category: string, isEzkertza: boolean): boolean {
  if (isEzkertza) return true;
  const normalized = category.trim().toLowerCase();
  if (!normalized) return false;
  return SEATING_PLANNER_ROLES.some((role) => normalized.includes(role.toLowerCase()));
}

function normalizeSeatingTokenInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const hashIdx = trimmed.indexOf(SEATING_URL_HASH_PREFIX);
  if (hashIdx !== -1) {
    try {
      const extracted = readTokenFromHash(trimmed.slice(hashIdx));
      if (extracted) return extracted;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

function tryDecodeSeatingPlan(token: string): SeatingPlan | null {
  const normalized = normalizeSeatingTokenInput(token);
  if (!normalized) return null;
  try {
    return decodePlan(normalized);
  } catch {
    return null;
  }
}

function extractTokenFromStorageValue(raw: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const direct = normalizeSeatingTokenInput(raw);
  if (tryDecodeSeatingPlan(direct)) return direct;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'tables' in parsed &&
      Array.isArray((parsed as SeatingPlan).tables) &&
      typeof (parsed as SeatingPlan).pax === 'number'
    ) {
      return encodePlan(parsed as SeatingPlan);
    }
  } catch {
    return null;
  }
  return null;
}

function readSavedSeatingPlanToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const candidates = [
      window.sessionStorage.getItem(SEATING_STORAGE_KEY),
      window.localStorage.getItem(SEATING_STORAGE_KEY),
      window.localStorage.getItem(SEATING_LEGACY_STORAGE_KEY),
    ];
    for (const candidate of candidates) {
      const token = extractTokenFromStorageValue(candidate);
      if (token) return token;
    }
  } catch {
    return null;
  }
  return null;
}

function validateForm(form: FormState): FieldErrors {
  const errors: FieldErrors = {};
  const minDate = getMinEventDate();

  if (!form.eventDate) {
    errors.eventDate = 'Selecciona la fecha del evento.';
  } else if (form.eventDate < minDate) {
    errors.eventDate = 'La fecha debe ser mañana o posterior.';
  }

  if (!form.eventLocation.trim()) {
    errors.eventLocation = 'Indica la ubicación del evento.';
  }

  if (!form.eventStartTime) {
    errors.eventStartTime = 'Indica la hora de inicio del servicio.';
  }

  const duration = Number(form.eventDuration);
  if (!Number.isFinite(duration) || duration < 1 || duration > 12) {
    errors.eventDuration = 'Indica una duración entre 1 y 12 horas.';
  }

  if (!form.eventType.trim()) {
    errors.eventType = 'Selecciona el tipo de evento.';
  }

  if (!form.venueAddress.trim()) {
    errors.venueAddress = 'Indica la dirección exacta (calle y número).';
  } else if (hasAngleBrackets(form.venueAddress)) {
    errors.venueAddress = 'La dirección contiene caracteres no permitidos.';
  }

  if (!form.venueCity.trim()) {
    errors.venueCity = 'Indica el municipio del evento.';
  } else if (hasAngleBrackets(form.venueCity)) {
    errors.venueCity = 'El municipio contiene caracteres no permitidos.';
  }

  const guests = Number(form.guests);
  if (!Number.isInteger(guests) || guests < MIN_GUESTS || guests > MAX_GUESTS) {
    errors.guests = `El aforo debe estar entre ${MIN_GUESTS} y ${MAX_GUESTS} invitados.`;
  }

  if (form.childrenCount.trim() !== '') {
    const children = Number(form.childrenCount);
    if (!Number.isInteger(children) || children < 0 || children > MAX_CHILDREN) {
      errors.childrenCount = `El número de niños debe ser un entero entre 0 y ${MAX_CHILDREN}.`;
    }
  }

  if (form.menuName && hasAngleBrackets(form.menuName)) {
    errors.menuName = 'El menú contiene caracteres no permitidos.';
  }

  const budget = Number(form.budgetEur);
  if (!Number.isFinite(budget) || budget <= 0) {
    errors.budgetEur = 'Indica un presupuesto mayor que 0.';
  }

  if (!form.clientName.trim()) {
    errors.clientName = 'Escribe tu nombre.';
  } else if (hasAngleBrackets(form.clientName)) {
    errors.clientName = 'El nombre contiene caracteres no permitidos.';
  }

  const compactPhone = form.clientPhone.replace(/\s+/g, '');
  if (!PHONE_REGEX.test(compactPhone)) {
    errors.clientPhone = 'El teléfono debe tener entre 9 y 15 dígitos (opcional +).';
  }

  if (form.notes && hasAngleBrackets(form.notes)) {
    errors.notes = 'Las notas contienen caracteres no permitidos.';
  }

  return errors;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => !el.hasAttribute('aria-hidden') && (el.offsetWidth > 0 || el.offsetHeight > 0)
  );
}

function inputClass(hasError: boolean): string {
  return [
    'w-full px-4 py-3 bg-[#12121a] border rounded-xl text-white text-sm font-sans placeholder:text-white/25',
    hasError ? 'border-[#FF2B44]' : 'border-white/10 focus:border-[#ecb613]',
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090d] transition-colors duration-300',
  ].join(' ');
}

function trapFocusInDialog(event: KeyboardEvent, dialog: HTMLElement): void {
  const focusable = getFocusableElements(dialog);
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  const activeInDialog = active instanceof HTMLElement && dialog.contains(active);
  if (event.shiftKey) {
    if (!activeInDialog || active === first) {
      event.preventDefault();
      last.focus();
    }
  } else if (!activeInDialog || active === last) {
    event.preventDefault();
    first.focus();
  }
}

export function RequestToBookModal({
  isOpen,
  onClose,
  providerId,
  providerName,
  category,
  defaultBudget,
  location,
  initialGuests,
  initialChildrenCount,
  initialMenuName,
  initialBudgetEur,
  initialSeatingPlanToken,
}: RequestToBookModalProps) {
  const pathname = usePathname();
  const isEzkertzaHospitality =
    Boolean(pathname?.startsWith('/ezkertza-berria')) ||
    providerId.toLowerCase().includes('ezkertza') ||
    providerName.toLowerCase().includes('ezkertza');
  const canAttachSeatingPlan = isSeatingPlannerEligible(category, isEzkertzaHospitality);

  const [form, setForm] = useState<FormState>(() =>
    buildInitialForm({
      defaultBudget,
      location,
      initialGuests,
      initialChildrenCount,
      initialMenuName,
      initialBudgetEur,
    }),
  );
  const [attachSeatingPlan, setAttachSeatingPlan] = useState(false);
  const [seatingPlanToken, setSeatingPlanToken] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmation, setConfirmation] = useState<BookingRequestSuccess | null>(null);
  // Puente con la flota Ω: recibo real del pipeline (cotización + rider + compliance).
  const [agentReceipt, setAgentReceipt] = useState<FormIntakeResult | null>(null);
  const [agentPending, setAgentPending] = useState(false);
  const intakeKeyRef = useRef<string>('');

  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  // Reset del formulario al abrir.
  useEffect(() => {
    if (isOpen) {
      setForm(
        buildInitialForm({
          defaultBudget,
          location,
          initialGuests,
          initialChildrenCount,
          initialMenuName,
          initialBudgetEur,
        }),
      );
      const propToken =
        initialSeatingPlanToken && initialSeatingPlanToken.trim().length > 0
          ? normalizeSeatingTokenInput(initialSeatingPlanToken)
          : null;
      const savedToken = canAttachSeatingPlan ? (propToken ?? readSavedSeatingPlanToken()) : null;
      setAttachSeatingPlan(Boolean(savedToken));
      setSeatingPlanToken(savedToken ?? '');
      setFieldErrors({});
      setServerError(null);
      setConfirmation(null);
      setAgentReceipt(null);
      setAgentPending(false);
      intakeKeyRef.current = createIntakeKey();
      setLoading(false);
    }
  }, [
    isOpen,
    defaultBudget,
    location,
    initialGuests,
    initialChildrenCount,
    initialMenuName,
    initialBudgetEur,
    initialSeatingPlanToken,
    canAttachSeatingPlan,
  ]);

  // Focus trap + tecla Escape + bloqueo de scroll del body.
  useEffect(() => {
    if (!isOpen) return;

    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialog = dialogRef.current;
    if (dialog) {
      const focusable = getFocusableElements(dialog);
      if (focusable.length > 0) {
        focusable[0].focus();
      } else {
        dialog.setAttribute('tabindex', '-1');
        dialog.focus();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        trapFocusInDialog(event, dialogRef.current);
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocusedRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const minDate = getMinEventDate();

  const updateField = (field: Exclude<keyof FormState, 'dietaryTags'>, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setServerError(null);
  };

  const toggleDietaryTag = (tag: DietaryTag) => {
    setForm((prev) => {
      const exists = prev.dietaryTags.includes(tag);
      const nextTags = exists
        ? prev.dietaryTags.filter((item) => item !== tag)
        : [...prev.dietaryTags, tag];
      return { ...prev, dietaryTags: nextTags };
    });
    setServerError(null);
  };

  const parsedAdults = Number.isInteger(Number(form.guests)) && Number(form.guests) > 0 ? Number(form.guests) : 0;
  const parsedChildren =
    form.childrenCount.trim() !== '' &&
    Number.isInteger(Number(form.childrenCount)) &&
    Number(form.childrenCount) >= 0
      ? Number(form.childrenCount)
      : 0;
  const parsedBudget = Number.isFinite(Number(form.budgetEur)) && Number(form.budgetEur) > 0 ? Number(form.budgetEur) : 0;
  const formattedTotalEur = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(parsedBudget);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;

    const errors = validateForm(form);
    setFieldErrors(errors);
    setServerError(null);
    if (Object.keys(errors).length > 0) return;

    setLoading(true);

    const childrenValue = form.childrenCount.trim() === '' ? 0 : Number(form.childrenCount);
    const payload: BookingRequestPayload = {
      providerId,
      providerName,
      category,
      eventDate: new Date(`${form.eventDate}T12:00:00`).toISOString(),
      eventLocation: form.eventLocation.trim(),
      startTime: form.eventStartTime,
      durationHours: Number(form.eventDuration),
      eventType: form.eventType.trim(),
      venueAddress: form.venueAddress.trim(),
      city: form.venueCity.trim(),
      guests: Number(form.guests),
      childrenCount: Number.isInteger(childrenValue) && childrenValue >= 0 ? childrenValue : 0,
      menuName: form.menuName.trim() || DEFAULT_MENU_NAME,
      dietaryTags: form.dietaryTags,
      budgetEur: Number(form.budgetEur),
      clientName: form.clientName.trim(),
      clientPhone: form.clientPhone.replace(/\s+/g, ''),
      notes: form.notes.trim() || undefined,
      ...(canAttachSeatingPlan && attachSeatingPlan && seatingPlanToken.trim()
        ? { seatingPlanToken: normalizeSeatingTokenInput(seatingPlanToken) }
        : {}),
    };

    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.status === 202) {
        const data = (await res.json()) as BookingRequestSuccess;
        if (!data.requestId || data.status !== 'PENDING_PROVIDER') {
          setServerError('Respuesta inesperada del servidor. Inténtalo de nuevo.');
          return;
        }
        setConfirmation(data);
        const receiptKey: string = intakeKeyRef.current || createIntakeKey();
        intakeKeyRef.current = receiptKey;
        setAgentPending(true);
        void submitFormToAgents(
          'booking_request',
          {
            clientName: payload.clientName,
            clientPhone: payload.clientPhone,
            eventDate: payload.eventDate.slice(0, 10),
            eventLocation: payload.eventLocation,
            pax: payload.guests,
            budgetEur: payload.budgetEur,
            providerId: payload.providerId,
            providerName: payload.providerName,
            category: payload.category,
            message: payload.notes,
            sourcePath: '/reservar',
          },
          { idempotencyKey: receiptKey },
        )
          .then((receipt: FormIntakeResult | null) => {
            setAgentReceipt(receipt);
          })
          .finally(() => {
            setAgentPending(false);
          });
        return;
      }

      if (res.status === 422) {
        let data: BookingRequestErrorBody = {};
        try {
          data = (await res.json()) as BookingRequestErrorBody;
        } catch {
          data = {};
        }

        const mapped: FieldErrors = {};
        const general: string[] = [];
        if (Array.isArray(data.invalidFields)) {
          for (const field of data.invalidFields) {
            if (isFormField(field)) {
              mapped[field] = FIELD_ERROR_MESSAGES[field] ?? 'Campo no válido.';
            } else {
              general.push(FIELD_ERROR_MESSAGES[field] ?? `Campo inválido: ${field}.`);
            }
          }
        }

        if (general.length > 0) setServerError(general.join(' '));
        if (Object.keys(mapped).length > 0) setFieldErrors(mapped);
        if (general.length === 0 && Object.keys(mapped).length === 0) {
          setServerError(data.error ?? 'Revisa los campos marcados e inténtalo de nuevo.');
        }
        return;
      }

      setServerError('No pudimos enviar la solicitud. Inténtalo de nuevo.');
    } catch {
      setServerError('Error de red. Comprueba tu conexión e inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 bg-black/90 backdrop-blur-md overflow-y-auto"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="request-to-book-title"
        aria-describedby="request-to-book-description"
        className="relative w-full max-w-xl bg-[#09090d]/95 border border-white/10 rounded-3xl shadow-2xl max-h-[92vh] overflow-y-auto my-auto"
      >
        {/* Cabecera */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 p-6 border-b border-white/10 bg-[#09090d]/95 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="p-2.5 rounded-xl bg-[#ecb613]/10 border border-[#ecb613]/30 text-[#ecb613]"
            >
              <Calendar size={20} />
            </div>
            <div>
              <h2
                id="request-to-book-title"
                className="text-lg font-bold text-white font-syne uppercase tracking-wider"
              >
                {confirmation ? 'Solicitud Enviada' : 'Solicitar Reserva'}
              </h2>
              <p className="text-[11px] font-mono text-white/40">{providerName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar el diálogo de solicitud de reserva"
            className="p-2 text-white/40 hover:text-white hover:bg-white/10 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090d]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {confirmation ? (
          <div className="p-6 space-y-5">
            <p id="request-to-book-description" className="sr-only">
              Solicitud enviada correctamente, pendiente de confirmación por el proveedor.
            </p>

            <div role="status" aria-live="polite" className="space-y-5">
              <div className="flex flex-col items-center text-center gap-3">
                <div className="w-16 h-16 rounded-full bg-[#ecb613]/10 border-2 border-[#ecb613] flex items-center justify-center text-[#ecb613] shadow-[0_0_40px_rgba(236,182,19,0.25)]">
                  <CheckCircle2 size={32} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-xl font-black uppercase text-white font-syne">
                    {isEzkertzaHospitality ? 'Propuesta Enviada' : 'Solicitud Enviada'}
                  </h3>
                  <p className="text-sm text-white/60 mt-1">
                    {isEzkertzaHospitality
                      ? 'Eduardo y el equipo de cocina han recibido los detalles de tu celebración.'
                      : `${providerName} ha recibido tu solicitud en exclusiva.`}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 font-mono text-xs space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-white/40 uppercase tracking-wider">Código</span>
                  <span className="text-[#ecb613] font-bold break-all">{confirmation.requestId}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-white/40 uppercase tracking-wider">Estado</span>
                  <span className="text-white font-bold">{confirmation.status}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-white/40 uppercase tracking-wider">Proveedor</span>
                  <span className="text-white font-bold text-right">{providerName}</span>
                </div>
              </div>

              <div className="flex items-start gap-3 p-4 rounded-2xl bg-[#ecb613]/5 border border-[#ecb613]/20">
                <Clock size={18} className="text-[#ecb613] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-sm text-white/70">
                  {isEzkertzaHospitality ? (
                    <>
                      Sin cargo ahora. Eduardo revisará tu propuesta y dispondrá de{' '}
                      <strong className="text-white">{confirmation.acceptWindowHours} horas</strong> para
                      confirmarla; solo entonces se habilitará la fianza deducible de {DEPOSITO_STRIPE_EUR} €.
                    </>
                  ) : (
                    <>
                      Sin cargo ahora. {providerName} dispone de{' '}
                      <strong className="text-white">{confirmation.acceptWindowHours} horas</strong> para
                      confirmar tu fecha; solo entonces se habilitará la fianza deducible de {DEPOSITO_STRIPE_EUR} €.
                    </>
                  )}
                </p>
              </div>

              {agentReceipt ? (
                <AgentIntakeReceipt result={agentReceipt} />
              ) : agentPending ? (
                <div className="min-h-[220px] w-full rounded-3xl bg-[#09090d]/80 border border-white/10 backdrop-blur-md p-5 flex items-center gap-3">
                  <Loader2 size={18} className="animate-spin text-[#ecb613]" aria-hidden="true" />
                  <p className="text-xs text-white/50">
                    Preparando el resumen detallado de tu propuesta…
                  </p>
                </div>
              ) : null}

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <a
                  href={`https://wa.me/${WHATSAPP_E164}?text=${encodeURIComponent(
                    `Hola, quiero agilizar mi solicitud de reserva ${confirmation.requestId} con ${providerName} (${category}).`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Agilizar la solicitud por WhatsApp directo"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-[#25D366]/10 border border-[#25D366]/40 hover:bg-[#25D366]/20 text-[#25D366] font-bold text-xs uppercase tracking-wider rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090d]"
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  Agilizar por WhatsApp
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 px-5 py-3.5 bg-[#ecb613] hover:bg-[#f5c538] text-black font-black uppercase text-xs tracking-wider rounded-xl transition-colors shadow-lg shadow-[#ecb613]/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090d]"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        ) : (
<form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
            <p id="request-to-book-description" className="text-xs text-white/50">
              Completa los datos para solicitar disponibilidad en exclusiva. Sin coste ni cargo
              hasta la aceptación del proveedor.
            </p>

            <div
              role="alert"
              aria-live="polite"
              className={
                serverError
                  ? 'min-h-[20px] p-3 rounded-xl bg-[#FF2B44]/10 border border-[#FF2B44]/40 text-[#FF6B7D] text-xs'
                  : 'min-h-[20px] text-xs text-transparent select-none pointer-events-none'
              }
            >
              {serverError ?? '\u00A0'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="booking-event-date" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <Calendar size={13} className="text-[#ecb613]" aria-hidden="true" /> Fecha del Evento
                </label>
                <input
                  id="booking-event-date"
                  type="date"
                  min={minDate}
                  value={form.eventDate}
                  onChange={(e) => updateField('eventDate', e.target.value)}
                  aria-label="Fecha del evento"
                  aria-invalid={Boolean(fieldErrors.eventDate)}
                  aria-describedby={fieldErrors.eventDate ? 'booking-event-date-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.eventDate))}
                />
                {fieldErrors.eventDate && (
                  <p id="booking-event-date-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.eventDate}</p>
                )}
              </div>

              <div>
                <label htmlFor="booking-event-location" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <MapPin size={13} className="text-[#ecb613]" aria-hidden="true" /> Ubicación
                </label>
                <input
                  id="booking-event-location"
                  type="text"
                  value={form.eventLocation}
                  onChange={(e) => updateField('eventLocation', e.target.value)}
                  placeholder="Ciudad o finca del evento"
                  aria-label="Ubicación del evento"
                  aria-invalid={Boolean(fieldErrors.eventLocation)}
                  aria-describedby={fieldErrors.eventLocation ? 'booking-event-location-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.eventLocation))}
                />
                {fieldErrors.eventLocation && (
                  <p id="booking-event-location-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.eventLocation}</p>
                )}
              </div>

              <div>
                <label htmlFor="booking-start-time" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <Clock size={13} className="text-[#ecb613]" aria-hidden="true" /> Hora de Inicio
                </label>
                <input
                  id="booking-start-time"
                  type="time"
                  value={form.eventStartTime}
                  onChange={(e) => updateField('eventStartTime', e.target.value)}
                  aria-label="Hora de inicio del servicio"
                  aria-invalid={Boolean(fieldErrors.eventStartTime)}
                  aria-describedby={fieldErrors.eventStartTime ? 'booking-start-time-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.eventStartTime))}
                />
                {fieldErrors.eventStartTime && (
                  <p id="booking-start-time-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.eventStartTime}</p>
                )}
              </div>

              <div>
                <label htmlFor="booking-duration" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <Clock size={13} className="text-[#ecb613]" aria-hidden="true" /> Duración (Horas)
                </label>
                <input
                  id="booking-duration"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  max={12}
                  step={0.5}
                  value={form.eventDuration}
                  onChange={(e) => updateField('eventDuration', e.target.value)}
                  placeholder="Ej. 3"
                  aria-label="Duración del servicio en horas"
                  aria-invalid={Boolean(fieldErrors.eventDuration)}
                  aria-describedby={fieldErrors.eventDuration ? 'booking-duration-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.eventDuration))}
                />
                {fieldErrors.eventDuration && (
                  <p id="booking-duration-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.eventDuration}</p>
                )}
              </div>

              <div>
                <label htmlFor="booking-event-type" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <Calendar size={13} className="text-[#ecb613]" aria-hidden="true" /> Tipo de Evento
                </label>
                <select
                  id="booking-event-type"
                  value={form.eventType}
                  onChange={(e) => updateField('eventType', e.target.value)}
                  aria-label="Tipo de evento"
                  aria-invalid={Boolean(fieldErrors.eventType)}
                  aria-describedby={fieldErrors.eventType ? 'booking-event-type-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.eventType))}
                >
                  <option value="">Selecciona…</option>
                  {EVENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                {fieldErrors.eventType && (
                  <p id="booking-event-type-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.eventType}</p>
                )}
              </div>

              <div>
                <label htmlFor="booking-venue-city" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <MapPin size={13} className="text-[#ecb613]" aria-hidden="true" /> Municipio
                </label>
                <input
                  id="booking-venue-city"
                  type="text"
                  value={form.venueCity}
                  onChange={(e) => updateField('venueCity', e.target.value)}
                  placeholder="Ej. Navalcarnero"
                  aria-label="Municipio del evento"
                  aria-invalid={Boolean(fieldErrors.venueCity)}
                  aria-describedby={fieldErrors.venueCity ? 'booking-venue-city-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.venueCity))}
                />
                {fieldErrors.venueCity && (
                  <p id="booking-venue-city-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.venueCity}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="booking-venue-address" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <MapPin size={13} className="text-[#ecb613]" aria-hidden="true" /> Dirección Exacta
                </label>
                <input
                  id="booking-venue-address"
                  type="text"
                  autoComplete="street-address"
                  value={form.venueAddress}
                  onChange={(e) => updateField('venueAddress', e.target.value)}
                  placeholder="Calle, número, código postal, punto de acceso"
                  aria-label="Dirección exacta del evento"
                  aria-invalid={Boolean(fieldErrors.venueAddress)}
                  aria-describedby={fieldErrors.venueAddress ? 'booking-venue-address-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.venueAddress))}
                />
                {fieldErrors.venueAddress && (
                  <p id="booking-venue-address-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.venueAddress}</p>
                )}
              </div>

              <div>
                <label htmlFor="booking-guests" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <Users size={13} className="text-[#ecb613]" aria-hidden="true" /> Adultos (Invitados)
                </label>
                <input
                  id="booking-guests"
                  type="number"
                  inputMode="numeric"
                  min={MIN_GUESTS}
                  max={MAX_GUESTS}
                  step={1}
                  value={form.guests}
                  onChange={(e) => updateField('guests', e.target.value)}
                  placeholder={`${MIN_GUESTS}–${MAX_GUESTS}`}
                  aria-label="Número de invitados adultos"
                  aria-invalid={Boolean(fieldErrors.guests)}
                  aria-describedby={fieldErrors.guests ? 'booking-guests-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.guests))}
                />
                {fieldErrors.guests && (
                  <p id="booking-guests-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.guests}</p>
                )}
              </div>

              <div>
                <label htmlFor="booking-children" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <Users size={13} className="text-[#ecb613]" aria-hidden="true" /> Niños (Opcional)
                </label>
                <input
                  id="booking-children"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_CHILDREN}
                  step={1}
                  value={form.childrenCount}
                  onChange={(e) => updateField('childrenCount', e.target.value)}
                  placeholder="0"
                  aria-label="Número de niños"
                  aria-invalid={Boolean(fieldErrors.childrenCount)}
                  aria-describedby={fieldErrors.childrenCount ? 'booking-children-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.childrenCount))}
                />
                {fieldErrors.childrenCount && (
                  <p id="booking-children-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.childrenCount}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="booking-menu-name" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <Utensils size={13} className="text-[#ecb613]" aria-hidden="true" /> Menú Elegido
                </label>
                <select
                  id="booking-menu-name"
                  value={form.menuName}
                  onChange={(e) => updateField('menuName', e.target.value)}
                  aria-label="Menú elegido"
                  aria-invalid={Boolean(fieldErrors.menuName)}
                  aria-describedby={fieldErrors.menuName ? 'booking-menu-name-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.menuName))}
                >
                  {(initialMenuName &&
                  initialMenuName.trim().length > 0 &&
                  !MENU_CHOICES.includes(initialMenuName.trim())
                    ? [initialMenuName.trim(), ...MENU_CHOICES]
                    : MENU_CHOICES
                  ).map((choice) => (
                    <option key={choice} value={choice}>
                      {choice}
                    </option>
                  ))}
                </select>
                {fieldErrors.menuName && (
                  <p id="booking-menu-name-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.menuName}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="flex items-center gap-2 text-xs font-mono uppercase text-white/60">
                    <Utensils size={13} className="text-[#ecb613]" aria-hidden="true" /> Alergias y Dietas
                  </span>
                  <span className="text-[11px] text-[#ecb613]/90">Adaptación sin suplemento</span>
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Preferencias dietéticas y alergias">
                  {DIETARY_OPTIONS.map((option) => {
                    const active = form.dietaryTags.includes(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleDietaryTag(option.id)}
                        className={[
                          'px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613]',
                          active
                            ? 'bg-[#ecb613]/20 border-[#ecb613] text-[#ecb613]'
                            : 'bg-[#12121a] border-white/10 text-white/70 hover:border-white/25 hover:text-white',
                        ].join(' ')}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                {fieldErrors.dietaryTags && (
                  <p className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.dietaryTags}</p>
                )}
              </div>

              <div>
                <label htmlFor="booking-budget" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <Euro size={13} className="text-[#ecb613]" aria-hidden="true" /> Presupuesto (€)
                </label>
                <input
                  id="booking-budget"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  step="any"
                  value={form.budgetEur}
                  onChange={(e) => updateField('budgetEur', e.target.value)}
                  placeholder="Ej. 1200"
                  aria-label="Presupuesto estimado en euros"
                  aria-invalid={Boolean(fieldErrors.budgetEur)}
                  aria-describedby={fieldErrors.budgetEur ? 'booking-budget-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.budgetEur))}
                />
                {fieldErrors.budgetEur && (
                  <p id="booking-budget-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.budgetEur}</p>
                )}
              </div>

              <div>
                <label htmlFor="booking-client-name" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <User size={13} className="text-[#ecb613]" aria-hidden="true" /> Tu Nombre
                </label>
                <input
                  id="booking-client-name"
                  type="text"
                  autoComplete="name"
                  value={form.clientName}
                  onChange={(e) => updateField('clientName', e.target.value)}
                  placeholder="Nombre y apellidos"
                  aria-label="Tu nombre"
                  aria-invalid={Boolean(fieldErrors.clientName)}
                  aria-describedby={fieldErrors.clientName ? 'booking-client-name-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.clientName))}
                />
                {fieldErrors.clientName && (
                  <p id="booking-client-name-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.clientName}</p>
                )}
              </div>

              <div>
                <label htmlFor="booking-client-phone" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                  <Phone size={13} className="text-[#ecb613]" aria-hidden="true" /> Tu Teléfono
                </label>
                <input
                  id="booking-client-phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={form.clientPhone}
                  onChange={(e) => updateField('clientPhone', e.target.value)}
                  placeholder="+34 600 000 000"
                  aria-label="Tu teléfono"
                  aria-invalid={Boolean(fieldErrors.clientPhone)}
                  aria-describedby={fieldErrors.clientPhone ? 'booking-client-phone-error' : undefined}
                  className={inputClass(Boolean(fieldErrors.clientPhone))}
                />
                {fieldErrors.clientPhone && (
                  <p id="booking-client-phone-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.clientPhone}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="booking-notes" className="flex items-center gap-2 text-xs font-mono uppercase text-white/60 mb-1.5">
                <Send size={13} className="text-[#ecb613]" aria-hidden="true" /> Notas (Opcional)
              </label>
              <textarea
                id="booking-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder={
                  isEzkertzaHospitality
                    ? 'Detalles sobre mesas, horario, intolerancias o peticiones especiales...'
                    : 'Detalles sobre horario, montaje o peticiones especiales...'
                }
                aria-label="Notas adicionales"
                aria-invalid={Boolean(fieldErrors.notes)}
                aria-describedby={fieldErrors.notes ? 'booking-notes-error' : undefined}
                className={inputClass(Boolean(fieldErrors.notes))}
              />
              {fieldErrors.notes && (
                <p id="booking-notes-error" className="mt-1.5 text-[11px] text-[#FF6B7D]">{fieldErrors.notes}</p>
              )}
            </div>

            {canAttachSeatingPlan && (() => {
              const normalizedSeatingToken = normalizeSeatingTokenInput(seatingPlanToken);
              const decodedSeatingPreview = normalizedSeatingToken
                ? tryDecodeSeatingPlan(normalizedSeatingToken)
                : null;
              const seatingPlannerHref = normalizedSeatingToken
                ? `/seating-planner${SEATING_URL_HASH_PREFIX}${encodeURIComponent(normalizedSeatingToken)}`
                : '/seating-planner';

              return (
                <div className="p-4 rounded-2xl bg-[#12121a] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={attachSeatingPlan}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setAttachSeatingPlan(checked);
                          if (checked && !seatingPlanToken.trim()) {
                            const detected = readSavedSeatingPlanToken();
                            if (detected) setSeatingPlanToken(detected);
                          }
                        }}
                        className="w-4 h-4 rounded border-white/20 bg-black text-[#ecb613] focus:ring-[#ecb613]"
                      />
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        <LayoutGrid size={14} className="text-[#ecb613]" aria-hidden="true" />
                        Adjuntar plano de mesas (Seating Planner)
                      </span>
                    </label>
                    <a
                      href={seatingPlannerHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-[#ecb613] hover:text-[#f5c538] underline-offset-2 hover:underline"
                    >
                      <span>Abrir editor</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </div>

                  {attachSeatingPlan && (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        value={seatingPlanToken}
                        onChange={(e) => setSeatingPlanToken(e.target.value)}
                        placeholder="Pega el enlace (#plan=...) o token del Seating Planner"
                        aria-label="Token o enlace del plano de mesas"
                        className={inputClass(false)}
                      />
                      {decodedSeatingPreview ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 font-mono">
                          <span>
                            Plano listo: {decodedSeatingPreview.eventName || 'Sin título'} ·{' '}
                            {decodedSeatingPreview.tables.length} mesas · {decodedSeatingPreview.pax} pax
                          </span>
                          <span>{decodedSeatingPreview.guests.length} invitados</span>
                        </div>
                      ) : seatingPlanToken.trim() ? (
                        <p className="text-[11px] text-amber-300 font-mono">
                          Se adjuntará el token tal cual; puedes verificarlo en el Seating Planner.
                        </p>
                      ) : (
                        <p className="text-[11px] text-white/45">
                          Diseña tu distribución en el Seating Planner y vuelve aquí; se detectará automáticamente.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Resumen transparente antes de enviar */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/50">Comensales</span>
                <span className="text-white font-medium">
                  {parsedAdults > 0 ? `${parsedAdults} adultos` : 'Por definir'}
                  {parsedChildren > 0 ? ` · ${parsedChildren} niños` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/50">Menú</span>
                <span className="text-white font-medium">{form.menuName || DEFAULT_MENU_NAME}</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-2 border-t border-white/10">
                <span className="text-white/70 font-medium">Total estimado</span>
                <span className="text-[#ecb613] font-bold text-sm">
                  {parsedBudget > 0 ? formattedTotalEur : 'Por confirmar'}
                </span>
              </div>
              <p className="text-[11px] text-white/60 leading-relaxed pt-1">
                {isEzkertzaHospitality
                  ? `Sin cargo ahora. Eduardo revisará tu propuesta y dispondrá de 24 h para confirmarla; solo entonces se habilitará la fianza deducible de ${DEPOSITO_STRIPE_EUR} €.`
                  : `Sin cargo ahora. ${providerName} revisará tu propuesta y dispondrá de 24 h para confirmarla; solo entonces se habilitará la fianza deducible de ${DEPOSITO_STRIPE_EUR} €.`}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-3 bg-white/5 hover:bg-white/10 text-white/70 text-xs font-mono rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090d]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#ecb613] hover:bg-[#f5c538] disabled:opacity-60 disabled:cursor-not-allowed text-black font-black uppercase text-xs tracking-wider rounded-xl transition-colors shadow-lg shadow-[#ecb613]/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090d]"
              >
                {loading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                    Enviando…
                  </>
                ) : (
                  <>
                    <Send size={15} aria-hidden="true" />
                    Enviar Solicitud
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default RequestToBookModal;
