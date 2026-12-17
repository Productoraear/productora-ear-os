export interface BlogPost {
  title: string;
  category: string;
  date: string;
  author: string;
  content: string;
  image: string;
  readTime: string;
}

export const BLOG_POSTS: Record<string, BlogPost> = {
  "s-class-scoring": {
    title: "Criterio Curatorial Productora EAR: Excelencia Verificada",
    category: "Investigación",
    date: "14 May 2026",
    author: "Edwin Agudelo",
    readTime: "15 min",
    image: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?q=80&w=1200&auto=format&fit=crop",
    content: `
      ## Curación Editorial: La Matriz de Excelencia Productora EAR
      
      Nuestro sistema de evaluación curatorial no es un simple filtro; es un compromiso de calidad. Basado en más de 25 años de trayectoria escénica del director Edwin Agudelo, evalúa 5 dimensiones críticas:
      
      1. **Música:** Excelencia técnica y repertorio adaptado.
      2. **Logística:** Capacidad de despliegue y puntualidad.
      3. **Estética:** Presencia escénica y alineación con la marca.
      4. **Equipo Técnico:** Calidad sonora y soporte humano.
      5. **Presencia:** Impacto emocional y gestión del público.
      
      ### Clasificación Jerárquica
      
      * **CATEGORÍA EXCELENCIA (≥45/50):** El estándar de referencia para eventos singulares.
      * **PREMIUM EAR (35-44):** Calidad superior con enfoque versátil.
      * **PROFESIONAL (25-34):** Solidez operativa para eventos estándar.
      
      Esta matriz permite a Productora EAR ofrecer una [Garantía Editorial](/confianza) contrastable. Consulte nuestro [Catálogo Oficial](/artistas) para ver el elenco certificado o utilice el [Configurador de Presupuesto](/presupuesto) para su próximo proyecto.
    `
  },
  "recursive-path-engineering": {
    title: "Arquitectura de Experiencia sin Callejones sin Salida",
    category: "Arquitectura",
    date: "15 May 2026",
    author: "Equipo Editorial EAR",
    readTime: "10 min",
    image: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=1200&auto=format&fit=crop",
    content: `
      ## Eliminando Nodos Terminales
      
      En la planificación tradicional de eventos, el cliente suele quedar atrapado entre directorios sin respuesta ni transparencia. Nuestra arquitectura editorial conecta cada necesidad con su solución real:
      
      ### El Bucle de 3 Nodos
      
      Cada guía del ecosistema Productora EAR enlaza con tres herramientas reales:
      1. **Propósito:** [Programa Social VIMUME](/vimume).
      2. **Inspiración:** [Ensayos y Guías Campus](/blog).
      3. **Acción:** [Presupuesto Multi-Servicio](/presupuesto).
      
      Este sistema garantiza continuidad desde la primera consulta hasta la reserva protegida. Explore nuestra [Página de Confianza](/confianza) para más detalles.
    `
  },
  "atomic-reconstruction": {
    title: "Metodología de Producción Integral EAR",
    category: "Casos Clínicos",
    date: "15 May 2026",
    author: "Equipo Editorial EAR",
    readTime: "14 min",
    image: "https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=1200&auto=format&fit=crop",
    content: `
      ## Coordinación Precisa de Principio a Fin
      
      Orquestar múltiples proveedores requiere método, trazabilidad documental y control de tiempos. En Productora EAR integramos:
      
      * **Curación de Proveedores:** Fichas validadas en 52 provincias españolas.
      * **Base de Conocimiento Editorial:** Guías prácticas listas para novios y profesionales.
      * **Planificación Unificada:** Acceso directo desde [Mi Evento](/mi-evento) al plano de mesas y presupuesto cerrado.
      
      Conozca nuestra [Estrategia de Gemelo Digital](/blog/impacto-social/digital-twin-strategy) o visite el [Directorio de Proveedores](/proveedores).
    `
  },
  "vimume-protocol-infrastructure": {
    title: "VIMUME Protocol: Cognitive Health Infrastructure",
    category: "Casos Clínicos",
    date: "15 May 2026",
    author: "Edwin Agudelo",
    readTime: "12 min",
    image: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?q=80&w=1200&auto=format&fit=crop",
    content: `
      ## Más allá de la Música: Una Infraestructura de Salud
      
      VIMUME no es un servicio de entretenimiento; es una infraestructura de salud cognitiva. El protocolo v2.0 integra:
      
      1. **Matching Clínico:** Algoritmos que cruzan la sensibilidad auditiva del paciente con el perfil del artista.
      2. **Financiación B2G:** Alianzas con el [IMSERSO](/blog/b2g/institutional-sovereignty) para cubrir hasta €50,000 anuales por centro.
      3. **Métricas de Humanización:** Seguimiento del ROI emocional y reducción de agitación motora.
      
      Descubra nuestra [Investigación de Frecuencias](/blog/investigacion/arquitectura-cognitiva) o contacte con nuestro equipo de [Relaciones Institucionales](/contacto).
    `
  },
  "multi-role-transformation": {
    title: "Transformación Multi-Rol en Eventos de Alto Impacto",
    category: "Impacto Social",
    date: "15 May 2026",
    author: "Equipo Editorial EAR",
    readTime: "14 min",
    image: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?q=80&w=1200&auto=format&fit=crop",
    content: `
      ## Emparejamiento Inteligente y Contratación Protegida
      
      Productora EAR combina tres capacidades en un solo flujo transparente:
      
      * **Geolocalización Real:** Cobertura por provincia y radio operativo verificable.
      * **Retención Protegida:** Garantía de reserva de fecha con fianza deducible.
      * **Cesta Multi-Servicio:** Un único presupuesto coordinado entre espacio, gastronomía y música.
      
      Explore nuestro [Directorio Oficial](/proveedores) o calcule su [Presupuesto a Medida](/presupuesto).
    `
  },
  "digital-twin-strategy": {
    title: "Contratación Directa vs Directorios Tradicionales",
    category: "Impacto Social",
    date: "15 May 2026",
    author: "Edwin Agudelo",
    readTime: "11 min",
    image: "https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop",
    content: `
      ## Evolución del Sector Nupcial y Corporativo
      
      Los directorios convencionales muestran listados estáticos y publicidad cruzada. Productora EAR ofrece un modelo de contratación directa con precio cerrado:
      
      1. **Búsqueda por Necesidad Real:** Encuentre disponibilidad por fecha, aforo e invitados.
      2. **Garantía Profesional:** Solo profesionales verificados con documentación en regla.
      3. **Compromiso Social:** Cada contratación impulsa el programa [VIMUME](/vimume) para residencias de mayores.
      
      Inicie su [Configuración de Presupuesto](/presupuesto) ahora o consulte nuestros [Proveedores Verificados](/proveedores).
    `
  },
  "institutional-sovereignty": {
    title: "Institutional Sovereignty: IMSERSO & CSR",
    category: "B2G Strategy",
    date: "15 May 2026",
    author: "Edwin Agudelo",
    readTime: "13 min",
    image: "https://images.unsplash.com/photo-1521791136064-7986c2923216?q=80&w=1200&auto=format&fit=crop",
    content: `
      ## El Puente hacia el Sector Público
      
      La soberanía institucional se alcanza mediante la integración en presupuestos estatales. EAR OS facilita:
      
      * **Subvenciones Directas:** Tramitación de ayudas para programas de cultura y salud.
      * **Presupuestos CSR:** Canalización de fondos de Responsabilidad Social Corporativa hacia el [Impacto VIMUME](/blog/impacto-social/silver-economy).
      * **Licitaciones Inteligentes:** Preparación de pliegos técnicos basados en [Evidencia Clínica](/blog/casos-clinicos).
      
      Consulte nuestro modelo de [Alianzas con Ayuntamientos](/blog/b2g/alianzas-ayuntamientos) para más información.
    `
  },
  "sovereign-seo-territorial": {
    title: "Presencia Territorial en las 52 Provincias",
    category: "B2G Strategy",
    date: "15 May 2026",
    author: "Equipo Editorial EAR",
    readTime: "9 min",
    image: "https://images.unsplash.com/photo-1432888622747-4eb9a8efeb07?q=80&w=1200&auto=format&fit=crop",
    content: `
      ## Cobertura Local Real por Provincia
      
      Cada territorio tiene horarios, normativas acústicas y gastronomía propia. Nuestro directorio adapta la selección a cada provincia:
      
      1. **Nodos Locales:** Información real por provincia y tipo de celebración.
      2. **Transparencia:** Datos verificados sin promesas genéricas.
      3. **Guías Campus:** Recursos prácticos actualizados para parejas y empresas.
      
      Explore las opciones de [Mariachis y Música por Provincia](/mariachis) o diseñe su [Presupuesto Online](/presupuesto).
    `
  },
  "astra-neural-engine": {
    title: "Asistente de Contratación y Logística Inteligente",
    category: "Técnica Sonora",
    date: "15 May 2026",
    author: "Equipo Editorial EAR",
    readTime: "16 min",
    image: "https://images.unsplash.com/photo-1677442136019-21780ecad995?q=80&w=1200&auto=format&fit=crop",
    content: `
      ## Asistencia Basada en Datos Verificados
      
      Nuestro asistente responde únicamente con tarifas, coberturas y guías verificadas:
      
      * **Recuperación Precisa:** Consulta guías de planificación, riders técnicos y protocolos municipales.
      * **Razonamiento Estructurado:** Orientación clara por formato, fecha y provincia.
      * **Escala Humana 24/7:** Derivación inmediata a Centralita cuando el evento requiere atención personalizada.
      
      Pruebe nuestro [Configurador de Presupuesto](/presupuesto) o conozca a [Edwin Agudelo](/artistas/edwin-agudelo).
    `
  },
  "kv-cache-stability": {
    title: "KV Cache Stability: Performance Optimization",
    category: "Técnica Sonora",
    date: "15 May 2026",
    author: "Equipo Técnico EAR",
    readTime: "12 min",
    image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc51?q=80&w=1200&auto=format&fit=crop",
    content: `
      ## Reduciendo la Latencia al Mínimo
      
      La latencia de los LLM es el enemigo de la experiencia de usuario. Nuestra solución: **Serialización Determinista**.
      
      1. **Static Prompt Prefixing:** Mantenemos el [Kernel del Sistema](/blog/investigacion/recursive-path-engineering) idéntico para reutilizar la caché KV.
      2. **Output Restriction:** Instrucciones estrictas para evitar preámbulos innecesarios.
      3. **Resultados:** 70% de reducción en tiempo de respuesta.
      
      Esta técnica es fundamental para nuestro [SEO Territorial](/blog/b2g/sovereign-seo-territorial) y la velocidad del [Astra Engine](/blog/tecnica-sonora/astra-neural-engine).
    `
  }
};
