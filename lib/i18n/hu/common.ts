import type en from '../en/common';

const hu: typeof en = {
  common: {
    beta: 'Béta',
  },
  audio: {
    loading: 'Hang előkészítése…',
    playing: 'Hang lejátszása…',
    noEngine: 'Nem érhető el beszédmotor vagy hang ezen az eszközön. Engedélyezd a felolvasást az eszköz vagy a böngésző beállításaiban.',
    noVoice: 'Ehhez a nyelvhez nincs telepített hang. Telepítsd az eszköz vagy a böngésző beállításaiban.',
    failed: 'Nem sikerült lejátszani a hangot. Próbáld újra, vagy ellenőrizd az eszköz vagy a böngésző beszédbeállításait.',
    webTap: 'A hanghoz koppints a 🔊 gombra.',
    webNoVoice: (lang: string): string =>
      `Ebben a böngészőben nincs ${lang === 'es' ? 'spanyol' : lang === 'hu' ? 'magyar' : lang === 'de' ? 'német' : 'angol'} hang.`,
    webNoEngine: 'Ez a böngésző nem tud felolvasni.',
  },
  onboarding: {
    welcome: 'Üdv a Kimachában! Köszönöm, hogy használod az appot, sokat jelent.',
    start: 'Kezdjük',
    learnTitle: 'Milyen nyelvet szeretnél tanulni?',
  },
  intro: {
    title: 'Így működik',
    start: 'Kezdjük',
    first: 'A nyelvtanulás hosszú, nehéz út. Lesznek nehéz napok, de mindenki meg tudja csinálni, és te is.',
    words: 'Szavak: kártyákon, minden nap egy kis adag.',
    grammar: 'Nyelvtan: rövid leckék, ahol mondatokat építesz.',
    exam: 'Aztán egy vizsga: mutasd meg, mit tudsz.',
    repetition: 'Az ismétlés a kulcs: a szó pont akkor jön vissza, amikor már majdnem elfelejted.',
    overdo:
      'Ne vidd túlzásba: ami ma új, az holnap ismétlés. Sok új szó ma = sok munka holnap, amikor talán kevesebb kedved lesz hozzá.',
    closing: 'Minden nap egy kicsit többet fogsz tudni, mint tegnap.',
  },
  onboardingTheme: {
    title: 'Válassz egy stílust',
    know: 'Tudom',
    later: 'Később 25 közül választhatsz a Beállításokban.',
    next: 'Tovább',
  },
  tabs: {
    settings: 'Beállítások',
    grammar: 'Nyelvtan',
    exam: 'Vizsga',
    stats: 'Statisztika',
    board: 'Heti rangsor',
    pcic: 'Szavak',
    practice: 'Gyakorlás',
    sentences: 'Mondatok',
    speak: 'Beszéd',
    comingSoon: 'Hamarosan',
    community: 'Közösség',
  },
  // the Community tab (components/community/NewsList.tsx); `unread` goes into the tab's accessibility label.
  community: {
    heading: 'Újdonságok',
    loading: 'Betöltés…',
    error: 'A híreket nem sikerült betölteni.',
    retry: 'Újra',
    empty: 'Itt írok majd, ha új verzió jön ki. Kérdésed van? Nyomd meg a visszajelzés gombot.',
    unread: 'új hír',
  },
  a11y: {
    beta: 'Béta: még nincs kész',
    back: 'Vissza',
    close: 'Bezárás',
    speak: 'Hang lejátszása',
    stopSpeaking: 'Hang leállítása',
    statusBarTint: 'A felső sáv színének módosítása',
    weeklyGoal: { up: 'Heti tanulási cél növelése', down: 'Heti tanulási cél csökkentése' },
    dailyNewLimit: { up: 'Napi új szavak számának növelése', down: 'Napi új szavak számának csökkentése' },
    missedWordDelay: {
      up: 'Az elrontott szó visszatérése előtti várakozás növelése',
      down: 'Az elrontott szó visszatérése előtti várakozás csökkentése',
    },
  },
  header: {
    levelProgress: (known: number, total: number) => `${known} / ${total} szó`,
  },
  notFound: {
    title: 'Ez az oldal nem létezik',
    back: 'Vissza a kezdőlapra',
  },
  // one-time thank-you popup for the testers' feedback (components/ThanksPopup.tsx); the names come from data/thanks.json.
  thanksPopup: {
    title: 'Köszönjük a visszajelzésedet!',
    update: 'Ebben a frissítésben köszönet nekik:',
    earlier: 'Köszönet mindenkinek, aki korábban visszajelzést küldött:',
    close: 'Bezárás',
  },
};

export default hu;
