// Writing task 1 of the Spanish A1 practice exam (row 490): not the learner's own data, but a made-up person's short message, and
// the learner fills in that person's enrolment form from it (lib/exam/mock/author.ts esA1ApplicationForm). Only the value the
// message gives earns the point, so the task asks for reading and spelling, not for typing anything plausible. All original,
// Mexican norm, neutral content, present tense and `ir a` + infinitive. The builder picks one person by the seed.

/** The fields of the form, in the order they are shown. */
export const ES_A1_FORM_FIELD_IDS = ['nombre', 'edad', 'profesion', 'ciudad', 'dia', 'horario', 'idioma'] as const;
export type A1FormFieldId = (typeof ES_A1_FORM_FIELD_IDS)[number];

export interface A1Applicant {
  id: string;
  /** What the person writes (shown above the form). */
  message: string;
  /** The accepted values per field: the first one is shown in the review. Case, accents, spaces and punctuation do not matter. */
  answers: Record<A1FormFieldId, string[]>;
}

// A day or a part of the day can be written with or without the article ("jueves", "los jueves", "por la tarde").
const day = (d: string, plural = d.endsWith('s') ? d : `${d}s`): string[] => [...new Set([d, plural, `el ${d}`, `los ${plural}`])];
const time = (t: string): string[] => [t, `la ${t}`, `por la ${t}`, `en la ${t}`];

export const ES_A1_APPLICANTS: A1Applicant[] = [
  {
    id: 'laura',
    message:
      'Hola, me llamo Laura Ruiz y tengo 34 años. Soy maestra en una escuela y vivo en Puebla. Quiero estudiar inglés, porque en mi escuela hay niños de otros países. Puedo tomar la clase los jueves por la tarde. ¡Muchas gracias!',
    answers: {
      nombre: ['Laura Ruiz'],
      edad: ['34', 'treinta y cuatro'],
      profesion: ['maestra'],
      ciudad: ['Puebla'],
      dia: day('jueves'),
      horario: time('tarde'),
      idioma: ['inglés'],
    },
  },
  {
    id: 'jorge',
    message:
      'Buenos días. Me llamo Jorge Méndez, tengo 27 años y soy médico. Vivo en Monterrey. En enero voy a trabajar en Canadá, por eso quiero aprender francés. Trabajo en un hospital por la tarde y por la noche, y puedo estudiar los sábados por la mañana.',
    answers: {
      nombre: ['Jorge Méndez'],
      edad: ['27', 'veintisiete'],
      profesion: ['médico'],
      ciudad: ['Monterrey'],
      dia: day('sábado'),
      horario: time('mañana'),
      idioma: ['francés'],
    },
  },
  {
    id: 'sofia',
    message:
      'Hola, soy Sofía Herrera. Tengo 19 años, vivo en Mérida y soy estudiante. Quiero aprender japonés, porque en agosto voy a estudiar en Japón. Por la mañana tengo clases, por eso quiero estudiar japonés los martes por la noche.',
    answers: {
      nombre: ['Sofía Herrera'],
      edad: ['19', 'diecinueve'],
      profesion: ['estudiante'],
      ciudad: ['Mérida'],
      dia: day('martes'),
      horario: time('noche'),
      idioma: ['japonés'],
    },
  },
  {
    id: 'daniel',
    message:
      'Me llamo Daniel Ortiz y tengo 45 años. Vivo en Oaxaca y soy cocinero en un restaurante del centro. Trabajo todos los días por la tarde y por la noche, menos el lunes. Quiero tomar una clase de italiano el lunes por la mañana. ¿Hay clase ese día? Gracias.',
    answers: {
      nombre: ['Daniel Ortiz'],
      edad: ['45', 'cuarenta y cinco'],
      profesion: ['cocinero'],
      ciudad: ['Oaxaca'],
      dia: day('lunes'),
      horario: time('mañana'),
      idioma: ['italiano'],
    },
  },
];
