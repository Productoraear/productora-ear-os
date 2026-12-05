'use client';

/**
 * 🗂️ PANEL · DOCUMENTOS EJECUTIVOS (CARTUCHOS A 0 TOKENS · Modo Dirección)
 * ───────────────────────────────────────────────────────────────────────────
 * El catálogo sale de `/api/admin/skills?role=CEO` y la ejecución de
 * `POST /api/admin/skills`. Cada cartucho genera un documento REAL (hoja de
 * cálculo de liquidación, contrato o dossier) descargable con su huella.
 *
 * Si el perfil no es Dirección no se ejecuta nada: el motor no gasta y el
 * operador ve por qué.
 */

import React, { useState } from 'react';
import { Download, Loader2, ShieldCheck } from 'lucide-react';
import { useLiveJson, asArray, asRecord, str } from './useLiveJson';
import { GuardNotice, PanelStatus } from './PanelPrimitives';

interface SkillCard {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly artifactKind: string;
}

function extractCatalog(body: unknown): readonly SkillCard[] {
  const data = asRecord(asRecord(body)?.data);
  return asArray(data?.skills).map((raw, index) => {
    const row = asRecord(raw) ?? {};
    return {
      id: str(row.id, `skill-${index}`),
      title: str(row.title, 'Documento'),
      summary: str(row.summary, 'Sin descripción declarada.'),
      artifactKind: str(row.artifactKind, 'archivo'),
    };
  });
}

interface ArtifactLink {
  readonly filename: string;
  readonly downloadUrl: string;
}

function extractArtifacts(body: unknown): readonly ArtifactLink[] {
  const data = asRecord(asRecord(body)?.data);
  return asArray(data?.artifacts).map((raw, index) => {
    const row = asRecord(raw) ?? {};
    return {
      filename: str(row.filename, `documento-${index + 1}`),
      downloadUrl: str(row.downloadUrl, ''),
    };
  });
}

/** Los cartuchos piden datos distintos: se declara y se avisa. */
const PAYLOAD_HINT: Record<string, string> = {
  'ceo-liquidation-split': 'Necesita el nombre del evento, su fecha y al menos un importe.',
  'ceo-lcsp-contract': 'Necesita la contraparte, el importe y la fecha del evento.',
  'ceo-provider-dossier': 'Necesita el proveedor, su tarifa y su bloque de valor.',
};

export default function SkillsPanel({
  enabled,
  canOperate,
}: {
  enabled: boolean;
  canOperate: boolean;
}) {
  const catalog = useLiveJson<readonly SkillCard[]>(
    '/api/admin/skills?role=CEO',
    extractCatalog,
    enabled,
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [artifacts, setArtifacts] = useState<readonly ArtifactLink[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const runSkill = async (skill: SkillCard) => {
    if (!canOperate) return;
    setBusyId(skill.id);
    setArtifacts([]);
    setMessage(null);
    try {
      const response = await fetch('/api/admin/skills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skillId: skill.id, role: 'CEO', payload: {} }),
      });
      const body = await response.json().catch(() => null);
      if (response.ok) {
        const links = extractArtifacts(body);
        setArtifacts(links);
        setMessage(
          links.length > 0
            ? 'Documento generado. Descárgalo ahora: el enlace caduca en 5 minutos.'
            : 'El documento se generó pero no devolvió archivo descargable.',
        );
        return;
      }
      const details = asArray(asRecord(body)?.details)
        .map((item) => (typeof item === 'string' ? item : ''))
        .filter((item) => item.length > 0);
      setMessage(
        details.length > 0
          ? `Faltan datos: ${details.join(' ')}`
          : str(asRecord(body)?.error, 'No se pudo generar el documento.'),
      );
    } catch {
      setMessage('Sin conexión con el generador de documentos.');
    } finally {
      setBusyId(null);
    }
  };

  const cards = catalog.data ?? [];

  return (
    <div className="flex flex-col gap-3">
      <PanelStatus probe={catalog} what="los documentos disponibles" />

      <div className="grid gap-2">
        {cards.map((card) => (
          <div key={card.id} className="rounded-2xl border border-white/10 bg-white/[0.02] p-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">{card.title}</p>
                <p className="mt-0.5 text-[10px] leading-snug text-zinc-500">{card.summary}</p>
                {PAYLOAD_HINT[card.id] ? (
                  <p className="mt-1 text-[10px] text-zinc-600">{PAYLOAD_HINT[card.id]}</p>
                ) : null}
              </div>
              <span className="shrink-0 rounded border border-emerald-400/30 px-1.5 py-0.5 text-[9px] text-emerald-400">
                0 tokens
              </span>
            </div>

            <button
              type="button"
              onClick={() => void runSkill(card)}
              disabled={!canOperate || busyId !== null}
              className={`mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg text-[11px] font-bold ${
                canOperate && busyId === null
                  ? 'bg-[#ecb613] text-black hover:bg-[#d8a40f]'
                  : 'cursor-not-allowed bg-white/[0.06] text-zinc-500'
              }`}
            >
              {busyId === card.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {busyId === card.id ? 'Generando…' : `Generar ${card.artifactKind}`}
            </button>
          </div>
        ))}
      </div>

      {message ? (
        <p
          className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] text-zinc-300"
          role="status"
        >
          {message}
        </p>
      ) : null}

      {artifacts.map((artifact) => (
        <a
          key={artifact.downloadUrl}
          href={artifact.downloadUrl}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-3 text-[11px] font-bold text-emerald-300 hover:bg-emerald-400/20"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Descargar {artifact.filename}
        </a>
      ))}

      {!canOperate ? (
        <GuardNotice text="Generar documentos con datos de negocio requiere el perfil de Dirección." />
      ) : null}
    </div>
  );
}
