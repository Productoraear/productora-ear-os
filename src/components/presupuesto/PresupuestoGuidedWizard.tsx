'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Heart,
  Landmark,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  RESERVA_BLOQUEO_PCT,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
  VAT_RATE,
} from '@/lib/constants/ear-os-ssot';
import { SPAIN_PROVINCES } from '@/lib/constants/spain-regions-and-categories';
import { useCart } from '@/components/checkout/CartContext';

export type WizardProfile = 'particular' | 'empresa' | 'ayuntamiento';

interface PackOption {
  readonly id: string;
  readonly checkoutId: string;
  readonly title: string;
  readonly subtitle: string;
  readonly baseCents: number;
  readonly badge: string;
  readonly includes: readonly string[];
}

interface ExtraOption {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly priceCents: number;
}

export interface PresupuestoGuidedWizardProps {
  readonly initialPerfil?: string | null;
  readonly initialTipo?: string | null;
  readonly initialProvincia?: string | null;
  readonly initialFecha?: string | null;
  readonly initialInvitados?: number | null;
  readonly initialPack?: string | null;
  readonly initialArtista?: string | null;
  readonly seatingPlanHash?: string | null;
}

const DRAFT_STORAGE_KEY = 'ear_presupuesto_wizard_draft_v1';
const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');
const FMT_EUR = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatCents(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  return `${FMT_EUR.format(safe / 100)} €`;
}

const EVENT_TYPES: ReadonlyArray<{
  readonly id: string;
  readonly label: string;
  readonly defaultPerfil: WizardProfile;
}> = Object.freeze([
  { id: 'boda_gala', label: 'Boda completa', defaultPerfil: 'particular' },
  { id: 'serenata_intima', label: 'Mariachis / Serenata', defaultPerfil: 'particular' },
  { id: 'sonido-iluminacion', label: 'Sonido e iluminación', defaultPerfil: 'empresa' },
  { id: 'luces-navidad', label: 'Luces de Navidad', defaultPerfil: 'ayuntamiento' },
  { id: 'artistas', label: 'Artista en directo', defaultPerfil: 'particular' },
  { id: 'corporativo', label: 'Evento corporativo', defaultPerfil: 'empresa' },
  { id: 'b2g_fiestas', label: 'Programación municipal', defaultPerfil: 'ayuntamiento' },
]);

const PACK_OPTIONS: readonly PackOption[] = Object.freeze([
  {
    id: 'solista-directo',
    checkoutId: 'edwin-agudelo',
    title: 'Solista & Voz en Directo',
    subtitle: `${SOLISTA_KM_INCLUIDOS} km incluidos · 60–90 min`,
    baseCents: Math.round(TARIFA_BASE_SOLISTA_EUR * 100),
    badge: 'BASE',
    includes: ['Interpretación profesional en directo', 'Equipo compacto Bose incluido', 'Repertorio pactado por escrito'],
  },
  {
    id: 'sonido-microfonia',
    checkoutId: 'servicio-pack-sonido-microfonia',
    title: 'Sonido & Microfonía Pro',
    subtitle: 'Montaje, prueba y control · hasta 6 h',
    baseCents: Math.round((TARIFA_BASE_SOLISTA_EUR + DEPOSITO_STRIPE_EUR) * 100),
    badge: 'TÉCNICA',
    includes: ['Cobertura calibrada al aforo', 'Mesa digital y microfonía inalámbrica', 'Soporte técnico presencial'],
  },
  {
    id: 'musica-dj-pack',
    checkoutId: 'servicio-pack-musica-dj-pack',
    title: 'Música en Directo + DJ',
    subtitle: 'Evento completo · hasta 8 h',
    baseCents: Math.round((TARIFA_BASE_SOLISTA_EUR + 400) * 100),
    badge: 'MÁS ELEGIDO',
    includes: ['Directo + sesión DJ coordinada', 'Iluminación LED de pista', 'Escaleta musical cerrada'],
  },
  {
    id: 'tecnica-integral',
    checkoutId: 'servicio-pack-tecnica-integral',
    title: 'Producción Técnica Integral',
    subtitle: 'Llave en mano desde montaje hasta cierre',
    baseCents: Math.round((TARIFA_ESTANDAR_SOLISTA_EUR + TARIFA_BASE_SOLISTA_EUR * 2 + 200) * 100),
    badge: 'INTEGRAL',
    includes: ['Director técnico en sitio', 'Cobertura multizona (cóctel + pista)', 'Coordinación unificada de proveedores'],
  },
]);

