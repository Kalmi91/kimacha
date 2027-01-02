import { memo, type ComponentProps, type ReactNode } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { LineIcon } from '@/components/SpeakButton';
import { softCaseStyle } from '@/components/grammar/Brutal';
import { ProgressBar, themedEdgeStyle } from '@/components/grammar/Themed';
import TrackRow from '@/components/listening/TrackRow';
import { withUnderstood } from '@/components/listening/UnderstoodRow';
import TroubleCat from '@/components/TroubleCat';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { canDownload } from '@/lib/listening/audiobookFiles';
import { cancelBook, cancelPart, deleteBook, deletePart, download, refreshCatalogue, type AudiobookState, type Problem } from '@/lib/listening/audiobooks';
import { bookBytes, partKey, type Audiobook, type BookPart } from '@/lib/listening/catalogue';
import { playBook, playPart } from '@/lib/listening/player';
import { formatMegabytes } from '@/lib/neuralVoices';
import { clock } from '@/lib/speech/listening';
import { useTheme } from '@/lib/ThemeContext';

// The audiobooks of the Listening screen: the head of the section, a book (closed or open), and a part of an open book. The screen
// puts them into its list one by one, so that only the rows in sight exist: a book may have 150 parts. The rows are memo() with
// plain values, because the player and a download report twice a second.

const size = (bytes: number): string => formatMegabytes(bytes === 0 ? 0 : Math.max(bytes, 1048576));

const icon = (ios: string, name: string) => ({ ios, android: name, web: name }) as ComponentProps<typeof LineIcon>['name'];
const ICON = {
  open: icon('chevron.up', 'expand_less'),
  closed: icon('chevron.down', 'expand_more'),
  download: icon('arrow.down.circle', 'download'),
  cancel: icon('xmark', 'close'),
  delete: icon('trash', 'delete'),
};

function Button({ testID, label, onPress, main = false }: { testID: string; label: string; onPress: () => void; main?: boolean }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.button, themedEdgeStyle(g), { backgroundColor: main ? colors.tint : colors.card, borderColor: colors.border }]}
    >
      <Text style={[styles.buttonText, { color: main ? colors.onTint : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

function IconButton({ testID, label, name, onPress }: { testID: string; label: string; name: keyof typeof ICON; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
      <LineIcon name={ICON[name]} color={Colors[theme].text} size={24} />
    </Pressable>
  );
}

/** The section's title, what audiobooks cost in space, and what they take now. */
export function AudiobooksHead({ usedBytes, offline, empty }: Pick<AudiobookState, 'usedBytes' | 'offline'> & { empty: boolean }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t().listening.books;
  return (
    <View style={styles.head}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.textMuted }, softCaseStyle(g)]}>{s.title}</Text>
      <Text testID="audiobooks-note" style={[styles.small, { color: colors.textMuted }]}>{canDownload ? s.note : s.webNote}</Text>
      {canDownload && <Text testID="audiobooks-used" style={[styles.used, { color: colors.text }]}>{s.used(size(usedBytes))}</Text>}
      {offline && empty && (
        <View style={styles.trouble}>
          <TroubleCat testID="audiobooks-offline" detail={s.offline} />
          <Button testID="audiobooks-reload" label={t().trouble.retry} onPress={() => void refreshCatalogue()} />
        </View>
      )}
    </View>
  );
}

const missingOf = (book: Audiobook, onPhone: ReadonlySet<string>): BookPart[] => book.parts.filter((part) => !onPhone.has(partKey(book.id, part.id)));

export interface BookRowProps {
  book: Audiobook;
  open: boolean;
  /** The language is another one than the learner's (a book that is still on the phone). */
  foreign: boolean;
  /** Parts on the phone, and their bytes. */
  have: number;
  haveBytes: number;
  /** This book has parts in the download queue. */
  loading: boolean;
  sounding: boolean;
  /** The last trouble, when it was this book's. */
  problem: Problem | null;
  onToggle: (bookId: string) => void;
}

