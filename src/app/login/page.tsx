'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import type { Auth, User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Loader2,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { auth } from '@/lib/firebase';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { VarenoFocusMedia } from '@/components/ui/VarenoFocusCard';

const WHATSAPP_SUPPORT = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
  'Hola Productora EAR, necesito ayuda para entrar a mi cuenta.',
)}`;

/** Solo rutas internas: evita redirecciones abiertas (?from=//evil.tld). */
function safeInternalTarget(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith('/') || raw.startsWith('//')) return null;
  return raw;
}

function describeDestination(target: string | null): string {
  if (!target) return 'Detección automática según tu cuenta';
  if (target.startsWith('/portal/alquileres')) return 'Portal de Alquileres';
  if (target.startsWith('/admin/almacen')) return 'Almacén & Flota';
  if (target.startsWith('/admin')) return 'Panel de Dirección';
  if (target.startsWith('/portal/artista') || target.startsWith('/studio/artist')) {
    return 'Portal de Artistas';
  }
  if (target.startsWith('/portal/proveedor') || target.startsWith('/proveedores/dashboard')) {
    return 'Portal de Proveedores';
  }
  return target;
}

function describeAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Se cerró la ventana antes de completar el acceso.';
    case 'auth/unauthorized-domain':
      return 'Este dominio no está autorizado todavía para iniciar sesión con Google.';
    case 'auth/network-request-failed':
      return 'No se pudo conectar con el servicio de acceso. Vuelve a intentarlo.';
    case 'auth/operation-not-allowed':
      return 'El acceso con Google no está activo en este momento.';
    default:
      return err instanceof Error ? err.message : 'No se pudo completar el acceso. Inténtalo de nuevo.';
  }
}

function LoginExperience(): ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetParam = safeInternalTarget(searchParams.get('from'));
  const destinationLabel = describeDestination(targetParam);

  const [mode, setMode] = useState<'google' | 'password'>('google');
  const [pending, setPending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const syncSession = useCallback(
    async (user: User): Promise<string> => {
      const token = await user.getIdToken();
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        role?: string;
        redirectUrl?: string;
        error?: string;
      };

      if (res.ok && data.ok) {
        const isAdminTarget =
          targetParam?.startsWith('/admin') || targetParam?.startsWith('/command-center');
        const upperRole = String(data.role ?? '').toUpperCase();
        const isAdminRole =
          upperRole === 'ADMIN' ||
          upperRole === 'COMMANDER' ||
          upperRole === 'ARQUITECTO' ||
          String(data.redirectUrl ?? '').startsWith('/admin');
        if (isAdminTarget && !isAdminRole) {
          return data.redirectUrl || '/portal/artista';
        }
        return targetParam || data.redirectUrl || '/portal/artista';
      }

      if (res.status === 401) throw new Error('Tu sesión caducó. Vuelve a iniciar sesión.');
      if (res.status === 403) throw new Error('Esta cuenta aún no tiene acceso asignado.');
      if (res.status === 503) {
        throw new Error(
          'El acceso con Google no está disponible en este entorno. Usa la pestaña «Correo y contraseña».',
        );
      }
      throw new Error(data.error || 'No se pudo iniciar la sesión.');
    },
    [targetParam],
  );

  useEffect(() => {
    const firebaseAuth = auth as Auth | null;
    if (!firebaseAuth) return;

    let alive = true;
    const unsubscribe = onAuthStateChanged(firebaseAuth, async (user) => {
      if (!user || !alive) return;
      try {
        const dest = await syncSession(user);
        if (alive) router.replace(dest);
      } catch (err) {
        if (alive) setError(describeAuthError(err));
      }
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [router, syncSession]);

  const handleGoogle = useCallback(async (): Promise<void> => {
    setError(null);
    setPending(true);
    try {
      if (!auth) {
        throw new Error(
          'El acceso con Google no está disponible en este entorno. Usa la pestaña «Correo y contraseña».',
        );
      }
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const credential = await signInWithPopup(auth, provider);
      const dest = await syncSession(credential.user);
      router.replace(dest);
    } catch (err) {
      setError(describeAuthError(err));
    } finally {
      setPending(false);
    }
  }, [router, syncSession]);

  const respaldoHref = targetParam
    ? `/login/respaldo?from=${encodeURIComponent(targetParam)}`
    : '/login/respaldo';

  return (
    <div className="min-h-dvh w-full pt-16 bg-[#FFFFFF] text-[#050609] font-sans grid grid-cols-1 lg:grid-cols-12">
      {/* Columna izquierda · Base 90 % Spector Luminoso */}
      <section className="flex flex-col justify-between px-6 py-10 sm:px-12 lg:col-span-6 lg:px-16 xl:px-24 border-b lg:border-b-0 lg:border-r border-black/10">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#050609] hover:text-[#E5412D] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Productora EAR</span>
          </Link>
          <span className="rounded-[2px] border border-black/15 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">
            Área Privada
          </span>
        </div>

        <div className="mx-auto w-full max-w-md py-12 space-y-8">
          <header className="space-y-4">
            <span className="inline-block rounded-[2px] border border-[#E5412D]/30 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#E5412D]">
              Destino · {destinationLabel}
            </span>
            <h1 className="text-[36px] sm:text-[44px] font-semibold leading-[1.03] tracking-[-0.035em] text-[#050609]">
              Entra a tu espacio de trabajo
            </h1>
            <p className="text-[15px] leading-[1.6] text-[#52565E]">
              Un único acceso para artistas, empresas de alquiler, proveedores y dirección. Te llevaremos directamente a tu panel.
            </p>
          </header>

          {/* Selector interactivo unificado */}
          <div
            role="tablist"
            aria-label="Método de acceso"
            className="grid grid-cols-2 border border-black/15 bg-[#F9F9F9] p-1 rounded-[2px]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'google'}
              onClick={() => {
                setMode('google');
                setError(null);
              }}
              className={`min-h-[40px] rounded-[2px] font-mono text-[11px] uppercase tracking-[0.08em] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D] ${
                mode === 'google'
                  ? 'bg-[#050609] text-[#FFFFFF]'
                  : 'text-[#52565E] hover:text-[#050609]'
              }`}
            >
              Google
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'password'}
              onClick={() => {
                setMode('password');
                setError(null);
              }}
              className={`min-h-[40px] rounded-[2px] font-mono text-[11px] uppercase tracking-[0.08em] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D] ${
                mode === 'password'
                  ? 'bg-[#050609] text-[#FFFFFF]'
                  : 'text-[#52565E] hover:text-[#050609]'
              }`}
            >
              Correo y contraseña
            </button>
          </div>

          {/* Feedback de estado */}
          <div aria-live="polite" className="min-h-[1px]">
            {pending && (
              <p
                role="status"
                className="flex items-center gap-2.5 rounded-none border border-black/15 bg-[#F9F9F9] px-4 py-3 font-mono text-[11px] text-[#050609]"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5412D]" aria-hidden="true" />
                <span>Comprobando tu cuenta y abriendo tu panel…</span>
              </p>
            )}
            {error && (
              <div
                role="alert"
                className="rounded-none border border-[#E5412D]/40 bg-[#E5412D]/5 px-4 py-3 text-[13px] leading-[1.5] text-[#050609]"
              >
                <span className="font-semibold text-[#E5412D]">Aviso: </span>
                {error}
              </div>
            )}
          </div>

          {mode === 'google' ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => void handleGoogle()}
                disabled={pending}
                aria-busy={pending}
                className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-[2px] bg-[#050609] px-6 text-[14px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#E5412D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {pending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <>
                    <span>Continuar con Google</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>

              <p className="text-[12px] leading-[1.5] text-[#52565E]">
                Ideal para acceder en un clic con tu cuenta vinculada. ¿Prefieres entrar con contraseña o código temporal? Cambia a la pestaña{' '}
                <button
                  type="button"
                  onClick={() => setMode('password')}
                  className="font-medium text-[#050609] underline decoration-black/30 underline-offset-4 hover:text-[#E5412D] cursor-pointer"
                >
                  Correo y contraseña
                </button>
                .
              </p>
            </div>
          ) : (
            <div className="rounded-none border border-black/15 bg-[#F9F9F9] p-6 space-y-4">
              <div className="flex items-start gap-3">
                <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[#E5412D]" aria-hidden="true" />
                <div className="space-y-1">
                  <h2 className="text-[16px] font-semibold text-[#050609]">
                    Acceso con contraseña y verificación
                  </h2>
                  <p className="text-[13px] leading-[1.55] text-[#52565E]">
                    Entra con tu correo autorizado, equipo de marketing o cuenta de cliente, y recupera tu acceso en tres pasos si lo necesitas.
                  </p>
                </div>
              </div>
              <Link
                href={respaldoHref}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-5 text-[13px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#c83422] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D]"
              >
                <span>Abrir acceso con contraseña</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          )}

          <div className="border-t border-black/10 pt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <a
              href={WHATSAPP_SUPPORT}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#050609] hover:text-[#E5412D] transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
              <span>Soporte {CENTRALITA_EAR_OS}</span>
            </a>
            <Link
              href="/"
              className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#52565E] underline decoration-black/20 underline-offset-4 hover:text-[#050609]"
            >
              Volver a la web
            </Link>
          </div>
        </div>

        <footer className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#050609]" aria-hidden="true" />
          <span>Acceso privado protegido · Productora EAR</span>
        </footer>
      </section>

      {/* Columna derecha · Excepción 10 % Vareno AF LOCK sobre fotografía real */}
      <aside className="hidden lg:flex lg:col-span-6 flex-col justify-between bg-[#F9F9F9] p-10 xl:p-14">
        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#52565E]">
          <span>Productora EAR · España</span>
          <span>52 Provincias</span>
        </div>

        <div className="my-auto py-8 space-y-5">
          <VarenoFocusMedia
            img="/images/banana/mariachi_gala_sunset.jpg"
            alt="Producción en directo de Productora EAR"
            priority
            aspectClass="aspect-[4/3]"
            badgeLabel="AF LOCK"
          />
          <div className="grid grid-cols-3 gap-px border border-black/10 bg-black/10">
            {[
              { value: '1 clic', label: 'Entrada directa' },
              { value: '52', label: 'Provincias activas' },
              { value: '24/7', label: 'Centralita humana' },
            ].map((item) => (
              <div key={item.label} className="bg-[#FFFFFF] p-4">
                <p className="font-mono text-[18px] font-medium text-[#050609] tabular-nums">
                  {item.value}
                </p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#52565E]">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </div>

        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">
          Artistas · Alquileres · Proveedores · Dirección
        </p>
      </aside>
    </div>
  );
}

function LoginFallback(): ReactElement {
  return (
    <div className="min-h-dvh w-full pt-16 bg-[#FFFFFF] flex items-center justify-center px-6">
      <div className="h-[460px] w-full max-w-md border border-black/10 bg-[#F9F9F9]" />
    </div>
  );
}

export default function LoginPage(): ReactElement {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginExperience />
    </Suspense>
  );
}
