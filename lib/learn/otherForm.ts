// A typed form that translates the prompt but is not the dictionary form the card teaches: "cansada" for "cansado" (tired),
// "la profesora" for "el profesor" (teacher), "die Lehrerin" for "der Lehrer", "olvasni" for "olvas" (to read).
import type { PcicItem, PcicTarget } from '@/data/pcic';
import { occupationFeminine } from '@/lib/esOccupations';
import type { Lang } from '@/lib/languagePair';
import { gradePcicAnswer, pcicAlternatives, suggestedGrade } from '@/lib/pcicMatch';
import { wordIn } from '@/lib/pcicItemText';

// Person nouns whose masculine does not decide the sex of the person asked, besides the occupations (lib/esOccupations.ts).
const ES_PERSON_O = new Set([
  'alumno', 'amigo', 'compañero', 'cirujano', 'dueño', 'enemigo', 'extranjero', 'farmacéutico', 'ginecólogo', 'italiano', 'licenciado', 'maestro',
  'médico', 'músico', 'propietario', 'refugiado', 'vecino', 'vocero', 'casero', 'alfarero', 'cerrajero', 'heladero',
]);
const ES_PERSON_CONSONANT = new Set([
  'actor', 'anfitrión', 'campeón', 'conductor', 'doctor', 'emprendedor', 'ladrón', 'peatón', 'profesor', 'senador', 'alemán', 'francés', 'inglés',
]);
const ES_COMMON_GENDER = new Set([
  'accionista', 'adolescente', 'albañil', 'analista', 'artista', 'asaltante', 'asistente', 'astronauta', 'ayudante', 'cantante', 'carterista',
  'ciclista', 'cliente', 'colega', 'comerciante', 'corresponsal', 'dentista', 'electricista', 'especialista', 'estilista', 'estudiante',
  'gerente', 'guardia', 'habitante', 'indígena', 'inmigrante', 'juez', 'migrante', 'oculista', 'participante', 'pasante', 'pediatra',
  'periodista', 'practicante', 'presidente', 'protagonista', 'recepcionista', 'remitente', 'representante', 'residente', 'taxista',
  'testigo', 'turista', 'vigilante',
]);
const ES_FEMININE: Record<string, string> = {
  este: 'esta', ese: 'esa', aquel: 'aquella', nosotros: 'nosotras', ellos: 'ellas', un: 'una', actor: 'actriz', ambos: 'ambas', varios: 'varias',
};
// The adjectives in -or that have one form for both genders (superior, mayor).
const ES_ONE_FORM = /(?:ior|mejor|peor|mayor|menor)$/;

const feminineOfConsonant = (word: string) =>
  `${word.replace(/[áéíóú](?=[ns]$)/, (v) => v.normalize('NFD').charAt(0))}a`;

function spanishForms(alt: string, item: PcicItem, promptLang: Lang): string[] {
  if (ES_FEMININE[alt]) return [ES_FEMININE[alt]];
  if ((item.pos === 'adj' || item.pos === 'det') && !/\s/.test(alt)) {
    if (alt.endsWith('o')) return [`${alt.slice(0, -1)}a`];
    if (/(?:or|ón|án|ín|és)$/.test(alt) && alt !== 'marrón' && !/^(?:afín|cortés)$/.test(alt) && !ES_ONE_FORM.test(alt)) return [feminineOfConsonant(alt)];
    return [];
  }
  // English and Hungarian nouns do not say the person's sex, a German prompt does (der Lehrer).
  const noun = item.pos === 'noun' && promptLang !== 'de' ? alt.match(/^el (\S+)$/)?.[1] : undefined;
  if (!noun) return [];
  const forms: string[] = [];
  const listed = ES_FEMININE[noun] ?? occupationFeminine(noun);
  if (listed) forms.push(listed);
  else if (ES_PERSON_O.has(noun)) forms.push(`${noun.slice(0, -1)}a`);
  else if (ES_PERSON_CONSONANT.has(noun)) forms.push(feminineOfConsonant(noun));
  if (ES_COMMON_GENDER.has(noun)) forms.push(noun);
  return forms.map((f) => `la ${f}`);
}

const bare = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// der Lehrer -> die Lehrerin, der Arzt -> die Ärztin, der Kunde -> die Kundin: only a person or an animal has such a form.
function isGermanFeminine(typed: string, alt: string): boolean {
  const masculine = alt.match(/^der (\S+)$/)?.[1];
  const feminine = typed.trim().match(/^die (\S+)in$/i)?.[1];
  return !!masculine && !!feminine && bare(feminine) === bare(masculine).replace(/e$/, '');
}

// The infinitive of the dictionary form: olvas -> olvasni, dolgozik -> dolgozni, fest -> festeni, megy -> menni.
const HU_IRREGULAR: [RegExp, string][] = [
  [/megy$/, 'menni'], [/eszik$/, 'enni'], [/iszik$/, 'inni'], [/alszik$/, 'aludni'], [/fekszik$/, 'feküdni'], [/lesz$/, 'lenni'], [/van$/, 'lenni'],
  [/tesz$/, 'tenni'], [/vesz$/, 'venni'], [/visz$/, 'vinni'], [/hisz$/, 'hinni'],
];
function hungarianInfinitives(alt: string): string[] {
  const forms = HU_IRREGULAR.filter(([re]) => re.test(alt)).map(([re, inf]) => alt.replace(re, inf));
  const stem = alt.replace(/ik$/, '');
  return [...forms, `${stem}ni`, `${stem}ani`, `${stem}eni`];
}

/** Whether `typed` is another right form of the card's own word: right in meaning, but not the form the card asks. */
export function isOtherForm(typed: string, item: PcicItem, promptLang: Lang, target: PcicTarget, strictAccents: boolean): boolean {
  const answer = wordIn(item, target) ?? '';
  // a prompt that names the gender ("friend (male)") asks for that form
  if (target !== 'hu' && /\((?:[^)]*\b)?(?:m|masc|masculine|male|férfi|hímnem\S*|männlich)\b/i.test(wordIn(item, promptLang) ?? '')) return false;
  const right = (form: string) => suggestedGrade(gradePcicAnswer(typed, form, strictAccents, target)) === 'good';
  return pcicAlternatives(answer).some((raw) => {
    const alt = raw.trim().toLowerCase();
    if (target === 'es') return spanishForms(alt, item, promptLang).some(right);
    if (target === 'de') return item.pos === 'noun' && (promptLang === 'en' || promptLang === 'hu') && isGermanFeminine(typed, raw.trim());
    if (target === 'hu') return item.pos === 'verb' && /ni$/i.test(typed.trim()) && !/ni$/.test(alt) && hungarianInfinitives(alt).some(right);
    return false;
  });
}
