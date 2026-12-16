export interface SelectedProviderDraft {
  id: string;
  slug: string;
  name: string;
  category: string;
  province: string;
  estimatedPriceCents: number;
  requiredDepositCents: number;
  distanceKm: number;
  isEdwinAgudelo: boolean;
}

export interface ConfiguratorDraftState {
  quoteToken?: string | null;
  idempotencyKey?: string;
  occasion?: string;
  roleContext?: string;
  optionMode?: 'pack_llave_en_mano' | 'seleccion_a_medida';
  province?: string;
  eventDate?: string;
  exploring?: boolean;
  pax?: number;
  endHour?: number;
  totalBudgetCents?: number;
  clientProvidesLodging?: boolean;
  isOutdoor?: boolean;
  couponCode?: string | null;
  preselectedSlug?: string | null;
  preselectedConfirmed?: boolean;
  updatedAtIso?: string;
}

export interface SharedPresupuestoDraft {
  selectedByCategory: Record<string, SelectedProviderDraft>;
  discardedIds: string[];
  configurator?: ConfiguratorDraftState;
}

export const SHARED_DRAFT_STORAGE_KEY = 'ear_presupuesto_shared_draft_v1';
export const SHARED_DRAFT_EVENT = 'ear-presupuesto-draft-updated';

const EMPTY_DRAFT: SharedPresupuestoDraft = {
  selectedByCategory: {},
  discardedIds: [],
};

let inMemoryDraft: SharedPresupuestoDraft | null = null;
let pendingTimeoutId: ReturnType<typeof setTimeout> | null = null;
let pendingIdleId: number | null = null;

function sanitizeConfigurator(raw: unknown): ConfiguratorDraftState | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const out: ConfiguratorDraftState = {};

  if (typeof obj.quoteToken === 'string' || obj.quoteToken === null) {
    out.quoteToken = obj.quoteToken;
  }
  if (typeof obj.idempotencyKey === 'string' && obj.idempotencyKey.length > 0) {
    out.idempotencyKey = obj.idempotencyKey;
  }
  if (typeof obj.occasion === 'string') out.occasion = obj.occasion;
  if (typeof obj.roleContext === 'string') out.roleContext = obj.roleContext;
  if (
    obj.optionMode === 'pack_llave_en_mano' ||
    obj.optionMode === 'seleccion_a_medida'
  ) {
    out.optionMode = obj.optionMode;
  }
  if (typeof obj.province === 'string') out.province = obj.province;
  if (typeof obj.eventDate === 'string') out.eventDate = obj.eventDate;
  if (typeof obj.exploring === 'boolean') out.exploring = obj.exploring;
  if (typeof obj.pax === 'number' && Number.isFinite(obj.pax)) out.pax = obj.pax;
  if (typeof obj.endHour === 'number' && Number.isFinite(obj.endHour)) {
    out.endHour = obj.endHour;
  }
  if (
    typeof obj.totalBudgetCents === 'number' &&
    Number.isFinite(obj.totalBudgetCents)
  ) {
    out.totalBudgetCents = Math.round(obj.totalBudgetCents);
  }
  if (typeof obj.clientProvidesLodging === 'boolean') {
    out.clientProvidesLodging = obj.clientProvidesLodging;
  }
  if (typeof obj.isOutdoor === 'boolean') out.isOutdoor = obj.isOutdoor;
  if (typeof obj.couponCode === 'string' || obj.couponCode === null) {
    out.couponCode = obj.couponCode;
  }
  if (typeof obj.preselectedSlug === 'string' || obj.preselectedSlug === null) {
    out.preselectedSlug = obj.preselectedSlug;
  }
  if (typeof obj.preselectedConfirmed === 'boolean') {
    out.preselectedConfirmed = obj.preselectedConfirmed;
  }
  if (typeof obj.updatedAtIso === 'string') out.updatedAtIso = obj.updatedAtIso;

  return Object.keys(out).length > 0 ? out : undefined;
}

function parseStorageDraft(raw: string | null): SharedPresupuestoDraft {
  if (!raw) return EMPTY_DRAFT;
  try {
    const parsed = JSON.parse(raw) as Partial<SharedPresupuestoDraft> | null;
    if (!parsed || typeof parsed !== 'object') return EMPTY_DRAFT;
    const selectedByCategory =
      parsed.selectedByCategory && typeof parsed.selectedByCategory === 'object'
        ? parsed.selectedByCategory
        : {};
    const discardedIds = Array.isArray(parsed.discardedIds)
      ? parsed.discardedIds.filter(
          (item): item is string => typeof item === 'string' && item.length > 0
        )
      : [];
    const configurator = sanitizeConfigurator(parsed.configurator);
    return configurator
      ? { selectedByCategory, discardedIds, configurator }
      : { selectedByCategory, discardedIds };
  } catch {
    return EMPTY_DRAFT;
  }
}

