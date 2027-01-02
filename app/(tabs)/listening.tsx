import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { Card, softCaseStyle } from '@/components/grammar/Brutal';
import { ProgressBar } from '@/components/grammar/Themed';
import { AudiobooksHead, BookRow, PartRow, bookProgress, partProgress } from '@/components/listening/Audiobooks';
import { withUnderstood } from '@/components/listening/UnderstoodRow';
import PlayerCard from '@/components/listening/PlayerCard';
import ListenTasks, { useListenTasks } from '@/components/listening/ListenTasks';
import TrackRow from '@/components/listening/TrackRow';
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
import { booksFor, byLevel, tracksOf, type Track } from '@/lib/listening/library';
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
  | { key: string; kind: 'level'; level: string }
  | { key: string; kind: 'recording'; track: Track; index: number };

const RecordingRow = memo(function RecordingRow({ track, index, current, sounding, understood }: { track: Track; index: number; current: boolean; sounding: boolean; understood?: number }) {
  return (
    <TrackRow
      testID={`listening-track-${track.id}`}
      title={track.title}
      detail={withUnderstood(track.durationSec > 0 ? clock(track.durationSec) : '', understood)}
      current={current}
      sounding={sounding}
      onPress={() => playRecording(index)}
    />
  );
});

// The Listening tab: the day's 60 minutes, the player, the recordings with questions of the chosen level (one opens over the list),
// the audiobooks (closed at first) and the app's own recordings, easy level first. The player itself is lib/listening/player.ts and the downloads are lib/listening/audiobooks.ts:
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
  const shown = useMemo(() => {
    const own = books.filter((book) => book.lang === target);
    // the books of another language that still take up space can be played and deleted here too
    return [...own, ...books.filter((book) => book.lang !== target && book.parts.some((part) => onPhone.has(partKey(book.id, part.id))))];
  }, [books, onPhone, target]);
  const hasSection = audiobooks.ready && (shown.length > 0 || audiobooks.offline);
  const items = useMemo((): Item[] => {
    const list: Item[] = hasSection ? [{ key: 'books', kind: 'books' }] : [];
    for (const book of shown) {
      list.push({ key: `book:${book.id}`, kind: 'book', book });
      if (openBooks.has(book.id)) for (const part of book.parts) list.push({ key: `part:${partKey(book.id, part.id)}`, kind: 'part', book, part });
    }
    let index = 0;
    for (const group of byLevel(recordings)) {
      list.push({ key: `level:${group.level}`, kind: 'level', level: group.level });
      for (const track of group.tracks) list.push({ key: `track:${track.id}`, kind: 'recording', track, index: index++ });
    }
    return list;
  }, [hasSection, shown, openBooks, recordings]);

  const { percents } = player.understood;
  const currentId = player.tracks[player.index]?.id;
  const row = ({ item }: { item: Item }) => {
    switch (item.kind) {
      case 'books':
        return <AudiobooksHead usedBytes={audiobooks.usedBytes} offline={audiobooks.offline} empty={shown.length === 0} />;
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
        return <PartRow book={item.book} part={item.part} {...partProgress(item.book, item.part, audiobooks)} current={current} sounding={current && player.playing} understood={percents[partKey(item.book.id, item.part.id)]} />;
      }
      case 'level':
        return <Text accessibilityRole="header" style={[styles.level, { color: colors.textMuted }, softCaseStyle(g)]}>{item.level}</Text>;
      case 'recording': {
        const current = currentId === item.track.id;
        return <RecordingRow track={item.track} index={item.index} current={current} sounding={current && player.playing} understood={percents[item.track.id]} />;
      }
    }
  };

  const seconds = secondsToday(player.day, new Date());
  const reached = seconds >= DAILY_GOAL_SEC;
  const goalText = s.listening.goal(Math.floor(seconds / 60), DAILY_GOAL_SEC / 60);

  if (tasks.open) return <SpeechListen key={tasks.open.id} item={tasks.open} onBack={tasks.close} onFinished={tasks.finish} />;

  return (
    <View testID="listening-screen" style={[styles.screen, { backgroundColor: colors.background }]}>
      <SkinBackdrop />
      {player.ready && (
        <FlatList
          data={items}
          keyExtractor={(item) => item.key}
          renderItem={row}
          // all closed: the whole list at once; the parts of an open book come as they are scrolled to
          initialNumToRender={40}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <View style={styles.top}>
              <Card classicStyle={styles.card} boxStyle={styles.box}>
                <View style={styles.goalRow}>
                  <Text style={[styles.goalLabel, { color: colors.text }]}>{reached ? `✓ ${s.listening.goalDone}` : s.listening.today}</Text>
                  <Text testID="listening-goal" style={[styles.goalLabel, { color: colors.text }]}>{goalText}</Text>
                </View>
                <ProgressBar testID="listening-goal-bar" pct={Math.min(100, (seconds / DAILY_GOAL_SEC) * 100)} trackColor={colors.border} fillColor={colors.tint} fillStyle={styles.fill} />
              </Card>
              {player.tracks.length > 0 ? (
                <PlayerCard player={player} />
              ) : (
                shown.length === 0 && <Text testID="listening-empty" style={[styles.empty, { color: colors.text }]}>{s.listening.empty}</Text>
              )}
              <ListenTasks tasks={tasks} />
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
  level: { fontSize: fontSize.sm, fontWeight: fontWeight.bold, textTransform: 'uppercase', marginTop: spacing.lg },
});