export const BookRow = memo(function BookRow({ book, open, foreign, have, haveBytes, loading, sounding, problem, onToggle }: BookRowProps) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const strings = t();
  const s = strings.listening.books;
  const all = book.parts.length;
  const total = bookBytes(book.parts);
  const minutes = Math.round(book.parts.reduce((sum, part) => sum + part.durationSec, 0) / 60);
  const facts = [
    foreign ? `${book.lang.toUpperCase()} ${book.level}` : book.level,
    s.parts(all),
    s.length(Math.floor(minutes / 60), minutes % 60),
    ...(canDownload ? [size(total)] : []),
  ].join(' · ');

  const askDownload = () =>
    Alert.alert(s.confirmTitle, s.confirmText(book.title, size(total - haveBytes)), [
      { text: strings.feedback.cancel, style: 'cancel' },
      { text: s.confirmYes, onPress: () => void download(book) },
    ]);
  const askDelete = () =>
    Alert.alert(s.deleteTitle, s.deleteText(book.title, size(haveBytes)), [
      { text: strings.feedback.cancel, style: 'cancel' },
      { text: s.deleteYes, style: 'destructive', onPress: () => void deleteBook(book.id) },
    ]);
  const trouble = problem && (problem.kind === 'space' ? s.space(size(problem.bytes ?? 0)) : { network: s.network, file: s.file, delete: s.deleteFailed }[problem.kind]);
  // too little space on the phone is nothing a cat could repair
  const unreachable = problem?.kind === 'network' || problem?.kind === 'file';

  return (
    <View style={[styles.book, themedEdgeStyle(g), { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Pressable testID={`audiobook-${book.id}`} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => onToggle(book.id)} style={styles.bookHead}>
        <View style={styles.bookText}>
          <Text style={[styles.title, { color: colors.text }]}>{book.title}</Text>
          {book.author !== '' && <Text style={[styles.small, { color: colors.text }]}>{book.author}</Text>}
          <Text style={[styles.small, { color: colors.textMuted }]}>{facts}</Text>
          {canDownload && (have > 0 || loading) && (
            <Text testID={`audiobook-have-${book.id}`} style={[styles.small, { color: colors.text }]}>{loading ? s.downloading(have, all) : s.have(have, all)}</Text>
          )}
        </View>
        <LineIcon name={open ? ICON.open : ICON.closed} color={colors.text} size={24} />
      </Pressable>
      {loading && <ProgressBar testID={`audiobook-progress-${book.id}`} pct={(have / all) * 100} trackColor={colors.border} fillColor={colors.tint} />}
      {trouble && unreachable && <TroubleCat testID={`audiobook-problem-${book.id}`} detail={trouble} />}
      {trouble && !unreachable && (
        <Text testID={`audiobook-problem-${book.id}`} accessibilityRole="alert" style={[styles.small, { color: colors.dangerText }]}>{trouble}</Text>
      )}
      {open && (
        <>
          {book.reader !== '' && <Text style={[styles.small, { color: colors.textMuted }]}>{s.reader(book.reader)}</Text>}
          {book.source !== '' && (
            <Text testID={`audiobook-source-${book.id}`} accessibilityRole="link" onPress={() => void Linking.openURL(book.source).catch(() => {})} style={[styles.link, { color: colors.text }]}>
              {s.source}
            </Text>
          )}
          <View style={styles.buttons}>
            {(have > 0 || !canDownload) && (
              <Button testID={`audiobook-play-${book.id}`} label={sounding ? strings.speechTab.pause : s.play} onPress={() => playBook(book.id)} main />
            )}
            {canDownload && loading && <Button testID={`audiobook-cancel-${book.id}`} label={strings.feedback.cancel} onPress={() => cancelBook(book.id)} />}
            {canDownload && !loading && have < all && (
              <Button testID={`audiobook-download-${book.id}`} label={(have > 0 ? s.downloadRest : s.download)(size(total - haveBytes))} onPress={askDownload} main={have === 0} />
            )}
            {have > 0 && <Button testID={`audiobook-delete-${book.id}`} label={s.delete(size(haveBytes))} onPress={askDelete} />}
          </View>
        </>
      )}
    </View>
  );
});

export interface PartRowProps {
  book: Audiobook;
  part: BookPart;
  status: 'missing' | 'waiting' | 'loading' | 'here';
  /** Of a part that is loading. */
  percent: number;
  current: boolean;
  sounding: boolean;
  /** How much of it the learner said they understood, in percent. */
  understood?: number;
}

export const PartRow = memo(function PartRow({ book, part, status, percent, current, sounding, understood }: PartRowProps) {
  const { theme } = useTheme();
  const s = t().listening.books;
  const key = partKey(book.id, part.id);
  let action: ReactNode;
  if (canDownload && status === 'here') {
    action = <IconButton testID={`audiobook-part-delete-${key}`} label={s.deletePart(part.title)} name="delete" onPress={() => void deletePart(book.id, part.id)} />;
  } else if (canDownload && status === 'missing') {
    action = <IconButton testID={`audiobook-part-download-${key}`} label={s.downloadPart(part.title, size(part.bytes))} name="download" onPress={() => void download(book, [part])} />;
  } else if (canDownload) {
    action = (
      <>
        <Text testID={`audiobook-part-state-${key}`} style={[styles.small, { color: Colors[theme].text }]}>{status === 'waiting' ? s.waiting : `${percent}%`}</Text>
        <IconButton testID={`audiobook-part-cancel-${key}`} label={s.cancelPart(part.title)} name="cancel" onPress={() => cancelPart(key)} />
      </>
    );
  }
  const length = clock(part.durationSec);
  return (
    <View style={styles.part}>
      <TrackRow
        testID={`audiobook-part-${key}`}
        title={part.title}
        detail={withUnderstood(canDownload ? `${length} · ${size(part.bytes)}` : length, understood)}
        current={current}
        sounding={sounding}
        playable={!canDownload || status === 'here'}
        onPress={() => playPart(book.id, key)}
        action={action}
      />
    </View>
  );
});

/** What a book's row shows of the download state. */
export function bookProgress(book: Audiobook, state: AudiobookState): Pick<BookRowProps, 'have' | 'haveBytes' | 'loading' | 'problem'> {
  const missing = missingOf(book, state.onPhone);
  return {
    have: book.parts.length - missing.length,
    haveBytes: bookBytes(book.parts) - bookBytes(missing),
    loading: state.waiting.some((key) => key.startsWith(`${book.id}/`)),
    problem: state.problem?.bookId === book.id ? state.problem : null,
  };
}

export function partProgress(book: Audiobook, part: BookPart, state: AudiobookState): Pick<PartRowProps, 'status' | 'percent'> {
  const key = partKey(book.id, part.id);
  if (state.onPhone.has(key)) return { status: 'here', percent: 100 };
  if (state.waiting[0] === key) return { status: 'loading', percent: Math.floor((state.arrived / part.bytes) * 100) };
  return { status: state.waiting.includes(key) ? 'waiting' : 'missing', percent: 0 };
}

const styles = StyleSheet.create({
  head: { gap: spacing.sm, marginTop: spacing.lg },
  heading: { fontSize: fontSize.sm, fontWeight: fontWeight.bold, textTransform: 'uppercase' },
  small: { fontSize: fontSize.sm },
  used: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  book: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, gap: spacing.sm, marginTop: spacing.sm },
  bookHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: tapTarget },
  bookText: { flex: 1, gap: spacing.xs },
  title: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  link: { fontSize: fontSize.sm, textDecorationLine: 'underline', paddingVertical: spacing.xs },
  trouble: { alignItems: 'flex-start', gap: spacing.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  button: { minHeight: tapTarget, justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  buttonText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  iconButton: { width: tapTarget, height: tapTarget, alignItems: 'center', justifyContent: 'center' },
  part: { marginLeft: spacing.md },
});
