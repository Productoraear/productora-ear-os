'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Instagram,
  MapPin,
  MessageCircle,
  Palette,
  Phone,
  Scissors,
  Sparkles,
  Star,
  User,
} from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

const WHATSAPP_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');
const MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Av.+F%C3%A9lix+Arranz+13,+45930+M%C3%A9ntrida,+Toledo';

interface ServiceOption {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly durationHint: string;
  readonly notePlaceholder: string;
}

const SERVICES: readonly ServiceOption[] = [
  {
    id: 'balayage',
    label: 'Balayage / Babylights',
    subtitle: 'Mechas de autor a medida con luz natural',
    durationHint: 'Diagnóstico + sesión personalizada',
    notePlaceholder: 'Ej. melena media, busco rubio miel natural',
  },
  {
    id: 'color',
    label: 'Baño de Color & Brillo',
    subtitle: 'Colorimetría avanzada que cuida el cabello',
    durationHint: 'Cuidado y luminosidad sin dañar',
    notePlaceholder: 'Ej. matizar tono y aportar brillo',
  },
  {
    id: 'corte',
    label: 'Corte Unisex',
    subtitle: 'Mujer, caballero y niños con asesoramiento',
    durationHint: 'Lavado, corte y peinado',
    notePlaceholder: 'Ej. corte bob o cambio de estilo',
  },
  {
    id: 'estetica',
    label: 'Tratamiento Facial / Corporal',
    subtitle: 'Estética integral y depilación con cera',
    durationHint: 'Cabina de bienestar personalizada',
    notePlaceholder: 'Ej. higiene facial o depilación',
  },
  {
    id: 'eventos',
    label: 'Novias & Eventos',
    subtitle: 'Recogidos, maquillaje y prueba previa',
    durationHint: 'Agenda especial con Tere',
    notePlaceholder: 'Ej. boda en mayo, recogido bajo',
  },
];

interface DaySlotOption {
  readonly id: string;
  readonly day: string;
  readonly hours: string;
  readonly slots: readonly string[];
}

const SCHEDULE_OPTIONS: readonly DaySlotOption[] = [
  {
    id: 'lunes',
    day: 'Lunes',
    hours: '09:00 – 20:30',
    slots: ['09:30', '11:30', '16:30', '18:30'],
  },
  {
    id: 'martes',
    day: 'Martes',
    hours: 'Consultar / Cita previa',
    slots: ['Consultar disponibilidad'],
  },
  {
    id: 'miercoles',
    day: 'Miércoles',
    hours: '09:00 – 20:30',
    slots: ['09:30', '11:30', '16:30', '18:30'],
  },
  {
    id: 'jueves',
    day: 'Jueves',
    hours: '09:00 – 20:30',
    slots: ['09:30', '11:30', '16:30', '18:30'],
  },
  {
    id: 'viernes',
    day: 'Viernes',
    hours: '09:00 – 20:30',
    slots: ['09:30', '12:00', '16:30', '19:00'],
  },
  {
    id: 'sabado',
    day: 'Sábado',
    hours: '09:00 – 14:00',
    slots: ['09:00', '10:30', '12:00', '13:00'],
  },
];

const SPECIALTIES: readonly {
  readonly id: string;
  readonly title: string;
  readonly desc: string;
  readonly tag: string;
  readonly icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'colorimetria',
    title: 'Colorimetría Avanzada & Brillo',
    desc: 'Baños de color y fórmulas de alta cosmética que respetan la fibra capilar, aportando luminosidad real sin estropear el cabello.',
    tag: 'Cuidado Capilar',
    icon: Palette,
  },
  {
    id: 'mechas',
    title: 'Mechas de Autor: Balayage & Babylights',
    desc: 'Técnicas personalizadas según tu tono de piel y estilo de vida para un degradado natural, elegante y de mantenimiento sencillo.',
    tag: 'Firma del Salón',
    icon: Sparkles,
  },
  {
    id: 'estetica',
    title: 'Estética Integral & Depilación',
    desc: 'Tratamientos faciales, cuidado corporal y depilación con cera con acabados cuidados en un ambiente tranquilo y cercano.',
    tag: 'Bienestar',
    icon: CheckCircle2,
  },
  {
    id: 'unisex',
    title: 'Peluquería Unisex & Eventos',
    desc: 'Cortes de mujer, caballero y niños, además de recogidos de gala y preparación especial para novias e invitadas en Méntrida.',
    tag: 'Para Todos',
    icon: Scissors,
  },
];

