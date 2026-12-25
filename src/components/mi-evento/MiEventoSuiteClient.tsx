'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bus,
  Calendar,
  CheckCircle2,
  ClipboardPaste,
  Coins,
  Copy,
  Download,
  ExternalLink,
  Layers,
  MessageCircle,
  Plus,
  QrCode,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  addFavoriteWithTierRule,
  buildAdaptiveChecklist,
  parseGuestsClipboardImport,
  type ComparatorFavoriteItem,
  type EventGuestRow,
  type EventSuiteMode,
  type MiEventoStatePayload,
  type RsvpMenuChoice,
} from '@/lib/mi-evento/mi-evento-shared';
import { DIETARY_INFO, DIETARY_TAGS, type DietaryTag } from '@/lib/seating/seating-plan';
import { buildPlacspFourBlocks } from '@/lib/b2g/placsp-dossier-shared';

const LOCAL_STORAGE_KEY = 'ear:mi-evento:v1';

interface MiEventoSuiteClientProps {
  readonly initialState: MiEventoStatePayload;
}

const DEFAULT_SAMPLE_CANDIDATES: ReadonlyArray<ComparatorFavoriteItem> = [
  {
    slug: 'restaurante-ezkertza-berria',
    name: 'Restaurante Ezkertza Berria',
    category: 'Finca y Restaurante',
    tier: 'SOVEREIGN_FOUNDER',
    province: 'Bizkaia',
    priceLabel: 'Menús 145–165 €',
    verified2025: true,
  },
  {
    slug: 'edwin-agudelo',
    name: 'Edwin Agudelo (Solista / Gala)',
    category: 'Música en directo',
    tier: 'SOVEREIGN_FOUNDER',
    province: 'Madrid',
    priceLabel: 'Desde 350,00 €',
    verified2025: true,
  },
  {
    slug: 'finca-las-tinajas-toledo',
    name: 'Finca Las Tinajas (Directorio)',
    category: 'Fincas y Espacios',
    tier: 'DIRECTORY_UNCLAIMED',
    province: 'Toledo',
    priceLabel: 'A consultar',
    verified2025: false,
  },
];

