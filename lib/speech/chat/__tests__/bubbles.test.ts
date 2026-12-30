import { sayLines, tooHard } from '../level';
import { parseChatReply } from '../reply';
import { newChat, replan, unreadLine } from '../session';
import { dayAt } from '../openers';

const NOW = new Date(2026, 4, 1, 18, 0).getTime();

describe('her turn as short messages', () => {
  it('is one message per line, trimmed, without the empty ones', () => {
    expect(sayLines(' Ay, no \n\n  ¿y tu gato?  \n')).toEqual(['Ay, no', '¿y tu gato?']);
    expect(parseChatReply({ say: ' Ay, no \n\n  ¿y tu gato?  ' })?.say).toBe('Ay, no\n¿y tu gato?');
  });

  it('needs no question and allows one, not two', () => {
    expect(tooHard('Ay, no\nqué calor', 'A1')).toEqual([]);
    expect(tooHard('Ay, no\n¿y tu gato?', 'A1')).toEqual([]);
    expect(tooHard('¿Sí?\n¿Cuándo?', 'A1')).toEqual(['there must be at most one question']);
  });

  it('takes three messages, not four', () => {
    expect(tooHard('uno\ndos\ntres', 'A1')).toEqual([]);
    expect(tooHard('uno\ndos\ntres\ncuatro', 'A1')).toEqual(['more than 3 messages']);
  });

  it('counts the words of a sentence per line', () => {
    expect(tooHard('uno dos tres cuatro cinco\nseis siete ocho nueve', 'A1')).toEqual([]);
  });

  it('shows the preview as one line', () => {
    const s = replan(newChat(), 'A1', NOW, ['Ay, no\nqué calor']);
    expect(unreadLine(s, dayAt(NOW, 1))).toBe('Ay, no qué calor');
  });
});