const TRUST_HIGHLIGHTS: readonly {
  readonly title: string;
  readonly quote: string;
  readonly aspect: string;
}[] = [
  {
    title: 'Color que cuida tu cabello',
    quote: 'Clientas destacan que los baños de color y tratamientos dejan el pelo sano, suave y con brillo duradero sin castigarlo.',
    aspect: 'Calidad de producto',
  },
  {
    title: 'Precisión en mechas y depilación',
    quote: 'Los resultados en Balayage, Babylights y servicios de estética sobresalen por su acabado limpio, natural y bien trabajado.',
    aspect: 'Acabados verificados',
  },
  {
    title: 'Trato cercano y familiar',
    quote: 'María Teresa Fernández (Tere) y su equipo convierten cada visita en un momento de confianza, escucha y asesoramiento honesto.',
    aspect: '4,5 ★ · 116 reseñas',
  },
];

const GALLERY_SLOTS: readonly { readonly id: string; readonly label: string }[] = [
  { id: 'slot-1', label: 'Color & Balayage de autor' },
  { id: 'slot-2', label: 'Interior y tocadores del salón' },
  { id: 'slot-3', label: 'Recogidos, novias e invitadas' },
  { id: 'slot-4', label: 'Cabina de estética integral' },
  { id: 'slot-5', label: 'Detalles y cosmética profesional' },
  { id: 'slot-6', label: 'Equipo de Tere en Méntrida' },
];

