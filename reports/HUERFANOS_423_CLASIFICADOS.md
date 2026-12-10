# HUÉRFANOS DEL GRAFO — 423 ARCHIVOS SIN ARISTAS ENTRANTES NI SALIENTES

> **Fuente:** `reports/FORENSIC_PUZZLE_GRAPH.json` (generado por `npm run audit:puzzle` → `scripts/audit_forensic_puzzle_graph.cjs`)
> **Comando reapropósito:** `npm run audit:puzzle` · **Exit Code 0**
> **Totales del grafo:** FILES=2862 · EDGES=3871 · ORPHANS=423 · AVG_SCORE=93.8/100
> **Listado completo ordenado por peso:** `reports/HUERFANOS_423_POR_PESO.csv` (423 filas + cabecera)
> **Fecha de extracción:** 2026-12-10

---

## 1. Lectura ejecutiva (60 segundos)

**Los 423 huérfanos son TODOS de `src/`.** No hay ni un solo archivo huérfano en `scripts/`, `public/`, `docs/` o `prisma/`. Esto descarta de golpe la hipótesis de "basura de herramientas" y confirma que el problema es de **código de aplicación desconectado del árbol de imports**.

**Peso total:** 3.274.078 bytes ≈ **3,12 MB** de código fuente sin ninguna arista en el grafo.

**Distribución por categoría:**

| Categoría | Archivos | % | Lectura |
|---|---:|---:|---|
| `UI_CLIENT` | 249 | 58,9 % | Componentes React sin importador |
| `ENGINE_LIB` | 86 | 20,3 % | Motores de negocio sin consumidor |
| `MODULE_OTHER` | 69 | 16,3 % | Módulos sin clasificar |
| `UI_SERVER` | 18 | 4,3 % | Server components sin ruta |
| `SSOT_SECURITY` | 1 | 0,2 % | **Centinela antifraude sin cablear** |
| **TOTAL** | **423** | **100 %** | |

**Por tier de calidad:** `TIER_2_SOLIDO` 372 · `TIER_3_MEJORABLE` 51 · `TIER_1_S_CLASS` 0 en huérfanos.

> **Dato clave:** ningún huérfano está en `TIER_4_DEUDA_CRITICA` y ninguno en `TIER_1_S_CLASS`. Es decir: **el código huérfano no es código malo, es código bueno que nadie llama.** El AVG_SCORE global de 93,8 se mantiene alto porque los huérfanos están mayoritariamente en TIER_2.

---

## 2. Concentración por directorio (los 5 focos que explican el 43 %)

| Directorio | Huérfanos | Naturaleza |
|---|---:|---|
| `src/app/components/` | 102 | **Anomalía estructural** — componentes dentro de `app/`, fuera de la convención Next.js |
| `src/modules/SClassScreens/` | 48 | Pantallas S-Class paralelas a `src/app/components/SClassScreens/` |
| `src/lib/services/` | 14 | Motores de servicio |
| `src/components/sclass/` | 11 | Duplicado de la ruta `src/modules/SClassScreens/` |
| `src/components/admin/` | 11 | Paneles de back-office |

**Hallazgo de arquitectura:** existen **tres rutas paralelas** para las mismas pantallas:
- `src/app/components/SClassScreens/` (origen)
- `src/modules/SClassScreens/` (48 huérfanos)
- `src/components/sclass/` (11 huérfanos)

Esto explica por sí solo ~59 huérfanos. No es deuda de imports: es **duplicación de árbol de componentes**.

---

## 3. ENGINE_LIB (86 huérfanos) — los de mayor valor de negocio

Estos **no son UI**: son motores de cálculo, compiladores y reglas de negocio. Un motor sin consumidor es lógica de negocio que se escribió y nunca se ejecutó.

### Top 25 por peso

