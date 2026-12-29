'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * SEATING PLANNER PRO — ORQUESTADOR SUITE CAD 2D FIGMA-GRADE (6 CAPAS · 7 BIBS)
 * ════════════════════════════════════════════════════════════════════════════
 *   · Historial Undo/Redo inmutable con contador de pasos (`past`/`future`).
 *   · Atajos: Ctrl/Cmd+Z, Ctrl+Y / Cmd+Shift+Z, Ctrl+D (duplicar), Delete/Backspace.
 *   · Cuadrícula milimétrica conmutable: 10 cm, 25 cm, 50 cm y Libre (0 cm).
 *   · Auditoría en vivo de pasillos < 60 cm entre mesas y obstáculos.
 *   · Selección múltiple (marquee + Shift+Clic), Alt+Arrastrar y bloqueo `locked`.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { SovereignWhatsAppButton } from '@/components/shared/SovereignWhatsAppButton';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CircleDot,
  Copy,
  FileText,
  Grid3X3,
  Image as ImageIcon,
  Link2,
  Lock,
  Plus,
  Redo2,
  RotateCcw,
  Ruler,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  Users,
} from 'lucide-react';
import {
  CLASSIC_FIXTURE_KINDS,
  FIXTURE_SPEC,
  GRID_SNAP_OPTIONS_CM,
  addFixture,
  addGuest,
  addPresetTable,
  addTable,
  auditCorridorClearances,
  autoSeatGuests,
  bringElementToFront,
  buildDefaultPlan,
  canRedo,
  canUndo,
  createSeatingHistory,
  duplicateSelection,
  moveElement,
  nudgeTableSeats,
  pushHistoryState,
  redoHistory,
  removeElements,
  removeGuest,
  renameTable,
  resolveElementLayer,
  resolveFixtureHeightCm,
  rotateElement,
  scaleElement,
  seatGuest,
  sendElementToBack,
  setElementLayer,
  setFloorMaterial,
  setTableChairStyle,
  setTableShape,
  snapRotationDeg,
  tallyGuests,
  toggleElementLocked,
  undoHistory,
  unseatGuest,
  updateGuest,
  validatePlan,
  type CanvasLayer,
  type ChairStyle,
  type DietaryTag,
  type FixtureKind,
  type FloorMaterial,
  type GridSnapCm,
  type GuestTag,
  type RotationSnapDeg,
  type SeatingHistoryState,
  type SeatingPlan,
  type SeatingTable,
  type TablePresetId,
  type TableShape,
} from '@/lib/seating/seating-plan';
import {
  STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  buildShareUrl,
  decodePlan,
  encodePlan,
  hashSeatingPlan,
  readTokenFromHash,
} from '@/lib/seating/seating-codec';
import {
  ROOM_SETTINGS_STORAGE_KEY,
  applyRoundDiameter,
  roomDimensionsOf,
  withRoomDimensions,
} from '@/lib/seating/seating-room';

import DecorPalettePanel from './DecorPalettePanel';
import SeatingBoard, { METERS_TO_PX, type BlueprintUnderlay } from './SeatingBoard';
import SeatingGuestPanel from './SeatingGuestPanel';
import SeatingHeaderActions from './SeatingHeaderActions';
import SeatingPrintSheet from './SeatingPrintSheet';
import RoomSetupPanel from './RoomSetupPanel';
import SeatToolbar, { type SelectionDescriptor } from './SeatToolbar';
import TableFocusWorkspace from './TableFocusWorkspace';

export interface SeatingPlannerProps {
  readonly initialPax: number;
  readonly initialVenueCapacity: number;
  readonly initialShape: TableShape;
  readonly initialEventName: string;
  readonly catalogValueEur: string;
  readonly depositEur: string;
  readonly phoneE164: string;
}

const SHAPE_LABEL: Readonly<Record<TableShape, string>> = Object.freeze({
  round: 'Redonda',
  rectangular: 'Rectangular',
  presidential: 'Presidencial',
});

const SHAPE_HINT: Readonly<Record<TableShape, string>> = Object.freeze({
  round: 'Banquete clásico, conversación cerrada',
  rectangular: 'Mesas largas de amigos y primos',
  presidential: 'Novios y familia directa, cara al salón',
});

function hydrateFromBrowser(fallback: SeatingPlan): { plan: SeatingPlan; notice: string | null } {
  try {
    const token = readTokenFromHash(window.location.hash);
    if (token !== null) {
      return { plan: decodePlan(token), notice: 'Plano cargado desde el enlace compartido.' };
    }
  } catch {
    return { plan: fallback, notice: 'El enlace traía un plano ilegible: se ha abierto el plano base.' };
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored !== null) {
      return { plan: decodePlan(stored), notice: 'Plano restaurado de este navegador.' };
    }
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy !== null) {
      const migrated = decodePlan(legacy);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      return { plan: migrated, notice: 'Plano restaurado y actualizado al nuevo formato.' };
    }
  } catch {
    return { plan: fallback, notice: null };
  }

  return { plan: fallback, notice: null };
}

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return target.closest('[contenteditable="true"], [contenteditable=""]') !== null;
}

