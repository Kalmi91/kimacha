// The practice exam's authored texts in the target language, as on a real paper.
// The task instructions are short, level-faithful sentences; the writing tasks were carried over from the hand-written
// writing part of the old (4afeb8c^) data/exams/mock/{es/a1,es/a2}.json that follows the official structure
// (the keywords of the content points are unchanged), except the Spanish A1 form, which since row 490 is a made-up person's
// form filled in from their message; the English writing tasks are new, written for the two levels
// of Kimacha's English exam research. The reading
// and listening content does not come from here: lib/exam/mock/build.ts builds it from the level's words.

import { ES_A1_APPLICANTS, ES_A1_FORM_FIELD_IDS, type A1Applicant, type A1FormFieldId } from '@/data/exams/mock/es-a1-writing-applicants';
import { DEFAULT_PLAYS, TASK_WORD, type MockFormField, type MockFormFillTask, type MockShortMessageTask, type MockTarget } from './types';

export type MockInstructionKind =
  | 'read_mc'
  | 'read_story'
  | 'match'
  | 'true_false'
  | 'gap_mc'
  | 'gap_type'
  | 'listen_mc'
  | 'listen_mc_q'
  | 'listen_match'
  | 'listen_place'
  | 'listen_dialogue'
  | 'listen_fill'
  | 'dictation';

