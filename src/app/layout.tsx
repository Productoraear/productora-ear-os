import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Syne, Montserrat, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const syne = Syne({
  subsets: ["latin"],
  // ⚠️ Prefijo `--font-src-*`: next/font NO puede compartir nombre con el alias de
  // globals.css. Si comparte (`--font-syne: var(--font-syne), …`) el token se
  // auto-referencia, es inválido en tiempo de cómputo y el texto cae al serif del UA.
  variable: "--font-src-syne",
  display: "swap",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-src-montserrat",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-src-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  // Este token NO se define en globals.css (no había ciclo): se mantiene su nombre
  // original porque tailwind.config.cjs lo consume directo en `fontFamily.mono`.
  variable: "--font-jetbrains-mono",
  display: "swap",
});

import { SharedProvider } from "@/app/context/SharedContext";
import { RoleSkinProvider } from "@/app/context/RoleSkinProvider";
import { SovereignProvider } from "@/shared/context/SovereignContext";
import { AtmosphereProvider } from "@/app/context/AtmosphereProvider";
import { EventCartProvider } from "@/context/EventCartContext";
import { ThemeProvider } from "@/app/context/ThemeContext";
import { PersistentAudioProvider } from "@/context/PersistentAudioContext";
import { TenantRoleProvider } from "@/contexts/TenantRoleContext";
import { MobileExperienceProvider } from "@/lib/config/mobile-experience-store";

