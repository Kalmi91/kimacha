// FB861: the form drill labels a task with a Spanish grammar term ("superlativo (Superlative)"). Tapping the term shows
// what it means, in the interface language (FB915: every grammar word the tests ask for, not only the degrees). Keyed by the Spanish term as it stands in the item's `verb`
// (lowercase; the German and English courses have their own terms). An example never uses a word a drill asks for.

import type { ContentLang, Lang4 } from '@/lib/grammar/lessonTypes';

export const TERM_DEFINITIONS: Record<string, Lang4> = {
  positivo: {
    en: 'Positive: the basic form of an adjective, with no comparison (alto = tall).',
    es: 'Positivo: la forma básica del adjetivo, sin comparar (alto).',
    hu: 'Alapfok: a melléknév alapalakja, összehasonlítás nélkül (alto = magas).',
    de: 'Positiv: die Grundform des Adjektivs, ohne Vergleich (alto = groß).',
  },
  comparativo: {
    en: 'Comparative: compares two things, "more than / less than / as ... as" (más alto = taller).',
    es: 'Comparativo: compara dos cosas, "más que / menos que / tan ... como" (más alto).',
    hu: 'Középfok: két dolgot hasonlít össze, "-bb / kevésbé / ugyanolyan" (más alto = magasabb).',
    de: 'Komparativ: vergleicht zwei Dinge, "mehr als / weniger als / so ... wie" (más alto = größer).',
  },
  superlativo: {
    en: 'Superlative: the highest degree, "the most / the least" (el más alto = the tallest; buenísimo = very good).',
    es: 'Superlativo: el grado más alto, "el más / el menos" (el más alto; buenísimo = muy bueno).',
    hu: 'Felsőfok: a legmagasabb fok, "a leg-" (el más alto = a legmagasabb; buenísimo = nagyon jó).',
    de: 'Superlativ: die höchste Stufe, "am meisten / am wenigsten" (el más alto = der größte; buenísimo = sehr gut).',
  },
  gerundio: {
    en: 'Gerund: the verb form for something going on right now. It ends in -ando or -iendo and stands after estar: estoy cantando = I am singing.',
    es: 'Gerundio: la forma del verbo para algo que pasa en este momento. Termina en -ando o -iendo y va después de estar: estoy cantando.',
    hu: 'Gerundium: az ige alakja arra, ami éppen most történik. A vége -ando vagy -iendo, és az estar után áll: estoy cantando = éppen énekelek.',
    de: 'Gerundium: die Verbform für etwas, das gerade passiert. Sie endet auf -ando oder -iendo und steht nach estar: estoy cantando = ich singe gerade.',
  },
  adverbio: {
    en: 'Adverb: says how, when or where something is done (slowly, today, here).',
    es: 'Adverbio: dice cómo, cuándo o dónde se hace algo.',
    hu: 'Határozószó: azt mondja meg, hogyan, mikor vagy hol történik valami (lassan, ma, itt).',
    de: 'Adverb: sagt, wie, wann oder wo etwas geschieht (langsam, heute, hier).',
  },
  sustantivo: {
    en: 'Noun: the name of a person, a thing or an idea (child, table, beauty).',
    es: 'Sustantivo: el nombre de una persona, una cosa o una idea.',
    hu: 'Főnév: személy, dolog vagy gondolat neve (gyerek, asztal, szépség).',
    de: 'Nomen: der Name einer Person, einer Sache oder einer Idee (Kind, Tisch, Schönheit).',
  },
  conector: {
    en: 'Connector: a word or phrase that joins two ideas (and, because, however).',
    es: 'Conector: una palabra o expresión que une dos ideas.',
    hu: 'Kötőszó: két gondolatot kapcsol össze (és, mert, viszont).',
    de: 'Konnektor: ein Wort oder Ausdruck, der zwei Gedanken verbindet (und, weil, jedoch).',
  },
  modo: {
    en: 'Mood: whether the verb states a fact (indicative), shows a wish or doubt (subjunctive) or stays in its basic form (infinitive).',
    es: 'Modo: muestra si el verbo cuenta un hecho (indicativo), expresa un deseo o una duda (subjuntivo) o queda en su forma básica (infinitivo).',
    hu: 'Igemód: megmutatja, hogy az ige tényt közöl (indicativo), vágyat vagy kétséget fejez ki (subjuntivo), vagy alapalakban marad (infinitivo).',
    de: 'Modus: zeigt, ob das Verb eine Tatsache nennt (Indikativ), einen Wunsch oder Zweifel ausdrückt (Subjuntivo) oder in der Grundform bleibt (Infinitiv).',
  },
  indirecto: {
    en: 'Reported speech: you tell what someone said without quoting them word for word (She says she is tired).',
    es: 'Estilo indirecto: cuentas lo que dijo otra persona sin repetir sus palabras exactas.',
    hu: 'Függő beszéd: elmondod, mit mondott valaki, de nem szó szerint idézed (Azt mondja, hogy fáradt).',
    de: 'Indirekte Rede: Du gibst wieder, was jemand gesagt hat, ohne es wörtlich zu zitieren (Sie sagt, dass sie müde ist).',
  },
  pronombre: {
    en: 'Pronoun: a short word that stands in place of a noun (me, him, them).',
    es: 'Pronombre: una palabra corta que va en lugar de un sustantivo.',
    hu: 'Névmás: rövid szó, ami egy főnév helyett áll (engem, őt, nekik).',
    de: 'Pronomen: ein kurzes Wort, das für ein Nomen steht (mich, ihn, ihnen).',
  },
  'pareja de pronombres': {
    en: 'Pronoun pair: two short words side by side, first who gets it, then what they get (it to me).',
    es: 'Pareja de pronombres: dos palabras cortas juntas, primero quién lo recibe y después qué recibe.',
    hu: 'Névmáspár: két rövid szó egymás mellett, előbb az, aki kapja, aztán az, amit kap (nekem azt).',
    de: 'Pronomenpaar: zwei kurze Wörter nebeneinander, zuerst wer etwas bekommt, dann was (mir das).',
  },
  'pronombre de objeto directo': {
    en: 'Direct object pronoun: stands for the person or thing the action is done to (I see her, I buy it).',
    es: 'Pronombre de objeto directo: va en lugar de la persona o la cosa que recibe la acción.',
    hu: 'Tárgyas névmás: azt helyettesíti, akit vagy amit a cselekvés ér (látom őt, megveszem azt).',
    de: 'Direktes Objektpronomen: steht für die Person oder Sache, mit der etwas geschieht (ich sehe sie, ich kaufe es).',
  },
  'pronombre de objeto indirecto': {
    en: 'Indirect object pronoun: stands for the person who gets something (I give him a book).',
    es: 'Pronombre de objeto indirecto: va en lugar de la persona que recibe algo.',
    hu: 'Részes névmás: azt helyettesíti, aki kap valamit, „kinek?” (adok neki egy könyvet).',
    de: 'Indirektes Objektpronomen: steht für die Person, die etwas bekommt, „wem?“ (ich gebe ihm ein Buch).',
  },
  relativo: {
    en: 'Relative word: joins more information to a person or a thing (the woman who lives here).',
    es: 'Relativo: une más información a una persona o una cosa.',
    hu: 'Vonatkozó szó: egy személyhez vagy dologhoz fűz további információt (a nő, aki itt lakik).',
    de: 'Relativwort: fügt einer Person oder Sache mehr Information hinzu (die Frau, die hier wohnt).',
  },
  indefinido: {
    en: 'Indefinite word: does not say exactly who, what or how many (someone, something, some).',
    es: 'Indefinido: no dice exactamente quién, qué o cuánto.',
    hu: 'Határozatlan szó: nem mondja meg pontosan, ki, mi vagy mennyi (valaki, valami, néhány).',
    de: 'Indefinitwort: sagt nicht genau, wer, was oder wie viel (jemand, etwas, einige).',
  },
  interrogativo: {
    en: 'Question word: opens a question (who, what, where).',
    es: 'Interrogativo: la palabra con la que empieza una pregunta.',
    hu: 'Kérdőszó: ezzel kezdődik a kérdés (ki, mi, hol).',
    de: 'Fragewort: damit beginnt eine Frage (wer, was, wo).',
  },
  negativo: {
    en: 'Negative word: says no or none (nobody, nothing, never).',
    es: 'Negativo: la palabra que dice que no.',
    hu: 'Tagadó szó: azt mondja, hogy nem vagy semmi (senki, semmi, soha).',
    de: 'Verneinungswort: sagt nein oder nichts (niemand, nichts, nie).',
  },
  possessive: {
    en: 'Possessive: shows whose something is (Ana\'s book).',
    es: 'Posesivo: muestra de quién es algo (el libro de Ana).',
    hu: 'Birtokos szó: megmutatja, kié valami (az én könyvem, a te házad).',
    de: 'Possessivwort: zeigt, wem etwas gehört (mein, dein).',
  },
  comparative: {
    en: 'Comparative: compares two things, "more than" (taller = más alto).',
    es: 'Comparativo: compara dos cosas, "más que" (taller = más alto).',
    hu: 'Középfok: két dolgot hasonlít össze, "-bb" (taller = magasabb).',
    de: 'Komparativ: vergleicht zwei Dinge, "mehr als" (taller = größer).',
  },
  superlative: {
    en: 'Superlative: the highest degree, "the most" (the strongest = el más fuerte).',
    es: 'Superlativo: el grado más alto, "el más" (the strongest = el más fuerte).',
    hu: 'Felsőfok: a legmagasabb fok, "a leg-" (the strongest = a legerősebb).',
    de: 'Superlativ: die höchste Stufe, "am meisten" (the strongest = der stärkste).',
  },
  'past participle': {
    en: 'Past participle: the third form of the verb, used after have (I have danced).',
    es: 'Participio pasado: la tercera forma del verbo, va después de have (I have danced = he bailado).',
    hu: 'Múlt idejű igenév: az ige harmadik alakja, a have után áll (I have danced = már táncoltam).',
    de: 'Partizip Perfekt: die dritte Form des Verbs, steht nach have (I have danced = ich habe getanzt).',
  },
  'partizip ii': {
    en: 'Partizip II: the verb form for the past, used after haben or sein (ich habe getanzt = I danced).',
    es: 'Partizip II: la forma del verbo para el pasado, va después de haben o sein (ich habe getanzt = bailé).',
    hu: 'Partizip II: az ige múlt idejű alakja, a haben vagy a sein után áll (ich habe getanzt = táncoltam).',
    de: 'Partizip II: die Verbform für die Vergangenheit, steht nach haben oder sein (ich habe getanzt).',
  },
  'partizip i': {
    en: 'Partizip I: a verb turned into an adjective, for something that is doing it (tanzend = dancing).',
    es: 'Partizip I: un verbo que funciona como adjetivo, para alguien que lo está haciendo (tanzend = que baila).',
    hu: 'Partizip I: igéből lett melléknév arra, aki éppen csinálja (tanzend = táncoló).',
    de: 'Partizip I: ein Verb als Adjektiv, für jemanden, der es gerade tut (tanzend).',
  },
  'konjunktiv ii': {
    en: 'Konjunktiv II: the verb form for wishes and unreal things, "would".',
    es: 'Konjunktiv II: la forma del verbo para deseos y cosas irreales.',
    hu: 'Konjunktiv II: az ige alakja vágyakra és nem valós dolgokra, „-na/-ne”.',
    de: 'Konjunktiv II: die Verbform für Wünsche und Dinge, die nicht wirklich so sind.',
  },
  nominativ: {
    en: 'Nominative: the case of the one who does something, "who?" or "what?".',
    es: 'Nominativo: el caso de quien hace algo, «¿quién?» o «¿qué?».',
    hu: 'Alanyeset: azé, aki csinál valamit, „ki?” vagy „mi?”.',
    de: 'Nominativ: der Fall für die Person, die etwas tut, „wer?“ oder „was?“.',
  },
  akkusativ: {
    en: 'Accusative: the case of what the action is done to, "whom?" or "what?" (I see the man).',
    es: 'Acusativo: el caso de quien recibe la acción, «¿a quién?» o «¿qué?».',
    hu: 'Tárgyeset: azé, akit vagy amit a cselekvés ér, „kit?” vagy „mit?” (látom a férfit).',
    de: 'Akkusativ: der Fall für das, womit etwas geschieht, „wen?“ oder „was?“.',
  },
  dativ: {
    en: 'Dative: the case of the one who gets something, "to whom?" (I give it to the man).',
    es: 'Dativo: el caso de quien recibe algo, «¿a quién se lo doy?».',
    hu: 'Részes eset: azé, aki kap valamit, „kinek?” (odaadom a férfinak).',
    de: 'Dativ: der Fall für die Person, die etwas bekommt, „wem?“.',
  },
  genitiv: {
    en: 'Genitive: the case that shows whose something is, "whose?".',
    es: 'Genitivo: el caso que muestra de quién es algo, «¿de quién?».',
    hu: 'Birtokos eset: megmutatja, kié valami, „kinek a?”.',
    de: 'Genitiv: der Fall, der zeigt, wem etwas gehört, „wessen?“.',
  },
  kasus: {
    en: 'Case: the form an article or pronoun takes because of its job in the sentence: who does it, who it is done to, who gets it.',
    es: 'Caso: la forma que toma un artículo o pronombre según su papel en la frase: quién lo hace, a quién se hace, quién lo recibe.',
    hu: 'Eset: a névelő vagy névmás alakja a mondatbeli szerepe szerint: ki csinálja, kit ér, kinek jut.',
    de: 'Kasus (Fall): die Form von Artikel oder Pronomen je nach Aufgabe im Satz: wer etwas tut, wen es trifft, wem etwas gegeben wird.',
  },
  'präposition': {
    en: 'Preposition: a small word before a noun that shows place, time or direction (in, on, to).',
    es: 'Preposición: una palabra corta delante del sustantivo que muestra lugar, tiempo o dirección.',
    hu: 'Elöljárószó: kis szó a főnév előtt; helyet, időt vagy irányt mutat, mint a magyar rag (-ban, -on, -hoz).',
    de: 'Präposition: ein kleines Wort vor dem Nomen, das Ort, Zeit oder Richtung zeigt.',
  },
  konjunktion: {
    en: 'Conjunction: a word that joins two sentences (and, because, that).',
    es: 'Conjunción: una palabra que une dos frases.',
    hu: 'Kötőszó: két mondatot kapcsol össze (és, mert, hogy).',
    de: 'Konjunktion: ein Wort, das zwei Sätze verbindet.',
  },
  konnektor: {
    en: 'Connector: a word that joins two ideas (and, because, however).',
    es: 'Conector: una palabra que une dos ideas.',
    hu: 'Kötőszó: két gondolatot kapcsol össze (és, mert, viszont).',
    de: 'Konnektor: ein Wort, das zwei Gedanken verbindet.',
  },
  artikel: {
    en: 'Article: the small word before a noun (the, a).',
    es: 'Artículo: la palabra corta delante del sustantivo (el, un).',
    hu: 'Névelő: a főnév előtti kis szó (a, az, egy).',
    de: 'Artikel: das kleine Wort vor dem Nomen.',
  },
  pronomen: {
    en: 'Pronoun: a short word that stands in place of a noun (he, him, them).',
    es: 'Pronombre: una palabra corta que va en lugar de un sustantivo.',
    hu: 'Névmás: rövid szó, ami egy főnév helyett áll (ő, őt, nekik).',
    de: 'Pronomen: ein kurzes Wort, das für ein Nomen steht.',
  },
  relativwort: {
    en: 'Relative word: joins more information to a person or a thing (the woman who lives here).',
    es: 'Relativo: une más información a una persona o una cosa.',
    hu: 'Vonatkozó szó: egy személyhez vagy dologhoz fűz további információt (a nő, aki itt lakik).',
    de: 'Relativwort: fügt einer Person oder Sache mehr Information hinzu.',
  },
  perfekt: {
    en: 'Perfekt: the everyday past tense, haben or sein plus the Partizip II (ich habe getanzt = I danced).',
    es: 'Perfekt: el pasado de todos los días, haben o sein más el Partizip II (ich habe getanzt = bailé).',
    hu: 'Perfekt: a mindennapi múlt idő, haben vagy sein és a Partizip II (ich habe getanzt = táncoltam).',
    de: 'Perfekt: die Vergangenheit im Alltag, haben oder sein und das Partizip II (ich habe getanzt).',
  },
  'präteritum': {
    en: 'Präteritum: the past tense in one word, mostly in written stories (ich tanzte = I danced).',
    es: 'Präteritum: el pasado en una sola palabra, sobre todo en textos escritos (ich tanzte = bailé).',
    hu: 'Präteritum: az egyszavas múlt idő, főleg írott szövegben (ich tanzte = táncoltam).',
    de: 'Präteritum: die Vergangenheit in einem Wort, vor allem in geschriebenen Texten (ich tanzte).',
  },
  passiv: {
    en: 'Passive: says what happens to something, not who does it (the door is opened).',
    es: 'Pasiva: dice qué le pasa a algo, no quién lo hace (la puerta es abierta).',
    hu: 'Szenvedő szerkezet: azt mondja el, mi történik valamivel, nem azt, ki csinálja (az ajtót kinyitják).',
    de: 'Passiv: sagt, was mit etwas geschieht, nicht, wer es tut.',
  },
  komparativ: {
    en: 'Comparative: compares two things, "more than" (stärker = stronger).',
    es: 'Comparativo: compara dos cosas, "más que" (stärker = más fuerte).',
    hu: 'Középfok: két dolgot hasonlít össze, "-bb" (stärker = erősebb).',
    de: 'Komparativ: vergleicht zwei Dinge, "mehr als" (stärker).',
  },
  superlativ: {
    en: 'Superlative: the highest degree, "the most" (am stärksten = the strongest).',
    es: 'Superlativo: el grado más alto, "el más" (am stärksten = el más fuerte).',
    hu: 'Felsőfok: a legmagasabb fok, "a leg-" (am stärksten = a legerősebb).',
    de: 'Superlativ: die höchste Stufe, "am meisten" (am stärksten).',
  },
  nebensatz: {
    en: 'Subordinate clause: a part that cannot stand alone; in German its verb goes to the end.',
    es: 'Oración subordinada: una parte que no puede ir sola; en alemán su verbo va al final.',
    hu: 'Mellékmondat: nem állhat egyedül; a németben az igéje a végére kerül.',
    de: 'Nebensatz: ein Satzteil, der nicht allein stehen kann; das Verb steht am Ende.',
  },
  hilfsverb: {
    en: 'Helping verb: a verb that builds a tense together with the main verb (I have danced).',
    es: 'Verbo auxiliar: forma un tiempo junto con el verbo principal (he bailado).',
    hu: 'Segédige: a főigével együtt alkot igeidőt (a magyarban ilyen a „fog”).',
    de: 'Hilfsverb: bildet zusammen mit dem Hauptverb eine Zeitform.',
  },
  modalverb: {
    en: 'Modal verb: says that you can, must, may or want to do something; the other verb goes to the end.',
    es: 'Verbo modal: dice que puedes, debes o quieres hacer algo; el otro verbo va al final.',
    hu: 'Módbeli ige: azt mondja, hogy tudsz, kell, szabad vagy akarsz valamit tenni; a másik ige a végére kerül.',
    de: 'Modalverb: sagt, dass man etwas kann, muss, darf oder will; das andere Verb steht am Ende.',
  },
};

/** The definition of a grammar term in the interface language, or undefined for a label that is not a known term. */
export function termDefinition(term: string, lang: ContentLang): string | undefined {
  const d = TERM_DEFINITIONS[term.trim().toLowerCase()];
  return d ? (d[lang] ?? d.en) : undefined;
}
