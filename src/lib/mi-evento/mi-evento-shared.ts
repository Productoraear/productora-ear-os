import { MAX_PRIVATE_MI_EVENTO_COMPARATOR_ITEMS } from '@/lib/providers/marketplace-rules';
import { DIETARY_TAGS, type DietaryTag } from '@/lib/seating/seating-plan';

export type EventSuiteMode = 'BODA' | 'EMPRESA_B2B' | 'AYUNTAMIENTO_B2G';
export type RsvpMenuChoice = 'Carne' | 'Pescado' | 'Vegano' | 'Infantil' | 'Sin definir';

export interface ChecklistMilestone {
  readonly id: string;
  readonly horizonLabel: string;
  readonly title: string;
  readonly completed: boolean;
}

export interface EventGuestRow {
  readonly id: string;
  readonly fullName: string;
  readonly group: string;
  readonly rsvpStatus: 'PENDIENTE' | 'CONFIRMADO' | 'DECLINADO';
  readonly menuChoice: RsvpMenuChoice;
  readonly allergens: ReadonlyArray<DietaryTag>;
  readonly needsBus: boolean;
  readonly phoneOrEmail?: string;
  readonly tableName?: string | null;
}

export interface ComparatorFavoriteItem {
  readonly slug: string;
  readonly name: string;
  readonly category: string;
  readonly tier: 'DIRECTORY_UNCLAIMED' | 'CLAIMED_PRO' | 'SOVEREIGN_FOUNDER';
  readonly province: string;
  readonly priceLabel: string;
  readonly verified2025: boolean;
}

export interface BuyBoxCartLine {
  readonly lineId: string;
  readonly category: string;
  readonly primarySlug: string;
  readonly primaryName: string;
  readonly fallbackSlug: string | null;
  readonly fallbackName: string | null;
  readonly status: 'HOLD_ACTIVE' | 'REJECTED_BY_PRIMARY' | 'PROMOTED_CANDIDATE_2' | 'CONFIRMED';
  readonly depositCents: number;
}

export interface AlbumPhotoEntry {
  readonly id: string;
  readonly url: string;
  readonly uploaderName: string;
  readonly caption: string;
  readonly createdAt: string;
}

export interface MiEventoStatePayload {
  readonly eventToken: string;
  readonly eventSlug: string;
  readonly mode: EventSuiteMode;
  readonly title: string;
  readonly eventDate: string;
  readonly province: string;
  readonly venueProviderSlug: string;
  readonly checklist: ReadonlyArray<ChecklistMilestone>;
  readonly favoritesComparator: ReadonlyArray<ComparatorFavoriteItem>;
  readonly guests: ReadonlyArray<EventGuestRow>;
  readonly seatingPlanHash: string | null;
  readonly buyBoxCart: ReadonlyArray<BuyBoxCartLine>;
  readonly albumPhotos: ReadonlyArray<AlbumPhotoEntry>;
  readonly budgetSummary: {
    readonly budgetId: string | null;
    readonly totalBudgetEur: number;
    readonly paidAmountEur: number;
    readonly pendingAmountEur: number;
    readonly expensesCount: number;
  };
  readonly shareUrls: {
    readonly publicEventUrl: string;
    readonly rsvpUrl: string;
    readonly albumQrSvgDataUri: string;
  };
  readonly updatedAt: string;
}

export function buildAdaptiveChecklist(mode: EventSuiteMode): ChecklistMilestone[] {
  if (mode === 'AYUNTAMIENTO_B2G') {
    return [
      { id: 'b2g-1', horizonLabel: '90 días', title: 'Validar techo Art. 118 LCSP (<= 14.250,00 € + IVA)', completed: false },
      { id: 'b2g-2', horizonLabel: '60 días', title: 'Registrar códigos DIR3 (Órgano Gestor, Tramitador, Oficina)', completed: false },
      { id: 'b2g-3', horizonLabel: '30 días', title: 'Verificar rider técnico < 75 dB y seguro RC institucional', completed: false },
      { id: 'b2g-4', horizonLabel: '15 días', title: 'Confirmar acceso de montaje y punto de corriente con brigada municipal', completed: false },
      { id: 'b2g-5', horizonLabel: '48 h post', title: 'Emitir factura electrónica FACe y memoria justificativa', completed: false },
    ];
  }
  if (mode === 'EMPRESA_B2B') {
    return [
      { id: 'b2b-1', horizonLabel: '90 días', title: 'Definir formato, sede, aforo y presupuesto cerrado', completed: false },
      { id: 'b2b-2', horizonLabel: '45 días', title: 'Aprobar cartelería, audiovisual y música en directo', completed: false },
      { id: 'b2b-3', horizonLabel: '21 días', title: 'Cerrar listado de asistentes VIP, dietas y traslados', completed: false },
      { id: 'b2b-4', horizonLabel: '7 días', title: 'Validar escaleta de ponencias/gala y prueba de microfonía', completed: false },
      { id: 'b2b-5', horizonLabel: '48 h post', title: 'Descargar factura mercantil única y encuesta de impacto', completed: false },
    ];
  }
  return [
    { id: 'boda-1', horizonLabel: '12 meses', title: 'Elegir finca, fecha y presupuesto global en /presupuesto', completed: false },
    { id: 'boda-2', horizonLabel: '6 meses', title: 'Confirmar catering, música en directo, fotografía y transporte', completed: false },
    { id: 'boda-3', horizonLabel: '3 meses', title: 'Enviar invitaciones /evento/[slug] y activar RSVP multicanal', completed: false },
    { id: 'boda-4', horizonLabel: '30 días', title: 'Cerrar planos de mesas y 9 alérgenos en /seating-planner', completed: false },
    { id: 'boda-5', horizonLabel: '7 días', title: 'Activar Álbum Colaborativo QR para los invitados', completed: false },
  ];
}

const VALID_DIETARY_SET = new Set<string>(DIETARY_TAGS);

export function parseGuestsClipboardImport(rawText: string): EventGuestRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 400);

  return lines.map((line, idx) => {
    const parts = line.split(/[\t;,]/).map((p) => p.trim());
    const fullName = (parts[0] || 'Invitado').slice(0, 90);
    const group = (parts[1] || 'General').slice(0, 40);
    const rawAllergens = (parts[2] || '')
      .toLowerCase()
      .split(/[/|+]/)
      .map((t) => t.trim())
      .filter((t): t is DietaryTag => VALID_DIETARY_SET.has(t));
    const needsBus = /^(si|sí|yes|true|1|bus|autob[uú]s)$/i.test(parts[3] || '');
    return {
      id: `gst_${Date.now().toString(36)}_${idx}`,
      fullName,
      group,
      rsvpStatus: 'PENDIENTE',
      menuChoice: 'Sin definir',
      allergens: rawAllergens,
      needsBus,
    };
  });
}

export function addFavoriteWithTierRule(
  current: ReadonlyArray<ComparatorFavoriteItem>,
  candidate: ComparatorFavoriteItem,
): { readonly ok: boolean; readonly next: ReadonlyArray<ComparatorFavoriteItem>; readonly reason: string | null } {
  if (current.some((item) => item.slug === candidate.slug)) {
    return { ok: true, next: current, reason: null };
  }
  if (current.length >= MAX_PRIVATE_MI_EVENTO_COMPARATOR_ITEMS) {
    return {
      ok: false,
      next: current,
      reason: 'Puedes comparar un máximo de 3 favoritos simultáneamente en Mi Evento.',
    };
  }
  return { ok: true, next: [...current, candidate], reason: null };
}