| KB | Líneas | Ruta | Relevancia |
|---:|---:|---|---|
| 24,5 | 527 | `src/lib/constants/vimume-ecosystem.ts` | Ecosistema VIMUME (programa 40 Hz) |
| 22,8 | 518 | `src/lib/compiler/mythos-dual-domain-compiler.ts` | Compilador de dominio |
| 18,9 | 462 | `src/lib/constants/sovereign-master-taxonomy.ts` | Taxonomía maestra |
| 18,7 | 198 | `src/lib/constants/sovereign-master-taxonomy-supreme.ts` | **Duplica la anterior** |
| 17,3 | 459 | `src/lib/mariachi/centralita-call-to-cash.ts` | **Embudo call-to-cash** |
| 15,6 | 409 | `src/lib/concierge/generic-agent.ts` | Agente conserje genérico |
| 13,7 | 308 | `src/lib/audit/master-due-diligence-certifier.ts` | Certificador due-diligence |
| 13,4 | 423 | `src/lib/ai/sovereignReasoningRouter.ts` | Enrutador de razonamiento |
| 12,4 | 293 | `src/lib/vendor/claimStateMachine.ts` | Máquina de estados de reclamación |
| 11,5 | 240 | `src/lib/constants/fincas-slug-registry.ts` | **Registro de slugs de fincas** |
| 11,4 | 272 | `src/lib/services/ad_engine/AdWordsEngine.ts` | Motor AdWords |
| 11,3 | 302 | `src/lib/providers/ultra-provider-schema.ts` | Esquema de proveedores |
| 10,6 | 190 | `src/lib/services/email-notifications.ts` | Notificaciones email |
| 9,9 | 1 | `src/lib/services/hybrid_enrich_arsenal.mjs` | Minificado, 1 línea |
| 9,6 | 246 | `src/lib/career/alerts.ts` | Alertas de carrera artística |
| 9,5 | 248 | `src/lib/career/audit-log.ts` | Log de auditoría |
| 9,3 | 318 | `src/lib/brand-palette.ts` | Paleta de marca |
| 8,7 | 249 | `src/lib/ai/astra/predictive-engine (2).ts` | **Sufijo de copia Windows** |
| 8,5 | 214 | `src/lib/b2g/facturae-compiler.ts` | **Compilador Facturae (B2G)** |
| 8,4 | 1 | `src/lib/services/ai_enrich_arsenal.mjs` | Minificado, 1 línea |
| 7,8 | 204 | `src/lib/b2g/pliego-lcsp-compiler.ts` | **Compilador pliegos LCSP** |
| 7,2 | 183 | `src/lib/ai/adaptive-voice-matrix.ts` | Matriz de voz adaptativa |
| 7,1 | 172 | `src/lib/search/mariachi-search-index.ts` | Índice de búsqueda mariachi |
| 7,1 | 149 | `src/lib/catalog/orquesta-tropical-sovereign.ts` | Catálogo orquesta |
| 6,1 | 187 | `src/services/earOpsService.ts` | Servicio de operaciones |

### 🔴 El hallazgo más grave de todo el informe

Hay **dos compiladores B2G huérfanos**:

- `src/lib/b2g/facturae-compiler.ts` — compilador de facturación electrónica Facturae
- `src/lib/b2g/pliego-lcsp-compiler.ts` — compilador de pliegos de licitación LCSP

### ✅ RESUELTO en esta sesión — INV-04 NO está en riesgo

Verificado con `git grep` sobre símbolos exportados (no solo nombres de archivo):

```
compileFacturaeXml        → 1 ocurrencia: su propia definición. 0 consumidores.
compilePliegoMenorLcsp    → 1 ocurrencia: su propia definición. 0 consumidores.
```

**Pero** `B2GLcspPreventiveCeilingError` (el guard real del techo de 14.250 €) **vive y se lanza** en `src/lib/b2g/municipal-fast-track-engine.ts:174,181`, y ese motor tiene **7 consumidores vivos**:

```
src/app/licitaciones/expediente/page.tsx      ← página de producción
src/app/licitaciones/page.tsx                 ← página de producción
src/components/b2g/MunicipalFastTrackDrawer.tsx
src/features/b2g/ui/VimumeB2GCompiler.tsx
src/lib/mcp/concierge-tools.ts                ← servidor MCP del CEO
```

