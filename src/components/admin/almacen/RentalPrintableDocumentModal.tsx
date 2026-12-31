'use client';

import React from 'react';
import { Printer, X } from 'lucide-react';

export interface PrintableDocumentLine {
  readonly itemName: string;
  readonly resourceType?: string;
  readonly quantity: number;
  readonly rentalDays?: number;
  readonly unitPriceCents: number;
  readonly linePriceCents: number;
  readonly notes?: string | null;
}

export interface PrintableDocumentData {
  readonly kindLabel: string;
  readonly number: string;
  readonly issuedAt: string;
  readonly statusLabel: string;
  readonly customerName: string;
  readonly customerNif?: string | null;
  readonly subTotalCents: number;
  readonly discountCents?: number;
  readonly taxesCents: number;
  readonly netCents: number;
  readonly grossCents: number;
  readonly notes?: string | null;
  readonly termsText?: string | null;
  readonly signatureDataUrl?: string | null;
  readonly signerName?: string | null;
  readonly signedAt?: string | null;
  readonly signatureHash?: string | null;
  readonly lines: ReadonlyArray<PrintableDocumentLine>;
}

function fmtEur(cents: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  }).format((cents || 0) / 100);
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'long', year: 'numeric' }).format(d);
}

export function RentalPrintableDocumentModal({
  doc,
  companyName = 'Productora EAR',
  onClose,
}: {
  readonly doc: PrintableDocumentData;
  readonly companyName?: string;
  readonly onClose: () => void;
}): React.JSX.Element {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Vista de impresión ${doc.number}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/60 p-4 print:static print:bg-transparent print:p-0"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-none border border-black/20 bg-[#FFFFFF] text-[#050609] shadow-2xl print:max-h-none print:max-w-none print:border-0 print:shadow-none">
        <div className="flex items-center justify-between border-b border-black/10 bg-[#F9F9F9] px-6 py-3 print:hidden">
          <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#52565E]">
            Vista previa A4 · {doc.kindLabel}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#050609] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#FFFFFF] hover:bg-[#E5412D]"
            >
              <Printer strokeWidth={1.5} className="h-3.5 w-3.5" />
              Imprimir / Guardar PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista de impresión"
              className="cursor-pointer rounded-[2px] border border-black/15 bg-[#FFFFFF] p-1.5 text-[#050609] hover:border-[#E5412D]"
            >
              <X strokeWidth={1.5} className="h-4 w-4" />
            </button>
          </div>
        </div>

        <article className="space-y-8 p-8 sm:p-10">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-black/15 pb-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
                {companyName}
              </p>
              <h2 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.03em] text-[#050609]">
                {doc.kindLabel}
              </h2>
              <p className="mt-1 font-mono text-[13px] text-[#52565E]">
                N.º {doc.number}
              </p>
            </div>
            <div className="text-right">
              <span className="inline-block rounded-[2px] border border-black/15 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#050609]">
                {doc.statusLabel}
              </span>
              <p className="mt-2 font-mono text-[12px] text-[#52565E]">
                Fecha: {fmtDate(doc.issuedAt)}
              </p>
            </div>
          </header>

          <section className="grid gap-4 rounded-none border border-black/10 bg-[#F9F9F9] p-5 sm:grid-cols-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Cliente</p>
              <p className="mt-1 text-[16px] font-semibold text-[#050609]">{doc.customerName}</p>
              {doc.customerNif ? (
                <p className="font-mono text-[12px] text-[#52565E]">NIF/CIF: {doc.customerNif}</p>
              ) : null}
            </div>
            <div className="sm:text-right">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Importe Total</p>
              <p className="mt-1 font-mono text-[24px] font-semibold tracking-[-0.02em] text-[#050609]">
                {fmtEur(doc.grossCents)}
              </p>
            </div>
          </section>

          {doc.lines.length > 0 ? (
            <section className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-black/20 font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
                    <th className="py-2 pr-3">Concepto</th>
                    <th className="px-3 py-2 text-right">Cant.</th>
                    <th className="px-3 py-2 text-right">Días</th>
                    <th className="px-3 py-2 text-right">Precio ud.</th>
                    <th className="py-2 pl-3 text-right">Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.lines.map((line, i) => (
                    <tr key={`${line.itemName}-${i}`} className="border-b border-black/10">
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-[#050609]">{line.itemName}</p>
                        {line.notes ? (
                          <p className="text-[11px] text-[#52565E]">{line.notes}</p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">{line.quantity}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{line.rentalDays ?? 1}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmtEur(line.unitPriceCents)}</td>
                      <td className="py-2.5 pl-3 text-right font-mono font-medium">{fmtEur(line.linePriceCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          <section className="flex justify-end">
            <dl className="w-full max-w-xs space-y-1.5 border-t border-black/15 pt-4 text-[13px]">
              <div className="flex justify-between">
                <dt className="text-[#52565E]">Subtotal</dt>
                <dd className="font-mono">{fmtEur(doc.subTotalCents)}</dd>
              </div>
              {doc.discountCents ? (
                <div className="flex justify-between text-[#E5412D]">
                  <dt>Descuento</dt>
                  <dd className="font-mono">-{fmtEur(doc.discountCents)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-[#52565E]">Base imponible</dt>
                <dd className="font-mono">{fmtEur(doc.netCents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#52565E]">Impuestos</dt>
                <dd className="font-mono">{fmtEur(doc.taxesCents)}</dd>
              </div>
              <div className="flex justify-between border-t border-black/20 pt-2 text-[15px] font-semibold">
                <dt>Total</dt>
                <dd className="font-mono">{fmtEur(doc.grossCents)}</dd>
              </div>
            </dl>
          </section>

          {doc.termsText ? (
            <section className="border-t border-black/10 pt-4 text-[12px] leading-relaxed text-[#52565E]">
              <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#050609]">Condiciones</p>
              <p className="whitespace-pre-line">{doc.termsText}</p>
            </section>
          ) : null}

          {doc.signatureDataUrl ? (
            <section className="border-t border-black/15 pt-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">
                Firma electrónica registrada
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-6">
                <img
                  src={doc.signatureDataUrl}
                  alt={`Firma de ${doc.signerName ?? doc.customerName}`}
                  className="h-20 w-56 border border-black/15 bg-[#FFFFFF] object-contain p-1"
                />
                <div className="space-y-1 text-[12px] text-[#52565E]">
                  <p className="font-semibold text-[#050609]">{doc.signerName ?? doc.customerName}</p>
                  <p>Fecha: {fmtDate(doc.signedAt)}</p>
                  {doc.signatureHash ? (
                    <p className="font-mono text-[10px] break-all">
                      Sello de verificación: {doc.signatureHash.slice(0, 24)}…
                    </p>
                  ) : null}
                </div>
              </div>
            </section>
          ) : null}

          {doc.notes ? (
            <footer className="border-t border-black/10 pt-4 text-[12px] text-[#52565E]">
              <strong className="text-[#050609]">Notas:</strong> {doc.notes}
            </footer>
          ) : null}
        </article>
      </div>
    </div>
  );
}
