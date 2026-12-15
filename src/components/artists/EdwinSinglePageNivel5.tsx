"use client";
import { useEffect, useState } from "react";
import { EdwinCurvedGallery } from "@/components/artists/EdwinCurvedGallery";
import { EdwinShowcaseStage } from "@/components/artists/EdwinShowcaseStage";
import {
  FocusPullFrame,
  ScrollTelemetryRuler,
  ViewfinderCursor,
} from "@/components/ui/ViewfinderPrimitives";
import { FICHA_EDWIN_AGUDELO_JERARQUICA as E } from "@/lib/artists/jerarquia-artistas-schema";
import { EDWIN_GALERIA_SEO, type GaleriaFotoSeo } from "@/lib/artists/edwin-galeria";
import {
  DEFAULT_EDWIN_SHOWCASE_CONFIG,
  type ArtistShowcaseConfig,
} from "@/lib/schemas/artist-showcase-config";

interface EdwinSinglePageNivel5Props {
  initialConfig?: ArtistShowcaseConfig;
}

export function EdwinSinglePageNivel5({
  initialConfig = DEFAULT_EDWIN_SHOWCASE_CONFIG,
}: EdwinSinglePageNivel5Props) {
  const [items, setItems] = useState<GaleriaFotoSeo[]>([...EDWIN_GALERIA_SEO]);
  const [canEdit, setCanEdit] = useState(false);
  const [edit, setEdit] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch("/api/admin/edwin-galeria", { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : { canEdit: false }))
      .then((d) => setCanEdit(Boolean(d?.canEdit)))
      .catch(() => {});
  }, []);

  const visibles = edit ? items : items.filter((i) => !i.hidden);
  const heroSlot = initialConfig.slots.hero_cover;
  const hero = heroSlot?.visible
    ? {
        src: heroSlot.url,
        alt: heroSlot.alt,
        title: heroSlot.alt,
        focal: heroSlot.focalPoint,
        afLabel: heroSlot.afLockLabel,
      }
    : visibles[0]
    ? { ...visibles[0], afLabel: "AF Lock · 01" }
    : null;
  const chapter01 = initialConfig.chapters[0];
  const mover = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const n = [...items];
    const [m] = n.splice(from, 1);
    n.splice(to, 0, m);
    setItems(n);
  };
  const upd = (i: number, p: Partial<GaleriaFotoSeo>) => setItems(items.map((x, idx) => (idx === i ? { ...x, ...p } : x)));
  const guardar = async () => {
    setMsg("Guardando...");
    const r = await fetch("/api/admin/edwin-galeria", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    setMsg(r.ok ? "Guardado en codigo" : "Sin permisos de Admin");
  };
  const focalCls = (f?: string) => (f === "top" ? "object-top" : f === "bottom" ? "object-bottom" : "object-center");
  const ld = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: visibles.map((g, idx) => ({
      "@type": "ImageObject",
      position: idx + 1,
      contentUrl: "https://www.productoraear.com" + g.src,
      name: g.title,
      description: g.alt,
      ...(g.caption ? { caption: g.caption } : {}),
      ...(g.keywords ? { keywords: g.keywords } : {}),
    })),
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 text-white space-y-10">
      <ViewfinderCursor />
      <ScrollTelemetryRuler />
      <section id="interprete" aria-label="El Intérprete" className="grid md:grid-cols-2 gap-8 items-center">
        {hero && (
          <FocusPullFrame className="rounded-2xl border border-[#ecb613]/40 aspect-[3/2]" label={hero.afLabel}>
            <img src={hero.src} alt={hero.alt} title={hero.title} className={`w-full h-full object-cover ${focalCls(hero.focal)}`} />
          </FocusPullFrame>
        )}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
            <span>01 · {chapter01?.title ?? "El Intérprete"}</span>
            <span className="text-white/40">[STORY]</span>
            <span className="text-white/40">[CRAFTING]</span>
          </div>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#F4F1EA]">{E.nombre} · {E.rol}</h2>
          <p className="text-zinc-300">{chapter01?.subtitle || E.titular}</p>
          <div className="rounded-xl bg-white/5 p-4 border border-white/10 space-y-2 text-sm text-zinc-200">
            {chapter01?.storyText ? <p>{chapter01.storyText}</p> : null}
            {chapter01?.craftingText ? <p>{chapter01.craftingText}</p> : null}
          </div>
          <p className="text-sm font-semibold text-emerald-400">{E.garantia}</p>
        </div>
      </section>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#ecb613]/40 bg-[#ecb613]/10 p-3 text-sm">
          <button onClick={() => setEdit(!edit)} className="rounded-lg bg-[#ecb613] px-3 py-1.5 font-bold text-black">
            {edit ? "Cerrar Editor Admin" : "Editor Visual Admin (Drag & Drop + Metadatos)"}
          </button>
          {edit && <button onClick={guardar} className="rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-black">Guardar cambios</button>}
          {msg && <span className="text-emerald-300">{msg}</span>}
        </div>
      )}

      <EdwinShowcaseStage
        gallerySlot={!edit ? <EdwinCurvedGallery items={visibles} /> : null}
      />

      {edit && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {visibles.map((g, i) => (
            <figure
              key={g.src}
              draggable={edit}
              onDragStart={() => setDragIdx(i)}
              onDragOver={(e) => { if (edit) { e.preventDefault(); setOverIdx(i); } }}
              onDragLeave={() => setOverIdx(null)}
              onDrop={() => { if (edit && dragIdx !== null) mover(dragIdx, i); setDragIdx(null); setOverIdx(null); }}
              onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
              className={`relative rounded-xl border overflow-hidden transition ${g.span === 2 ? "col-span-2" : ""} ${g.hidden ? "opacity-40" : ""} cursor-grab active:cursor-grabbing ${overIdx === i ? "border-[#ecb613] ring-2 ring-[#ecb613]" : "border-white/10"}`}
            >
              <img src={g.src} alt={g.alt} title={g.title} loading="lazy" className={`w-full h-52 object-cover pointer-events-none ${focalCls(g.focal)}`} />
              <div className="bg-black/95 p-2 space-y-1.5 text-xs">
                <div className="flex flex-wrap gap-1">
                  <button onClick={() => mover(i, i - 1)} className="px-2 py-0.5 bg-white/10 rounded">←</button>
                  <button onClick={() => mover(i, i + 1)} className="px-2 py-0.5 bg-white/10 rounded">→</button>
                  <button onClick={() => upd(i, { span: g.span === 2 ? 1 : 2 })} className="px-2 py-0.5 bg-white/10 rounded">{g.span === 2 ? "2 Cols" : "1 Col"}</button>
                  <button onClick={() => upd(i, { focal: g.focal === "top" ? "center" : g.focal === "center" ? "bottom" : "top" })} className="px-2 py-0.5 bg-white/10 rounded">{g.focal || "center"}</button>
                  <button onClick={() => upd(i, { hidden: !g.hidden })} className="px-2 py-0.5 bg-red-500/30 rounded">{g.hidden ? "Mostrar" : "Ocultar"}</button>
                </div>
                <input value={g.title} onChange={(e) => upd(i, { title: e.target.value })} className="w-full rounded bg-white/10 px-1.5 py-0.5 text-white" placeholder="Title SEO" />
                <input value={g.alt} onChange={(e) => upd(i, { alt: e.target.value })} className="w-full rounded bg-white/10 px-1.5 py-0.5 text-zinc-200" placeholder="Alt SEO / GEO" />
                <input value={g.caption || ""} onChange={(e) => upd(i, { caption: e.target.value })} className="w-full rounded bg-white/10 px-1.5 py-0.5 text-zinc-300" placeholder="Pie de foto" />
                <input value={g.keywords || ""} onChange={(e) => upd(i, { keywords: e.target.value })} className="w-full rounded bg-white/10 px-1.5 py-0.5 text-zinc-400" placeholder="Keywords SEO" />
              </div>
            </figure>
          ))}
        </div>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </div>
  );
}