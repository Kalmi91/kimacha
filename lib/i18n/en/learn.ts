export default {
  // Play cut: the flashcard-review keys (word/sentence prompts,
  // typing, skip, borrowed-from-topic, new/review tags, spelling-tap hint)
  // are gone with the Learn tab; correct/wrong/check still label the
  // PCIC screen's feedback.
  card: {
    check: 'Check',
    correct: 'Correct',
    wrong: 'Not quite',
    next: 'Next',
    typeSentence: 'Type the sentence',
    // Hungarian sentences: another correct word order was accepted / the same words in an unlisted order were not.
    altOrderNote: (usual: string) => `Correct, but this word order is less common. More usual: ${usual}`,
    sameWordsHint: 'If you think this word order is correct too, report it with the 💬 button.',
    // the grey placeholder of the answer input field, with the name of the target language.
    typeIn: (lang: string): string => (lang === 'es' ? 'Type in Spanish' : lang === 'hu' ? 'Type in Hungarian' : lang === 'de' ? 'Type in German' : 'Type in English'),
  },
  // Play cut: the Game/Talk tabs were removed, this
  // namespace keeps only the feedback and mark-item labels of components/grammar/GrammarDrill.tsx
  // (the hub/confusables/myth/… keys went).
  games: {
    understood: 'Got it',
    correctFeedback: 'Correct',
    wrongFeedback: 'Not quite',
    grammarChoice: {
      progress: (current: number, total: number) => `${current} / ${total}`,
      markPrompt: (wordClass: string) => `Tap the ${wordClass} in the sentence.`,
      wordClass: {
        noun: 'NOUN',
        verb: 'VERB',
        adjective: 'ADJECTIVE',
        adverb: 'ADVERB',
        article: 'ARTICLE',
        pronoun: 'PRONOUN',
        preposition: 'PREPOSITION',
      } as Record<string, string>,
      markWrong: 'Not this one. Look for the word that plays that role.',
      // the question line of the `why` drill, if the item has a `target` field
      // (the highlighted word/structure the question is about).
      whyQuestion: (target: string) => `Why «${target}»?`,
    },
  },
  // the mistakes report and practice deck.
  mistakes: {
    entry: (n: number) => `📕 My mistakes (${n})`,
    title: 'My mistakes',
    practice: (n: number) => `Practice my mistakes (${n} due)`,
    empty: 'No mistakes loaded yet.',
    wrongWordsTitle: 'Words you got wrong',
    reviewAgainTitle: 'Review again',
    noLesson: 'No lesson in the app, the deck drills it',
    doubtfulTitle: 'Not in the deck (correction uncertain)',
    youSaid: 'You said:',
    chipSentence: 'Sentence',
    chipWord: 'Word',
    chipGrammar: 'Grammar',
    allDone: 'All done for now',
    total: (n: number) => (n === 1 ? '1 card in total' : `${n} cards in total`),
    liveTitle: 'Words you keep missing',
    liveMore: (n: number) => `+${n} more`,
    clear: 'Empty the list',
    clearTitle: 'Empty My mistakes',
    clearConfirm: (n: number) =>
      n === 1
        ? 'This deletes the 1 card from My mistakes, the missed word too. It cannot be undone.'
        : `This deletes all ${n} cards from My mistakes, the missed words too. It cannot be undone.`,
    clearYes: 'Empty',
  },
  // the Stats tab's level card (lib/progressLevel.ts): A1-C1, 80% of the words + every grammar topic.
  levelCard: {
    title: 'Your level',
    level: (level: string) => `Level ${level}`,
    heading: (level: string) => `Heading for ${level}`,
    top: 'You have cleared the top level.',
    goal: (level: string) => `To clear ${level}`,
    rule: (pct: number) => `${pct}% of the level's words learned and every grammar topic done.`,
    words: (known: number, needed: number, total: number, pct: number) => `Words learned: ${known} / ${needed} (${pct}% of ${total})`,
    grammar: (done: number, total: number) => `Grammar topics done: ${done} / ${total}`,
  },
  // the row under a level with no words yet (the es→en A1 until the English word list is ready):
  // the onboarding level step and the level picker sheet.
  wordList: {
    empty: 'No words here yet',
  },
  // the PCIC tab (English -> Spanish typing, Anki buttons).
  pcic: {
    fatigueOffer: {
      repeatMisses: 'The same cards keep tripping you up.',
      slowdown: 'Your answers are getting slower.',
      question: 'Want to take it easier with words you know well?',
      yes: 'Yes, take it easier',
      no: 'No, keep going',
    },
    retype: {
      button: 'Type it again',
      placeholder: 'Type the word',
      check: 'Check',
      right: 'Correct',
      wrong: 'Not quite, try again',
      again: 'Retype',
    },
    tired: "I'm tired",
    parkedNote: (n: number) => `${n} ${n === 1 ? 'card will' : 'cards will'} return tomorrow.`,
    spainLabel: 'Spain',
    // the four separate labels of the BadgeRow chip line.
    badgeTotal: (n: number) => `${n} words`,
    badgeDue: (n: number) => `due ${n}`,
    badgeNew: (n: number) => `new ${n}`,
    badgeDone: (n: number) => `done ${n}`,
    // today's XP chip: "XP 20/50", and "XP 63 ✓" once the daily goal is reached.
    badgeXp: (xp: number, goal: number) => (xp >= goal ? `XP ${xp} ✓` : `XP ${xp}/${goal}`),
    badgeXpA11y: (xp: number, goal: number) => `XP today: ${xp} of ${goal}`,
    badgeXpEarned: (xp: number) => `+${xp} XP`,
    // today's introduction split into words/sentences +
    // today's full allowance (daily limit + the "+10" bonus), e.g. "today: 6 words · 4 sentences / 10".
    badgeIntroducedToday: (words: number, sentences: number, budget: number) =>
      `today: ${words} word${words === 1 ? '' : 's'} · ${sentences} sentence${sentences === 1 ? '' : 's'} / ${budget}`,
    // T1 only shows again/good (index.tsx GRADES), but `s.pcic[g]` indexes by
    // the full Sm2Grade type, so hard/easy stay for TS even though unreachable.
    again: "Didn't know",
    hard: 'Hard',
    good: 'Knew it',
    easy: 'Easy',
    doneTitle: 'Done for today',
    resetConfirmTitle: 'Reset progress',
    resetConfirmYes: 'Reset',
    // the Settings row, with the name of the level being reset.
    resetRow: (level: string) => `🗑️ Reset progress (${level})`,
    resetConfirmLevel: (level: string) => `This clears all progress on the ${level} deck. Are you sure?`,
    undo: 'Undo',
    dontLearn: "Don't learn this",
    learningStep: (step: number, total: number) => `step ${step}/${total}`,
    newBadge: 'new',
    moreNew: (n: number) => `+${n} new words`,
    moreNewShort: (n: number) => `+${n}`,
    moreNewHint: 'More new words today?',
    // A Hungarian card says one of the " / " answers is enough, and which verb form it asks for.
    huOneAnswerEnough: 'Several answers are right, one is enough.',
    huVerbDictForm: 'Type the dictionary form: he/she, present (olvas, not olvasni).',
    wordOnlyHint: 'Only the word is asked, not the whole sentence.',
    // FB542: asked when today's new words are done but reviews are left.
    moreNewAsk: "Today's new words are done, but reviews are left. Do you want more new words?",
    moreNewNo: 'No, only reviews',
    tileAnswered: 'Answered',
    tileNew: 'New',
    tileAgain: 'Again',
    introduced: (n: number, total: number) => `${n} / ${total} words introduced`,
    // commit: the interval preview of the button row (previously hard-coded
    // in Hungarian in sm2Preview of lib/sm2.ts, for every language).
    intervalToday: '<1 day',
    intervalDays: (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`,
    // Level picker + Next.
    chooseLevel: 'Choose level',
    next: (label: string) => `Next → ${label}`,
    accentForgiven: 'Missing accent, counted as correct',
    // label of the "also: b · c" line after Check (slash answer).
    alsoLabel: 'also',
    // accessibility label of the (i) explanation button.
    noteLabel: 'More info',
    // the source line of the card's image (Wikimedia Commons).
    photoCredit: (author: string, license: string, cropped: boolean) => `Photo: ${author}, ${license}, Wikimedia Commons${cropped ? ' (cropped)' : ''}`,
    photoCreditHint: 'Opens the photo page on Wikimedia Commons',
    // the tappable row under an (i) note that opens the grammar lesson it refers to.
    noteLessonLink: (title: string) => `Open the lesson: ${title}`,
    // labels and rows of the level-picker sheet (previously hard-coded in English
    // in LEVEL_LABELS of data/pcic.ts and in components/LevelRow.tsx).
    levelBeginner: 'Beginner',
    levelElementary: 'Elementary',
    levelIntermediate: 'Intermediate',
    levelUpperIntermediate: 'Upper intermediate',
    levelAdvanced: 'Advanced',
    levelNotStarted: 'not started',
    levelRowIntroduced: (n: number, total: number) => `${n} / ${total} introduced`,
  },
  // the Practice tab (beta): a short text of words that are due, questions about it, then the same words in sentences.
  practiceTab: {
    emptyTitle: 'Learn a few more words, then there will be something to read here',
    readAloud: 'Read aloud',
    progress: (n: number, total: number) => `${n}/${total}`,
    progressLabel: (n: number, total: number) => `Question ${n} of ${total}`,
    questionMeaning: (word: string) => `What does “${word}” mean in the text?`,
    questionTrueFalse: 'True or false, based on the text:',
    optionTrue: 'True',
    optionFalse: 'False',
    rightMeaning: (word: string, meaning: string) => `“${word}” means ${meaning}`,
    inText: 'This sentence is in the text.',
    notInText: 'This sentence is not in the text.',
    questionsDone: 'Questions done',
    practiceSentences: 'Practice these words in sentences',
    newReading: 'New reading',
    // the mode chips on top of the tab (components/practice/modes.ts): Reading plus every game that is switched on.
    modesLabel: 'Practice mode',
    modeReading: 'Reading',
    modeDictation: 'Dictation',
    modeScramble: 'Scramble',
    modeMatch: 'Match',
    modeOpposites: 'Opposites',
    modeSituations: 'Situations',
    modeSmallTalk: 'Small talk',
    // shared by the games (lib/practice/useGameRound.ts, components/practice/GameFrame.tsx)
    game: {
      emptyTitle: 'Learn a few more words, then there will be something to practice here',
      progressLabel: (n: number, total: number) => `Word ${n} of ${total}`,
      roundDone: 'Round done',
      score: (n: number, total: number) => `${n} of ${total} right first time`,
      newRound: 'New round',
    },
    match: {
      boardLabel: (n: number, total: number) => `Table ${n} of ${total}`,
      timeLeft: (sec: number) => `${sec} s left`,
      timeUp: 'Time is up',
      allFound: 'All pairs found',
      result: (found: number, total: number, sec: number) => `${found} of ${total} pairs, ${sec} s`,
      best: (sec: number) => `Best time: ${sec} s`,
    },
    opposites: {
      prompt: 'What is the opposite?',
      empty: 'Learn more words to unlock opposites',
      answer: (word: string) => `The opposite: ${word}`,
      listen: 'Listen',
    },
    scramble: {
      emptySlot: 'Empty place',
      mistakes: (n: number) => `Mistakes: ${n}`,
      skip: 'Skip',
      solution: 'Solution',
      noHalf: (n: number) => (n === 1 ? '1 mistake, no half this time' : `${n} mistakes, no half this time`),
      listen: 'Listen',
    },
    dictation: {
      listen: 'Listen',
      listenAgain: 'Listen again',
      means: (meaning: string) => `Means: ${meaning}`,
    },
    // the Situations mode (components/practice/SituationGame.tsx)
    situations: {
      empty: 'There is no situation for this language yet',
      stepWords: 'New words',
      stepPatterns: 'Structures',
      stepFill: 'Fill in the gaps',
      stepBuild: 'Build the sentence',
      stepSay: 'Say it',
      stepQuestions: 'Answer the questions',
      stepLabel: (step: string, n: number, total: number) => `${step}: ${n} of ${total}`,
      speakerOther: 'Aunt',
      speakerMe: 'You',
      fillHint: 'Tap the word that fits the first gap',
      wordsHint: 'Listen to the word and its meaning, then tap Next.',
      patternsHint: 'Read the pattern and listen to the example. Nothing to answer here: tap Next.',
      listen: 'Listen',
      sayIt: 'Say it',
      listening: 'Listening… tap to stop',
      typeInstead: 'Type it instead',
      micOff: 'The microphone is not available. Type it instead.',
      micMiss: 'Nothing heard. Tap the mic again, or type it.',
      micRetry: 'The microphone did not work this time. Tap it again, or type it.',
      heard: (text: string) => `I heard: “${text}”`,
      model: (answer: string) => `A good answer: ${answer}`,
      answerHint: (lang: string): string => (lang === 'de' ? 'Answer in German' : 'Answer in Spanish'),
      done: 'Situation done',
      partScore: (part: string, n: number, total: number) => `${part}: ${n} / ${total}`,
      again: 'Again',
    },
    // the Small talk mode (components/practice/SmallTalkGame.tsx)
    smalltalk: {
      empty: 'Small talk is only in Spanish for now',
      stepBuild: 'Build the sentence',
      stepAsks: 'The app asks',
      stepSwap: 'You ask',
      stepLabel: (step: string, n: number, total: number) => `${step}: ${n} of ${total}`,
      answerIt: 'Answer it',
      askIt: 'Ask it in Spanish',
      answered: 'The app answered',
      tilesHint: 'Tap the words in order. Tap a placed word to take it back.',
      rightAnswers: 'Right answers',
      rightQuestion: 'The right question',
      matched: 'Your answer matched',
      listen: 'Listen',
      sayIt: 'Say it',
      listening: 'Listening… tap to stop',
      typeInstead: 'Type it instead',
      micOff: 'The microphone is not available. Type it instead.',
      micMiss: 'Nothing heard. Tap the mic again, or type it.',
      micRetry: 'The microphone did not work this time. Tap it again, or type it.',
      heard: (text: string) => `I heard: “${text}”`,
      answerHint: 'Answer in Spanish',
      done: 'Small talk done',
      partScore: (part: string, n: number, total: number) => `${part}: ${n} / ${total}`,
      again: 'Again',
    },
  },
  // Speak tab (beta speechTab, PLAN-beszed): a story the learner talks into (components/speech/).
  speechTab: {
    levelPickerLabel: 'Story level',
    levelOptionA11y: (level: string) => `Level ${level}`,
    emptyLevel: 'No stories at this level yet.',
    emptyLanguage: 'Stories for this language are coming.',
    scoreChip: (best: number, total: number) => `${best}/${total}`,
    finishedA11y: (best: number, total: number) => `Finished, ${best} of ${total} right the first time`,
    continueStory: 'Continue',
    newWords: 'New words in this story',
    listen: 'Listen',
    howAnswer: 'How do you answer?',
    byVoice: '🎤 By voice',
    byTyping: '⌨ By typing',
    noMic: 'Voice answers are not available on this device. You type your answers.',
    start: 'Start',
    getReady: 'Get ready',
    ask: (name: string) => `Answer ${name}.`,
    canSay: 'You can say',
    prepAsks: (name: string) => `${name} asks`,
    recallWho: 'Question',
    canAsk: 'You can also ask',
    leadsFrom: (say: string) => `Comes after: “${say}”`,
    progressLabel: (n: number, total: number) => `Answer ${n} of ${total}`,
    showTranslation: 'Show the translation',
    you: 'You',
    youModel: 'You (model)',
    yourTurn: 'Your turn',
    heard: (text: string) => `I heard: “${text}”`,
    wrote: (text: string) => `You wrote: “${text}”`,
    missingWord: 'The red word was missing. Try again.',
    pressToSpeak: 'Press and speak',
    listening: 'Listening…',
    help: '💡 Help',
    typeInstead: 'Type instead',
    sayInstead: 'Say it instead',
    micOff: 'The microphone is not available. Type your answer instead.',
    micMiss: 'Nothing heard. Press the mic again, or type your answer.',
    micRetry: 'The microphone did not work this time. Press it again, or type your answer.',
    done: 'Done',
    rightFirstTime: 'answers right the first time',
    again: 'Again',
    backToStories: 'Back to the stories',
    greetTitle: 'Greetings: listening',
    greetTeaser: "Two friends talk about how people say 'how are you?' across the Spanish-speaking world",
    greetTeaserEn: "Two friends talk about how people say 'how are you?' across the English-speaking world, from Ireland to meeting the King",
    taxiTitle: 'In the taxi: listening',
    taxiTeaser: 'Sofía arrives in Mexico City and chats with her taxi driver, don José. Listen, then answer the questions.',
    loTitle: 'The neuter lo: listening',
    loTeaser: 'Marta tells Diego about her weekend in Oaxaca, then they look at all the ways they used «lo». Listen, then answer the questions.',
    gustarTitle: 'Gustar and friends: listening',
    gustarTeaser: 'Marta and Diego help Sam, an American learner, say what he likes at a taquería: gusta or gustan, le or les, a mí también. Listen, then answer the questions.',
    tacoTitle: 'At the taquería: listening',
    tacoTeaser: 'Lupita orders tacos from Juan at a street stand in Mexico City: for here or to go, con todo, which salsa, how much. Listen, then answer the questions.',
    historia1Title: 'Mexico City history 1: Tenochtitlan and the Spaniards',
    historia1Teaser: 'At the Templo Mayor, María tells José how the Mexica built a city on a lake, how Cortés arrived in 1519 and why so few Spaniards could win. Listen, then answer the questions.',
    historia2Title: 'Mexican history 2: Independence',
    historia2Teaser: 'While they get the 15 September party ready, María, a history teacher, tells her neighbor Juan why Mexico became independent. Listen, then answer the questions.',
    historia3Title: 'Mexican history 3: the Revolution in a taxi',
    historia3Teaser: 'On a long taxi ride, María explains the Mexican Revolution to José, the driver, who would rather put on some cumbia. Listen, then answer the questions.',
    historia4Title: 'Mexican history 4: why the Spaniards came',
    historia4Teaser: 'On the radio show Historia en la Radio, María explains why the Spaniards sailed west and what they found, and Antonio cannot get her to stop. Listen, then answer the questions.',
    historia5Title: 'Mexican history 5: Spain, Portugal and the treaties',
    historia5Teaser: 'Back on Historia en la Radio, Antonio makes María promise one-sentence answers about how Spain and Portugal divided the world. She does not keep her promise. Listen, then answer the questions.',
    quizTitle: 'Questions',
    quizInstruction: 'The answers are in the recording. Mark them all, then press Check.',
    quizResult: (right: number, total: number) => `${right} / ${total} correct`,
    quizXp: (xp: number) => `+${xp} XP`,
    quizCheck: 'Check',
    quizMarked: (marked: number, total: number) => `${marked} / ${total} marked`,
    listenDoneA11y: 'Task finished',
    listenBack: 'Back',
    play: 'Play',
    pause: 'Pause',
    replay: 'Replay',
    seekA11y: 'Position in the recording',
    speedA11y: (rate: string) => `Speed ${rate}`,
    matchTitle: 'Match',
    matchInstruction: "Match each place with how people there say 'how are you?'",
    matchInstructionEn: "Match each place or situation with its greeting",
    matchResult: (mistakes: number) => `All matched! Mistakes: ${mistakes}`,
    tryAgain: 'Try again',
  },
  // Sentences tab (beta): header progress (steps: every part, listening, build and typing step of the round's sentences), the step labels, empty and round-done states.
  sentenceTab: {
    progress: (done: number, total: number) => `${done} / ${total}`,
    progressA11y: (done: number, total: number) => `Steps done: ${done} of ${total}`,
    // Step label: the sentence and the step ("Sentence 2 of 5 · Build the whole sentence").
    sentenceOf: (n: number, total: number) => `Sentence ${n} of ${total}`,
    stepChunk: (part: number, parts: number) => `Build the short sentence ${part} of ${parts}`,
    // The rung of the ladder (lib/sentenceLadder.ts) the sentence is on this round: "Step 2 of 3".
    stepRung: (n: number, total: number) => `Step ${n} of ${total}`,
    stepBuildWhole: 'Build the whole sentence',
    stepTypeWhole: 'Type the whole sentence',
    // Listen-and-type step (rung 2 of the sentence ladder): the sentence is heard, not shown, until it is checked.
    stepListenType: 'Listen and type what you hear',
    listenTypeHint: 'Listen, then type the sentence',
    listenPlay: 'Play the sentence',
    // Mistake build (beta sentenceMistakes): a sentence from the learner's own "My mistakes" list.
    fromMistakes: 'From your mistakes',
    // Tap-a-word hint (beta sentenceHint): a tapped English word shows its Spanish form; that word earns no credit this round.
    hintUsed: 'hint used',
    hintA11y: 'Show the Spanish word',
    empty: 'Nothing to practise right now. Learn more words to unlock new sentences',
    roundDone: (n: number) => (n === 1 ? 'Round done: 1 sentence' : `Round done: ${n} sentences`),
    learnedNow: (n: number) => (n === 1 ? '1 sentence learned' : `${n} sentences learned`),
    more: 'More sentences',
    // Level picker on top (lib/sentenceLevel.ts): all levels, or only the sentences of one level.
    levelPickerLabel: 'Sentence level',
    levelAll: 'All',
    levelAllA11y: 'All levels',
    levelOptionA11y: (level: string) => `Level ${level}`,
    emptyLevel: 'Nothing to practise at this level right now. Pick another level',
    // New words (lib/sentenceNewWord.ts, FB564): with nothing to practise the tab brings new words, up to the daily budget.
    newWordTag: 'New word',
    newWordOf: (n: number, total: number) => `New word ${n} of ${total}`,
    newWordsNow: (n: number) => (n === 1 ? '1 new word' : `${n} new words`),
    emptyBudget: "Nothing to practise right now, and today's new words are used up. Come back tomorrow, or raise \"New words a day\" in Settings",
  },
  // components/practice/LevelCounter.tsx (Sentences and Practice tabs): the level and its word counts, same chips as the Words tab.
  levelCounter: {
    a11y: (level: string, total: number, due: number) => `Level ${level}: ${total} words, ${due} due`,
  },
  // labels of the end-of-lesson grammar quiz.
  lessonTest: {
    take: 'Take the lesson test',
    rules: (n: number, pct: number) => `${n} ${n === 1 ? 'question' : 'questions'}, pass ${pct}%`,
    finishFirst: 'Finish all practice types first',
    passedTag: 'Test passed',
    passedBest: (best: number) => `Test passed · best ${best}%`,
    verdictPassed: 'Lesson test passed',
    leaveTitle: 'Leave the test',
    missedTitle: 'Missed questions',
    whyHeading: 'Why is the sentence like this?',
  },
  // part-of-speech chip under the PCIC word (lib/pcicPos.ts).
  // The label of the full WordPos set (not only noun/verb/phrase),
  // + conj/det/interj for the PCIC-only Pos values.
  pos: {
    noun: 'noun',
    verb: 'verb',
    adj: 'adjective',
    adv: 'adverb',
    pron: 'pronoun',
    prep: 'preposition',
    num: 'number',
    phrase: 'phrase',
    conj: 'conjunction',
    det: 'determiner',
    interj: 'interjection',
  },
  // the table-deck screen (a lesson's conjugation
  // tables, practiced Anki-style with the PCIC card UI).
  tableDeck: {
    chip: 'TABLE',
    promptCaption: 'person · verb',
    // the word deck of table-less lessons
    // uses the same screen, only these two strings change.
    wordChip: 'WORD',
    wordPromptCaption: 'meaning',
    wordArticleNote: 'no el/la needed',
    // in the es→en direction the question is the Spanish word, the answer is the English word.
    wordPromptCaptionEn: 'How do you say it in English?',
    // caption for a cell with an English prompt (translate to Spanish).
    promptCaptionEn: 'translate to Spanish',
    // on the conjugation card the infinitive is hidden, the hint button shows it.
    showVerb: 'Show the verb',
    progress: (done: number, total: number) => `${done} / ${total} done`,
    completeTitle: (n: number) => `All ${n} cells done 🎉`,
    startAgain: 'Start again',
    // a full pass, all cells shuffled, once
    // the plain (deck-order) "Start again" pass is done.
    harder: 'Harder: shuffled',
    backToLesson: 'Back to the lesson',
  },
  huAccentIntro: {
    title: 'Accents are not checked',
    body: (where: string) =>
      `A missing accent (á, ö, ő, ű) counts as correct for now, and the right spelling is shown. Hungarian accents change the meaning (kor / kór), so you can turn on accent checking in Settings: ${where}.`,
    lesson: 'Learn the Hungarian letters',
    close: 'OK',
  },
  // One-time tips for Hungarian learners; the button labels are the ones really shown on the typing card.
  learnTips: {
    firstCard: {
      title: 'How it works',
      body: (check: string) =>
        `Type the Hungarian word. Don't know it yet? Leave the field empty and tap ${check}: the app shows the word and reads it out.`,
    },
    afterWrong: {
      title: 'What now?',
      body: (next: string) => `The correct answer is shown. You can type it for practice, or tap ${next} to go on. It comes back later.`,
    },
    levelChip: {
      title: 'Change your level',
      body: 'If it feels too easy or too hard, tap the level label in the top left corner (for example A1 ▾). There you can pick another level or take the placement test.',
    },
    ok: 'Got it',
    off: 'No more tips',
  },
};
