// The derived Hungarian forms (2026-12-14): one block per rule, so a rule that stops working shows by name.
import { adj, has, lacks, noun, verb } from '@/test-utils/huForms';

describe('huForms, derived forms', () => {
  it('the question clitic -e: megkaptame, jövünke, vane', () => {
    has([verb('kapok'), verb('jövök'), verb('vagyok')], 'megkaptame', 'jövünke', 'vane');
    lacks([verb('kapok')], 'megkaptaae');
  });

  it('the adverbial participle -va/-ve and -ván/-vén', () => {
    has([verb('írok'), verb('török'), verb('csinálok'), verb('mondok')], 'írva', 'eltörve', 'csinálva', 'megcsinálva', 'mondván');
    lacks([verb('olvasok')], 'olvasve');
  });

  it('the frequentative -gat/-get', () => {
    has([verb('olvasok'), verb('nézek'), verb('sétálok')], 'olvasgat', 'olvasgatok', 'nézeget', 'nézegeti', 'sétálgatunk');
    lacks([verb('olvasok')], 'olvasget');
  });

  it('a linking vowel before sz and the conditional: kezdesz, mondasz, segítenék, kezdenénk', () => {
    has([verb('kezdek'), verb('mondok'), verb('segítek')], 'kezdesz', 'mondasz', 'segítenék', 'kezdenénk', 'segítene');
    lacks([verb('kezdek')], 'kezdosz');
  });

  it('the imperative of a t-stem: siess, siessetek, siessen', () => {
    has([verb('sietek')], 'siess', 'siessetek', 'siessen');
    lacks([verb('sietek')], 'siessot');
  });

  it('the past + 1st person acting on a 2nd person: tudtalak, felhívtalak', () => {
    has([verb('tudok'), verb('felhívok'), verb('látogatok')], 'tudtalak', 'felhívtalak', 'meglátogattalak');
    lacks([verb('tudok')], 'tudtalek');
  });

  it('the other stems of an irregular verb: ehet, jöhet, mehettem, hazamehettem, alvó, evő, elvittelek', () => {
    has([verb('eszem'), verb('jövök'), verb('megyek'), verb('alszom'), verb('viszek')], 'ehet', 'ehetünk', 'jöhet', 'jöhettek', 'mehettem', 'hazamehettem', 'alvó', 'evő', 'elvittelek', 'ehető');
    lacks([verb('eszem')], 'ehetm');
  });

  it('the irregular imperatives and infinitives the families lacked: legyél, jöjjek, egyek, igyak, venned', () => {
    has([verb('vagyok'), verb('jövök'), verb('eszem'), verb('iszom'), verb('veszek'), verb('megyek')], 'legyél', 'legyek', 'jöjjek', 'egyek', 'igyak', 'venned', 'mennem', 'menjél');
  });

  it('indefinite, negative and relative pronouns take the case endings of ki and mi', () => {
    has([noun('valaki'), noun('senki'), noun('semmi'), noun('aki'), noun('ami'), noun('mi')], 'valakit', 'senkivel', 'senkinek', 'semmitől', 'akinek', 'aminek', 'amiben', 'akihez', 'mire', 'mitől');
    lacks([noun('valaki')], 'valakiz');
  });

  it('the "a" + question word relatives: ahol, ahova, ahonnan', () => {
    has([noun('hol'), noun('hova'), noun('honnan')], 'ahol', 'ahova', 'ahonnan', 'sehol', 'valahova');
  });

  it('a compound numeral and the -szor/-kor of numerals: harmincegy, tizenkét, háromszor, tizenegykor', () => {
    has([noun('egy'), noun('két'), noun('három'), noun('tíz'), noun('hány')], 'harmincegy', 'tizenkét', 'háromszor', 'hányszor', 'tizenegykor');
  });

  it('the possessive "the one of" -é: tanáré, barátomé, szomszédoké, kutyáé, szüleimé', () => {
    has([noun('a tanár'), noun('a barát'), noun('a szomszéd'), noun('kutya'), noun('a szülő')], 'tanáré', 'barátomé', 'szomszédoké', 'kutyáé', 'szüleimé');
    lacks([noun('a tanár')], 'tanárzé');
  });

  it('the causative -at/-et/-tat/-tet: vágat, hozatunk, építtet, megcsináltattuk, javíttat', () => {
    has([verb('vágok'), verb('hozok'), verb('építek'), verb('csinálok'), verb('javítok')], 'vágat', 'vágatok', 'vágattak', 'hozatunk', 'építtet', 'építtetnek', 'megcsináltattuk', 'javíttat', 'levágatja');
    lacks([verb('vágok')], 'vágatz');
  });

  it('the participles -andó/-endő and -ható/-hető, plural and accusative too', () => {
    has([verb('olvasok'), verb('fizetek')], 'olvasandó', 'fizetendő', 'olvasható', 'fizethető', 'olvashatók', 'olvasandók');
    lacks([verb('olvasok')], 'olvasandő');
  });

  it('-ként: turistaként, kollégaként', () => {
    has([noun('turista'), noun('kolléga')], 'turistaként', 'kollégaként');
  });

  it('table rows: stem-changing nouns, the irregular comparatives', () => {
    has([noun('a sátor'), noun('az eper'), noun('a cukor'), noun('a titok'), noun('a dolog'), noun('a kérelem')], 'sátrat', 'sátram', 'epret', 'eprek', 'cukrot', 'titkot', 'dolga', 'dolgom', 'kérelmét');
    has([adj('lassú'), adj('szép')], 'lassabb', 'leglassabb', 'szebbé');
  });

  it('április is a back-vowel noun: áprilisban', () => {
    has([noun('április')], 'áprilisban', 'április');
  });
});
