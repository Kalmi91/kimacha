import { t } from '@/lib/i18n';
import type { LearnTipId } from '@/lib/learnTips';

// The tip text with the button labels the learner really sees on the typing card: Check (docked button before the
// answer) and the docked "Next → <suggested grade>" button after a wrong one.
export function learnTipBody(tip: LearnTipId): string {
  const s = t();
  if (tip === 'levelChip') return s.learnTips.levelChip.body;
  if (tip === 'abc') return s.learnTips.abc.body;
  return tip === 'firstCard' ? s.learnTips.firstCard.body(s.card.check) : s.learnTips.afterWrong.body(s.pcic.next(s.pcic.again));
}
