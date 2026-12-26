export interface LabArticleSection {
  id: string;
  heading: string;
  paragraphs: string[];
}

export interface LabArticle {
  slug: string;
  date: string;
  category: string;
  readTime: string;
  title: string;
  excerpt: string;
  overview: string[];
  sections: LabArticleSection[];
}

export const SPECTOR_LAB_ARTICLES: ReadonlyArray<LabArticle> = [
  {
    slug: 'por-que-falla-la-coordinacion-musical-en-bodas',
    date: 'Dic 2026',
    category: 'Producción',
    readTime: '5 min',
    title: 'Por qué falla la coordinación musical en bodas (y cómo blindarla)',
    excerpt:
      'Cuando ceremonia, cóctel y fiesta se contratan por separado sin una dirección única, cualquier retraso en cocina desarma el ritmo del evento.',
    overview: [
      'Separar proveedores sin director de tiempos genera silencios incómodos.',
      'La prueba de sonido debe cerrarse antes de la llegada del primer invitado.',
      'Un único cronograma firmado evita sobrecostes el mismo día de la boda.',
    ],
    sections: [
      {
        id: 'cuello-botella',
        heading: '01 / El verdadero cuello de botella no es la canción',
        paragraphs: [
          'En la mayoría de celebraciones los problemas no nacen del repertorio, sino de la falta de comunicación entre cocina, finca y equipo de sonido.',
          'Cuando un bloque se alarga veinte minutos sin previo aviso, el cambio entre cóctel y banquete pierde tensión y obliga a improvisar desmontajes delante de los invitados.',
        ],
      },
      {
        id: 'prueba-sonido',
        heading: '02 / Montaje invisible antes del primer brindis',
        paragraphs: [
          'Un directo limpio se construye una hora antes de empezar: tomas de corriente comprobadas, niveles equilibrados al espacio y cableado recogido fuera de paso.',
          'Coordinar la entrada técnica directamente con el responsable de la finca ahorra interrupciones y protege la estética del salón o jardín.',
        ],
      },
      {
        id: 'hoja-ruta',
        heading: '03 / Un solo punto de contacto real',
        paragraphs: [
          'Centralizar artistas, horarios y avisos en un mismo interlocutor reduce errores de última hora. Desde nuestra Centralita (+34 693 693 048) confirmamos cada bloque por escrito antes de la fecha.',
        ],
      },
    ],
  },
  {
    slug: 'como-calcular-un-presupuesto-de-directo-sin-sorpresas',
    date: 'Dic 2026',
    category: 'Transparencia',
    readTime: '4 min',
    title: 'Cómo calcular un presupuesto de música en directo sin letra pequeña',
    excerpt:
      'Tarifa base, desplazamiento real por kilómetros, horarios de madrugada y equipo técnico explicados en cuatro conceptos claros.',
    overview: [
      'Desglosar base, desplazamiento y suplementos elimina presupuestos inflados.',
      'Los primeros 100 km desde Hub Méntrida no añaden coste extra al solista.',
      'Conocer la señal deducible por adelantado aporta tranquilidad a ambas partes.',
    ],
    sections: [
      {
        id: 'tarifa-base',
        heading: '01 / Partir de una tarifa base clara',
        paragraphs: [
          'El primer síntoma de un presupuesto opaco es esconder el precio detrás de formularios interminables. Nuestra actuación de solista parte de 350 € con repertorio acordado y factura oficial.',
        ],
      },
      {
        id: 'logistica',
        heading: '02 / Desplazamiento medido por distancia real',
        paragraphs: [
          'Hasta 100 km desde Méntrida el traslado está incluido. A partir de ahí, se aplica una referencia pública de 0,50 €/km adicional para que sepas exactamente qué estás pagando.',
        ],
      },
      {
        id: 'nocturnidad',
        heading: '03 / Horarios y descanso del equipo',
        paragraphs: [
          'Cuando una actuación se extiende a partir de la 01:00 AM o supera los 200 km de desplazamiento, se incluye un suplemento cerrado de 80 € de pernocta y nocturnidad para asegurar seguridad en carretera.',
        ],
      },
    ],
  },
  {
    slug: 'guia-de-sonido-en-fincas-exteriores',
    date: 'Nov 2026',
    category: 'Acústica',
    readTime: '6 min',
    title: 'Guía práctica de sonido profesional en fincas y jardines exteriores',
    excerpt:
      'Al aire libre el sonido se dispersa más rápido: cómo evitar acoples, respetar el entorno y mantener claridad en discursos y música en vivo.',
    overview: [
      'Los espacios abiertos exigen cobertura repartida, no volumen extremo.',
      'Viento, distancia al escenario y limitadores determinan el equipo adecuado.',
      'La ubicación de altavoces protege las mesas más cercanas.',
    ],
    sections: [
      {
        id: 'cobertura',
        heading: '01 / Cobertura uniforme en lugar de ruido excesivo',
        paragraphs: [
          'El error más habitual en jardines es subir el volumen desde un único punto: las primeras filas quedan aturdidas y el fondo no escucha los brindis.',
          'Distribuir cajas orientadas hacia la zona útil permite disfrutar de la música en directo sin impedir la conversación en el cóctel.',
        ],
      },
      {
        id: 'energia',
        heading: '02 / Alimentación eléctrica independiente',
        paragraphs: [
          'Compartir el mismo circuito eléctrico con iluminación decorativa o catering puede generar zumbidos molestos. Reservar una línea dedicada garantiza estabilidad durante toda la velada.',
        ],
      },
    ],
  },
  {
    slug: 'como-elegir-mariachi-de-gala-en-espana',
    date: 'Nov 2026',
    category: 'Directo',
    readTime: '4 min',
    title: 'Cómo elegir un mariachi de gala para una sorpresa o celebración',
    excerpt:
      'Qué revisar antes de reservar: formato ideal según espacio, vestuario de gala, repertorio pactado y puntualidad verificada.',
    overview: [
      'El formato solista o completo depende del aforo y la acústica del lugar.',
      'El vestuario y la actitud en escena marcan la diferencia en fotos y vídeo.',
      'Un repertorio cerrado con el cliente asegura el momento exacto.',
    ],
    sections: [
      {
        id: 'formato',
        heading: '01 / Elegir el formato adecuado al espacio',
        paragraphs: [
          'Para un salón privado, un cumpleaños íntimo o una entrada sorpresa, un solista con equipo propio ofrece impacto directo sin saturar la sala. Para fincas grandes y bodas numerosas, una formación completa multiplica la presencia escénica.',
        ],
      },
      {
        id: 'repertorio',
        heading: '02 / Pactar canciones clave y momento de entrada',
        paragraphs: [
          'Definir con antelación los tres temas principales y la señal exacta de entrada transforma una actuación estándar en un recuerdo irrepetible.',
        ],
      },
    ],
  },
  {
    slug: 'contratacion-directa-para-ayuntamientos-y-empresas',
    date: 'Oct 2026',
    category: 'Institucional',
    readTime: '5 min',
    title: 'Contratación directa de espectáculos para ayuntamientos y empresas',
    excerpt:
      'Documentación clara, plazos realistas y presupuestos cerrados por escrito para programar música en directo sin fricciones administrativas.',
    overview: [
      'Factura oficial, seguro y requisitos técnicos preparados desde el primer contacto.',
      'Programación adaptada a presupuestos cerrados y fechas de temporada.',
      'Interlocución directa para validar riders y horarios de montaje.',
    ],
    sections: [
      {
        id: 'claridad-administrativa',
        heading: '01 / Preparar el expediente desde el minuto uno',
        paragraphs: [
          'Tanto en eventos corporativos como en programación municipal, la velocidad depende de entregar un presupuesto claro con conceptos desglosados, alcance técnico y datos fiscales completos.',
        ],
      },
      {
        id: 'plan-b',
        heading: '02 / Previsión ante lluvia y cambios de ubicación',
        paragraphs: [
          'Acordar con antelación una ubicación alternativa cubierta permite mantener el evento en marcha sin perder calidad de sonido ni seguridad.',
        ],
      },
    ],
  },
];

export function getLabArticleBySlug(slug: string): LabArticle | undefined {
  return SPECTOR_LAB_ARTICLES.find((a) => a.slug === slug);
}
