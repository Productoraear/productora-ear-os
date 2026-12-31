'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import {
  HOME_ACT_VERTICALS,
  HOME_ACT_VERTICAL_LABELS,
  type HomeAct,
  type HomeActKpiMetric,
  type HomeActVertical,
  type HomeActsSnapshot,
} from '@/lib/home-acts/home-acts-contract';
import type { HomeActInput } from '@/lib/home-acts/home-acts-store';
import DiviMediaPickerModal from '@/components/admin/DiviMediaPickerModal';

/**
 * 🏠 HOME COCKPIT CLIENT — GESTOR VISUAL DE ACTOS (DIRECTIVA CEO §1)
 * Previsualización en vivo, formulario de edición, controles de orden y switch
 * de activación. Cada guardado POSTea a /api/home-acts (persiste + revalidatePath('/')).
 */

interface ApiSnapshot extends HomeActsSnapshot {
  ok?: boolean;
}

type EditingState =
  | { mode: 'create' }
  | { mode: 'edit'; act: HomeAct }
  | { mode: 'closed' };

const EMPTY_FORM: HomeActInput = {
  verticalKey: 'musica',
  title: '',
  subtitle: '',
  badgeText: '',
  imageUrl: '/images/cinematic/acto-01-sala.webp',
  destinationUrl: '/universo/musica',
  kpiMetrics: [{ label: '', value: '' }],
  isActive: true,
};

function verticalOf(value: string): HomeActVertical {
  return (HOME_ACT_VERTICALS as readonly string[]).includes(value)
    ? (value as HomeActVertical)
    : 'musica';
}

/** Rótulo del numeral de Acto según orden (ACTO I..VII). */
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;

