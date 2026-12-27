# DECISIONES SELLADAS DE FRONTEND — PRODUCTORA EAR / VIMUME (40/40)

**Fecha:** 2026-12-28
**Alcance:** Bloque 5B · Unificación de Identidad Productora EAR / VIMUME (0 nombres de Spector).
**Estado:** SELLADO E INMUTABLE (Autorización expresa CEO Edwin Agudelo).
**Inmutables protegidos:** `src/lib/constants/ear-os-ssot.ts` (`cce29f65...`), `prisma/schema.prisma`, `src/app/api/**`, `package.json`, `package-lock.json`.

---

## BLOQUE 1 · Identidad, Marca y Navegación Única
1. **Isotipo y marca:** Diamante oficial de Productora EAR + `PRODUCTORA EAR` (sin el `*` de Spector). En `/vimume`, colibrí oficial + `VIMUME`.
2. **Menú superior único (5 ítems exactos):** `Proveedores` (`/proveedores`) · `Proyectos` (`/vimume`) · `Nosotros` (`/nosotros`) · `Presupuesto` (`/presupuesto`) · `Contacto` (`/contacto`). Las verticales (`/bodas`, `/artistas`, `/empresarios`, `/b2g`) viven en Home y Footer.
3. **`/lab` fuera del menú principal:** Se renombra visiblemente a `Guías EAR` (accesible desde Footer/SEO, manteniendo rutas `/lab` y `/lab/[slug]`).
4. **CTA derecho:** `Tu Evento (N)` (carrito persistente) + enlace discreto `Soy Profesional` (`/reclamar-perfil`).
5. **Móvil `390px`:** `[Logo EAR] · [Carrito (N)] · [☰ Menú]` en la barra superior única y **eliminación** de la barra inferior fija para dejar la pantalla limpia.

## BLOQUE 2 · Estética, Paleta y Tipografía EAR OS
6. **Paleta Opción A:** Rojo Productora EAR (`#E5412D`) + negro profundo `#050609` + blanco `#FFFFFF` + crema `#FFEEC8` solo para detalles de gala.
7. **Ritmo editorial:** Alternancia oscuro (`#050609`) y superficies blancas (`#FFFFFF` / `#F9F9F9`).
8. **Tipografía:** `Plus Jakarta Sans` (titulares y cuerpo) + `Fragment Mono` (cifras, precios, etiquetas técnicas limpias).
9. **Geometría:** Esquinas rectas `0px` en tarjetas/imágenes y `2px` (`rounded-[2px]`) en botones/CTAs y etiquetas.
10. **`/vimume` y `/b2g`:** Superficie blanca limpia (`#FFFFFF` / `#F9F9F9`) e ink oscuro (`#262A2D`), tono institucional/clínico (0 estética nupcial).

## BLOQUE 3 · Portada (Home `/`)
11. **Titular Hero Opción A:** *«Eventos que no pasan desapercibidos»* con subtítulo directo sobre música en directo, fincas y producción sin intermediarios.
12. **Fondo Hero:** Fotografía real optimizada + animación sutil de luz/canvas (`SpectorAmbientCanvas`). Prohibido usar `HERO.mp4` vacío (`0,1 KB`).
13. **Botones Hero:** `Calcular presupuesto` (`/presupuesto`) + `Explorar proveedores` (`/proveedores`).
14. **Selección EAR (4 tarjetas):** `1. Bodas y Fincas` (`/bodas`) · `2. Música en Directo y Mariachis` (`/mariachis/madrid`) · `3. Eventos Corporativos` (`/empresarios`) · `4. Ayuntamientos y Viaje Musical por la Memoria` (`/vimume`).
15. **Odómetro (4 métricas reales PostgreSQL):** `Proveedores verificados` · `Provincias cubiertas` · `Años en escenario` · `Protocolo de respuesta (< 2h)`.
16. **Carrusel 3D (6 entidades/verticales reales de EAR):** `Finca y Asador Ezkertza Berria` · `Edwin Agudelo` · `VIMUME (40 Hz)` · `Ayuntamientos (B2G)` · `Eventos Corporativos` · `Bodas y Galas`.
17. **Así trabajamos (`01/02/03/04`):** Mantener los 4 pasos.
18. **Caso de éxito (`ClientStory`):** Gestionado desde `/admin/editorial` con casos reales sin PII.
19. **Edwin Agudelo:** Vive dentro de `Nosotros`, `Proveedores`, `Artistas` y el Carrusel 3D (sin bloque suelto extra en Home).