const EXTRA_OPTIONS: readonly ExtraOption[] = Object.freeze([
  {
    id: 'extra-iluminacion',
    title: 'Iluminación arquitectónica cálida',
    description: 'Bañadores LED perimetrales para jardín, salón o escenario.',
    priceCents: 28_000,
  },
  {
    id: 'extra-microfonia',
    title: 'Doble microfonía inalámbrica extra',
    description: 'Ideal para ceremonias civiles, discursos y presentaciones.',
    priceCents: 12_000,
  },
  {
    id: 'extra-ampliacion-hora',
    title: 'Ampliación de jornada (+2 horas)',
    description: 'Extiende la cobertura técnica y musical de cierre.',
    priceCents: 18_000,
  },
]);

const STEP_LABELS = [
  '1. Tipo y perfil',
  '2. Fecha y lugar',
  '3. Pack y extras',
  '4. Resumen y fianza',
] as const;

function normalizePerfil(raw: string | null | undefined, tipo: string): WizardProfile {
  const v = (raw ?? '').toLowerCase();
  if (v.includes('ayunt') || v.includes('b2g') || tipo === 'b2g_fiestas') return 'ayuntamiento';
  if (v.includes('empres') || v.includes('corp') || tipo === 'corporativo') return 'empresa';
  return 'particular';
}