export function HomeCockpitClient({ initial }: { readonly initial: HomeActsSnapshot }) {
  const [acts, setActs] = useState<HomeAct[]>(initial.acts);
  const [meta, setMeta] = useState<Pick<HomeActsSnapshot, 'probed' | 'source' | 'mode'>>({
    probed: initial.probed,
    source: initial.source,
    mode: initial.mode,
  });
  const [editing, setEditing] = useState<EditingState>({ mode: 'closed' });
  const [form, setForm] = useState<HomeActInput>(EMPTY_FORM);
  const [saving, setSaving] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const res = await fetch('/api/home-acts', {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      const data = (await res.json()) as ApiSnapshot;
      if (res.ok && data.ok && Array.isArray(data.acts)) {
        setActs(data.acts);
        setMeta({ probed: data.probed, source: data.source, mode: data.mode });
      } else {
        setNotice({ kind: 'error', text: 'No se pudo sincronizar el almacén de actos.' });
      }
    } catch {
      setNotice({ kind: 'error', text: 'Error de red al sincronizar actos.' });
    }
  }, []);

  // Sincronización inicial contra el almacén canónico.
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const post = useCallback(
    async (body: unknown): Promise<boolean> => {
      setBusy(true);
      setNotice(null);
      try {
        const res = await fetch('/api/home-acts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(8000),
        });
        const data = (await res.json()) as ApiSnapshot;
        if (res.ok && data.ok && Array.isArray(data.acts)) {
          setActs(data.acts);
          setMeta({ probed: data.probed, source: data.source, mode: data.mode });
          return true;
        }
        const message = (data as { error?: string }).error ?? `HTTP ${res.status}`;
        setNotice({ kind: 'error', text: message });
        return false;
      } catch {
        setNotice({ kind: 'error', text: 'Error de red al guardar.' });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const handleSave = useCallback(
    async (event: React.FormEvent): Promise<void> => {
      event.preventDefault();
      setSaving(true);
      const kpiMetrics = form.kpiMetrics.filter((k) => k.label.trim().length > 0);
      const payload: HomeActInput = {
        ...form,
        id: editing.mode === 'edit' ? editing.act.id : undefined,
        verticalKey: verticalOf(form.verticalKey),
        badgeText: form.badgeText?.trim() || null,
        imageUrl: form.imageUrl.trim(),
        destinationUrl: form.destinationUrl.trim(),
        kpiMetrics: kpiMetrics.length > 0 ? kpiMetrics : [],
      };
      const saved = await post({ action: 'upsert', ...payload });
      setSaving(false);
      if (saved) {
        setNotice({ kind: 'ok', text: 'Acto guardado · la Home se ha refrescado en vivo.' });
        setEditing({ mode: 'closed' });
      }
    },
    [form, editing, post],
  );

  const handleToggle = useCallback(
    async (act: HomeAct): Promise<void> => {
      const ok = await post({ action: 'toggle', id: act.id, isActive: !act.isActive });
      if (ok) {
        setNotice({ kind: 'ok', text: act.isActive ? 'Acto desactivado.' : 'Acto activado.' });
      }
    },
    [post],
  );

  const handleMove = useCallback(
    async (act: HomeAct, delta: -1 | 1): Promise<void> => {
      const index = acts.findIndex((a) => a.id === act.id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= acts.length) return;
      const reordered = [...acts];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(target, 0, moved);
      setActs(reordered);
      const ok = await post({ action: 'reorder', ids: reordered.map((a) => a.id) });
      if (!ok) void refresh();
    },
    [acts, post, refresh],
  );

  const handleDelete = useCallback(async (): Promise<void> => {
    if (confirmDelete === null) return;
    const ok = await post({ action: 'delete', id: confirmDelete });
    if (ok) {
      setNotice({ kind: 'ok', text: 'Acto eliminado.' });
      setConfirmDelete(null);
      if (editing.mode === 'edit' && editing.act.id === confirmDelete) {
        setEditing({ mode: 'closed' });
      }
    }
  }, [confirmDelete, editing, post]);

  const openCreate = useCallback((): void => {
    setForm({ ...EMPTY_FORM, orderIndex: acts.length });
    setEditing({ mode: 'create' });
  }, [acts.length]);

  const openEdit = useCallback((act: HomeAct): void => {
    setForm({
      id: act.id,
      orderIndex: act.orderIndex,
      verticalKey: act.verticalKey,
      title: act.title,
      subtitle: act.subtitle,
      badgeText: act.badgeText ?? '',
      imageUrl: act.imageUrl,
      destinationUrl: act.destinationUrl,
      kpiMetrics: act.kpiMetrics.length > 0 ? act.kpiMetrics : [{ label: '', value: '' }],
      isActive: act.isActive,
    });
    setEditing({ mode: 'edit', act });
  }, []);

  const setKpiAt = useCallback((index: number, patch: Partial<HomeActKpiMetric>): void => {
    setForm((prev) => ({
      ...prev,
      kpiMetrics: prev.kpiMetrics.map((kpi, i) => (i === index ? { ...kpi, ...patch } : kpi)),
    }));
  }, []);

  const addKpiRow = useCallback((): void => {
    setForm((prev) => ({ ...prev, kpiMetrics: [...prev.kpiMetrics, { label: '', value: '' }] }));
  }, []);

  const removeKpiRow = useCallback((index: number): void => {
    setForm((prev) => ({
      ...prev,
      kpiMetrics: prev.kpiMetrics.filter((_, i) => i !== index),
    }));
  }, []);

  const updateForm = useCallback(
    <K extends keyof HomeActInput>(key: K, value: HomeActInput[K]): void => {
      setForm((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  return (
    <HomeCockpitView
      acts={acts}
      meta={meta}
      notice={notice}
      busy={busy}
      saving={saving}
      editing={editing}
      form={form}
      confirmDelete={confirmDelete}
      setNotice={setNotice}
      setConfirmDelete={setConfirmDelete}
      setEditing={setEditing}
      onRefresh={() => void refresh()}
      onSave={handleSave}
      onToggle={(act) => void handleToggle(act)}
      onMove={(act, delta) => void handleMove(act, delta)}
      onDelete={() => void handleDelete()}
      onOpenCreate={openCreate}
      onOpenEdit={openEdit}
      onUpdateForm={updateForm}
      setKpiAt={setKpiAt}
      addKpiRow={addKpiRow}
      removeKpiRow={removeKpiRow}
    />
  );
}

interface HomeCockpitViewProps {
  readonly acts: HomeAct[];
  readonly meta: { probed: boolean; source: 'live' | 'static'; mode: 'REAL' | 'SIMULADO' };
  readonly notice: { kind: 'ok' | 'error'; text: string } | null;
  readonly busy: boolean;
  readonly saving: boolean;
  readonly editing: EditingState;
  readonly form: HomeActInput;
  readonly confirmDelete: string | null;
  readonly setNotice: (n: { kind: 'ok' | 'error'; text: string } | null) => void;
  readonly setConfirmDelete: (id: string | null) => void;
  readonly setEditing: (e: EditingState) => void;
  readonly onRefresh: () => void;
  readonly onSave: (e: React.FormEvent) => Promise<void>;
  readonly onToggle: (act: HomeAct) => void;
  readonly onMove: (act: HomeAct, delta: -1 | 1) => void;
  readonly onDelete: () => void;
  readonly onOpenCreate: () => void;
  readonly onOpenEdit: (act: HomeAct) => void;
  readonly onUpdateForm: <K extends keyof HomeActInput>(key: K, value: HomeActInput[K]) => void;
  readonly setKpiAt: (index: number, patch: Partial<HomeActKpiMetric>) => void;
  readonly addKpiRow: () => void;
  readonly removeKpiRow: (index: number) => void;
}

function HomeCockpitView(props: HomeCockpitViewProps) {
  const { acts, meta, notice, busy, saving, editing, form, confirmDelete } = props;
  const visibleActs = acts.filter((act) => act.isActive);
  const [mediaTarget, setMediaTarget] = useState<
    { mode: 'form' } | { mode: 'card'; act: HomeAct } | null
  >(null);
  const [uploadingActId, setUploadingActId] = useState<string | null>(null);
  const [editorialFlags, setEditorialFlags] = useState<{
    showQuickSearch: boolean;
    showFeaturedFilm: boolean;
    showParallaxJourney: boolean;
  }>({
    showQuickSearch: true,
    showFeaturedFilm: true,
    showParallaxJourney: true,
  });
  const [flagsLoaded, setFlagsLoaded] = useState(false);
  const [savingFlag, setSavingFlag] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadFlags() {
      try {
        const res = await fetch('/api/admin/vareno-config', {
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          ok?: boolean;
          config?: Partial<typeof editorialFlags>;
          data?: Partial<typeof editorialFlags>;
        };
        const cfg = json.config ?? json.data;
        if (active && cfg) {
          setEditorialFlags({
            showQuickSearch: Boolean(cfg.showQuickSearch ?? true),
            showFeaturedFilm: Boolean(cfg.showFeaturedFilm ?? true),
            showParallaxJourney: Boolean(cfg.showParallaxJourney ?? true),
          });
          setFlagsLoaded(true);
        }
      } catch {
        // Keep defaults gracefully
      }
    }
    void loadFlags();
    return () => {
      active = false;
    };
  }, []);

  const toggleEditorialFlag = async (
    key: 'showQuickSearch' | 'showFeaturedFilm' | 'showParallaxJourney',
    label: string,
  ) => {
    const nextValue = !editorialFlags[key];
    setSavingFlag(key);
    props.setNotice(null);
    try {
      const res = await fetch('/api/admin/vareno-config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: nextValue }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        props.setNotice({ kind: 'error', text: `No se pudo actualizar "${label}".` });
        return;
      }
      setEditorialFlags((prev) => ({ ...prev, [key]: nextValue }));
      props.setNotice({
        kind: 'ok',
        text: `"${label}" ${nextValue ? 'activado' : 'ocultado'} · portada revalidada en vivo.`,
      });
    } catch {
      props.setNotice({ kind: 'error', text: 'Error de red al guardar el ajuste editorial.' });
    } finally {
      setSavingFlag(null);
    }
  };

  const persistActImage = async (act: HomeAct, url: string) => {
    setUploadingActId(act.id);
    try {
      const res = await fetch('/api/admin/home-acts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: act.id, imageUrl: url }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        props.setNotice({
          kind: 'error',
          text: body.error ?? 'Error al actualizar la imagen del acto.',
        });
        return;
      }
      props.setNotice({
        kind: 'ok',
        text: `Imagen de "${act.title}" actualizada a ${url}`,
      });
      props.onRefresh();
    } catch {
      props.setNotice({ kind: 'error', text: 'Error de red al guardar imagen del acto.' });
    } finally {
      setUploadingActId(null);
    }
  };

  const handleDirectDropOnCard = async (act: HomeAct, file: File) => {
    setUploadingActId(act.id);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const uploadRes = await fetch('/api/admin/media', {
        method: 'POST',
        body: fd,
        signal: AbortSignal.timeout(8000),
      });
      const uploadBody = (await uploadRes.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!uploadRes.ok || !uploadBody.url) {
        props.setNotice({
          kind: 'error',
          text: uploadBody.error ?? 'No se pudo subir la imagen al servidor.',
        });
        return;
      }
      await persistActImage(act, uploadBody.url);
    } catch {
      props.setNotice({ kind: 'error', text: 'Error de red al subir imagen.' });
    } finally {
      setUploadingActId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* Cabecera */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-black/10 pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#E5412D]">
            Control Editorial en Vivo
          </p>
          <h2 className="mt-1 font-sans font-semibold text-2xl sm:text-3xl font-normal uppercase tracking-[-0.02em] text-[#050609]">
            Gestor Visual de Portada
          </h2>
          <p className="text-xs font-sans text-[#52565E] mt-1">
            Edita fotos, textos, orden y visibilidad de la portada sin tocar código. Cada cambio actualiza la portada en vivo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`px-3 py-1.5 rounded-[2px] text-[11px] font-mono uppercase tracking-[0.06em] border flex items-center gap-1.5 ${
              meta.mode === 'REAL'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-[#FFEEC8]/40 border-[#E5412D]/25 text-[#050609]'
            }`}
          >
            {meta.mode === 'REAL' ? (
              <CheckCircle2 strokeWidth={1.5} className="w-3.5 h-3.5" />
            ) : (
              <TriangleAlert strokeWidth={1.5} className="w-3.5 h-3.5" />
            )}
            {meta.mode === 'REAL' ? 'Base de datos · en vivo' : 'Respaldo local temporal'}
          </span>
          <button
            type="button"
            onClick={props.onRefresh}
            className="p-2.5 rounded-[2px] bg-[#F9F9F9] border border-black/10 text-[#52565E] hover:text-[#050609] hover:border-[#E5412D] transition-colors cursor-pointer"
            title="Refrescar datos"
            aria-label="Refrescar datos"
          >
            <RefreshCw strokeWidth={1.5} className={`w-4 h-4 ${busy ? 'animate-spin text-[#E5412D]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={props.onOpenCreate}
            className="px-4 py-2.5 rounded-[2px] bg-[#E5412D] hover:bg-[#c93624] text-[#FFFFFF] font-mono uppercase tracking-[0.08em] text-xs flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus strokeWidth={1.5} className="w-4 h-4" /> Añadir Acto
          </button>
        </div>
      </div>

      {/* Controles en Vivo de Bloques de Portada */}
      <section
        aria-label="Controles en vivo de bloques editoriales"
        className="rounded-none border border-black/10 bg-[#F9F9F9] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 pb-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#E5412D]">
              Interruptores de Portada
            </p>
            <h3 className="mt-0.5 font-sans font-semibold text-xl font-normal uppercase tracking-[-0.02em] text-[#050609]">
              Bloques Visibles en Vivo
            </h3>
          </div>
          <span className="rounded-[2px] border border-black/10 bg-[#FFFFFF] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#52565E]">
            {flagsLoaded ? 'Sincronizado con portada' : 'Cargando estado...'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {(
            [
              {
                key: 'showQuickSearch',
                title: 'Buscador rápido',
                desc: 'Muestra la barra de búsqueda directa en la parte superior.',
              },
              {
                key: 'showFeaturedFilm',
                title: 'Película editorial',
                desc: 'Activa la pieza audiovisual destacada de apertura.',
              },
              {
                key: 'showParallaxJourney',
                title: 'Recorrido 4 actos',
                desc: 'Despliega el recorrido interactivo de producción.',
              },
            ] as const
          ).map((item) => {
            const active = editorialFlags[item.key];
            const isSaving = savingFlag === item.key;
            return (
              <div
                key={item.key}
                className="flex flex-col justify-between gap-3 rounded-none border border-black/10 bg-[#FFFFFF] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs uppercase tracking-[0.06em] text-[#050609]">
                      {item.title}
                    </span>
                    <span
                      className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                        active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-black/10 bg-[#F9F9F9] text-[#52565E]'
                      }`}
                    >
                      {active ? 'ACTIVO' : 'OCULTO'}
                    </span>
                  </div>
                  <p className="mt-1.5 font-sans text-xs text-[#52565E]">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  disabled={isSaving}
                  onClick={() => void toggleEditorialFlag(item.key, item.title)}
                  className={`inline-flex h-8 w-full items-center justify-center gap-2 rounded-[2px] border font-mono text-[11px] uppercase tracking-[0.08em] transition-colors cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'border-[#050609] bg-[#050609] text-[#FFFFFF] hover:bg-[#E5412D] hover:border-[#E5412D]'
                      : 'border-black/10 bg-[#F9F9F9] text-[#050609] hover:border-[#E5412D]'
                  }`}
                >
                  {isSaving ? <Loader2 strokeWidth={1.5} className="h-3.5 w-3.5 animate-spin" /> : null}
                  {active ? 'Ocultar bloque' : 'Activar bloque'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Aviso respaldo temporal */}
      {meta.mode !== 'REAL' && (
        <div className="p-3 rounded-none bg-[#FFEEC8]/35 border border-[#E5412D]/25 font-mono text-[11px] text-[#050609]">
          La base de datos principal no responde en esta estación. Los cambios se guardan en un respaldo local temporal y se reflejan en la portada.
        </div>
      )}

      {notice && (
        <div
          className={`p-3 rounded-none border text-xs font-mono flex items-center justify-between gap-3 ${
            notice.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-[#E5412D]/10 border-[#E5412D]/40 text-[#050609]'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => props.setNotice(null)} className="text-[#52565E] hover:text-[#050609]">
            <X strokeWidth={1.5} className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Grid de Actos */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {acts.map((act, index) => (
          <ActCard
            key={act.id}
            act={act}
            index={index}
            total={acts.length}
            roman={ROMAN[index] ?? String(index + 1)}
            editing={editing.mode === 'edit' && editing.act.id === act.id}
            onEdit={() => props.onOpenEdit(act)}
            onToggle={() => props.onToggle(act)}
            onMove={(delta) => props.onMove(act, delta)}
            onDelete={() => props.setConfirmDelete(act.id)}
            onOpenMediaPicker={() => setMediaTarget({ mode: 'card', act })}
            onDirectDropImage={(file) => void handleDirectDropOnCard(act, file)}
            uploadingImage={uploadingActId === act.id}
          />
        ))}
      </div>

      <div className="text-[10px] font-mono text-[#52565E]">
        {visibleActs.length} de {acts.length} actos visibles en la Home · el orden del grid es el
        orden del scroll (acto 1 arriba-izquierda).
      </div>

      {/* Editor */}
      {editing.mode !== 'closed' && (
        <ActEditor
          form={form}
          mode={editing.mode}
          busy={busy || saving}
          onSave={props.onSave}
          onClose={() => props.setEditing({ mode: 'closed' })}
          onUpdateForm={props.onUpdateForm}
          setKpiAt={props.setKpiAt}
          addKpiRow={props.addKpiRow}
          removeKpiRow={props.removeKpiRow}
          onOpenMediaPicker={() => setMediaTarget({ mode: 'form' })}
        />
      )}

      <DiviMediaPickerModal
        isOpen={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        currentUrl={
          mediaTarget?.mode === 'card' ? mediaTarget.act.imageUrl : form.imageUrl
        }
        onSelect={(newUrl) => {
          if (!mediaTarget) return;
          if (mediaTarget.mode === 'form') {
            props.onUpdateForm('imageUrl', newUrl);
          } else {
            void persistActImage(mediaTarget.act, newUrl);
          }
          setMediaTarget(null);
        }}
      />

      {/* Confirmación de borrado */}
      {confirmDelete !== null && (
        <div className="fixed inset-0 z-50 bg-[#050609]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#E5412D]/45 rounded-none max-w-md w-full p-6 space-y-4">
            <h3 className="font-sans font-semibold text-xl font-normal text-[#050609] uppercase tracking-[-0.01em]">
              Eliminar Acto
            </h3>
            <p className="text-xs text-[#52565E]">
              ¿Seguro que quieres eliminar este Acto del scroll? La acción es irreversible.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => props.setConfirmDelete(null)}
                className="px-4 py-2 rounded-[2px] bg-[#F9F9F9] border border-black/10 hover:border-[#E5412D]/40 text-[#050609] text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={props.onDelete}
                className="px-4 py-2 rounded-[2px] bg-[#E5412D] hover:bg-[#c93624] text-[#FFFFFF] text-xs font-mono uppercase tracking-[0.06em] flex items-center gap-1.5"
              >
                <Trash2 strokeWidth={1.5} className="w-3.5 h-3.5" /> Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ActCard({
  act,
  index,
  total,
  roman,
  editing,
  onEdit,
  onToggle,
  onMove,
  onDelete,
  onOpenMediaPicker,
  onDirectDropImage,
  uploadingImage,
}: {
  readonly act: HomeAct;
  readonly index: number;
  readonly total: number;
  readonly roman: string;
  readonly editing: boolean;
  readonly onEdit: () => void;
  readonly onToggle: () => void;
  readonly onMove: (delta: -1 | 1) => void;
  readonly onDelete: () => void;
  readonly onOpenMediaPicker: () => void;
  readonly onDirectDropImage: (file: File) => void;
  readonly uploadingImage: boolean;
}) {
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      className={`p-4 rounded-none border transition-colors ${
        editing
          ? 'bg-[#FFFFFF] border-[#E5412D]'
          : 'bg-[#FFFFFF] border-black/10 hover:border-[#E5412D]'
      } ${act.isActive ? '' : 'opacity-55'}`}
    >
      {/* Previsualización de la tarjeta del Acto + Dropzone directa */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onDirectDropImage(file);
        }}
        className={`ear-focus-pull-frame group relative w-full h-40 rounded-none overflow-hidden bg-[#F9F9F9] border transition-colors ${
          dragOver ? 'border-[#E5412D]' : 'border-black/10'
        }`}
        data-focus-pull-frame="true"
        data-focused="true"
      >
        <Image
          src={act.imageUrl}
          alt={act.title}
          fill
          unoptimized
          sizes="(max-width: 1280px) 50vw, 33vw"
          className="ear-focus-media object-cover"
          style={{ filter: 'none' }}
        />
        <div aria-hidden="true" className="ear-focus-shade pointer-events-none absolute inset-0 bg-[#050609]/30" />
        <div
          aria-hidden="true"
          className="ear-focus-reticle pointer-events-none absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-none"
        >
          <span className="absolute left-0 top-0 h-2.5 w-2.5 border-l border-t border-[#FFEEC8]" />
          <span className="absolute right-0 top-0 h-2.5 w-2.5 border-r border-t border-[#FFEEC8]" />
          <span className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l border-[#FFEEC8]" />
          <span className="absolute bottom-0 right-0 h-2.5 w-2.5 border-b border-r border-[#FFEEC8]" />
          <span className="h-1 w-1 rounded-none bg-[#FFEEC8]" />
        </div>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2 top-8 rounded-[2px] border border-[#FFEEC8]/75 bg-[#050609]/85 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[#FFEEC8] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        >
          AF LOCK
        </span>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050609]/70 via-transparent to-transparent" />
        {uploadingImage ? (
          <div className="absolute inset-0 bg-black/75 flex items-center justify-center gap-2 text-xs font-mono text-[#E5412D]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Subiendo WebP…</span>
          </div>
        ) : null}
        <button
          type="button"
          onClick={onOpenMediaPicker}
          className="absolute bottom-2 right-2 z-10 inline-flex items-center gap-1 rounded-[2px] border border-[#E5412D] bg-black/85 px-2.5 py-1.5 text-[10px] font-mono font-bold text-[#E5412D] hover:bg-[#E5412D] hover:text-[#FFFFFF] transition-colors"
        >
          <ImageIcon className="w-3 h-3" />
          <span>Reemplazar imagen</span>
        </button>
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-[2px] bg-[#050609]/80 border border-[#E5412D]/40 text-[9px] font-mono text-[#E5412D] uppercase tracking-wider">
          ACTO {roman} · {act.verticalKey}
        </span>
        <span
          className={`absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-[2px] text-[9px] font-mono font-bold ${
            act.isActive
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
              : 'bg-[#EFEFEF] border border-black/15 text-[#52565E]'
          }`}
        >
          {act.isActive ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
          {act.isActive ? 'ACTIVO' : 'OCULTO'}
        </span>
        <div className="absolute bottom-2 left-2 right-2">
          <div className="text-[10px] font-mono text-[#E5412D] uppercase tracking-wider truncate">
            {act.badgeText ?? '—'}
          </div>
          <div className="text-xs font-bold text-[#050609] leading-tight line-clamp-2 mt-0.5">
            {act.title}
          </div>
        </div>
      </div>

      {/* Subtítulo y KPIs */}
      <p className="text-[11px] text-[#52565E] leading-relaxed mt-3 line-clamp-2">{act.subtitle}</p>
      <div className="flex flex-wrap gap-1.5 mt-2.5">
        {act.kpiMetrics.map((kpi, i) => (
          <span
            key={`${kpi.label}-${i}`}
            className="px-2 py-0.5 rounded-[2px] bg-[#F9F9F9] border border-black/10 text-[9px] font-mono text-[#050609]"
          >
            <span className="text-[#52565E]">{kpi.label}: </span>
            <span className="text-[#E5412D]">{kpi.value}</span>
          </span>
        ))}
      </div>

      {/* Enlace de destino (0 clics muertos · INV-09) */}
      <Link
        href={act.destinationUrl}
        target="_blank"
        className="mt-2.5 inline-flex items-center gap-1 text-[10px] font-mono text-[#52565E] hover:text-[#E5412D] transition-colors"
      >
        <ExternalLink className="w-3 h-3" />
        {act.destinationUrl}
      </Link>

      {/* Controles */}
      <div className="mt-3 pt-3 border-t border-black/10 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <button
            onClick={() => onMove(-1)}
            disabled={index === 0}
            className="p-1.5 rounded-[2px] bg-[#F9F9F9] border border-black/10 text-[#52565E] hover:text-[#050609] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title="Subir en el scroll"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onMove(1)}
            disabled={index === total - 1}
            className="p-1.5 rounded-[2px] bg-[#F9F9F9] border border-black/10 text-[#52565E] hover:text-[#050609] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title="Bajar en el scroll"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <span className="text-[9px] font-mono text-[#52565E] ml-1">
            {index + 1}/{total}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onToggle}
            className={`p-1.5 rounded-[2px] border text-[10px] font-mono font-bold transition-colors ${
              act.isActive
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                : 'bg-[#F9F9F9] border-black/15 text-[#52565E] hover:text-[#050609]'
            }`}
            title={act.isActive ? 'Desactivar acto' : 'Activar acto'}
          >
            {act.isActive ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 rounded-[2px] bg-[#F9F9F9] border border-black/10 text-red-400/70 hover:text-red-300 hover:border-red-500/40 transition-colors"
            title="Eliminar acto"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onEdit}
            className="px-2.5 py-1.5 rounded-[2px] bg-[#050609] border border-[#050609] text-[#FFFFFF] text-[10px] font-mono font-bold hover:bg-[#FFEEC8]/25 flex items-center gap-1 transition-colors"
          >
            <Pencil className="w-3 h-3" /> Editar
          </button>
        </div>
      </div>
    </div>
  );
}

function ActEditor({
  form,
  mode,
  busy,
  onSave,
  onClose,
  onUpdateForm,
  setKpiAt,
  addKpiRow,
  removeKpiRow,
  onOpenMediaPicker,
}: {
  readonly form: HomeActInput;
  readonly mode: 'create' | 'edit';
  readonly busy: boolean;
  readonly onSave: (e: React.FormEvent) => Promise<void>;
  readonly onClose: () => void;
  readonly onUpdateForm: <K extends keyof HomeActInput>(key: K, value: HomeActInput[K]) => void;
  readonly setKpiAt: (index: number, patch: Partial<HomeActKpiMetric>) => void;
  readonly addKpiRow: () => void;
  readonly removeKpiRow: (index: number) => void;
  readonly onOpenMediaPicker: () => void;
}) {
  const inputClass =
    'w-full px-3 py-2 rounded-[2px] bg-[#F9F9F9] border border-black/10 text-[#050609] text-xs focus:outline-none focus:border-[#E5412D] placeholder-[#BDBAB3]/50';
  const labelClass = 'text-[10px] font-mono text-[#52565E] uppercase tracking-[0.08em] block mb-1';

  return (
    <div className="fixed inset-0 z-50 bg-[#050609]/45 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
      <form
        onSubmit={onSave}
        className="bg-[#FFFFFF] border border-black/10 rounded-none max-w-3xl w-full p-6 space-y-5 shadow-2xl my-8"
      >
        <div className="flex items-center justify-between border-b border-black/10 pb-3">
          <h2 className="font-sans font-semibold text-xl font-normal text-[#050609] uppercase tracking-[-0.02em]">
            {mode === 'create' ? 'Nuevo Acto' : `Editar Acto · ${form.title || 'sin título'}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[2px] text-[#52565E] hover:text-[#050609] hover:bg-[#F9F9F9] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Vertical + activación */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Vertical / Gremio</label>
            <select
              value={form.verticalKey}
              onChange={(e) => onUpdateForm('verticalKey', verticalOf(e.target.value))}
              className={inputClass}
            >
              {HOME_ACT_VERTICALS.map((vertical) => (
                <option key={vertical} value={vertical}>
                  {HOME_ACT_VERTICAL_LABELS[vertical]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Estado</label>
            <label className="flex items-center gap-2 px-3 py-2 rounded-[2px] bg-[#F9F9F9] border border-black/10 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => onUpdateForm('isActive', e.target.checked)}
                className="accent-[#FFEEC8]"
              />
              <span className="text-xs text-[#050609]">
                {form.isActive ? 'Activo (visible en la Home)' : 'Inactivo (oculto en la Home)'}
              </span>
            </label>
          </div>
        </div>

        {/* Título + badge */}
        <div>
          <label className={labelClass}>Titular de Impacto (ACTO I · …)</label>
          <input
            value={form.title}
            onChange={(e) => onUpdateForm('title', e.target.value)}
            placeholder="ACTO I · MÚSICA & ESPECTÁCULOS"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Badge (ej. «Paciente Cero · Voz Lírica de Gala»)</label>
          <input
            value={form.badgeText ?? ''}
            onChange={(e) => onUpdateForm('badgeText', e.target.value)}
            placeholder="Paciente Cero · Voz Lírica de Gala"
            className={inputClass}
          />
        </div>

        {/* Subtítulo */}
        <div>
          <label className={labelClass}>Copy emocional de valor</label>
          <textarea
            value={form.subtitle}
            onChange={(e) => onUpdateForm('subtitle', e.target.value)}
            rows={3}
            placeholder="Describe el universo de esta vertical…"
            className={`${inputClass} resize-none`}
          />
        </div>

        {/* Imagen */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className={`${labelClass} mb-0`}>Imagen (ruta local /images/…, alta resolución)</label>
            <button
              type="button"
              onClick={onOpenMediaPicker}
              className="inline-flex items-center gap-1 rounded-[2px] border border-[#E5412D]/40 bg-[#FFEEC8]/10 px-2.5 py-1 text-[10px] font-mono font-bold text-[#E5412D] hover:bg-[#FFEEC8]/20"
            >
              <ImageIcon className="w-3 h-3" />
              <span>Reemplazar imagen</span>
            </button>
          </div>
          <input
            value={form.imageUrl}
            onChange={(e) => onUpdateForm('imageUrl', e.target.value)}
            placeholder="/images/banana/mariachi_gala_sunset.jpg"
            className={inputClass}
          />
          <div className="relative w-full h-32 rounded-[2px] overflow-hidden bg-[#F9F9F9] border border-black/10 mt-2">
            <Image
              src={form.imageUrl || '/images/cinematic/acto-01-sala.webp'}
              alt="Previsualización"
              fill
              unoptimized
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        </div>

        {/* Destino */}
        <div>
          <label className={labelClass}>
            Ruta del portal (destino del botón «Explorar Universo»)
          </label>
          <input
            value={form.destinationUrl}
            onChange={(e) => onUpdateForm('destinationUrl', e.target.value)}
            placeholder="/universo/musica"
            className={inputClass}
          />
          <Link
            href={form.destinationUrl}
            target="_blank"
            className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-mono text-[#E5412D] hover:underline"
          >
            <ExternalLink className="w-3 h-3" /> Comprobar portal
          </Link>
        </div>

        {/* KPIs */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className={labelClass}>Métricas (label · valor)</label>
            <button
              type="button"
              onClick={addKpiRow}
              className="text-[10px] font-mono text-[#E5412D] hover:text-[#050609] flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Añadir métrica
            </button>
          </div>
          <div className="space-y-2">
            {form.kpiMetrics.map((kpi, i) => (
              <div key={`${i}-${kpi.label}`} className="flex items-center gap-2">
                <input
                  value={kpi.label}
                  onChange={(e) => setKpiAt(i, { label: e.target.value })}
                  placeholder="Label (ej. Tarifa base)"
                  className={`${inputClass} flex-1`}
                />
                <input
                  value={kpi.value}
                  onChange={(e) => setKpiAt(i, { value: e.target.value })}
                  placeholder="Valor (ej. 350,00 €)"
                  className={`${inputClass} flex-1`}
                />
                <button
                  type="button"
                  onClick={() => removeKpiRow(i)}
                  disabled={form.kpiMetrics.length <= 1}
                  className="p-2 rounded-[2px] bg-[#F9F9F9] border border-black/10 text-red-400/70 hover:text-red-300 disabled:opacity-30 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Acciones */}
        <div className="pt-3 border-t border-black/10 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[2px] bg-[#F9F9F9] hover:bg-[#EFEFEF] text-[#050609] text-xs"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2 rounded-[2px] bg-[#E5412D] hover:bg-[#c93624] text-[#FFFFFF] font-mono uppercase tracking-[0.06em] text-xs flex items-center gap-2 disabled:opacity-60 transition-colors"
          >
            {busy ? <Loader2 strokeWidth={1.5} className="w-4 h-4 animate-spin" /> : <Save strokeWidth={1.5} className="w-4 h-4" />}
            Guardar y refrescar portada
          </button>
        </div>
      </form>
    </div>
  );
}




