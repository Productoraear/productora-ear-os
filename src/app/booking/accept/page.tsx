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
    Copy,
    Check,
    Calendar,
    Users,
    Utensils,
    AlertTriangle,
    LayoutGrid,
    PenTool,
} from 'lucide-react';
import {
    DEPOSITO_STRIPE_EUR,
    CENTRALITA_EAR_OS,
} from '@/lib/constants/ear-os-ssot';
import {
    DigitalSignaturePad,
    type SignatureData,
} from '@/components/booking/DigitalSignaturePad';

const SEATING_PLANNER_ROLES = [
    'finca',
    'restaurante',
    'catering',
    'wedding',
    'coordinador',
    'FINCA_ALQUILER',
    'CATERING_BODA',
    'WEDDING_PLANNER',
] as const;

const PRESIGN_STORAGE_PREFIX = 'ear-os:provider-presign:';

interface ProviderSignaturePayload {
    sha256: string;
    timestamp: string;
    mode: 'manual' | 'pre-authorized';
    dataUrl?: string;
}

interface SavedPreSignature {
    sha256: string;
    timestamp: string;
}

function isSeatingPlannerEligible(
    category?: string | null,
    providerId?: string | null,
    providerName?: string | null
): boolean {
    const idLower = (providerId ?? '').toLowerCase();
    const nameLower = (providerName ?? '').toLowerCase();
    if (idLower.includes('ezkertza') || nameLower.includes('ezkertza')) {
        return true;
    }
    const normalized = (category ?? '').trim().toLowerCase();
    if (!normalized) return false;
    return SEATING_PLANNER_ROLES.some((role) => normalized.includes(role.toLowerCase()));
}

function readSavedPreSignature(providerId: string): SavedPreSignature | null {
    if (typeof window === 'undefined' || !providerId) return null;
    try {
        const raw = window.localStorage.getItem(`${PRESIGN_STORAGE_PREFIX}${providerId}`);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (
            typeof parsed === 'object' &&
            parsed !== null &&
            typeof (parsed as SavedPreSignature).sha256 === 'string' &&
            typeof (parsed as SavedPreSignature).timestamp === 'string' &&
            (parsed as SavedPreSignature).sha256.length > 0
        ) {
            return parsed as SavedPreSignature;
        }
        return null;
    } catch {
        return null;
    }
}

function writeSavedPreSignature(providerId: string, sig: SavedPreSignature | null): void {
    if (typeof window === 'undefined' || !providerId) return;
    try {
        const key = `${PRESIGN_STORAGE_PREFIX}${providerId}`;
        if (!sig) {
            window.localStorage.removeItem(key);
        } else {
            window.localStorage.setItem(key, JSON.stringify(sig));
        }
    } catch {
        // Ignore storage errors (private browsing / quota)
    }
}

const DIETARY_LABELS: Readonly<Record<string, string>> = {
    celiaco: 'Celíaco',
    vegano: 'Vegano',
    vegetariano: 'Vegetariano',
    sin_lactosa: 'Sin lactosa',
    alergia_grave: 'Alergia grave',
    menu_infantil: 'Menú infantil',
};

