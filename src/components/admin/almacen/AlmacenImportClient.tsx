'use client';

import React, { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Play, Upload } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

const TARGET_FIELDS = [
  { key: 'modelo', label: 'Modelo *' },
  { key: 'categoria', label: 'Categoría' },
  { key: 'cantidad', label: 'Cantidad' },
  { key: 'tarifa_dia', label: 'Tarifa €/día' },
  { key: 'peso', label: 'Peso (kg)' },
  { key: 'potencia', label: 'Potencia (W)' },
  { key: 'coste', label: 'Coste €' },
  { key: 'sku', label: 'SKU' },
  { key: 'qr', label: 'Código QR' },
  { key: 'serie', label: 'N.º serie' },
] as const;

interface ImportResponse {
  ok: boolean;
  format?: string;
  headers?: string[];
  mapping?: Record<string, string>;
  dryRun?: boolean;
  totalRows?: number;
  validCount?: number;
  errorCount?: number;
  insertedCount?: number;
  errors?: Array<{ rowIndex: number; message: string }>;
  preview?: Array<{
    modelo: string;
    categoria: string;
    cantidad: number;
    tarifa_dia_cents: number;
    peso_kg: number | null;
    potencia_watts: number | null;
    coste_cents: number | null;
    sku: string | null;
  }>;
  message?: string;
  errorCode?: string;
}

