'use client';

import React, { useState, useEffect, useTransition, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
    Clock,
    ShieldCheck,
    Lock,
    Sparkles,
    CheckCircle2,
    AlertCircle,
    ArrowRight,
    ExternalLink,
    PhoneCall,
    XCircle,
    RefreshCw,
} from 'lucide-react';
import {
    TARIFA_BASE_SOLISTA_EUR,
    DEPOSITO_STRIPE_EUR,
    SPLIT_SOBERANO,
    CENTRALITA_EAR_OS,
} from '@/lib/constants/ear-os-ssot';

interface TokenPayload {
    requestId: string;
    providerId: string;
    timestamp: number;
    slaMs?: number;
    orderId?: string;
    lineId?: string;
}

interface VerificationState {
    loading: boolean;
    valid: boolean;
    error?: string;
    payload?: TokenPayload;
    remainingMs?: number;
    slaTotalMs?: number;
    depositAmountEur?: number;
    linePriceEur?: number | null;
    mode?: string;
    alreadyAccepted?: boolean;
    checkoutUrl?: string | null;
}

interface AcceptResult {
    success: boolean;
    status?: string;
    mode?: string;
    orderId?: string;
    lineId?: string;
    requestId?: string;
    depositAmountEur?: number;
    allConfirmed?: boolean;
    checkoutUrl?: string | null;
    acceptedAt?: string;
    message?: string;
    error?: string;
}

interface RejectResult {
    success: boolean;
    switched?: boolean;
    previousProviderId?: string | null;
    newProviderId?: string | null;
    error?: string;
}

