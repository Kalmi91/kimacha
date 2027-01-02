import { type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { LineIcon } from '@/components/SpeakButton';
import { Card } from '@/components/grammar/Brutal';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import SeekBar from '@/components/listening/SeekBar';
import UnderstoodRow from '@/components/listening/UnderstoodRow';
import TroubleCat from '@/components/TroubleCat';
import RateChips from '@/components/speech/RateChips';
import SpeedBar from '@/components/speech/SpeedBar';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { SKIP_SEC, next, previous, saveRate, seek, setRate, skip, toggle, type ListeningState } from '@/lib/listening/player';
import { useSkin } from '@/lib/useSkin';
import { useTheme } from '@/lib/ThemeContext';

const ICON = {
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause', web: 'pause' },
  previous: { ios: 'backward.end.fill', android: 'skip_previous', web: 'skip_previous' },
  next: { ios: 'forward.end.fill', android: 'skip_next', web: 'skip_next' },
} as const satisfies Record<string, ComponentProps<typeof LineIcon>['name']>;

// What is playing now, and its controls.
export default function PlayerCard({ player }: { player: ListeningState }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const { look } = useSkin().skin;
  const s = t();
  const sx = s.listening;
  const track = player.tracks[player.index];
  const isLast = player.index + 1 >= player.tracks.length;

  const control = (id: string, label: string, face: keyof typeof ICON | string, onPress: () => void, disabled = false) => {
    const main = id === 'play';
    const ink = main ? colors.onTint : colors.text;
    const icon = face in ICON ? ICON[face as keyof typeof ICON] : null;
    return (
      <Pressable
        testID={`listening-${id}`}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={[
          styles.button,
          themedEdgeStyle(g),
          { backgroundColor: main ? colors.tint : colors.card, borderColor: colors.border },
          main && styles.main,
          disabled && styles.disabled,
        ]}
      >
        {icon ? <LineIcon name={icon} color={ink} size={main ? 32 : 24} /> : <Text style={[styles.skip, { color: ink }]}>{face}</Text>}
      </Pressable>
    );
  };

  return (
    <Card testID="listening-player" classicStyle={styles.card} boxStyle={styles.box}>
      <View>
        <Text testID="listening-now" style={[styles.title, { color: colors.text }]}>{track.title}</Text>
        <Text style={[styles.detail, { color: colors.textMuted }]}>{track.bookTitle === track.title ? track.level : `${track.level} · ${track.bookTitle}`}</Text>
      </View>
      <SeekBar position={player.position} duration={player.duration} onSeek={seek} />
      <View style={styles.controls}>
        {control('previous', sx.previous, 'previous', previous)}
        {control('back', sx.back(SKIP_SEC), `−${SKIP_SEC}`, () => skip(-SKIP_SEC))}
        {control('play', player.playing ? s.speechTab.pause : s.speechTab.play, player.playing ? 'pause' : 'play', toggle)}
        {control('forward', sx.forward(SKIP_SEC), `+${SKIP_SEC}`, () => skip(SKIP_SEC))}
        {control('next', sx.next, 'next', next, isLast)}
      </View>
      {player.failed && <TroubleCat testID="listening-failed" detail={sx.failed} />}
      {look ? (
        <SpeedBar value={player.rate} onChange={setRate} onCommit={saveRate} />
      ) : (
        <RateChips
          value={player.rate}
          onChoose={(rate) => {
            setRate(rate);
            saveRate();
          }}
        />
      )}
      {player.bookId !== null && <UnderstoodRow understood={player.understood} track={track} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  // no radius: a boxed look brings its own corner
  box: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  detail: { fontSize: fontSize.sm },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  button: { width: tapTarget, height: tapTarget, borderRadius: radius.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  main: { width: tapTarget + spacing.lg, height: tapTarget + spacing.lg },
  disabled: { opacity: 0.4 },
  skip: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});
