import type { Ref } from 'react';
import { View, Pressable } from 'react-native';
import { Text } from '@/components/KText';
import { themedInkEdgeStyle } from '@/components/grammar/Themed';
import { BrutalBox } from '@/components/grammar/Brutal';
import SpeakButton from '@/components/SpeakButton';
import FitText from '@/components/FitText';
import { SkinSpeakLabel, SkinWord } from '@/components/skins/Slots';
import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { articleOptionsFor, articlePickerApplies, articleRowAppliesForPos, type ArticlePick } from '@/lib/articlePicker';
import { posOf, type PosInfo } from '@/lib/pcicPos';
import type { PcicItem, PcicTarget } from '@/data/pcic';
import { styles } from './pcicStyles';

// The question part of a typed word card, the same on every screen that asks a word (the Learn card, Practice missed
// words; rows 835-837, 661): the prompt centred with its 🔊, the part-of-speech chip and the article buttons, in every
// language pair. lib/__tests__/answerPromptScreens.test.tsx holds every typed-answer screen to it.

// Part-of-speech chip under the word, from the Spanish form (lib/pcicPos.ts).
// posOf runs only for es as the target language (the
// rule/corpus is built on Spanish word forms, it makes no sense for English as the target).
// English and Hungarian decks carry the part of speech on the card itself (FB660); a sentence never gets a chip.
export function cardPos(item: PcicItem, target: PcicTarget): PosInfo | null {
  return target === 'es' ? posOf(item) : (target === 'en' || target === 'hu') && item.kind !== 'sentence' && item.pos ? { pos: item.pos } : null;
}

// the 🔊 next to the word speaks the prompt again (added afterwards),
// with the same call as the read-aloud on opening a card.
export function PromptWord({ word, lang, onSpeak, maxLines = 3, rowRef, speakTestID }: {
  word: string; lang: string; onSpeak: () => void; maxLines?: number; rowRef?: Ref<View>; speakTestID?: string;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <View ref={rowRef} collapsable={false} testID="answer-prompt" style={styles.wordRow}>
      {/* a long word / sentence ("reason (justification)", "they are
          going to arrive") with a font size that depends on its length and a shrinking width;
          without this the native row extended beyond the card and its left edge was clipped. */}
      <SkinWord word={word} lang={lang}>
        <FitText variant="word" base={32} maxLines={maxLines} reserve={150} style={[styles.frontText, { color: colors.text }]}>
          {word}
        </FitText>
      </SkinWord>
      {/* the senior theme puts a text label under the 🔊 (SkinSpeakLabel). */}
      <View style={{ alignItems: 'center' }}>
        <SpeakButton testID={speakTestID} onPress={onSpeak} style={styles.speakBtn} iconStyle={styles.speakIcon} />
        <SkinSpeakLabel />
      </View>
    </View>
  );
}

export function PosChip({ pos }: { pos: PosInfo }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  return (
    <View testID="learn-pos" style={[styles.posChip, { backgroundColor: colors.background }, themedInkEdgeStyle(g)]}>
      <Text style={[styles.posChipText, { color: colors.tabIconDefault }]}>
        {pos.gender ? `${s.pos[pos.pos]} · ${pos.gender}` : s.pos[pos.pos]}
      </Text>
    </View>
  );
}

// article button row from the Learn tab, ⊘ is the default.
// Addition: on PCIC the chip already shows when it is not a noun, so the
// row appears only for noun/unknown part of speech (lib/articlePicker.ts).
// It appears for the languages with an article set (es, de).
export function ArticleRow({ item, target, answerText, pick, onPick, disabled }: {
  item: PcicItem; target: PcicTarget; answerText: string | undefined; pick: ArticlePick; onPick: (pick: ArticlePick) => void; disabled: boolean;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  // German decks carry the part of speech on the card itself: only a noun (or an unknown) gets the der / die / das row.
  const rowPos = target === 'de' ? (item.pos ? { pos: item.pos } : null) : cardPos(item, target);
  if (!(articleOptionsFor(target).length > 0 &&
    articlePickerApplies(target, item.kind !== 'sentence', answerText) &&
    articleRowAppliesForPos(rowPos))) return null;
  return (
    <View style={styles.articleRow}>
      {([...articleOptionsFor(target), ''] as ArticlePick[]).map((opt) => {
        const active = pick === opt;
        if (g.brutal) {
          return (
            <BrutalBox
              key={opt || 'none'}
              fill={active ? 'a' : 'paper'}
              offset={2}
              disabled={disabled}
              onPress={() => onPick(active ? '' : opt)}
              style={disabled ? styles.brutalDim : undefined}
              boxStyle={styles.brutalArticle}
              accessibilityLabel={opt || 'sin artículo'}
            >
              <Text style={[styles.articleChipText, { color: active ? g.onFill : g.ink, fontWeight: '500' }]}>{opt || '⊘'}</Text>
            </BrutalBox>
          );
        }
        return (
          <Pressable
            key={opt || 'none'}
            disabled={disabled}
            onPress={() => onPick(active ? '' : opt)}
            style={[
              styles.articleChip,
              { backgroundColor: active ? colors.tint : colors.background, opacity: disabled ? 0.6 : 1 },
            ]}
            accessibilityLabel={opt || 'sin artículo'}
          >
            <Text style={[styles.articleChipText, { color: active ? colors.background : colors.text }]}>
              {opt || '⊘'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
