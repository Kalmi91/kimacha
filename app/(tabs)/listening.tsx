import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { Card, softCaseStyle } from '@/components/grammar/Brutal';
import { ProgressBar } from '@/components/grammar/Themed';
import { AudiobooksHead, BookRow, PartRow, bookProgress, partProgress } from '@/components/listening/Audiobooks';
import { ListenChoice, ListenPartHead } from '@/components/listening/ListenChoice';
import PlayerCard from '@/components/listening/PlayerCard';
import ListenTasks, { useAndroidBack, useListenTasks } from '@/components/listening/ListenTasks';
import TrackRow from '@/components/listening/TrackRow';
import LevelRow from '@/components/speech/LevelRow';
import SpeechListen from '@/components/speech/SpeechListen';
import { SkinBackdrop } from '@/components/skins/Slots';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { pairOf } from '@/lib/languagePair';
import { useLearner } from '@/lib/learner';
import { openAudiobooks, useAudiobooks } from '@/lib/listening/audiobooks';
import { partKey, type Audiobook, type BookPart } from '@/lib/listening/catalogue';
import { booksFor, tracksOf, type Track } from '@/lib/listening/library';
import { openListening, playRecording, useListening } from '@/lib/listening/player';
import { DAILY_GOAL_SEC, secondsToday } from '@/lib/listening/progress';
import ScreenFeedback from '@/lib/screenFeedback';
import { clock } from '@/lib/speech/listening';
import { useTheme } from '@/lib/ThemeContext';
import { useScreenLoad } from '@/lib/useScreenLoad';

type Item =
  | { key: string; kind: 'books' }
  | { key: string; kind: 'book'; book: Audiobook }
  | { key: string; kind: 'part'; book: Audiobook; part: BookPart }
  | { key: string; kind: 'short' }
  | { key: string; kind: 'recording'; track: Track; index: number };

const RecordingRow = memo(function RecordingRow({ track, index, current, sounding }: { track: Track; index: number; current: boolean; sounding: boolean }) {
  return (
    <TrackRow
      testID={`listening-track-${track.id}`}
      title={track.title}
      detail={track.durationSec > 0 ? clock(track.durationSec) : ''}
      current={current}
      sounding={sounding}
      onPress={() => playRecording(index)}
    />
  );
});

/** C2 books stand with the C1 ones: the level row ends there. */
const rowLevel = (level: string): string => (level === 'C2' ? 'C1' : level);