interface BookingProposalDetails {
    requestId: string;
    providerId: string;
    providerName: string;
    category: string;
    clientName: string;
    clientPhone: string;
    eventDate: string;
    eventLocation: string;
    startTime?: string | null;
    durationHours?: number | null;
    eventType?: string | null;
    venueAddress?: string | null;
    city?: string | null;
    guests: number;
    childrenCount: number;
    menuName?: string | null;
    dietaryTags: readonly string[];
    notes?: string | null;
    seatingPlanToken?: string | null;
    budgetEur: number;
    depositEur: number;
}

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
    proposal?: BookingProposalDetails | null;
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
    providerSigned?: boolean;
    providerSignatureSha256?: string | null;
    providerSignatureMode?: 'manual' | 'pre-authorized' | null;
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
    const [copiedLink, setCopiedLink] = useState<boolean>(false);
    const [providerSignature, setProviderSignature] = useState<ProviderSignaturePayload | null>(null);
    const [savedPreSignature, setSavedPreSignature] = useState<SavedPreSignature | null>(null);
    const [usePreSignature, setUsePreSignature] = useState<boolean>(false);
    const [showManualPad, setShowManualPad] = useState<boolean>(true);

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
                    proposal?: BookingProposalDetails | null;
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
                        proposal: data.proposal ?? null,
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

    useEffect(() => {
        const providerId = state.payload?.providerId;
        if (!providerId) return;
        const stored = readSavedPreSignature(providerId);
        if (stored) {
            setSavedPreSignature(stored);
            setUsePreSignature(true);
            setShowManualPad(false);
            setProviderSignature({
                sha256: stored.sha256,
                timestamp: stored.timestamp,
                mode: 'pre-authorized',
            });
        } else {
            setSavedPreSignature(null);
            setShowManualPad(true);
        }
    }, [state.payload?.providerId]);

    const handleSignatureSealed = (sig: SignatureData) => {
        const payloadSig: ProviderSignaturePayload = {
            sha256: sig.sha256,
            timestamp: sig.timestamp,
            mode: 'manual',
            dataUrl: sig.base64,
        };
        setProviderSignature(payloadSig);
        const providerId = state.payload?.providerId;
        if (usePreSignature && providerId) {
            const toSave: SavedPreSignature = { sha256: sig.sha256, timestamp: sig.timestamp };
            writeSavedPreSignature(providerId, toSave);
            setSavedPreSignature(toSave);
        }
    };

    const handleSignatureCleared = () => {
        setProviderSignature(null);
    };

    const handleTogglePreSignature = (checked: boolean) => {
        setUsePreSignature(checked);
        const providerId = state.payload?.providerId;
        if (!providerId) return;

        if (checked) {
            if (providerSignature) {
                const toSave: SavedPreSignature = {
                    sha256: providerSignature.sha256,
                    timestamp: providerSignature.timestamp,
                };
                writeSavedPreSignature(providerId, toSave);
                setSavedPreSignature(toSave);
            } else if (savedPreSignature) {
                setProviderSignature({
                    sha256: savedPreSignature.sha256,
                    timestamp: savedPreSignature.timestamp,
                    mode: 'pre-authorized',
                });
                setShowManualPad(false);
            }
        } else {
            writeSavedPreSignature(providerId, null);
            setSavedPreSignature(null);
            if (providerSignature?.mode === 'pre-authorized') {
                setProviderSignature(null);
                setShowManualPad(true);
            }
        }
    };

    const handleAcceptBooking = () => {
        startTransition(async () => {
            try {
                const res = await fetch('/api/booking/accept', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        token,
                        ...(providerSignature ? { providerSignature } : {}),
                    }),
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

    const handleCopyCheckoutLink = async (url: string) => {
        try {
            await navigator.clipboard.writeText(url);
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2500);
        } catch {
            setCopiedLink(false);
        }
    };

    const formatDisplayDate = (isoDate?: string): string => {
        if (!isoDate) return 'Por confirmar';
        const parsed = new Date(isoDate);
        if (Number.isNaN(parsed.getTime())) return isoDate.slice(0, 10);
        return new Intl.DateTimeFormat('es-ES', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        }).format(parsed);
    };

    const formatEur = (amount: number): string =>
        new Intl.NumberFormat('es-ES', {
            style: 'currency',
            currency: 'EUR',
            maximumFractionDigits: 0,
        }).format(amount);

    const slaHours = Math.max(
        2,
        Math.round((state.slaTotalMs ?? 24 * 60 * 60 * 1000) / (60 * 60 * 1000))
    );
    const fianzaDeducibleEur = Math.max(
        DEPOSITO_STRIPE_EUR,
        state.depositAmountEur ?? DEPOSITO_STRIPE_EUR
    );
    const proposal = state.proposal ?? null;
    const estimatedTotalEur =
        proposal?.budgetEur ?? (typeof state.linePriceEur === 'number' && state.linePriceEur > 0 ? state.linePriceEur : null);
    const showSeatingPlannerLink =
        Boolean(proposal?.seatingPlanToken) ||
        isSeatingPlannerEligible(
            proposal?.category,
            proposal?.providerId ?? state.payload?.providerId,
            proposal?.providerName
        );
    const seatingPlannerHref = proposal?.seatingPlanToken
        ? `/seating-planner#plan=${encodeURIComponent(proposal.seatingPlanToken)}`
        : '/seating-planner';

    return (
        <main className="min-h-screen bg-[#030305] text-white pt-24 pb-20 px-4 md:px-8 flex items-center justify-center selection:bg-[#ecb613] selection:text-black">
            <div className="w-full max-w-xl space-y-6">
                <div className="text-center space-y-2">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ecb613]/10 border border-[#ecb613]/30 text-[#ecb613] font-mono text-xs uppercase tracking-widest">
                        <Sparkles size={13} className="text-[#ecb613]" />
                        <span>Confirmación de Disponibilidad</span>
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-white">
                        Expediente de Reserva para Confirmar
                    </h1>
                    <p className="text-xs text-zinc-400">
                        Revisa los detalles de la solicitud y confirma en un clic para habilitar la fianza deducible.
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
                            <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                                Expediente de Reserva para Confirmar
                            </h2>
                            <div className="p-4 sm:p-5 rounded-2xl bg-black/50 border border-white/10 space-y-3 text-sm">
                                <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-white/5">
                                    <span className="text-zinc-400 text-xs flex items-center gap-1.5">
                                        <Calendar size={14} className="text-[#ecb613]" /> Fecha y hora
                                    </span>
                                    <span className="font-semibold text-white text-right capitalize">
                                        {formatDisplayDate(proposal?.eventDate)}
                                        {proposal?.startTime ? ` · ${proposal.startTime}` : ''}
                                    </span>
                                </div>

                                <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-white/5">
                                    <span className="text-zinc-400 text-xs">Evento / Proveedor</span>
                                    <span className="font-semibold text-white text-right">
                                        {proposal?.eventType ? `${proposal.eventType} · ` : ''}
                                        {proposal?.providerName ?? state.payload?.providerId}
                                    </span>
                                </div>

                                {proposal && (
                                    <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-white/5">
                                        <span className="text-zinc-400 text-xs">Cliente</span>
                                        <span className="text-zinc-100 text-right">
                                            {proposal.clientName}
                                            {proposal.clientPhone ? ` · ${proposal.clientPhone}` : ''}
                                        </span>
                                    </div>
                                )}

                                <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-white/5">
                                    <span className="text-zinc-400 text-xs flex items-center gap-1.5">
                                        <Users size={14} className="text-[#ecb613]" /> Comensales
                                    </span>
                                    <span className="font-semibold text-white text-right">
                                        {proposal
                                            ? `${proposal.guests} adultos${proposal.childrenCount > 0 ? ` + ${proposal.childrenCount} niños` : ''}`
                                            : 'Por confirmar'}
                                    </span>
                                </div>

                                <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-white/5">
                                    <span className="text-zinc-400 text-xs flex items-center gap-1.5">
                                        <Utensils size={14} className="text-[#ecb613]" /> Menú elegido
                                    </span>
                                    <span className="font-semibold text-white text-right">
                                        {proposal?.menuName || 'A la carta / Por definir'}
                                    </span>
                                </div>

                                {proposal && proposal.dietaryTags.length > 0 && (
                                    <div className="pb-2.5 border-b border-white/5 space-y-2">
                                        <span className="text-amber-300 text-xs font-semibold flex items-center gap-1.5">
                                            <AlertTriangle size={14} /> Alertas de dietas y alergias (sin suplemento)
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {proposal.dietaryTags.map((tag) => (
                                                <span
                                                    key={tag}
                                                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold"
                                                >
                                                    {DIETARY_LABELS[tag] ?? tag}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/5">
                                    <span className="text-zinc-400 text-xs">Total estimado</span>
                                    <span className="text-base font-black text-[#ecb613]">
                                        {estimatedTotalEur !== null ? formatEur(estimatedTotalEur) : 'Por confirmar'}
                                    </span>
                                </div>

                                <div className="flex items-center justify-between gap-3">
                                    <span className="text-zinc-400 text-xs">Fianza deducible a habilitar</span>
                                    <span className="text-emerald-300 font-bold text-sm">
                                        {fianzaDeducibleEur.toFixed(0)} €
                                    </span>
                                </div>

                                {proposal?.notes && (
                                    <div className="pt-2.5 border-t border-white/5">
                                        <span className="text-zinc-400 text-xs block mb-1">Notas del cliente</span>
                                        <p className="text-xs text-zinc-200 leading-relaxed bg-white/[0.03] p-3 rounded-xl border border-white/5">
                                            {proposal.notes}
                                        </p>
                                    </div>
                                )}

                                {showSeatingPlannerLink && (
                                    <div className="pt-2.5 border-t border-white/5 flex items-center justify-between gap-3">
                                        <span className="text-zinc-400 text-xs flex items-center gap-1.5">
                                            <LayoutGrid size={14} className="text-[#ecb613]" /> Plano de mesas
                                        </span>
                                        <a
                                            href={seatingPlannerHref}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ecb613]/15 hover:bg-[#ecb613]/25 border border-[#ecb613]/40 text-[#ecb613] text-xs font-semibold transition-colors"
                                        >
                                            <span>Ver / Editar Plano de Mesas</span>
                                            <ExternalLink size={12} />
                                        </a>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="space-y-3">
                            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-white/[0.02] border border-white/10 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={usePreSignature}
                                    onChange={(e) => handleTogglePreSignature(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 rounded border-white/20 bg-black text-[#ecb613] focus:ring-[#ecb613]"
                                />
                                <span className="text-xs text-zinc-300 leading-relaxed">
                                    Usar/guardar mi firma como pre-firma autorizada para próximas reservas
                                </span>
                            </label>

                            {!showManualPad && savedPreSignature && providerSignature?.mode === 'pre-authorized' ? (
                                <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-semibold">
                                            <ShieldCheck size={15} />
                                            <span>Pre-firma autorizada lista (1 clic)</span>
                                        </div>
                                        <p className="text-[11px] font-mono text-zinc-400">
                                            SHA-256: {savedPreSignature.sha256.slice(0, 16)}...{savedPreSignature.sha256.slice(-8)}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowManualPad(true);
                                            setProviderSignature(null);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 transition-colors cursor-pointer"
                                    >
                                        <PenTool size={12} />
                                        <span>Firmar manualmente</span>
                                    </button>
                                </div>
                            ) : (
                                <DigitalSignaturePad
                                    signerName={proposal?.providerName ?? state.payload?.providerId ?? 'Proveedor'}
                                    signerRole="Proveedor Homologado"
                                    onSigned={handleSignatureSealed}
                                    onClear={handleSignatureCleared}
                                    disabled={isPending}
                                />
                            )}
                        </div>

                        <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 text-xs text-zinc-400 space-y-1">
                            <div className="flex items-center gap-1.5 text-white font-semibold">
                                <ShieldCheck size={14} className="text-[#ecb613]" />
                                <span>Bloqueo inmediato de agenda al confirmar</span>
                            </div>
                            <p className="text-[11px] text-zinc-400 leading-relaxed">
                                Al pulsar aceptar, la fecha queda bloqueada automáticamente y se genera el enlace seguro para que el cliente formalice la fianza deducible de {fianzaDeducibleEur.toFixed(0)} €.
                            </p>
                        </div>

                        {(acceptResult?.error || rejectResult?.error) && (
                            <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-xs text-red-300">
                                {acceptResult?.error ?? rejectResult?.error}
                            </div>
                        )}

                        <div className="flex flex-col gap-3">
                            <button
                                type="button"
                                onClick={handleAcceptBooking}
                                disabled={isPending || timeLeftMs <= 0}
                                className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-[#ecb613] via-amber-400 to-[#ecb613] hover:brightness-110 text-black font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-lg shadow-[#ecb613]/20"
                            >
                                <Lock size={16} />
                                <span>Aceptar Reserva y Enviar Enlace de Fianza (1 Clic)</span>
                                <ArrowRight size={16} />
                            </button>

                            <button
                                type="button"
                                onClick={handleRejectBooking}
                                disabled={isPending || timeLeftMs <= 0}
                                className="w-full py-3 px-4 rounded-xl bg-white/5 hover:bg-red-950/40 border border-white/10 hover:border-red-500/40 text-zinc-400 hover:text-red-200 font-medium text-xs flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <XCircle size={15} />
                                <span>No tengo disponibilidad en esta fecha</span>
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
                            {acceptResult.providerSigned && acceptResult.providerSignatureSha256 && (
                                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono">
                                    <ShieldCheck size={13} />
                                    <span>
                                        Firma ({acceptResult.providerSignatureMode}) ·{' '}
                                        {acceptResult.providerSignatureSha256.slice(0, 12)}...
                                    </span>
                                </div>
                            )}
                        </div>

                        {acceptResult.checkoutUrl && (
                            <div className="p-4 rounded-2xl bg-black/60 border border-white/10 space-y-3 text-left">
                                <span className="text-[11px] text-zinc-400 uppercase tracking-wider block">
                                    Enlace de Fianza Deducible ({(acceptResult.depositAmountEur ?? fianzaDeducibleEur).toFixed(0)} €)
                                </span>
                                <div className="p-3 rounded-xl bg-white/5 border border-white/10 font-mono text-xs text-[#00E5FF] break-all">
                                    {acceptResult.checkoutUrl}
                                </div>
                                <div className="flex flex-col sm:flex-row gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => void handleCopyCheckoutLink(acceptResult.checkoutUrl as string)}
                                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#ecb613] hover:bg-[#f5c538] text-black font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
                                    >
                                        {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                                        <span>{copiedLink ? 'Enlace copiado' : 'Copiar enlace en 1 clic'}</span>
                                    </button>
                                    <a
                                        href={acceptResult.checkoutUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-colors"
                                    >
                                        <ExternalLink size={14} />
                                        <span>Abrir pasarela</span>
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
