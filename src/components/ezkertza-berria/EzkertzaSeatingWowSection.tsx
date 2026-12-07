'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CalendarCheck,
  Check,
  Copy,
  ExternalLink,
  LayoutGrid,
  Music,
  Sparkles,
  Users,
  Utensils,
} from 'lucide-react';
import { RequestToBookModal } from '@/components/booking/RequestToBookModal';
import { STORAGE_KEY as SEATING_STORAGE_KEY, encodePlan } from '@/lib/seating/seating-codec';
import type { FloorMaterial, SeatingFixture, SeatingPlan, SeatingTable } from '@/lib/seating/seating-plan';
import { EZKERTZA_BERRIA_SEATING_PRESET } from '@/lib/constants/ezkertza-berria-entity';
import {
  OTZARRETA_COMMUNION_MENUS,
  OTZARRETA_GROUP_MENUS,
  OTZARRETA_WEDDING_MENUS,
} from '@/lib/constants/otzarreta-entity';

type SpacePresetId = 'interior' | 'exterior';
type EventCategoryId = 'bodas' | 'grupos' | 'comuniones';
type OptionalModuleId =
  | 'solista'
  | 'agrupacion'
  | 'animacion'
  | 'carpa_ceremonia'
  | 'aurresku'
  | 'dj_residente'
  | 'orquesta_trikitixa'
  | 'cortador_jamon'
  | 'coches_clasicos'
  | 'autobus_invitados'
  | 'candy_photocall';
type RecenaOptionId = 'none' | 'a' | 'b' | 'c';

interface SpacePresetOption {
  readonly id: SpacePresetId;
  readonly title: string;
  readonly rangeLabel: string;
  readonly minAdults: number;
  readonly maxAdults: number;
  readonly capacity: number;
  readonly floorMaterial: FloorMaterial;
  readonly summary: string;
}

interface ConfiguratorMenuOption {
  readonly id: string;
  readonly category: EventCategoryId;
  readonly code: string;
  readonly name: string;
  readonly priceEur: number;
  readonly note: string;
}

interface OptionalModuleOption {
  readonly id: OptionalModuleId;
  readonly label: string;
  readonly priceCents: number;
  readonly hint: string;
}

const SEATING_BLOCKED_KEY = 'ear-os:seating-blocked';
const MAX_CHILDREN_SLIDER = 60;
const SEATS_PER_ROUND_TABLE = 10;

const SPACE_PRESETS: readonly SpacePresetOption[] = [
  {
    id: 'interior',
    title: 'Salón Acristalado',
    rangeLabel: '50–200 pax',
    minAdults: 20,
    maxAdults: EZKERTZA_BERRIA_SEATING_PRESET.interiorSalon.capacityPax,
    capacity: EZKERTZA_BERRIA_SEATING_PRESET.interiorSalon.capacityPax,
    floorMaterial: 'oak-deck',
    summary: 'Comedor climatizado e insonorizado con vistas al valle del Txorierri.',
  },
  {
    id: 'exterior',
    title: 'Jardín y Carpa',
    rangeLabel: `hasta ${EZKERTZA_BERRIA_SEATING_PRESET.exteriorGarden.capacityPax} pax`,
    minAdults: 50,
    maxAdults: EZKERTZA_BERRIA_SEATING_PRESET.exteriorGarden.capacityPax,
    capacity: EZKERTZA_BERRIA_SEATING_PRESET.exteriorGarden.capacityPax,
    floorMaterial: 'lawn-grass',
    summary: 'Jardines privados para ceremonia civil y banquete exterior de gran formato.',
  },
] as const;

const EVENT_CATEGORIES: readonly { readonly id: EventCategoryId; readonly label: string }[] = [
  { id: 'bodas', label: 'Bodas' },
  { id: 'grupos', label: 'Grupos / Empresa' },
  { id: 'comuniones', label: 'Comuniones / Familia' },
] as const;

const OPTIONAL_MODULES: readonly OptionalModuleOption[] = [
  {
    id: 'carpa_ceremonia',
    label: 'Carpas para Ceremonia Civil con Oficiante y Audifonía homologada',
    priceCents: 50000,
    hint: 'Desde 500 € · Montaje civil completo',
  },
  {
    id: 'aurresku',
    label: 'Aurresku de Honor Tradicional',
    priceCents: 40000,
    hint: 'Desde 400 € · Dantzari y txistulari',
  },
  {
    id: 'dj_residente',
    label: 'Servicio de DJ Residente en Sala (3 horas)',
    priceCents: 35000,
    hint: 'Desde 350 € · Cabina y sonido de sala',
  },
  {
    id: 'orquesta_trikitixa',
    label: 'Orquesta Tradicional / Trikitixa',
    priceCents: 80000,
    hint: 'Desde 800 € · Música tradicional en vivo',
  },
  {
    id: 'cortador_jamon',
    label: 'Cortador Profesional de Jamón (servicio de corte)',
    priceCents: 25000,
    hint: 'Desde 250 € · Corte en vivo en cóctel',
  },
  {
    id: 'coches_clasicos',
    label: 'Coches Clásicos de Colección con Chófer',
    priceCents: 60000,
    hint: 'Desde 600 € · Traslado nupcial',
  },
  {
    id: 'autobus_invitados',
    label: 'Servicio de Autobús para Invitados',
    priceCents: 55000,
    hint: 'Desde 550 € · Lanzadera Bilbao / Derio',
  },
  {
    id: 'candy_photocall',
    label: 'Candy Bar & Photocall',
    priceCents: 25000,
    hint: 'Desde 250 € · Mesa dulce y rincón de fotos',
  },
  {
    id: 'solista',
    label: 'Música en vivo · Solista',
    priceCents: 35000,
    hint: 'Cóctel o ceremonia en directo',
  },
  {
    id: 'agrupacion',
    label: 'Agrupación musical',
    priceCents: 75000,
    hint: 'Banda o ensamble para banquete',
  },
  {
    id: 'animacion',
    label: 'Animación infantil',
    priceCents: 25000,
    hint: 'Monitores y juegos en zona infantil',
  },
] as const;

