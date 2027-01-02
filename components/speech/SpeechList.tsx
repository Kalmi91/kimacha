import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { Card } from '@/components/grammar/Brutal';
import { accentColor } from '@/components/grammar/Themed';
import LevelRow from '@/components/speech/LevelRow';
import MariaCard from '@/components/speech/MariaCard';
import GameFrame from '@/components/practice/GameFrame';
import type { PcicLevel, PcicTarget } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { talkAvailable } from '@/lib/speech/talk/config';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { DRILL_SOURCES } from '@/lib/speech/errorDrill';
import { storiesOfLevel, type SpeechStory, type StoryProgress } from '@/lib/speech/stories';
import { useWideGrid } from '@/components/WideColumn';
import { PAGE, useColumnWidth } from '@/lib/useWideLayout';
import { useTheme } from '@/lib/ThemeContext';

// The first screen of the Speak tab: María's card, the level row, one card per story of the level and the drill. A finished story shows its best score, the story of an open run says "Continue". Nothing is locked.

interface Props {
  target: PcicTarget;
  source: Lang;
  /** The direction has stories at all (the level row filters them); without any there is no level row. */
  hasStories: boolean;
  level: PcicLevel;
  onLevel: (level: PcicLevel) => void;
  progress: ReadonlyMap<string, StoryProgress>;
  /** The story that has an open run. */
  openId: string | null;
  onOpen: (id: string) => void;
  /** Opens the speech drill from "Mis errores" (its data is read only then). */
  onDrill: () => void;
  /** Opens María's page (her card shows only where `talkAvailable()` and the target is Spanish). */
  onMaria: () => void;
  onArnold: () => void;
  /** Her last message the learner has not seen. */
  mariaLine: string | null;
  arnoldLine: string | null;
}

export default function SpeechList({ target, source, hasStories, level, onLevel, progress, openId, onOpen, onDrill, onMaria, onArnold, mariaLine, arnoldLine }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTab;
  useColumnWidth(PAGE);
  const grid = useWideGrid();
  const dx = t().errorDrill;
  const drillCard = target === 'es' && DRILL_SOURCES.includes(source) && (
    <Pressable testID="speech-drill-card" accessibilityRole="button" onPress={onDrill}>
      <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
        <View style={styles.cardText}>
          <Text style={[styles.title, { color: colors.text }]}>{dx.title}</Text>
          <Text style={[styles.teaser, { color: colors.textMuted }]}>{dx.teaser}</Text>
        </View>
      </Card>
    </Pressable>
  );
  const mariaCard = target === 'es' && talkAvailable() && (
    <>
      <MariaCard line={mariaLine} onPress={onMaria} style={grid.wholeRow} />
      <MariaCard who="arnold" line={arnoldLine} onPress={onArnold} style={grid.wholeRow} />
    </>
  );
  const frame = { testID: 'speech-screen', target, currentCard: 'speech-list', hideLevelCounter: true } as const;

  if (!hasStories) {
    return (
      <GameFrame {...frame}>
        <View style={[styles.box, grid.box]}>
          {mariaCard}
          {drillCard}
          {!drillCard && <Text testID="speech-empty-language" style={[styles.empty, { color: colors.textMuted }, grid.wholeRow]}>{sx.emptyLanguage}</Text>}
        </View>
      </GameFrame>
    );
  }

  const stories: readonly SpeechStory[] = storiesOfLevel(target, level, source);
  return (
    <GameFrame {...frame}>
      <View style={[styles.box, grid.box]}>
        {mariaCard}
        <LevelRow level={level} onLevel={onLevel} style={grid.wholeRow} />
        {stories.length === 0 && <Text testID="speech-empty-level" style={[styles.emptyLevel, { color: colors.textMuted }]}>{sx.emptyLevel}</Text>}
        {stories.map((story) => {
          const best = progress.get(story.id);
          return (
            <Pressable key={story.id} testID={`speech-story-${story.id}`} accessibilityRole="button" onPress={() => onOpen(story.id)}>
              <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
                <View style={styles.cardText}>
                  <Text style={[styles.title, { color: colors.text }]}>{story.title[source]}</Text>
                  <Text style={[styles.teaser, { color: colors.textMuted }]}>{story.teaser[source]}</Text>
                </View>
                {openId === story.id ? (
                  <Text testID={`speech-story-continue-${story.id}`} style={[styles.badge, { color: accentColor(g, colors.tintText) }]}>{sx.continueStory}</Text>
                ) : best ? (
                  <Text
                    testID={`speech-story-best-${story.id}`}
                    accessibilityLabel={sx.finishedA11y(best.best, best.total)}
                    style={[styles.badge, { color: colors.successText }]}
                  >
                    {`✓ ${sx.scoreChip(best.best, best.total)}`}
                  </Text>
                ) : null}
              </Card>
            </Pressable>
          );
        })}
        {drillCard}
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  brutalCard: { padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardText: { flex: 1, gap: spacing.xs },
  title: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  teaser: { fontSize: fontSize.sm },
  badge: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  empty: { fontSize: fontSize.md, textAlign: 'center' },
  emptyLevel: { fontSize: fontSize.sm, textAlign: 'center', paddingVertical: spacing.lg },
});
