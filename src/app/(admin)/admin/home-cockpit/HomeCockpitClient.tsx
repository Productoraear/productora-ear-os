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
      const res = await fetch('/api/home-acts', { cache: 'no-store' });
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

  const persistActImage = async (act: HomeAct, url: string) => {
    setUploadingActId(act.id);
    try {
      const res = await fetch('/api/admin/home-acts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: act.id, imageUrl: url }),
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
      const uploadRes = await fetch('/api/admin/media', { method: 'POST', body: fd });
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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-zinc-500">
            <Link href="/admin" className="hover:text-zinc-300 transition-colors">Admin</Link>
            <span>/</span>
            <span>Experiencia</span>
            <span>/</span>
            <span className="text-[#ecb613]">Home Cockpit Visual</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white uppercase mt-2">
            🏠 Cockpit de Experiencia Visual
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-1">
            Edita fotos, textos, orden y verticales del scroll de la Home sin tocar código.
            Cada guardado invalida la caché de Next.js para reflejo instantáneo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold border flex items-center gap-1.5 ${
              meta.mode === 'REAL'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
            }`}
            title={`probed=${meta.probed} · source=${meta.source}`}
          >
            {meta.mode === 'REAL' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <TriangleAlert className="w-3.5 h-3.5" />
            )}
            {meta.mode === 'REAL' ? 'PostgreSQL · modo REAL' : 'Almacén SIMULADO (JSON/fallback)'}
          </span>
          <button
            onClick={props.onRefresh}
            className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:border-[#ecb613]/50 transition-colors"
            title="Refrescar datos"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin text-[#ecb613]' : ''}`} />
          </button>
          <button
            onClick={props.onOpenCreate}
            className="px-4 py-2.5 rounded-xl bg-[#ecb613] hover:bg-[#d8a510] text-black font-bold text-xs flex items-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" /> Añadir Acto
          </button>
        </div>
      </div>

      {/* Aviso SIMULADO (AF-2 · disclaimer explícito) */}
      {meta.mode !== 'REAL' && (
        <div className="p-3 rounded-2xl bg-amber-500/5 border border-amber-500/20 text-[11px] font-mono text-amber-300/90">
          ⚠️ El almacén primario PostgreSQL no está disponible en esta estación. Los cambios se
          persisten en el JSON-SSOT respaldado (`.data/home-acts.json`) y la Home los muestra con
          la marca «SIMULADO». El modo REAL se restaura en cuanto la BD responde.
        </div>
      )}

      {notice && (
        <div
          className={`p-3 rounded-2xl border text-xs font-mono flex items-center justify-between gap-3 ${
            notice.kind === 'ok'
              ? 'bg-emerald-500/5 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/5 border-red-500/30 text-red-300'
          }`}
        >
          <span>{notice.text}</span>
          <button onClick={() => props.setNotice(null)} className="text-zinc-400 hover:text-white">
            <X className="w-4 h-4" />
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

      <div className="text-[10px] font-mono text-zinc-500">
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
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#09090d] border border-red-500/40 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wider">
              Eliminar Acto
            </h3>
            <p className="text-xs text-zinc-300">
              ¿Seguro que quieres eliminar este Acto del scroll? La acción es irreversible.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => props.setConfirmDelete(null)}
                className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs"
              >
                Cancelar
              </button>
              <button
                onClick={props.onDelete}
                className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs font-bold flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Eliminar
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
      className={`p-4 rounded-3xl border transition-all ${
        editing
          ? 'bg-[#0d0d12] border-[#ecb613]/60 shadow-[0_0_24px_rgba(236,182,19,0.12)]'
          : 'bg-[#09090d] border-white/10 hover:border-[#ecb613]/40'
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
        className={`relative w-full h-40 rounded-2xl overflow-hidden bg-zinc-900 border transition-colors ${
          dragOver ? 'border-[#ecb613] ring-2 ring-[#ecb613]/50' : 'border-white/5'
        }`}
      >
        <Image
          src={act.imageUrl}
          alt={act.title}
          fill
          unoptimized
          sizes="(max-width: 1280px) 50vw, 33vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        {uploadingImage ? (
          <div className="absolute inset-0 bg-black/75 flex items-center justify-center gap-2 text-xs font-mono text-[#ecb613]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Subiendo WebP…</span>
          </div>
        ) : null}
        <button
          type="button"
          onClick={onOpenMediaPicker}
          className="absolute bottom-2 right-2 z-10 inline-flex items-center gap-1 rounded-lg border border-[#ecb613]/50 bg-black/85 px-2.5 py-1.5 text-[10px] font-mono font-bold text-[#ecb613] hover:bg-[#ecb613] hover:text-black transition-colors"
        >
          <ImageIcon className="w-3 h-3" />
          <span>Reemplazar imagen</span>
        </button>
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/80 border border-[#ecb613]/40 text-[9px] font-mono text-[#ecb613] uppercase tracking-wider">
          ACTO {roman} · {act.verticalKey}
        </span>
        <span
          className={`absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-mono font-bold ${
            act.isActive
              ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
              : 'bg-zinc-800 border border-zinc-600 text-zinc-400'
          }`}
        >
          {act.isActive ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
          {act.isActive ? 'ACTIVO' : 'OCULTO'}
        </span>
        <div className="absolute bottom-2 left-2 right-2">
          <div className="text-[10px] font-mono text-[#ecb613] uppercase tracking-wider truncate">
            {act.badgeText ?? '—'}
          </div>
          <div className="text-xs font-bold text-white leading-tight line-clamp-2 mt-0.5">
            {act.title}
          </div>
        </div>
      </div>

      {/* Subtítulo y KPIs */}
      <p className="text-[11px] text-zinc-400 leading-relaxed mt-3 line-clamp-2">{act.subtitle}</p>
      <div className="flex flex-wrap gap-1.5 mt-2.5">
        {act.kpiMetrics.map((kpi, i) => (
          <span
            key={`${kpi.label}-${i}`}
            className="px-2 py-0.5 rounded-md bg-black/50 border border-white/10 text-[9px] font-mono text-zinc-300"
          >
            <span className="text-zinc-500">{kpi.label}: </span>
            <span className="text-[#f5d97a]">{kpi.value}</span>
          </span>
        ))}
      </div>

      {/* Enlace de destino (0 clics muertos · INV-09) */}
      <Link
        href={act.destinationUrl}
        target="_blank"
        className="mt-2.5 inline-flex items-center gap-1 text-[10px] font-mono text-zinc-500 hover:text-[#ecb613] transition-colors"
      >
        <ExternalLink className="w-3 h-3" />
        {act.destinationUrl}
      </Link>

      {/* Controles */}
      <div className="mt-3 pt-3 border-t border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <button
            onClick={() => onMove(-1)}
            disabled={index === 0}
            className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title="Subir en el scroll"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onMove(1)}
            disabled={index === total - 1}
            className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title="Bajar en el scroll"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <span className="text-[9px] font-mono text-zinc-600 ml-1">
            {index + 1}/{total}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onToggle}
            className={`p-1.5 rounded-lg border text-[10px] font-mono font-bold transition-colors ${
              act.isActive
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
            }`}
            title={act.isActive ? 'Desactivar acto' : 'Activar acto'}
          >
            {act.isActive ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-red-400/70 hover:text-red-300 hover:border-red-500/40 transition-colors"
            title="Eliminar acto"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onEdit}
            className="px-2.5 py-1.5 rounded-lg bg-[#ecb613]/15 border border-[#ecb613]/40 text-[#ecb613] text-[10px] font-mono font-bold hover:bg-[#ecb613]/25 flex items-center gap-1 transition-colors"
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
    'w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-white text-xs focus:outline-none focus:border-[#ecb613] placeholder-zinc-600';
  const labelClass = 'text-[10px] font-mono text-zinc-400 uppercase tracking-wider block mb-1';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
      <form
        onSubmit={onSave}
        className="bg-[#09090d] border border-[#ecb613]/40 rounded-3xl max-w-3xl w-full p-6 space-y-5 shadow-2xl my-8"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold font-mono text-white uppercase tracking-wider">
            {mode === 'create' ? '➕ Nuevo Acto' : `✏️ Editar Acto · ${form.title || 'sin título'}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors"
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
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => onUpdateForm('isActive', e.target.checked)}
                className="accent-[#ecb613]"
              />
              <span className="text-xs text-zinc-300">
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
              className="inline-flex items-center gap-1 rounded-lg border border-[#ecb613]/40 bg-[#ecb613]/10 px-2.5 py-1 text-[10px] font-mono font-bold text-[#ecb613] hover:bg-[#ecb613]/20"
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
          <div className="relative w-full h-32 rounded-xl overflow-hidden bg-zinc-950 border border-white/10 mt-2">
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
            className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-mono text-[#ecb613] hover:underline"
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
              className="text-[10px] font-mono text-[#ecb613] hover:text-white flex items-center gap-1"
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
                  className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-red-400/70 hover:text-red-300 disabled:opacity-30 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Acciones */}
        <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2 rounded-xl bg-[#ecb613] hover:bg-[#d8a510] text-black font-bold text-xs flex items-center gap-2 disabled:opacity-60 transition-colors"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Guardar y refrescar Home
          </button>
        </div>
      </form>
    </div>
  );
}