const RECENA_OPTIONS: readonly {
  readonly id: RecenaOptionId;
  readonly label: string;
  readonly pricePerPaxCents: number;
}[] = [
  { id: 'none', label: 'Sin recena', pricePerPaxCents: 0 },
  { id: 'a', label: 'Opción A · 10 €/pax', pricePerPaxCents: 1000 },
  { id: 'b', label: 'Opción B · 15 €/pax', pricePerPaxCents: 1500 },
  { id: 'c', label: 'Opción C · 20 €/pax', pricePerPaxCents: 2000 },
] as const;

function buildMenuCode(name: string, category: EventCategoryId, index: number): string {
  if (category === 'grupos') return `GR${index + 1}`;
  const cleaned = name
    .replace(/^men[úu]\s+/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase();
  return (cleaned.slice(0, 3) || `M${index + 1}`).padEnd(3, 'X');
}

const WEDDING_MENU_OPTIONS: readonly ConfiguratorMenuOption[] = OTZARRETA_WEDDING_MENUS.filter(
  (menu): menu is typeof menu & { readonly priceEur: number } =>
    typeof menu.priceEur === 'number' && menu.priceEur > 0,
).map((menu, index) => ({
  id: `bodas-${index}`,
  category: 'bodas' as const,
  code: buildMenuCode(menu.name, 'bodas', index),
  name: menu.name,
  priceEur: menu.priceEur,
  note: menu.note,
}));

const GROUP_MENU_OPTIONS: readonly ConfiguratorMenuOption[] = OTZARRETA_GROUP_MENUS.map(
  (menu, index) => ({
    id: `grupos-${index}`,
    category: 'grupos' as const,
    code: buildMenuCode(menu.name, 'grupos', index),
    name: menu.name,
    priceEur: menu.priceEur,
    note: menu.summary,
  }),
);

const COMMUNION_ADULT_MENU_OPTIONS: readonly ConfiguratorMenuOption[] =
  OTZARRETA_COMMUNION_MENUS.filter(
    (menu) =>
      !menu.name.toLowerCase().includes('niños') && !menu.name.toLowerCase().includes('infantil'),
  ).map((menu, index) => ({
    id: `comuniones-${index}`,
    category: 'comuniones' as const,
    code: buildMenuCode(menu.name, 'comuniones', index),
    name: menu.name,
    priceEur: menu.price2026Eur,
    note: menu.summary,
  }));

const CHILD_MENU_ENTRY = OTZARRETA_COMMUNION_MENUS.find(
  (menu) =>
    menu.name.toLowerCase().includes('infantil') || menu.name.toLowerCase().includes('niños'),
);
const CHILD_MENU_PRICE_EUR = CHILD_MENU_ENTRY?.price2026Eur ?? 37;
const CHILD_MENU_UNIT_CENTS = Math.round(CHILD_MENU_PRICE_EUR * 100);

const MENUS_BY_CATEGORY: Readonly<Record<EventCategoryId, readonly ConfiguratorMenuOption[]>> = {
  bodas: WEDDING_MENU_OPTIONS,
  grupos: GROUP_MENU_OPTIONS,
  comuniones: COMMUNION_ADULT_MENU_OPTIONS,
};

function formatCentsEur(cents: number): string {
  const euros = cents / 100;
  const hasDecimals = cents % 100 !== 0;
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(euros);
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function roundMeters(value: number): number {
  return Math.round(value * 100) / 100;
}

function buildParametricSeatingPlan(params: {
  readonly space: SpacePresetOption;
  readonly adults: number;
  readonly childrenCount: number;
  readonly assemblyCode: string;
}): SeatingPlan {
  const { space, adults, childrenCount, assemblyCode } = params;
  const presidentialSeats = adults >= 40 ? 8 : Math.min(6, Math.max(2, adults));
  const remainingAdults = Math.max(0, adults - presidentialSeats);
  const roundTableCount = remainingAdults > 0 ? Math.ceil(remainingAdults / SEATS_PER_ROUND_TABLE) : 0;

  const tables: SeatingTable[] = [];
  const cols = Math.min(Math.max(4, Math.ceil(Math.sqrt(Math.max(1, roundTableCount) * 1.8))), 7);
  const gridWidthM = Math.max(10, cols * 3.4);

  // Mesa Presidencial centrada en cabecera
  tables.push({
    id: 'mesa-1',
    label: 'Mesa Presidencial',
    shape: 'presidential',
    seats: presidentialSeats,
    x: roundMeters(Math.max(2, gridWidthM / 2 - 2.4)),
    y: 1.8,
    rotation: 0,
    scale: 1,
    layer: 'seating',
  });

  // Mesas redondas de 10 comensales
  let seatedAdults = presidentialSeats;
  for (let i = 0; i < roundTableCount; i += 1) {
    const remaining = adults - seatedAdults;
    const seatsInTable = clampInt(Math.min(SEATS_PER_ROUND_TABLE, Math.max(2, remaining)), 2, 12);
    seatedAdults += seatsInTable;
    const col = i % cols;
    const row = Math.floor(i / cols);
    tables.push({
      id: `mesa-${tables.length + 1}`,
      label: `Mesa ${i + 1}`,
      shape: 'round',
      seats: seatsInTable,
      x: roundMeters(1.8 + col * 3.4),
      y: roundMeters(5.2 + row * 3.4),
      rotation: 0,
      scale: 1,
      diameterCm: 180,
      layer: 'seating',
    });
  }

  const adultRows = Math.max(1, Math.ceil(roundTableCount / cols));
  const bottomZoneY = roundMeters(5.8 + adultRows * 3.4);

  // Mesas infantiles (máx. 10-12 plazas por mesa según motor CAD)
  if (childrenCount > 0) {
    const childTableCount = Math.ceil(childrenCount / 10);
    let remainingKids = childrenCount;
    for (let k = 0; k < childTableCount; k += 1) {
      const seatsForKids = clampInt(Math.min(10, Math.max(2, remainingKids)), 2, 12);
      remainingKids -= seatsForKids;
      tables.push({
        id: `mesa-${tables.length + 1}`,
        label: childTableCount === 1 ? 'Mesa Infantil' : `Mesa Infantil ${k + 1}`,
        shape: 'rectangular',
        seats: seatsForKids,
        x: roundMeters(1.8 + k * 3.6),
        y: bottomZoneY,
        rotation: 0,
        scale: 1,
        layer: 'seating',
      });
    }
  }

  const fixtures: SeatingFixture[] = [
    {
      id: 'mobiliario-1',
      kind: 'stage-dj',
      label: 'Zona DJ y Música',
      x: roundMeters(Math.max(8, gridWidthM - 4.2)),
      y: bottomZoneY,
      rotation: 0,
      scale: 1,
      layer: 'furniture',
    },
    {
      id: 'mobiliario-2',
      kind: 'bar',
      label: 'Barra Principal',
      x: roundMeters(Math.max(4.5, gridWidthM - 8.4)),
      y: bottomZoneY,
      rotation: 0,
      scale: 1,
      layer: 'furniture',
    },
    {
      id: 'mobiliario-3',
      kind: 'dancefloor',
      label: 'Pista de Baile',
      x: roundMeters(Math.max(4, gridWidthM / 2 - 2)),
      y: roundMeters(bottomZoneY + 3.2),
      rotation: 0,
      scale: 1,
      layer: 'floor',
    },
  ];

  return {
    version: 1,
    eventName: `Ezkertza Berria · ${space.title} · ${assemblyCode}`.slice(0, 80),
    pax: adults + childrenCount,
    venueCapacity: space.capacity,
    floorMaterial: space.floorMaterial,
    tables,
    fixtures,
    guests: [],
  };
}

interface CanvasRoundTable {
  readonly key: string;
  readonly index: number;
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly seats: number;
}

function buildCanvasGeometry(adults: number): {
  readonly presidentialSeats: number;
  readonly roundTables: readonly CanvasRoundTable[];
} {
  const presidentialSeats = adults >= 40 ? 8 : Math.min(6, Math.max(2, adults));
  const remainingAdults = Math.max(0, adults - presidentialSeats);
  const count = Math.max(1, Math.ceil(remainingAdults / SEATS_PER_ROUND_TABLE));

  const areaX = 36;
  const areaY = 80;
  const areaW = 568;
  const areaH = 148;

  const cols = Math.min(Math.max(4, Math.ceil(Math.sqrt(count * 2.5))), 9);
  const rows = Math.ceil(count / cols);
  const cellW = areaW / cols;
  const cellH = areaH / rows;
  const r = Math.min(18, Math.max(7.5, Math.min(cellW, cellH) * 0.28));

  const roundTables: CanvasRoundTable[] = [];
  let assigned = presidentialSeats;

  for (let i = 0; i < count; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const itemsInRow = row === rows - 1 ? count - row * cols : cols;
    const rowOffsetX = ((cols - itemsInRow) * cellW) / 2;
    const cx = areaX + rowOffsetX + col * cellW + cellW / 2;
    const cy = areaY + row * cellH + cellH / 2;
    const rem = Math.max(0, adults - assigned);
    const seats = rem > 0 ? Math.min(SEATS_PER_ROUND_TABLE, rem) : 0;
    assigned += seats;
    roundTables.push({
      key: `svg-table-${i + 1}`,
      index: i + 1,
      cx,
      cy,
      r,
      seats,
    });
  }

  return { presidentialSeats, roundTables };
}

function saveTokenToSession(token: string): void {
  if (typeof window === 'undefined' || !token) return;
  try {
    window.sessionStorage.setItem(SEATING_STORAGE_KEY, token);
    window.sessionStorage.setItem(SEATING_BLOCKED_KEY, token);
  } catch {
    // Modo privado sin almacenamiento: el flujo continúa con el token en memoria/URL.
  }
}

export default function EzkertzaSeatingWowSection(): React.JSX.Element {
  const [selectedSpace, setSelectedSpace] = useState<SpacePresetId>('interior');
  const [eventCategory, setEventCategory] = useState<EventCategoryId>('bodas');
  const [selectedMenuId, setSelectedMenuId] = useState<string>(
    WEDDING_MENU_OPTIONS[3]?.id ?? WEDDING_MENU_OPTIONS[0]?.id ?? 'bodas-0',
  );
  const [adults, setAdults] = useState<number>(120);
  const [childrenCount, setChildrenCount] = useState<number>(12);
  const [activeModules, setActiveModules] = useState<readonly OptionalModuleId[]>([]);
  const [recenaOption, setRecenaOption] = useState<RecenaOptionId>('none');
  const [bookingOpen, setBookingOpen] = useState<boolean>(false);
  const [copyFeedback, setCopyFeedback] = useState<string>('');
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const activePreset =
    SPACE_PRESETS.find((preset) => preset.id === selectedSpace) ?? SPACE_PRESETS[0];

  const categoryMenus = MENUS_BY_CATEGORY[eventCategory];
  const selectedMenu =
    categoryMenus.find((menu) => menu.id === selectedMenuId) ?? categoryMenus[0];

  const handleSelectSpace = useCallback((spaceId: SpacePresetId) => {
    setSelectedSpace(spaceId);
    const target = SPACE_PRESETS.find((preset) => preset.id === spaceId) ?? SPACE_PRESETS[0];
    setAdults((prev) => clampInt(prev, target.minAdults, target.maxAdults));
  }, []);

  const handleSelectCategory = useCallback((category: EventCategoryId) => {
    setEventCategory(category);
    const first = MENUS_BY_CATEGORY[category][0];
    if (first) {
      setSelectedMenuId(first.id);
    }
  }, []);

  const toggleModule = useCallback((moduleId: OptionalModuleId) => {
    setActiveModules((prev) =>
      prev.includes(moduleId) ? prev.filter((item) => item !== moduleId) : [...prev, moduleId],
    );
  }, []);

  const assemblyCode = useMemo(
    () => `EZK-${adults}A-${childrenCount}N-${selectedMenu.code}`,
    [adults, childrenCount, selectedMenu.code],
  );

  // Cálculo financiero determinista en céntimos enteros
  const pricing = useMemo(() => {
    const adultUnitCents = Math.round(selectedMenu.priceEur * 100);
    const adultsSubtotalCents = adultUnitCents * adults;
    const childrenSubtotalCents = CHILD_MENU_UNIT_CENTS * childrenCount;
    const flatExtrasCents = OPTIONAL_MODULES.reduce(
      (sum, mod) => (activeModules.includes(mod.id) ? sum + mod.priceCents : sum),
      0,
    );
    const activeRecena = RECENA_OPTIONS.find((opt) => opt.id === recenaOption) ?? RECENA_OPTIONS[0];
    const recenaCents = activeRecena.pricePerPaxCents * (adults + childrenCount);
    const extrasCents = flatExtrasCents + recenaCents;
    const subtotalCents = adultsSubtotalCents + childrenSubtotalCents + extrasCents;
    const hasExplicitIva = eventCategory === 'bodas';
    const ivaCents = hasExplicitIva ? Math.round(subtotalCents * 0.1) : 0;
    const totalCents = subtotalCents + ivaCents;
    const totalEur = Math.round(totalCents / 100);

    return {
      adultUnitCents,
      adultsSubtotalCents,
      childrenSubtotalCents,
      extrasCents,
      subtotalCents,
      hasExplicitIva,
      ivaCents,
      totalCents,
      totalEur,
    };
  }, [selectedMenu.priceEur, adults, childrenCount, activeModules, recenaOption, eventCategory]);

  // Generación del plano real y token codificado
  const planToken = useMemo(() => {
    const seatingPlan = buildParametricSeatingPlan({
      space: activePreset,
      adults,
      childrenCount,
      assemblyCode,
    });
    return encodePlan(seatingPlan);
  }, [activePreset, adults, childrenCount, assemblyCode]);

  const encodedToken = useMemo(() => encodeURIComponent(planToken), [planToken]);

  const plannerHref = `/seating-planner?venue=restaurante-ezkertza-berria&capacity=${activePreset.capacity}#plan=${encodedToken}`;

  const canvasGeometry = useMemo(() => buildCanvasGeometry(adults), [adults]);
  const hasMusicModule =
    activeModules.includes('solista') ||
    activeModules.includes('agrupacion') ||
    activeModules.includes('dj_residente') ||
    activeModules.includes('orquesta_trikitixa') ||
    activeModules.includes('aurresku');

  const selectedMenuLabel = useMemo(() => {
    const suffix = pricing.hasExplicitIva ? `${selectedMenu.priceEur} € + IVA` : `${selectedMenu.priceEur} €`;
    return `${selectedMenu.name} (${suffix})`;
  }, [selectedMenu.name, selectedMenu.priceEur, pricing.hasExplicitIva]);

  const handlePersistAndOpenPlanner = useCallback(() => {
    saveTokenToSession(planToken);
  }, [planToken]);

  const handleOpenBooking = useCallback(() => {
    saveTokenToSession(planToken);
    setBookingOpen(true);
  }, [planToken]);

  const handleCloseBooking = useCallback(() => {
    setBookingOpen(false);
  }, []);

  const handleCopyShareLink = useCallback(async () => {
    if (typeof window === 'undefined') return;
    saveTokenToSession(planToken);
    const shareUrl = `${window.location.origin}/seating-planner?venue=restaurante-ezkertza-berria#plan=${encodedToken}`;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        textarea.setAttribute('readonly', 'true');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        copied = true;
      } catch {
        copied = false;
      }
    }

    setCopyFeedback(
      copied
        ? `Enlace copiado · Código ${assemblyCode} listo para compartir.`
        : `Código ${assemblyCode} guardado en tu navegador.`,
    );
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback('');
      copyTimerRef.current = null;
    }, 3500);
  }, [assemblyCode, encodedToken, planToken]);

  const totalGuests = adults + childrenCount;

  return (
    <section
      id="disenador-mesas-ezkertza"
      aria-labelledby="ezkertza-seating-wow-title"
      className="mx-auto my-16 w-full max-w-[1520px] px-4 sm:my-20 sm:px-6 lg:px-8"
    >
      <div className="relative overflow-hidden rounded-panel border border-[#ecb613]/25 bg-[#0A0A0E] p-5 shadow-elevation-3 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-[#ecb613]/[0.08] blur-3xl"
        />

        {/* Cabecera */}
        <div className="relative space-y-3 border-b border-white/[0.08] pb-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="hallmark-badge max-w-full text-[#ecb613]">
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>CONFIGURADOR PARAMÉTRICO DE SALA Y BANQUETE</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Montaje interactivo 2D + presupuesto desglosado al instante</span>
            </span>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2">
              <h2
                id="ezkertza-seating-wow-title"
                className="font-syne text-[clamp(1.5rem,4vw,2.5rem)] font-black leading-[1.08] tracking-display-tight text-[#F4F1EA] [overflow-wrap:break-word]"
              >
                Configura tu salón, tus mesas y tu menú en tiempo real
              </h2>
              <p className="max-w-[66ch] text-sm leading-relaxed text-[#D6D2C7]">
                Ajusta el espacio, el número de adultos y niños, elige el menú oficial de Eduardo
                Martínez y genera tu código de montaje compartible antes de solicitar fecha.
              </p>
            </div>

            <div className="inline-flex shrink-0 items-center gap-2 self-start rounded-xl border border-[#ecb613]/35 bg-[#ecb613]/10 px-3.5 py-2 font-mono text-xs text-[#ecb613] lg:self-auto">
              <span className="text-[#C9C4B8]">CÓDIGO MONTAJE:</span>
              <strong className="tracking-wider text-[#F4F1EA]">{assemblyCode}</strong>
            </div>
          </div>
        </div>

        {/* Cuerpo en dos columnas */}
        <div className="relative mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-8">
          {/* Columna izquierda (7 cols): controles paramétricos */}
          <div className="min-w-0 space-y-6 lg:col-span-7">
            {/* 1. Selector de espacio */}
            <div className="space-y-2.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#ecb613]">
                1. Espacio de celebración
              </p>
              <div
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                role="group"
                aria-label="Espacios disponibles en Restaurante Ezkertza Berria"
              >
                {SPACE_PRESETS.map((preset) => {
                  const isActive = preset.id === selectedSpace;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleSelectSpace(preset.id)}
                      className={`min-h-[86px] w-full rounded-2xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecb613] ${
                        isActive
                          ? 'border-[#ecb613]/70 bg-[#ecb613]/[0.10]'
                          : 'border-white/10 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#F4F1EA]">
                          {preset.title} ({preset.rangeLabel})
                        </span>
                        <Users
                          className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#ecb613]' : 'text-[#8E8A80]'}`}
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#C9C4B8]">{preset.summary}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Sliders de comensales */}
            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="ezk-adults-slider"
                    className="font-mono text-[11px] uppercase tracking-wider text-[#C9C4B8]"
                  >
                    Adultos ({activePreset.minAdults}–{activePreset.maxAdults})
                  </label>
                  <span className="rounded-lg border border-[#ecb613]/30 bg-[#ecb613]/10 px-2.5 py-0.5 font-mono text-sm font-bold text-[#ecb613] tabular-nums">
                    {adults}
                  </span>
                </div>
                <input
                  id="ezk-adults-slider"
                  type="range"
                  min={activePreset.minAdults}
                  max={activePreset.maxAdults}
                  step={1}
                  value={adults}
                  onChange={(event) =>
                    setAdults(
                      clampInt(
                        Number(event.target.value),
                        activePreset.minAdults,
                        activePreset.maxAdults,
                      ),
                    )
                  }
                  aria-label="Número de invitados adultos"
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#ecb613]"
                />
                <div className="flex justify-between font-mono text-[10px] text-[#8E8A80]">
                  <span>{activePreset.minAdults} pax</span>
                  <span>{activePreset.maxAdults} pax</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="ezk-children-slider"
                    className="font-mono text-[11px] uppercase tracking-wider text-[#C9C4B8]"
                  >
                    Niños (Menú Infantil · {CHILD_MENU_PRICE_EUR} €)
                  </label>
                  <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-sm font-bold text-emerald-300 tabular-nums">
                    {childrenCount}
                  </span>
                </div>
                <input
                  id="ezk-children-slider"
                  type="range"
                  min={0}
                  max={MAX_CHILDREN_SLIDER}
                  step={1}
                  value={childrenCount}
                  onChange={(event) =>
                    setChildrenCount(clampInt(Number(event.target.value), 0, MAX_CHILDREN_SLIDER))
                  }
                  aria-label="Número de niños"
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-emerald-400"
                />
                <div className="flex justify-between font-mono text-[10px] text-[#8E8A80]">
                  <span>0 niños</span>
                  <span>{MAX_CHILDREN_SLIDER} niños</span>
                </div>
              </div>
            </div>

            {/* 3. Selector de categoría y menú oficial */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#ecb613]">
                  <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>2. Menú oficial de la casa</span>
                </p>
                <div
                  className="inline-flex rounded-xl border border-white/10 bg-[#050508] p-1"
                  role="tablist"
                  aria-label="Tipo de celebración"
                >
                  {EVENT_CATEGORIES.map((category) => {
                    const isSelected = category.id === eventCategory;
                    return (
                      <button
                        key={category.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => handleSelectCategory(category.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'bg-[#ecb613] text-[#050508]'
                            : 'text-[#C9C4B8] hover:text-[#F4F1EA]'
                        }`}
                      >
                        {category.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                role="radiogroup"
                aria-label="Menús disponibles"
              >
                {categoryMenus.map((menu) => {
                  const isActive = menu.id === selectedMenu.id;
                  return (
                    <button
                      key={menu.id}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => setSelectedMenuId(menu.id)}
                      className={`min-h-[76px] rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecb613] ${
                        isActive
                          ? 'border-[#ecb613]/70 bg-[#ecb613]/[0.10]'
                          : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#F4F1EA]">{menu.name}</span>
                        <span className="shrink-0 font-mono text-xs font-bold text-[#ecb613] tabular-nums">
                          {menu.priceEur} €{eventCategory === 'bodas' ? ' + IVA' : ''}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#A5A096]">
                        {menu.note}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Módulos opcionales */}
            <div className="space-y-2.5">
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#ecb613]">
                <Music className="h-3.5 w-3.5" aria-hidden="true" />
                <span>3. Módulos opcionales de ambientación</span>
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {OPTIONAL_MODULES.map((mod) => {
                  const isActive = activeModules.includes(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => toggleModule(mod.id)}
                      className={`min-h-[72px] rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecb613] ${
                        isActive
                          ? 'border-[#ecb613]/70 bg-[#ecb613]/[0.12]'
                          : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#F4F1EA]">{mod.label}</span>
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            isActive
                              ? 'border-[#ecb613] bg-[#ecb613] text-[#050508]'
                              : 'border-white/25 text-transparent'
                          }`}
                          aria-hidden="true"
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] font-semibold text-[#ecb613] tabular-nums">
                        +{formatCentsEur(mod.priceCents)}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#8E8A80]">{mod.hint}</p>
                    </button>
                  );
                })}
              </div>

              {/* Recenas de Madrugada (10 € / 15 € / 20 € por persona) */}
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#F4F1EA]">
                    Recenas de Madrugada (Opciones A, B, C)
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#ecb613]">
                    10 € / 15 € / 20 € por persona
                  </span>
                </div>
                <div
                  className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4"
                  role="radiogroup"
                  aria-label="Recenas de Madrugada"
                >
                  {RECENA_OPTIONS.map((opt) => {
                    const isSelected = recenaOption === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setRecenaOption(opt.id)}
                        className={`rounded-lg border px-2.5 py-2 text-center text-[11px] font-semibold transition-colors ${
                          isSelected
                            ? 'border-[#ecb613]/70 bg-[#ecb613] text-[#050508]'
                            : 'border-white/10 bg-[#050508] text-[#C9C4B8] hover:border-white/25 hover:text-[#F4F1EA]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Columna derecha (5 cols): Lienzo 2D altura fija (CLS = 0) + Desglose + CTAs */}
          <div className="min-w-0 space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-[#ecb613]/25 bg-[#050508] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                <div className="min-w-0">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#ecb613]">
                    Plano 2D en vivo · Mesas de 10
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#F4F1EA]">
                    {activePreset.title} · {canvasGeometry.roundTables.length + 1} mesas
                    {childrenCount > 0 ? ' + Mesa Infantil' : ''}
                  </p>
                </div>
                <span className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-[#C9C4B8] tabular-nums">
                  {totalGuests} pax totales
                </span>
              </div>

              {/* Contenedor de altura estrictamente fija: CLS = 0 */}
              <div className="mt-3 h-[240px] w-full overflow-hidden rounded-xl border border-white/10 bg-[#07070c] sm:h-[270px]">
                <svg
                  viewBox="0 0 640 300"
                  preserveAspectRatio="xMidYMid meet"
                  role="img"
                  aria-label={`Plano 2D de ${activePreset.title} para ${adults} adultos y ${childrenCount} niños`}
                  className="h-full w-full"
                >
                  <defs>
                    <pattern id="ezk-pax-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                      <path
                        d="M 24 0 L 0 0 0 24"
                        fill="none"
                        stroke="rgba(255,255,255,0.045)"
                        strokeWidth="1"
                      />
                    </pattern>
                  </defs>

                  {/* Fondo de cuadrícula arquitectónica */}
                  <rect x="0" y="0" width="640" height="300" fill="url(#ezk-pax-grid)" />

                  {/* Perímetro del salón o jardín */}
                  <rect
                    x="14"
                    y="12"
                    width="612"
                    height="276"
                    rx="14"
                    fill={
                      selectedSpace === 'exterior'
                        ? 'rgba(16, 185, 129, 0.04)'
                        : 'rgba(236, 182, 19, 0.03)'
                    }
                    stroke={
                      selectedSpace === 'exterior'
                        ? 'rgba(52, 211, 153, 0.35)'
                        : 'rgba(236, 182, 19, 0.35)'
                    }
                    strokeWidth="1.25"
                    strokeDasharray={selectedSpace === 'exterior' ? '6 4' : undefined}
                  />

                  {/* Etiqueta de espacio */}
                  <text
                    x="28"
                    y="30"
                    fill="#9E9A90"
                    fontSize="10"
                    fontFamily="monospace"
                    letterSpacing="1"
                  >
                    {selectedSpace === 'exterior'
                      ? 'JARDÍN Y CARPA · HASTA 350 PAX'
                      : 'SALÓN ACRISTALADO · 50–200 PAX'}
                  </text>

                  {/* Mesa Presidencial */}
                  <g>
                    <rect
                      x="220"
                      y="32"
                      width="200"
                      height="24"
                      rx="6"
                      fill="rgba(236, 182, 19, 0.18)"
                      stroke="#ecb613"
                      strokeWidth="1.5"
                    />
                    <text
                      x="320"
                      y="47"
                      textAnchor="middle"
                      fill="#F4F1EA"
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="sans-serif"
                    >
                      MESA PRESIDENCIAL ({canvasGeometry.presidentialSeats})
                    </text>
                    {Array.from({ length: canvasGeometry.presidentialSeats }).map((_, seatIdx) => {
                      const seatX =
                        236 +
                        (seatIdx * 168) / Math.max(1, canvasGeometry.presidentialSeats - 1);
                      return (
                        <circle
                          key={`pres-seat-${seatIdx}`}
                          cx={seatX}
                          cy={25}
                          r="3"
                          fill="#ecb613"
                        />
                      );
                    })}
                  </g>

                  {/* Mesas redondas dinámicas (10 pax cada una) */}
                  <g>
                    {canvasGeometry.roundTables.map((table) => {
                      const seatOrbit = table.r + 3.2;
                      const dotCount = Math.max(4, Math.min(10, table.seats || 10));
                      return (
                        <g key={table.key}>
                          <circle
                            cx={table.cx}
                            cy={table.cy}
                            r={table.r}
                            fill="rgba(255, 255, 255, 0.05)"
                            stroke="rgba(236, 182, 19, 0.7)"
                            strokeWidth="1.15"
                          />
                          <text
                            x={table.cx}
                            y={table.cy + 3}
                            textAnchor="middle"
                            fill="#F4F1EA"
                            fontSize={table.r >= 13 ? '9' : '7.5'}
                            fontFamily="monospace"
                          >
                            M{table.index}
                          </text>
                          {Array.from({ length: dotCount }).map((_, seatIdx) => {
                            const angle = (seatIdx / dotCount) * Math.PI * 2;
                            const sx = table.cx + Math.cos(angle) * seatOrbit;
                            const sy = table.cy + Math.sin(angle) * seatOrbit;
                            return (
                              <circle
                                key={`${table.key}-s-${seatIdx}`}
                                cx={sx}
                                cy={sy}
                                r={table.r >= 13 ? '1.8' : '1.3'}
                                fill="rgba(244, 241, 234, 0.65)"
                              />
                            );
                          })}
                        </g>
                      );
                    })}
                  </g>

                  {/* Zona Infantil (visible cuando niños > 0) */}
                  {childrenCount > 0 ? (
                    <g>
                      <rect
                        x="30"
                        y="242"
                        width="226"
                        height="32"
                        rx="8"
                        fill="rgba(16, 185, 129, 0.14)"
                        stroke="rgba(52, 211, 153, 0.75)"
                        strokeWidth="1.25"
                      />
                      <text
                        x="143"
                        y="262"
                        textAnchor="middle"
                        fill="#A7F3D0"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="monospace"
                      >
                        MESA INFANTIL · {childrenCount} NIÑOS
                      </text>
                    </g>
                  ) : (
                    <g>
                      <rect
                        x="30"
                        y="242"
                        width="226"
                        height="32"
                        rx="8"
                        fill="rgba(255, 255, 255, 0.02)"
                        stroke="rgba(255, 255, 255, 0.12)"
                        strokeWidth="1"
                        strokeDasharray="4 4"
                      />
                      <text
                        x="143"
                        y="262"
                        textAnchor="middle"
                        fill="#6E6A62"
                        fontSize="9.5"
                        fontFamily="monospace"
                      >
                        ZONA INFANTIL (OPCIONAL)
                      </text>
                    </g>
                  )}

                  {/* Zona DJ / Música y Barra */}
                  <g>
                    <rect
                      x="368"
                      y="242"
                      width="116"
                      height="32"
                      rx="8"
                      fill={
                        hasMusicModule
                          ? 'rgba(236, 182, 19, 0.18)'
                          : 'rgba(255, 255, 255, 0.04)'
                      }
                      stroke={hasMusicModule ? '#ecb613' : 'rgba(255, 255, 255, 0.2)'}
                      strokeWidth="1.2"
                    />
                    <text
                      x="426"
                      y="262"
                      textAnchor="middle"
                      fill={hasMusicModule ? '#ecb613' : '#C9C4B8'}
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      ZONA DJ / MÚSICA
                    </text>

                    <rect
                      x="494"
                      y="242"
                      width="116"
                      height="32"
                      rx="8"
                      fill="rgba(255, 255, 255, 0.04)"
                      stroke="rgba(255, 255, 255, 0.2)"
                      strokeWidth="1.2"
                    />
                    <text
                      x="552"
                      y="262"
                      textAnchor="middle"
                      fill="#C9C4B8"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      BARRA PRINCIPAL
                    </text>
                  </g>
                </svg>
              </div>

              {/* Desglose económico exacto */}
              <div className="mt-4 space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 text-xs">
                <div className="flex items-center justify-between gap-2 text-[#C9C4B8]">
                  <span>
                    Adultos ({adults} × {formatCentsEur(pricing.adultUnitCents)} · {selectedMenu.name})
                  </span>
                  <span className="font-mono font-semibold text-[#F4F1EA] tabular-nums">
                    {formatCentsEur(pricing.adultsSubtotalCents)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[#C9C4B8]">
                  <span>
                    Niños ({childrenCount} × {formatCentsEur(CHILD_MENU_UNIT_CENTS)} · Menú Infantil)
                  </span>
                  <span className="font-mono font-semibold text-[#F4F1EA] tabular-nums">
                    {formatCentsEur(pricing.childrenSubtotalCents)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[#C9C4B8]">
                  <span>Módulos opcionales ({activeModules.length})</span>
                  <span className="font-mono font-semibold text-[#F4F1EA] tabular-nums">
                    {formatCentsEur(pricing.extrasCents)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[#C9C4B8]">
                  <span>{pricing.hasExplicitIva ? 'IVA (10%)' : 'IVA'}</span>
                  <span className="font-mono font-semibold text-[#F4F1EA] tabular-nums">
                    {pricing.hasExplicitIva ? formatCentsEur(pricing.ivaCents) : 'Incluido'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <span className="text-sm font-bold text-[#F4F1EA]">Total estimado</span>
                  <span className="font-syne text-xl font-black text-[#ecb613] tabular-nums">
                    {formatCentsEur(pricing.totalCents)}
                  </span>
                </div>
              </div>

              {/* Botones de acción + enlace compartible con altura reservada (CLS = 0) */}
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={handleOpenBooking}
                  className="hallmark-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-5 text-center text-sm font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecb613]"
                >
                  <CalendarCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Solicitar fecha con este montaje</span>
                </button>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#ecb613]/40 bg-[#ecb613]/10 px-3.5 text-xs font-bold text-[#ecb613] transition-colors hover:bg-[#ecb613]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecb613]"
                  >
                    <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Copiar enlace de mi montaje</span>
                  </button>

                  <Link
                    href={plannerHref}
                    onClick={handlePersistAndOpenPlanner}
                    className="hallmark-btn-secondary inline-flex min-h-[44px] w-full items-center justify-center gap-2 px-3.5 text-center text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60"
                  >
                    <span>Abrir diseñador completo de mesas</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                </div>

                {/* Feedback con altura siempre reservada (cero desplazamiento vertical) */}
                <p
                  role="status"
                  aria-live="polite"
                  className="min-h-[20px] text-center font-mono text-[11px] text-emerald-300"
                >
                  {copyFeedback || '\u00A0'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <RequestToBookModal
        isOpen={bookingOpen}
        onClose={handleCloseBooking}
        providerId="restaurante-ezkertza-berria"
        providerName="Restaurante Ezkertza Berria"
        category="finca"
        location="Derio (Bizkaia)"
        initialGuests={adults}
        initialChildrenCount={childrenCount}
        initialMenuName={selectedMenuLabel}
        initialBudgetEur={pricing.totalEur}
        initialSeatingPlanToken={planToken}
      />
    </section>
  );
}
