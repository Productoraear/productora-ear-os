'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  GripVertical,
  Heart,
  Instagram,
  Lock,
  MapPin,
  Maximize2,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  Sparkles,
  Star,
  Trash2,
  Unlock,
  User,
  X,
} from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
  CATEGORY_METAS,
  GALLERY_CATEGORIES,
  GALLERY_PHOTOS,
  OFFICIAL_CATALOG_CATEGORIES,
  OFFICIAL_SERVICES,
  type CatalogCategoryId,
  type DespeinadasServiceItem,
  type GalleryCategory,
} from './despeinadas-catalog';

const WHATSAPP_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');
const STORAGE_KEY = 'despeinadas_services_v2';
const MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Av.+F%C3%A9lix+Arranz+13,+45930+M%C3%A9ntrida,+Toledo';

const CALENDAR_API_BASE = '/api/calendar/moda/despeinadas-estilistas';
const CALENDAR_ICAL_URL = '/api/calendar/moda/despeinadas-estilistas/ical';

const HOLIDAY_NOTICES: Readonly<Record<string, string>> = {
  '12-24': 'Víspera de Navidad: confirma horario reducido con Tere antes de acudir.',
  '12-25': 'Día de Navidad: sujeto a apertura especial o cierre festivo.',
  '12-31': 'Nochevieja: agenda especial de festivos, confirma hora con Tere.',
  '01-01': 'Año Nuevo: día festivo, confirma disponibilidad con Centralita.',
  '01-06': 'Día de Reyes: día festivo, confirma disponibilidad con Centralita.',
};

interface CalendarApiSnapshot {
  readonly blockedDates: readonly string[];
  readonly confirmedDates: readonly string[];
  readonly reservedSlots: Readonly<Record<string, readonly string[]>>;
}

function toIsoLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoLocal(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function formatDateSpanish(iso: string): string {
  const dt = parseIsoLocal(iso);
  if (!dt) return iso;
  const formatted = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function getNextValidSalonDateIso(): string {
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  // Arranca en el próximo día laborable (evita domingos)
  for (let i = 0; i < 7; i += 1) {
    if (cursor.getDay() !== 0) return toIsoLocal(cursor);
    cursor.setDate(cursor.getDate() + 1);
  }
  return toIsoLocal(cursor);
}

function buildHalfHourSlots(startHour: number, startMin: number, endHour: number, endMin: number, stepMin = 30): string[] {
  const out: string[] = [];
  let cur = startHour * 60 + startMin;
  const end = endHour * 60 + endMin;
  while (cur <= end) {
    const h = Math.floor(cur / 60);
    const m = cur % 60;
    out.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    cur += stepMin;
  }
  return out;
}

function getSlotsForDateIso(iso: string): { readonly slots: readonly string[]; readonly notice: string | null; readonly closed: boolean } {
  const dt = parseIsoLocal(iso);
  if (!dt) return { slots: [], notice: 'Selecciona una fecha válida.', closed: true };
  const dow = dt.getDay();
  const mmdd = iso.slice(5, 10);
  const holidayNotice = HOLIDAY_NOTICES[mmdd] ?? null;

  if (dow === 0) {
    return {
      slots: [],
      notice: 'Domingo cerrado. Por favor elige otro día de lunes a sábado.',
      closed: true,
    };
  }
  if (dow === 6) {
    return {
      slots: buildHalfHourSlots(9, 0, 13, 30, 30),
      notice: holidayNotice ?? 'Horario de sábado: 09:00 – 14:00 (citas cada 30 min).',
      closed: false,
    };
  }
  if (dow === 2) {
    return {
      slots: buildHalfHourSlots(9, 30, 19, 0, 60),
      notice: holidayNotice ?? 'Martes: sujeto a confirmación previa de agenda con Tere.',
      closed: false,
    };
  }
  return {
    slots: buildHalfHourSlots(9, 0, 20, 0, 30),
    notice: holidayNotice ?? 'Horario L, X, J y V: 09:00 – 20:30 (citas cada 30 min).',
    closed: false,
  };
}

const TRUST_HIGHLIGHTS = [
  {
    title: 'Color que cuida tu cabello',
    quote: 'Tintes, baños de color sin amoníaco y aceites barro pensados para mantener suavidad, brillo y salud capilar.',
    aspect: 'Calidad de producto',
  },
  {
    title: 'Estética integral y relajación',
    quote: 'Desde maderoterapia, radiofrecuencia o Dermapen hasta terapia de sonido, uñas y mirada en el mismo salón.',
    aspect: 'Carta completa',
  },
  {
    title: 'Trato cercano y familiar',
    quote: 'María Teresa Fernández (Tere) y su equipo convierten cada visita en un momento de confianza y asesoramiento honesto.',
    aspect: '4,5 ★ · 116 reseñas',
  },
] as const;

function formatPriceCents(cents: number | null, isFrom = false): string {
  if (cents === null || !Number.isFinite(cents)) return 'Consultar';
  const rounded = Math.round(cents);
  const formatted =
    rounded % 100 === 0
      ? `${rounded / 100} €`
      : `${(rounded / 100).toFixed(2).replace('.', ',')} €`;
  return isFrom ? `desde ${formatted}` : formatted;
}

function parsePriceInputToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/desde/gi, '').replace(/[€\s]/g, '').replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 10000) return null;
  return Math.round(num * 100);
}