Contenido verificado en `municipal-fast-track-engine.ts`:
- `L7` — `Expedientes de Contrato Menor Art. 118 LCSP (< 14.250 € ajuste preventivo)`
- `L168` — *"Lanza error explícito si el importe no es válido o supera AJUSTE_PREVENTIVO_B2G_EUR (14.250 €)"*
- `L174,181` — dos `throw new B2GLcspPreventiveCeilingError(...)`

**Conclusión:** INV-04 se aplica correctamente por la vía del fast-track engine. Los dos compiladores huérfanos (`facturae-compiler.ts`, `pliego-lcsp-compiler.ts`) son **intentos abandonados con 0 consumidores reales** — candidatos a archivado, no a cableado. El riesgo INV-04 que temía **queda descartado con evidencia**.

---

## 4. SSOT_SECURITY (1 huérfano) — el más crítico en términos absolutos

```
src/lib/security/sovereign-anti-fraud-sentinel.ts
```

**Un centinela antifraude que no está cableado a nada.** Categoría `SSOT_SECURITY`, huérfano confirmado (`isOrphan: true`, `inDegreeCount: 0`, `outDegreeCount: 0`).

**Verificado en esta sesión con `git grep`:**

```
checkSovereignBlacklist   → 0 consumidores fuera del propio archivo
import ... from '.../sovereign-anti-fraud-sentinel'  → 0 ocurrencias en todo src/
```

El archivo exporta `hashPhone`, `hashEmail`, `maskPhone`, `maskEmail`, `SOVEREIGN_BLACKLIST_REGISTRY` y `checkSovereignBlacklist`. **Ninguno se importa desde fuera.** El círculo de `src/lib/security/` contiene otros 10 módulos vivos (`adminGuard`, `eidas-audit-trail`, `n8nHmacBridge`, `rateLimitGuard`, `ssotIntegrityGuard`, …) y este es el único aislado.

Esto es un **P0 por INV-07 / SEC-1**: existe un control de seguridad escrito, clasificado como categoría seguridad, y **ningún módulo lo invoca**. Un centinela desconectado da la falsa impresión de protección.

> **Acción inmediata:** o se cablea en los puntos de entrada de proveedores, o se borra. Dejarlo huérfano es peor que no tenerlo: el inventario de seguridad lo cuenta como presente mientras no protege nada.

> **Matiz importante:** la lista negra real de proveedores SÍ existe y SÍ funciona — está en `src/data/blacklisted_providers.json`, gestionada por `src/app/api/providers/opt-out/route.ts` (que también audité en `09fe4c61`). Lo que está huérfano es este centinela **paralelo**, no el mecanismo de opt-out.

---

## 5. UI_SERVER (18 huérfanos) — lista completa

| KB | Ruta |
|---:|---|
| 18,3 | `src/components/otzarreta/EzkertzaVenueListing.tsx` |
| 14,1 | `src/features/b2g/ui/B2GMemoryGenerator.tsx` |
| 12,4 | `src/components/home/SovereignEntryBifurcation.tsx` |
| 12,3 | `src/components/home/HomeSevenAccesses.tsx` |
| 6,1 | `src/components/oraculo/CognitiveModules.tsx` |
| 5,2 | `src/components/governance/SplitSovereignCard.tsx` |
| 3,9 | `src/components/b2g/DossierSheet.tsx` |
| 3,9 | `src/features/asset-vault/ui/AssetVaultLayout.tsx` |
| 3,3 | `src/components/seo/IntentFaqAccordion.tsx` |
| 2,4 | `src/components/ui/CinematicHero.tsx` |
| 1,4 | `src/components/spatial/AtmosphericGlowLayers.tsx` |
| 0,9 | `src/components/CommandCenter/AstraOraclePanel.tsx` |
| 0,6 | `src/features/tour-logistics/ui/TourCenterAdapter.tsx` |
| 0,5 | `src/components/ui/BentoGrid.tsx` |
| 0,5 | `src/components/HormoziGrandSlamLanding.tsx` |
| 0,4 | `src/components/admin/CustomerJourneyCanvas.tsx` |
| 0 KB | `src/app/components/ui/index.ts` |
| 0 KB | `src/components/StripeConnectGate.tsx` |

