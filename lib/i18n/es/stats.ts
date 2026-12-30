import type en from '../en/stats';

const es: typeof en = {
  // Kimacha Play: single en-es pair. This is no longer a
  // full UI translation, the hu/es/de translation files were cut. This file
  // survives only because the product wants the usage toasts (per-minute
  // pill, milestones, daily greeting, midnight rollover) to speak the
  // language being LEARNED, which for Kimacha Play is always Spanish.
  // `lib/i18n/index.ts`'s `stringsFor()` reads this `usage` object. Content
  // kept 1:1 with the pre-cut Spanish strings, nothing paraphrased.
  usage: {
    plusOneMinute: '+1 min',
    // over a progress bar (components/BarNote.tsx), in the UI language
    barMinutes: '🎉 ¡{min} minutos hoy!',
    barSession: '🎉 ¡{min} min seguidos!',
    barMinutesShort: '🎉 {min} min',
    barGoal: (goal: number) => `🎯 Objetivo: ${goal} XP`,
    barGoalShort: (goal: number) => `🎯 ${goal} XP`,
    milestoneSession: '🔥 ¡Guau, {min} minutos seguidos!',
    milestoneDaily: '🎉 ¡{min} minutos hoy, lo estás haciendo genial!',
    // past the first hour, every quarter of an hour, random line.
    milestoneLong: [
      '🔥 ¡{hours} horas hoy! Esto ya no es estudiar, es entrenar.',
      '💪 {min} minutos de botín. El idioma ya no puede escaparse.',
      '🚀 Otro cuarto de hora, otro tramo ganado: {min} minutos sin parar.',
      '🧠 {min} minutos en un día. Tu cerebro está cableando algo nuevo.',
      '⚡ ¡{hours} horas! A este ritmo son semanas, no años.',
      '🏔️ {min} minutos y sigues subiendo. Ahí está la diferencia.',
      '🌊 {min} minutos seguidos. Hoy las palabras vienen solas.',
      '🎯 {hours} horas en la sesión de hoy. El que mete tanto, saca tanto.',
    ],
    dailyGreeting: '👋 ¡Hola! ¡Empecemos el estudio de hoy!',
    dailyGoalReached: (goal: number) => `¡Objetivo diario cumplido! ${goal} XP`,
    // midnight rollover, the finished day's stats plus a celebration.
    // Picked at random, so the lines come back around over time.
    dayRollover: [
      '🌙 ¡Medianoche! Ayer: {words} palabras, {min} minutos. Quien estudia a medianoche no lo hace por casualidad.',
      '✨ Día cerrado con {words} palabras y {min} minutos. La ciudad duerme y tú sueñas en español.',
      '🕛 ¡El reloj ha girado! {min} minutos, {words} palabras, un día entero de trabajo. Precioso.',
      '🚀 Empieza un día nuevo, el anterior cerró con {words} palabras y {min} minutos. Eso es costumbre, no suerte.',
      '🏆 {min} minutos, {words} palabras, y sigues aquí a medianoche. Eso es constancia.',
      '🌟 Ayer está hecho: {words} palabras, {min} minutos. Cada palabra es un ladrillo, y volviste a construir.',
    ],
  },
  stats: {
    streakNote: (n: number) => `¡${n} días seguidos!`,
    minutes: (n: number) => `${n} min`,
    last7Days: 'Últimos 7 días',
    notDone: 'sin hacer',
    otherMinutes: 'Otros',
    weeklyGoal: 'Objetivo semanal',
    goalProgress: (done: string, goal: string) => `${done} / ${goal} horas`,
    goalBehind: (left: string) => `⚠️ Te faltan ${left} horas para tu objetivo`,
    goalReached: '🏆 ¡Objetivo semanal cumplido!',
    noData: '¡Todavía no hay actividad, ve a aprender algo!',
  },
  board: {
    title: 'Ranking semanal',
    showAll: 'Toda la clasificación',
    showLess: 'Ver menos',
    rankLine: (rank: number, xp: number) => `Lugar ${rank} · ${xp} XP`,
    joinPrompt: 'Escribe un nombre y descubre en qué lugar estás frente a los demás estudiantes.',
    joinWarning: 'Los demás estudiantes pueden ver tu nombre, tus XP de la semana y tu tiempo de estudio. El desarrollador también ve cuántos minutos pasas en cada parte de la app.',
    sectionsAsk: 'Nuevo: si lo permites, el desarrollador también ve cuántos minutos pasas en cada parte de la app. Los demás estudiantes no lo ven. ¿Puede enviarlo la app?',
    sectionsYes: 'Sí',
    sectionsNo: 'No',
    namePlaceholder: 'Apodo',
    join: 'Unirme',
    nameTaken: 'Ese nombre ya está en uso, elige otro.',
    badName: 'Escribe un nombre (2-24 caracteres).',
    tooManyJoins: 'Hoy se unieron demasiadas personas desde esta red. Inténtalo de nuevo mañana.',
    offline: 'El ranking no está disponible por ahora.',
    loading: 'Cargando...',
    empty: 'Nadie ha ganado XP esta semana todavía.',
    xp: (xp: number) => `${xp} XP`,
    leave: 'Salir del ranking',
    leaveConfirm: 'Seguro que quieres salir? Tu nombre y tus XP de la semana se borrarán del ranking.',
    leaveYes: 'Salir',
    chipLeft: (n: number) => `${n === 1 ? 'Falta 1 día' : `Faltan ${n} días`} · se reinicia el lunes`,
    place: 'Puesto',
    weekXp: 'XP semanal',
    remaining: (n: number) => (n === 1 ? 'Falta' : 'Faltan'),
    daysCount: (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`,
    resetsShort: 'se reinicia el lunes',
    todayXp: (xp: number) => `hoy ${xp} XP`,
    yourWeek: 'Tu semana',
    lastWeek: (xp: number) => `la semana pasada ${xp} XP`,
    goalLine: (goal: number) => `meta ${goal}`,
    toPass: 'Para rebasar',
    lead: 'Tu ventaja',
    toGoal: 'Para la meta',
    goalDone: 'lista',
    bestDay: 'Mejor día',
    average: 'Promedio diario',
    atTop: 'vas primero',
    none: 'nadie',
    needToPass: (n: number) => `${n} XP para rebasar`,
    leading: (n: number) => `Vas ganando por ${n} XP`,
    alone: 'Esta semana vas solo por ahora',
    learn: 'Aprender',
    // The XP / time switch of the leaderboard and the time ranking's own wording (the minutes themselves are written by formatMinutes).
    metricLabel: 'Clasificar por',
    metricXp: 'XP',
    metricTime: 'Tiempo',
    rankLineTime: (rank: number, time: string) => `Lugar ${rank} · ${time}`,
    emptyTime: 'Nadie ha estudiado esta semana todavía.',
    weekTime: 'Tiempo semanal',
    todayTime: (time: string) => `hoy ${time}`,
    lastWeekTime: (time: string) => `la semana pasada ${time}`,
    needToPassTime: (time: string) => `${time} para rebasar`,
    leadingTime: (time: string) => `Vas ganando por ${time}`,
    you: '(tú)',
    days: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
  },
};

export default es;
