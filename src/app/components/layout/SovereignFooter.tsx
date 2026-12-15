'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  MapPin,
  ShieldCheck,
  Phone,
  Sparkles,
  Instagram,
  Facebook,
  Linkedin,
  Youtube,
  MessageCircle,
  Mail,
  ArrowUpRight,
  Lock
} from 'lucide-react';

export default function SovereignFooter() {
  const pathname = usePathname();
  const isHomePage = pathname === '/' || pathname === '' || pathname === '/home';
  const isCleanFunnel = isHomePage ||
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/panel') || pathname?.startsWith('/portal') ||
    pathname?.startsWith('/reservar') ||
    pathname?.startsWith('/calculadora') ||
    pathname?.startsWith('/cotizador') ||
    pathname?.startsWith('/presupuesto') ||
    pathname?.startsWith('/ayuntamientos') ||
    pathname?.startsWith('/fincas');

  // En la Home y páginas comerciales/institucionales no pintamos el bloque pesado
  if (isCleanFunnel) {
    if (isHomePage || pathname?.startsWith('/portal')) return null;
    return (
      <footer className="w-full max-w-full overflow-x-hidden bg-[#030305] border-t border-white/5 pt-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-8 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm leading-relaxed text-zinc-400 font-sans">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#ecb613] shrink-0" />
            <span>© {new Date().getFullYear()} Productora EAR. Música en directo & Producción técnica S-Class.</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-sm leading-relaxed">
            <Link href="/aviso-legal" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 hover:text-white transition-colors">Aviso Legal</Link>
            <Link href="/privacidad" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 hover:text-white transition-colors">Privacidad</Link>
            <Link href="/cookies" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 hover:text-white transition-colors">Cookies</Link>
            <Link href="/confianza" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 hover:text-white transition-colors">Registro de Pruebas</Link>
            <Link href="/cotizador" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 text-[#ecb613] hover:underline font-bold">Cotizador</Link>
            <a href="tel:+34693693048" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 text-zinc-300 hover:text-white">+34 693 693 048</a>
          </div>
        </div>
      </footer>
    );
  }

  return <SovereignFooterContent />;
}

function SovereignFooterContent() {
  return (
    <footer className="w-full max-w-full overflow-x-hidden bg-[#030305] border-t border-white/10 pt-16 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-28 text-white selection:bg-[#FF2B44] selection:text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

        {/* 💎 FILA SUPERIOR: ESTRUCTURA SOBERANA DE 4 COLUMNAS (CUADERNO DE MARCA OFICIAL) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10 pb-10 border-b border-white/10">

          {/* COLUMNA 1: IDENTIDAD & LOGOTIPO DEL DIAMANTE EAR */}
          <div className="space-y-4 min-w-0">
            <div className="flex items-center gap-3">
              <div className="relative w-11 h-11 rounded-2xl overflow-hidden border border-[#FF2B44]/70 shadow-[0_0_20px_rgba(255,43,68,0.45)] bg-black shrink-0">
                <Image
                  src="/images/brand/ear_logo_official_diamond.png"
                  alt="Productora EAR Logotipo Oficial Diamante"
                  fill
                  className="object-cover"
                />
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-black font-syne uppercase tracking-wider text-white leading-none">
                  PRODUCTORA <span className="text-[#FF2B44]">EAR</span>
                </h3>
                <span className="text-xs font-mono tracking-widest text-[#00E5FF] uppercase block mt-1">
                  OS V2.4 // S-CLASS
                </span>
              </div>
            </div>

            <p className="text-[#ecb613] text-sm font-mono italic font-medium leading-relaxed">
              &ldquo;Mensajes de calidad para una sociedad de calidad&rdquo;
            </p>

            <p className="text-zinc-300 text-sm leading-relaxed">
              Infraestructura invisible de los eventos más memorables. Diseño, producción técnica, sonido profesional calibrado y contratación artística directa y transparente.
            </p>

            {/* REDES OPERATIVAS SOBERANAS */}
            <div className="pt-1">
              <span className="text-xs font-mono uppercase tracking-widest text-zinc-300 font-semibold block mb-2">
                Redes Operativas
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="https://instagram.com/productoraear"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram de Productora EAR"
                  className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.05] border border-white/15 hover:border-[#FF2B44]/70 hover:bg-[#FF2B44]/20 hover:text-[#FF2B44] text-zinc-300 flex items-center justify-center transition-all"
                >
                  <Instagram size={17} />
                </a>
                <a
                  href="https://facebook.com/productoraear"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook de Productora EAR"
                  className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.05] border border-white/15 hover:border-[#00E5FF]/70 hover:bg-[#00E5FF]/20 hover:text-[#00E5FF] text-zinc-300 flex items-center justify-center transition-all"
                >
                  <Facebook size={17} />
                </a>
                <a
                  href="https://linkedin.com/company/productoraear"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn de Productora EAR"
                  className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.05] border border-white/15 hover:border-[#00E5FF]/70 hover:bg-[#00E5FF]/20 hover:text-[#00E5FF] text-zinc-300 flex items-center justify-center transition-all"
                >
                  <Linkedin size={17} />
                </a>
                <a
                  href="https://youtube.com/@productoraear"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube de Productora EAR"
                  className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.05] border border-white/15 hover:border-[#FF2B44]/70 hover:bg-[#FF2B44]/20 hover:text-[#FF2B44] text-zinc-300 flex items-center justify-center transition-all"
                >
                  <Youtube size={17} />
                </a>
                <a
                  href="https://wa.me/34693693048?text=Hola%20Productora%20EAR,%20deseo%20consultar%20sobre%20un%20evento"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp Oficial de Productora EAR"
                  className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl bg-[#ecb613]/10 border border-[#ecb613]/30 hover:border-[#ecb613]/70 hover:bg-[#ecb613]/20 hover:text-[#ecb613] text-[#ecb613] flex items-center justify-center transition-colors"
                >
                  <MessageCircle size={17} />
                </a>
              </div>
            </div>
          </div>

          {/* COLUMNA 2: ACCESO RÁPIDO & LOS 5 EJES */}
          <div className="space-y-3 min-w-0">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-[#FF2B44] flex items-center gap-1.5">
              <Sparkles size={13} />
              <span>Ejes & Ecosistema</span>
            </h4>
            <ul className="space-y-1 text-sm leading-relaxed font-mono text-zinc-300">
              <li>
                <Link href="/artistas" className="min-h-[44px] min-w-[44px] hover:text-white transition-colors flex items-center justify-between group py-1.5">
                  <span>Artistas (Split 80% Neto)</span>
                  <ArrowUpRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity text-[#FF2B44] shrink-0" />
                </Link>
              </li>
              <li>
                <Link href="/eventos" className="min-h-[44px] min-w-[44px] hover:text-white transition-colors flex items-center justify-between group py-1.5">
                  <span>Eventos & Bodas</span>
                  <ArrowUpRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity text-[#f59e0b] shrink-0" />
                </Link>
              </li>
              <li>
                <Link href="/proveedores" className="min-h-[44px] min-w-[44px] hover:text-white transition-colors flex items-center justify-between group py-1.5">
                  <span>Empresas & Fincas B2B</span>
                  <ArrowUpRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity text-[#00E5FF] shrink-0" />
                </Link>
              </li>
              <li>
                <Link href="/ayuntamientos" className="min-h-[44px] min-w-[44px] hover:text-white transition-colors flex items-center justify-between group py-1.5">
                  <span>Instituciones (Art. 118 LCSP)</span>
                  <ArrowUpRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity text-[#06b6d4] shrink-0" />
                </Link>
              </li>
              <li>
                <Link href="/vimume" className="min-h-[44px] min-w-[44px] hover:text-white transition-colors flex items-center justify-between group py-1.5">
                  <span className="text-[#00E5FF] font-semibold">Proyecto VIMUME (40 Hz)</span>
                  <ArrowUpRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity text-[#00E5FF] shrink-0" />
                </Link>
              </li>
              <li className="pt-2 border-t border-white/5">
                <Link href="/about" className="min-h-[44px] min-w-[44px] flex items-center hover:text-white transition-colors py-1.5">Quiénes Somos // Manifiesto</Link>
              </li>
              <li>
                <Link href="/proveedores" className="min-h-[44px] min-w-[44px] hover:text-white transition-colors flex items-center justify-between gap-2 group py-1.5">
                  <span>Directorio & Catálogo S-Class</span>
                  <span className="text-xs bg-[#ecb613]/10 text-[#ecb613] px-1.5 py-0.5 rounded border border-[#ecb613]/20 font-mono shrink-0">CULT UI</span>
                </Link>
              </li>
              <li>
                <Link href="/alianzas" className="min-h-[44px] min-w-[44px] flex items-center hover:text-white transition-colors py-1.5">Red de Alianzas & Fincas</Link>
              </li>
              <li>
                <Link href="/academia" className="min-h-[44px] min-w-[44px] flex items-center hover:text-white transition-colors py-1.5">EAR Academy :: Talent Campus</Link>
              </li>
            </ul>
          </div>

          {/* COLUMNA 3: CONVERSIÓN & GOBERNANZA S-CLASS */}
          <div className="space-y-3 min-w-0">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-[#00E5FF] flex items-center gap-1.5">
              <ShieldCheck size={13} />
              <span>Gobernanza & Cierre</span>
            </h4>

            {/* CTA DESTACADO DE CONVERSIÓN */}
            <Link
              href="/cotizador"
              className="w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D91E3C] via-[#C2183A] to-[#8F1230] text-white font-mono text-xs font-bold shadow-[0_0_25px_rgba(255,43,68,0.35)] hover:scale-[1.02] transition-transform group"
            >
              <span className="flex items-center gap-2">
                <Lock size={13} />
                <span>COTIZADOR CON RESERVA GARANTIZADA</span>
              </span>
              <ArrowUpRight size={14} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
            </Link>

            <div className="space-y-2 text-xs font-mono text-zinc-200 pt-1">
              <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                <span className="text-white font-bold block">contratación directa</span>
                <p className="text-xs text-zinc-300 leading-relaxed">80% Artista / 10% EAR OS / 10% VIMUME en cada actuación.</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                <span className="text-white font-bold block">Sonido profesional calibrado</span>
                <p className="text-xs text-zinc-300 leading-relaxed">Bose F1 Model 812 & Shure Beta 87A homologados.</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                <span className="text-white font-bold block">Stripe reserva garantizada</span>
                <p className="text-xs text-zinc-300 leading-relaxed">Depósito de 100,00 € con reserva protegida 72h.</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                <span className="text-white font-bold block">Art. 118 LCSP B2G</span>
                <p className="text-xs text-zinc-300 leading-relaxed">Contrato menor acotado a &lt; 14.250 € preventivo.</p>
              </div>
            </div>
          </div>

          {/* COLUMNA 4: CONTACTO OFICIAL & HUB MÉNTRIDA */}
          <div className="space-y-3 min-w-0">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-[#ecb613] flex items-center gap-1.5">
              <MapPin size={13} />
              <span>Hub Central & Contacto</span>
            </h4>

            <div className="space-y-2.5 text-xs font-mono text-zinc-300">
              <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-1">
                <span className="text-white font-bold block">Sede Operativa</span>
                <p className="text-xs text-zinc-200 leading-relaxed">
                  Calle de la Tórtola 5<br />
                  45280 Méntrida, Toledo (España)
                </p>
                <p className="text-xs text-zinc-300 mt-1 font-semibold">Radio Km 0 desde Hub Central</p>
              </div>

              <div className="space-y-2">
                <a
                  href="tel:+34693693048"
                  className="min-h-[44px] min-w-[44px] flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:border-[#FF2B44]/50 text-white hover:text-[#FF2B44] text-sm font-bold transition-all"
                >
                  <Phone size={14} className="text-[#FF2B44] shrink-0" />
                  <span>+34 693 693 048</span>
                </a>

                <a
                  href="mailto:productoraear@gmail.com"
                  className="min-h-[44px] min-w-[44px] flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:border-[#00E5FF]/50 text-white hover:text-[#00E5FF] text-sm font-bold transition-all break-all"
                >
                  <Mail size={14} className="text-[#00E5FF] shrink-0" />
                  <span>productoraear@gmail.com</span>
                </a>
              </div>

              <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs leading-relaxed text-zinc-300 space-y-1">
                <p><span className="text-white font-bold">Logística S-Class:</span> 0,50 €/km (&gt; 50 km)</p>
                <p><span className="text-white font-bold">Suplemento Hotel:</span> +80 € (&gt; 200 km / fin &ge; 01:00)</p>
                <p><span className="text-white font-bold">Disponibilidad:</span> Soporte 24/7 en producción</p>
              </div>
            </div>
          </div>

        </div>

        {/* PIE DE PÁGINA INFERIOR */}
        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm leading-relaxed font-mono text-zinc-300">
          <div className="min-w-0">
            © {new Date().getFullYear()} Productora EAR. Todos los derechos reservados. Infraestructura Soberana S-Class.
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm leading-relaxed">
            <Link href="/aviso-legal" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 text-zinc-300 hover:text-white transition-colors">Aviso Legal</Link>
            <Link href="/privacidad" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 text-zinc-300 hover:text-white transition-colors">Privacidad</Link>
            <Link href="/cookies" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 text-zinc-300 hover:text-white transition-colors">Cookies</Link>
            <Link href="/confianza" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 text-zinc-300 hover:text-white transition-colors">Registro Público de Pruebas (/confianza)</Link>
            <Link href="/cotizador" className="min-h-[44px] min-w-[44px] inline-flex items-center px-1 text-[#ecb613] hover:underline font-bold">Cotizador en Tiempo Real</Link>
          </div>
        </div>

      </div>
    </footer>
  );
}

