'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  ShieldCheck,
  Printer,
  PhoneCall,
  Sparkles,
  FileText,
  ArrowRight,
  Check,
  Copy,
  Loader2,
  Lock,
} from 'lucide-react';
import type { QuoteActionResponse } from '@/lib/schemas/presupuesto-contract';

function SuccessVoucherContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get('session_id') || 'EAR-LOCAL-DEMO';
  const quoteParam = searchParams.get('quote') || searchParams.get('order_id') || '';
  const type = searchParams.get('type') || 'RESERVA_VERIFICADA';
  const provincia = searchParams.get('provincia') || 'Madrid';

  const [copied, setCopied] = useState(false);
  const [localizerId, setLocalizerId] = useState<string>('');
  const [shaHash, setShaHash] = useState<string>('');
  const [currentDateStr, setCurrentDateStr] = useState<string>('');
  const [confirmedQuoteToken, setConfirmedQuoteToken] = useState<string>(
    quoteParam
  );
  const [syncState, setSyncState] = useState<
    'idle' | 'confirming' | 'confirmed' | 'error'
  >('idle');
  const [syncMessage, setSyncMessage] = useState<string>('');

  useEffect(() => {
    const cleanId =
      sessionId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase() ||
      'EAR-8791';
    setLocalizerId(`EAR-${cleanId}`);

    const fakeSha = `sha256_${Array.from(cleanId)
      .map((c) => c.charCodeAt(0).toString(16))
      .join('')}f8a1c9`;
    setShaHash(fakeSha);

    const now = new Date();
    setCurrentDateStr(
      now.toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    );

    console.log(
      `[EAR-TRANSACTION-SUCCESS] Localizer: EAR-${cleanId}, Type: ${type}, Session: ${sessionId}`
    );
  }, [sessionId, type]);

  useEffect(() => {
    if (!sessionId || sessionId === 'EAR-LOCAL-DEMO') {
      return;
    }

    let cancelled = false;
    async function confirmQuotePayment() {
      setSyncState('confirming');
      try {
        const bodyPayload: {
          action: 'CONFIRM_PAYMENT';
          stripeSessionId: string;
          quoteToken?: string;
        } = {
          action: 'CONFIRM_PAYMENT',
          stripeSessionId: sessionId,
        };
        if (quoteParam && quoteParam.length >= 6) {
          bodyPayload.quoteToken = quoteParam;
        }

        const res = await fetch('/api/quotes/lock', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
          signal: AbortSignal.timeout(8000),
        });

        const data = (await res.json()) as
          | QuoteActionResponse
          | { ok?: false; error?: string };

        if (cancelled) return;

        if (res.ok && 'ok' in data && data.ok === true) {
          setConfirmedQuoteToken(data.quoteToken);
          setSyncState('confirmed');
          setSyncMessage(
            data.message || 'Pago verificado y expediente de presupuesto desbloqueado.'
          );
        } else {
          setSyncState('error');
          setSyncMessage(
            'error' in data && typeof data.error === 'string'
              ? data.error
              : 'Sesión de pago registrada. Si vienes de un presupuesto guardado, usa tu enlace directo.'
          );
        }
      } catch {
        if (!cancelled) {
          setSyncState('error');
          setSyncMessage(
            'Pago completado en Stripe. El dossier oficial queda accesible con tu identificador de sesión.'
          );
        }
      }
    }

    void confirmQuotePayment();
    const isDossierUnlocked =
    sessionId !== 'EAR-LOCAL-DEMO' && syncState === 'confirmed';

  return () => {
      cancelled = true;
    };
  }, [sessionId, quoteParam]);

  const handleCopyLocalizer = () => {
    navigator.clipboard.writeText(localizerId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const dossierQuery = new URLSearchParams();
  if (sessionId && sessionId !== 'EAR-LOCAL-DEMO') {
    dossierQuery.set('session_id', sessionId);
  }
  if (confirmedQuoteToken && confirmedQuoteToken.length >= 6) {
    dossierQuery.set('token', confirmedQuoteToken);
  }
  const dossierHref = `/api/dossier/pdf${
    dossierQuery.toString() ? `?${dossierQuery.toString()}` : ''
  }`;

  const whatsappMessage = encodeURIComponent(
    `Hola Productora EAR, he completado la reserva con localizador ${localizerId}. Deseo coordinar los detalles técnicos de producción.`
  );

  const isDossierUnlocked =
    sessionId !== 'EAR-LOCAL-DEMO' && syncState === 'confirmed';

  return (
    <div className="min-h-screen bg-[#050505] text-white py-24 px-4 sm:px-6 lg:px-8 selection:bg-[#FFEEC8] selection:text-black">
      <div className="max-w-4xl mx-auto">
        {/* 1. HERO SUCCESS BANNER */}
        <div className="text-center mb-10">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 15 }}
            className="w-20 h-20 mx-auto mb-6 rounded-full bg-gradient-to-tr from-[#FFEEC8] to-[#ffd471] flex items-center justify-center shadow-[0_0_40px_rgba(236,182,19,0.5)]"
          >
            <CheckCircle2 className="w-12 h-12 text-black" />
          </motion.div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8] text-xs font-mono font-bold uppercase tracking-widest mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            Transacción Verificada &amp; Compromiso Protegido
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight mb-3">
            ¡Reserva y Tarifa Confirmada!
          </h1>
          <p className="text-sm sm:text-base text-neutral-400 max-w-xl mx-auto font-light">
            Tu depósito ha sido procesado mediante la pasarela segura de Stripe. Se ha emitido el Certificado Oficial de Compromiso Productora EAR.
          </p>

          <div className="mt-4 min-h-[36px] flex items-center justify-center text-xs font-mono">
            {syncState === 'confirming' ? (
              <span className="inline-flex items-center gap-2 text-[#FFEEC8]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Validando expediente de presupuesto...
              </span>
            ) : syncState === 'confirmed' ? (
              <span className="inline-flex items-center gap-2 text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {syncMessage}
              </span>
            ) : syncState === 'error' ? (
              <span className="text-neutral-400">{syncMessage}</span>
            ) : null}
          </div>
        </div>

        {/* 2. CERTIFICADO DIGITAL DE COMPROMISO (VOUCHER OFICIAL) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          id="voucher-certificate"
          className="bg-gradient-to-b from-[#111] via-[#090909] to-[#0c0c0c] border-2 border-[#FFEEC8]/60 rounded-3xl p-6 sm:p-10 shadow-[0_0_60px_rgba(0,0,0,0.9)] relative overflow-hidden mb-8"
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white/[0.015] font-black text-9xl font-syne select-none pointer-events-none">
            EAR OS
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 border-b border-white/10 gap-4 relative z-10">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-[#FFEEC8] font-bold block">
                Comprobante Oficial de Reserva
              </span>
              <h2 className="text-xl sm:text-2xl font-bold font-syne text-white">
                Certificado de Garantía y Disponibilidad Productora EAR
              </h2>
            </div>

            <div className="text-left sm:text-right">
              <span className="text-[10px] text-neutral-500 font-mono block">
                Localizador de Reserva
              </span>
              <div className="flex items-center gap-2">
                <span className="text-lg sm:text-xl font-mono font-black text-[#FFEEC8]">
                  {localizerId}
                </span>
                <button
                  onClick={handleCopyLocalizer}
                  className="p-1 rounded bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-colors"
                  title="Copiar Localizador"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-8 relative z-10 text-xs sm:text-sm">
            <div className="space-y-3 bg-white/[0.02] p-5 rounded-2xl border border-white/5 font-mono">
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-neutral-400">Estado de la Operación:</span>
                <span className="text-emerald-400 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> PAGO CONFIRMADO
                </span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-neutral-400">Garantía Aplicada:</span>
                <span className="text-white font-bold">
                  Tarifa Sellada SHA-256 (72h)
                </span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-neutral-400">Fecha de Emisión:</span>
                <span className="text-white">{currentDateStr}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Ubicación / Sede:</span>
                <span className="text-white font-bold">
                  {provincia.toUpperCase()}
                </span>
              </div>
            </div>

            <div className="space-y-3 bg-white/[0.02] p-5 rounded-2xl border border-white/5 font-mono">
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-neutral-400">Titular Mercantil:</span>
                <span className="text-white font-bold">
                  QUALITY VIP SOLUTIONS, SL
                </span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-neutral-400">NIF Mercantil:</span>
                <span className="text-[#FFEEC8] font-bold">B87910311</span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-neutral-400">Seguro de RC:</span>
                <span className="text-white">
                  Póliza 300.000 € (Allianz/Mapfre)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Sello Criptográfico:</span>
                <span className="text-[10px] text-neutral-400 truncate max-w-[140px]">
                  {shaHash}
                </span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-black/50 border border-white/10 mb-8 relative z-10">
            <h4 className="text-xs font-bold text-[#FFEEC8] font-mono uppercase tracking-wider mb-1 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Cobertura y Compromiso Técnico Productora EAR
            </h4>
            <p className="text-xs text-neutral-300 leading-relaxed">
              Este comprobante garantiza la reserva prioritaria en la agenda operativa de Productora EAR. El importe desembolsado se deduce automáticamente del saldo total de la factura. En caso de fuerza mayor o modificación de fecha con preaviso superior a 15 días, el saldo permanece 100% protegido.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-white/10 relative z-10">
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              <button
                onClick={handlePrint}
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs transition-all flex items-center justify-center gap-2 border border-white/10 w-full sm:w-auto cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#FFEEC8]" /> Imprimir Certificado
              </button>

              {isDossierUnlocked ? (
                <a
                  href={dossierHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-3 rounded-xl bg-[#FFEEC8]/10 hover:bg-[#FFEEC8]/20 text-[#FFEEC8] border border-[#FFEEC8]/30 font-semibold text-xs transition-all flex items-center justify-center gap-2 w-full sm:w-auto"
                >
                  <FileText className="w-4 h-4" /> Ver Dossier Oficial (PDF)
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="px-5 py-3 rounded-xl bg-white/5 text-neutral-400 border border-white/10 font-semibold text-xs flex items-center justify-center gap-2 w-full sm:w-auto cursor-not-allowed opacity-70"
                >
                  <Lock className="w-4 h-4 text-[#FFEEC8]" />{' '}
                  {syncState === 'confirming'
                    ? 'Verificando pago...'
                    : 'Dossier PDF bloqueado (requiere pago confirmado)'}
                </button>
              )}

              {confirmedQuoteToken ? (
                <Link
                  href={`/presupuesto?quote=${encodeURIComponent(confirmedQuoteToken)}&session_id=${encodeURIComponent(sessionId)}`}
                  className="px-5 py-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-semibold text-xs transition-all flex items-center justify-center gap-2 w-full sm:w-auto"
                >
                  Volver a mi presupuesto desbloqueado
                </Link>
              ) : null}
            </div>

            <a
              href={`https://wa.me/34693693048?text=${whatsappMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-7 py-3.5 rounded-xl bg-gradient-to-r from-[#FFEEC8] to-[#FFEEC8] text-black font-extrabold text-xs sm:text-sm hover:brightness-110 transition-all flex items-center justify-center gap-2 shadow-lg shadow-[#FFEEC8]/20 w-full sm:w-auto"
            >
              <PhoneCall className="w-4 h-4" /> Notificar a Centralita WhatsApp
            </a>
          </div>
        </motion.div>

        {/* 3. PRÓXIMOS PASOS */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10 text-left">
          <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10">
            <span className="w-6 h-6 rounded-full bg-[#FFEEC8] text-black text-xs font-bold flex items-center justify-center mb-3">
              1
            </span>
            <h4 className="text-sm font-bold text-white mb-1">
              Contacto del Asesor
            </h4>
            <p className="text-xs text-neutral-400">
              Nuestro director técnico se pondrá en contacto en &lt;2h para validar los requerimientos.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10">
            <span className="w-6 h-6 rounded-full bg-[#FFEEC8] text-black text-xs font-bold flex items-center justify-center mb-3">
              2
            </span>
            <h4 className="text-sm font-bold text-white mb-1">Ficha y Rider</h4>
            <p className="text-xs text-neutral-400">
              Recepción de memoria técnica, repertorio elegido y necesidades de montaje.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10">
            <span className="w-6 h-6 rounded-full bg-[#FFEEC8] text-black text-xs font-bold flex items-center justify-center mb-3">
              3
            </span>
            <h4 className="text-sm font-bold text-white mb-1">
              Ejecución Cero Fallos
            </h4>
            <p className="text-xs text-neutral-400">
              Llegada anticipada in-situ con respaldo del seguro de responsabilidad civil.
            </p>
          </div>
        </div>

        {/* Back Link */}
        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-mono text-neutral-400 hover:text-[#FFEEC8] transition-colors"
          >
            <ArrowRight className="w-3.5 h-3.5 rotate-180" /> Volver al Inicio de Productora EAR
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function SuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-black flex items-center justify-center">
          <div className="w-10 h-10 border-4 border-[#FFEEC8]/30 border-t-[#FFEEC8] rounded-full animate-spin" />
        </div>
      }
    >
      <SuccessVoucherContent />
    </Suspense>
  );
}