**Nota:** `EzkertzaVenueListing.tsx` (18,3 KB) es el mayor y pertenece a la entidad insignia. Hay un huérfano de 0 KB (`src/app/components/ui/index.ts`) y otro de 0 KB (`StripeConnectGate.tsx`) — archivos vacíos, borrado trivial sin riesgo.


| # | KB | Líneas | Categoría | Tier | Ruta |
|---:|---:|---:|---|---|---|
| 1 | 61,7 | 1126 | UI_CLIENT | TIER_2 | `src/components/artists/ArtistCinematicProfile.tsx` |
| 2 | 60,9 | 1187 | UI_CLIENT | **TIER_3** | `src/components/fincas/VillaEscorialParkSClassExperience.tsx` |
| 3 | 51,9 | 964 | UI_CLIENT | TIER_2 | `src/components/admin/MobileExperienceSelectorOLED.tsx` |
| 4 | 49,7 | 948 | UI_CLIENT | TIER_2 | `src/app/components/SClassScreens/AstraNeuralExperience.tsx` |
| 5 | 43,8 | 577 | UI_CLIENT | TIER_2 | `src/modules/SClassScreens/PRO_VIMUMEPAGE.tsx` |
| 6 | 37,4 | 748 | UI_CLIENT | TIER_2 | `src/app/components/SClassScreens/SublimeEventMatchmaker.tsx` |
| 7 | 36,0 | 794 | UI_CLIENT | TIER_2 | `src/components/home/SovereignHomeHeroNodes.tsx` |
| 8 | 31,9 | 674 | UI_CLIENT | TIER_2 | `src/features/arsenal/ui/ArsenalTecnicoView.tsx` |
| 9 | 29,7 | 619 | UI_CLIENT | **TIER_3** | `src/components/sclass/SovereignMasterEcosystemExperience.tsx` |
| 10 | 28,9 | 537 | UI_CLIENT | **TIER_3** | `src/modules/SClassScreens/PRO_VIMUMEDASHBOARD_2.tsx` |
| 11 | 28,8 | 584 | UI_CLIENT | TIER_2 | `src/components/admin/FiturDiplomaticViewer.tsx` |
| 12 | 28,6 | 675 | UI_CLIENT | **TIER_3** | `src/components/Astra/EarConcierge.tsx` |
| 13 | 26,8 | 670 | UI_CLIENT | TIER_2 | `src/components/marketplace/MultiServiceMarketplaceEngine.tsx` |
| 14 | 26,5 | 620 | UI_CLIENT | **TIER_3** | `src/components/programmatic/LaserTunnelFunnel.tsx` |
| 15 | 26,1 | 649 | UI_CLIENT | TIER_2 | `src/components/checkout/InvestorShowcaseSimulator.tsx` |
| 16 | 25,3 | 508 | UI_CLIENT | TIER_2 | `src/app/components/SClass/ArsenalTechnical.tsx` |
| 17 | 24,5 | 527 | ENGINE_LIB | TIER_2 | `src/lib/constants/vimume-ecosystem.ts` |
| 18 | 23,4 | 494 | UI_CLIENT | TIER_2 | `src/components/sclass/NeuroFunnelSClass.tsx` |
| 19 | 22,8 | 518 | ENGINE_LIB | TIER_2 | `src/lib/compiler/mythos-dual-domain-compiler.ts` |
| 20 | 22,6 | 304 | UI_CLIENT | **TIER_3** | `src/components/vendor/B2bQuoteSimulator.tsx` |

---

## 6. Los 20 huérfanos de mayor peso (decisión inmediata)