export default function DespeinadasExperience(): React.JSX.Element {
  const [services, setServices] = useState<DespeinadasServiceItem[]>([...OFFICIAL_SERVICES]);
  const [activeCategory, setActiveCategory] = useState<CatalogCategoryId>('Todas');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(['corte-hombre']);
  const [todayIso, setTodayIso] = useState<string>('');
  const [selectedDateIso, setSelectedDateIso] = useState<string>('');
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>('10:30');
  const [calendarMonth, setCalendarMonth] = useState<string>('');
  const [calendarData, setCalendarData] = useState<CalendarApiSnapshot>({
    blockedDates: [],
    confirmedDates: [],
    reservedSlots: {},
  });
  const [calendarStatus, setCalendarStatus] = useState<'idle' | 'loading' | 'live' | 'offline'>('idle');
  const [clientName, setClientName] = useState<string>('');
  const [clientPhone, setClientPhone] = useState<string>('');
  const [clientNote, setClientNote] = useState<string>('');

  // Modo demo seguro: oculto en vista cliente normal; activo con ?edit=1 o candado del pie
  const [canEdit, setCanEdit] = useState<boolean>(false);
  const [editMode, setEditMode] = useState<boolean>(false);
  const [copiedPrices, setCopiedPrices] = useState<boolean>(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [newLabel, setNewLabel] = useState<string>('');
  const [newCategory, setNewCategory] = useState<Exclude<CatalogCategoryId, 'Todas'>>('Corte');
  const [newPriceRaw, setNewPriceRaw] = useState<string>('');
  const [newIsFrom, setNewIsFrom] = useState<boolean>(false);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  // Galería filtrable + Lightbox
  const [galleryCategory, setGalleryCategory] = useState<GalleryCategory>('Todas');
  const [lightboxState, setLightboxState] = useState<{
    readonly items: readonly { readonly url: string; readonly label: string; readonly category: string; readonly desc: string }[];
    readonly index: number;
  } | null>(null);

  useEffect(() => {
    const initialToday = toIsoLocal(new Date());
    const initialDate = getNextValidSalonDateIso();
    setTodayIso(initialToday);
    setSelectedDateIso(initialDate);
    setCalendarMonth(initialDate.slice(0, 7));

    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('edit') === '1') {
        setCanEdit(true);
        setEditMode(true);
      }
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DespeinadasServiceItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setServices(parsed);
        }
      }
    } catch {
      // ignora errores de navegador
    }
  }, []);

  // Consulta disponibilidad real en `/api/calendar/moda/despeinadas-estilistas` (fail-soft).
  useEffect(() => {
    if (!calendarMonth || !/^\d{4}-\d{2}$/.test(calendarMonth)) return;
    let active = true;
    setCalendarStatus('loading');
    fetch(`${CALENDAR_API_BASE}?month=${encodeURIComponent(calendarMonth)}`, {
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP_${res.status}`);
        return (await res.json()) as {
          ok?: boolean;
          blockedDates?: string[];
          confirmedDates?: string[];
          reservedSlots?: Record<string, string[]>;
        };
      })
      .then((json) => {
        if (!active || !json.ok) return;
        setCalendarData({
          blockedDates: Array.isArray(json.blockedDates) ? json.blockedDates : [],
          confirmedDates: Array.isArray(json.confirmedDates) ? json.confirmedDates : [],
          reservedSlots: json.reservedSlots && typeof json.reservedSlots === 'object' ? json.reservedSlots : {},
        });
        setCalendarStatus('live');
      })
      .catch(() => {
        if (!active) return;
        setCalendarStatus('offline');
      });
    return () => {
      active = false;
    };
  }, [calendarMonth]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(services));
    } catch {
      // ignora errores de localStorage
    }
  }, [services]);

  const filteredGallery = useMemo(
    () =>
      galleryCategory === 'Todas'
        ? GALLERY_PHOTOS
        : GALLERY_PHOTOS.filter((photo) => photo.category === galleryCategory),
    [galleryCategory],
  );

  useEffect(() => {
    if (!lightboxState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxState(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxState((prev) =>
          prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null,
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxState((prev) =>
          prev ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length } : null,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxState]);

  const openGalleryLightbox = (index: number) => {
    setLightboxState({ items: filteredGallery, index });
  };

  const openCategoryLightbox = (catId: Exclude<CatalogCategoryId, 'Todas'>) => {
    const items = CATEGORY_METAS.map((meta) => ({
      url: meta.imageUrl,
      label: meta.title,
      category: meta.badge,
      desc: meta.note ?? 'Carta oficial de tarifas Despeinadas Estilistas · @despeinadas78',
    }));
    const idx = Math.max(0, CATEGORY_METAS.findIndex((m) => m.id === catId));
    setLightboxState({ items, index: idx });
  };

  const groupedVisibleCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CATEGORY_METAS.filter((meta) => activeCategory === 'Todas' || meta.id === activeCategory)
      .map((meta) => {
        const items = services
          .map((item, globalIndex) => ({ item, globalIndex }))
          .filter(({ item }) => {
            if (item.category !== meta.id) return false;
            if (!q) return true;
            return (
              item.label.toLowerCase().includes(q) ||
              item.subcategory.toLowerCase().includes(q) ||
              item.category.toLowerCase().includes(q)
            );
          });
        return { meta, items };
      })
      .filter((group) => group.items.length > 0);
  }, [activeCategory, searchQuery, services]);

  const selectedServices = useMemo(
    () => services.filter((s) => selectedServiceIds.includes(s.id)),
    [services, selectedServiceIds],
  );

  const selectedTotalCents = useMemo(
    () => selectedServices.reduce((sum, s) => sum + (s.priceCents ?? 0), 0),
    [selectedServices],
  );

  const hasEstimatedOrUnpriced = useMemo(
    () => selectedServices.some((s) => s.priceCents === null || s.isFrom),
    [selectedServices],
  );

  const dateSchedule = useMemo(() => getSlotsForDateIso(selectedDateIso), [selectedDateIso]);
  const occupiedSlotsForDate = useMemo(
    () => new Set(calendarData.reservedSlots[selectedDateIso] ?? []),
    [calendarData.reservedSlots, selectedDateIso],
  );
  const isDateBlockedInCalendar = useMemo(
    () => calendarData.blockedDates.includes(selectedDateIso),
    [calendarData.blockedDates, selectedDateIso],
  );
  const formattedSelectedDate = useMemo(
    () => (selectedDateIso ? formatDateSpanish(selectedDateIso) : 'Por elegir'),
    [selectedDateIso],
  );

  // Al cambiar de fecha, garantiza que la hora seleccionada exista y no esté ocupada.
  useEffect(() => {
    if (dateSchedule.closed || isDateBlockedInCalendar) return;
    if (dateSchedule.slots.includes(selectedTimeSlot) && !occupiedSlotsForDate.has(selectedTimeSlot)) {
      return;
    }
    const firstFree = dateSchedule.slots.find((slot) => !occupiedSlotsForDate.has(slot));
    if (firstFree) setSelectedTimeSlot(firstFree);
  }, [dateSchedule, isDateBlockedInCalendar, occupiedSlotsForDate, selectedTimeSlot]);

  const monthGrid = useMemo(() => {
    if (!calendarMonth || !/^\d{4}-\d{2}$/.test(calendarMonth)) return { label: '', cells: [] as (string | null)[] };
    const [y, m] = calendarMonth.split('-').map(Number);
    const firstDay = new Date(y, m - 1, 1);
    const totalDays = new Date(y, m, 0).getDate();
    // Lunes = 0 .. Domingo = 6
    const offset = (firstDay.getDay() + 6) % 7;
    const cells: (string | null)[] = Array.from({ length: offset }, () => null);
    for (let day = 1; day <= totalDays; day += 1) {
      cells.push(`${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
    }
    const label = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(firstDay);
    return { label: label.charAt(0).toUpperCase() + label.slice(1), cells };
  }, [calendarMonth]);

  const shiftCalendarMonth = (delta: number) => {
    if (!calendarMonth || !/^\d{4}-\d{2}$/.test(calendarMonth)) return;
    const [y, m] = calendarMonth.split('-').map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    setCalendarMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };

  const toggleServiceSelection = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? (prev.length === 1 ? prev : prev.filter((x) => x !== id)) : [...prev, id],
    );
  };

  const reorderServices = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    setServices((prev) => {
      if (fromIdx >= prev.length || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleAddService = () => {
    const label = newLabel.trim();
    if (!label) return;
    const priceCents = parsePriceInputToCents(newPriceRaw);
    const created: DespeinadasServiceItem = {
      id: `custom-${Date.now()}`,
      label,
      category: newCategory,
      subcategory: newCategory,
      priceCents,
      isFrom: newIsFrom,
    };
    setServices((prev) => [...prev, created]);
    setNewLabel('');
    setNewPriceRaw('');
    setNewIsFrom(false);
    setActiveCategory(newCategory);
  };

  const handleDeleteService = (id: string) => {
    setServices((prev) => {
      const next = prev.filter((s) => s.id !== id);
      return next.length > 0 ? next : prev;
    });
    setSelectedServiceIds((prev) => prev.filter((x) => x !== id));
  };

  const handlePriceDraftChange = (id: string, value: string) => {
    setPriceDrafts((prev) => ({ ...prev, [id]: value }));
    const parsed = parsePriceInputToCents(value);
    setServices((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, priceCents: value.trim() === '' ? null : parsed ?? s.priceCents }
          : s,
      ),
    );
  };

  const handleResetDefaults = () => {
    setServices([...OFFICIAL_SERVICES]);
    setSelectedServiceIds(['corte-hombre']);
    setPriceDrafts({});
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignora errores
    }
  };

  const handleCopyPrices = async () => {
    const textLines = services.map(
      (s) => `- [${s.category}] ${s.label}: ${formatPriceCents(s.priceCents, s.isFrom)}`,
    );
    const jsonBlock = JSON.stringify(
      services.map((s) => ({
        id: s.id,
        category: s.category,
        subcategory: s.subcategory,
        label: s.label,
        priceCents: s.priceCents,
        isFrom: s.isFrom,
        formatted: formatPriceCents(s.priceCents, s.isFrom),
      })),
      null,
      2,
    );
    const payload = `TARIFAS OFICIALES DESPEINADAS ESTILISTAS (@despeinadas78)\n${textLines.join('\n')}\n\nJSON:\n${jsonBlock}`;
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedPrices(true);
      window.setTimeout(() => setCopiedPrices(false), 3000);
    } catch {
      window.prompt('Copia las tarifas manualmente:', payload);
    }
  };

  const whatsappMessage = useMemo(() => {
    const cleanName = clientName.trim() || 'Cliente';
    const cleanPhone = clientPhone.trim() ? `Teléfono: ${clientPhone.trim()}` : '';
    const cleanNote = clientNote.trim() ? `Nota: ${clientNote.trim()}` : '';
    const serviceLines =
      selectedServices.length > 0
        ? selectedServices.map((s) => `- ${s.label} (${formatPriceCents(s.priceCents, s.isFrom)})`).join('\n')
        : '- Consulta general';
    const totalLine =
      selectedTotalCents > 0
        ? `Total estimado: ${formatPriceCents(selectedTotalCents, hasEstimatedOrUnpriced)}`
        : 'Total: a consultar en salón';

    return [
      'Hola, quiero solicitar cita en Despeinadas Estilistas (Méntrida).',
      `Nombre: ${cleanName}`,
      cleanPhone,
      `Fecha solicitada: ${formattedSelectedDate} (${selectedDateIso || 'sin fecha'})`,
      `Hora solicitada: ${dateSchedule.closed || isDateBlockedInCalendar ? 'A confirmar' : selectedTimeSlot}`,
      'Servicios:',
      serviceLines,
      totalLine,
      cleanNote,
    ]
      .filter(Boolean)
      .join('\n');
  }, [
    clientName,
    clientNote,
    clientPhone,
    dateSchedule.closed,
    formattedSelectedDate,
    hasEstimatedOrUnpriced,
    isDateBlockedInCalendar,
    selectedDateIso,
    selectedServices,
    selectedTimeSlot,
    selectedTotalCents,
  ]);

  const whatsappHref = useMemo(
    () => `https://wa.me/${WHATSAPP_DIGITS}?text=${encodeURIComponent(whatsappMessage)}`,
    [whatsappMessage],
  );

  const directWaHref = `https://wa.me/${WHATSAPP_DIGITS}?text=${encodeURIComponent(
    'Hola, quiero información sobre citas en Despeinadas Estilistas (Méntrida).',
  )}`;

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[#080807] text-[#FFFBF2] selection:bg-[#FFEEC8] selection:text-[#080807]">
      {/* BARRA SUPERIOR */}
      <header className="sticky top-0 z-40 border-b border-[#2B2A26] bg-[#080807]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#FFEEC8]/40 bg-[#1A1A17] text-[#FFEEC8]">
              <Scissors className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-wide text-[#FFFBF2]">Despeinadas Estilistas</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#BDBAB3]">Méntrida · @despeinadas78</p>
            </div>
          </div>
          <nav className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollToSection('tarifas-servicios')}
              className="hidden rounded-full border border-[#2B2A26] bg-[#1A1A17] px-3.5 py-2 text-xs font-semibold text-[#FFEEC8] transition hover:border-[#FFEEC8]/40 sm:inline-flex"
            >
              Tarifas ({services.length})
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('galeria-salon')}
              className="hidden rounded-full border border-[#2B2A26] bg-[#1A1A17] px-3.5 py-2 text-xs font-semibold text-[#BDBAB3] transition hover:text-[#FFFBF2] md:inline-flex"
            >
              Galería
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('simulador-cita')}
              className="inline-flex items-center gap-2 rounded-full bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807] transition hover:bg-[#FFFBF2]"
            >
              Reservar Cita
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </nav>
        </div>
      </header>

      <main>
        {/* 1. HERO EDITORIAL */}
        <section className="relative overflow-hidden border-b border-[#2B2A26] bg-[#080807]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[44rem] -translate-x-1/2 rounded-full bg-[#FFEEC8]/8 blur-3xl"
          />
          <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFEEC8]/35 bg-[#1A1A17] px-3 py-1 text-xs font-semibold text-[#FFEEC8]">
                <Star className="h-3.5 w-3.5 fill-[#FFEEC8] text-[#FFEEC8]" />
                4,5 ★ · 116 reseñas reales
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2B2A26] bg-[#11110F] px-3 py-1 text-xs text-[#BDBAB3]">
                <MapPin className="h-3.5 w-3.5 text-[#FFEEC8]" />
                Avda. Félix Arranz, 12–13 · Méntrida
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFEEC8]/25 bg-[#1A1A17] px-3 py-1 text-xs font-semibold text-[#FFFBF2]">
                <Instagram className="h-3.5 w-3.5 text-[#FFEEC8]" />
                @despeinadas78
              </span>
            </div>

            <h1 className="mt-6 max-w-3xl text-4xl font-bold tracking-tight text-[#FFFBF2] sm:text-6xl sm:leading-[1.08]">
              Despeinadas Estilistas · Méntrida
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#BDBAB3] sm:text-lg">
              Tu cabello cuidado con productos profesionales, colorimetría de autor y el trato cercano de{' '}
              <span className="font-semibold text-[#FFFBF2]">María Teresa Fernández (Tere)</span>.
              Consulta los <span className="text-[#FFEEC8] font-semibold">{services.length} servicios oficiales</span> en 10 categorías, calcula tu presupuesto al instante y elige fecha y hora real en un clic.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => scrollToSection('tarifas-servicios')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#FFEEC8] px-6 text-sm font-bold text-[#080807] transition hover:bg-[#FFFBF2]"
              >
                Ver Carta Oficial de Precios
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href={directWaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#2B2A26] bg-[#1A1A17] px-6 text-sm font-semibold text-[#FFEEC8] transition hover:border-[#FFEEC8]/40"
              >
                <MessageCircle className="h-4 w-4" />
                Centralita WhatsApp ({CENTRALITA_EAR_OS})
              </a>
            </div>
          </div>
        </section>

        {/* 2. CARTA OFICIAL DE TARIFAS (78 SERVICIOS · 10 CATEGORÍAS) */}
        <section id="tarifas-servicios" className="scroll-mt-20 border-b border-[#2B2A26] bg-[#11110F]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#FFEEC8]">
                  Carta Oficial @despeinadas78 · Precios Reales
                </p>
                <h2 className="mt-2 text-2xl font-bold text-[#FFFBF2] sm:text-4xl">
                  Todos los servicios y tarifas en un solo lugar
                </h2>
                <p className="mt-2 text-sm text-[#BDBAB3]">
                  Pulsa el botón <strong className="text-[#FFFBF2]">+</strong> en cualquier servicio para sumarlo a tu cita y ver el total estimado en el resumen.
                </p>
              </div>
              {canEdit ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setEditMode((v) => !v)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                      editMode
                        ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#080807]'
                        : 'border-[#FFEEC8]/40 bg-[#1A1A17] text-[#FFEEC8] hover:border-[#FFEEC8]'
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {editMode ? 'Vista cliente' : 'Editar tarifas'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyPrices}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFEEC8]/35 bg-[#1A1A17] px-3.5 py-2 text-xs font-semibold text-[#FFEEC8] hover:border-[#FFEEC8]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedPrices ? '✓ Copiado' : 'Copiar tarifas (JSON/Texto)'}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B2A26] bg-[#080807] px-3 py-2 text-xs text-[#BDBAB3] hover:text-[#FFFBF2]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restaurar
                  </button>
                </div>
              ) : null}
            </div>

            {/* Buscador + filtros de categoría */}
            <div className="mb-8 space-y-3">
              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#BDBAB3]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar servicio (ej. balayage, corte, dermapen, láser...)"
                  className="w-full rounded-xl border border-[#2B2A26] bg-[#080807] py-2.5 pl-10 pr-4 text-sm text-[#FFFBF2] placeholder-[#BDBAB3]/50 focus:border-[#FFEEC8] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar carta de precios">
                {OFFICIAL_CATALOG_CATEGORIES.map((cat) => {
                  const active = cat === activeCategory;
                  const count =
                    cat === 'Todas' ? services.length : services.filter((s) => s.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveCategory(cat)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#080807]'
                          : 'border-[#2B2A26] bg-[#1A1A17] text-[#BDBAB3] hover:border-[#FFEEC8]/40 hover:text-[#FFFBF2]'
                      }`}
                    >
                      {cat} <span className="opacity-70">({count})</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Formulario añadir servicio (solo ?edit=1 / candado) */}
            {canEdit && editMode ? (
              <div className="mb-8 rounded-2xl border border-[#FFEEC8]/35 bg-[#1A1A17] p-4 sm:p-5">
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">
                  + Añadir nuevo servicio manualmente
                </p>
                <div className="grid gap-3 sm:grid-cols-12">
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Nombre del servicio"
                    className="rounded-xl border border-[#2B2A26] bg-[#080807] px-3.5 py-2.5 text-sm text-[#FFFBF2] placeholder-[#BDBAB3]/50 focus:border-[#FFEEC8] focus:outline-none sm:col-span-4"
                  />
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as Exclude<CatalogCategoryId, 'Todas'>)}
                    className="rounded-xl border border-[#2B2A26] bg-[#080807] px-3 py-2.5 text-sm text-[#FFFBF2] focus:border-[#FFEEC8] focus:outline-none sm:col-span-3"
                  >
                    {CATEGORY_METAS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newPriceRaw}
                    onChange={(e) => setNewPriceRaw(e.target.value)}
                    placeholder="Precio € (ej. 15,00)"
                    className="rounded-xl border border-[#2B2A26] bg-[#080807] px-3.5 py-2.5 text-sm text-[#FFFBF2] placeholder-[#BDBAB3]/50 focus:border-[#FFEEC8] focus:outline-none sm:col-span-2"
                  />
                  <label className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2B2A26] bg-[#080807] px-2 text-xs text-[#BDBAB3] sm:col-span-1">
                    <input
                      type="checkbox"
                      checked={newIsFrom}
                      onChange={(e) => setNewIsFrom(e.target.checked)}
                      className="accent-[#FFEEC8]"
                    />
                    desde
                  </label>
                  <button
                    type="button"
                    onClick={handleAddService}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FFEEC8] px-4 py-2.5 text-xs font-bold text-[#080807] transition hover:bg-[#FFFBF2] sm:col-span-2"
                  >
                    <Plus className="h-4 w-4" />
                    Añadir
                  </button>
                </div>
              </div>
            ) : null}

            {/* Bloques por categoría con foto Pexels única y lista de precios estilo carta */}
            <div className="space-y-6">
              {groupedVisibleCategories.map(({ meta, items }) => (
                <section
                  key={meta.id}
                  className="overflow-hidden rounded-2xl border border-[#2B2A26] bg-[#1A1A17]"
                >
                  <div className="grid md:grid-cols-12">
                    {/* Foto editorial de categoría (10 únicas) */}
                    <div className="group relative aspect-[4/3] w-full overflow-hidden bg-[#080807] md:col-span-4 md:aspect-auto md:min-h-[240px]">
                      <img
                        src={meta.imageUrl}
                        alt={meta.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#080807]/90 via-[#080807]/25 to-transparent" />
                      <span className="absolute left-3 top-3 rounded-full border border-[#FFEEC8]/35 bg-[#080807]/85 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#FFEEC8] backdrop-blur-sm">
                        {meta.badge}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCategoryLightbox(meta.id)}
                        aria-label={`Ampliar foto de ${meta.title}`}
                        className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#FFEEC8]/35 bg-[#080807]/80 text-[#FFEEC8] transition hover:bg-[#FFEEC8] hover:text-[#080807]"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                      <div className="absolute bottom-3 left-4 right-4">
                        <h3 className="text-xl font-bold text-[#FFFBF2]">{meta.title}</h3>
                        {meta.note ? (
                          <p className="mt-0.5 text-xs text-[#FFEEC8]">{meta.note}</p>
                        ) : null}
                      </div>
                    </div>

                    {/* Líneas de tarifa */}
                    <div className="divide-y divide-[#2B2A26] p-4 sm:p-6 md:col-span-8">
                      {items.map(({ item: svc, globalIndex }) => {
                        const isSelected = selectedServiceIds.includes(svc.id);
                        const isDragOver = dragOverIndex === globalIndex && dragIndex !== globalIndex;
                        const priceInputValue =
                          priceDrafts[svc.id] !== undefined
                            ? priceDrafts[svc.id]
                            : svc.priceCents !== null
                              ? (svc.priceCents / 100).toFixed(2).replace('.', ',')
                              : '';

                        return (
                          <div
                            key={svc.id}
                            draggable={canEdit && editMode}
                            onDragStart={() => {
                              if (!canEdit || !editMode) return;
                              setDragIndex(globalIndex);
                            }}
                            onDragOver={(e) => {
                              if (!canEdit || !editMode) return;
                              e.preventDefault();
                              setDragOverIndex(globalIndex);
                            }}
                            onDragLeave={() => setDragOverIndex(null)}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (canEdit && editMode && dragIndex !== null) {
                                reorderServices(dragIndex, globalIndex);
                              }
                              setDragIndex(null);
                              setDragOverIndex(null);
                            }}
                            onDragEnd={() => {
                              setDragIndex(null);
                              setDragOverIndex(null);
                            }}
                            className={`flex flex-wrap items-center justify-between gap-3 py-2.5 transition ${
                              isDragOver ? 'rounded-lg bg-[#FFEEC8]/10 px-2' : ''
                            }`}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              {canEdit && editMode ? (
                                <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[#FFEEC8]/70" />
                              ) : null}
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[#FFFBF2]">{svc.label}</p>
                                {svc.note ? (
                                  <p className="text-[11px] text-[#FFEEC8]/90">{svc.note}</p>
                                ) : null}
                              </div>
                            </div>

                            {canEdit && editMode ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={priceInputValue}
                                  onChange={(e) => handlePriceDraftChange(svc.id, e.target.value)}
                                  placeholder="Consultar"
                                  className="w-24 rounded-lg border border-[#2B2A26] bg-[#080807] px-2 py-1 text-right text-xs font-bold text-[#FFEEC8] focus:border-[#FFEEC8] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => reorderServices(globalIndex, globalIndex - 1)}
                                  disabled={globalIndex === 0}
                                  className="rounded-md border border-[#2B2A26] bg-[#080807] p-1 text-[#BDBAB3] hover:text-[#FFFBF2] disabled:opacity-30"
                                  aria-label="Subir"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => reorderServices(globalIndex, globalIndex + 1)}
                                  disabled={globalIndex === services.length - 1}
                                  className="rounded-md border border-[#2B2A26] bg-[#080807] p-1 text-[#BDBAB3] hover:text-[#FFFBF2] disabled:opacity-30"
                                  aria-label="Bajar"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteService(svc.id)}
                                  className="rounded-md border border-[#E5412D]/40 bg-[#E5412D]/10 p-1 text-[#E5412D] hover:bg-[#E5412D]/20"
                                  aria-label={`Quitar ${svc.label}`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex shrink-0 items-center gap-2.5">
                                <span className="font-mono text-sm font-bold text-[#FFEEC8]">
                                  {formatPriceCents(svc.priceCents, svc.isFrom)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleServiceSelection(svc.id)}
                                  aria-label={
                                    isSelected ? `Quitar ${svc.label} de tu cita` : `Añadir ${svc.label} a tu cita`
                                  }
                                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold transition ${
                                    isSelected
                                      ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#080807]'
                                      : 'border-[#2B2A26] bg-[#11110F] text-[#FFEEC8] hover:border-[#FFEEC8]'
                                  }`}
                                >
                                  {isSelected ? '✓' : '+'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              ))}
            </div>
            <p className="mt-4 text-[11px] text-[#BDBAB3]">
              Precios transcritos de la carta física oficial de Despeinadas Estilistas (@despeinadas78) · Imágenes de referencia de Pexels.
            </p>
          </div>
        </section>

        {/* 3. RESERVA REAL POR FECHA + FRANJA HORARIA (PATRÓN /ezkertza-berria) */}
        <section id="simulador-cita" className="scroll-mt-20 border-b border-[#2B2A26] bg-[#080807]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#FFEEC8]">
                  Reserva por Fecha y Hora · Agenda del Salón
                </p>
                <h2 className="mt-2 text-2xl font-bold text-[#FFFBF2] sm:text-4xl">
                  Elige día exacto y franja en 30 segundos
                </h2>
                <p className="mt-2 text-sm text-[#BDBAB3]">
                  Domingos y fechas pasadas bloqueados automáticamente. Confirmación instantánea por WhatsApp con el parte completo.
                </p>
              </div>
              <a
                href={CALENDAR_ICAL_URL}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#2B2A26] bg-[#1A1A17] px-3.5 py-1.5 text-[11px] font-mono text-[#FFEEC8] hover:border-[#FFEEC8]/45"
              >
                <Calendar className="h-3.5 w-3.5" />
                {calendarStatus === 'live' ? 'Agenda sincronizada (iCal)' : 'Feed de calendario (iCal)'}
              </a>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-8">
                {/* Paso 1: Fecha exacta + mini calendario */}
                <div className="rounded-2xl border border-[#2B2A26] bg-[#1A1A17] p-5 sm:p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFEEC8] text-[11px] font-bold text-[#080807]">
                        1
                      </span>
                      Selecciona fecha exacta
                    </p>
                    <input
                      type="date"
                      aria-label="Fecha exacta de la cita"
                      value={selectedDateIso}
                      min={todayIso || undefined}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        setSelectedDateIso(val);
                        setCalendarMonth(val.slice(0, 7));
                      }}
                      className="rounded-xl border border-[#2B2A26] bg-[#080807] px-3 py-1.5 text-xs font-semibold text-[#FFEEC8] focus:border-[#FFEEC8] focus:outline-none"
                    />
                  </div>

                  {/* Mini calendario mensual */}
                  <div className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => shiftCalendarMonth(-1)}
                        aria-label="Mes anterior"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B2A26] bg-[#080807] text-[#FFEEC8] hover:border-[#FFEEC8]/50"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="text-sm font-bold text-[#FFFBF2]">{monthGrid.label || 'Calendario'}</span>
                      <button
                        type="button"
                        onClick={() => shiftCalendarMonth(1)}
                        aria-label="Mes siguiente"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B2A26] bg-[#080807] text-[#FFEEC8] hover:border-[#FFEEC8]/50"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-wider text-[#BDBAB3]">
                      <span>L</span>
                      <span>M</span>
                      <span>X</span>
                      <span>J</span>
                      <span>V</span>
                      <span>S</span>
                      <span className="text-[#E5412D]">D</span>
                    </div>
                    <div className="mt-2 grid grid-cols-7 gap-1">
                      {monthGrid.cells.map((iso, idx) => {
                        if (!iso) return <span key={`empty-${idx}`} />;
                        const dt = parseIsoLocal(iso);
                        const isSunday = dt?.getDay() === 0;
                        const isPast = Boolean(todayIso && iso < todayIso);
                        const isBlocked = calendarData.blockedDates.includes(iso);
                        const isHoliday = Boolean(HOLIDAY_NOTICES[iso.slice(5, 10)]);
                        const disabled = isSunday || isPast || isBlocked;
                        const active = iso === selectedDateIso;
                        return (
                          <button
                            key={iso}
                            type="button"
                            disabled={disabled}
                            onClick={() => setSelectedDateIso(iso)}
                            title={
                              isSunday
                                ? 'Domingo cerrado'
                                : isBlocked
                                  ? 'Fecha completa o cerrada'
                                  : isHoliday
                                    ? HOLIDAY_NOTICES[iso.slice(5, 10)]
                                    : formatDateSpanish(iso)
                            }
                            className={`flex h-9 items-center justify-center rounded-lg text-xs font-semibold transition ${
                              active
                                ? 'bg-[#FFEEC8] font-bold text-[#080807]'
                                : disabled
                                  ? 'cursor-not-allowed bg-[#080807]/50 text-[#BDBAB3]/25 line-through'
                                  : isHoliday
                                    ? 'border border-[#FFEEC8]/40 bg-[#1A1A17] text-[#FFEEC8] hover:border-[#FFEEC8]'
                                    : 'bg-[#1A1A17] text-[#FFFBF2] hover:bg-[#FFEEC8]/20'
                            }`}
                          >
                            {Number(iso.slice(8, 10))}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Paso 2: Franja horaria real (cada 30 min) */}
                <div className="rounded-2xl border border-[#2B2A26] bg-[#1A1A17] p-5 sm:p-6">
                  <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFEEC8] text-[11px] font-bold text-[#080807]">
                      2
                    </span>
                    Franja horaria disponible
                  </p>
                  <p className="mb-3 text-xs text-[#BDBAB3]">
                    {isDateBlockedInCalendar
                      ? 'Esta fecha figura bloqueada en el calendario del salón. Elige otro día.'
                      : dateSchedule.notice}
                  </p>
                  {!dateSchedule.closed && !isDateBlockedInCalendar ? (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
                      {dateSchedule.slots.map((slot) => {
                        const isOccupied = occupiedSlotsForDate.has(slot);
                        const active = slot === selectedTimeSlot && !isOccupied;
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={isOccupied}
                            onClick={() => setSelectedTimeSlot(slot)}
                            className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                              isOccupied
                                ? 'cursor-not-allowed border-[#2B2A26] bg-[#080807]/50 text-[#BDBAB3]/35 line-through'
                                : active
                                  ? 'border-[#FFEEC8] bg-[#FFEEC8] font-bold text-[#080807]'
                                  : 'border-[#2B2A26] bg-[#080807] text-[#FFFBF2] hover:border-[#FFEEC8]/50'
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {/* Paso 3: Datos mínimos */}
                <div className="rounded-2xl border border-[#2B2A26] bg-[#1A1A17] p-5 sm:p-6">
                  <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFEEC8] text-[11px] font-bold text-[#080807]">
                      3
                    </span>
                    Tus datos y nota rápida
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#BDBAB3]">
                        <User className="h-3.5 w-3.5" /> Nombre
                      </span>
                      <input
                        type="text"
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Tu nombre"
                        className="w-full rounded-xl border border-[#2B2A26] bg-[#080807] px-3.5 py-2.5 text-sm text-[#FFFBF2] placeholder-[#BDBAB3]/50 focus:border-[#FFEEC8] focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#BDBAB3]">
                        <Phone className="h-3.5 w-3.5" /> Teléfono (opcional)
                      </span>
                      <input
                        type="tel"
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        placeholder="Ej. 600 000 000"
                        className="w-full rounded-xl border border-[#2B2A26] bg-[#080807] px-3.5 py-2.5 text-sm text-[#FFFBF2] placeholder-[#BDBAB3]/50 focus:border-[#FFEEC8] focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1 text-xs sm:col-span-2">
                      <span className="text-[#BDBAB3]">Nota rápida (opcional)</span>
                      <input
                        type="text"
                        value={clientNote}
                        onChange={(e) => setClientNote(e.target.value)}
                        placeholder="Ej. largo de melena, bono o servicio de novia fuera del salón"
                        className="w-full rounded-xl border border-[#2B2A26] bg-[#080807] px-3.5 py-2.5 text-sm text-[#FFFBF2] placeholder-[#BDBAB3]/50 focus:border-[#FFEEC8] focus:outline-none"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Resumen sticky */}
              <aside className="lg:col-span-4">
                <div className="sticky top-24 space-y-4 rounded-2xl border border-[#FFEEC8]/35 bg-[#11110F] p-6">
                  <div className="flex items-center justify-between border-b border-[#2B2A26] pb-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">
                      Resumen de tu Cita
                    </span>
                    <span className="rounded-full bg-[#FFEEC8]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FFEEC8]">
                      {selectedServices.length} servicio{selectedServices.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                    {selectedServices.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-[#FFFBF2]">{s.label}</span>
                        <span className="shrink-0 font-mono text-[#FFEEC8]">
                          {formatPriceCents(s.priceCents, s.isFrom)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5 border-t border-[#2B2A26] pt-3 text-xs">
                    <p className="text-[11px] uppercase tracking-wide text-[#BDBAB3]">Fecha y hora solicitada</p>
                    <p className="font-semibold text-[#FFFBF2]">{formattedSelectedDate}</p>
                    <p className="font-mono text-[#FFEEC8]">
                      {dateSchedule.closed || isDateBlockedInCalendar ? 'Día no disponible' : `${selectedTimeSlot} h`}
                    </p>
                  </div>

                  <div className="border-t border-[#2B2A26] pt-3">
                    <p className="text-[11px] uppercase tracking-wide text-[#BDBAB3]">Total estimado</p>
                    <p className="text-2xl font-extrabold text-[#FFEEC8]">
                      {selectedTotalCents > 0
                        ? formatPriceCents(selectedTotalCents, hasEstimatedOrUnpriced)
                        : 'Consultar'}
                    </p>
                  </div>

                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FFEEC8] px-4 text-sm font-bold text-[#080807] transition hover:bg-[#FFFBF2]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Confirmar por WhatsApp
                  </a>
                  <p className="text-center text-[11px] text-[#BDBAB3]">
                    Centralita EAR OS: <span className="font-mono text-[#FFFBF2]">{CENTRALITA_EAR_OS}</span>
                  </p>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* BLOQUE EDITORIAL DESTACADO: NOVIAS FUERA DEL SALÓN & BIENESTAR / TERAPIA DE SONIDO */}
        <section className="border-b border-[#2B2A26] bg-[#11110F]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="grid gap-5 md:grid-cols-2">
              <article className="flex flex-col justify-between rounded-2xl border border-[#FFEEC8]/35 bg-[#1A1A17] p-6 sm:p-8">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFEEC8]/35 bg-[#080807] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#FFEEC8]">
                    <Heart className="h-3.5 w-3.5" />
                    Bodas &amp; Eventos
                  </span>
                  <h2 className="mt-4 text-2xl font-bold text-[#FFFBF2]">
                    Novias fuera del salón (a domicilio o finca)
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#BDBAB3]">
                    Desplazamiento coordinado para novias e invitadas en fincas y bodas de la zona.
                    Semirecogidos y recogidos de novia <strong className="text-[#FFEEC8]">desde 45 €</strong> y prueba de novia <strong className="text-[#FFEEC8]">40 €</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedServiceIds((prev) =>
                      prev.includes('recogidos-novia') ? prev : [...prev, 'recogidos-novia'],
                    );
                    scrollToSection('simulador-cita');
                  }}
                  className="mt-6 inline-flex w-fit items-center gap-2 rounded-xl bg-[#FFEEC8] px-5 py-2.5 text-xs font-bold text-[#080807] transition hover:bg-[#FFFBF2]"
                >
                  Reservar prueba / fecha de boda
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </article>

              <article className="flex flex-col justify-between rounded-2xl border border-[#2B2A26] bg-[#1A1A17] p-6 sm:p-8">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFEEC8]/25 bg-[#080807] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#FFEEC8]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Bienestar &amp; Calma
                  </span>
                  <h2 className="mt-4 text-2xl font-bold text-[#FFFBF2]">
                    Servicios relajantes &amp; Terapia de sonido
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#BDBAB3]">
                    Un espacio para desconectar en Méntrida: terapia de sonido <strong className="text-[#FFEEC8]">desde 30 €</strong>, masajes faciales <strong className="text-[#FFEEC8]">desde 30 €</strong>, masajes corporales <strong className="text-[#FFEEC8]">desde 50 €</strong> y silla de masajes <strong className="text-[#FFEEC8]">desde 6 €</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('Relajantes');
                    scrollToSection('tarifas-servicios');
                  }}
                  className="mt-6 inline-flex w-fit items-center gap-2 rounded-xl border border-[#FFEEC8]/40 bg-[#080807] px-5 py-2.5 text-xs font-bold text-[#FFEEC8] transition hover:border-[#FFEEC8]"
                >
                  Ver línea relajante y bonos
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </article>
            </div>
          </div>
        </section>

        {/* 4. MURO DE CONFIANZA */}
        <section className="border-b border-[#2B2A26] bg-[#11110F]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#FFEEC8]">
                  Confianza Demostrada
                </p>
                <h2 className="mt-2 text-2xl font-bold text-[#FFFBF2] sm:text-4xl">
                  Lo que más valoran en Méntrida
                </h2>
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl border border-[#FFEEC8]/35 bg-[#1A1A17] px-4 py-2 text-sm font-bold text-[#FFEEC8]">
                <Star className="h-4 w-4 fill-[#FFEEC8]" />
                4,5 / 5 · 116 opiniones reales
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {TRUST_HIGHLIGHTS.map((item) => (
                <article key={item.title} className="rounded-2xl border border-[#2B2A26] bg-[#1A1A17] p-6">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FFEEC8]">
                    {item.aspect}
                  </p>
                  <h3 className="mt-2 text-base font-bold text-[#FFFBF2]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#BDBAB3]">{item.quote}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 5. GALERÍA NIVEL 5 (12 FOTOS ÚNICAS PEXELS · FILTROS + LIGHTBOX) */}
        <section id="galeria-salon" className="scroll-mt-20 border-b border-[#2B2A26] bg-[#080807]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#FFEEC8]">
                  Galería del Salón · 12 Fotografías Únicas
                </p>
                <h2 className="mt-2 text-2xl font-bold text-[#FFFBF2] sm:text-4xl">
                  Inspiración editorial filtrable por especialidad
                </h2>
              </div>
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar galería por categoría">
                {GALLERY_CATEGORIES.map((cat) => {
                  const active = cat === galleryCategory;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setGalleryCategory(cat)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#080807]'
                          : 'border-[#2B2A26] bg-[#1A1A17] text-[#BDBAB3] hover:border-[#FFEEC8]/40 hover:text-[#FFFBF2]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredGallery.map((photo, idx) => (
                <figure
                  key={photo.id}
                  className="group overflow-hidden rounded-2xl border border-[#2B2A26] bg-[#1A1A17] transition hover:border-[#FFEEC8]/45"
                >
                  <button
                    type="button"
                    onClick={() => openGalleryLightbox(idx)}
                    aria-label={`Ver en pantalla completa: ${photo.label}`}
                    className="relative block aspect-[4/3] w-full overflow-hidden bg-[#11110F] text-left"
                  >
                    <img
                      src={photo.url}
                      alt={photo.label}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute left-3 top-3 rounded-full border border-[#FFEEC8]/30 bg-[#080807]/85 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#FFEEC8] backdrop-blur-sm">
                      {photo.category}
                    </span>
                    <span className="absolute bottom-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#FFEEC8]/35 bg-[#080807]/80 text-[#FFEEC8] transition group-hover:bg-[#FFEEC8] group-hover:text-[#080807]">
                      <Maximize2 className="h-3.5 w-3.5" />
                    </span>
                  </button>
                  <figcaption className="space-y-1 px-4 py-3">
                    <p className="text-sm font-bold text-[#FFFBF2]">{photo.label}</p>
                    <p className="text-xs text-[#BDBAB3]">{photo.desc}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
            <p className="mt-5 text-[11px] text-[#BDBAB3]">
              Fotografías de stock verificadas de Pexels (0 duplicadas) · sustituibles por las fotografías reales del salón.
            </p>
          </div>
        </section>
      </main>

      {/* VISOR LIGHTBOX EN PANTALLA COMPLETA */}
      {lightboxState ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visor de galería a pantalla completa"
          onClick={() => setLightboxState(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#080807]/95 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-[#2B2A26] bg-[#11110F] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#2B2A26] px-4 py-3">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="rounded-full border border-[#FFEEC8]/35 bg-[#1A1A17] px-2.5 py-0.5 font-semibold text-[#FFEEC8]">
                  {lightboxState.items[lightboxState.index]?.category}
                </span>
                <span className="font-mono text-[#BDBAB3]">
                  {lightboxState.index + 1} / {lightboxState.items.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxState(null)}
                aria-label="Cerrar visor"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#2B2A26] bg-[#1A1A17] text-[#FFFBF2] transition hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative aspect-[4/3] max-h-[70vh] w-full bg-[#080807]">
              <img
                src={lightboxState.items[lightboxState.index]?.url}
                alt={lightboxState.items[lightboxState.index]?.label ?? ''}
                decoding="async"
                className="h-full w-full object-contain"
              />
              {lightboxState.items.length > 1 ? (
                <>
                  <button
                    type="button"
                    aria-label="Anterior"
                    onClick={() =>
                      setLightboxState((prev) =>
                        prev ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length } : null,
                      )
                    }
                    className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#FFEEC8]/40 bg-[#080807]/85 text-[#FFEEC8] transition hover:bg-[#FFEEC8] hover:text-[#080807]"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Siguiente"
                    onClick={() =>
                      setLightboxState((prev) =>
                        prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null,
                      )
                    }
                    className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#FFEEC8]/40 bg-[#080807]/85 text-[#FFEEC8] transition hover:bg-[#FFEEC8] hover:text-[#080807]"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              ) : null}
            </div>
            <div className="border-t border-[#2B2A26] px-5 py-4">
              <p className="text-base font-bold text-[#FFFBF2]">
                {lightboxState.items[lightboxState.index]?.label}
              </p>
              <p className="mt-1 text-xs text-[#BDBAB3]">
                {lightboxState.items[lightboxState.index]?.desc}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* BARRA FLOTANTE DISCRETA EN MÓVIL CUANDO HAY SERVICIOS SELECCIONADOS */}
      {selectedServices.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#FFEEC8]/30 bg-[#080807]/95 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-[#BDBAB3]">
                {selectedServices.length} servicio{selectedServices.length === 1 ? '' : 's'}
              </p>
              <p className="truncate font-mono text-sm font-extrabold text-[#FFEEC8]">
                {selectedTotalCents > 0
                  ? formatPriceCents(selectedTotalCents, hasEstimatedOrUnpriced)
                  : 'Consultar'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection('simulador-cita')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#FFEEC8] px-4 py-2.5 text-xs font-bold text-[#080807]"
            >
              Elegir fecha y hora
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      {/* FOOTER */}
      <footer className="bg-[#11110F] pb-24 lg:pb-0">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid gap-8 md:grid-cols-3">
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-[#FFFBF2]">Despeinadas Estilistas</h2>
              <p className="text-sm text-[#BDBAB3]">
                Dirigido por María Teresa Fernández (Tere).
                <br />
                Av. Félix Arranz, 12–13 · 45930 Méntrida (Toledo)
              </p>
              <a
                href={MAPS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#FFEEC8] hover:underline"
              >
                <MapPin className="h-3.5 w-3.5" />
                Abrir ubicación en Google Maps
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="space-y-2 text-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">Horario</h3>
              <ul className="space-y-1 text-[#BDBAB3]">
                <li>L, X, J y V: 09:00 – 20:30</li>
                <li>Martes: Consultar / Cita previa</li>
                <li>Sábado: 09:00 – 14:00</li>
                <li>Domingo: Cerrado</li>
              </ul>
            </div>
            <div className="space-y-3 text-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">
                Contacto &amp; Redes
              </h3>
              <a
                href={`tel:${WHATSAPP_DIGITS}`}
                className="flex items-center gap-2 font-mono text-[#FFFBF2] hover:text-[#FFEEC8]"
              >
                <Phone className="h-4 w-4 text-[#FFEEC8]" />
                Centralita: {CENTRALITA_EAR_OS}
              </a>
              <p className="flex items-center gap-2 text-xs text-[#BDBAB3]">
                <Instagram className="h-3.5 w-3.5 text-[#FFEEC8]" />
                Instagram: <span className="text-[#FFFBF2]">@despeinadas78</span>
              </p>
              <p className="text-xs text-[#BDBAB3]">
                Facebook: <span className="text-[#FFFBF2]">Despeinadas tere fernandez</span>
              </p>
            </div>
          </div>

          <div className="mt-10 flex items-center justify-between gap-4 border-t border-[#2B2A26] pt-6 text-[11px] text-[#BDBAB3]">
            <span>
              Experiencia digital diseñada por Productora EAR · Canalización de citas vía Centralita ({CENTRALITA_EAR_OS})
            </span>
            <button
              type="button"
              onClick={() => {
                setCanEdit((prev) => {
                  const next = !prev;
                  setEditMode(next);
                  return next;
                });
              }}
              aria-label={canEdit ? 'Ocultar modo edición' : 'Abrir modo edición de tarifas'}
              title={canEdit ? 'Ocultar modo edición' : 'Modo edición de tarifas'}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#2B2A26] bg-[#080807] text-[#BDBAB3]/60 transition hover:border-[#FFEEC8]/40 hover:text-[#FFEEC8]"
            >
              {canEdit ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
