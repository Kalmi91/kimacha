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
  [/\b(légy|legyen|legyél) szíves\b/g, 'kérlek'], [/\bköszönöm szépen\b|\bnagyon köszönöm\b/g, 'nagyon köszi'], [/\bminden nap\b/g, 'mindennap'], [/\begy kis\b/g, 'kis'],
];
const HU: Same = [
  [/^az$/, 'a'], [/^(anyukáj|édesanyj)/, 'anyj'], [/^(apukáj|édesapj)/, 'apj'], [/^(édesanyá|anyuká)/, 'anyá'], [/^anyu(ka)?$/, 'anya'], [/^(édesapá|apuká)/, 'apá'], [/^apu(ka)?$/, 'apa'], [/^nagymam([aá])/, 'nagyany$1'], [/^nagyi(m?)$/, 'nagyanyá$1'], [/^nagypap([aá])/, 'nagyap$1'],
  [/^kocsi/, 'autó'], [/^(kaja|ennivaló)$/, 'étel'], [/^kajá/, 'étele'], [/^suli$/, 'iskola'], [/^üzlet$/, 'bolt'], [/^hotel$/, 'szálloda'], [/^hotelt$/, 'szállodát'], [/^(mosdó|wc|toalett)$/, 'vécé'], [/^parti$/, 'buli'],
  [/^szülinap/, 'születésnap'], [/^fotó(m?)$/, 'fénykép$1'], [/^gép(em|e|ünk)?$/, 'számítógép$1'], [/^kerékpár$/, 'bicikli'], [/^doktor/, 'orvos'], [/^burgonya$/, 'krumpli'], [/^gyermek/, 'gyerek'], [/^újra$|^ismét$/, 'megint'],
  [/^laksz$/, 'élsz'], [/^lakik$/, 'él'], [/^lakom$/, 'élek'], [/^lakunk$/, 'élünk'], [/^laknak$/, 'élnek'], [/^laktok$/, 'éltek'],
  [/^vásárolok$/, 'veszek'], [/^vásárol$/, 'vesz'], [/^akarok$/, 'szeretnék'], [/^akar$/, 'szeretne'], [/^akarnak$/, 'szeretnének'], [/^akarlak$/, 'szeretnélek'], [/^imád/, 'szeret'],
  [/^piszkos/, 'koszos'], [/^idős$/, 'öreg'], [/^gyönyörű$/, 'szép'], [/^kicsi$|^pici$/, 'kis'], [/^egyszerű$/, 'könnyű'], [/^helló$|^szervusz$|^hello$|^sziasztok$/, 'szia'], [/^köszönöm$|^kösz$/, 'köszi'], [/^kérem$|^légyszi$/, 'kérlek'], [/^viszlát$/, 'viszontlátásra'],
  [/^iszom$/, 'iszok'], [/^eszem$/, 'eszek'], [/^alszom$/, 'alszok'], [/^dolgozom$/, 'dolgozok'], [/^sose$|^sosem$|^sohasem$|^soha$/, 'soha'], [/^odakint$|^kinn$/, 'kint'], [/^itthon$/, 'otthon'], [/^hova$/, 'hová'],
];
/** Said or left out, the sentence is the same ("Én fáradt vagyok.", "Egy levelet ír.", "Nyitva van az ajtó."). */
const HU_EXTRA = new Set(['én', 'te', 'ő', 'ti', 'ők', 'egy', 'van', 'éppen', 'épp']);
const ES: Same = [
  [/^(coche|auto)$/, 'carro'], [/^(celular|móvil)$/, 'teléfono'], [/^(camión|bus)$/, 'autobús'], [/^bici$/, 'bicicleta'], [/^(mamá)$/, 'madre'], [/^(papá)$/, 'padre'], [/^(cuarto|recámara)$/, 'habitación'], [/^(comienza)$/, 'empieza'], [/^comienzo$/, 'empiezo'],
  [/^(tomo)$/, 'bebo'], [/^(toma)$/, 'bebe'], [/^(tomas)$/, 'bebes'], [/^(chamarra)$/, 'chaqueta'], [/^(gafas)$/, 'lentes'], [/^(diario)$/, 'periódico'], [/^(profesor)$/, 'maestro'], [/^(profesora)$/, 'maestra'], [/^(doctor)$/, 'médico'], [/^(doctora)$/, 'médica'],
  [/^(lind|hermos|bell)([oa]s?)$/, 'bonit$2'], [/^marido$/, 'esposo'], [/^(allá|ahí)$/, 'allí'], [/^acá$/, 'aquí'], [/^(apartamento)$/, 'departamento'], [/^(camarero)$/, 'mesero'], [/^zumo$/, 'jugo'], [/^(nevera|frigorífico)$/, 'refrigerador'],
  [/^(patatas)$/, 'papas'], [/^(ordenador)$/, 'computadora'], [/^(billetes?|entradas?)$/, 'boletos'], [/^boleto$/, 'boletos'], [/^quizá$/, 'quizás'], [/^(lento)$/, 'despacio'], [/^(bolso)$/, 'bolsa'], [/^(contento)$/, 'feliz'], [/^(marrón)$/, 'café'],
];
const ES_EXTRA = new Set(['yo', 'tú', 'nosotros', 'nosotras', 'usted', 'ustedes']);
const ES_GLUE = /^(a|al|de|del|con|sin|en|para|por|mi|tu|su|mis|tus|sus|el|la|los|las|un|una|no|muy)$/;

/** What the sentence says, whatever its order: equal keys are the same answer. */
export function ownKey(sentence: string, lang: 'hu' | 'es', strictAccents: boolean): string {
  const [phrases, same, extra] = lang === 'hu' ? [HU_PHRASE, HU, HU_EXTRA] : [[] as Same, ES, ES_EXTRA];
  const text = phrases.reduce((all, [from, to]) => all.replace(from, to), plain(sentence).join(' '));
  let list = text.split(' ').map((word) => same.reduce((w, [from, to]) => w.replace(from, to), word));
  const main = list.filter((w) => !extra.has(w));
  if (main.length > 0) list = main;
  if (lang === 'es') {
    // a small word belongs to the next one: "Tom ayuda a su padre" is not "Su padre ayuda a Tom"
    const parts: string[] = [];
    let open = '';
    for (const word of list) {
      open += word;
      if (ES_GLUE.test(word)) continue;
      parts.push(open);
      open = '';
    }
    list = open ? [...parts, open] : parts;
  }
  const key = list.sort().join(' ');
  return strictAccents ? key : key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