// The Listening tab opens on the day's 60 minutes and two ways on: the recordings with questions, and the long ones, which are only
// listened to (the audiobooks of the chosen level, closed at first, and the app's own recordings of it, without their questions).
// Both use the same level. The player itself is lib/listening/player.ts and the downloads are lib/listening/audiobooks.ts:
// leaving this screen stops neither.
export default function ListeningScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  const { refresh, target } = useLearner();
  const player = useListening();
  const audiobooks = useAudiobooks();
  const tasks = useListenTasks();
  const [part, setPart] = useState<'home' | 'questions' | 'long'>('home');
  const toHome = useCallback(() => setPart('home'), [setPart]);
  useAndroidBack(part !== 'home' && !tasks.open, toHome);
  // the recordings (of a language pair) during which the player was used
  const [begun, setBegun] = useState<readonly Track[] | null>(null);
  const [openBooks, setOpenBooks] = useState<ReadonlySet<string>>(new Set());

  const load = useCallback(async () => {
    const learner = await refresh(['direction']);
    // first what is on the phone: the player may have to go on in a book
    await openAudiobooks();
    await openListening(tracksOf(booksFor(learner.target, t().speechTab)));
  }, [refresh]);
  useScreenLoad(load);

  const toggleBook = useCallback((id: string) => {
    setOpenBooks((open) => {
      const next = new Set(open);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const { recordings } = player;
  const { books, onPhone } = audiobooks;
  const { level } = tasks;
  const own = useMemo(() => books.filter((book) => book.lang === target), [books, target]);
  const shown = useMemo(
    () => [
      ...own.filter((book) => rowLevel(book.level) === level),
      // the books of another language that still take up space can be played and deleted here too, at every level
      ...books.filter((book) => book.lang !== target && book.parts.some((one) => onPhone.has(partKey(book.id, one.id)))),
    ],
    [own, books, onPhone, target, level],
  );
  const items = useMemo((): Item[] => {
    if (part !== 'long') return [];
    const list: Item[] = audiobooks.ready ? [{ key: 'books', kind: 'books' }] : [];
    for (const book of shown) {
      list.push({ key: `book:${book.id}`, kind: 'book', book });
      if (openBooks.has(book.id)) for (const one of book.parts) list.push({ key: `part:${partKey(book.id, one.id)}`, kind: 'part', book, part: one });
    }
    // the index is the one of the whole queue: after the last recording of a level the next level follows
    const short = recordings.flatMap((track, index): Item[] => (track.level === level ? [{ key: `track:${track.id}`, kind: 'recording', track, index }] : []));
    return short.length > 0 ? [...list, { key: 'short', kind: 'short' }, ...short] : list;
  }, [part, audiobooks.ready, shown, openBooks, recordings, level]);

  const currentId = player.tracks[player.index]?.id;
  const row = ({ item }: { item: Item }) => {
    switch (item.kind) {
      case 'books':
        return <AudiobooksHead usedBytes={audiobooks.usedBytes} offline={audiobooks.offline} empty={own.length === 0} noneAtLevel={!(audiobooks.offline && own.length === 0) && !own.some((book) => rowLevel(book.level) === level)} />;
      case 'book':
        return (
          <BookRow
            book={item.book}
            open={openBooks.has(item.book.id)}
            foreign={item.book.lang !== target}
            {...bookProgress(item.book, audiobooks)}
            sounding={player.playing && player.bookId === item.book.id}
            onToggle={toggleBook}
          />
        );
      case 'part': {
        const current = currentId === partKey(item.book.id, item.part.id);
        return <PartRow book={item.book} part={item.part} {...partProgress(item.book, item.part, audiobooks)} current={current} sounding={current && player.playing} />;
      }
      case 'short':
        return <Text accessibilityRole="header" style={[styles.level, { color: colors.textMuted }, softCaseStyle(g)]}>{s.listening.books.short}</Text>;
      case 'recording': {
        const current = currentId === item.track.id;
        return <RecordingRow track={item.track} index={item.index} current={current} sounding={current && player.playing} />;
      }
    }
  };

  const seconds = secondsToday(player.day, new Date());
  const reached = seconds >= DAILY_GOAL_SEC;
  const goalText = s.listening.goal(Math.floor(seconds / 60), DAILY_GOAL_SEC / 60);

  // The player shows once something plays or was left in the middle, and then stays (a skip while paused stands at 0 again).
  const going = player.playing || player.bookId !== null || player.position > 0;
  if (going && begun !== player.recordings) setBegun(player.recordings);
  const started = player.tracks.length > 0 && (going || begun === player.recordings);
  const empty = <Text testID="listening-empty" style={[styles.empty, { color: colors.text }]}>{s.listening.empty}</Text>;

  if (tasks.open) return <SpeechListen key={tasks.open.id} item={tasks.open} onBack={tasks.close} onFinished={tasks.finish} />;

  return (
    <View testID="listening-screen" style={[styles.screen, { backgroundColor: colors.background }]}>
      <SkinBackdrop />
      {player.ready && (
        <FlatList
          // another part starts at its top
          key={part}
          data={items}
          keyExtractor={(item) => item.key}
          renderItem={row}
          // all closed: the whole list at once; the parts of an open book come as they are scrolled to
          initialNumToRender={40}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <View style={styles.top}>
              {part === 'home' && (
                <>
                  <Card classicStyle={styles.card} boxStyle={styles.box}>
                    <View style={styles.goalRow}>
                      <Text style={[styles.goalLabel, { color: colors.text }]}>{reached ? `✓ ${s.listening.goalDone}` : s.listening.today}</Text>
                      <Text testID="listening-goal" style={[styles.goalLabel, { color: colors.text }]}>{goalText}</Text>
                    </View>
                    <ProgressBar testID="listening-goal-bar" pct={Math.min(100, (seconds / DAILY_GOAL_SEC) * 100)} trackColor={colors.border} fillColor={colors.tint} fillStyle={styles.fill} />
                  </Card>
                  <ListenChoice
                    testID="listening-choice-questions"
                    icon={{ ios: 'questionmark.circle', android: 'quiz', web: 'quiz' }}
                    title={s.speechTab.questionsSection}
                    text={s.listening.choices.questionsText}
                    onPress={() => setPart('questions')}
                  />
                  <ListenChoice
                    testID="listening-choice-long"
                    icon={{ ios: 'headphones', android: 'headphones', web: 'headphones' }}
                    title={s.listening.choices.long}
                    text={s.listening.choices.longText}
                    onPress={() => setPart('long')}
                  />
                  {started && (
                    <View style={styles.goOn}>
                      <Text accessibilityRole="header" style={[styles.level, { color: colors.textMuted }, softCaseStyle(g)]}>{s.listening.choices.goOn}</Text>
                      <PlayerCard player={player} />
                    </View>
                  )}
                </>
              )}
              {part === 'questions' && (
                <>
                  <ListenPartHead title={s.speechTab.questionsSection} onBack={toHome} />
                  {tasks.items.length > 0 ? <ListenTasks tasks={tasks} /> : empty}
                </>
              )}
              {part === 'long' && (
                <>
                  <ListenPartHead title={s.listening.choices.long} onBack={toHome} />
                  <LevelRow level={level} onLevel={tasks.chooseLevel} />
                  {started && <PlayerCard player={player} />}
                </>
              )}
            </View>
          }
        />
      )}
      <ScreenFeedback placement="header" level="-" languagePair={pairOf(target)} currentCard={`listening:${currentId ?? 'empty'}`} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.xl },
  top: { gap: spacing.lg },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  // no radius: a boxed look brings its own corner
  box: { padding: spacing.lg, gap: spacing.sm },
  goalRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  goalLabel: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  fill: { height: '100%' },
  empty: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, textAlign: 'center' },
  goOn: { gap: spacing.sm },
  level: { fontSize: fontSize.sm, fontWeight: fontWeight.bold, textTransform: 'uppercase', marginTop: spacing.lg },
});
