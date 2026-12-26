export default {
  common: {
    beta: 'Beta',
  },
  // the message with the cat in a helmet (components/TroubleCat.tsx)
  trouble: {
    title: 'There is a problem right now.',
    cat: 'The cat is already working on it.',
    retry: 'Try again',
    notSaved: 'The result could not be saved.',
  },
  // the sideload app that updates itself (components/SelfUpdateSheet.tsx, SelfUpdateRow.tsx)
  selfUpdate: {
    readyTitle: 'The new version is here',
    readyText: 'It is downloaded. It starts the next time you open the app, or right now.',
    restart: 'Restart',
    later: 'Later',
    apkTitle: (version: string) => `Kimacha ${version} is out`,
    apkText: (mb: number) => `A bigger update (${mb} MB). The app closes at the end; just open it again.`,
    install: 'Download and install',
    permissionTitle: 'One permission is needed',
    permissionText: "Allow Kimacha to install apps in your phone's settings, then come back. You only do this once.",
    openSettings: 'Open settings',
    downloading: 'Downloading the new version',
    installing: 'Installing',
    installingText: 'The app closes in a moment. Open it again when it is done.',
    noSpace: (mb: number) => `Not enough free space: about ${mb} MB is needed.`,
    failed: 'The update did not arrive. What is downloaded already is kept.',
    row: 'Look for an update',
    checking: 'Looking…',
    latest: 'This is the newest version.',
    ready: 'Downloaded: tap to restart',
    newApk: (version: string) => `Kimacha ${version} is out: tap to install`,
    offline: 'Could not look for an update. Check your connection.',
  },
  audio: {
    loading: 'Preparing audio…',
    playing: 'Playing audio…',
    noEngine: 'No speech engine or voices are available on this device. Enable text-to-speech in your device or browser settings.',
    noVoice: 'No voice for this language is installed. Install it in your device or browser settings.',
    failed: 'Audio could not play. Try again or check your device or browser speech settings.',
    // Row 768: the one line a web card shows when its read-aloud cannot be heard (components/learn/WebSoundHint.tsx).
    webTap: 'Tap 🔊 to turn on sound.',
    webNoVoice: (lang: string): string =>
      `This browser has no ${lang === 'es' ? 'Spanish' : lang === 'hu' ? 'Hungarian' : lang === 'de' ? 'German' : 'English'} voice.`,
    webNoEngine: 'This browser cannot read aloud.',
  },
  onboarding: {
    welcome: 'Welcome to Kimacha! Thank you for using the app, it means a lot.',
    // Kimacha Play: single en-es pair, no more language
    // picker here, just a way to start the course.
    start: 'Get started',
    // English is also the fallback when the reader's language is not known yet, so this one speaks Spanish too.
    speakTitle: 'Which language do you speak? / ¿Qué idioma hablas?',
    learnTitle: 'Which language do you want to learn?',
  },
  // the intro step after the welcome, and the theme step after it.
  intro: {
    title: 'How it works',
    start: "Let's start",
    first: 'Learning a language is a long, hard road. There will be tough days, but everyone can do it, and so can you.',
    words: 'Words: on cards, a small batch every day.',
    grammar: 'Grammar: short lessons where you build sentences.',
    exam: 'Then an exam: show what you know.',
    repetition: "Repetition is the key: a word comes back right when you're about to forget it.",
    overdo:
      "Don't overdo it: what's new today is a review tomorrow. Lots of new words today = lots of work tomorrow, when you might feel less like it.",
    closing: "Every day you'll know a little more than yesterday.",
  },
  onboardingTheme: {
    title: 'Pick a look',
    know: 'I know',
    later: (n: number) => `${n} more looks are in Settings.`,
    next: 'Continue',
  },
  tabs: {
    settings: 'Settings',
    grammar: 'Grammar',
    exam: 'Exam',
    stats: 'Stats',
    board: 'Weekly leaderboard',
    pcic: 'Words',
    // the two beta tabs (Settings -> Beta) and the line on their placeholder screens.
    practice: 'Practice',
    sentences: 'Sentences',
    speak: 'Speak',
    comingSoon: 'Coming soon',
    community: 'Community',
  },
  // the Community tab (components/community/CommunityScreen.tsx); `unread` goes into the tab's accessibility label.
  community: {
    heading: "What's new",
    loading: 'Loading…',
    error: 'The news could not be loaded.',
    retry: 'Try again',
    empty: "I'll write here when a new version comes out. Have a question? Press the feedback button.",
    unread: 'unread news',
    forum: 'Forum',
    forumError: 'The forum could not be loaded.',
    forumEmpty: 'No topics yet. Start the first one.',
    newTopic: 'New topic',
    topicTitle: 'Title',
    titleHint: 'The title needs at least 3 characters.',
    topicText: 'What is it about?',
    replyText: 'Your reply',
    send: 'Send',
    more: 'More',
    back: 'Back',
    report: 'Report',
    reportAsk: 'Report this message?',
    reported: 'Reported, thank you.',
    remove: 'Delete',
    removeAsk: 'Delete this message? It cannot be undone.',
    cancel: 'Cancel',
    guest: 'Anyone can read the forum. Sign in to write.',
    signIn: 'Sign in',
    care: 'Be kind, and do not write personal data here. Anyone can read it.',
    nickIntro: 'Choose a nickname. Everyone sees it. Your account name is not shown, because you sign in with it. You cannot change the nickname later.',
    nickField: 'Nickname',
    nickSave: 'Save nickname',
    nickRule: '2 to 24 characters: Latin letters, digits 0-9, space, dot, underscore, hyphen.',
    errorNickTaken: 'This nickname is taken.',
    errorOwnName: 'This is your account name. Choose another one, others must not see it.',
    errorHasNick: 'You already have a nickname.',
    banned: 'You cannot write in the forum.',
    errorNetwork: 'No connection. Your text is still here.',
    expired: 'Your sign-in has expired. Sign in again.',
    errorGone: 'This has been deleted.',
    errorHasReplies: 'Others have already replied, so this topic cannot be deleted.',
    errorBadText: 'This text cannot be sent. Check its length.',
    errorServer: 'Something went wrong. Try again.',
    replies: (n: number) => (n === 1 ? '1 reply' : `${n} replies`),
    errorLimit: (hours: number) => `You have reached the daily limit. You can try again in ${hours} h.`,
  },
  // accessibility labels (screen readers) of the controls that show only an icon or a symbol.
  a11y: {
    beta: 'Beta: not finished yet',
    back: 'Back',
    close: 'Close',
    speak: 'Play audio',
    stopSpeaking: 'Stop audio',
    statusBarTint: 'Change the color of the top strip',
    // the −/+ of the Settings steppers, one full phrase each (a template over the row label reads badly)
    weeklyGoal: { up: 'Increase weekly study goal', down: 'Decrease weekly study goal' },
    dailyNewLimit: { up: 'Increase new words a day', down: 'Decrease new words a day' },
    missedWordDelay: {
      up: 'Increase the wait before a missed word comes back',
      down: 'Decrease the wait before a missed word comes back',
    },
  },
  // the small tag on top of every card.
  // Play cut: the Learn tab's header (three numbers +
  // focus session) is gone; levelProgress stays, Stats still uses it.
  // Play cut: close had no caller left either, removed.
  header: {
    levelProgress: (known: number, total: number) => `${known} / ${total} words`,
  },
  // the router's 404 screen (app/+not-found.tsx).
  notFound: {
    title: 'This page does not exist',
    back: 'Back to start',
  },
  // one-time thank-you popup for the testers' feedback (components/ThanksPopup.tsx); the names come from data/thanks.json.
  thanksPopup: {
    title: 'Thank you for your feedback!',
    update: 'In this update, thanks to:',
    earlier: 'Thanks to everyone who sent feedback before:',
    close: 'Close',
  },
  // the one-time sheet about the four new looks (components/LooksSheet.tsx); thanks and vote also end the theme picker.
  looksNews: {
    title: 'Four new looks',
    body: (night: string, line: string, sweet: string, radio: string) =>
      `${night}, ${line}, ${sweet} and ${radio} are here. Your look did not change, you can switch in Settings.`,
    thanks: 'Thank you to everyone who told us in the vote which looks they like.',
    see: 'See the looks',
    tell: 'Tell your opinion too',
    close: 'Close',
    vote: 'Vote on the looks',
  },
};