export function MiEventoSuiteClient({
  initialState,
}: MiEventoSuiteClientProps): React.JSX.Element {
  const [state, setState] = useState<MiEventoStatePayload>(initialState);
  const [activeTab, setActiveTab] = useState<
    'checklist' | 'comparador' | 'invitados' | 'carrito' | 'album'
  >('checklist');
  const [syncStatus, setSyncStatus] = useState<'local' | 'syncing' | 'synced'>('local');
  const [banner, setBanner] = useState<string | null>(null);

  // Guest form + Excel clipboard
  const [clipboardText, setClipboardText] = useState('');
  const [newGuestName, setNewGuestName] = useState('');
  const [newGuestGroup, setNewGuestGroup] = useState('Familia');
  const [newGuestMenu, setNewGuestMenu] = useState<RsvpMenuChoice>('Carne');
  const [newGuestAllergens, setNewGuestAllergens] = useState<DietaryTag[]>([]);
  const [newGuestBus, setNewGuestBus] = useState(false);

  // Modo Ayuntamiento B2G: DIR3, Concejalía, importe base y 4 bloques PLACSP
  const [b2gDir3Code, setB2gDir3Code] = useState('L01280796');
  const [b2gConcejalia, setB2gConcejalia] = useState('Concejalía de Cultura y Festejos');
  const [b2gBaseEur, setB2gBaseEur] = useState(11500);
  const [b2gCpvCode, setB2gCpvCode] = useState('92312100-2');

  // Modo Empresa B2B: Briefing Corporativo Ágil (DCPRO + EVEN + MICE)
  const [b2bActType, setB2bActType] = useState<
    | 'Conferencia / Rueda de prensa'
    | 'Convención / Feria'
    | 'Cena de gala'
    | 'Evento exterior / Festival'
  >('Conferencia / Rueda de prensa');
  const [b2bCif, setB2bCif] = useState('');
  const [b2bPurchaseOrder, setB2bPurchaseOrder] = useState('');
  const [b2bEscaleta, setB2bEscaleta] = useState(
    '09:00 Pruebas microfonía · 10:00 Apertura · 13:30 Cierre y desmontaje',
  );
  const [b2bRiderAv, setB2bRiderAv] = useState(
    'PA lineal adaptada a aforo + 4 micros inalámbricos + pantalla LED + técnico en sala',
  );

  // Budget expense quick-entry (/api/budget/expenses)
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmountEur, setExpenseAmountEur] = useState('');

  // BuyBox Cart quick demo line if empty
  const [addingFavoriteTier, setAddingFavoriteTier] = useState<ComparatorFavoriteItem['tier']>('CLAIMED_PRO');
  const [addingFavoriteName, setAddingFavoriteName] = useState('');

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MiEventoStatePayload>;
        if (parsed.eventToken) {
          setState((prev) => ({
            ...prev,
            ...parsed,
            shareUrls: prev.shareUrls,
            budgetSummary: prev.budgetSummary,
          }));
        }
      } else {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initialState));
      }
    } catch {
      // storage blocked
    }
  }, [initialState]);

  const persistState = useCallback(
    async (nextState: MiEventoStatePayload, msg?: string) => {
      setState(nextState);
      try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextState));
      } catch {
        // noop
      }
      setSyncStatus('syncing');
      try {
        const res = await fetch('/api/mi-evento/state', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            eventToken: nextState.eventToken,
            mode: nextState.mode,
            title: nextState.title,
            eventDate: nextState.eventDate,
            province: nextState.province,
            venueProviderSlug: nextState.venueProviderSlug,
            seatingPlanHash: nextState.seatingPlanHash,
            checklist: nextState.checklist,
            favoritesComparator: nextState.favoritesComparator,
            guests: nextState.guests,
            buyBoxCart: nextState.buyBoxCart,
          }),
          signal: AbortSignal.timeout(8000),
        });
        const json = (await res.json()) as { ok: boolean; state?: MiEventoStatePayload };
        if (res.ok && json.ok && json.state) {
          setState(json.state);
          try {
            window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(json.state));
          } catch {
            // noop
          }
          setSyncStatus('synced');
          if (msg) setBanner(msg);
        } else {
          setSyncStatus('local');
        }
      } catch {
        setSyncStatus('local');
      }
    },
    [],
  );

  function handleModeSwitch(mode: EventSuiteMode): void {
    const baseChecklist = buildAdaptiveChecklist(mode);
    void persistState(
      { ...state, mode, checklist: baseChecklist },
      `Checklist adaptado a ${mode === 'BODA' ? 'Boda' : mode === 'EMPRESA_B2B' ? 'Empresa B2B' : 'Ayuntamiento B2G (Art. 118 LCSP)'}.`,
    );
  }

  function handleAddFavorite(candidate: ComparatorFavoriteItem): void {
    const res = addFavoriteWithTierRule(state.favoritesComparator, candidate);
    if (!res.ok) {
      setBanner(res.reason || 'Máximo 3 favoritos en comparador privado.');
      return;
    }
    void persistState(
      { ...state, favoritesComparator: res.next },
      `${candidate.name} añadido al comparador privado (${res.next.length}/3).`,
    );
  }

  function handleAddSingleGuest(e: React.FormEvent): void {
    e.preventDefault();
    if (newGuestName.trim().length < 2) return;
    const guest: EventGuestRow = {
      id: `gst_${Date.now().toString(36)}`,
      fullName: newGuestName.trim(),
      group: newGuestGroup.trim() || 'General',
      rsvpStatus: 'PENDIENTE',
      menuChoice: newGuestMenu,
      allergens: newGuestAllergens,
      needsBus: newGuestBus,
    };
    setNewGuestName('');
    setNewGuestAllergens([]);
    setNewGuestBus(false);
    void persistState(
      { ...state, guests: [guest, ...state.guests] },
      `${guest.fullName} añadido al listado de invitados.`,
    );
  }

  function handleClipboardImport(): void {
    if (!clipboardText.trim()) return;
    const parsed = parseGuestsClipboardImport(clipboardText);
    if (parsed.length === 0) return;
    setClipboardText('');
    void persistState(
      { ...state, guests: [...parsed, ...state.guests] },
      `Importados ${parsed.length} invitados desde Excel / portapapeles y sincronizados con Finca/Catering.`,
    );
  }

  async function handlePromoteFallback(lineId: string): Promise<void> {
    try {
      const res = await fetch('/api/mi-evento/buybox-fallback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ eventToken: state.eventToken, lineId }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as {
        ok: boolean;
        promotedName?: string;
        state?: MiEventoStatePayload;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.state) {
        setBanner(json.error || 'No se pudo activar la sustitución.');
        return;
      }
      setState(json.state);
      setBanner(`Sustitución automática activada: ${json.promotedName} asume el servicio.`);
    } catch {
      setBanner('Error de red al ejecutar BuyBox Fallback.');
    }
  }

  const confirmedCount = state.guests.filter((g) => g.rsvpStatus === 'CONFIRMADO').length;
  const busSeatsCount = state.guests.filter((g) => g.needsBus).length;
  const allergenCount = state.guests.filter((g) => g.allergens.length > 0).length;

  return (
    <div className="space-y-8">
      {/* Cabecera onboarding sin registro + estado sincronización */}
      <section className="rounded-[2px] border border-white/15 bg-[#0d0d0b] p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFEEC8]/15 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#FFEEC8]">
                Onboarding instantáneo sin registro
              </span>
              <span className="rounded-[2px] border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-[10px] text-[#BDBAB3]">
                Estado: {syncStatus === 'synced' ? 'Sincronizado en PostgreSQL' : syncStatus === 'syncing' ? 'Sincronizando...' : 'Guardado en este dispositivo'}
              </span>
            </div>
            <h2 className="font-serif text-2xl text-[#FFFBF2] md:text-3xl">{state.title}</h2>
            <p className="font-mono text-xs text-[#BDBAB3]">
              Web pública de invitados:{' '}
              <Link href={`/evento/${encodeURIComponent(state.eventSlug)}`} className="text-[#FFEEC8] underline">
                /evento/{state.eventSlug}
              </Link>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(['BODA', 'EMPRESA_B2B', 'AYUNTAMIENTO_B2G'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleModeSwitch(m)}
                className={`rounded-[2px] border px-3 py-2 font-mono text-[11px] uppercase transition-colors ${
                  state.mode === m
                    ? 'border-[#FFEEC8] bg-[#FFEEC8] font-bold text-[#080807]'
                    : 'border-white/15 bg-[#080807] text-[#BDBAB3] hover:border-white/30'
                }`}
              >
                {m === 'BODA' ? 'Boda / Privado' : m === 'EMPRESA_B2B' ? 'Empresa B2B' : 'B2G normativa de contratación pública'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void persistState(state, 'Evento sincronizado con PostgreSQL.')}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-emerald-400/50 bg-emerald-950/30 px-3 py-2 font-mono text-[11px] text-emerald-200 hover:bg-emerald-900/40"
            >
              <RefreshCw size={13} /> Sincronizar cuenta
            </button>
          </div>
        </div>

        {/* 4 KPIs reales */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-[2px] border border-white/10 bg-[#080807] p-3">
            <span className="font-mono text-[10px] text-[#BDBAB3] uppercase">Checklist completado</span>
            <p className="font-serif text-2xl text-[#FFEEC8] tabular-nums">
              {state.checklist.filter((c) => c.completed).length}/{state.checklist.length}
            </p>
          </div>
          <div className="rounded-[2px] border border-white/10 bg-[#080807] p-3">
            <span className="font-mono text-[10px] text-[#BDBAB3] uppercase">Invitados / Confirmados</span>
            <p className="font-serif text-2xl text-[#FFFBF2] tabular-nums">
              {state.guests.length} / {confirmedCount}
            </p>
          </div>
          <div className="rounded-[2px] border border-white/10 bg-[#080807] p-3">
            <span className="font-mono text-[10px] text-[#BDBAB3] uppercase">9 Alérgenos / Autobús</span>
            <p className="font-serif text-2xl text-[#FFFBF2] tabular-nums">
              {allergenCount} · {busSeatsCount} bus
            </p>
          </div>
          <div className="rounded-[2px] border border-white/10 bg-[#080807] p-3">
            <span className="font-mono text-[10px] text-[#BDBAB3] uppercase">Presupuesto pagado</span>
            <p className="font-serif text-2xl text-[#FFEEC8] tabular-nums">
              {state.budgetSummary.paidAmountEur.toLocaleString('es-ES')} €
            </p>
          </div>
        </div>
      </section>

      {banner ? (
        <div className="flex items-center justify-between rounded-[2px] border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-4 py-2.5 text-xs text-[#FFEEC8]">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-mono text-[10px] underline">
            Cerrar
          </button>
        </div>
      ) : null}

      {/* Navegación interna de /mi-evento */}
      <nav aria-label="Herramientas de mi evento" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {[
          { id: 'checklist' as const, label: 'Checklist & Presupuesto', icon: Calendar },
          { id: 'comparador' as const, label: 'Comparador (3)', icon: Scale },
          { id: 'invitados' as const, label: 'Invitados, RSVP & Mesas', icon: Users },
          { id: 'carrito' as const, label: 'Cesta & BuyBox 2º', icon: Layers },
          { id: 'album' as const, label: 'Web & Álbum QR WebP', icon: QrCode },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center justify-center gap-2 rounded-[2px] border px-3 py-3 font-mono text-xs uppercase transition-colors ${
                active
                  ? 'border-[#FFEEC8] bg-[#FFEEC8] font-bold text-[#080807]'
                  : 'border-white/15 bg-[#0d0d0b] text-[#BDBAB3] hover:border-white/30'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: CHECKLIST REGRESIVO + PRESUPUESTADOR PAYMENT/EXPENSE */}
      {activeTab === 'checklist' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-[2px] border border-white/15 bg-[#0d0d0b] p-6 space-y-4">
            <h3 className="font-serif text-xl text-[#FFFBF2]">
              Checklist Regresivo ({state.mode})
            </h3>
            <div className="space-y-2.5">
              {state.checklist.map((item) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-[2px] border border-white/10 bg-[#080807] p-3.5 hover:border-[#FFEEC8]/40"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={() => {
                        const updated = state.checklist.map((c) =>
                          c.id === item.id ? { ...c, completed: !c.completed } : c,
                        );
                        void persistState({ ...state, checklist: updated });
                      }}
                      className="h-4 w-4 accent-[#FFEEC8]"
                    />
                    <span className={`text-sm ${item.completed ? 'line-through text-[#BDBAB3]' : 'text-[#FFFBF2]'}`}>
                      {item.title}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] uppercase text-[#FFEEC8]">
                    {item.horizonLabel}
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 rounded-[2px] border border-white/15 bg-[#0d0d0b] p-6 space-y-4">
            <h3 className="font-serif text-xl text-[#FFFBF2] flex items-center gap-2">
              <Coins size={18} className="text-[#FFEEC8]" />
              Presupuestador Payment / Expense
            </h3>
            <div className="grid grid-cols-2 gap-3 font-mono text-xs">
              <div className="rounded-[2px] border border-white/10 bg-[#080807] p-3">
                <span className="text-[10px] text-[#BDBAB3]">Presupuesto total</span>
                <p className="text-base font-bold text-[#FFFBF2]">
                  {state.budgetSummary.totalBudgetEur.toLocaleString('es-ES')} €
                </p>
              </div>
              <div className="rounded-[2px] border border-white/10 bg-[#080807] p-3">
                <span className="text-[10px] text-[#BDBAB3]">Pendiente</span>
                <p className="text-base font-bold text-[#FFEEC8]">
                  {state.budgetSummary.pendingAmountEur.toLocaleString('es-ES')} €
                </p>
              </div>
            </div>
            <p className="text-xs text-[#BDBAB3]">
              Sincronizado con el motor de pagos del evento ({state.budgetSummary.expensesCount} partidas registradas).
            </p>
            <div className="space-y-2">
              <input
                type="text"
                value={expenseDesc}
                onChange={(e) => setExpenseDesc(e.target.value)}
                placeholder="Concepto de gasto (ej. Fianza música o catering)"
                className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2]"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={expenseAmountEur}
                  onChange={(e) => setExpenseAmountEur(e.target.value)}
                  placeholder="Importe €"
                  className="w-32 rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2]"
                />
                <Link
                  href="/presupuesto"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[2px] bg-[#FFEEC8] px-4 py-2 font-mono text-xs font-bold text-[#080807]"
                >
                  Abrir /presupuesto completo
                </Link>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: COMPARADOR PRIVADO MULTI-TIER (<= 3 FAVORITOS DE CUALQUIER TIER) */}
      {activeTab === 'comparador' && (
        <div className="space-y-6">
          <section className="rounded-[2px] border border-white/15 bg-[#0d0d0b] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-xl text-[#FFFBF2]">
                  Comparador Privado Universal ({state.favoritesComparator.length}/3 favoritos)
                </h3>
                <p className="text-xs text-[#BDBAB3]">
                  En tu área privada puedes comparar hasta 3 proveedores de cualquier nivel (Directorio gratuito, Pro o Fundador) lado a lado.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {DEFAULT_SAMPLE_CANDIDATES.map((cand) => (
                  <button
                    key={cand.slug}
                    type="button"
                    onClick={() => handleAddFavorite(cand)}
                    className="rounded-[2px] border border-white/20 bg-[#080807] px-3 py-1.5 font-mono text-[11px] text-[#FFEEC8] hover:border-[#FFEEC8]"
                  >
                    + {cand.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
              <input
                type="text"
                value={addingFavoriteName}
                onChange={(e) => setAddingFavoriteName(e.target.value)}
                placeholder="Añadir proveedor favorito personalizado..."
                className="flex-1 min-w-[200px] rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2]"
              />
              <select
                value={addingFavoriteTier}
                onChange={(e) =>
                  setAddingFavoriteTier(e.target.value as ComparatorFavoriteItem['tier'])
                }
                className="rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2] [color-scheme:dark]"
              >
                <option value="DIRECTORY_UNCLAIMED">Directorio Gratuito</option>
                <option value="CLAIMED_PRO">Pro Verificado</option>
                <option value="SOVEREIGN_FOUNDER">Fundador</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  if (addingFavoriteName.trim().length < 2) return;
                  const slug = addingFavoriteName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
                  handleAddFavorite({
                    slug,
                    name: addingFavoriteName.trim(),
                    category: 'Servicios',
                    tier: addingFavoriteTier,
                    province: state.province,
                    priceLabel: 'Según ficha',
                    verified2025: addingFavoriteTier !== 'DIRECTORY_UNCLAIMED',
                  });
                  setAddingFavoriteName('');
                }}
                className="rounded-[2px] bg-[#FFEEC8] px-4 py-2 font-mono text-xs font-bold text-[#080807]"
              >
                Añadir al comparador
              </button>
            </div>

            {state.favoritesComparator.length === 0 ? (
              <p className="text-xs text-[#BDBAB3]">Selecciona hasta 3 favoritos arriba para compararlos.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {state.favoritesComparator.map((fav) => (
                  <article
                    key={fav.slug}
                    className="rounded-[2px] border border-[#FFEEC8]/40 bg-[#080807] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <strong className="font-serif text-lg text-[#FFFBF2]">{fav.name}</strong>
                      <button
                        type="button"
                        onClick={() =>
                          void persistState({
                            ...state,
                            favoritesComparator: state.favoritesComparator.filter(
                              (x) => x.slug !== fav.slug,
                            ),
                          })
                        }
                        className="text-red-300"
                        aria-label={`Quitar ${fav.name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <p className="font-mono text-[10px] uppercase text-[#FFEEC8]">
                      {fav.category} · {fav.tier}
                    </p>
                    <p className="text-xs text-[#BDBAB3]">
                      Provincia: {fav.province} · Referencia: {fav.priceLabel}
                    </p>
                    <p className="text-xs text-[#FFFBF2]">
                      Tarifa 2025+ verificada: {fav.verified2025 ? 'Sí' : 'Pendiente (Llave en Mano)'}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: INVITADOS + IMPORTACIÓN EXCEL + RSVP + 9 ALÉRGENOS + AUTOBÚS + SEATING SYNC */}
      {activeTab === 'invitados' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-[2px] border border-white/15 bg-[#0d0d0b] p-5 space-y-5">
            <h3 className="font-serif text-xl text-[#FFFBF2]">Alta Manual e Importación Excel</h3>

            <form onSubmit={handleAddSingleGuest} className="space-y-3 border-b border-white/10 pb-4">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={newGuestName}
                  onChange={(e) => setNewGuestName(e.target.value)}
                  placeholder="Nombre del invitado"
                  className="rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2]"
                />
                <input
                  type="text"
                  value={newGuestGroup}
                  onChange={(e) => setNewGuestGroup(e.target.value)}
                  placeholder="Mesa o grupo"
                  className="rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <select
                  value={newGuestMenu}
                  onChange={(e) => setNewGuestMenu(e.target.value as RsvpMenuChoice)}
                  className="rounded-[2px] border border-white/15 bg-[#080807] px-3 py-1.5 text-xs text-[#FFFBF2] [color-scheme:dark]"
                >
                  <option value="Carne">Menú Carne</option>
                  <option value="Pescado">Menú Pescado</option>
                  <option value="Vegano">Menú Vegano</option>
                  <option value="Infantil">Menú Infantil</option>
                  <option value="Sin definir">Por definir</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-[#BDBAB3]">
                  <input
                    type="checkbox"
                    checked={newGuestBus}
                    onChange={(e) => setNewGuestBus(e.target.checked)}
                    className="accent-[#FFEEC8]"
                  />
                  <Bus size={13} className="text-[#FFEEC8]" /> Necesita autobús
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DIETARY_TAGS.map((tag) => {
                  const selected = newGuestAllergens.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setNewGuestAllergens((prev) =>
                          selected ? prev.filter((x) => x !== tag) : [...prev, tag],
                        )
                      }
                      className={`rounded-[2px] border px-2 py-1 font-mono text-[10px] ${
                        selected
                          ? 'border-[#FFEEC8] bg-[#FFEEC8]/20 text-[#FFEEC8]'
                          : 'border-white/10 bg-[#080807] text-[#BDBAB3]'
                      }`}
                    >
                      {DIETARY_INFO[tag].label}
                    </button>
                  );
                })}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#FFEEC8] px-4 py-2 font-mono text-xs font-bold text-[#080807]"
              >
                <Plus size={13} /> Añadir invitado
              </button>
            </form>

            <div className="space-y-2">
              <span className="font-mono text-[11px] uppercase text-[#FFEEC8] flex items-center gap-1.5">
                <ClipboardPaste size={13} /> Pegar desde Excel / CSV (Nombre;Grupo;Alergenos;Autobus)
              </span>
              <textarea
                rows={3}
                value={clipboardText}
                onChange={(e) => setClipboardText(e.target.value)}
                placeholder={'Ana López;Familia;celiaco;si\nCarlos Ruiz;Amigos;;no'}
                className="w-full rounded-[2px] border border-white/15 bg-[#080807] p-2.5 font-mono text-xs text-[#FFFBF2]"
              />
              <button
                type="button"
                onClick={handleClipboardImport}
                className="w-full rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8]/15 py-2 font-mono text-xs text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807]"
              >
                Importar lista al instante y sincronizar con Finca
              </button>
            </div>
          </section>

          <section className="lg:col-span-7 rounded-[2px] border border-white/15 bg-[#0d0d0b] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif text-xl text-[#FFFBF2]">
                Invitados, RSVP Multicanal & Sincronización Seating
              </h3>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/seating-planner"
                  className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FFEEC8] px-3 py-1.5 font-mono text-[11px] text-[#FFEEC8]"
                >
                  Abrir /seating-planner en vivo
                </Link>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Confirma tu asistencia, menú, alergias y autobús para nuestro evento aquí: ${state.shareUrls.rsvpUrl}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-[2px] bg-emerald-500/20 border border-emerald-400/50 px-3 py-1.5 font-mono text-[11px] text-emerald-200"
                >
                  <MessageCircle size={12} /> Enviar RSVP por WhatsApp
                </a>
              </div>
            </div>

            {state.guests.length === 0 ? (
              <p className="text-xs text-[#BDBAB3]">
                Aún no hay invitados cargados. Añádelos arriba, importa tu Excel o comparte {state.shareUrls.rsvpUrl}.
              </p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {state.guests.map((g) => (
                  <div
                    key={g.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-white/10 bg-[#080807] p-3 text-xs"
                  >
                    <div>
                      <strong className="text-[#FFFBF2]">{g.fullName}</strong>{' '}
                      <span className="font-mono text-[10px] text-[#BDBAB3]">({g.group})</span>
                      <p className="font-mono text-[10px] text-[#FFEEC8]">
                        {g.menuChoice} {g.needsBus ? '· Autobús Sí' : ''}{' '}
                        {g.allergens.length > 0 ? `· Alérgenos: ${g.allergens.join(', ')}` : ''}
                      </p>
                    </div>
                    <span className="rounded-[2px] border border-white/15 px-2 py-0.5 font-mono text-[10px] text-[#FFEEC8]">
                      {g.rsvpStatus}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: CARRITO MULTI-PROVEEDOR CON BUYBOX FALLBACK (#2) */}
      {activeTab === 'carrito' && (
        <section className="rounded-[2px] border border-white/15 bg-[#0d0d0b] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-xl text-[#FFFBF2]">
                Carrito Multi-Proveedor & BuyBox Fallback Automático
              </h3>
              <p className="text-xs text-[#BDBAB3]">
                Si el candidato #1 rechaza o agota las 24 h operativas, puedes promover al candidato #2 homologado en 1 clic sin perder tu fecha.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const sampleLine = {
                  lineId: `line_${Date.now().toString(36)}`,
                  category: 'Finca / Banquete',
                  primarySlug: 'finca-candidato-1',
                  primaryName: 'Finca Candidato #1',
                  fallbackSlug: 'restaurante-ezkertza-berria',
                  fallbackName: 'Restaurante Ezkertza Berria (#2 Alternativo)',
                  status: 'REJECTED_BY_PRIMARY' as const,
                  depositCents: 10000,
                };
                void persistState(
                  { ...state, buyBoxCart: [sampleLine, ...state.buyBoxCart] },
                  'Línea añadida al carrito con candidato #2 de respaldo.',
                );
              }}
              className="rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8]/15 px-4 py-2 font-mono text-xs text-[#FFEEC8]"
            >
              + Simular línea con Respaldo #2
            </button>
          </div>

          {state.buyBoxCart.length === 0 ? (
            <p className="text-xs text-[#BDBAB3]">
              No hay reservas activas en la cesta de este evento. Puedes iniciar una desde{' '}
              <Link href="/presupuesto" className="text-[#FFEEC8] underline">
                /presupuesto
              </Link>
              .
            </p>
          ) : (
            <div className="space-y-3">
              {state.buyBoxCart.map((line) => (
                <div
                  key={line.lineId}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-[2px] border border-white/10 bg-[#080807] p-4 text-xs"
                >
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] uppercase text-[#FFEEC8]">
                      {line.category} · Estado: {line.status}
                    </span>
                    <p className="text-sm font-medium text-[#FFFBF2]">{line.primaryName}</p>
                    {line.fallbackName ? (
                      <p className="font-mono text-[11px] text-[#BDBAB3]">
                        Respaldo #2 listo: {line.fallbackName}
                      </p>
                    ) : null}
                  </div>
                  {line.fallbackSlug ? (
                    <button
                      type="button"
                      onClick={() => void handlePromoteFallback(line.lineId)}
                      className="rounded-[2px] bg-[#FFEEC8] px-4 py-2 font-mono text-xs font-bold text-[#080807]"
                    >
                      Promover candidato #2 (BuyBox Fallback)
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-300">
                      <CheckCircle2 size={13} /> Candidato activo confirmado
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: WEB DEL EVENTO (/evento/[slug]) + ÁLBUM COLABORATIVO QR EN WEBP */}
      {activeTab === 'album' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-[2px] border border-white/15 bg-[#0d0d0b] p-6 space-y-4">
            <h3 className="font-serif text-xl text-[#FFFBF2]">
              Web Pública del Evento & QR del Álbum Colaborativo
            </h3>
            <div className="flex items-center gap-4">
              <img
                src={state.shareUrls.albumQrSvgDataUri}
                alt={`QR Álbum ${state.title}`}
                width={112}
                height={112}
                className="h-28 w-28 rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFFBF2] p-1.5"
              />
              <div className="space-y-2 text-xs">
                <p className="text-[#BDBAB3]">
                  Coloca este QR en las minutas o mesas: tus invitados suben fotos reales en WebP y confirman RSVP sin instalar ninguna app.
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={state.shareUrls.albumQrSvgDataUri}
                    download={`qr-album-${state.eventSlug}.svg`}
                    className="inline-flex items-center gap-1 rounded-[2px] bg-[#FFEEC8] px-3 py-1.5 font-mono text-[11px] font-bold text-[#080807]"
                  >
                    <Download size={12} /> Descargar QR SVG
                  </a>
                  <Link
                    href={`/evento/${encodeURIComponent(state.eventSlug)}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2]"
                  >
                    <ExternalLink size={12} /> Abrir /evento/{state.eventSlug}
                  </Link>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(state.shareUrls.publicEventUrl);
                setBanner('Enlace público del evento copiado.');
              }}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2]"
            >
              <Copy size={12} /> Copiar enlace /evento/{state.eventSlug}
            </button>
          </section>

          <section className="lg:col-span-7 rounded-[2px] border border-white/15 bg-[#0d0d0b] p-6 space-y-4">
            <h3 className="font-serif text-xl text-[#FFFBF2]">
              Fotos del Álbum Colaborativo ({state.albumPhotos.length})
            </h3>
            {state.albumPhotos.length === 0 ? (
              <p className="text-xs text-[#BDBAB3]">
                Ningún invitado ha subido fotos aún. Prueba a subir la primera desde{' '}
                <Link
                  href={`/evento/${encodeURIComponent(state.eventSlug)}#album`}
                  className="text-[#FFEEC8] underline"
                >
                  /evento/{state.eventSlug}#album
                </Link>
                .
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {state.albumPhotos.map((ph) => (
                  <figure
                    key={ph.id}
                    className="overflow-hidden rounded-[2px] border border-white/10 bg-[#080807]"
                  >
                    <div className="aspect-[3/4] overflow-hidden">
                      <img src={ph.url} alt={ph.caption || ph.uploaderName} className="h-full w-full object-cover" />
                    </div>
                    <figcaption className="p-2 font-mono text-[10px] text-[#BDBAB3]">
                      {ph.uploaderName}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* MODO EMPRESA B2B: BRIEFING CORPORATIVO ÁGIL (MICE + PRODUCCIÓN AV) */}
      {state.mode === 'EMPRESA_B2B' && (
        <section
          aria-label="Briefing Corporativo Ágil B2B"
          className="mt-8 rounded-[2px] border border-[#FFEEC8]/40 bg-[#0d0d0b] p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
                Briefing Corporativo Ágil · MICE &amp; Producción AV
              </p>
              <h3 className="mt-1 font-serif text-2xl text-[#FFFBF2]">
                {b2bActType}
              </h3>
            </div>
            <span className="rounded-[2px] border border-white/15 bg-white/5 px-3 py-1 font-mono text-xs text-[#FFEEC8]">
              {b2bActType === 'Conferencia / Rueda de prensa'
                ? 'Límite montaje incluido: 2 h conferencia (+ suplemento hora extra)'
                : 'Límite montaje incluido: 3 h evento (+ suplemento hora extra)'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                'Conferencia / Rueda de prensa',
                'Convención / Feria',
                'Cena de gala',
                'Evento exterior / Festival',
              ] as const
            ).map((act) => (
              <button
                key={act}
                type="button"
                onClick={() => setB2bActType(act)}
                className={`rounded-[2px] border px-3 py-1.5 font-mono text-xs transition-colors ${
                  b2bActType === act
                    ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#080807] font-bold'
                    : 'border-white/15 text-[#BDBAB3] hover:text-[#FFFBF2]'
                }`}
              >
                {act}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs space-y-1">
              <span className="font-mono text-[10px] uppercase text-[#BDBAB3]">
                CIF / Datos Fiscales Facturación
              </span>
              <input
                type="text"
                value={b2bCif}
                onChange={(e) => setB2bCif(e.target.value)}
                placeholder="Ej. B12345678 · Razón social"
                className="w-full rounded-[2px] border border-white/15 bg-[#121210] px-3 py-2 font-mono text-xs text-[#FFFBF2]"
              />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-mono text-[10px] uppercase text-[#BDBAB3]">
                Orden de Compra (PO / Referencia Interna)
              </span>
              <input
                type="text"
                value={b2bPurchaseOrder}
                onChange={(e) => setB2bPurchaseOrder(e.target.value)}
                placeholder="Ej. PO-2026-0412"
                className="w-full rounded-[2px] border border-white/15 bg-[#121210] px-3 py-2 font-mono text-xs text-[#FFFBF2]"
              />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-mono text-[10px] uppercase text-[#BDBAB3]">
                Escaleta Técnica
              </span>
              <textarea
                rows={3}
                value={b2bEscaleta}
                onChange={(e) => setB2bEscaleta(e.target.value)}
                className="w-full rounded-[2px] border border-white/15 bg-[#121210] px-3 py-2 text-xs text-[#FFFBF2]"
              />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-mono text-[10px] uppercase text-[#BDBAB3]">
                Rider AV &amp; Requisitos Técnicos
              </span>
              <textarea
                rows={3}
                value={b2bRiderAv}
                onChange={(e) => setB2bRiderAv(e.target.value)}
                className="w-full rounded-[2px] border border-white/15 bg-[#121210] px-3 py-2 text-xs text-[#FFFBF2]"
              />
            </label>
          </div>
        </section>
      )}

      {/* MODO AYUNTAMIENTO B2G: 4 BLOQUES DOCUMENTALES PLACSP + DIR3 / FACe */}
      {state.mode === 'AYUNTAMIENTO_B2G' && (() => {
        const blocks = buildPlacspFourBlocks({
          expedienteNumber: `EXP-${state.eventSlug.toUpperCase()}`,
          ayuntamientoName: state.title || 'Ayuntamiento / Entidad Pública',
          concejalia: b2gConcejalia,
          dir3Code: b2gDir3Code,
          eventName: state.title || 'Programación Cultural Municipal',
          eventDate: state.eventDate || 'Por confirmar',
          serviceDescription: `Contratación de evento y producción audiovisual en ${state.province || 'España'}`,
          baseAmountEur: b2gBaseEur,
          cpvSummary: b2gCpvCode,
        });

        const docEntries: ReadonlyArray<{ title: string; body: string }> = [
          { title: '1. Memoria justificativa', body: blocks.memoriaJustificativa },
          {
            title: '2. Informe de necesidad / insuficiencia de medios',
            body: blocks.informeNecesidadInsuficiencia,
          },
          { title: '3. Acuerdo de iniciación', body: blocks.acuerdoIniciacion },
          {
            title: '4. Borrador de Decreto/Aprobación + DIR3/FACe',
            body: blocks.borradorDecretoAprobacion,
          },
        ];

        return (
          <section
            aria-label="Expediente PLACSP de 4 bloques contratación pública"
            className="mt-8 rounded-[2px] border border-[#FFEEC8]/40 bg-[#0d0d0b] p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
                  Dossier Institucional PLACSP · {blocks.faceRoutingChannel}
                </p>
                <h3 className="mt-1 font-serif text-2xl text-[#FFFBF2]">
                  {blocks.classificationLabel}
                </h3>
              </div>
              <span className="rounded-[2px] border border-white/15 bg-white/5 px-3 py-1 font-mono text-xs text-[#FFEEC8] tabular-nums">
                Base: {(blocks.baseAmountCents / 100).toFixed(2)} € · Total IVA incl.: {(blocks.totalContractCents / 100).toFixed(2)} €
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <label className="text-xs space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#BDBAB3]">Código DIR3 (FACe)</span>
                <input
                  type="text"
                  value={b2gDir3Code}
                  onChange={(e) => setB2gDir3Code(e.target.value)}
                  className="w-full rounded-[2px] border border-white/15 bg-[#121210] px-3 py-1.5 font-mono text-xs text-[#FFFBF2]"
                />
              </label>
              <label className="text-xs space-y-1 sm:col-span-2">
                <span className="font-mono text-[10px] uppercase text-[#BDBAB3]">Concejalía / Área</span>
                <input
                  type="text"
                  value={b2gConcejalia}
                  onChange={(e) => setB2gConcejalia(e.target.value)}
                  className="w-full rounded-[2px] border border-white/15 bg-[#121210] px-3 py-1.5 text-xs text-[#FFFBF2]"
                />
              </label>
              <label className="text-xs space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#BDBAB3]">Importe Base (€)</span>
                <input
                  type="number"
                  min={350}
                  max={60000}
                  value={b2gBaseEur}
                  onChange={(e) => setB2gBaseEur(Number(e.target.value) || 0)}
                  className="w-full rounded-[2px] border border-white/15 bg-[#121210] px-3 py-1.5 font-mono text-xs text-[#FFFBF2] tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase text-[#BDBAB3]">CPV activo:</span>
              {[
                '92312100-2',
                '92312140-4',
                '92300000-4',
                '79952000-2',
                '85311100-3',
                '32342410-9',
              ].map((cpv) => (
                <button
                  key={cpv}
                  type="button"
                  onClick={() => setB2gCpvCode(cpv)}
                  className={`rounded-[2px] border px-2.5 py-1 font-mono text-[11px] ${
                    b2gCpvCode === cpv
                      ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#080807] font-bold'
                      : 'border-white/15 text-[#BDBAB3] hover:text-[#FFFBF2]'
                  }`}
                >
                  {cpv}
                </button>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {docEntries.map((doc) => (
                <article
                  key={doc.title}
                  className="rounded-[2px] border border-white/10 bg-[#121210] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-mono text-xs font-bold text-[#FFEEC8]">{doc.title}</h4>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(doc.body);
                        setBanner(`Copiado: ${doc.title}`);
                      }}
                      className="inline-flex items-center gap-1 font-mono text-[10px] text-[#FFEEC8] hover:text-[#FFEEC8]"
                    >
                      <Copy size={11} /> Copiar
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap text-[11px] leading-relaxed text-[#C9C4B8] font-sans">
                    {doc.body}
                  </pre>
                </article>
              ))}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