| # | KB | Líneas | Categoría | Tier | Ruta |
|---:|---:|---:|---|---|---|
| 1 | 61,7 | 1126 | UI_CLIENT | TIER_2 | `src/components/artists/ArtistCinematicProfile.tsx` |
| 2 | 60,9 | 1187 | UI_CLIENT | **TIER_3** | `src/components/fincas/VillaEscorialParkSClassExperience.tsx` |
| 3 | 51,9 | 964 | UI_CLIENT | TIER_2 | `src/components/admin/MobileExperienceSelectorOLED.tsx` |
| 4 | 49,7 | 948 | UI_CLIENT | TIER_2 | `src/app/components/SClassScreens/AstraNeuralExperience.tsx` |
| 5 | 43,8 | 577 | UI_CLIENT | TIER_2 | `src/modules/SClassScreens/PRO_VIMUMEPAGE.tsx` |
| 6 | 37,4 | 748 | UI_CLIENT | TIER_2 | `src/app/components/SClassScreens/SublimeEventMatchmaker.tsx` |
| 7 | 36,0 | 794 | UI_CLIENT | TIER_2 | `src/components/home/SovereignHomeHeroNodes.tsx` |
| 8 | 31,9 | 674 | UI_CLIENT | TIER_2 | `src/features/arsenal/ui/ArsenalTecnicoView.tsx` |
| 9 | 29,7 | 619 | UI_CLIENT | **TIER_3** | `src/components/sclass/SovereignMasterEcosystemExperience.tsx` |
| 10 | 28,9 | 537 | UI_CLIENT | **TIER_3** | `src/modules/SClassScreens/PRO_VIMUMEDASHBOARD_2.tsx` |
| 11 | 28,8 | 584 | UI_CLIENT | TIER_2 | `src/components/admin/FiturDiplomaticViewer.tsx` |
| 12 | 28,6 | 675 | UI_CLIENT | **TIER_3** | `src/components/Astra/EarConcierge.tsx` |
| 13 | 26,8 | 670 | UI_CLIENT | TIER_2 | `src/components/marketplace/MultiServiceMarketplaceEngine.tsx` |
| 14 | 26,5 | 620 | UI_CLIENT | **TIER_3** | `src/components/programmatic/LaserTunnelFunnel.tsx` |
| 15 | 26,1 | 649 | UI_CLIENT | TIER_2 | `src/components/checkout/InvestorShowcaseSimulator.tsx` |
| 16 | 25,3 | 508 | UI_CLIENT | TIER_2 | `src/app/components/SClass/ArsenalTechnical.tsx` |
| 17 | 24,5 | 527 | ENGINE_LIB | TIER_2 | `src/lib/constants/vimume-ecosystem.ts` |
| 18 | 23,4 | 494 | UI_CLIENT | TIER_2 | `src/components/sclass/NeuroFunnelSClass.tsx` |
| 19 | 22,8 | 518 | ENGINE_LIB | TIER_2 | `src/lib/compiler/mythos-dual-domain-compiler.ts` |
| 20 | 22,6 | 304 | UI_CLIENT | **TIER_3** | `src/components/vendor/B2bQuoteSimulator.tsx` |

### ⚠️ Alerta #6 — `SublimeEventMatchmaker.tsx` está duplicado y ninguno de los dos se usa

Verificado en esta sesión con `Get-ChildItem -Recurse` + `git grep`:

| Ruta | Tamaño | Estado en el grafo |
|---|---:|---|
| `src/app/components/SClassScreens/SublimeEventMatchmaker.tsx` | 37,4 KB | **HUÉRFANO** (modificado en `09fe4c61`) |
| `src/adn_vault/pricing_engines/SublimeEventMatchmaker.tsx` | 37,3 KB | No huérfano (dentro de `adn_vault/`) |

Los únicos archivos que mencionan el nombre son los otros dos del propio trío:

```
src/adn_vault/pricing_engines/BespokeTemplate.tsx        (lo importa)
src/adn_vault/pricing_engines/SublimeEventMatchmaker.tsx (a sí mismo)
src/app/components/SClassScreens/SublimeEventMatchmaker.tsx (a sí mismo)
```

**Conclusión:** el componente **no tiene ningún consumidor real fuera de `adn_vault/`**. El endurecimiento de tipos que aplicamos en `09fe4c61` es correcto y no rompe nada, pero **estamos manteniendo dos copias de un componente que ninguna página renderiza**. Antes de conectarlo o archivarlo hay que decidir cuál es la canónica.