function BookingAcceptContent() {
    const searchParams = useSearchParams();
    const token = searchParams.get('token') ?? '';

    const [state, setState] = useState<VerificationState>({
        loading: true,
        valid: false,
    });

    const [timeLeftMs, setTimeLeftMs] = useState<number>(0);
    const [isPending, startTransition] = useTransition();
    const [acceptResult, setAcceptResult] = useState<AcceptResult | null>(null);
    const [rejectResult, setRejectResult] = useState<RejectResult | null>(null);

    useEffect(() => {
        if (!token) {
            setState({
                loading: false,
                valid: false,
                error: 'Enlace incompleto: falta el token criptográfico firmado de aceptación.',
            });
            return;
        }

        let isMounted = true;

        async function verifyToken() {
            try {
                const res = await fetch(`/api/booking/accept?token=${encodeURIComponent(token)}`);
                const data = (await res.json()) as {
                    success: boolean;
                    valid?: boolean;
                    payload?: TokenPayload;
                    remainingMs?: number;
                    slaTotalMs?: number;
                    depositAmountEur?: number;
                    linePriceEur?: number | null;
                    mode?: string;
                    error?: string;
                    alreadyAccepted?: boolean;
                    checkoutUrl?: string | null;
                };

                if (!isMounted) return;

                if (data.success && data.valid && data.payload) {
                    setState({
                        loading: false,
                        valid: true,
                        payload: data.payload,
                        remainingMs: data.remainingMs ?? 0,
                        slaTotalMs: data.slaTotalMs,
                        depositAmountEur: data.depositAmountEur ?? DEPOSITO_STRIPE_EUR,
                        linePriceEur: data.linePriceEur ?? null,
                        mode: data.mode,
                        alreadyAccepted: data.alreadyAccepted,
                        checkoutUrl: data.checkoutUrl,
                    });
                    setTimeLeftMs(data.remainingMs ?? 0);
                    if (data.alreadyAccepted) {
                        setAcceptResult({
                            success: true,
                            status: 'ACCEPTED_BY_PROVIDER',
                            requestId: data.payload.requestId,
                            depositAmountEur: data.depositAmountEur ?? DEPOSITO_STRIPE_EUR,
                            checkoutUrl: data.checkoutUrl ?? null,
                            message: 'Esta partida ya ha sido confirmada con acuse "OK".',
                        });
                    }
                } else {
                    setState({
                        loading: false,
                        valid: false,
                        error: data.error ?? 'El token de invitación no es válido o ha expirado.',
                    });
                }
            } catch {
                if (isMounted) {
                    setState({
                        loading: false,
                        valid: false,
                        error: 'Error de conexión al verificar la solicitud de reserva.',
                    });
                }
            }
        }

        void verifyToken();

        return () => {
            isMounted = false;
        };
    }, [token]);

    useEffect(() => {
        if (!state.valid || timeLeftMs <= 0 || acceptResult?.success || rejectResult?.success) return;

        const interval = setInterval(() => {
            setTimeLeftMs((prev) => {
                if (prev <= 1000) {
                    clearInterval(interval);
                    setState((s) => ({
                        ...s,
                        valid: false,
                        error: 'La ventana SLA de exclusividad ha expirado.',
                    }));
                    return 0;
                }
                return prev - 1000;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [state.valid, timeLeftMs, acceptResult, rejectResult]);

    const formatTimeRemaining = (ms: number): string => {
        if (ms <= 0) return '00:00';
        const totalSeconds = Math.floor(ms / 1000);
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        if (hours > 0) {
            return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
        }
        return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    };

    const handleAcceptBooking = () => {
        startTransition(async () => {
            try {
                const res = await fetch('/api/booking/accept', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token }),
                });

                const data = (await res.json()) as AcceptResult;

                if (data.success) {
                    setAcceptResult(data);
                } else {
                    setAcceptResult({
                        success: false,
                        error: data.error ?? 'No se pudo registrar la confirmación del bolo.',
                    });
                }
            } catch {
                setAcceptResult({
                    success: false,
                    error: 'Error de red al conectar con el servidor central de Productora EAR.',
                });
            }
        });
    };

    const handleRejectBooking = () => {
        startTransition(async () => {
            try {
                const res = await fetch('/api/booking/reject', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token, reason: 'RECHAZO' }),
                });

                const data = (await res.json()) as RejectResult;
                if (data.success) {
                    setRejectResult(data);
                } else {
                    setRejectResult({
                        success: false,
                        error: data.error ?? 'No se pudo procesar el rechazo ni el failover Buy Box.',
                    });
                }
            } catch {
                setRejectResult({
                    success: false,
                    error: 'Error de red al procesar el rechazo Buy Box.',
                });
            }
        });
    };

    const slaHours = Math.max(
        2,
        Math.round((state.slaTotalMs ?? 2 * 60 * 60 * 1000) / (60 * 60 * 1000))
    );
    const fianzaDeducibleEur = Math.max(
        DEPOSITO_STRIPE_EUR,
        state.depositAmountEur ?? DEPOSITO_STRIPE_EUR
    );
    const hasLinePrice = typeof state.linePriceEur === 'number' && state.linePriceEur > 0;
    const grossBaseEur = hasLinePrice ? (state.linePriceEur as number) : TARIFA_BASE_SOLISTA_EUR;
    const netoArtistaEur = Math.round(grossBaseEur * SPLIT_SOBERANO.artista * 100) / 100;

    return (
        <main className="min-h-screen bg-[#030305] text-white pt-28 pb-20 px-4 md:px-8 flex items-center justify-center selection:bg-[#ecb613] selection:text-black">
            <div className="w-full max-w-xl space-y-6">
                <div className="text-center space-y-2">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ecb613]/10 border border-[#ecb613]/30 text-[#ecb613] font-mono text-xs uppercase tracking-widest">
                        <Sparkles size={13} className="text-[#ecb613]" />
                        <span>Portal 2PC de Confirmación Soberana</span>
                    </div>
                    <h1 className="text-4xl sm:text-5xl font-black uppercase tracking-tight text-white">
                        Acuse de Recibo de Reserva
                    </h1>
                    <p className="text-xs text-zinc-400 font-mono">
                        Productora EAR // Two-Phase Commit &amp; Resiliencia Buy Box
                    </p>
                </div>

                {state.loading && (
                    <div className="rounded-3xl bg-[#09090d]/80 border border-white/10 p-8 text-center space-y-4 backdrop-blur-md">
                        <div className="w-10 h-10 border-2 border-[#ecb613] border-t-transparent rounded-full animate-spin mx-auto" />
                        <p className="text-xs font-mono text-zinc-400">
                            Verificando firma criptográfica HMAC SHA-256...
                        </p>
                    </div>
                )}

                {!state.loading && !state.valid && (
                    <div className="rounded-3xl bg-red-950/30 border border-red-500/30 p-8 text-center space-y-4 backdrop-blur-md">
                        <div className="w-12 h-12 rounded-2xl bg-red-500/20 text-red-400 flex items-center justify-center mx-auto border border-red-500/30">
                            <AlertCircle size={24} />
                        </div>
                        <h2 className="text-lg font-bold text-white">Invitación No Disponible</h2>
                        <p className="text-xs text-zinc-300 font-mono leading-relaxed max-w-md mx-auto">
                            {state.error}
                        </p>
                        <div className="pt-2">
                            <a
                                href={`tel:${CENTRALITA_EAR_OS.replace(/\s+/g, '')}`}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/5 border border-white/15 text-xs font-mono text-white hover:bg-white/10 transition-colors"
                            >
                                <PhoneCall size={14} className="text-[#ecb613]" />
                                <span>Centralita Oficial ({CENTRALITA_EAR_OS})</span>
                            </a>
                        </div>
                    </div>
                )}

                {!state.loading && state.valid && !acceptResult?.success && !rejectResult?.success && (
                    <div className="rounded-3xl bg-[#09090d]/90 border border-white/10 p-6 sm:p-8 space-y-6 backdrop-blur-md shadow-[0_0_25px_rgba(236,182,19,0.12)]">
                        <div className="p-4 rounded-2xl bg-[#ecb613]/10 border border-[#ecb613]/30 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <Clock size={18} className="text-[#ecb613] animate-pulse" />
                                <div>
                                    <span className="text-[10px] uppercase font-mono tracking-wider text-zinc-400 block">
                                        Ventana SLA Restante
                                    </span>
                                    <span className="text-lg font-mono font-black text-[#ecb613]">
                                        {formatTimeRemaining(timeLeftMs)}
                                    </span>
                                </div>
                            </div>
                            <span className="text-[9px] font-mono px-2 py-1 rounded bg-[#ecb613]/20 text-[#ecb613] border border-[#ecb613]/40 uppercase font-bold">
                                SLA {slaHours} Horas
                            </span>
                        </div>

                        <div className="space-y-3">
                            <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                                Datos de la Partida Solicitada
                            </h3>
                            <div className="p-4 rounded-2xl bg-black/50 border border-white/5 space-y-3 font-mono text-xs">
                                <div className="flex items-center justify-between pb-2 border-b border-white/5">
                                    <span className="text-zinc-400">Expediente ID</span>
                                    <span className="font-bold text-white tracking-wider">
                                        {state.payload?.orderId ?? state.payload?.requestId}
                                    </span>
                                </div>
                                {state.payload?.lineId && (
                                    <div className="flex items-center justify-between pb-2 border-b border-white/5">
                                        <span className="text-zinc-400">Partida</span>
                                        <span className="text-zinc-200">{state.payload.lineId}</span>
                                    </div>
                                )}
                                <div className="flex items-center justify-between pb-2 border-b border-white/5">
                                    <span className="text-zinc-400">Proveedor Titular</span>
                                    <span className="text-[#AAD6CD] font-bold">
                                        {state.payload?.providerId}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between pb-2 border-b border-white/5">
                                    <span className="text-zinc-400">Fianza Paramétrica Deducible</span>
                                    <span className="text-[#00E5FF] font-bold">
                                        {fianzaDeducibleEur.toFixed(2)} €
                                    </span>
                                </div>
                                <div className="flex items-center justify-between pt-1">
                                    <div className="flex items-center gap-1.5">
                                        <Sparkles size={14} className="text-[#ecb613]" />
                                        <span className="text-white font-bold">
                                            Liquidación Split Soberano (80%)
                                        </span>
                                    </div>
                                    <span className="text-base font-black text-[#ecb613]">
                                        {hasLinePrice
                                            ? `${netoArtistaEur.toFixed(2)} €`
                                            : `Desde ${netoArtistaEur.toFixed(2)} €`}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 text-[11px] font-mono text-zinc-400 space-y-1">
                            <div className="flex items-center gap-1.5 text-white font-bold">
                                <ShieldCheck size={14} className="text-[#ecb613]" />
                                <span>Protocolo Default-Deny &amp; Resiliencia Buy Box</span>
                            </div>
                            <p className="text-[10px] text-zinc-400 leading-tight">
                                Sin tu confirmación expresa (&quot;OK&quot;) no se emite contrato. Si no puedes atender la fecha,
                                el rechazo conmuta automáticamente esta partida al siguiente proveedor homologado más cercano.
                            </p>
                        </div>

                        {(acceptResult?.error || rejectResult?.error) && (
                            <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-xs font-mono text-red-300">
                                {acceptResult?.error ?? rejectResult?.error}
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row gap-3">
                            <button
                                type="button"
                                onClick={handleAcceptBooking}
                                disabled={isPending || timeLeftMs <= 0}
                                className="flex-1 py-4 px-5 rounded-2xl bg-gradient-to-r from-[#ecb613] via-amber-400 to-[#ecb613] hover:brightness-110 text-black font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <Lock size={16} />
                                <span>Confirmar OK y Desbloquear Fianza</span>
                                <ArrowRight size={16} />
                            </button>

                            <button
                                type="button"
                                onClick={handleRejectBooking}
                                disabled={isPending || timeLeftMs <= 0}
                                className="py-4 px-5 rounded-2xl bg-white/5 hover:bg-red-950/50 border border-white/15 hover:border-red-500/40 text-zinc-200 hover:text-red-200 font-mono font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <XCircle size={16} />
                                <span>Rechazar (Buy Box)</span>
                            </button>
                        </div>
                    </div>
                )}

                {acceptResult?.success && (
                    <div className="rounded-3xl bg-[#09090d]/90 border border-emerald-500/40 p-6 sm:p-8 space-y-6 backdrop-blur-md text-center">
                        <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
                            <CheckCircle2 size={32} />
                        </div>
                        <div className="space-y-2">
                            <h2 className="text-xl sm:text-2xl font-black text-white uppercase">
                                Confirmación &quot;OK&quot; Registrada
                            </h2>
                            <p className="text-xs font-mono text-zinc-300">{acceptResult.message}</p>
                        </div>

                        {acceptResult.checkoutUrl && (
                            <div className="p-4 rounded-2xl bg-black/60 border border-white/10 space-y-3 text-left">
                                <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest block">
                                    Enlace de Fianza Paramétrica ({(acceptResult.depositAmountEur ?? fianzaDeducibleEur).toFixed(2)} €)
                                </span>
                                <div className="p-3 rounded-xl bg-white/5 border border-white/10 font-mono text-xs text-[#00E5FF] break-all flex items-center justify-between gap-2">
                                    <span className="truncate">{acceptResult.checkoutUrl}</span>
                                    <a
                                        href={acceptResult.checkoutUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="shrink-0 p-1.5 rounded-lg bg-[#00E5FF]/20 text-[#00E5FF] hover:bg-[#00E5FF] hover:text-black transition-colors"
                                        title="Abrir Pasarela de Pago"
                                    >
                                        <ExternalLink size={14} />
                                    </a>
                                </div>
                            </div>
                        )}

                        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                            <Link
                                href="/artistas/dashboard"
                                className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-mono text-xs font-bold transition-colors"
                            >
                                Panel de Proveedor
                            </Link>
                            <Link
                                href="/"
                                className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white font-mono text-xs transition-colors"
                            >
                                Volver al Inicio
                            </Link>
                        </div>
                    </div>
                )}

                {rejectResult?.success && (
                    <div className="rounded-3xl bg-[#09090d]/90 border border-amber-500/40 p-6 sm:p-8 space-y-5 backdrop-blur-md text-center">
                        <div className="w-16 h-16 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto border border-amber-500/30">
                            <RefreshCw size={28} />
                        </div>
                        <div className="space-y-2">
                            <h2 className="text-xl font-black text-white uppercase">
                                Rechazo Procesado · Failover Buy Box
                            </h2>
                            <p className="text-xs font-mono text-zinc-300">
                                {rejectResult.switched
                                    ? `Partida conmutada automáticamente de ${rejectResult.previousProviderId} al proveedor homologado ${rejectResult.newProviderId}. Las partidas confirmadas permanecen intactas.`
                                    : 'Rechazo registrado en el expediente. Centralita EAR coordinará cobertura alternativa.'}
                            </p>
                        </div>
                        <Link
                            href="/"
                            className="inline-flex px-6 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-mono text-xs font-bold transition-colors"
                        >
                            Volver al Inicio
                        </Link>
                    </div>
                )}
            </div>
        </main>
    );
}

export default function BookingAcceptPage() {
    return (
        <Suspense
            fallback={
                <main className="min-h-screen bg-[#030305] text-white flex items-center justify-center p-4">
                    <div className="w-8 h-8 border-2 border-[#ecb613] border-t-transparent rounded-full animate-spin" />
                </main>
            }
        >
            <BookingAcceptContent />
        </Suspense>
    );
}