## BLOQUE 4 · Proveedores
20. **Filtros visibles:** `Todas · Fincas y Espacios · Música y Artistas · Catering y Brasas · Fotografía y Vídeo · DJ y Sonido · Coordinación y Decoración`.
21. **Orden por defecto:** Servicios propios/ancla primero (`Edwin Agudelo`, `Finca y Asador Ezkertza Berria`, `Catering de Brasas`), luego completitud/afinidad.
22. **Tarjetas:** `Foto + Provincia/Categoría + Nombre + Precio` + botones `Añadir a mi evento` + `Ver ficha`.
23. **Fichas gratuitas no reclamadas:** Mostrar nombre comercial, mantener Contact-Gate (ocultar teléfono/web privados y enrutar a `+34 693 693 048`).
24. **Imágenes rotas:** Sustituir automáticamente URLs rotas o `cdn0.bodas.net` fallidas por el pool local curado de EAR (`0` imágenes rotas).
25. **Panel sticky en `/proveedores/[slug]`:** Cobertura + confirmación de disponibilidad `< 2h`.

## BLOQUE 5 · Proyectos y Verticales
26. **`Proyectos` en menú superior:** Enlaza directamente a `/vimume` (*Viaje Musical por la Memoria*).
27. **`/vimume`:** Público principal Ayuntamientos/B2G/ODS y residencias/directores (Doble Impacto Municipal `< 14.250 €` + piloto Móstoles); RSC/Modelo 182 y familias como secundarios.
28. **Verticales:** Mantener `/bodas`, `/artistas`, `/empresarios`, `/b2g`, `/ayuntamientos` accesibles desde Home y Footer con aislamiento estricto de copy.
29. **`/mariachis` y `/seating-planner`:** Enlazados desde `/proveedores`, `/bodas` y Footer (fuera de la cabecera superior).

## BLOQUE 6 · Carrito y Presupuesto
30. **Nombre del carrito:** `Tu Evento (N)`.
31. **Señal de terceros:** Por defecto `30 %` (editable por Admin `20–100 %`; Edwin fijo `50 %` sobre suelo `350 €`; `0` señales fijas de `100 €` en terceros).
32. **Campos mínimos previos a Stripe / cascada 2h:** `Fecha · Provincia/Localidad · Nombre · Email · Teléfono/WhatsApp`.
33. **`/presupuesto`:** Configurador guiado en 3–5 pasos con resumen sticky derecho y `CLS <= 0.03`.
34. **`/mi-evento`:** Panel privado post-reserva (fuera del menú comercial principal).

## BLOQUE 7 · Asistente y Canal Humano
35. **Nombre público:** `Asesor EAR` (eliminar `"Maître de sala"` en toda la UI).
36. **Al abrir:** Mostrar 3 botones rápidos de intención (`Organizar boda / fiesta` · `Buscar proveedores` · `Soy Ayuntamiento / Empresa`) adaptados a la URL.
37. **Voz (TTS/mic):** Desactivada por defecto (`false`).
38. **WhatsApp (`+34 693 693 048`):** Integrado dentro del chat, footer y fichas (sin botón verde flotante separado en móvil).

## BLOQUE 8 · Footer y Cookies
39. **Footer único EAR:** `PRODUCTORA EAR` + tagline, Newsletter (`/api/newsletter` + RGPD), click-to-copy email (`info@productoraear.com`) y teléfono (`+34 693 693 048`), enlaces reales (`Proveedores · Proyectos (VIMUME) · Bodas · Empresas · Ayuntamientos (B2G) · Guías EAR (/lab) · Nosotros · Presupuesto · Registro de Pruebas (/confianza) · Aviso Legal · Privacidad · Cookies`, ocultando `Bodas` en rutas institucionales/clínicas `/b2g`, `/ayuntamientos`, `/vimume`).
40. **Banner de cookies móvil (`390px`):** Anclado en `bottom-0` en 1 línea compacta, y **ocultar** el botón flotante de `Asesor EAR` en móvil hasta que el usuario acepte o rechace las cookies (permitiendo abrirlo desde el menú móvil).
