/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/modules/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/widgets/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/shared/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/context/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/contexts/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/hooks/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
    "!./src/lib/__probe__/**",
  ],
  darkMode: "class", // Mandatorio para next-themes
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        border: "var(--border)",
        // ── Tokens Semánticos Canónicos Vareno (RFC-004 · Bloque 1) ──
        vareno: {
          bg: "var(--vareno-bg)",
          surface: "var(--vareno-surface)",
          card: "var(--vareno-card)",
          border: "var(--vareno-border)",
          cream: "var(--vareno-cream)",
          ivory: "var(--vareno-ivory)",
          muted: "var(--vareno-muted)",
          red: "var(--vareno-red)",
        },
        // 🏛️ EAR OS 60-30-10 S-CLASS COLOR SYSTEM
        // 60% Dominant (OLED Black / Obsidian Canvas)
        obsidian: "#050505",
        onyx: "#08080a",
        canvas: "#050505",

        // 30% Secondary (Bento Structures, Panels & Muted Silver Texts)
        "surface-bento": "#0e0e12",
        "surface-panel": "#141418",
        "surface-elevated": "#1c1c22",
        "border-subtle": "rgba(255, 255, 255, 0.08)",
        "border-glass": "rgba(255, 255, 255, 0.14)",
        "text-secondary": "#9ca3af",

        // 10% Accent (S-Class Sovereign Ruby Red & Diamond Cyan)
        gold: "#FFEEC8",
        "gold-imperial": "#FFEEC8",
        "gold-light": "#f5c538",
        "gold-dark": "#b38805",
        "gold-glow": "rgba(236, 182, 19, 0.35)",

        // 🏛️ AURA ONYX HALLMARK S-CLASS · tema insignia (DESIGN.md §8)
        // Superficies cosechadas del catálogo Hallmark y verificadas por
        // contraste en scratch/HALLMARK_HARVESTED_VAULT.json (6/6 PASS).
        // Se registran con nombres NUEVOS (`void-*`) para no redefinir los
        // tokens `obsidian`/`canvas` que ya consumen otras rutas.
        "void": "#080807",
        "void-surface": "#08080C",
        "void-elevated": "#0E0E14",
        "void-panel": "#0F0F16",
        "void-hairline": "#1E1E26",

        // 🎬 CINEMATIC MONOCHROME SYSTEM (SQUARESPACE ULTRA-LUXURY SPEC)
        obsidian: "#000000",
        paper: "#ffffff",
        charcoal: "#2f2f2f",
        ash: "#898989",
        fog: "#dddddd",
        // ⚠️ NO SOMBREAR `slate`: el config anterior lo colapsaba a "#999999" y
        // aniquilaba toda la escala slate-50…950 de Tailwind, dejando clases
        // como text-slate-950 o bg-slate-900 SIN GENERAR (texto blanco
        // heredado sobre ámbar = 2.15:1). Escala restaurada (Tailwind v3).
        slate: {
          50: "#f8fafc",
          100: "#f1f5f9",
          200: "#e2e8f0",
          300: "#cbd5e1",
          400: "#94a3b8",
          500: "#64748b",
          600: "#475569",
          700: "#334155",
          800: "#1e293b",
          900: "#0f172a",
          950: "#020617",
        },

        // 💎 PALETA CORPORATIVA DIAMOND EAR OS (HIGH-TECH SYSTEM)
        "ear-cyan": "#00E5FF",
        "ear-blue": "#00E5FF",
        "ear-sapphire": "#080807",
        "ear-sapphire-dark": "#050507",
        "ear-coral": "#FF2B44",

        // 💎 PALETA SOBERANA DIAMANTE ROJO & DIAMANTE AZUL (SSOT CUADERNO)
        "ear-red": {
          DEFAULT: "#E11D48",
          primary: "#E11D48",
          action: "#FF2B44",
          highlight: "#FF6B7D",
          deep: "#9F1239",
          light: "#FEE2E2",
        },
        "ear-blue-palette": {
          DEFAULT: "#00E5FF",
          deep: "#080807",
          technical: "#00E5FF",
          electric: "#00E5FF",
          ice: "#66F0FF",
          sky: "#00B8D4",
        },

        // Stitch Semantic Tokens (Additive)
        "on-surface-variant": "#d0c5af",
        "surface-bright": "#3a3939",
        "surface-variant": "#353534",
        "surface-container-lowest": "#11110F",
        "surface-container-low": "#1A1A17",
        "surface-container": "#201f1f",
        "surface-container-high": "#2a2a2a",
        "surface-container-highest": "#353534",
        "on-surface": "#e5e2e1",
        "primary-container": "#FFEEC8",
        "on-primary-container": "#554300",
        "secondary": "#c6c6c6",
        "outline": "#99907c",
        "outline-variant": "#4d4635",
      },
      boxShadow: {
        "glow-ear-blue": "0 0 25px rgba(0, 229, 255, 0.35)",
        "glow-ear-cyan": "0 0 20px rgba(0, 229, 255, 0.25)",
        "glow-ear-coral": "0 0 20px rgba(255, 43, 68, 0.35)",
        "glow-ear-red": "0 0 25px rgba(255, 43, 68, 0.4)",
        "glow-ear-sapphire": "0 10px 40px -10px rgba(3, 3, 5, 0.8)",
        // 🏛️ HALLMARK S-CLASS ELEVATION · relieve por luminosidad y filo interno
        // de 1 px, nunca por halo difuso. Valores del ADN cosechado en
        // scratch/HALLMARK_HARVESTED_DNA.json (--shadow-card del sitio).
        "elevation-1":
          "0 1px 2px rgba(3, 3, 5, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.04)",
        "elevation-2":
          "0 2px 4px rgba(3, 3, 5, 0.5), 0 18px 40px -22px rgba(3, 3, 5, 0.9), inset 0 1px 0 rgba(255, 255, 255, 0.05)",
        "elevation-3":
          "0 2px 4px rgba(3, 3, 5, 0.55), 0 30px 60px -28px rgba(3, 3, 5, 0.95), inset 0 1px 0 rgba(255, 255, 255, 0.06)",
        "inset-hairline": "inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
        "inset-hairline-gold": "inset 0 0 0 1px rgba(236, 182, 19, 0.28)",

        // 🏛️ MICRO-BORDES Y RESPLANDORES PERIMETRALES (1 px, nunca orbe difuso)
        // Firma extraída 12 veces del sitio (0 0 0 1px) por
        // scripts/vampirize_hallmark_engine.cjs → perimeterGlows[].
        // Un resplandor es un ANILLO de 1 px: el blur sólo añade un halo de
        // 24 px con propagación negativa (-12 px), jamás un orbe.
        "micro-border": "0 0 0 1px rgba(255, 255, 255, 0.08)",
        "micro-border-strong": "0 0 0 1px rgba(255, 255, 255, 0.14)",
        "perimeter-gold": "0 0 0 1px rgba(236, 182, 19, 0.28)",
        "perimeter-gold-hover":
          "0 0 0 1px rgba(236, 182, 19, 0.45), 0 0 24px -12px rgba(236, 182, 19, 0.55)",
        "perimeter-cyan": "0 0 0 1px rgba(0, 229, 255, 0.24)",
        "perimeter-ruby": "0 0 0 1px rgba(255, 43, 68, 0.28)",
      },
      borderRadius: {
        // Un radio por nivel de anidamiento (invariante de página Hallmark).
        card: "14px",
        panel: "20px",
        well: "8px",
        pill: "999px",
      },
      transitionTimingFunction: {
        // Curva única de la casa, cosechada del sitio (--ease-out).
        hallmark: "cubic-bezier(0.16, 1, 0.3, 1)",
        "hallmark-in": "cubic-bezier(0.2, 0.7, 0.2, 1)",
      },
      transitionDuration: {
        "160": "160ms",
        "320": "320ms",
      },
      spacing: {
        // Escala de 4 px del ADN (--s-1 … --s-10), nombres propios para no
        // colisionar con la escala numérica de Tailwind.
        "s-1": "4px",
        "s-2": "8px",
        "s-3": "12px",
        "s-4": "16px",
        "s-5": "24px",
        "s-6": "32px",
        "s-7": "48px",
        "s-8": "64px",
        "s-9": "96px",
        "s-10": "128px",
        gutter: "clamp(16px, 4vw, 48px)",
        contour: "1520px",
        measure: "1240px",
      },
      letterSpacing: {
        // Tracking ajustado de la tipografía display del sitio.
        display: "-0.025em",
        "display-tight": "-0.035em",
        "display-tighter": "-0.04em",
      },
      backgroundImage: {
        "grad-ear-sapphire": "linear-gradient(185deg, #080807 0%, #000000 100%)",
        "grad-ear-cyan-blue": "linear-gradient(135deg, #00E5FF 0%, #00B8D4 100%)",
        "grad-ear-red": "linear-gradient(135deg, #FF6B7D 0%, #FF2B44 50%, #E11D48 75%, #9F1239 100%)",
        "grad-ear-blue": "linear-gradient(135deg, #66F0FF 0%, #00E5FF 35%, #00B8D4 70%, #00E5FF 100%)",
        // Blueprint del Seating Planner: cuadrícula de 1 px (--grid-line).
        blueprint:
          "linear-gradient(to right, rgba(255, 255, 255, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.045) 1px, transparent 1px)",
        // Blueprint milimétrico del tema Aura Onyx (DESIGN.md §8): cuadrícula
        // MENOR de 8 px al 2,5 % (la retícula fina del blueprint), sin saturar
        // la lectura. La rejilla mayor sigue en `blueprint-major` (96 px).
        "blueprint-fine":
          "linear-gradient(to right, rgba(255, 255, 255, 0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.025) 1px, transparent 1px)",
        // Gradiente de gala: elevación por luminosidad en tres paradas
        // (máximo permitido por el suelo de Hallmark), nunca morado/azul.
        "grad-gala": "linear-gradient(180deg, #0E0E14 0%, #08080C 55%, #080807 100%)",
      },
      backgroundSize: {
        blueprint: "24px 24px",
        "blueprint-fine": "8px 8px",
        "blueprint-major": "96px 96px",
      },

      fontFamily: {
        montserrat: ["var(--font-montserrat)", "Montserrat", "sans-serif"],
        body: ["var(--font-geist)", "Geist", "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ["var(--font-geist)", "Geist", "ui-sans-serif", "system-ui", "sans-serif"],
        inter: ["var(--font-geist)", "Geist", "sans-serif"],
        syne: ["var(--font-syne)", "Syne", "sans-serif"],
        display: ["var(--font-instrument-serif)", "Instrument Serif", "serif"],
        headline: ["var(--font-instrument-serif)", "Instrument Serif", "serif"],
        francia: ["var(--font-fraunces)", "Fraunces", "serif"],
        fraunces: ["var(--font-fraunces)", "Fraunces", "serif"],
        serif: ["var(--font-instrument-serif)", "Instrument Serif", "Georgia", "serif"],
        label: ["Space Grotesk", "sans-serif"],
        mono: ["var(--font-fragment-mono)", "Fragment Mono", "ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
        jm: ["var(--font-fragment-mono)", "Fragment Mono", "ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
}
