// success / danger / warning / tint as text (the *Text keys): 4.5:1 on the page, the card and the result boxes in every theme.
import { contrastRatio } from '@/lib/contrast';
import { mixColor } from '@/lib/mixColor';

import Colors, { RESULT_TINT } from '../Colors';
import { SKINS, isSkinId } from '../Skins';

const TEXT = ['successText', 'dangerText', 'warningText', 'tintText', 'text', 'textMuted'] as const;

describe.each(Object.entries(Colors))('%s', (key, c) => {
  const id = key.slice(0, key.lastIndexOf('-'));
  const skin = isSkinId(id) ? SKINS[id] : null;
  const boxes = skin?.soft
    ? [skin.colors[key.endsWith('-dark') ? 'dark' : 'light']?.extra?.feedbackPaper ?? c.card]
    : [c.success, c.danger].map((tone) => mixColor(tone, c.card, RESULT_TINT));

  it.each(TEXT)('%s reads on every surface', (name) => {
    for (const surface of [c.background, c.card, ...boxes]) {
      expect({ surface, text: c[name], ok: contrastRatio(c[name], surface) >= 4.5 }).toMatchObject({ ok: true });
    }
  });
});
