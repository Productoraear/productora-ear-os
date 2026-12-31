'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { SignIn2 } from '@/components/ui/clean-minimal-sign-in';
import { VarenoFocusMedia } from '@/components/ui/VarenoFocusCard';

interface TeamQuickAccount {
  name: string;
  email: string;
  role: 'admin' | 'editor';
  desc: string;
}

const AUTHORIZED_ACCOUNTS: TeamQuickAccount[] = [
  {
    name: 'Edwin Agudelo',
    email: 'productoraear@gmail.com',
    role: 'admin',
    desc: 'Dirección',
  },
  {
    name: 'Adriana',
    email: 'adri521@hotmail.com',
    role: 'editor',
    desc: 'Marketing',
  },
  {
    name: 'Leire Agudelo',
    email: 'agudeloleire@gmail.com',
    role: 'editor',
    desc: 'Campañas',
  },
];

function safeInternalTarget(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/admin';
  return raw;
}

function OmniAuthLoginForm(): React.JSX.Element | null {
  const searchParams = useSearchParams();

  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<'login' | 'recovery'>('login');

  const [authRole, setAuthRole] = useState<'admin' | 'editor' | 'partner'>('admin');
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState('productoraear@gmail.com');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code2fa, setCode2fa] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [recPhase, setRecPhase] = useState<1 | 2 | 3>(1);
  const [recEmail, setRecEmail] = useState('productoraear@gmail.com');
  const [recOtp, setRecOtp] = useState('');
  const [recPassword, setRecPassword] = useState('');
  const [rec2fa, setRec2fa] = useState('');
  const [phase2Token, setPhase2Token] = useState('');
  const [recSuccessMsg, setRecSuccessMsg] = useState<string | null>(null);

  const fromPath = safeInternalTarget(searchParams.get('from'));

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleStep1 = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      if (authRole === 'admin') {
        const checkRes = await fetch('/api/auth/admin-verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, role: 'admin', action: 'check-password' }),
        });

        const checkData: { success?: boolean; bypass?: string; message?: string } =
          await checkRes.json().catch(() => ({}));

        if (checkRes.ok && checkData.success === true) {
          if (typeof checkData.bypass === 'string' && checkData.bypass.length > 0) {
            window.location.href = fromPath || '/admin';
            return;
          }
          setInfoMsg('Abre tu aplicación de autenticación e introduce el código de 6 dígitos.');
          setStep(2);
          return;
        }

        setError(checkData.message || 'Contraseña incorrecta.');
        return;
      }

      if (authRole === 'editor') {
        await handleEditorLogin();
      }
    } catch {
      setError('No se pudo conectar con el servidor. Vuelve a intentarlo.');
    } finally {
      setLoading(false);
    }
  };

  const handleEditorLogin = async (): Promise<void> => {
    try {
      const res = await fetch('/api/auth/admin-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, role: 'editor' }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };
      if (res.ok && data.success) {
        window.location.href = fromPath || '/admin';
      } else {
        setError(data.message || 'Acceso de marketing no autorizado.');
      }
    } catch {
      setError('No se pudo verificar la cuenta de marketing.');
    }
  };

  const handleStep2 = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/admin-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, code2fa, role: 'admin' }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };

      if (res.ok && data.success) {
        window.location.href = fromPath || '/admin';
      } else {
        setError(data.message || 'Código incorrecto o caducado.');
      }
    } catch {
      setError('No se pudo validar el código de verificación.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecoveryPhase1 = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    setRecSuccessMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/recovery-3phase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'phase1_send_otp', email: recEmail }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };

      if (res.ok && data.success) {
        setRecSuccessMsg(data.message ?? 'Código enviado.');
        setRecPhase(2);
      } else {
        setError(data.message || 'No se pudo enviar el código de verificación.');
      }
    } catch {
      setError('No se pudo conectar con el servicio de recuperación.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecoveryPhase2 = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    setRecSuccessMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/recovery-3phase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'phase2_verify_password',
          otpCode: recOtp,
          password: recPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        phase2Token?: string;
        message?: string;
      };

      if (res.ok && data.success) {
        setPhase2Token(data.phase2Token ?? '');
        setRecSuccessMsg(data.message ?? 'Contraseña verificada.');
        setRecPhase(3);
      } else {
        setError(data.message || 'Código o contraseña incorrectos.');
      }
    } catch {
      setError('No se pudo validar el paso 2.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecoveryPhase3 = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/recovery-3phase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'phase3_verify_authenticator',
          phase2Token,
          code2fa: rec2fa,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };

      if (res.ok && data.success) {
        setRecSuccessMsg('Acceso restaurado correctamente. Entrando...');
        window.setTimeout(() => {
          window.location.href = fromPath || '/admin';
        }, 900);
      } else {
        setError(data.message || 'Código de autenticación incorrecto.');
      }
    } catch {
      setError('No se pudo completar la recuperación.');
    } finally {
      setLoading(false);
    }
  };

  if (!mounted) return null;

  const loginBackHref = fromPath !== '/admin' ? `/login?from=${encodeURIComponent(fromPath)}` : '/login';

  return (
    <div className="min-h-dvh w-full pt-16 bg-[#FFFFFF] text-[#050609] font-sans grid grid-cols-1 lg:grid-cols-12">
      {/* Columna izquierda · Base 90 % Spector Luminoso */}
      <section className="flex flex-col justify-between px-6 py-10 sm:px-12 lg:col-span-6 lg:px-16 xl:px-20 border-b lg:border-b-0 lg:border-r border-black/10">
        <div className="flex items-center justify-between gap-4">
          <Link
            href={loginBackHref}
            className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[#050609] hover:text-[#E5412D] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Volver a Google</span>
          </Link>
          <span className="rounded-[2px] border border-black/15 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">
            Acceso directo
          </span>
        </div>

        <div className="mx-auto w-full max-w-md py-10 space-y-6">
          <header className="space-y-2.5">
            <span className="inline-block rounded-[2px] border border-[#E5412D]/30 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#E5412D]">
              Destino · {fromPath}
            </span>
            <h1 className="text-[32px] font-semibold leading-[1.08] tracking-[-0.03em] text-[#050609]">
              Correo y contraseña
            </h1>
            <p className="text-[14px] leading-[1.55] text-[#52565E]">
              Accede con tu perfil autorizado o restaura tu entrada en tres pasos.
            </p>
          </header>

          {/* Pestañas: Acceso directo / Recuperación */}
          <div className="grid grid-cols-2 border border-black/15 bg-[#F9F9F9] p-1 rounded-[2px]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('login');
                setError(null);
              }}
              className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-[2px] font-mono text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                activeTab === 'login'
                  ? 'bg-[#050609] text-[#FFFFFF]'
                  : 'text-[#52565E] hover:text-[#050609]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Entrar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('recovery');
                setError(null);
                setRecPhase(1);
              }}
              className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-[2px] font-mono text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                activeTab === 'recovery'
                  ? 'bg-[#050609] text-[#FFFFFF]'
                  : 'text-[#52565E] hover:text-[#050609]'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recuperar</span>
            </button>
          </div>

          {activeTab === 'login' && (
            <div className="space-y-5">
              {/* Selector de perfil */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthRole('admin');
                    setEmail('productoraear@gmail.com');
                    setStep(1);
                    setError(null);
                  }}
                  className={`rounded-none border p-3 text-left transition-colors cursor-pointer ${
                    authRole === 'admin'
                      ? 'border-[#E5412D] bg-[#FFFFFF] text-[#050609]'
                      : 'border-black/10 bg-[#F9F9F9] text-[#52565E] hover:border-black/30'
                  }`}
                >
                  <ShieldCheck className="mb-1.5 h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                  <div className="font-mono text-[10px] uppercase tracking-[0.08em] font-medium">Dirección</div>
                  <div className="text-[11px] text-[#52565E]">Edwin Agudelo</div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthRole('editor');
                    setEmail('adri521@hotmail.com');
                    setStep(1);
                    setError(null);
                  }}
                  className={`rounded-none border p-3 text-left transition-colors cursor-pointer ${
                    authRole === 'editor'
                      ? 'border-[#E5412D] bg-[#FFFFFF] text-[#050609]'
                      : 'border-black/10 bg-[#F9F9F9] text-[#52565E] hover:border-black/30'
                  }`}
                >
                  <Edit3 className="mb-1.5 h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                  <div className="font-mono text-[10px] uppercase tracking-[0.08em] font-medium">Marketing</div>
                  <div className="text-[11px] text-[#52565E]">Adriana / Leire</div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthRole('partner');
                    setError(null);
                  }}
                  className={`rounded-none border p-3 text-left transition-colors cursor-pointer ${
                    authRole === 'partner'
                      ? 'border-[#E5412D] bg-[#FFFFFF] text-[#050609]'
                      : 'border-black/10 bg-[#F9F9F9] text-[#52565E] hover:border-black/30'
                  }`}
                >
                  <UserCheck className="mb-1.5 h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                  <div className="font-mono text-[10px] uppercase tracking-[0.08em] font-medium">Clientes</div>
                  <div className="text-[11px] text-[#52565E]">Empresas</div>
                </button>
              </div>

              {authRole === 'partner' && (
                <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-4">
                  <SignIn2
                    onSuccess={() => {
                      window.location.href = fromPath !== '/admin' ? fromPath : '/portal/alquileres';
                    }}
                  />
                </div>
              )}

              {authRole !== 'partner' && step === 1 && (
                <form onSubmit={handleStep1} className="space-y-4">
                  {authRole === 'admin' && (
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: 'Edwin Agudelo', mail: 'productoraear@gmail.com' },
                        { label: 'Cuenta Corporativa', mail: 'edwin@productoraear.com' },
                      ].map((acc) => (
                        <button
                          key={acc.mail}
                          type="button"
                          onClick={() => setEmail(acc.mail)}
                          className={`rounded-[2px] border px-3 py-2 text-left transition-colors cursor-pointer ${
                            email === acc.mail
                              ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                              : 'border-black/15 bg-[#F9F9F9] text-[#050609] hover:border-[#E5412D]'
                          }`}
                        >
                          <div className="text-[11px] font-medium">{acc.label}</div>
                          <div className="truncate font-mono text-[10px] opacity-75">{acc.mail}</div>
                        </button>
                      ))}
                    </div>
                  )}

                  {authRole === 'editor' && (
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: 'Adriana', mail: 'adri521@hotmail.com' },
                        { label: 'Leire Agudelo', mail: 'agudeloleire@gmail.com' },
                      ].map((acc) => (
                        <button
                          key={acc.mail}
                          type="button"
                          onClick={() => setEmail(acc.mail)}
                          className={`rounded-[2px] border px-3 py-2 text-left transition-colors cursor-pointer ${
                            email === acc.mail
                              ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                              : 'border-black/15 bg-[#F9F9F9] text-[#050609] hover:border-[#E5412D]'
                          }`}
                        >
                          <div className="text-[11px] font-medium">{acc.label}</div>
                          <div className="truncate font-mono text-[10px] opacity-75">{acc.mail}</div>
                        </button>
                      ))}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="login-email"
                      className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]"
                    >
                      Correo autorizado
                    </label>
                    <div className="relative">
                      <input
                        id="login-email"
                        name="email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="correo@productoraear.com"
                        className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] py-3 pl-10 pr-4 font-mono text-[13px] text-[#050609] focus:border-[#E5412D] focus:outline-none"
                      />
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#52565E]" aria-hidden="true" />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]"
                    >
                      Contraseña
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Introduce tu contraseña"
                        className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] py-3 pl-4 pr-11 text-[14px] text-[#050609] focus:border-[#E5412D] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#52565E] hover:text-[#050609] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div role="alert" className="flex items-center gap-2 rounded-none border border-[#E5412D]/40 bg-[#E5412D]/5 px-3.5 py-2.5 text-[12px] text-[#050609]">
                      <AlertCircle className="h-4 w-4 shrink-0 text-[#E5412D]" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#050609] px-5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#FFFFFF] transition-colors hover:bg-[#E5412D] disabled:opacity-60 cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {loading
                        ? 'Comprobando...'
                        : authRole === 'admin'
                          ? 'Continuar al código 2FA'
                          : 'Entrar al panel'}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>
              )}

              {step === 2 && authRole === 'admin' && (
                <form onSubmit={handleStep2} className="space-y-4">
                  <div className="rounded-none border border-black/15 bg-[#F9F9F9] p-4 space-y-1 text-[13px]">
                    <p className="flex items-center gap-1.5 font-medium text-[#050609]">
                      <ShieldCheck className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                      Verificación en dos pasos
                    </p>
                    <p className="text-[#52565E]">{infoMsg}</p>
                  </div>

                  <div>
                    <label
                      htmlFor="login-2fa"
                      className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]"
                    >
                      Código de 6 cifras
                    </label>
                    <input
                      id="login-2fa"
                      name="code2fa"
                      type="text"
                      maxLength={12}
                      autoFocus
                      required
                      value={code2fa}
                      onChange={(e) => setCode2fa(e.target.value)}
                      placeholder="000000"
                      className="w-full rounded-[2px] border border-black/25 bg-[#FFFFFF] px-4 py-3.5 text-center font-mono text-[22px] tracking-[0.28em] text-[#050609] focus:border-[#E5412D] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div role="alert" className="flex items-center gap-2 rounded-none border border-[#E5412D]/40 bg-[#E5412D]/5 px-3.5 py-2.5 text-[12px] text-[#050609]">
                      <AlertCircle className="h-4 w-4 shrink-0 text-[#E5412D]" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#FFFFFF] transition-colors hover:bg-[#c83422] disabled:opacity-60 cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>{loading ? 'Validando...' : 'Confirmar y entrar'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setError(null);
                    }}
                    className="w-full py-1 text-center font-mono text-[11px] uppercase tracking-[0.08em] text-[#52565E] hover:text-[#050609] cursor-pointer"
                  >
                    ← Volver a la contraseña
                  </button>
                </form>
              )}
            </div>
          )}

          {activeTab === 'recovery' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 border border-black/10 bg-[#F9F9F9] p-2.5 font-mono text-[10px] uppercase tracking-[0.08em]">
                {[
                  { n: 1, label: 'Correo' },
                  { n: 2, label: 'Contraseña' },
                  { n: 3, label: 'Código 2FA' },
                ].map((s) => (
                  <div
                    key={s.n}
                    className={`flex items-center justify-center gap-1.5 ${
                      recPhase >= s.n ? 'text-[#E5412D] font-medium' : 'text-[#52565E]'
                    }`}
                  >
                    <span>0{s.n}</span>
                    <span>{s.label}</span>
                  </div>
                ))}
              </div>

              {recPhase === 1 && (
                <form onSubmit={handleRecoveryPhase1} className="space-y-3">
                  <div className="space-y-1.5">
                    {AUTHORIZED_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => setRecEmail(acc.email)}
                        className={`flex w-full items-center justify-between rounded-[2px] border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                          recEmail === acc.email
                            ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                            : 'border-black/15 bg-[#F9F9F9] text-[#050609] hover:border-[#E5412D]'
                        }`}
                      >
                        <div>
                          <div className="text-[12px] font-medium">{acc.name}</div>
                          <div className="font-mono text-[10px] opacity-75">{acc.email}</div>
                        </div>
                        <span className="font-mono text-[10px] uppercase opacity-75">{acc.desc}</span>
                      </button>
                    ))}
                  </div>

                  <div>
                    <label
                      htmlFor="rec-email"
                      className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]"
                    >
                      Correo de recuperación
                    </label>
                    <input
                      id="rec-email"
                      name="recEmail"
                      type="email"
                      required
                      value={recEmail}
                      onChange={(e) => setRecEmail(e.target.value)}
                      className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-3.5 py-3 font-mono text-[13px] text-[#050609] focus:border-[#E5412D] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div role="alert" className="flex items-center gap-2 rounded-none border border-[#E5412D]/40 bg-[#E5412D]/5 px-3.5 py-2.5 text-[12px] text-[#050609]">
                      <AlertCircle className="h-4 w-4 shrink-0 text-[#E5412D]" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#050609] px-5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#FFFFFF] hover:bg-[#E5412D] disabled:opacity-60 cursor-pointer"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>{loading ? 'Enviando...' : 'Enviar código temporal'}</span>
                  </button>
                </form>
              )}

              {recPhase === 2 && (
                <form onSubmit={handleRecoveryPhase2} className="space-y-4">
                  {recSuccessMsg && (
                    <div className="flex items-center gap-2 rounded-none border border-black/15 bg-[#F9F9F9] px-3.5 py-2.5 text-[12px] text-[#050609]">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E5412D]" aria-hidden="true" />
                      <span>{recSuccessMsg}</span>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="rec-otp"
                      className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]"
                    >
                      Código recibido (6 cifras)
                    </label>
                    <input
                      id="rec-otp"
                      name="recOtp"
                      type="text"
                      required
                      maxLength={6}
                      autoFocus
                      value={recOtp}
                      onChange={(e) => setRecOtp(e.target.value)}
                      placeholder="123456"
                      className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-4 py-3 text-center font-mono text-[18px] tracking-[0.25em] text-[#050609] focus:border-[#E5412D] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="rec-password"
                      className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]"
                    >
                      Contraseña
                    </label>
                    <input
                      id="rec-password"
                      name="recPassword"
                      type="password"
                      required
                      value={recPassword}
                      onChange={(e) => setRecPassword(e.target.value)}
                      placeholder="Introduce tu contraseña"
                      className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-3.5 py-3 text-[14px] text-[#050609] focus:border-[#E5412D] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div role="alert" className="flex items-center gap-2 rounded-none border border-[#E5412D]/40 bg-[#E5412D]/5 px-3.5 py-2.5 text-[12px] text-[#050609]">
                      <AlertCircle className="h-4 w-4 shrink-0 text-[#E5412D]" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#050609] px-5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#FFFFFF] hover:bg-[#E5412D] disabled:opacity-60 cursor-pointer"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>{loading ? 'Validando...' : 'Confirmar paso 2'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRecPhase(1);
                      setError(null);
                    }}
                    className="w-full py-1 text-center font-mono text-[11px] uppercase tracking-[0.08em] text-[#52565E] hover:text-[#050609] cursor-pointer"
                  >
                    ← Reenviar a otro correo
                  </button>
                </form>
              )}

              {recPhase === 3 && (
                <form onSubmit={handleRecoveryPhase3} className="space-y-4">
                  <div className="rounded-none border border-black/15 bg-[#F9F9F9] p-3.5 text-[12px] leading-[1.5] text-[#52565E]">
                    Introduce el código temporal de tu aplicación autenticadora para restaurar tu sesión.
                  </div>

                  <div>
                    <label
                      htmlFor="rec-2fa"
                      className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]"
                    >
                      Código de verificación
                    </label>
                    <input
                      id="rec-2fa"
                      name="rec2fa"
                      type="text"
                      maxLength={12}
                      autoFocus
                      required
                      value={rec2fa}
                      onChange={(e) => setRec2fa(e.target.value)}
                      placeholder="000000"
                      className="w-full rounded-[2px] border border-black/25 bg-[#FFFFFF] px-4 py-3.5 text-center font-mono text-[22px] tracking-[0.28em] text-[#050609] focus:border-[#E5412D] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div role="alert" className="flex items-center gap-2 rounded-none border border-[#E5412D]/40 bg-[#E5412D]/5 px-3.5 py-2.5 text-[12px] text-[#050609]">
                      <AlertCircle className="h-4 w-4 shrink-0 text-[#E5412D]" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  {recSuccessMsg && (
                    <div className="flex items-center gap-2 rounded-none border border-black/15 bg-[#F9F9F9] px-3.5 py-2.5 text-[12px] text-[#050609]">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E5412D]" aria-hidden="true" />
                      <span>{recSuccessMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#FFFFFF] hover:bg-[#c83422] disabled:opacity-60 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{loading ? 'Entrando...' : 'Restaurar acceso'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRecPhase(2);
                      setError(null);
                    }}
                    className="w-full py-1 text-center font-mono text-[11px] uppercase tracking-[0.08em] text-[#52565E] hover:text-[#050609] cursor-pointer"
                  >
                    ← Volver al paso 2
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <footer className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#050609]" aria-hidden="true" />
          <span>Acceso privado protegido · Productora EAR</span>
        </footer>
      </section>

      {/* Columna derecha · Excepción 10 % Vareno AF LOCK */}
      <aside className="hidden lg:flex lg:col-span-6 flex-col justify-between bg-[#F9F9F9] p-10 xl:p-14">
        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#52565E]">
          <span>Productora EAR · España</span>
          <span>Recuperación 3 Pasos</span>
        </div>

        <div className="my-auto py-8 space-y-5">
          <VarenoFocusMedia
            img="/images/banana/bose_sound_gala.jpg"
            alt="Equipo de producción y sonido Productora EAR"
            priority
            aspectClass="aspect-[4/3]"
            badgeLabel="AF LOCK"
          />
          <div className="border border-black/10 bg-[#FFFFFF] p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#E5412D]">
              Continuidad garantizada
            </p>
            <p className="mt-2 text-[14px] leading-[1.55] text-[#52565E]">
              ¿No recuerdas tu clave? Usa la pestaña «Recuperar» para recibir un código temporal en tu correo autorizado y entrar sin esperas.
            </p>
          </div>
        </div>

        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">
          Artistas · Alquileres · Proveedores · Dirección
        </p>
      </aside>
    </div>
  );
}

export default function OmniAuthLoginPage(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#FFFFFF] flex items-center justify-center font-mono text-[11px] uppercase tracking-[0.12em] text-[#52565E]">
          Cargando acceso...
        </div>
      }
    >
      <OmniAuthLoginForm />
    </Suspense>
  );
}
