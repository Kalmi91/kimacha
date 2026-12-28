// The learner's answer in their own language (Hungarian or Spanish) for a German or English sentence (lib/sentenceSet.ts). They know
// the language they write in, so only what it says is checked: any word order, and the everyday other words for the same
// thing ("kocsi" / "autó", "édesanyám" / "anyukám"). Pure.

import { stripSentencePunct } from '@/lib/sentenceCards';

const plain = (text: string): string[] => stripSentencePunct(text.normalize('NFC').replace(/[-–]/g, ' ')).toLowerCase().split(' ').filter(Boolean);
/** One word for all that say the same; a pattern keeps the ending ("kocsim" -> "autóm"). */
type Same = readonly (readonly [RegExp, string])[];

const HU_PHRASE: Same = [
  // "Az rossz." = "Ez rossz.": az in front of a consonant is no article
  [/^((?:igen|nem) )?az (?=[^aáeéiíoóöőuúüű]|az )/, '$1ez '], [/\b(semmi|nem|nincs) (gond|probléma|baj)/, 'nincsgond'],
  [/\b(légy|legyen|legyél) szíves\b/g, 'kérlek'], [/\bköszönöm szépen\b|\bnagyon köszönöm\b/g, 'köszi'], [/\b(nekem|neked|nekünk) (?=(.* )?(van|nincs|nincsen|kell)( |$))/, ''], [/^a (mi|te|én) (?=\S+(nk|d|m)( |$))/, 'a '],
  [/(^| )a (?=(szülei|nagyi|nagyap|nagypap|nagyany|nagymam|apuká|anyuká|apá|anyá|kollégá)\S*(m|d|nk)( |$))/, '$1'], [/ órakor( |$)/, 'kor$1'], [/\bsoha sem\b/, 'soha nem'], [/^az egy /, 'ez egy '], [/\bminden nap\b/g, 'mindennap'], [/\begy kis\b/g, 'kis'],
];
const HU: Same = [
  [/^az$/, 'a'], [/^(anyukáj|édesanyj)/, 'anyj'], [/^(apukáj|édesapj)/, 'apj'], [/^(édesanyá|anyuká)/, 'anyá'], [/^anyu(ka)?$/, 'anya'], [/^(édesapá|apuká)/, 'apá'], [/^apu(ka)?$/, 'apa'], [/^nagymam([aá])/, 'nagyany$1'], [/^nagyi(m?)$/, 'nagyanyá$1'], [/^nagypap([aá])/, 'nagyap$1'],
  [/^kocsi/, 'autó'], [/^(kaja|ennivaló)$/, 'étel'], [/^kajá/, 'étele'], [/^suli$/, 'iskola'], [/^üzlet$/, 'bolt'], [/^hotel$/, 'szálloda'], [/^hotelt$/, 'szállodát'], [/^(mosdó|wc|toalett)$/, 'vécé'], [/^parti$/, 'buli'],
  [/^szülinap/, 'születésnap'], [/^fotó(m?)$/, 'fénykép$1'], [/^gép(em|e|ünk)?$/, 'számítógép$1'], [/^(kerékpár|bringá)/, 'bicikli'], [/^cic([aá])/, 'macsk$1'], [/^(autóbusz)/, 'busz'], [/^suliba$/, 'iskolába'], [/^kisbab([aá])/, 'bab$1'], [/^szalad$/, 'fut'], [/^burgonyá/, 'krumpli'], [/^nejem$/, 'feleségem'], [/^asszony$/, 'nő'], [/^fagylalt/, 'fagyi'], [/^hűtőszekrény/, 'hűtő'], [/^nincsen$/, 'nincs'], [/^csöndes$/, 'csendes'], [/^fürdőt$/, 'fürdőszobát'], [/^fürdő$/, 'fürdőszoba'], [/^hord$/, 'visel'], [/^lakok$/, 'élek'], [/^utazok$/, 'utazom'], [/^unatkozok$/, 'unatkozom'], [/^(dzsúz|juice)$/, 'gyümölcslé'], [/^doktor/, 'orvos'], [/^burgonya$/, 'krumpli'], [/^gyermek/, 'gyerek'], [/^újra$|^ismét$/, 'megint'],
  [/^laksz$/, 'élsz'], [/^lakik$/, 'él'], [/^lakom$/, 'élek'], [/^lakunk$/, 'élünk'], [/^laknak$/, 'élnek'], [/^laktok$/, 'éltek'],
  [/^vásárolok$/, 'veszek'], [/^vásárol$/, 'vesz'], [/^akarok$/, 'szeretnék'], [/^akar$/, 'szeretne'], [/^akarnak$/, 'szeretnének'], [/^akarlak$/, 'szeretnélek'], [/^imád/, 'szeret'],
  [/^piszkos/, 'koszos'], [/^idős$/, 'öreg'], [/^gyönyörű$/, 'szép'], [/^kicsi$|^pici$/, 'kis'], [/^egyszerű$/, 'könnyű'], [/^helló$|^szervusz$|^hello$|^sziasztok$/, 'szia'], [/^köszönöm$|^kösz$/, 'köszi'], [/^kérem$|^légyszi$/, 'kérlek'], [/^viszlát$/, 'viszontlátásra'],
  [/^iszom$/, 'iszok'], [/^eszem$/, 'eszek'], [/^alszom$/, 'alszok'], [/^dolgozom$/, 'dolgozok'], [/^sose$|^sosem$|^sohasem$|^soha$/, 'soha'], [/^odakint$|^kinn$/, 'kint'], [/^itthon$/, 'otthon'], [/^hova$/, 'hová'],
];
/** Said or left out, the sentence is the same ("Én fáradt vagyok.", "Egy levelet ír.", "Nyitva van az ajtó."). */
const HU_EXTRA = new Set(['én', 'te', 'ő', 'ti', 'ők', 'egy', 'van', 'éppen', 'épp']);
const ES: Same = [
  [/^cabello$/, 'pelo'], [/^papás$/, 'padres'], [/^oír$/, 'escuchar'], [/^vegetales$/, 'verduras'], [/^alumn([oa]s?)$/, 'estudiantes'], [/^(chica|muchacha)$/, 'niña'], [/^comprend(o|es|e|en)$/, 'entiend$1'], [/^anteojos$/, 'lentes'], [/^calentura$/, 'fiebre'], [/^sombrilla$/, 'paraguas'], [/^simpátic([oa])$/, 'amable'],
  [/^(coche|auto)$/, 'carro'], [/^(celular|móvil)$/, 'teléfono'], [/^(camión|bus)$/, 'autobús'], [/^bici$/, 'bicicleta'], [/^(mamá)$/, 'madre'], [/^(papá)$/, 'padre'], [/^(cuarto|recámara)$/, 'habitación'], [/^(comienza)$/, 'empieza'], [/^comienzo$/, 'empiezo'],
  [/^(tomo)$/, 'bebo'], [/^(toma)$/, 'bebe'], [/^(tomas)$/, 'bebes'], [/^(chamarra)$/, 'chaqueta'], [/^(gafas)$/, 'lentes'], [/^(diario)$/, 'periódico'], [/^(profesor)$/, 'maestro'], [/^(profesora)$/, 'maestra'], [/^(doctor)$/, 'médico'], [/^(doctora)$/, 'médica'],
  [/^(lind|hermos|bell)([oa]s?)$/, 'bonit$2'], [/^marido$/, 'esposo'], [/^(allá|ahí)$/, 'allí'], [/^acá$/, 'aquí'], [/^(apartamento)$/, 'departamento'], [/^(camarero)$/, 'mesero'], [/^zumo$/, 'jugo'], [/^(nevera|frigorífico)$/, 'refrigerador'],
  [/^(patatas)$/, 'papas'], [/^(ordenador)$/, 'computadora'], [/^(billete|entrada)$/, 'boleto'], [/^(billetes|entradas)$/, 'boletos'], [/^quizá$/, 'quizás'], [/^(lento)$/, 'despacio'], [/^(bolso)$/, 'bolsa'], [/^(contento)$/, 'feliz'], [/^(marrón)$/, 'café'],
];
const ES_PHRASE: Same = [
  // the learner's own gender: "Estoy cansada" = "Estoy cansado"
  [/(^| )(estoy|estamos|estás|soy|vivo)((?: muy| un poco| demasiado)?) (\p{L}{2,})a(s?)(?= |$)/u, '$1$2$3 $4o$5'],
  [/\bde nuevo\b/, 'otra vez'], [/\b(?:en|por) las? (mañana|tarde|noche)s?\b/, 'por la $1'], [/\b(tom[oa]s?|tomamos) (el|un) (autobús|camión|tren|taxi|metro)\b/, 'viajo $2 $3'], [/\bla nevera\b/, 'el refrigerador'],
];
const ES_EXTRA = new Set(['yo', 'tú', 'nosotros', 'nosotras', 'usted', 'ustedes']);
const HU_GLUE = /^a$/;
/** A comparison or a contrast: turned round it says the opposite ("A kávé jobb, mint a tea."). */
const ORDERED = { hu: / mint |^(?!nem,).+, nem /, es: / (?:más|menos|mejor|peor) (?:.+ )?que |^(?!no,).+, no / };
const ES_GLUE = /^(a|al|de|del|con|sin|en|para|por|mi|tu|su|mis|tus|sus|el|la|los|las|un|una|no|muy)$/;

/** What the sentence says, whatever its order: equal keys are the same answer. */
export function ownKey(sentence: string, lang: 'hu' | 'es', strictAccents: boolean): string {
  const [phrases, same, extra] = lang === 'hu' ? [HU_PHRASE, HU, HU_EXTRA] : [ES_PHRASE, ES, ES_EXTRA];
  const text = phrases.reduce((all, [from, to]) => all.replace(from, to), plain(sentence).join(' '));
  let list = text.split(' ').map((word) => same.reduce((w, [from, to]) => w.replace(from, to), word));
  const main = list.filter((w) => !extra.has(w));
  if (main.length > 0) list = main;
  // a small word belongs to the next one: "Tom ayuda a su padre" is not "Su padre ayuda a Tom", "A nagy kutya" is not "Nagy a kutya"
  const glue = lang === 'es' ? ES_GLUE : HU_GLUE;
  const parts: string[] = [];
  let open = '';
  for (const word of list) {
    open += word;
    if (glue.test(word)) continue;
    parts.push(open);
    open = '';
  }
  list = open ? [...parts, open] : parts;
  const key = (ORDERED[lang].test(sentence.toLowerCase()) ? list : list.sort()).join(' ');
  return strictAccents ? key : key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