import SovereignNavbar from "@/app/components/layout/SovereignNavbar";
import { UnifiedSearch } from '@/components/search/UnifiedSearch';
import { BespokePricerModal } from "@/features/finance/ui/BespokePricerModal";
import SovereignFooter from "@/app/components/layout/SovereignFooter";
import { SovereignMobileHUD } from "@/components/sclass/SovereignMobileHUD";
// W44_T03 · El CTA flotante de WhatsApp es la superficie que capta el lead.
// Estaba importado sólo por DynamicMobileExperienceOrchestrator, que hoy no se
// monta en ningún layout: el botón existía en disco pero no se renderizaba, y
// una telemetría sobre un botón invisible es una fachada. Se monta aquí
// (`hidden lg:flex` en el sitio general para no colisionar con el dock móvil ni
// el BuyBox de `/`, y `flex` en `/otzarreta` con offset `--ear-dock-h` donde
// sustituye al Concierge), y el propio componente se autoexcluye de /admin y /panel.
import { FloatingWhatsAppCta } from "@/components/ui/FloatingWhatsAppCta";
import { SmartSovereignDock } from "@/components/spatial/SmartSovereignDock";
import { SovereignConciergeWidget } from "@/components/concierge/SovereignConciergeWidget";
import { AdminConciergeBridge } from "@/components/admin/AdminConciergeBridge";
import { AdminOnlyOmniConsole } from "@/components/agents/AdminOnlyOmniConsole";
import { GeoStructuredData } from "@/components/seo/GeoStructuredData";
import { VimumeThemeInjector } from "@/components/theme/VimumeThemeInjector";
import { DevVisualAuditor } from "@/components/dev/DevVisualAuditor";
import { CartProvider } from "@/components/checkout/CartContext";
import { SovereignCartDrawer } from "@/components/checkout/SovereignCartDrawer";
import { GlobalLiveVisualEditor } from "@/components/editor/GlobalLiveVisualEditor";
import * as React from "react";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || "https://www.productoraear.com"),
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  title: "Productora EAR :: Alquiler de Equipos de Sonido, Bodas & Eventos B2G",
  description: "Plataforma de producción técnica, alquiler de audiovisuales, música para bodas y licitaciones públicas de festejos.",
  keywords: ["alquiler equipos sonido madrid", "mariachi para bodas", "produccion eventos ayuntamientos", "pantallas led exterior", "Productora EAR"],
  authors: [{ name: "EAR OS Core" }],
  icons: {
    icon: "https://lh3.googleusercontent.com/a/ACg8ocJF7O8ZaJG4WsLPfVaVe5f5Gmu80nOoea2teuOAs-s9sq53uNk=s288-c-no",
    apple: "https://lh3.googleusercontent.com/a/ACg8ocJF7O8ZaJG4WsLPfVaVe5f5Gmu80nOoea2teuOAs-s9sq53uNk=s288-c-no",
  },
  openGraph: {
    title: "Productora EAR :: Alquiler de Equipos de Sonido, Bodas & Eventos B2G",
    description: "Plataforma de producción técnica, alquiler de audiovisuales, música para bodas y licitaciones públicas de festejos.",
    url: "https://productoraear.com",
    siteName: "Productora EAR // EAR OS",
    images: [
      {
        url: "https://lh3.googleusercontent.com/a/ACg8ocJF7O8ZaJG4WsLPfVaVe5f5Gmu80nOoea2teuOAs-s9sq53uNk=s288-c-no",
        width: 288,
        height: 288,
        alt: "Logo Oficial EAR OS"
      }
    ],
    locale: "es_ES",
    type: "website"
  },
  verification: {
    google: "aqeccjF8QKJSCm93Jb2C1rP8qvyhat2yLtJkrhFSGfU",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`dark scroll-smooth ${syne.variable} ${montserrat.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head />
      <body
        className={`antialiased bg-[#050505] text-white selection:bg-[#ecb613] selection:text-black font-montserrat ${montserrat.variable} ${syne.variable} ${inter.variable} ${jetbrainsMono.variable}`}
        suppressHydrationWarning
      >
        <VimumeThemeInjector />
        {/* Google Analytics 4 (GA4) */}
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-W0JKLSZRQV'}`}
          strategy="afterInteractive"
        />
        <Script id="google-analytics-ga4" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-W0JKLSZRQV'}', {
              page_path: window.location.pathname,
            });
          `}
        </Script>
        {process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID && (
          <Script id="microsoft-clarity" strategy="afterInteractive">
            {`
              (function(c,l,a,r,i,t,y){
                  c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                  t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                  y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
              })(window, document, "clarity", "script", "${process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID}");
            `}
          </Script>
        )}
        <ThemeProvider>
          <TenantRoleProvider>
            <MobileExperienceProvider>
              <SharedProvider>
                <RoleSkinProvider>
                  <SovereignProvider>
                    <AtmosphereProvider>
                      <EventCartProvider>
                        <CartProvider>
                          <PersistentAudioProvider>
                            {/* `id="app-shell"` + `overflow-x: clip` (globals.css):
                                este wrapper es `relative` ⇒ es el bloque contenedor de
                                todos los descendientes `position:absolute`. Un `clip` en
                                <html>/<body> NO alcanza a un absoluto cuyo bloque contenedor
                                es el viewport (sonda Chromium: scrollX=600), pero sí lo
                                alcanza cuando el ancestro posicionado recorta. */}
                            <div id="app-shell" className="min-h-screen relative flex flex-col">
                              <GeoStructuredData />
                              <SovereignNavbar />
                              <main className="flex-grow">
                                {children}
                              </main>
                              <SovereignFooter />
                              <SovereignMobileHUD />
                              <SmartSovereignDock />
                              <FloatingWhatsAppCta />
                              <SovereignConciergeWidget
                                scraperSlot={
                                  <React.Suspense fallback={null}>
                                    <AdminConciergeBridge />
                                  </React.Suspense>
                                }
                              />
                              <React.Suspense fallback={null}>
                                <AdminOnlyOmniConsole />
                              </React.Suspense>
                              <BespokePricerModal />
                              <UnifiedSearch />
                              <SovereignCartDrawer />
                              <GlobalLiveVisualEditor />
                              {process.env.NODE_ENV === 'development' && <DevVisualAuditor />}
                            </div>
                          </PersistentAudioProvider>
                        </CartProvider>
                      </EventCartProvider>
                    </AtmosphereProvider>
                  </SovereignProvider>
                </RoleSkinProvider>
              </SharedProvider>
            </MobileExperienceProvider>
          </TenantRoleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