// {times} is replaced by the number of plays in words (once / twice).
const INSTRUCTIONS: Record<MockTarget, Record<MockInstructionKind, string>> = {
  es: {
    read_mc: 'Lea los textos y marque la opción correcta.',
    read_story: 'Lea el texto y conteste a las preguntas. Marque la opción correcta.',
    match: 'Lea las frases y relacione cada una con su significado. Hay más significados que frases.',
    true_false: 'Lea el texto y marque si las frases son verdaderas (✓) o falsas (✗).',
    gap_mc: 'Complete las frases. Elija la opción correcta para cada hueco.',
    gap_type: 'Complete las frases con una palabra.',
    listen_mc: 'Va a escuchar unas frases. Se escuchan {times}. Marque la opción correcta.',
    listen_mc_q: 'Va a escuchar un texto corto. Se escucha {times}. Conteste a las preguntas.',
    listen_match: 'Va a escuchar unas frases. Relacione cada una con su significado. Hay más significados que frases.',
    listen_place:
      'Va a escuchar a unas personas. Cada persona se escucha {times}. ¿Dónde está cada una? Relacione a cada persona con un lugar. Hay más lugares que personas.',
    listen_dialogue: 'Va a escuchar una conversación. Se escucha {times}. Conteste a las preguntas.',
    listen_fill: 'Va a escuchar unas frases. Se escuchan {times}. Escriba la palabra que falta.',
    dictation: 'Va a escuchar un texto. Se escucha {times}. Escríbalo tal como lo oye.',
  },
  en: {
    read_mc: 'Read the texts and choose the correct option.',
    read_story: 'Read the text and answer the questions. Choose the correct option.',
    match: 'Read the sentences and match each one with its meaning. There are more meanings than sentences.',
    true_false: 'Read the text. Are the sentences right (✓) or wrong (✗)?',
    gap_mc: 'Complete the sentences. Choose the correct word for each gap.',
    gap_type: 'Complete the sentences with one word.',
    listen_mc: 'You will hear some sentences. You hear them {times}. Choose the correct option.',
    listen_mc_q: 'You will hear a short text. You hear it {times}. Answer the questions.',
    listen_match: 'You will hear some sentences. Match each one with its meaning. There are more meanings than sentences.',
    listen_place: 'You will hear some people. You hear each person {times}. Where is each one? Match each person with a place. There are more places than people.',
    listen_dialogue: 'You will hear a conversation. You hear it {times}. Answer the questions.',
    listen_fill: 'You will hear some sentences. You hear them {times}. Write the missing word.',
    dictation: 'You will hear a text. You hear it {times}. Write it down exactly as you hear it.',
  },
  // hu: the A1 / A2 papers of the Hungarian exam are speaking only (nothing is generated), so these are not shown today; they keep the table complete.
  hu: {
    read_mc: 'Olvassa el a szövegeket, és válassza ki a helyes választ.',
    read_story: 'Olvassa el a szöveget, és válaszoljon a kérdésekre. Válassza ki a helyes választ.',
    match: 'Olvassa el a mondatokat, és párosítsa mindegyiket a jelentésével. Több jelentés van, mint mondat.',
    true_false: 'Olvassa el a szöveget. Igazak (✓) vagy hamisak (✗) a mondatok?',
    gap_mc: 'Egészítse ki a mondatokat. Minden hiányzó szóhoz válassza ki a helyes lehetőséget.',
    gap_type: 'Egészítse ki a mondatokat egy-egy szóval.',
    listen_mc: 'Néhány mondatot fog hallani. Ezeket {times} hallja. Válassza ki a helyes választ.',
    listen_mc_q: 'Egy rövid szöveget fog hallani. Ezt {times} hallja. Válaszoljon a kérdésekre.',
    listen_match: 'Néhány mondatot fog hallani. Párosítsa mindegyiket a jelentésével. Több jelentés van, mint mondat.',
    listen_place: 'Néhány embert fog hallani. Mindenkit {times} hall. Hol van mindegyikük? Párosítson mindenkit egy hellyel. Több hely van, mint ember.',
    listen_dialogue: 'Egy beszélgetést fog hallani. Ezt {times} hallja. Válaszoljon a kérdésekre.',
    listen_fill: 'Néhány mondatot fog hallani. Ezeket {times} hallja. Írja be a hiányzó szót.',
    dictation: 'Egy szöveget fog hallani. Ezt {times} hallja. Írja le pontosan úgy, ahogy hallja.',
  },
  // de: the A1 / A2 papers of the German exam are speaking only (nothing is generated), so these are not shown today; they keep the table complete.
  de: {
    read_mc: 'Lesen Sie die Texte und wählen Sie die richtige Lösung.',
    read_story: 'Lesen Sie den Text und beantworten Sie die Fragen. Wählen Sie die richtige Lösung.',
    match: 'Lesen Sie die Sätze und ordnen Sie jedem Satz die passende Bedeutung zu. Es gibt mehr Bedeutungen als Sätze.',
    true_false: 'Lesen Sie den Text. Sind die Sätze richtig (✓) oder falsch (✗)?',
    gap_mc: 'Ergänzen Sie die Sätze. Wählen Sie für jede Lücke die richtige Lösung.',
    gap_type: 'Ergänzen Sie die Sätze mit je einem Wort.',
    listen_mc: 'Sie hören einige Sätze. Sie hören jeden Satz {times}. Wählen Sie die richtige Lösung.',
    listen_mc_q: 'Sie hören einen kurzen Text. Sie hören ihn {times}. Beantworten Sie die Fragen.',
    listen_match: 'Sie hören einige Sätze. Ordnen Sie jedem Satz die passende Bedeutung zu. Es gibt mehr Bedeutungen als Sätze.',
    listen_place: 'Sie hören einige Personen. Sie hören jede Person {times}. Wo ist jede Person? Ordnen Sie jeder Person einen Ort zu. Es gibt mehr Orte als Personen.',
    listen_dialogue: 'Sie hören ein Gespräch. Sie hören es {times}. Beantworten Sie die Fragen.',
    listen_fill: 'Sie hören einige Sätze. Sie hören jeden Satz {times}. Schreiben Sie das fehlende Wort.',
    dictation: 'Sie hören einen Text. Sie hören ihn {times}. Schreiben Sie ihn genau so auf, wie Sie ihn hören.',
  },
};

const TIMES: Record<MockTarget, Record<number, string>> = {
  es: { 1: 'una vez', 2: 'dos veces' },
  en: { 1: 'once', 2: 'twice' },
  hu: { 1: 'egyszer', 2: 'kétszer' },
  de: { 1: 'einmal', 2: 'zweimal' },
};

/** The task number on the paper: in Spanish "TAREA 2.", in English "PART 2.", in Hungarian "FELADAT 2."; for a recorded task, the number of plays. */
export function mockInstruction(target: MockTarget, kind: MockInstructionKind, taskNumber: number, plays: number = DEFAULT_PLAYS): string {
  const text = INSTRUCTIONS[target][kind].replace('{times}', TIMES[target][plays] ?? TIMES[target][DEFAULT_PLAYS]);
  return `${TASK_WORD[target]} ${taskNumber}. ${text}`;
}

