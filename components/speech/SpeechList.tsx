import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/KText';
import { LineIcon } from '@/components/SpeakButton';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { Card } from '@/components/grammar/Brutal';
import { accentColor, themedEdgeStyle } from '@/components/grammar/Themed';
import MariaCard from '@/components/speech/MariaCard';
import GameFrame from '@/components/practice/GameFrame';
import { PCIC_LEVELS, type PcicLevel, type PcicTarget } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { talkAvailable } from '@/lib/speech/talk/config';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { DRILL_SOURCES } from '@/lib/speech/errorDrill';
import { clock, listenTeaser, listenTitle, listeningItems } from '@/lib/speech/listening';
import { storiesOfLevel, type SpeechStory, type StoryProgress } from '@/lib/speech/stories';
import { useWideGrid } from '@/components/WideColumn';
import { PAGE, useColumnWidth } from '@/lib/useWideLayout';
import { useTheme } from '@/lib/ThemeContext';

// The first screen of the Speak tab: María's card, the level row, then three parts under their own headings: speaking (one card per
// story of the level, the drill), listening with questions (the recordings of the level; without a level row every one is listed) and
// plain listening. A finished story shows its best score, the story of an open run says "Continue". Nothing is locked.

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
  /** The ids of the listening items that have been finished once (the done tick). */
  listenDone: ReadonlySet<string>;
  onListen: (id: string) => void;
  /** Opens the speech drill from "Mis errores" (its data is read only then). */
  onDrill: () => void;
  /** Opens María's page (her card shows only where `talkAvailable()` and the target is Spanish). */
  onMaria: () => void;
  /** Her last message the learner has not seen. */
  mariaLine: string | null;
}

export default function SpeechList({ target, source, hasStories, level, onLevel, progress, openId, onOpen, listenDone, onListen, onDrill, onMaria, mariaLine }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTab;
  useColumnWidth(PAGE);
  const grid = useWideGrid();
  const recordings = listeningItems(target).filter((x) => !hasStories || x.level === level);
  const listenCard = recordings.map((listening) => (
        <Pressable key={listening.id} testID={`speech-listen-card-${listening.id}`} accessibilityRole="button" onPress={() => onListen(listening.id)}>
          <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
            <View style={styles.cardText}>
              <Text style={[styles.title, { color: colors.text }]}>{listenTitle(listening.id, sx)}</Text>
              <Text style={[styles.teaser, { color: colors.textMuted }]}>
                {listenTeaser(listening.id, target, sx)}
              </Text>
              {listening.durationSec > 0 && <Text testID={`speech-listen-length-${listening.id}`} style={[styles.teaser, { color: colors.textMuted }]}>{clock(listening.durationSec)}</Text>}
            </View>
            {listenDone.has(listening.id) && (
              <Text testID={`speech-listen-done-${listening.id}`} accessibilityLabel={sx.listenDoneA11y} style={[styles.badge, { color: colors.successText }]}>
                ✓
              </Text>
            )}
          </Card>
        </Pressable>
  ));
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
  const mariaCard = target === 'es' && talkAvailable() && <MariaCard line={mariaLine} onPress={onMaria} style={grid.wholeRow} />;
  const heading = (label: string) => <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }, grid.wholeRow]}>{label}</Text>;
  // the recordings with questions, then the plain listening (the day's minutes, every recording, the audiobooks: app/listening.tsx)
  const listening = (
    <>
      {listenCard.length > 0 && heading(sx.questionsSection)}
      {listenCard}
      {heading(t().listening.title)}
      <Pressable testID="speech-just-listen" accessibilityRole="link" onPress={() => router.push('/listening')}>
        <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
          <LineIcon name={{ ios: 'headphones', android: 'headphones', web: 'headphones' }} color={colors.text} size={28} />
          <View style={styles.cardText}>
            <Text style={[styles.title, { color: colors.text }]}>{sx.justListenTitle}</Text>
            <Text style={[styles.teaser, { color: colors.textMuted }]}>{sx.justListenTeaser}</Text>
          </View>
        </Card>
      </Pressable>
    </>
  );
  const frame = { testID: 'speech-screen', target, currentCard: 'speech-list', hideLevelCounter: true } as const;

  if (!hasStories) {
    return (
      <GameFrame {...frame}>
        <View style={[styles.box, grid.box]}>
          {mariaCard}
          {drillCard}
          {listenCard.length === 0 && !drillCard && <Text testID="speech-empty-language" style={[styles.empty, { color: colors.textMuted }, grid.wholeRow]}>{sx.emptyLanguage}</Text>}
          {listening}
        </View>
      </GameFrame>
    );
  }

  const stories: readonly SpeechStory[] = storiesOfLevel(target, level, source);
  return (
    <GameFrame {...frame}>
      <View style={[styles.box, grid.box]}>
        {mariaCard}
        <View testID="speech-levels" accessibilityLabel={sx.levelPickerLabel} style={[styles.levels, grid.wholeRow]}>
          {PCIC_LEVELS.map((l) => {
            const selected = l === level;
            return (
              <Pressable
                key={l}
                testID={`speech-level-${l}`}
                accessibilityRole="button"
                accessibilityLabel={sx.levelOptionA11y(l)}
                accessibilityState={{ selected }}
                onPress={() => onLevel(l)}
                style={[
                  styles.chip,
                  themedEdgeStyle(g),
                  { backgroundColor: selected ? colors.tint : colors.card, borderColor: selected ? colors.tint : colors.border },
                ]}
              >
                <Text style={[styles.chipText, { color: selected ? colors.onTint : colors.text }]}>{l}</Text>
              </Pressable>
            );
          })}
        </View>
        {(stories.length > 0 || drillCard) && heading(sx.speakSection)}
        {stories.length === 0 && recordings.length === 0 && <Text testID="speech-empty-level" style={[styles.emptyLevel, { color: colors.textMuted }]}>{sx.emptyLevel}</Text>}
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
        {listening}
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.md },
  levels: { flexDirection: 'row', gap: spacing.sm },
  chip: { flex: 1, minHeight: tapTarget, borderRadius: radius.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  card: { borderRadius: radius.lg, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  brutalCard: { padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardText: { flex: 1, gap: spacing.xs },
  title: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  teaser: { fontSize: fontSize.sm },
  badge: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  heading: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, marginTop: spacing.md },
  empty: { fontSize: fontSize.md, textAlign: 'center' },
  emptyLevel: { fontSize: fontSize.sm, textAlign: 'center', paddingVertical: spacing.lg },
});
