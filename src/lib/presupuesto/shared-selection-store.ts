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

export interface SharedPresupuestoDraft {
  selectedByCategory: Record<string, SelectedProviderDraft>;
  discardedIds: string[];
}

export const SHARED_DRAFT_STORAGE_KEY = 'ear_presupuesto_shared_draft_v1';
export const SHARED_DRAFT_EVENT = 'ear-presupuesto-draft-updated';

const EMPTY_DRAFT: SharedPresupuestoDraft = {
  selectedByCategory: {},
  discardedIds: [],
};

export function readSharedDraft(): SharedPresupuestoDraft {
  if (typeof window === 'undefined') return EMPTY_DRAFT;
  try {
    const raw = window.localStorage.getItem(SHARED_DRAFT_STORAGE_KEY);
    if (!raw) return EMPTY_DRAFT;
    const parsed = JSON.parse(raw) as Partial<SharedPresupuestoDraft> | null;
    if (!parsed || typeof parsed !== 'object') return EMPTY_DRAFT;
    const selectedByCategory =
      parsed.selectedByCategory && typeof parsed.selectedByCategory === 'object'
        ? parsed.selectedByCategory
        : {};
    const discardedIds = Array.isArray(parsed.discardedIds)
      ? parsed.discardedIds.filter((item): item is string => typeof item === 'string' && item.length > 0)
      : [];
    return { selectedByCategory, discardedIds };
  } catch {
    return EMPTY_DRAFT;
  }
}

function writeSharedDraft(next: SharedPresupuestoDraft): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHARED_DRAFT_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(SHARED_DRAFT_EVENT, { detail: next }));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function selectProviderInDraft(provider: SelectedProviderDraft): SharedPresupuestoDraft {
  const current = readSharedDraft();
  const catKey = (provider.category || 'servicios').toLowerCase();
  const next: SharedPresupuestoDraft = {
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

export function discardProviderInDraft(idOrSlug: string): SharedPresupuestoDraft {
  const current = readSharedDraft();
  if (!idOrSlug || current.discardedIds.includes(idOrSlug)) return current;
  const next: SharedPresupuestoDraft = {
    selectedByCategory: current.selectedByCategory,
    discardedIds: [...current.discardedIds, idOrSlug],
  };
  writeSharedDraft(next);
  return next;
}

export function subscribeSharedDraft(
  listener: (draft: SharedPresupuestoDraft) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const onCustom = () => listener(readSharedDraft());
  const onStorage = (e: StorageEvent) => {
    if (e.key === SHARED_DRAFT_STORAGE_KEY) {
      listener(readSharedDraft());
    }
  };

  window.addEventListener(SHARED_DRAFT_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SHARED_DRAFT_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
