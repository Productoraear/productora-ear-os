'use client';

import { useEffect, useState } from 'react';
import { EdwinCurvedGallery } from '@/components/artists/EdwinCurvedGallery';
import { EdwinShowcaseStage } from '@/components/artists/EdwinShowcaseStage';
import {
  FocusPullFrame,
  ScrollTelemetryRuler,
} from '@/components/ui/ViewfinderPrimitives';
import { FICHA_EDWIN_AGUDELO_JERARQUICA as E } from '@/lib/artists/jerarquia-artistas-schema';
import { EDWIN_GALERIA_SEO, type GaleriaFotoSeo } from '@/lib/artists/edwin-galeria';
import {
  DEFAULT_EDWIN_SHOWCASE_CONFIG,
  type ArtistShowcaseConfig,
} from '@/lib/schemas/artist-showcase-config';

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
  const [msg, setMsg] = useState('');

  useEffect(() => {
    fetch('/api/admin/edwin-galeria', { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : { canEdit: false }))
      .then((d) => setCanEdit(Boolean(d?.canEdit)))
      .catch(() => {});
  }, []);

  const visibles = edit ? items : items.filter((i) => !i.hidden);
  const curatedGallery = visibles.slice(0, 12);
  const chapter01 = initialConfig.chapters[0];

  const mover = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const n = [...items];
    const [m] = n.splice(from, 1);
    n.splice(to, 0, m);
    setItems(n);
  };
  const upd = (i: number, p: Partial<GaleriaFotoSeo>) =>
    setItems(items.map((x, idx) => (idx === i ? { ...x, ...p } : x)));
  const guardar = async () => {
    setMsg('Guardando...');
    const r = await fetch('/api/admin/edwin-galeria', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
      signal: AbortSignal.timeout(8000),
    });
    setMsg(r.ok ? 'Guardado correctamente' : 'Sin permisos de Admin');
  };
  const focalCls = (f?: string) =>
    f === 'top' ? 'object-top' : f === 'bottom' ? 'object-bottom' : 'object-center';

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: visibles.map((g, idx) => ({
      '@type': 'ImageObject',
      position: idx + 1,
      contentUrl: 'https://www.productoraear.com' + g.src,
      name: g.title,
      description: g.alt,
      ...(g.caption ? { caption: g.caption } : {}),
      ...(g.keywords ? { keywords: g.keywords } : {}),
    })),
  };

  return (
    <div id="top" className="bg-[#080807] text-[#F4F1EA]">
      <ScrollTelemetryRuler
        sectionIds={['interprete', 'escenario', 'formatos', 'archivo', 'contratacion']}
      />

      {/* HERO FULL-BLEED LIMPIO (PORTADA FIJA 07, SIN CALCULADORA TAPANDO LA FOTO) */}
      <section
        aria-label="Portada oficial de Edwin Agudelo"
        className="relative min-h-[min(64svh,540px)] w-full overflow-hidden border-b border-white/10 bg-[#080807]"
      >
        <img
          src="/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-07.webp"
          alt="Edwin Agudelo en directo con mariachi de gala"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-60"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#080807] via-[#080807]/45 to-[#080807]/65"
        />
        <div className="relative z-10 mx-auto flex min-h-[min(64svh,540px)] max-w-6xl flex-col justify-end px-6 py-10 sm:px-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#FFEEC8]">
            Roster Oficial · Productora EAR
          </p>
          <h1 className="mt-2 font-serif text-5xl sm:text-7xl leading-[0.95] text-[#F4F1EA]">
            {E.nombre}
          </h1>
          <p className="mt-3 max-w-2xl text-sm sm:text-base text-[#BDBAB3]">
            {chapter01?.subtitle || E.titular}
          </p>
        </div>
      </section>

      {/* Navegación editorial por anclas directas (INDIGO) */}
      <nav
        aria-label="Capítulos de Edwin Agudelo"
        className="border-b border-white/10 bg-[#080807] px-4 py-3"
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#BDBAB3]">
          <div className="flex flex-wrap items-center gap-4">
            <a href="#interprete" className="hover:text-[#FFEEC8] transition-colors">01 Intérprete</a>
            <a href="#escenario" className="hover:text-[#FFEEC8] transition-colors">02 Escenario</a>
            <a href="#formatos" className="hover:text-[#FFEEC8] transition-colors">03 Formatos</a>
            <a href="#archivo" className="hover:text-[#FFEEC8] transition-colors">04 Archivo</a>
            <a href="#contratacion" className="text-[#FFEEC8] hover:text-[#FFEEC8] transition-colors">05 Contratación</a>
          </div>
          <a href="#top" className="hover:text-[#FFEEC8] transition-colors">↑ Arriba</a>
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-4 py-12 space-y-16">
        {/* CAPÍTULO 01 · EL INTÉRPRETE ([STORY] foto 10 a la derecha + [CRAFTING] foto 14 a la izquierda) */}
        <section id="interprete" aria-label="01 El Intérprete" className="space-y-12">
          <div className="border-b border-white/10 pb-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
              01 · {chapter01?.title ?? 'El Intérprete'}
            </p>
            <h2 className="mt-1 font-serif text-3xl sm:text-4xl text-[#F4F1EA]">
              Propósito artístico y puesta en escena
            </h2>
          </div>

          {/* [STORY] · Foto 10 a la derecha */}
          <div className="grid gap-8 md:grid-cols-2 items-center">
            <div className="space-y-4">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
                [STORY] · Identidad y trayectoria
              </span>
              <h3 className="font-serif text-2xl sm:text-3xl text-[#F4F1EA]">
                Voz lírica, raíz mariachi y dirección empresarial
              </h3>
              <p className="text-sm leading-relaxed text-[#BDBAB3]">
                {chapter01?.storyText ||
                  'Más de 25 años de escenario y más de 400 temas en repertorio. Edwin Agudelo une la potencia del canto lírico con la fuerza del mariachi tradicional y la precisión operativa de un artista empresarial acostumbrado a bodas de alto nivel, galas corporativas y actos institucionales.'}
              </p>
              <ul className="grid gap-2 pt-1 font-mono text-[11px] text-[#FFEEC8]/90 sm:grid-cols-3">
                <li className="rounded-[2px] border border-white/10 bg-[#080807] px-3 py-2">
                  25+ años de escenario
                </li>
                <li className="rounded-[2px] border border-white/10 bg-[#080807] px-3 py-2">
                  +400 temas en repertorio
                </li>
                <li className="rounded-[2px] border border-white/10 bg-[#080807] px-3 py-2">
                  Artista FITUR &amp; giras
                </li>
              </ul>
            </div>
            <FocusPullFrame
              className="rounded-[2px] border border-white/10 aspect-[3/2]"
              categoryCode="STORY"
            >
              <img
                src="/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-10.webp"
                alt="Edwin Agudelo interpretando en gala"
                loading="lazy"
                className="h-full w-full object-cover object-center"
              />
            </FocusPullFrame>
          </div>

          {/* [CRAFTING] · Foto 14 a la izquierda */}
          <div className="grid gap-8 md:grid-cols-2 items-center">
            <FocusPullFrame
              className="rounded-[2px] border border-white/10 aspect-[3/2] md:order-1 order-2"
              categoryCode="CRAFTING"
            >
              <img
                src="/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-14.webp"
                alt="Edwin Agudelo en actuación cercana con el público"
                loading="lazy"
                className="h-full w-full object-cover object-center"
              />
            </FocusPullFrame>
            <div className="space-y-4 md:order-2 order-1">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
                [CRAFTING] · Emoción y paquete solista
              </span>
              <h3 className="font-serif text-2xl sm:text-3xl text-[#F4F1EA]">
                Escucha activa y sonido profesional calibrado
              </h3>
              <p className="text-sm leading-relaxed text-[#BDBAB3]">
                {chapter01?.craftingText ||
                  'Cada pase se construye leyendo el pulso real de los invitados para generar recuerdos irrepetibles. El formato Solista Premium incluye equipo propio Bose 2.000 W (hasta 300 personas al aire libre), 2 salidas de 30 min, escucha activa de peticiones, ramo de flores, photocall con sombreros, foto mesa a mesa y filtro elegante de letras.'}
              </p>
              <p className="text-xs font-semibold text-emerald-400">{E.garantia}</p>
            </div>
          </div>
        </section>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 p-3 text-sm">
            <button
              type="button"
              onClick={() => setEdit(!edit)}
              className="rounded-lg bg-[#FFEEC8] px-3 py-1.5 font-bold text-black"
            >
              {edit ? 'Cerrar Editor Admin' : 'Editor Visual Admin (Drag & Drop + Metadatos)'}
            </button>
            {edit && (
              <button
                type="button"
                onClick={guardar}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-black"
              >
                Guardar cambios
              </button>
            )}
            {msg && <span className="text-emerald-300">{msg}</span>}
          </div>
        )}

        <EdwinShowcaseStage
          gallerySlot={!edit ? <EdwinCurvedGallery items={curatedGallery} /> : null}
        />

        {edit && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {visibles.map((g, i) => (
              <figure
                key={g.src}
                draggable={edit}
                onDragStart={() => setDragIdx(i)}
                onDragOver={(e) => {
                  if (edit) {
                    e.preventDefault();
                    setOverIdx(i);
                  }
                }}
                onDragLeave={() => setOverIdx(null)}
                onDrop={() => {
                  if (edit && dragIdx !== null) mover(dragIdx, i);
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                className={`relative rounded-xl border overflow-hidden transition ${
                  g.span === 2 ? 'col-span-2' : ''
                } ${g.hidden ? 'opacity-40' : ''} cursor-grab active:cursor-grabbing ${
                  overIdx === i ? 'border-[#FFEEC8] ring-2 ring-[#FFEEC8]' : 'border-white/10'
                }`}
              >
                <img
                  src={g.src}
                  alt={g.alt}
                  title={g.title}
                  loading="lazy"
                  className={`w-full h-52 object-cover pointer-events-none ${focalCls(g.focal)}`}
                />
                <div className="bg-black/95 p-2 space-y-1.5 text-xs">
                  <div className="flex flex-wrap gap-1">
                    <button type="button" onClick={() => mover(i, i - 1)} className="px-2 py-0.5 bg-white/10 rounded">
                      ←
                    </button>
                    <button type="button" onClick={() => mover(i, i + 1)} className="px-2 py-0.5 bg-white/10 rounded">
                      →
                    </button>
                    <button
                      type="button"
                      onClick={() => upd(i, { span: g.span === 2 ? 1 : 2 })}
                      className="px-2 py-0.5 bg-white/10 rounded"
                    >
                      {g.span === 2 ? '2 Cols' : '1 Col'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        upd(i, {
                          focal: g.focal === 'top' ? 'center' : g.focal === 'center' ? 'bottom' : 'top',
                        })
                      }
                      className="px-2 py-0.5 bg-white/10 rounded"
                    >
                      {g.focal || 'center'}
                    </button>
                    <button
                      type="button"
                      onClick={() => upd(i, { hidden: !g.hidden })}
                      className="px-2 py-0.5 bg-red-500/30 rounded"
                    >
                      {g.hidden ? 'Mostrar' : 'Ocultar'}
                    </button>
                  </div>
                  <input
                    value={g.title}
                    onChange={(e) => upd(i, { title: e.target.value })}
                    className="w-full rounded bg-white/10 px-1.5 py-0.5 text-white"
                    placeholder="Title SEO"
                  />
                  <input
                    value={g.alt}
                    onChange={(e) => upd(i, { alt: e.target.value })}
                    className="w-full rounded bg-white/10 px-1.5 py-0.5 text-zinc-200"
                    placeholder="Alt SEO / GEO"
                  />
                  <input
                    value={g.caption || ''}
                    onChange={(e) => upd(i, { caption: e.target.value })}
                    className="w-full rounded bg-white/10 px-1.5 py-0.5 text-zinc-300"
                    placeholder="Pie de foto"
                  />
                  <input
                    value={g.keywords || ''}
                    onChange={(e) => upd(i, { keywords: e.target.value })}
                    className="w-full rounded bg-white/10 px-1.5 py-0.5 text-zinc-400"
                    placeholder="Keywords SEO"
                  />
                </div>
              </figure>
            ))}
          </div>
        )}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
        <div className="flex justify-end pt-4">
          <a
            href="#top"
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-white/15 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#BDBAB3] hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
          >
            ↑ Volver arriba
          </a>
        </div>
      </div>
    </div>
  );
}