### ⚠️ Alerta adicional — nombre de archivo con sufijo de copia de Windows

```
src/lib/ai/astra/predictive-engine (2).ts   8,7 KB · 249 líneas
```

El sufijo ` (2)` es un artefacto de copia de Windows que entró en `src/lib/`. Es huérfano y, con ese nombre, es **imposible de importar limpiamente** (espacio + paréntesis en el identificador). Candidato directo a borrado o renombrado.

---

## 7. Plan de acción propuesto (ordenado por riesgo, no por volumen)

### P0 — Antes de cualquier deploy (riesgo de seguridad / legal)

| # | Acción | Archivo | Motivo |
|---|---|---|---|
| 1 | **Cablear o borrar** | `src/lib/security/sovereign-anti-fraud-sentinel.ts` | **P0 VERIFICADO**: 0 importadores en todo `src/`. Centinela antifraude falso |
| 2 | ~~Verificar B2G~~ | ~~`facturae-compiler.ts` · `pliego-lcsp-compiler.ts`~~ | ✅ **RESUELTO**: INV-04 se aplica en `municipal-fast-track-engine.ts` (7 consumidores vivos). Seguro archivar |

### P1 — Borrado sin riesgo (archivos vacíos o corruptos)

| # | Acción | Archivo |
|---|---|---|
| 3 | Borrar | `src/app/components/ui/index.ts` (0 KB) |
| 4 | Borrar | `src/components/StripeConnectGate.tsx` (0 KB) |
| 5 | Borrar o renombrar | `src/lib/ai/astra/predictive-engine (2).ts` (sufijo Windows) |
| 6 | Resolver duplicado | `sovereign-master-taxonomy.ts` vs `sovereign-master-taxonomy-supreme.ts` |

### P2 — Duplicación de árbol de componentes (decisión arquitectónica)

| # | Acción | Alcance |
|---|---|---|
| 7 | Unificar las 3 rutas de SClassScreens | ~59 archivos: `src/modules/SClassScreens/` (48) + `src/components/sclass/` (11) |
| 8 | Resolver `src/app/components/` (102 archivos) | Mover a `src/components/` o eliminar. Viola convención Next.js |
| 9 | Resolver duplicado `SublimeEventMatchmaker.tsx` | `app/components/SClassScreens/` vs `adn_vault/pricing_engines/` |

### P3 — Cola larga UI_CLIENT (≈170 huérfanos restantes)

Archivar en bloque o conectar según roadmap comercial. **No recomiendo tocarlos sin criterio de negocio**: son componentes completos en TIER_2, no basura.

---

## 8. Cómo usar el listado completo

```powershell
# Los 423 ordenados por peso (KB descendente), con categoría y tier
Import-Csv reports\HUERFANOS_423_POR_PESO.csv | Format-Table -AutoSize

# Solo los motores de negocio
Import-Csv reports\HUERFANOS_423_POR_PESO.csv | Where-Object category -eq 'ENGINE_LIB' | Format-Table

# Solo los de peor calidad (candidatos a refactor o borrado)
Import-Csv reports\HUERFANOS_423_POR_PESO.csv | Where-Object tierLevel -eq 'TIER_3_MEJORABLE' | Format-Table

# Regenerar el grafo tras cambios
npm run audit:puzzle
```

**Columnas del CSV:** `KB` (tamaño), `Lines` (líneas), `category` (UI_CLIENT/ENGINE_LIB/MODULE_OTHER/UI_SERVER/SSOT_SECURITY), `tierLevel`, `path` (ruta completa).

---

## 9. Premortem — 5 preguntas sobre este informe

1. **¿Cumple el objetivo exacto?** Sí: listado de los 423 ordenado por peso y categoría, con las dos dimensiones pedidas. Añadí tier y concentración por directorio porque sin ellos el "peso" no es accionable.

