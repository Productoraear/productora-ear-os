export type DisciplinaArtista = 'musica' | 'payasos' | 'poetas' | 'animacion-infantil';
export const FICHA_EDWIN_AGUDELO_JERARQUICA = {
  jerarquia: ['proveedores', 'artistas', 'musica', 'mariachis'] as const,
  slug: 'edwin-agudelo', urlCanonica: '/artistas/edwin-agudelo', nombre: 'Edwin Agudelo', rol: 'Cantante y compositor en positivo',
  titular: 'Tenor con mas de 25 anos de trayectoria escenica y 400+ temas en repertorio, acompanado del mariachi, boleros y baladas en toda Espana y el extranjero. Artista FITUR.',
  formulaTrabajo: ['Mi formula de trabajo es escucharte activamente y desde la empatia y con base en mi experiencia, ayudarte a encontrar esas canciones que traigan recuerdos, emociones, sensaciones, deseos y mas cosas a vuestra historia.', 'Contacto directo conmigo para resolver dudas, inquietudes o simplemente para mantener viva la amistad.'] as const,
  garantia: 'Garantia Emocion: o solo pagas el 50 % del show.', telefono: '+34 693 693 048',
  nicho: { disciplina: 'musica' as const, subnicho: 'mariachis' as const, solistaPremiumEur: 550, minimoMusicosGrupo: 5, reglaGrupo: 'Minimo 5 musicos y la voz de Edwin Agudelo (sin grupos de 2 o 3 integrantes).' }
} as const;