type WritingTask = Omit<MockFormFillTask, 'id' | 'skill'> | Omit<MockShortMessageTask, 'id' | 'skill'>;

const ES_A1_FORM_LABELS: Record<A1FormFieldId, Pick<MockFormField, 'label' | 'type'>> = {
  nombre: { label: 'Nombre y apellido', type: 'text' },
  edad: { label: 'Edad', type: 'number' },
  profesion: { label: 'Profesión', type: 'text' },
  ciudad: { label: 'Ciudad donde vive', type: 'text' },
  dia: { label: 'Día de la clase', type: 'text' },
  horario: { label: 'Horario (mañana, tarde o noche)', type: 'text' },
  idioma: { label: 'Idioma que quiere estudiar', type: 'text' },
};

/**
 * Writing task 1 of the Spanish A1 paper (row 490): a made-up person's message and that person's enrolment form. The learner
 * fills it in from the message (reading and spelling), not with their own data; only the value of the message scores.
 */
export function esA1ApplicationForm(person: A1Applicant): Omit<MockFormFillTask, 'id' | 'skill'> {
  return {
    kind: 'form_fill',
    instruction: 'TAREA 1. Lea el mensaje y complete la ficha.',
    context: 'Usted trabaja en una escuela de idiomas en línea. Esta persona quiere tomar clases. Complete su ficha de inscripción con los datos del mensaje.',
    message: person.message,
    fields: ES_A1_FORM_FIELD_IDS.map((id) => ({ id, ...ES_A1_FORM_LABELS[id], answers: person.answers[id] })),
  };
}