export default function SeatingPlanner({
  initialPax,
  initialVenueCapacity,
  initialShape,
  initialEventName,
  catalogValueEur,
  depositEur,
  phoneE164,
}: SeatingPlannerProps) {
  const [history, setHistory] = useState<SeatingHistoryState>(() =>
    createSeatingHistory(
      buildDefaultPlan({
        pax: initialPax,
        venueCapacity: initialVenueCapacity,
        eventName: initialEventName,
        shape: initialShape,
      }),
    ),
  );
  const plan = history.present;
  const undoAvailable = canUndo(history);
  const redoAvailable = canRedo(history);

  const historyRef = useRef<SeatingHistoryState>(history);

  const dragOriginRef = useRef<SeatingPlan | null>(null);
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const [snapCm, setSnapCm] = useState<GridSnapCm>(50);
  const [rotationSnapDeg, setRotationSnapDeg] = useState<RotationSnapDeg>(15);
  const [activeChairStyle, setActiveChairStyle] = useState<ChairStyle>('chiavari');
  const [guestPanelOpen, setGuestPanelOpen] = useState(true);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [focusedTableId, setFocusedTableId] = useState<string | null>(null);
  const [storageState, setStorageState] = useState<'pending' | 'saved' | 'unavailable'>('pending');
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [hydrateNotice, setHydrateNotice] = useState<string | null>(null);

  /* ── Herramientas CAD de control industrial (Directiva CEO 2026-12-02) ───── */
  const [underlay, setUnderlay] = useState<BlueprintUnderlay | null>(null);
  const underlayBlobUrlRef = useRef<string | null>(null);
  const underlayFileInputRef = useRef<HTMLInputElement>(null);
  const [rulerEnabled, setRulerEnabled] = useState<boolean>(false);
  const [rulerResultM, setRulerResultM] = useState<number | null>(null);
  // Calibrador métrico: dos clics sobre una pared conocida del calco
  const [calibrateMode, setCalibrateMode] = useState<boolean>(false);
  const [calibrationPoints, setCalibrationPoints] = useState<
    readonly { readonly x: number; readonly y: number }[]
  >([]);
  const [calibrationMeasuredM, setCalibrationMeasuredM] = useState<number | null>(null);
  const [calibrationKnownMInput, setCalibrationKnownMInput] = useState<string>('10');
  const [underlayNotice, setUnderlayNotice] = useState<string | null>(null);

  const primarySelectedId = selectedIds[selectedIds.length - 1] ?? null;

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    const hydrated = hydrateFromBrowser(historyRef.current.present);
    const nextHistory = createSeatingHistory(hydrated.plan);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    if (hydrated.notice !== null) setHydrateNotice(hydrated.notice);
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(ROOM_SETTINGS_STORAGE_KEY);
      if (raw === null) return;
      const parsed: unknown = JSON.parse(raw);
      if (parsed === null || typeof parsed !== 'object') return;
      const source = parsed as { readonly widthM?: unknown; readonly lengthM?: unknown };
      const nextPresent = withRoomDimensions(historyRef.current.present, {
        widthM: Number(source.widthM),
        lengthM: Number(source.lengthM),
      });
      const nextHistory: SeatingHistoryState = { ...historyRef.current, present: nextPresent };
      historyRef.current = nextHistory;
      setHistory(nextHistory);
    } catch {
      // Medidas ilegibles: se mantienen las de partida.
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, encodePlan(plan));
      window.localStorage.setItem(ROOM_SETTINGS_STORAGE_KEY, JSON.stringify(roomDimensionsOf(plan)));
      setStorageState('saved');
    } catch {
      setStorageState('unavailable');
    }

    const syncTimer = window.setTimeout(() => {
      try {
        const rawEvent = window.localStorage.getItem('ear:mi-evento:v1');
        const parsed = rawEvent ? (JSON.parse(rawEvent) as { eventToken?: string }) : null;
        const eventToken = parsed?.eventToken || 'mi-boda-ear';
        const planHash = hashSeatingPlan(plan);
        void fetch('/api/mi-evento/state', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ eventToken, seatingPlanHash: planHash }),
          signal: AbortSignal.timeout(8000),
        }).catch(() => {});
      } catch {
        // sync no bloqueante
      }
    }, 1500);
    return () => window.clearTimeout(syncTimer);
  }, [plan]);

  const validation = useMemo(() => validatePlan(plan), [plan]);
  const tally = useMemo(() => tallyGuests(plan), [plan]);
  const corridorAudit = useMemo(() => auditCorridorClearances(plan), [plan]);

  const apply = useCallback((mutate: (current: SeatingPlan) => SeatingPlan) => {
    const nextHistory = pushHistoryState(historyRef.current, mutate(historyRef.current.present));
    historyRef.current = nextHistory;
    setHistory(nextHistory);
  }, []);

  const handleUndo = useCallback(() => {
    const nextHistory = undoHistory(historyRef.current);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
  }, []);

  const handleRedo = useCallback(() => {
    const nextHistory = redoHistory(historyRef.current);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
  }, []);

  const selection = useMemo<SelectionDescriptor | null>(() => {
    if (primarySelectedId === null) return null;
    const table = plan.tables.find((candidate) => candidate.id === primarySelectedId);
    if (table !== undefined) {
      return {
        kind: 'table',
        id: table.id,
        label: table.label,
        rotation: table.rotation,
        scale: table.scale,
        layer: resolveElementLayer(table),
        locked: table.locked === true,
        heightCm: 76,
        selectedCount: selectedIds.length,
      };
    }
    const fixture = plan.fixtures.find((candidate) => candidate.id === primarySelectedId);
    if (fixture !== undefined) {
      return {
        kind: 'fixture',
        id: fixture.id,
        label: fixture.label,
        rotation: fixture.rotation,
        scale: fixture.scale,
        layer: resolveElementLayer(fixture),
        locked: fixture.locked === true,
        heightCm: resolveFixtureHeightCm(fixture),
        selectedCount: selectedIds.length,
      };
    }
    return null;
  }, [plan.fixtures, plan.tables, primarySelectedId, selectedIds.length]);

  const selectedTable = useMemo<SeatingTable | null>(
    () => (selection?.kind === 'table' ? (plan.tables.find((t) => t.id === selection.id) ?? null) : null),
    [plan.tables, selection],
  );
  const selectedFixture = useMemo(
    () => (selection?.kind === 'fixture' ? (plan.fixtures.find((f) => f.id === selection.id) ?? null) : null),
    [plan.fixtures, selection],
  );

  const focusedTableIndex = useMemo(
    () => (focusedTableId === null ? -1 : plan.tables.findIndex((t) => t.id === focusedTableId)),
    [focusedTableId, plan.tables],
  );
  const focusedTable = focusedTableIndex >= 0 ? plan.tables[focusedTableIndex] ?? null : null;

  useEffect(() => {
    if (focusedTableId !== null && focusedTable === null) {
      setFocusedTableId(null);
    }
  }, [focusedTable, focusedTableId]);

  const handleFocusTable = useCallback((tableId: string) => {
    setSelectedIds([tableId]);
    setFocusedTableId(tableId);
  }, []);

  const handleAddGuestAndSeat = useCallback(
    (
      name: string,
      tag: GuestTag,
      dietary: readonly DietaryTag[],
      tableId: string,
      seatIndex: number,
    ) => {
      apply((current) => {
        const prevIds = new Set(current.guests.map((g) => g.id));
        const withGuest = addGuest(current, {
          name,
          tag,
          ...(dietary.length > 0 ? { dietary } : {}),
        });
        const created = withGuest.guests.find((g) => !prevIds.has(g.id));
        if (!created) return withGuest;
        return seatGuest(withGuest, created.id, tableId, seatIndex);
      });
    },
    [apply],
  );

  /* ── Handlers de elemento ─────────────────────────────────────────────── */

  const handleAddTable = useCallback((shape: TableShape) => apply((current) => addTable(current, shape)), [apply]);

  const handleAddPresetTable = useCallback(
    (presetId: TablePresetId) => {
      const next = addPresetTable(historyRef.current.present, presetId, activeChairStyle);
      const createdId = next.tables[next.tables.length - 1]?.id ?? null;
      const nextHistory = pushHistoryState(historyRef.current, next);
      historyRef.current = nextHistory;
      setHistory(nextHistory);
      if (createdId !== null) setSelectedIds([createdId]);
    },
    [activeChairStyle],
  );

  const handleAddFixture = useCallback((kind: FixtureKind) => {
    const next = addFixture(historyRef.current.present, kind);
    const createdId = next.fixtures[next.fixtures.length - 1]?.id ?? null;
    const nextHistory = pushHistoryState(historyRef.current, next);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    if (createdId !== null) setSelectedIds([createdId]);
  }, []);

  const handleDragStart = useCallback(() => {
    if (dragOriginRef.current === null) {
      dragOriginRef.current = historyRef.current.present;
    }
  }, []);

  const handleDragEnd = useCallback(() => {
    const origin = dragOriginRef.current;
    dragOriginRef.current = null;
    if (origin === null) return;
    if (historyRef.current.present === origin) return;
    const committed = pushHistoryState({ ...historyRef.current, present: origin }, historyRef.current.present);
    historyRef.current = committed;
    setHistory(committed);
  }, []);

  const handleMoveBatch = useCallback(
    (positions: readonly { readonly id: string; readonly x: number; readonly y: number }[]) => {
      const applyMoves = (basePlan: SeatingPlan): SeatingPlan => {
        let next = basePlan;
        for (const pos of positions) {
          next = moveElement(next, pos.id, pos.x, pos.y);
        }
        return next;
      };
      if (dragOriginRef.current !== null) {
        const moved = applyMoves(historyRef.current.present);
        if (moved !== historyRef.current.present) {
          const nextHistory: SeatingHistoryState = { ...historyRef.current, present: moved };
          historyRef.current = nextHistory;
          setHistory(nextHistory);
        }
        return;
      }
      apply(applyMoves);
    },
    [apply],
  );

  const handleDuplicateSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const result = duplicateSelection(historyRef.current.present, selectedIds, 0.6);
    if (result.duplicatedIds.length === 0) return;
    const nextHistory = pushHistoryState(historyRef.current, result.plan);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    setSelectedIds(result.duplicatedIds);
  }, [selectedIds]);

  const handleDuplicateForDrag = useCallback((ids: readonly string[]): readonly string[] => {
    const beforeClone = historyRef.current.present;
    const result = duplicateSelection(beforeClone, ids, 0);
    if (result.duplicatedIds.length === 0) return [];
    // Registra el estado previo al clon como origen del drag para que Alt+Arrastrar
    // cierre como 1 solo paso atómico en Undo/Redo y devuelva los IDs síncronamente.
    dragOriginRef.current = beforeClone;
    const nextHistory: SeatingHistoryState = { ...historyRef.current, present: result.plan };
    historyRef.current = nextHistory;
    setHistory(nextHistory);
    setSelectedIds(result.duplicatedIds);
    return result.duplicatedIds;
  }, []);

  const handleRotate = useCallback(
    (id: string, deg: number) => apply((current) => rotateElement(current, id, deg)),
    [apply],
  );
  const handleScale = useCallback(
    (id: string, scale: number) => apply((current) => scaleElement(current, id, scale)),
    [apply],
  );
  const handleChangeSeats = useCallback(
    (id: string, delta: number) => apply((current) => nudgeTableSeats(current, id, delta)),
    [apply],
  );
  const handleChangeShape = useCallback(
    (id: string, shape: TableShape) => apply((current) => setTableShape(current, id, shape)),
    [apply],
  );
  const handleChangeChairStyle = useCallback(
    (id: string, style: ChairStyle) => {
      setActiveChairStyle(style);
      apply((current) => setTableChairStyle(current, id, style));
    },
    [apply],
  );
  const handleSelectPaletteChairStyle = useCallback(
    (style: ChairStyle) => {
      setActiveChairStyle(style);
      if (selectedTable !== null) {
        apply((current) => setTableChairStyle(current, selectedTable.id, style));
      }
    },
    [apply, selectedTable],
  );
  const handleRename = useCallback(
    (id: string, label: string) => apply((current) => renameTable(current, id, label)),
    [apply],
  );
  const handleBringToFront = useCallback(
    (id: string) => apply((current) => bringElementToFront(current, id)),
    [apply],
  );
  const handleSendToBack = useCallback(
    (id: string) => apply((current) => sendElementToBack(current, id)),
    [apply],
  );
  const handleSetLayer = useCallback(
    (id: string, layer: CanvasLayer) => apply((current) => setElementLayer(current, id, layer)),
    [apply],
  );
  const handleToggleLock = useCallback(
    (id: string) => apply((current) => toggleElementLocked(current, id)),
    [apply],
  );
  const handleRoomChange = useCallback(
    (dimensions: { readonly widthM: number; readonly lengthM: number }) =>
      apply((current) => withRoomDimensions(current, dimensions)),
    [apply],
  );
  const handleRoundDiameter = useCallback(
    (diameterM: number) => apply((current) => applyRoundDiameter(current, diameterM)),
    [apply],
  );
  const handleFloorMaterialChange = useCallback(
    (material: FloorMaterial) => apply((current) => setFloorMaterial(current, material)),
    [apply],
  );

  const handleRotateBy = useCallback(
    (id: string, delta: number) => {
      apply((current) => {
        const element =
          current.tables.find((table) => table.id === id) ?? current.fixtures.find((fixture) => fixture.id === id);
        if (element === undefined) return current;
        return rotateElement(current, id, snapRotationDeg(element.rotation + delta, rotationSnapDeg));
      });
    },
    [apply, rotationSnapDeg],
  );

  const handleRemoveSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    apply((current) => removeElements(current, selectedIds));
    setSelectedIds([]);
  }, [apply, selectedIds]);

  // Atajos globales CAD: Ctrl/Cmd+Z, Ctrl+Y / Cmd+Shift+Z, Ctrl+D, Delete / Backspace.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (isEditableEventTarget(event.target) || isEditableEventTarget(document.activeElement)) {
        return;
      }
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
        if (key === 'z' && !event.shiftKey) {
          event.preventDefault();
          handleUndo();
          return;
        }
        if ((key === 'y' && !event.shiftKey) || (key === 'z' && event.shiftKey)) {
          event.preventDefault();
          handleRedo();
          return;
        }
        if (key === 'd' && selectedIds.length > 0) {
          event.preventDefault();
          handleDuplicateSelected();
          return;
        }
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        selectedIds.length > 0
      ) {
        event.preventDefault();
        handleRemoveSelected();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDuplicateSelected, handleRedo, handleRemoveSelected, handleUndo, selectedIds.length]);

  /* ── Handlers de invitados ─────────────────────────────────────────────── */

  const handleAddGuest = useCallback(
    (name: string, tag: GuestTag, dietary?: readonly DietaryTag[]) =>
      apply((current) =>
        addGuest(current, { name, tag, ...(dietary !== undefined && dietary.length > 0 ? { dietary } : {}) }),
      ),
    [apply],
  );
  const handleToggleDietary = useCallback(
    (guestId: string, dietaryTag: DietaryTag) =>
      apply((current) => {
        const guest = current.guests.find((candidate) => candidate.id === guestId);
        if (guest === undefined) return current;
        const existing = guest.dietary ?? [];
        const next = existing.includes(dietaryTag)
          ? existing.filter((item) => item !== dietaryTag)
          : [...existing, dietaryTag];
        return updateGuest(current, guestId, { dietary: next });
      }),
    [apply],
  );
  const handleRemoveGuest = useCallback((id: string) => apply((current) => removeGuest(current, id)), [apply]);
  const handleToggleRsvp = useCallback(
    (guest: { readonly id: string; readonly rsvp: 'pending' | 'confirmed' }) =>
      apply((current) => updateGuest(current, guest.id, { rsvp: guest.rsvp === 'confirmed' ? 'pending' : 'confirmed' })),
    [apply],
  );
  const handleUnseat = useCallback((id: string) => apply((current) => unseatGuest(current, id)), [apply]);
  const handleAutoSeat = useCallback(() => apply((current) => autoSeatGuests(current)), [apply]);
  const handleSeatInFirstFree = useCallback(
    (guestId: string, tableId: string) => {
      apply((current) => {
        const table = current.tables.find((candidate) => candidate.id === tableId);
        if (table === undefined) return current;
        for (let seat = 0; seat < table.seats; seat += 1) {
          const occupied = current.guests.some(
            (guest) => guest.tableId === tableId && guest.seatIndex === seat,
          );
          if (!occupied) return seatGuest(current, guestId, tableId, seat);
        }
        return current;
      });
    },
    [apply],
  );
  const handleDropGuest = useCallback(
    (guestId: string, tableId: string, seatIndex: number) =>
      apply((current) => seatGuest(current, guestId, tableId, seatIndex)),
    [apply],
  );
  const handleSeatClick = useCallback(
    (tableId: string, seatIndex: number) => {
      apply((current) => {
        const occupant = current.guests.find(
          (guest) => guest.tableId === tableId && guest.seatIndex === seatIndex,
        );
        if (occupant !== undefined) return unseatGuest(current, occupant.id);
        const pending = current.guests.find((guest) => guest.tableId === null);
        if (pending === undefined) return current;
        return seatGuest(current, pending.id, tableId, seatIndex);
      });
    },
    [apply],
  );

  const resetPlan = useCallback(() => {
    apply((current) =>
      buildDefaultPlan({
        pax: current.pax,
        venueCapacity: current.venueCapacity,
        eventName: current.eventName,
        shape: initialShape,
      }),
    );
    setSelectedIds([]);
  }, [apply, initialShape]);

  const share = useCallback(async () => {
    try {
      const url = buildShareUrl(window.location.origin, window.location.pathname, plan);
      window.history.replaceState(null, '', url);
      await navigator.clipboard.writeText(url);
      setShareState('copied');
      window.setTimeout(() => setShareState('idle'), 4000);
    } catch {
      setShareState('error');
    }
  }, [plan]);

  /* ── Calco de plano arquitectónico (PNG/JPG/WebP + PDF) + Cinta Métrica ── */

  const revokeUnderlayBlobUrl = useCallback(() => {
    if (underlayBlobUrlRef.current !== null) {
      URL.revokeObjectURL(underlayBlobUrlRef.current);
      underlayBlobUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeUnderlayBlobUrl();
    };
  }, [revokeUnderlayBlobUrl]);

  const handleUnderlayFileChange = useCallback(
    (file: File | null) => {
      if (file === null) return;
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const isImage = /^image\/(png|jpe?g|webp)$/i.test(file.type);
      if (!isPdf && !isImage) {
        setUnderlayNotice('Formato no soportado: usa PNG, JPG, WebP o PDF para el calco del plano.');
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        setUnderlayNotice('El plano supera 8 MB: reduce el archivo antes de subirlo.');
        return;
      }

      if (isPdf) {
        revokeUnderlayBlobUrl();
        const blobUrl = URL.createObjectURL(file);
        underlayBlobUrlRef.current = blobUrl;
        setUnderlay({
          dataUrl: blobUrl,
          kind: 'pdf',
          name: file.name,
          opacity: 0.65,
          scale: 1,
          originX: 0,
          originY: 0,
          naturalWidth: 1122,
          naturalHeight: 794,
          pxPerMeter: null,
        });
        setCalibrationPoints([]);
        setCalibrationMeasuredM(null);
        setUnderlayNotice(
          `PDF ${file.name} cargado como calco vectorial. Usa el calibrador métrico (2 clics) para ajustar su escala real.`,
        );
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : null;
        if (dataUrl === null) return;
        const img = new window.Image();
        img.onload = () => {
          revokeUnderlayBlobUrl();
          setUnderlay({
            dataUrl,
            kind: 'image',
            name: file.name,
            opacity: 0.55,
            scale: 1,
            originX: 0,
            originY: 0,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            pxPerMeter: null,
          });
          setCalibrationPoints([]);
          setCalibrationMeasuredM(null);
          setUnderlayNotice(`${file.name} cargado como calco (${img.naturalWidth} × ${img.naturalHeight} px).`);
        };
        img.onerror = () => setUnderlayNotice('No se pudo decodificar la imagen del plano.');
        img.src = dataUrl;
      };
      reader.onerror = () => setUnderlayNotice('Error de lectura del fichero del plano.');
      reader.readAsDataURL(file);
    },
    [revokeUnderlayBlobUrl],
  );

  const handleSetUnderlayOpacity = useCallback((opacity: number) => {
    setUnderlay((prev) =>
      prev === null || prev.locked === true ? prev : { ...prev, opacity: Math.min(1, Math.max(0, opacity)) },
    );
  }, []);

  const handleToggleUnderlayLock = useCallback(() => {
    // El «bloqueo» del calco es informativo/no destructivo: congela la opacidad
    // mostrando el candado; al desbloquear se vuelve a poder calibrar.
    setUnderlay((prev) =>
      prev === null ? prev : { ...prev, locked: prev.locked !== true },
    );
  }, []);

  const handleRemoveUnderlay = useCallback(() => {
    revokeUnderlayBlobUrl();
    setUnderlay(null);
    setCalibrationPoints([]);
    setCalibrationMeasuredM(null);
    setCalibrateMode(false);
    if (underlayFileInputRef.current !== null) underlayFileInputRef.current.value = '';
    setUnderlayNotice(null);
  }, [revokeUnderlayBlobUrl]);

  const handleToggleRuler = useCallback(() => {
    setRulerEnabled((enabled) => !enabled);
    setCalibrateMode(false);
    setCalibrationPoints([]);
    setCalibrationMeasuredM(null);
    setRulerResultM(null);
  }, []);

  const handleToggleCalibrate = useCallback(() => {
    setCalibrateMode((active) => !active);
    setRulerEnabled(false);
    setCalibrationPoints([]);
    setCalibrationMeasuredM(null);
    setRulerResultM(null);
  }, []);

  const handleRulerComplete = useCallback((meters: number) => {
    setRulerResultM(meters);
  }, []);

  const handleCalibrationPoints = useCallback(
    (points: readonly { readonly x: number; readonly y: number }[]) => {
      setCalibrationPoints(points);
      if (points.length === 2) {
        const dx = points[1]!.x - points[0]!.x;
        const dy = points[1]!.y - points[0]!.y;
        const distPx = Math.hypot(dx, dy);
        // distancia ya en metros de tablero (46 px/m), para el calibrador
        const distM = Math.round((distPx / METERS_TO_PX) * 100) / 100;
        setCalibrationMeasuredM(distM);
      }
    },
    [],
  );

  const handleApplyCalibration = useCallback(() => {
    if (underlay === null || calibrationPoints.length !== 2 || calibrationMeasuredM === null) return;
    const knownM = Number.parseFloat(calibrationKnownMInput.replace(',', '.'));
    if (!Number.isFinite(knownM) || knownM <= 0 || knownM > 300) {
      setUnderlayNotice('La medida real debe estar entre 0,1 y 300 metros.');
      return;
    }
    if (calibrationMeasuredM <= 0) return;
    // La cota medida en tablero debe expandirse/comprimirse hasta la medida real:
    // scale = (knownM * METERS_TO_PX) / measuredPx  =  knownM / measuredM_board
    const scale = knownM / calibrationMeasuredM;
    const clampedScale = Math.min(50, Math.max(0.02, Math.round(scale * 1000) / 1000));
    setUnderlay({
      ...underlay,
      scale: clampedScale,
      originX: calibrationPoints[0]!.x,
      originY: calibrationPoints[0]!.y,
      pxPerMeter: Math.round((calibrationMeasuredM * METERS_TO_PX * 1000) / knownM) / 1000,
    });
    setCalibrateMode(false);
    setCalibrationPoints([]);
    setCalibrationMeasuredM(null);
    setUnderlayNotice(
      `Calibración aplicada: la cota de ${calibrationMeasuredM.toFixed(2)} m en tablero ahora representa ${knownM.toFixed(1)} m reales (escala ×${clampedScale.toFixed(3)}).`,
    );
  }, [calibrationKnownMInput, calibrationMeasuredM, calibrationPoints, underlay]);

  const whatsappHref = `https://wa.me/${phoneE164.replace(/\D/g, '')}?text=${encodeURIComponent(
    'Quiero vincular mi plano de mesas a la fecha del evento',
  )}`;

  const downloadBaseName = `plano-mesas-${plan.pax}-pax`;

  return (
    <div className="space-y-5">
      <SeatingHeaderActions
        plan={plan}
        toolValueEur={catalogValueEur}
        depositEur={depositEur}
        downloadBaseName={downloadBaseName}
      />

      {/* ── Barra de aforo y pasillos en vivo ─────────────────────────────── */}
      <section
        aria-live="polite"
        className={`flex flex-wrap items-center gap-x-5 gap-y-2 rounded-card border p-4 text-xs shadow-inset-hairline ${
          validation.ok && corridorAudit.ok
            ? 'border-[#57d99a]/30 bg-[#57d99a]/[0.05]'
            : 'border-[#E5412D]/40 bg-[#E5412D]/[0.05]'
        }`}
      >
        <span className="flex items-center gap-1.5 font-semibold tabular-nums text-[#F4F1EA]">
          <Users size={14} className="text-[#FFEEC8]" aria-hidden="true" />
          {validation.seats} asientos, objetivo {plan.pax} pax
        </span>
        <span className="flex items-center gap-1.5 tabular-nums text-[#C9C4B8]">
          <CircleDot size={13} className="text-[#FFEEC8]" aria-hidden="true" />
          {tally.seated} sentados, {tally.freeSeats} libres
        </span>
        <span className="flex items-center gap-1.5 tabular-nums text-[#57d99a]">
          <Check size={13} aria-hidden="true" />
          {tally.confirmed} RSVP confirmados ({tally.confirmedSeated} ya sentados)
        </span>

        {validation.missingSeats > 0 ? (
          <span className="flex items-center gap-1.5 font-semibold tabular-nums text-[#E5412D]">
            <AlertTriangle size={14} aria-hidden="true" /> faltan {validation.missingSeats} asientos
          </span>
        ) : (
          <span className="flex items-center gap-1.5 font-semibold text-[#57d99a]">
            <Check size={14} aria-hidden="true" /> aforo cubierto
          </span>
        )}

        {!corridorAudit.ok ? (
          <span className="flex items-center gap-1.5 font-semibold tabular-nums text-[#E5412D]">
            <AlertTriangle size={14} aria-hidden="true" /> {corridorAudit.warnings.length} pasillo(s) &lt;{' '}
            {corridorAudit.thresholdCm} cm (mín {corridorAudit.minClearanceCm ?? 0} cm)
          </span>
        ) : corridorAudit.minClearanceCm !== null ? (
          <span className="flex items-center gap-1.5 tabular-nums text-[#57d99a]">
            <Check size={13} aria-hidden="true" /> pasillos OK (mín {corridorAudit.minClearanceCm} cm)
          </span>
        ) : null}

        {validation.unseatedGuests > 0 ? (
          <span className="flex items-center gap-1.5 tabular-nums text-[#FFEEC8]">
            <AlertTriangle size={14} aria-hidden="true" /> {validation.unseatedGuests} invitados sin asiento
          </span>
        ) : null}

        {validation.exceedsVenue ? (
          <span className="flex items-center gap-1.5 tabular-nums text-[#E5412D]">
            <AlertTriangle size={14} aria-hidden="true" /> el espacio admite {plan.venueCapacity}, sobran{' '}
            {validation.overflow}
          </span>
        ) : null}

        <a
          href={`/presupuesto?pax=${plan.pax}${plan.venueCapacity > 0 ? `&aforo=${plan.venueCapacity}` : ''}`}
          className="ml-auto inline-flex items-center gap-1.5 rounded-[2px] border border-[#FFEEC8]/60 bg-[#FFEEC8]/10 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807] transition-colors"
        >
          Cotizar {plan.pax} invitados →
        </a>

        <span className="ml-auto text-[#8E8A80]">
          {storageState === 'saved'
            ? 'Autoguardado en este navegador'
            : storageState === 'unavailable'
              ? 'Sin almacenamiento local: el plano no se guardará al cerrar'
              : 'Guardando…'}
        </span>
      </section>

      {hydrateNotice !== null ? <p className="text-xs text-[#ADADAD] print:hidden">{hydrateNotice}</p> : null}

      {focusedTable !== null ? (
        <TableFocusWorkspace
          plan={plan}
          table={focusedTable}
          tableIndex={focusedTableIndex}
          totalTables={plan.tables.length}
          shapeLabel={SHAPE_LABEL}
          onExitFocus={() => setFocusedTableId(null)}
          onSelectTableId={handleFocusTable}
          onRename={handleRename}
          onChangeSeats={handleChangeSeats}
          onChangeShape={handleChangeShape}
          onChangeChairStyle={handleChangeChairStyle}
          onDropGuest={handleDropGuest}
          onUnseat={handleUnseat}
          onAddGuestAndSeat={handleAddGuestAndSeat}
          onToggleRsvp={handleToggleRsvp}
          onToggleDietary={handleToggleDietary}
          onRemoveGuest={handleRemoveGuest}
        />
      ) : (
        <>
      {/* ── BARRA CAD FLOTANTE: Undo/Redo con contador · Snap 10/25/50/0 · Alta ── */}
      <section className="sticky top-[4.5rem] z-30 print:hidden">
        <div className="flex flex-wrap items-center gap-2 rounded-[2px] border border-white/15 bg-[#0D0F14]/95 p-2.5 backdrop-blur-md">
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!undoAvailable}
              aria-label="Deshacer (Ctrl+Z)"
              title="Deshacer (Ctrl+Z)"
              data-testid="seating-undo"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.04] px-2.5 text-xs font-semibold text-[#F4F1EA] transition-colors duration-150 ease-out hover:border-[#FFEEC8]/60 hover:bg-[#FFEEC8]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Undo2 size={14} strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Deshacer</span>
              <span
                data-testid="seating-undo-count"
                className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#FFEEC8]"
              >
                {history.past.length}
              </span>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!redoAvailable}
              aria-label="Rehacer (Ctrl+Y)"
              title="Rehacer (Ctrl+Y)"
              data-testid="seating-redo"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.04] px-2.5 text-xs font-semibold text-[#F4F1EA] transition-colors duration-150 ease-out hover:border-[#FFEEC8]/60 hover:bg-[#FFEEC8]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Redo2 size={14} strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Rehacer</span>
              <span
                data-testid="seating-redo-count"
                className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#FFEEC8]"
              >
                {history.future.length}
              </span>
            </button>
          </div>

          <span className="mx-1 h-6 w-px bg-white/10" aria-hidden="true" />

          {/* Selector de cuadrícula milimétrica (10 / 25 / 50 cm / Libre) */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#07070a]/80 px-2 py-1">
            <Grid3X3 size={13} className="mr-0.5 text-[#FFEEC8]" aria-hidden="true" />
            {GRID_SNAP_OPTIONS_CM.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setSnapCm(option)}
                aria-pressed={snapCm === option}
                data-testid={`seating-snap-${option}`}
                className={`rounded-lg px-2 py-1 font-mono text-[10px] transition-colors ${
                  snapCm === option
                    ? 'bg-[#FFEEC8] font-bold text-[#120D00]'
                    : 'text-[#C9C4B8] hover:text-white'
                }`}
              >
                {option === 0 ? 'Libre' : `${option}cm`}
              </button>
            ))}
          </div>

          <span className="mx-1 h-6 w-px bg-white/10" aria-hidden="true" />

          {(['round', 'rectangular', 'presidential'] as const).map((shape) => (
            <button
              key={shape}
              type="button"
              onClick={() => handleAddTable(shape)}
              title={SHAPE_HINT[shape]}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.04] px-3 text-xs font-semibold text-[#F4F1EA] transition-colors duration-150 ease-out hover:border-[#FFEEC8]/60 hover:bg-[#FFEEC8]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
            >
              <Plus size={13} strokeWidth={2} aria-hidden="true" /> {SHAPE_LABEL[shape]}
            </button>
          ))}

          <span className="mx-1 h-6 w-px bg-white/10" aria-hidden="true" />

          {CLASSIC_FIXTURE_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => handleAddFixture(kind)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.08] px-2.5 text-xs text-[#C9C4B8] transition-colors duration-150 ease-out hover:border-[#FFEEC8]/50 hover:text-[#F4F1EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
            >
              <Plus size={11} strokeWidth={2} aria-hidden="true" /> {FIXTURE_SPEC[kind].label}
            </button>
          ))}

          <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" aria-hidden="true" />

          <button
            type="button"
            onClick={resetPlan}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.14] px-3 text-xs font-semibold text-[#C9C4B8] transition-colors duration-150 ease-out hover:border-white/40 hover:text-[#F4F1EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
          >
            <RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" /> Recalcular
          </button>
          <button
            type="button"
            data-testid="seating-focus-table-btn"
            disabled={plan.tables.length === 0}
            onClick={() => {
              const target = selectedTable ?? plan.tables[0];
              if (target) handleFocusTable(target.id);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-3.5 text-xs font-semibold text-white transition-colors duration-150 ease-out hover:bg-[#c93523] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            <Users size={13} strokeWidth={1.75} aria-hidden="true" />
            Ordenar / Gestionar mesa
          </button>
          <button
            type="button"
            onClick={share}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[2px] border border-[#FFEEC8]/40 px-3 text-xs font-semibold text-[#FFEEC8] transition-colors duration-150 ease-out hover:border-[#FFEEC8] hover:bg-[#FFEEC8]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050609]"
          >
            <Link2 size={13} strokeWidth={1.75} aria-hidden="true" />
            {shareState === 'copied' ? 'Enlace copiado' : 'Compartir plano'}
          </button>
        </div>

        {shareState === 'error' ? (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#E5412D]">
            <Copy size={12} aria-hidden="true" /> El navegador bloqueó el portapapeles: copia la barra de
            direcciones.
          </p>
        ) : null}
      </section>

      {/* ── PALETA TABULADA CON 7 BIBLIOTECAS VECTORIALES ─────────────────── */}
      <DecorPalettePanel
        onInsertFixture={handleAddFixture}
        onInsertTablePreset={handleAddPresetTable}
        activeChairStyle={activeChairStyle}
        onSelectChairStyle={handleSelectPaletteChairStyle}
      />

      {/* ── HERRAMIENTAS CAD DE CONTROL INDUSTRIAL (Calco + Cinta Métrica) ── */}
      <section className="rounded-card border border-[#1E1E26] bg-[#0A0A0E] p-4 shadow-inset-hairline print:hidden">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ruler size={14} className="text-[#FFEEC8]" aria-hidden="true" />
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#F4F1EA]">
              Herramientas CAD de control industrial
            </span>
          </div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E8A80]">
            Calco arquitectónico · Calibrador métrico · Cinta métrica libre
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Subir plano de sala */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0F0F16] p-3 space-y-2">
            <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#C9C4B8]">
              <ImageIcon size={12} className="text-[#FFEEC8]" aria-hidden="true" />
              Calco de plano (PNG/JPG/WebP/PDF)
            </span>
            <input
              ref={underlayFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              aria-label="Subir plano de sala"
              data-testid="underlay-file-input"
              className="hidden"
              onChange={(e) => handleUnderlayFileChange(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => underlayFileInputRef.current?.click()}
              data-testid="underlay-upload-button"
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-3 text-[11px] font-bold text-[#FFEEC8] transition-colors hover:bg-[#FFEEC8]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]"
            >
              <Upload size={13} aria-hidden="true" />
              Subir plano de sala
            </button>
            {underlay !== null ? (
              <div className="flex items-center gap-1.5">
                {underlay.kind === 'pdf' ? (
                  <span
                    data-testid="underlay-format-badge"
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-[#FFEEC8]/50 bg-[#FFEEC8]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#FFEEC8]"
                  >
                    <FileText size={10} aria-hidden="true" />
                    PDF
                  </span>
                ) : null}
                <p className="truncate text-[10px] font-mono text-[#8E8A80]" title={underlay.name}>
                  {underlay.name}
                </p>
              </div>
            ) : (
              <p className="text-[10px] leading-relaxed text-[#8E8A80]">
                Sube PNG, JPG, WebP o PDF (≤ 8 MB) del recinto y ajústalo con el calibrador métrico.
              </p>
            )}
          </div>

          {/* Calibrador métrico */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0F0F16] p-3 space-y-2">
            <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#C9C4B8]">
              <Ruler size={12} className="text-[#FFEEC8]" aria-hidden="true" />
              Calibrador métrico
            </span>
            <button
              type="button"
              onClick={handleToggleCalibrate}
              disabled={underlay === null || underlay.locked === true}
              aria-pressed={calibrateMode}
              className={`inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border px-3 text-[11px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] ${
                calibrateMode
                  ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#120D00]'
                  : 'border-white/[0.14] bg-white/[0.04] text-[#F4F1EA] hover:border-[#FFEEC8]/60'
              }`}
            >
              {calibrateMode ? 'Mide la pared conocida… (2 clics)' : 'Mide una pared conocida'}
            </button>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0.1}
                max={300}
                step={0.5}
                value={calibrationKnownMInput}
                onChange={(e) => setCalibrationKnownMInput(e.target.value)}
                aria-label="Longitud real de la pared en metros"
                disabled={!calibrateMode || calibrationMeasuredM === null}
                className="w-16 rounded-lg border border-white/10 bg-black/70 px-2 py-1.5 font-mono text-[11px] text-white focus:border-[#FFEEC8] focus:outline-none disabled:opacity-40"
              />
              <span className="text-[10px] font-mono text-[#8E8A80]">m reales</span>
              <button
                type="button"
                onClick={handleApplyCalibration}
                disabled={!calibrateMode || calibrationMeasuredM === null}
                className="ml-auto inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#57d99a]/40 bg-[#57d99a]/10 px-2.5 text-[10px] font-bold text-[#57d99a] transition-colors hover:bg-[#57d99a]/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Check size={12} aria-hidden="true" />
                Aplicar
              </button>
            </div>
            <p className="text-[10px] leading-relaxed text-[#8E8A80]">
              {calibrationMeasuredM !== null
                ? `Cota medida en tablero: ${calibrationMeasuredM.toFixed(2)} m. Indica cuántos metros reales son y pulsa Aplicar.`
                : calibrateMode
                  ? 'Clic 1: inicio de la pared. Clic 2: final (ej. «esta pared mide 10 m»).'
                  : 'Ej.: una pared de 10 m fija la escala automática del lienzo.'}
            </p>
          </div>

      {/* Opacidad + bloqueo del calco */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0F0F16] p-3 space-y-2">
            <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#C9C4B8]">
              <Grid3X3 size={12} className="text-[#FFEEC8]" aria-hidden="true" />
              Opacidad y bloqueo
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round((underlay?.opacity ?? 0.55) * 100)}
              onChange={(e) => handleSetUnderlayOpacity(Number(e.target.value) / 100)}
              disabled={underlay === null || underlay.locked === true}
              aria-label="Opacidad del plano de fondo"
              className="w-full accent-[#FFEEC8] disabled:opacity-40"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono tabular-nums text-[#8E8A80]">
                {Math.round((underlay?.opacity ?? 0) * 100)}%
              </span>
              <button
                type="button"
                onClick={handleToggleUnderlayLock}
                disabled={underlay === null}
                aria-pressed={underlay?.locked === true}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.04] px-2.5 text-[10px] font-bold text-[#C9C4B8] transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {underlay?.locked === true ? (
                  <Lock size={12} className="text-[#FFEEC8]" aria-hidden="true" />
                ) : (
                  <Unlock size={12} aria-hidden="true" />
                )}
                {underlay?.locked === true ? 'Bloqueado' : 'Bloquear'}
              </button>
            </div>
            {underlay !== null && underlay.pxPerMeter !== null ? (
              <p className="text-[10px] font-mono text-[#8E8A80]">
                Escala métrica: {underlay.pxPerMeter.toFixed(1)} px/m (plano)
              </p>
            ) : (
              <p className="text-[10px] leading-relaxed text-[#8E8A80]">
                Ajusta la visibilidad del calco sin tocar el mobiliario.
              </p>
            )}
          </div>

          {/* Cinta métrica libre + limpiar */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0F0F16] p-3 space-y-2">
            <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#C9C4B8]">
              <Ruler size={12} className="text-[#FFEEC8]" aria-hidden="true" />
              Herramientas de medida
            </span>
            <button
              type="button"
              onClick={handleToggleRuler}
              aria-pressed={rulerEnabled}
              className={`inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border px-3 text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] ${
                rulerEnabled
                  ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#120D00]'
                  : 'border-white/[0.14] bg-white/[0.04] text-[#F4F1EA] hover:border-[#FFEEC8]/60'
              }`}
            >
              {rulerEnabled ? 'Cinta métrica activa (2 clics)' : 'Cinta métrica libre'}
            </button>
            <p className="text-[10px] leading-relaxed text-[#8E8A80]">
              {rulerResultM !== null && rulerResultM > 0
                ? `Última medición: ${rulerResultM >= 1 ? `${rulerResultM.toFixed(2)} m` : `${Math.round(rulerResultM * 100)} cm`}`
                : 'Mide distancias entre dos puntos del lienzo en metros y centímetros.'}
            </p>
            <button
              type="button"
              onClick={handleRemoveUnderlay}
              disabled={underlay === null}
              className="inline-flex min-h-[30px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5412D]/40 bg-[#E5412D]/10 px-2.5 text-[10px] font-bold text-[#FF6B7D] transition-colors hover:bg-[#E5412D]/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 size={12} aria-hidden="true" />
              Quitar calco
            </button>
          </div>
        </div>

        {underlayNotice !== null ? (
          <p
            role="status"
            className="mt-3 flex items-start gap-2 rounded-lg border border-[#FFEEC8]/30 bg-[#FFEEC8]/[0.06] px-3 py-2 text-[11px] font-mono leading-relaxed text-[#FFEEC8]"
          >
            <Check size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
            {underlayNotice}
          </p>
        ) : null}
      </section>

      {/* ── LIENZO + INSPECTOR + PANEL DE INVITADOS ───────────────────────── */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start print:hidden">
        <div className="min-w-0 flex-1 space-y-4">
          <div className="w-full overflow-x-auto overscroll-x-contain rounded-2xl">
            <SeatingBoard
              plan={plan}
              selectedIds={selectedIds}
              snapCm={snapCm}
              corridorAudit={corridorAudit}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onFocusTable={handleFocusTable}
              underlay={underlay}
              rulerEnabled={rulerEnabled || calibrateMode}
              onRulerComplete={handleRulerComplete}
              onRulerPointsChange={calibrateMode ? handleCalibrationPoints : undefined}
              onSelectIds={setSelectedIds}
              onMoveBatch={handleMoveBatch}
              onDuplicateForDrag={handleDuplicateForDrag}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onSeatClick={handleSeatClick}
              onDropGuest={handleDropGuest}
            />
          </div>

          <SeatToolbar
            selection={selection}
            table={selectedTable}
            fixture={selectedFixture}
            shapeLabel={SHAPE_LABEL}
            rotationSnapDeg={rotationSnapDeg}
            onChangeRotationSnap={setRotationSnapDeg}
            onRotate={handleRotate}
            onRotateBy={handleRotateBy}
            onScale={handleScale}
            onChangeSeats={handleChangeSeats}
            onChangeShape={handleChangeShape}
            onChangeChairStyle={handleChangeChairStyle}
            onRename={handleRename}
            onBringToFront={handleBringToFront}
            onSendToBack={handleSendToBack}
            onSetLayer={handleSetLayer}
            onToggleLock={handleToggleLock}
            onDuplicate={handleDuplicateSelected}
            onRemove={handleRemoveSelected}
            onFocusTable={handleFocusTable}
            onDeselect={() => setSelectedIds([])}
          />

          <RoomSetupPanel
            plan={plan}
            onRoomChange={handleRoomChange}
            onRoundDiameter={handleRoundDiameter}
            onFloorMaterialChange={handleFloorMaterialChange}
            onToggleRsvp={handleToggleRsvp}
          />
        </div>

        <SeatingGuestPanel
          plan={plan}
          tally={tally}
          open={guestPanelOpen}
          onToggle={() => setGuestPanelOpen((open) => !open)}
          onAddGuest={handleAddGuest}
          onRemoveGuest={handleRemoveGuest}
          onToggleRsvp={handleToggleRsvp}
          onToggleDietary={handleToggleDietary}
          onUnseat={handleUnseat}
          onAutoSeat={handleAutoSeat}
          onSeatInFirstFree={handleSeatInFirstFree}
        />
      </div>
        </>
      )}

      {/* ── Pie comercial ─────────────────────────────────────────────────── */}
      <section className="flex flex-wrap items-center gap-3 rounded-[2px] border border-white/15 bg-[#0D0F14] p-5 print:hidden">
        <p className="max-w-[62ch] text-xs leading-relaxed text-[#C9C4B8]">
          El plano vive en tu navegador y en el enlace que generes. Guardarlo vinculado a tu fecha exige el depósito
          de <span className="tabular-nums font-semibold text-[#F4F1EA]">{depositEur} €</span>, deducible del total del evento.
        </p>
        <SovereignWhatsAppButton
          url={whatsappHref}
          category="Planificador de Mesas"
          className="ml-auto inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/[0.16] px-5 text-sm font-semibold text-[#F4F1EA] transition-colors duration-150 ease-out hover:border-white/40 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
        >
          Consultar por WhatsApp
        </SovereignWhatsAppButton>
      </section>

      <SeatingPrintSheet plan={plan} shapeLabel={SHAPE_LABEL} />
    </div>
  );
}