export default function DespeinadasExperience(): React.JSX.Element {
  const [selectedServiceId, setSelectedServiceId] = useState<string>(SERVICES[0].id);
  const [selectedDayId, setSelectedDayId] = useState<string>(SCHEDULE_OPTIONS[3].id);
  const [selectedSlot, setSelectedSlot] = useState<string>(SCHEDULE_OPTIONS[3].slots[1]);
  const [clientName, setClientName] = useState<string>('');
  const [clientNote, setClientNote] = useState<string>('');

  const selectedService = useMemo(
    () => SERVICES.find((s) => s.id === selectedServiceId) ?? SERVICES[0],
    [selectedServiceId],
  );
  const selectedDay = useMemo(
    () => SCHEDULE_OPTIONS.find((d) => d.id === selectedDayId) ?? SCHEDULE_OPTIONS[0],
    [selectedDayId],
  );

  const handleDayChange = (day: DaySlotOption) => {
    setSelectedDayId(day.id);
    setSelectedSlot(day.slots[0]);
  };

  const whatsappMessage = useMemo(() => {
    const cleanName = clientName.trim() || 'Cliente';
    const cleanNote = clientNote.trim() ? `\nNota: ${clientNote.trim()}` : '';
    return [
      'Hola, quiero solicitar cita / diagnóstico en Despeinadas Estilistas (Méntrida).',
      `Nombre: ${cleanName}`,
      `Servicio: ${selectedService.label}`,
      `Preferencia: ${selectedDay.day} · ${selectedSlot} (${selectedDay.hours})`,
      cleanNote,
    ]
      .filter(Boolean)
      .join('\n');
  }, [clientName, clientNote, selectedDay, selectedService, selectedSlot]);

  const whatsappHref = useMemo(
    () => `https://wa.me/${WHATSAPP_DIGITS}?text=${encodeURIComponent(whatsappMessage)}`,
    [whatsappMessage],
  );

  const directWaHref = `https://wa.me/${WHATSAPP_DIGITS}?text=${encodeURIComponent(
    'Hola, quiero información sobre citas en Despeinadas Estilistas (Méntrida).',
  )}`;

  const scrollToSimulator = () => {
    const el = document.getElementById('simulador-cita');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[#080807] text-[#FFFBF2] selection:bg-[#FFEEC8] selection:text-[#080807]">
      {/* BARRA SUPERIOR EDITORIAL */}
      <header className="sticky top-0 z-40 border-b border-[#2B2A26] bg-[#080807]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#FFEEC8]/40 bg-[#1A1A17] text-[#FFEEC8]">
              <Scissors className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-wide text-[#FFFBF2]">Despeinadas Estilistas</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#BDBAB3]">Méntrida · Toledo</p>
            </div>
          </div>
          <button
            type="button"
            onClick={scrollToSimulator}
            className="inline-flex items-center gap-2 rounded-full bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807] transition hover:bg-[#FFFBF2]"
          >
            Reservar Cita
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <main>
        {/* 1. HERO EDITORIAL + PRUEBA SOCIAL */}
        <section className="relative overflow-hidden border-b border-[#2B2A26] bg-[#080807]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[44rem] -translate-x-1/2 rounded-full bg-[#FFEEC8]/8 blur-3xl"
          />
          <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFEEC8]/35 bg-[#1A1A17] px-3 py-1 text-xs font-semibold text-[#FFEEC8]">
                <Star className="h-3.5 w-3.5 fill-[#FFEEC8] text-[#FFEEC8]" />
                4,5 ★ · 116 reseñas reales
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2B2A26] bg-[#11110F] px-3 py-1 text-xs text-[#BDBAB3]">
                <MapPin className="h-3.5 w-3.5 text-[#FFEEC8]" />
                Av. Félix Arranz, 12–13 · Méntrida
              </span>
            </div>

            <h1 className="mt-6 max-w-3xl text-4xl font-bold tracking-tight text-[#FFFBF2] sm:text-6xl sm:leading-[1.08]">
              Despeinadas Estilistas · Méntrida
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#BDBAB3] sm:text-lg">
              Peluquería unisex, colorimetría de autor y estética integral dirigidas por{' '}
              <span className="text-[#FFFBF2] font-semibold">María Teresa Fernández (Tere)</span>.
              Tu cabello cuidado con productos profesionales, asesoramiento cercano y ahora con solicitud
              de cita digital al instante.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={scrollToSimulator}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#FFEEC8] px-6 text-sm font-bold text-[#080807] transition hover:bg-[#FFFBF2]"
              >
                <Calendar className="h-4 w-4" />
                Reservar Cita / Diagnóstico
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

        {/* 2. SIMULADOR INTERACTIVO DE RESERVA Y DIAGNÓSTICO */}
        <section id="simulador-cita" className="scroll-mt-20 border-b border-[#2B2A26] bg-[#11110F]">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="mb-10 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#FFEEC8]">
                Solicitud Digital Instantánea
              </p>
              <h2 className="mt-2 text-2xl font-bold text-[#FFFBF2] sm:text-4xl">
                Prepara tu cita y diagnóstico en 30 segundos
              </h2>
              <p className="mt-2 text-sm text-[#BDBAB3]">
                Elige el servicio, tu franja preferida dentro del horario real del salón y envía tu solicitud
                pre-cualificada por WhatsApp a nuestra centralita.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-8">
                {/* Paso 1 */}
                <div className="rounded-2xl border border-[#2B2A26] bg-[#1A1A17] p-5 sm:p-6">
                  <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFEEC8] text-[11px] font-bold text-[#080807]">
                      1
                    </span>
                    Elige tu servicio
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {SERVICES.map((svc) => {
                      const active = svc.id === selectedServiceId;
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => setSelectedServiceId(svc.id)}
                          className={`rounded-xl border p-3.5 text-left transition ${
                            active
                              ? 'border-[#FFEEC8] bg-[#080807] text-[#FFFBF2]'
                              : 'border-[#2B2A26] bg-[#11110F] text-[#BDBAB3] hover:border-[#FFEEC8]/35'
                          }`}
                        >
                          <p className={`text-sm font-bold ${active ? 'text-[#FFEEC8]' : 'text-[#FFFBF2]'}`}>
                            {svc.label}
                          </p>
                          <p className="mt-0.5 text-xs text-[#BDBAB3]">{svc.subtitle}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Paso 2 */}
                <div className="rounded-2xl border border-[#2B2A26] bg-[#1A1A17] p-5 sm:p-6">
                  <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFEEC8] text-[11px] font-bold text-[#080807]">
                      2
                    </span>
                    Día y franja horaria
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {SCHEDULE_OPTIONS.map((d) => {
                      const active = d.id === selectedDayId;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => handleDayChange(d)}
                          className={`rounded-xl border px-3 py-2.5 text-left transition ${
                            active
                              ? 'border-[#FFEEC8] bg-[#080807]'
                              : 'border-[#2B2A26] bg-[#11110F] hover:border-[#FFEEC8]/35'
                          }`}
                        >
                          <p className={`text-xs font-bold ${active ? 'text-[#FFEEC8]' : 'text-[#FFFBF2]'}`}>
                            {d.day}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#BDBAB3]">{d.hours}</p>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {selectedDay.slots.map((slot) => {
                      const active = slot === selectedSlot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#080807]'
                              : 'border-[#2B2A26] bg-[#080807] text-[#BDBAB3] hover:text-[#FFFBF2]'
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-[11px] text-[#BDBAB3]">
                    Domingo cerrado · Horario sujeto a confirmación de agenda con Tere.
                  </p>
                </div>

                {/* Paso 3 */}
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
                      <span className="text-[#BDBAB3]">Nota rápida (opcional)</span>
                      <input
                        type="text"
                        value={clientNote}
                        onChange={(e) => setClientNote(e.target.value)}
                        placeholder={selectedService.notePlaceholder}
                        className="w-full rounded-xl border border-[#2B2A26] bg-[#080807] px-3.5 py-2.5 text-sm text-[#FFFBF2] placeholder-[#BDBAB3]/50 focus:border-[#FFEEC8] focus:outline-none"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Resumen pre-cualificado */}
              <aside className="lg:col-span-4">
                <div className="sticky top-24 rounded-2xl border border-[#FFEEC8]/35 bg-[#080807] p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#2B2A26] pb-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">
                      Resumen de tu Cita
                    </span>
                    <span className="rounded-full bg-[#FFEEC8]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FFEEC8]">
                      Pre-cualificada
                    </span>
                  </div>

                  <dl className="space-y-3 text-sm">
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-[#BDBAB3]">Salón</dt>
                      <dd className="font-semibold text-[#FFFBF2]">Despeinadas Estilistas · Méntrida</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-[#BDBAB3]">Servicio</dt>
                      <dd className="font-semibold text-[#FFEEC8]">{selectedService.label}</dd>
                      <dd className="text-xs text-[#BDBAB3]">{selectedService.durationHint}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-[#BDBAB3]">Preferencia horaria</dt>
                      <dd className="font-semibold text-[#FFFBF2]">
                        {selectedDay.day} · {selectedSlot}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-[#BDBAB3]">Cliente</dt>
                      <dd className="text-[#FFFBF2]">{clientName.trim() || 'Por indicar'}</dd>
                    </div>
                    {clientNote.trim() ? (
                      <div>
                        <dt className="text-[11px] uppercase tracking-wide text-[#BDBAB3]">Nota</dt>
                        <dd className="text-xs text-[#BDBAB3]">{clientNote.trim()}</dd>
                      </div>
                    ) : null}
                  </dl>

                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FFEEC8] px-4 text-sm font-bold text-[#080807] transition hover:bg-[#FFFBF2]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Enviar Solicitud por WhatsApp
                  </a>
                  <p className="text-center text-[11px] text-[#BDBAB3]">
                    Centralita EAR OS: <span className="font-mono text-[#FFFBF2]">{CENTRALITA_EAR_OS}</span>
                  </p>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* 3. CARTA DE ESPECIALIDADES (4 BLOQUES BENTO) */}
        <section className="border-b border-[#2B2A26] bg-[#080807]">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="mb-10 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#FFEEC8]">
                Carta de Especialidades
              </p>
              <h2 className="mt-2 text-2xl font-bold text-[#FFFBF2] sm:text-4xl">
                Cuatro pilares pensados para cuidar tu imagen
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {SPECIALTIES.map((sp) => {
                const Icon = sp.icon;
                return (
                  <article
                    key={sp.id}
                    className="rounded-2xl border border-[#2B2A26] bg-[#11110F] p-6 transition hover:border-[#FFEEC8]/35"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#FFEEC8]/30 bg-[#1A1A17] text-[#FFEEC8]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="rounded-full border border-[#2B2A26] bg-[#1A1A17] px-3 py-1 text-[11px] font-semibold text-[#BDBAB3]">
                        {sp.tag}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-[#FFFBF2]">{sp.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#BDBAB3]">{sp.desc}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. MURO DE CONFIANZA (RESEÑAS REALES) */}
        <section className="border-b border-[#2B2A26] bg-[#11110F]">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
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
                <article
                  key={item.title}
                  className="rounded-2xl border border-[#2B2A26] bg-[#1A1A17] p-6"
                >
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

        {/* 5. GALERÍA HD PREPARADA PARA ENTREGA (CLS = 0.000) */}
        <section className="border-b border-[#2B2A26] bg-[#080807]">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="mb-10 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#FFEEC8]">
                Galería del Salón
              </p>
              <h2 className="mt-2 text-2xl font-bold text-[#FFFBF2] sm:text-4xl">
                Espacios listos para vuestra sesión HD
              </h2>
              <p className="mt-2 text-sm text-[#BDBAB3]">
                Retícula editorial optimizada en formato 4:3 para incorporar las fotografías reales del salón
                y de vuestro Instagram sin perder velocidad ni estabilidad visual.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {GALLERY_SLOTS.map((slot) => (
                <div
                  key={slot.id}
                  className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-2xl border border-dashed border-[#2B2A26] bg-[#11110F] p-6 text-center"
                >
                  <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#FFEEC8]/25 bg-[#1A1A17] text-[#FFEEC8]">
                    <Camera className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-semibold text-[#FFFBF2]">{slot.label}</p>
                  <p className="mt-1 text-xs text-[#BDBAB3]">
                    Espacio reservado para sesión fotográfica HD del salón
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* 6. FOOTER & MAPA / RUTA */}
      <footer className="bg-[#11110F]">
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
                Instagram: <span className="text-[#FFFBF2]">despeinadas 78</span>
              </p>
              <p className="text-xs text-[#BDBAB3]">
                Facebook: <span className="text-[#FFFBF2]">Despeinadas tere fernandez</span>
              </p>
            </div>
          </div>

          <div className="mt-10 border-t border-[#2B2A26] pt-6 text-center text-[11px] text-[#BDBAB3]">
            Experiencia digital diseñada por Productora EAR · Canalización de citas vía Centralita ({CENTRALITA_EAR_OS})
          </div>
        </div>
      </footer>
    </div>
  );
}