function defaultFutureDate(): string {
  const d = new Date(Date.now() + 30 * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function PresupuestoGuidedWizard({
  initialPerfil,
  initialTipo,
  initialProvincia,
  initialFecha,
  initialInvitados,
  initialPack,
  initialArtista,
  seatingPlanHash,
}: PresupuestoGuidedWizardProps): React.JSX.Element {
  const { addItem, setIsOpen: setCartOpen } = useCart();

  const resolvedInitialTipo = useMemo(() => {
    if (initialTipo && EVENT_TYPES.some((t) => t.id === initialTipo)) return initialTipo;
    if (initialArtista) return 'serenata_intima';
    return 'boda_gala';
  }, [initialTipo, initialArtista]);

  const resolvedInitialPack = useMemo(() => {
    if (initialPack && PACK_OPTIONS.some((p) => p.id === initialPack)) return initialPack;
    if (initialArtista) return 'solista-directo';
    if (resolvedInitialTipo === 'sonido-iluminacion' || resolvedInitialTipo === 'corporativo') {
      return 'sonido-microfonia';
    }
    return 'musica-dj-pack';
  }, [initialPack, initialArtista, resolvedInitialTipo]);

  const hasPreselectedContext = Boolean(initialProvincia || initialFecha || initialTipo || initialPerfil || initialArtista);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(hasPreselectedContext ? 3 : 1);
  const [perfil, setPerfil] = useState<WizardProfile>(normalizePerfil(initialPerfil, resolvedInitialTipo));
  const [tipo, setTipo] = useState<string>(resolvedInitialTipo);
  const [provincia, setProvincia] = useState<string>(initialProvincia?.trim() || 'Madrid');
  const [municipio, setMunicipio] = useState<string>('');
  const [fecha, setFecha] = useState<string>(initialFecha && /^\d{4}-\d{2}-\d{2}$/.test(initialFecha) ? initialFecha : defaultFutureDate());
  const [invitados, setInvitados] = useState<number>(
    initialInvitados && initialInvitados >= 10 && initialInvitados <= 2000 ? Math.round(initialInvitados) : 120,
  );
  const [selectedPackId, setSelectedPackId] = useState<string>(resolvedInitialPack);
  const [selectedExtras, setSelectedExtras] = useState<string[]>([]);

  const [clientName, setClientName] = useState<string>('');
  const [clientEmail, setClientEmail] = useState<string>('');
  const [clientPhone, setClientPhone] = useState<string>('');

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [addedToCart, setAddedToCart] = useState<boolean>(false);

  // Restore saved draft when returning from /login
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as Partial<{
        perfil: WizardProfile;
        tipo: string;
        provincia: string;
        municipio: string;
        fecha: string;
        invitados: number;
        selectedPackId: string;
        selectedExtras: string[];
        clientName: string;
        clientEmail: string;
        clientPhone: string;
        step: 1 | 2 | 3 | 4;
      }>;
      if (draft.perfil && !initialPerfil) setPerfil(draft.perfil);
      if (draft.tipo && !initialTipo) setTipo(draft.tipo);
      if (draft.provincia && !initialProvincia) setProvincia(draft.provincia);
      if (draft.municipio) setMunicipio(draft.municipio);
      if (draft.fecha && !initialFecha) setFecha(draft.fecha);
      if (typeof draft.invitados === 'number' && !initialInvitados) setInvitados(draft.invitados);
      if (draft.selectedPackId && !initialPack) setSelectedPackId(draft.selectedPackId);
      if (Array.isArray(draft.selectedExtras)) setSelectedExtras(draft.selectedExtras);
      if (draft.clientName) setClientName(draft.clientName);
      if (draft.clientEmail) setClientEmail(draft.clientEmail);
      if (draft.clientPhone) setClientPhone(draft.clientPhone);
      if (draft.step === 4) setStep(4);
    } catch {
      // Ignore corrupt sessionStorage draft
    }
  }, [initialFecha, initialInvitados, initialPack, initialPerfil, initialProvincia, initialTipo]);

  // Check session when entering Step 4 (Login-to-Book)
  useEffect(() => {
    if (step !== 4) return;
    let active = true;
    fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
      signal: AbortSignal.timeout(8000),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean } | null) => {
        if (!active) return;
        setIsAuthenticated(Boolean(data?.authenticated));
        setAuthChecked(true);
      })
      .catch(() => {
        if (!active) return;
        setIsAuthenticated(false);
        setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, [step]);

  const selectedPack = PACK_OPTIONS.find((p) => p.id === selectedPackId) ?? PACK_OPTIONS[0];
  const extrasTotalCents = useMemo(
    () =>
      EXTRA_OPTIONS.filter((e) => selectedExtras.includes(e.id)).reduce(
        (acc, e) => acc + e.priceCents,
        0,
      ),
    [selectedExtras],
  );
  const subtotalCents = selectedPack.baseCents + extrasTotalCents;
  const vatCents = Math.round(subtotalCents * VAT_RATE);
  const totalCents = subtotalCents + vatCents;
  const depositCents = Math.round(Math.max(DEPOSITO_STRIPE_EUR * 100, Math.min(subtotalCents, Math.round(subtotalCents * RESERVA_BLOQUEO_PCT))));
  const remainingCents = Math.max(0, totalCents - depositCents);

  const toggleExtra = (id: string) => {
    setSelectedExtras((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const persistDraft = (targetStep: 1 | 2 | 3 | 4 = step) => {
    try {
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          perfil,
          tipo,
          provincia,
          municipio,
          fecha,
          invitados,
          selectedPackId,
          selectedExtras,
          clientName,
          clientEmail,
          clientPhone,
          step: targetStep,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleAddPackToCart = () => {
    addItem({
      id: selectedPack.checkoutId,
      name: `${selectedPack.title} (${provincia})`,
      category: 'SONIDO',
      providerName: 'Productora EAR',
      unitPriceEur: selectedPack.baseCents / 100,
      priceEur: selectedPack.baseCents / 100,
      priceCents: selectedPack.baseCents,
      description: `${fecha} · ${invitados} invitados`,
      badge: selectedPack.badge,
      availabilityStatus: 'CONFIRMED',
    });
    setAddedToCart(true);
    setCartOpen(true);
    window.setTimeout(() => setAddedToCart(false), 2500);
  };

  const handleServerCheckout = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);

    if (!isAuthenticated) {
      persistDraft(4);
      window.location.href = `/login?from=${encodeURIComponent('/presupuesto')}`;
      return;
    }

    if (clientName.trim().length < 2 || !clientEmail.includes('@') || clientPhone.trim().length < 9) {
      setSubmitError('Completa nombre, correo electrónico y teléfono de contacto válidos.');
      return;
    }

    setSubmitting(true);
    try {
      const confirmedItems = [
        {
          id: selectedPack.checkoutId,
          name: selectedPack.title,
          category: 'SONIDO',
          providerId: 'ear-core',
          providerName: 'Productora EAR',
          unitPriceEur: selectedPack.baseCents / 100,
          quantity: 1,
        },
        ...EXTRA_OPTIONS.filter((ex) => selectedExtras.includes(ex.id)).map((ex) => ({
          id: `servicio-pack-${ex.id}`,
          name: ex.title,
          category: 'SONIDO',
          providerId: 'ear-core',
          providerName: 'Productora EAR',
          unitPriceEur: ex.priceCents / 100,
          quantity: 1,
        })),
      ];

      const res = await fetch('/api/checkout/mixed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          confirmedItems,
          pendingItems: [],
          eventDate: fecha,
          eventLocation: municipio.trim() ? `${municipio.trim()}, ${provincia}` : provincia,
          guests: invitados,
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim(),
          clientPhone: clientPhone.trim(),
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        stripeCheckoutUrl?: string | null;
        error?: string;
        message?: string;
      };

      if (!res.ok || !data.stripeCheckoutUrl) {
        setSubmitError(
          data.message ||
            data.error ||
            'No pudimos abrir la pasarela de pago en este momento. Puedes confirmar al instante por WhatsApp.',
        );
        return;
      }

      try {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore
      }
      window.location.assign(data.stripeCheckoutUrl);
    } catch {
      setSubmitError('Tiempo de espera agotado al conectar con la pasarela segura. Inténtalo de nuevo o escríbenos por WhatsApp.');
    } finally {
      setSubmitting(false);
    }
  };

  const waHref = `https://wa.me/${WA_DIGITS}?text=${encodeURIComponent(
    `Hola Productora EAR, quiero confirmar mi presupuesto:\n• Perfil: ${perfil}\n• Evento: ${tipo}\n• Pack: ${selectedPack.title} (${formatCents(selectedPack.baseCents)})\n• Extras: ${selectedExtras.length}\n• Lugar: ${municipio ? `${municipio}, ` : ''}${provincia}\n• Fecha: ${fecha}\n• Invitados: ${invitados}\n• Total estimado (IVA incl.): ${formatCents(totalCents)}${seatingPlanHash ? `\n• Plano mesas: ${seatingPlanHash}` : ''}`,
  )}`;

  const progressPct = (step / 4) * 100;

  return (
    <div
      data-presupuesto-wizard="true"
      className="rounded-[2px] border border-black/12 bg-[#FFFFFF] shadow-sm overflow-hidden"
    >
      {/* Barra de progreso en 4 pasos */}
      <div className="border-b border-black/10 bg-[#F9F9F9] px-5 py-4 sm:px-8 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="spector-mono text-[11px] uppercase tracking-[0.1em] text-[#E5412D]">
            Asistente guiado · Paso {step} de 4
          </span>
          <span className="spector-mono text-[11px] text-[#050609]/65">
            {step < 4 ? 'Sin registro · cálculo inmediato' : 'Último paso · fianza deducible'}
          </span>
        </div>

        <div className="h-1 w-full bg-black/10 overflow-hidden">
          <div
            className="h-full bg-[#E5412D] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          {STEP_LABELS.map((label, idx) => {
            const num = (idx + 1) as 1 | 2 | 3 | 4;
            const active = step === num;
            const done = step > num;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(num)}
                className={`spector-mono flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-left text-[10px] uppercase tracking-[0.05em] transition-colors cursor-pointer ${
                  active
                    ? 'border-[#E5412D] bg-[#050609] text-[#FFFFFF]'
                    : done
                      ? 'border-black/15 bg-[#FFFFFF] text-[#050609]'
                      : 'border-black/8 bg-transparent text-[#050609]/55 hover:border-black/25'
                }`}
              >
                {done && <Check className="h-3 w-3 text-[#E5412D] shrink-0" aria-hidden="true" />}
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Contenido de cada paso */}
      <div className="p-5 sm:p-8 space-y-6">
        {step === 1 && (
          <div data-wizard-step="1" className="space-y-6">
            <div className="space-y-1">
              <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[#050609]">
                ¿Qué tipo de evento estás organizando?
              </h2>
              <p className="text-sm text-[#050609]/70">
                Elige tu perfil y la ocasión para mostrarte tarifas cerradas exactas.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'particular' as const, label: 'Particular', desc: 'Bodas, serenatas y celebraciones privadas', icon: Heart },
                { id: 'empresa' as const, label: 'Empresa', desc: 'Galas, congresos y eventos corporativos', icon: Building2 },
                { id: 'ayuntamiento' as const, label: 'Ayuntamiento', desc: 'Fiestas, cultura y alumbrado público', icon: Landmark },
              ].map((item) => {
                const Icon = item.icon;
                const active = perfil === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPerfil(item.id)}
                    className={`flex flex-col items-start gap-2 rounded-[2px] border p-4 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#E5412D] bg-[#050609] text-[#FFFFFF]'
                        : 'border-black/12 bg-[#F9F9F9] text-[#050609] hover:border-[#E5412D]'
                    }`}
                  >
                    <Icon className={`h-5 w-5 ${active ? 'text-[#FFEEC8]' : 'text-[#E5412D]'}`} aria-hidden="true" />
                    <span className="text-sm font-semibold">{item.label}</span>
                    <span className={`text-xs ${active ? 'text-white/75' : 'text-[#050609]/65'}`}>{item.desc}</span>
                  </button>
                );
              })}
            </div>

            {perfil === 'ayuntamiento' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#050609]/20 bg-[#F9F9F9] p-4">
                <p className="text-xs text-[#050609]/80">
                  Para contratación pública directa (contrato menor &lt; 14.250 € y facturación electrónica) tienes el portal dedicado.
                </p>
                <Link
                  href={`/b2g?provincia=${encodeURIComponent(provincia)}&fecha=${encodeURIComponent(fecha)}`}
                  className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] bg-[#050609] px-3.5 py-2 text-[11px] uppercase tracking-[0.06em] text-white hover:bg-[#E5412D]"
                >
                  <span>Ir a Instituciones · B2G</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            )}

            <div className="space-y-2.5">
              <p className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#050609]/65">
                Selecciona ocasión principal
              </p>
              <div className="flex flex-wrap gap-2">
                {EVENT_TYPES.map((t) => {
                  const active = tipo === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTipo(t.id);
                        setPerfil(t.defaultPerfil);
                      }}
                      className={`rounded-[2px] border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[#E5412D] bg-[#E5412D] text-white'
                          : 'border-black/15 bg-[#FFFFFF] text-[#050609] hover:border-[#E5412D]'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div data-wizard-step="2" className="space-y-6">
            <div className="space-y-1">
              <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[#050609]">
                ¿Dónde y cuándo celebras?
              </h2>
              <p className="text-sm text-[#050609]/70">
                Cobertura real en las 52 provincias con {SOLISTA_KM_INCLUIDOS} km incluidos desde el hub central.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5">
                <span className="spector-mono flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] text-[#050609]/70">
                  <MapPin className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
                  Provincia
                </span>
                <select
                  value={provincia}
                  onChange={(e) => setProvincia(e.target.value)}
                  className="w-full min-h-[44px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 text-sm text-[#050609] focus:border-[#E5412D] focus:outline-none"
                >
                  {SPAIN_PROVINCES.map((p) => (
                    <option key={p.code} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#050609]/70">
                  Municipio o finca (opcional)
                </span>
                <input
                  type="text"
                  value={municipio}
                  onChange={(e) => setMunicipio(e.target.value)}
                  placeholder="Ej. Pozuelo, Toledo centro, Getxo..."
                  className="w-full min-h-[44px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 text-sm text-[#050609] placeholder:text-[#050609]/40 focus:border-[#E5412D] focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="spector-mono flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] text-[#050609]/70">
                  <Calendar className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
                  Fecha aproximada
                </span>
                <input
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="w-full min-h-[44px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 text-sm text-[#050609] focus:border-[#E5412D] focus:outline-none"
                />
              </label>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="spector-mono flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] text-[#050609]/70">
                    <Users className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
                    Invitados estimados
                  </span>
                  <span className="spector-mono text-sm font-semibold text-[#050609] tabular-nums">
                    {invitados}
                  </span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={500}
                  step={10}
                  value={invitados}
                  onChange={(e) => setInvitados(Number(e.target.value))}
                  aria-label="Número estimado de invitados"
                  className="w-full accent-[#E5412D] cursor-pointer mt-2"
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div data-wizard-step="3" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[#050609]">
                  Elige tu pack cerrado y extras
                </h2>
                <p className="text-sm text-[#050609]/70">
                  {provincia} · {fecha} · {invitados} invitados. Sin sorpresas en el precio base.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddPackToCart}
                className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-3 py-2 text-[11px] uppercase tracking-[0.06em] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D] cursor-pointer"
              >
                {addedToCart ? <Check className="h-3.5 w-3.5 text-[#E5412D]" /> : <ShoppingBag className="h-3.5 w-3.5 text-[#E5412D]" />}
                <span>{addedToCart ? 'Añadido al carrito' : 'Añadir al carrito'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {PACK_OPTIONS.map((pack) => {
                const active = selectedPackId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => setSelectedPackId(pack.id)}
                    className={`flex h-full flex-col justify-between rounded-[2px] border p-4 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#E5412D] bg-[#050609] text-[#FFFFFF]'
                        : 'border-black/12 bg-[#FFFFFF] text-[#050609] hover:border-[#E5412D]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`spector-mono rounded-[2px] px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] ${
                            active ? 'bg-[#E5412D] text-white' : 'bg-[#F9F9F9] text-[#050609]/70 border border-black/10'
                          }`}
                        >
                          {pack.badge}
                        </span>
                        {active && <CheckCircle2 className="h-4 w-4 text-[#FFEEC8]" aria-hidden="true" />}
                      </div>
                      <div>
                        <h3 className="text-base font-semibold">{pack.title}</h3>
                        <p className={`text-xs mt-0.5 ${active ? 'text-white/70' : 'text-[#050609]/65'}`}>{pack.subtitle}</p>
                      </div>
                      <p className="spector-mono text-2xl font-semibold tabular-nums">
                        {formatCents(pack.baseCents)}
                      </p>
                      <ul className="space-y-1.5 text-xs">
                        {pack.includes.map((inc) => (
                          <li key={inc} className={`flex items-start gap-1.5 ${active ? 'text-white/80' : 'text-[#050609]/75'}`}>
                            <Check className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${active ? 'text-[#FFEEC8]' : 'text-[#E5412D]'}`} aria-hidden="true" />
                            <span>{inc}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-3 pt-2 border-t border-black/10">
              <p className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#050609]/65">
                Extras opcionales (precio fijo)
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {EXTRA_OPTIONS.map((ex) => {
                  const checked = selectedExtras.includes(ex.id);
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => toggleExtra(ex.id)}
                      className={`flex items-start justify-between gap-3 rounded-[2px] border p-4 text-left transition-colors cursor-pointer ${
                        checked
                          ? 'border-[#E5412D] bg-[#E5412D]/6 text-[#050609]'
                          : 'border-black/12 bg-[#F9F9F9] text-[#050609] hover:border-black/30'
                      }`}
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-semibold">{ex.title}</p>
                        <p className="text-[11px] text-[#050609]/65">{ex.description}</p>
                      </div>
                      <span className="spector-mono shrink-0 text-xs font-semibold text-[#E5412D] tabular-nums">
                        +{formatCents(ex.priceCents)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <form data-wizard-step="4" onSubmit={(e) => void handleServerCheckout(e)} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-1">
                <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[#050609]">
                  Resumen y bloqueo de fecha ({DEPOSITO_STRIPE_EUR} €)
                </h2>
                <p className="text-sm text-[#050609]/70">
                  La fianza se descuenta íntegramente del total del evento. Pago seguro mediante redirección cifrada al banco.
                </p>
              </div>

              {authChecked && !isAuthenticated && (
                <div className="rounded-[2px] border border-[#E5412D]/40 bg-[#F9F9F9] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs text-[#050609]/80">
                    <Lock className="h-4 w-4 shrink-0 text-[#E5412D] mt-0.5" aria-hidden="true" />
                    <span>
                      Para bloquear tu fecha y guardar el expediente necesitas iniciar sesión. Conservamos toda tu configuración al volver.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      persistDraft(4);
                      window.location.href = `/login?from=${encodeURIComponent('/presupuesto')}`;
                    }}
                    className="spector-mono rounded-[2px] bg-[#050609] px-4 py-2 text-[11px] uppercase tracking-[0.06em] text-white hover:bg-[#E5412D] cursor-pointer"
                  >
                    Iniciar sesión para reservar
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 sm:col-span-2">
                  <span className="spector-mono text-[10px] uppercase tracking-[0.08em] text-[#050609]/65">
                    Nombre completo
                  </span>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Tu nombre y apellidos"
                    className="w-full min-h-[42px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 text-sm focus:border-[#E5412D] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="spector-mono text-[10px] uppercase tracking-[0.08em] text-[#050609]/65">
                    Correo electrónico
                  </span>
                  <input
                    type="email"
                    required
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="w-full min-h-[42px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 text-sm focus:border-[#E5412D] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="spector-mono text-[10px] uppercase tracking-[0.08em] text-[#050609]/65">
                    Teléfono / WhatsApp
                  </span>
                  <input
                    type="tel"
                    required
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="+34 600 000 000"
                    className="w-full min-h-[42px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 text-sm focus:border-[#E5412D] focus:outline-none"
                  />
                </label>
              </div>

              {submitError && (
                <div className="rounded-[2px] border border-[#E5412D] bg-[#E5412D]/8 px-4 py-3 text-xs text-[#050609]">
                  {submitError}
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="spector-mono inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Abriendo pasarela segura...</span>
                    </>
                  ) : isAuthenticated ? (
                    <>
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Reservar fecha ({formatCents(depositCents)})</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>Entrar y reservar fecha</span>
                    </>
                  )}
                </button>

                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="spector-mono inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-5 py-3 text-xs font-medium uppercase tracking-[0.06em] text-[#050609] hover:border-[#050609]"
                >
                  <MessageCircle className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                  <span>WhatsApp directo</span>
                </a>
              </div>
            </div>

            <aside className="lg:col-span-5 rounded-[2px] border border-black/12 bg-[#F9F9F9] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-black/10 pb-3">
                <span className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#E5412D]">
                  Desglose cerrado
                </span>
                <span className="spector-mono text-[11px] text-[#050609]/65">{fecha}</span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#050609]/80">{selectedPack.title}</span>
                  <span className="spector-mono font-medium tabular-nums">{formatCents(selectedPack.baseCents)}</span>
                </div>
                {EXTRA_OPTIONS.filter((ex) => selectedExtras.includes(ex.id)).map((ex) => (
                  <div key={ex.id} className="flex justify-between gap-2">
                    <span className="text-[#050609]/70">{ex.title}</span>
                    <span className="spector-mono tabular-nums">{formatCents(ex.priceCents)}</span>
                  </div>
                ))}
                <div className="flex justify-between gap-2 border-t border-black/10 pt-2 text-[#050609]/70">
                  <span>IVA (21 %)</span>
                  <span className="spector-mono tabular-nums">{formatCents(vatCents)}</span>
                </div>
                <div className="flex justify-between gap-2 border-t border-black/10 pt-2 text-sm font-semibold text-[#050609]">
                  <span>Total evento</span>
                  <span className="spector-mono tabular-nums">{formatCents(totalCents)}</span>
                </div>
              </div>

              <div className="rounded-[2px] border border-[#E5412D]/30 bg-[#FFFFFF] p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold text-[#E5412D]">
                  <span>Fianza de bloqueo hoy</span>
                  <span className="spector-mono tabular-nums">{formatCents(depositCents)}</span>
                </div>
                <div className="flex justify-between text-[#050609]/70">
                  <span>Resto deducible antes del evento</span>
                  <span className="spector-mono tabular-nums">{formatCents(remainingCents)}</span>
                </div>
              </div>

              <p className="flex items-start gap-2 text-[11px] text-[#050609]/65">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#E5412D] mt-0.5" aria-hidden="true" />
                <span>
                  {provincia} · {invitados} invitados. Atención humana garantizada en el {CENTRALITA_EAR_OS}.
                </span>
              </p>
            </aside>
          </form>
        )}

        {/* Navegación inferior */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))}
            className="spector-mono inline-flex min-h-[42px] items-center gap-1.5 rounded-[2px] border border-black/15 px-4 py-2 text-xs uppercase tracking-[0.06em] text-[#050609] disabled:opacity-35 hover:border-[#050609] cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Anterior</span>
          </button>

          <div className="spector-mono text-xs text-[#050609]/75 tabular-nums">
            Estimado actual: <strong className="text-[#050609]">{formatCents(totalCents)}</strong>
          </div>

          {step < 4 && (
            <button
              type="button"
              onClick={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : 4))}
              className="spector-mono inline-flex min-h-[42px] items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-5 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] cursor-pointer"
            >
              <span>Siguiente paso</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