export function readSharedDraft(): SharedPresupuestoDraft {
  if (typeof window === 'undefined') return EMPTY_DRAFT;
  if (inMemoryDraft !== null) return inMemoryDraft;
  try {
    const hydrated = parseStorageDraft(
      window.localStorage.getItem(SHARED_DRAFT_STORAGE_KEY)
    );
    inMemoryDraft = hydrated;
    return hydrated;
  } catch {
    return EMPTY_DRAFT;
  }
}

function persistNow(next: SharedPresupuestoDraft): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHARED_DRAFT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function cancelScheduledPersist(): void {
  if (typeof window === 'undefined') return;
  if (pendingTimeoutId !== null) {
    clearTimeout(pendingTimeoutId);
    pendingTimeoutId = null;
  }
  if (
    pendingIdleId !== null &&
    typeof window.cancelIdleCallback === 'function'
  ) {
    window.cancelIdleCallback(pendingIdleId);
    pendingIdleId = null;
  }
}

function writeSharedDraft(next: SharedPresupuestoDraft, immediate = false): void {
  if (typeof window === 'undefined') return;
  inMemoryDraft = next;
  try {
    window.dispatchEvent(new CustomEvent(SHARED_DRAFT_EVENT, { detail: next }));
  } catch {
    // Ignore event dispatch failure
  }

  cancelScheduledPersist();

  if (immediate) {
    persistNow(next);
    return;
  }

  if (typeof window.requestIdleCallback === 'function') {
    pendingIdleId = window.requestIdleCallback(
      () => {
        pendingIdleId = null;
        persistNow(inMemoryDraft ?? next);
      },
      { timeout: 250 }
    );
    return;
  }

  pendingTimeoutId = setTimeout(() => {
    pendingTimeoutId = null;
    persistNow(inMemoryDraft ?? next);
  }, 120);
}

export function selectProviderInDraft(
  provider: SelectedProviderDraft
): SharedPresupuestoDraft {
  const current = readSharedDraft();
  const catKey = (provider.category || 'servicios').toLowerCase();
  const next: SharedPresupuestoDraft = {
    ...current,
    selectedByCategory: {
      ...current.selectedByCategory,
      [catKey]: provider,
    },
    discardedIds: current.discardedIds.filter(
      (id) => id !== provider.id && id !== provider.slug
    ),
  };
  writeSharedDraft(next);
  return next;
}

export function discardProviderInDraft(
  idOrSlug: string
): SharedPresupuestoDraft {
  const current = readSharedDraft();
  if (!idOrSlug || current.discardedIds.includes(idOrSlug)) return current;
  const next: SharedPresupuestoDraft = {
    ...current,
    selectedByCategory: current.selectedByCategory,
    discardedIds: [...current.discardedIds, idOrSlug],
  };
  writeSharedDraft(next);
  return next;
}

export function generateDraftIdempotencyKey(prefix = 'ear-quote'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function readConfiguratorDraft(): ConfiguratorDraftState | null {
  return readSharedDraft().configurator ?? null;
}

export function updateConfiguratorDraft(
  patch: Partial<ConfiguratorDraftState>,
  options?: { immediate?: boolean }
): SharedPresupuestoDraft {
  const current = readSharedDraft();
  const existingCfg = current.configurator ?? {};
  const idempotencyKey =
    patch.idempotencyKey ??
    existingCfg.idempotencyKey ??
    generateDraftIdempotencyKey();

  const nextConfigurator: ConfiguratorDraftState = {
    ...existingCfg,
    ...patch,
    idempotencyKey,
    updatedAtIso: new Date().toISOString(),
  };

  const next: SharedPresupuestoDraft = {
    ...current,
    configurator: nextConfigurator,
  };
  writeSharedDraft(next, options?.immediate === true);
  return next;
}

export function clearConfiguratorDraft(
  options?: { immediate?: boolean }
): SharedPresupuestoDraft {
  const current = readSharedDraft();
  const next: SharedPresupuestoDraft = {
    selectedByCategory: current.selectedByCategory,
    discardedIds: current.discardedIds,
  };
  writeSharedDraft(next, options?.immediate === true);
  return next;
}

export function subscribeSharedDraft(
  listener: (draft: SharedPresupuestoDraft) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const onCustom = () => listener(readSharedDraft());
  const onStorage = (e: StorageEvent) => {
    if (e.key === SHARED_DRAFT_STORAGE_KEY) {
      inMemoryDraft = parseStorageDraft(e.newValue);
      listener(inMemoryDraft);
    }
  };

  window.addEventListener(SHARED_DRAFT_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SHARED_DRAFT_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
