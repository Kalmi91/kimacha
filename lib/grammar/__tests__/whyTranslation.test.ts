import { readdirSync, readFileSync } from 'fs';
import { trGivesAway } from '@/lib/grammar/whyTranslation';

describe('the translation of a "why" question before the answer (FB913)', () => {
  it('stays away when it names the right option only', () => {
    expect(trGivesAway('The bus runs every hour.', ['on a unit of time: every hour', 'a place', 'a tool'], 0)).toBe(true);
    expect(trGivesAway('Next year we will have more time.', ['the future → simple future', 'a closed event → simple past', 'a usual situation → present tense'], 0)).toBe(false);
    // a word that every option has tells nothing
    expect(trGivesAway('He was here in the past.', ['a habit in the past', 'one event in the past'], 0)).toBe(false);
  });

  it('most Spanish "why" questions show their translation', () => {
    const dir = 'data/games/grammar/es/';
    const items = readdirSync(dir).flatMap((f) => (JSON.parse(readFileSync(dir + f, 'utf8')).items ?? []).filter((i: { kind?: string }) => i.kind === 'why'));
    const hidden = items.filter((i) => trGivesAway(i.tr.en, i.options.map((o: { text: { en: string } }) => o.text.en), i.correctIndex));
    if (process.env.SHOW) console.log(items.length, hidden.length, hidden.slice(0, 15).map((i) => `${i.tr.en} | ${i.options[i.correctIndex].text.en}`).join('\n'));
    expect(items.length).toBeGreaterThan(500);
    expect(hidden.length / items.length).toBeLessThan(0.1);
  });
});
