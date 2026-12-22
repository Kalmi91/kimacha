import type en from '../en/common';

const es: typeof en = {
  common: {
    beta: 'Beta',
  },
  audio: {
    loading: 'Preparando audio…',
    playing: 'Reproduciendo audio…',
    noEngine: 'No hay motor de voz ni voces disponibles en este dispositivo. Activa la síntesis de voz en los ajustes del dispositivo o del navegador.',
    noVoice: 'No hay una voz instalada para este idioma. Instálala en los ajustes del dispositivo o del navegador.',
    failed: 'No se pudo reproducir el audio. Inténtalo de nuevo o revisa los ajustes de voz del dispositivo o del navegador.',
    webTap: 'Toca 🔊 para activar el sonido.',
    webNoVoice: (lang: string): string =>
      `Este navegador no tiene voz en ${lang === 'es' ? 'español' : lang === 'hu' ? 'húngaro' : lang === 'de' ? 'alemán' : 'inglés'}.`,
    webNoEngine: 'Este navegador no puede leer en voz alta.',
  },
  onboarding: {
    welcome: '¡Bienvenido a Kimacha! Gracias por usar la app, significa mucho.',
    start: 'Empezar',
    learnTitle: '¿Qué idioma quieres aprender?',
  },
  intro: {
    title: 'Así funciona',
    start: 'Empecemos',
    first: 'Aprender un idioma es un camino largo y difícil. Habrá días pesados, pero todos pueden lograrlo, y tú también.',
    words: 'Palabras: en tarjetas, un poquito cada día.',
    grammar: 'Gramática: lecciones cortas donde armas oraciones.',
    exam: 'Después, un examen: demuestras lo que sabes.',
    repetition: 'Repasar es la clave: la palabra regresa justo cuando la ibas a olvidar.',
    overdo:
      'No te pases: lo nuevo de hoy es repaso de mañana. Muchas palabras nuevas hoy = mucho trabajo mañana, cuando quizá tengas menos ganas.',
    closing: 'Cada día vas a saber un poquito más que ayer.',
  },
  onboardingTheme: {
    title: 'Elige un estilo',
    know: 'Lo sé',
    later: 'Después puedes elegir entre 25 en Ajustes.',
    next: 'Continuar',
  },
  tabs: {
    settings: 'Ajustes',
    grammar: 'Gramática',
    exam: 'Examen',
    stats: 'Estadísticas',
    board: 'Clasificación semanal',
    pcic: 'Palabras',
    practice: 'Práctica',
    sentences: 'Frases',
    speak: 'Hablar',
    comingSoon: 'Próximamente',
    community: 'Comunidad',
  },
  // the Community tab (components/community/NewsList.tsx); `unread` goes into the tab's accessibility label.
  community: {
    heading: 'Novedades',
    loading: 'Cargando…',
    error: 'No se pudieron cargar las novedades.',
    retry: 'Reintentar',
    empty: 'Aquí escribiré cuando salga una versión nueva. ¿Tienes una pregunta? Toca el botón de comentarios.',
    unread: 'hay novedades',
  },
  a11y: {
    beta: 'Beta: todavía no está terminado',
    back: 'Atrás',
    close: 'Cerrar',
    speak: 'Reproducir audio',
    stopSpeaking: 'Detener audio',
    statusBarTint: 'Cambiar el color de la franja superior',
    weeklyGoal: { up: 'Aumentar el objetivo semanal de estudio', down: 'Disminuir el objetivo semanal de estudio' },
    dailyNewLimit: { up: 'Aumentar palabras nuevas al día', down: 'Disminuir palabras nuevas al día' },
    missedWordDelay: {
      up: 'Aumentar la espera antes de que vuelva una palabra fallada',
      down: 'Disminuir la espera antes de que vuelva una palabra fallada',
    },
  },
  header: {
    levelProgress: (known: number, total: number) => `${known} / ${total} palabras`,
  },
  notFound: {
    title: 'Esta página no existe',
    back: 'Volver al inicio',
  },
  // one-time thank-you popup for the testers' feedback (components/ThanksPopup.tsx); the names come from data/thanks.json.
  thanksPopup: {
    title: '¡Gracias por tus comentarios!',
    update: 'En esta actualización, gracias a:',
    earlier: 'Gracias a todos los que enviaron comentarios antes:',
    close: 'Cerrar',
  },
};

export default es;
