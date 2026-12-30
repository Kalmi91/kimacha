// The two modes of the Sentences tab (components/sentences/SentenceModes.tsx).
import type en from '../en/sentenceModes';

const hu: typeof en = {
  sentenceModes: {
    stream: 'Mondatok',
    talk: 'Beszélgetés',
    modesLabel: 'Mondatgyakorlás',
    typeEs: 'Írd ide a mondatot spanyolul',
    typeEn: 'Írd ide a mondatot angolul',
    typeHu: 'Írd ide a mondatot magyarul',
    typeDe: 'Írd ide a mondatot németül',
    answerEs: 'Válaszolj spanyolul',
    answerHu: 'Válaszolj magyarul',
    answerDe: 'Válaszolj németül',
    answerEn: 'Válaszolj angolul',
    newWord: 'Új szó',
    again: 'Most egy hasonló mondat jön azzal a szóval, amit elrontottál',
    sameAgain: 'Most még egyszer ugyanaz a mondat jön',
    score: (right: number, all: number) => `${all} válaszból ${right} jó`,
    review: 'Ismétlés',
    forTalk: 'A következő beszélgetéshez',
    today: (n: number) => `Ma ${n} jó mondat`,
    slip: (words: string) => `Csak elütés, így is jó. Helyesen: ${words}`,
    // shown when the two forms were mixed up (lib/sentenceGrammar.ts)
    rules: {
      'ser-estar': 'soy, es: ki vagy mi valaki, milyen. estoy, está: hol van, vagy hogy van most.',
      'hay-estar': 'hay: van valami valahol. está: hol van egy bizonyos dolog.',
      'tener-estar': 'tengo: éhség, szomjúság, fázás, álmosság, életkor. estoy: hogy vagy most (cansado, triste).',
      'muy-mucho': 'muy: melléknév vagy határozó előtt (muy grande). mucho: főnévvel vagy igével (mucho trabajo, trabajo mucho).',
      'gusta-gustan': 'gusta: egy dolog vagy egy tevékenység. gustan: több dolog.',
      'por-para': 'por: ok, csere, valamin át. para: cél, kinek szól, határidő.',
      'saber-conocer': 'sé: tény, vagy amit meg tudsz csinálni. conozco: ember, hely vagy dolog, amit ismersz.',
      'personal-a': 'Ember előtt ott az a (veo a Ana), tárgy előtt nincs (veo la casa).',
      'pasado': 'comí: egyszer megtörtént és vége. comía: régen így volt, vagy éppen folyt.',
      'ban-ba': '-ban, -ben: hol van. -ba, -be: hova megy.',
      'van-nincs': 'van: létezik, ott van. nincs: a tagadása (sosem „nem van”).',
      'ok-om': '-ok, -ek, -ök: valami általában (kérek egy kávét). -om, -em, -öm: egy bizonyos dolog (kérem a kávét).',
      'der-die-das': 'A névelő a szóhoz tartozik: a főnévvel együtt tanuld meg.',
      'nicht-kein': 'kein: névelő nélküli vagy ein névelős főnév előtt. nicht: minden másnál.',
      'dem-den': 'im, auf dem: hol van. ins, auf den: hova megy.',
      'a-an': 'an: magánhangzóval kezdődő hang előtt (an apple). a: a többi előtt (a dog).',
      'do-does': 'does: he, she és it mellett. do: mindenki másnál.',
      'in-on-at': 'in: valamiben, hónap, év. on: valamin, nap. at: egy ponton, óra.',
    },
    talkDone: 'Vége a beszélgetésnek',
    nextTalk: 'Következő beszélgetés',
    empty: 'Még nincs miből mondatot építeni. Előbb tanulj meg néhány szót',
  },
};

export default hu;
