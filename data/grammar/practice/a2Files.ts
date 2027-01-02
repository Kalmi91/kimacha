// The practice files of the 24 Spanish A2 lessons, each read only when its lesson is opened (the bundle start parses none of them).
// Web twin: a2Files.web.ts (a content pack, so they stay out of the entry bundle).
import type { A2TopicId } from './a2Topics';

const LOADERS: Record<A2TopicId, () => unknown> = {
  'combinacion-pronombres': () => require('./es/combinacion-pronombres.json'),
  'comparativos-superlativos': () => require('./es/comparativos-superlativos.json'),
  cuantificadores: () => require('./es/cuantificadores.json'),
  diminutivos: () => require('./es/diminutivos.json'),
  'futuro-simple': () => require('./es/futuro-simple.json'),
  'haber-impersonal-tiempos': () => require('./es/haber-impersonal-tiempos.json'),
  'imperativo-afirmativo': () => require('./es/imperativo-afirmativo.json'),
  'imperativo-negativo': () => require('./es/imperativo-negativo.json'),
  'imperativo-pronombres': () => require('./es/imperativo-pronombres.json'),
  imperfecto: () => require('./es/imperfecto.json'),
  'indefinido-irregular': () => require('./es/indefinido-irregular.json'),
  'indefinido-regular': () => require('./es/indefinido-regular.json'),
  indefinidos: () => require('./es/indefinidos.json'),
  'llevar-traer-ir-venir': () => require('./es/llevar-traer-ir-venir.json'),
  'marcadores-temporales': () => require('./es/marcadores-temporales.json'),
  'numerales-ordinales': () => require('./es/numerales-ordinales.json'),
  'pedir-preguntar': () => require('./es/pedir-preguntar.json'),
  'perfecto-vs-indefinido': () => require('./es/perfecto-vs-indefinido.json'),
  perfecto: () => require('./es/perfecto.json'),
  'por-para': () => require('./es/por-para.json'),
  'pronombres-preposicion': () => require('./es/pronombres-preposicion.json'),
  'saber-conocer': () => require('./es/saber-conocer.json'),
  'verbos-como-gustar': () => require('./es/verbos-como-gustar.json'),
  'verbos-reflexivos': () => require('./es/verbos-reflexivos.json'),
};

export const a2File = (topic: A2TopicId): unknown => LOADERS[topic]();
