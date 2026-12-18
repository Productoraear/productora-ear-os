---

# P-01 · SEPARACIÓN CÓDIGO/COPY + BASELINE TEMPORAL (2026-12-11)

## 1. Qué cambió

- `scripts/audit_no_magic_money.ts`: el barrido clasifica cada hallazgo en DOS familias
  (`code` = literal en JSX/código ejecutable → BLOQUEA siempre; `copy` = importe dentro de
  string o nodo de texto JSX → congelable en baseline). Huella estable =
  `fichero|valor|fragmento normalizado` (sin número de línea).
- `scripts/audit_no_magic_money.baseline.json` (nuevo): 484 huellas de deuda de copy
  heredada. Cualquier copy NUEVO ⇒ exit 1. Cualquier literal en código ⇒ exit 1.
- 35 ficheros de `src/`: 89 literales de código migrados a `ear-os-ssot.ts` /
  `pricing-catalog.ts` (los 4 críticos: `artist-360-contract.ts:194`, `chatGuard.ts:355`,
  `LuxuryMarketplaceExperience.tsx:239-241`, más Mariachi / WhatsApp / Checkout).

## 2. Premortem obligatorio (G-8 · 5 preguntas)

1. **¿Cumple el objetivo exacto?** Sí: `CODIGO ejecutable = 0` y `copy nuevas = 0`. Se
   midió con una sonda real (`src/lib/nm_probe_tmp.ts`, borrada en el mismo commit) que
   devolvió `VEREDICTO: FAIL` para `'Desde 600 €'` (copy) y `priceCents: 14250` (código).
2. **¿Qué asunciones frágiles sostienen el bloque?** (a) La huella depende del fragmento de
   línea: reescribir el copy de un string congelado lo convierte en «copy nuevo» y rompe el
   CI — es intencionado: obliga a limpiar el importe al tocarlo. Por eso el baseline entró
   con 484 huellas y 505 hallazgos: 21 fragmentos son compartidos entre ficheros.
   (b) El baseline es un fichero de ~180 KB: crece con la deuda, nunca con el código.
3. **¿Qué alternativa descarté?** Congelar por `fichero:línea`. Descartada: añadir un
   `import` desplaza 600 huellas y el gate fingiría 600 deudas nuevas en el primer commit
   ajeno. También descarté los 15 lotes completos sobre 247 ficheros (orden del CEO).
4. **¿Qué se rompería en producción?** Nada en runtime: los 35 cambios son sustitución de
   literal por constante. El riesgo real es de VALOR: donde no había escalón canónico exacto
   (Dúo 480, VIMUME 450, sonido Bose 450) el importe queda ANCLADO al escalón de catálogo más
   cercano, y eso CAMBIA el número publicado. Queda declarado abajo.
5. **¿Qué consecuencia acepto al firmar?** Que `audit:tariff-copy` sigue en modo informativo
   (orden del CEO) y que la deuda de copy (484) no desaparece: solo deja de bloquear.

## 3. Cambios de VALOR declarados (no maquillados)

- `FreeViabilityScanner.tsx`: la logística usaba 50 km exentos / 1,50 €/km / 120 € de hotel
  FUERA del SSOT (100 km / 0,50 €/km / 80 €). Ahora consume el SSOT. Efecto medido:
  `audit:tariff-copy` pasa de `en deriva: 1` a `en deriva: 0` y el escáner deja de prometer
  una factura falsa (JUR-1).
- `videoclips` (450→750), `VIMUME` (450→750), `Dúo Armónico` (480→600), `Bose F1` (450→750),
  `Sonido descentralizado` (2500→2800), `plaza B2G` (1200→1300), `gala corporativa` (650→600):
  anclados a `PRICING_CATALOG`. Requieren visto bueno del CEO si el importe difiere del panel.

## 4. Compuertas (medidas en esta sesión)

```
npm run audit:no-magic-money -> PASS (0 código · 0 copy nueva · 484 congeladas)
npm run audit:tariff-copy    -> PASS informativo (tarifa/km en deriva: 0)
npm run verify:pricing       -> PASS 33/33
npm run audit:ssot           -> PASS hash cce29f65...
npm run typecheck            -> PASS (tsc --noEmit, Exit 0)
npm run lint                 -> PASS (0 errors · 3592 warnings preexistentes)
```