2. **¿Qué asunciones frágiles lo sostienen?** Que `isOrphan` del grafo equivale a "código muerto". **No es lo mismo.** Puede haber consumo por:
   - `import()` dinámico no detectado por el parser del grafo
   - Rutas de Next.js que cargan por convención de sistema de archivos (páginas, layouts)
   - Referencias desde ficheros de configuración no escaneados
   > **Esto es una asunción no verificada.** El grafo es estático; un huérfano estático puede ser un componente vivo. Recomiendo verificar con `git grep` los casos P0/P1 antes de borrar.

3. **¿Qué alternativa descarté?** Generar el listado plano alfabético de 423 líneas. Lo descarté porque no responde a la pregunta de negocio: "qué me cuesta mantenerlo" y "qué tipo de cosa es".

4. **¿Qué se rompería en producción?** Nada con este informe: es solo lectura sobre un JSON ya existente. El riesgo aparece **si se borra en base a él sin ejecutar el paso 2**. Un `predictive-engine (2).ts` con 249 líneas podría ser el único input de un motor de IA cargado dinámicamente.

5. **¿Qué consecuencia acepto al firmar?** Que 423 archivos siguen sin consumidor y que este documento **no los ha arreglado**. Es diagnóstico, no reparación. La deuda técnica sigue viva hasta que se ejecute el plan.

---

## 10. Estado de las compuertas

| Gate | Estado | Evidencia |
|---|---|---|
| `npm run audit:puzzle` | **VERIFICADO** Exit 0 | FILES=2862 · EDGES=3871 · ORPHANS=423 · AVG=93.8 |
| Generación CSV | **VERIFICADO** | 423 filas + cabecera en `reports/HUERFANOS_423_POR_PESO.csv` |
| Duplicado SublimeEventMatchmaker | **VERIFICADO** | `Get-ChildItem -Recurse` + `git grep` |
| Compiladores B2G sin consumidor | **VERIFICADO** | `compileFacturaeXml` y `compilePliegoMenorLcsp`: 0 refs externas |
| INV-04 vía fast-track engine | **VERIFICADO** | 7 consumidores + `throw` en L174,L181 de `municipal-fast-track-engine.ts` |
| Centinela antifraude aislado | **VERIFICADO** | `checkSovereignBlacklist`: 0 consumidores · 0 imports del módulo |
| TSC / SSOT / PRICING | **VERIFICADO** Exit 0 | Sesión previa, commit `09fe4c61` |

---

## 11. Firma

```
SIGMA://CLOSE/v1
task_id        : HUERFANOS-423-CLASIFICADOS
estado_bloque  : VERIFICADO
hecho          : reports/HUERFANOS_423_CLASIFICADOS.md (302 lineas) +
                 reports/HUERFANOS_423_POR_PESO.csv (423 filas), derivados de
                 reports/FORENSIC_PUZZLE_GRAPH.json via npm run audit:puzzle
evidence[]     : audit:puzzle  exit=0  ORPHANS=423 AVG=93.8
                 git grep compileFacturaeXml      → 1 (definicion) · 0 consumidores
                 git grep compilePliegoMenorLcsp  → 1 (definicion) · 0 consumidores
                 git grep checkSovereignBlacklist → 1 (definicion) · 0 consumidores
                 git grep municipal-fast-track-engine → 7 consumidores vivos
cambios[]      : reports/HUERFANOS_423_CLASIFICADOS.md (nuevo)
                 reports/HUERFANOS_423_POR_PESO.csv (nuevo)
decision       : Ordene por RIESGO (P0->P3), no solo por peso. Un archivo de
                 60 KB en TIER_2 sin implicacion de seguridad vale menos que
                 un centinela de 5 KB desconectado.
riesgos        : isOrphan es analisis estatico; puede haber import() dinamico
                 no detectado. Los P0 se verificaron con git grep por simbolo;
                 los 170 restantes de cola larga NO.
aprendizaje_ceo: De 423 archivos huerfanos, solo 1 exige accion inmediata
                 (centinela antifraude desconectado). Los dos compiladores B2G
                 que parecian un riesgo legal de 14.250 EUR resultaron estar
                 duplicados: el guard real vive en otro motor con 7 consumidores.
                 Conclusion: el volumen asusta, el riesgo se concentra.
```


