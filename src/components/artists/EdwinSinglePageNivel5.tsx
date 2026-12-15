"use client";
import { useEffect, useState } from "react";
import { EdwinCurvedGallery } from "@/components/artists/EdwinCurvedGallery";
import { EdwinShowcaseStage } from "@/components/artists/EdwinShowcaseStage";
import { FICHA_EDWIN_AGUDELO_JERARQUICA as E } from "@/lib/artists/jerarquia-artistas-schema";
import { EDWIN_GALERIA_SEO, type GaleriaFotoSeo } from "@/lib/artists/edwin-galeria";
import { EDWIN_EQUIPO_PRENSA as P } from "@/lib/artists/edwin-equipo";
import { EDWIN_MANIFIESTO as M, EDWIN_OCASIONES_Y_FORMATOS as O, EDWIN_CULTURA_MARIACHI as C, EDWIN_PROYECTOS as PR } from "@/lib/artists/edwin-contenido-clasico";

export function EdwinSinglePageNivel5() {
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
  const hero = visibles[0];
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
    <section className="mx-auto max-w-6xl px-4 py-12 text-white space-y-10">
      <div className="grid md:grid-cols-2 gap-8 items-center">
        {hero && <img src={hero.src} alt={hero.alt} title={hero.title} className={`w-full rounded-2xl border border-[#ecb613]/40 object-cover aspect-[3/2] ${focalCls(hero.focal)}`} />}
        <div className="space-y-4">
          <p className="text-xs uppercase tracking-widest text-[#ecb613]">Proveedores → Artistas → Música → Mariachis</p>
          <h2 className="text-3xl font-bold">{E.nombre} · {E.rol}</h2>
          <p className="text-zinc-300">{E.titular}</p>
          <div className="rounded-xl bg-white/5 p-4 border border-white/10 space-y-2 text-sm text-zinc-200">
            {E.formulaTrabajo.map((t, i) => <p key={i}>{t}</p>)}
          </div>
          <p className="text-sm font-semibold text-emerald-400">{E.garantia}</p>
        </div>
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#ecb613]/40 bg-[#ecb613]/10 p-3 text-sm">
          <button onClick={() => setEdit(!edit)} className="rounded-lg bg-[#ecb613] px-3 py-1.5 font-bold text-black">
            {edit ? "Cerrar Editor Admin" : "Editor Visual Admin (Drag & Drop + Metadatos)"}
          </button>
          {edit && <button onClick={guardar} className="rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-black">Guardar cambios</button>}
          {msg && <span className="text-emerald-300">{msg}</span>}
        </div>
      )}

      {!edit && <EdwinCurvedGallery items={visibles} />}
      {!edit && <EdwinShowcaseStage />}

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
            className={`relative rounded-xl border overflow-hidden transition ${g.span === 2 ? "col-span-2" : ""} ${g.hidden ? "opacity-40" : ""} ${edit ? "cursor-grab active:cursor-grabbing" : ""} ${overIdx === i ? "border-[#ecb613] ring-2 ring-[#ecb613]" : "border-white/10"}`}
          >
            <img src={g.src} alt={g.alt} title={g.title} loading="lazy" className={`w-full h-52 object-cover pointer-events-none ${focalCls(g.focal)}`} />
            {!edit && g.caption && <figcaption className="bg-black/60 px-3 py-1.5 text-xs text-zinc-300">{g.caption}</figcaption>}
            {edit && (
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
            )}
          </figure>
        ))}
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#ecb613]">Comunicación y Prensa</p>
          <h3 className="text-xl font-bold mt-1">{P.nombre} · {P.cargo}</h3>
          <p className="text-sm text-zinc-300 mt-1 max-w-2xl">{P.descripcion}</p>
        </div>
        <a href={`tel:${P.telefono.replace(/\s+/g, "")}`} className="shrink-0 rounded-xl border border-[#ecb613]/40 bg-[#ecb613]/10 px-4 py-2.5 text-sm font-semibold text-[#ecb613]">{P.telefono}</a>
      </div>
            <div className="rounded-2xl border border-[#ecb613]/30 bg-white/5 p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div><p className="text-xs uppercase tracking-widest text-[#ecb613]">{M.lema}</p><h3 className="text-2xl font-bold mt-1">{M.titular}</h3><p className="text-sm text-zinc-300 mt-1">{M.subtitulo}</p></div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <a href="/dossier" className="rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20">Dossier</a>
            <a href="/contacto" className="rounded-lg bg-[#ecb613] px-3 py-2 text-black">{M.cta}</a>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-2 text-sm">
          {O.map((x) => <a key={x.titulo} href={x.href} className="rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 hover:border-[#ecb613]/60">{x.titulo}</a>)}
        </div>
        <div className="grid md:grid-cols-2 gap-6 text-xs text-zinc-300">
          <div><h4 className="font-bold text-[#ecb613] uppercase mb-2">Cultura del Mariachi</h4><ul className="grid grid-cols-2 gap-1.5">{C.map((t) => <li key={t}>• {t}</li>)}</ul></div>
          <div><h4 className="font-bold text-[#ecb613] uppercase mb-2">Proyectos y Accesos</h4><div className="flex flex-wrap gap-2 mb-3">{PR.map((p) => <span key={p} className="rounded-md bg-white/10 px-2.5 py-1">{p}</span>)}</div><div className="flex flex-wrap gap-3 text-zinc-400 underline"><a href="/espacio/login">Mi cuenta</a><a href="/checkout">Carrito / Finalizar compra</a><a href="/privacidad">Política de privacidad</a></div></div>
        </div>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </section>
  );
}