/** The tasks of the writing paper (key: `<direction>:<level>`). The Spanish A1 form is shown with the first person here; the builder picks the person by the seed. */
export const MOCK_WRITING: Record<string, WritingTask[]> = {
  'es:A1': [
    esA1ApplicationForm(ES_A1_APPLICANTS[0]),
    {
      kind: 'short_message',
      instruction: 'TAREA 2. Escriba un texto de 30 a 40 palabras.',
      prompt: 'Un amigo mexicano quiere conocerlo. Escríbale un mensaje y diga: cómo se llama y de dónde es; dónde vive ahora; qué hace los fines de semana; y pregúntele algo a él.',
      minWords: 30,
      points: [
        { id: 'name', label: 'Dice su nombre o de dónde es', keywords: ['me llamo', 'soy de', 'mi nombre'] },
        { id: 'live', label: 'Dice dónde vive', keywords: ['vivo', 'vivo en'] },
        { id: 'weekend', label: 'Habla del fin de semana', keywords: ['fin de semana', 'fines de semana', 'sábado', 'domingo'] },
        { id: 'question', label: 'Hace una pregunta', keywords: ['?', '¿'] },
      ],
    },
  ],
  'es:A2': [
    {
      kind: 'short_message',
      instruction: 'TAREA 1. Escriba un correo de 60 a 70 palabras.',
      prompt: 'Un amigo le invitó a una fiesta el sábado, pero usted no puede ir. Escríbale un correo: dele las gracias por la invitación, explique por qué no puede ir, diga qué hizo el fin de semana pasado y propóngale otro día para verse.',
      minWords: 55,
      points: [
        { id: 'thanks', label: 'Da las gracias por la invitación', keywords: ['gracias', 'te agradezco'] },
        { id: 'reason', label: 'Explica por qué no puede ir', keywords: ['no puedo', 'porque', 'tengo que'] },
        { id: 'past', label: 'Cuenta algo en pasado', keywords: ['fui', 'estuve', 'hice', 'comí', 'trabajé', 'salí', 'pasé'] },
        { id: 'propose', label: 'Propone otro día', keywords: ['podemos', 'qué te parece', 'nos vemos', 'quedamos', 'próxim'] },
      ],
    },
    {
      kind: 'short_message',
      instruction: 'TAREA 2. Escriba un texto de 70 a 80 palabras.',
      prompt: 'Escriba sobre un viaje o un día especial del año pasado: adónde fue, con quién, qué hizo allí, qué le gustó más y qué no le gustó.',
      minWords: 65,
      points: [
        { id: 'where', label: 'Dice adónde fue', keywords: ['fui a', 'estuve en', 'viajé a', 'visité'] },
        { id: 'who', label: 'Dice con quién', keywords: ['con mi', 'con mis', 'con un', 'con una', 'solo', 'sola'] },
        { id: 'what', label: 'Cuenta qué hizo', keywords: ['visitamos', 'comimos', 'vimos', 'fuimos', 'hicimos', 'caminamos'] },
        { id: 'opinion', label: 'Dice qué le gustó y qué no', keywords: ['me gustó', 'no me gustó', 'lo mejor', 'lo peor'] },
      ],
    },
  ],
  // English A1: two short texts (a reduced, image-free version of the international sample's 30-50 and 50-80 word writing).
  'en:A1': [
    {
      kind: 'short_message',
      instruction: 'PART 1. Write a short message of 24 words or more.',
      prompt: 'An English friend wants to get to know you. Write a message: say your name and where you are from, where you live now, what you do at the weekend, and ask your friend a question.',
      minWords: 24,
      points: [
        { id: 'name', label: 'Gives a name or where they are from', keywords: ['my name is', 'i am', "i'm", 'i come from'] },
        { id: 'live', label: 'Says where they live', keywords: ['i live', 'live in'] },
        { id: 'weekend', label: 'Talks about the weekend', keywords: ['weekend', 'saturday', 'sunday'] },
        { id: 'question', label: 'Asks a question', keywords: ['?'] },
      ],
    },
    {
      kind: 'short_message',
      instruction: 'PART 2. Write a text of 30 words or more.',
      prompt: 'Write about your home and your day. Say where you live, who lives with you, when you get up and what you like to do after work or school.',
      minWords: 30,
      points: [
        { id: 'home', label: 'Says where they live', keywords: ['i live', 'my house', 'my flat', 'my home', 'my apartment'] },
        { id: 'people', label: 'Says who lives with them', keywords: ['my mother', 'my father', 'my wife', 'my husband', 'my family', 'my friend', 'with my', 'alone'] },
        { id: 'time', label: 'Says when they get up', keywords: ['get up', 'wake up', "o'clock", 'in the morning', 'every day'] },
        { id: 'like', label: 'Says what they like to do', keywords: ['i like', 'i love', 'i enjoy', 'my favourite', 'my favorite'] },
      ],
    },
  ],
  // English A2: a guided message (at least 25 words, an answer to every point) and a story (at least 35 words).
  'en:A2': [
    {
      kind: 'short_message',
      instruction: 'PART 1. Write an email of 25 words or more.',
      prompt: 'A friend has invited you to a party on Saturday, but you cannot go. Write an email: thank your friend for the invitation, explain why you cannot come, say what you did last weekend, and suggest another day to meet.',
      minWords: 25,
      points: [
        { id: 'thanks', label: 'Thanks for the invitation', keywords: ['thank', 'thanks'] },
        { id: 'reason', label: 'Explains why not', keywords: ['cannot', "can't", 'because', 'have to', 'sorry'] },
        { id: 'past', label: 'Says something about the past', keywords: ['went', 'was', 'were', 'had', 'worked', 'visited', 'stayed'] },
        { id: 'propose', label: 'Suggests another day', keywords: ['next', 'how about', 'shall we', 'meet', 'another day'] },
      ],
    },
    {
      kind: 'short_message',
      instruction: 'PART 2. Write a story of 35 words or more.',
      prompt: 'Write a short story about a day out: where you went, who was with you, what happened and how you felt at the end of the day.',
      minWords: 35,
      points: [
        { id: 'where', label: 'Says where they went', keywords: ['i went to', 'i was in', 'we visited', 'we travelled', 'we traveled', 'we went'] },
        { id: 'who', label: 'Says who was with them', keywords: ['with my', 'with a', 'alone', 'with some'] },
        { id: 'what', label: 'Says what happened', keywords: ['we saw', 'we ate', 'we walked', 'then', 'after that', 'we played'] },
        { id: 'feeling', label: 'Says how they felt', keywords: ['i felt', 'i was happy', 'i was tired', 'we had fun', 'i liked', 'it was great'] },
      ],
    },
  ],
};