function eur(cents: number | null): string {
  if (cents === null || cents === undefined) return '—';
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export function AlmacenImportClient() {
  const [file, setFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState(
    'modelo;categoria;cantidad;tarifa_dia;peso;potencia;coste;sku\nAltavoz Activo 12;SOUND_PA;4;45,00;16,5;1000;650,00;DEMO-SPK-12\nFoco LED Wash;LIGHTING;8;18,50;4,2;220;240,00;DEMO-LED-01',
  );
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const runImport = async (dryRun: boolean) => {
    setBusy(true);
    setFeedback(null);
    try {
      let res: Response;
      if (file) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('dryRun', String(dryRun));
        if (Object.keys(mapping).length > 0) {
          fd.append('mapping', JSON.stringify(mapping));
        }
        res = await fetch('/api/admin/almacen/import', {
          method: 'POST',
          body: fd,
          signal: AbortSignal.timeout(8000),
        });
      } else {
        res = await fetch('/api/admin/almacen/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            csvText,
            fileName: 'pegado.csv',
            mapping: Object.keys(mapping).length > 0 ? mapping : undefined,
            dryRun,
          }),
          signal: AbortSignal.timeout(8000),
        });
      }
      const json = (await res.json()) as ImportResponse;
      setResult(json);
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'err', text: json.message ?? json.errorCode ?? 'Error en la importación.' });
        return;
      }
      if (json.headers) setHeaders(json.headers);
      if (json.mapping) setMapping(json.mapping);
      if (dryRun) {
        setFeedback({
          kind: json.errorCount === 0 ? 'ok' : 'err',
          text: `Simulación lista: ${json.validCount ?? 0} válidas y ${json.errorCount ?? 0} con error.`,
        });
      } else if (json.insertedCount && json.insertedCount > 0) {
        setFeedback({
          kind: 'ok',
          text: `Importación confirmada: ${json.insertedCount} equipos añadidos a tu almacén.`,
        });
      } else {
        setFeedback({
          kind: 'err',
          text: 'Corrige los errores de validación antes de confirmar la importación.',
        });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Error de conexión al procesar el archivo.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 bg-[#F9F9F9] text-[#050609]">
      <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
          Importador asistido
        </p>
        <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em] text-[#050609]">
          Importar catálogo desde Excel o CSV
        </h1>
        <p className="mt-1 text-sm text-[#52565E]">
          Detecta columnas automáticamente, valida cada fila con simulación previa obligatoria y carga tu inventario en un solo paso.
        </p>
        <AlmacenSubNav active="importar" />
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-[2px] border px-4 py-2.5 font-mono text-xs ${
            feedback.kind === 'ok'
              ? 'border-emerald-700/30 bg-emerald-50 text-emerald-800'
              : 'border-red-700/30 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5 space-y-4">
          <h2 className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.08em]">
            <Upload className="h-4 w-4 text-[#E5412D]" /> 1. Sube un archivo (.csv, .tsv, .xlsx) o pega texto
          </h2>
          <input
            type="file"
            accept=".csv,.tsv,.xlsx"
            onChange={(e) => {
              const selected = e.target.files?.[0] ?? null;
              setFile(selected);
              setHeaders([]);
              setMapping({});
              setResult(null);
            }}
            className="w-full rounded-[2px] border border-black/15 p-2 text-xs"
          />
          {!file ? (
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              aria-label="Pegar contenido CSV o TSV"
              className="w-full rounded-[2px] border border-black/15 p-3 font-mono text-xs"
            />
          ) : (
            <div className="flex items-center justify-between rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 py-2 text-xs">
              <span className="flex items-center gap-2 font-mono">
                <FileSpreadsheet className="h-4 w-4 text-[#E5412D]" /> {file.name}
              </span>
              <button
                type="button"
                onClick={() => setFile(null)}
                className="font-mono text-[10px] uppercase text-[#52565E] underline cursor-pointer"
              >
                Quitar
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void runImport(true)}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#050609] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] hover:bg-[#E5412D] disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" /> Simular importación
            </button>
            <button
              type="button"
              disabled={busy || !result?.dryRun || (result.errorCount ?? 1) > 0 || (result.validCount ?? 0) === 0}
              onClick={() => void runImport(false)}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] hover:bg-[#c93523] disabled:opacity-40 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Confirmar importación
            </button>
          </div>
        </div>

        <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5 space-y-3">
          <h2 className="font-mono text-xs uppercase tracking-[0.08em]">2. Mapeo de columnas</h2>
          {headers.length === 0 ? (
            <p className="text-xs text-[#52565E]">
              Pulsa <strong>Simular importación</strong> para detectar las columnas automáticamente y revisar el mapeo.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {TARGET_FIELDS.map((field) => (
                <label key={field.key} className="text-[11px] font-mono text-[#52565E]">
                  {field.label}
                  <select
                    value={mapping[field.key] ?? ''}
                    onChange={(e) =>
                      setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="mt-1 w-full rounded-[2px] border border-black/15 px-2 py-1 text-xs"
                  >
                    <option value="">— No asignar —</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {result?.errors && result.errors.length > 0 ? (
        <div className="rounded-none border border-red-700/30 bg-red-50 p-4 space-y-1 text-xs text-red-800">
          <div className="font-mono uppercase font-semibold">Errores detectados ({result.errors.length})</div>
          {result.errors.slice(0, 15).map((err) => (
            <div key={`${err.rowIndex}-${err.message}`} className="font-mono">
              Fila {err.rowIndex}: {err.message}
            </div>
          ))}
        </div>
      ) : null}

      {result?.preview && result.preview.length > 0 ? (
        <div className="rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
              <tr>
                <th className="p-3">Modelo</th>
                <th className="p-3">Categoría</th>
                <th className="p-3 text-right">Cant.</th>
                <th className="p-3 text-right">Tarifa/día</th>
                <th className="p-3 text-right">Coste</th>
                <th className="p-3">SKU</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {result.preview.map((row, idx) => (
                <tr key={`${row.modelo}-${idx}`}>
                  <td className="p-3 font-medium">{row.modelo}</td>
                  <td className="p-3 font-mono text-[10px]">{row.categoria}</td>
                  <td className="p-3 text-right font-mono">{row.cantidad}</td>
                  <td className="p-3 text-right font-mono">{eur(row.tarifa_dia_cents)}</td>
                  <td className="p-3 text-right font-mono">{eur(row.coste_cents)}</td>
                  <td className="p-3 font-mono text-[10px]">{row.sku ?? 'auto'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
