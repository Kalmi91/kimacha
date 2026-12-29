import { useEffect, useState } from 'react';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { KText } from '@/components/KText';
import SlantFill from '@/components/SlantFill';
import { BrutalBox, type BrutalFill } from '@/components/grammar/Brutal';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import { t } from '@/lib/i18n';
import { speechBusy, speechStatus, useSpeechStatus } from '@/lib/speechStatus';

// The shared 🔊 / ⏹ button. On the brutalist palette a box matching the small
// icon buttons of the games (✕ in the GrammarDrill header, ← on the lesson page):
// BrutalBox, offset 2, paper fill, ink border + offset shadow. On the classic
// palette today's look: the caller supplies the styles (style / iconStyle / labelStyle).
// The tap flash: the theme's main colour covers the button and fades out in this many ms.
const FLASH_MS = 300;

const LINE_ICON: Record<string, SymbolViewProps['name']> = {
  '🔊': { ios: 'speaker.wave.2', android: 'volume_up', web: 'volume_up' },
  '🔉': { ios: 'speaker.wave.1', android: 'volume_down', web: 'volume_down' },
  '⏳': { ios: 'hourglass', android: 'hourglass_empty', web: 'hourglass_empty' },
  '⏹': { ios: 'stop.fill', android: 'stop', web: 'stop' },
};

type Props = {
  onPress: () => void;
  /** ⏹ instead of 🔊 (the play<->stop button of the lesson read-aloud). */
  speaking?: boolean;
  /** a different icon (e.g. 💡 on the hint button), in the same game style. */
  icon?: string;
  /** Caller-owned play state: shows 🔉 while true, else 🔊 (🐢 with `slow`). Like `icon`, it skips the internal speech-status tracking. */
  playing?: boolean;
  /** With `playing`: the idle glyph is 🐢 (the slow-speed button). */
  slow?: boolean;
  /** Label next to the icon (the "Read aloud" rows); without it, icon only. */
  label?: string;
  testID?: string;
  accessibilityLabel?: string;
  /** Classic: the Pressable's style. */
  style?: StyleProp<ViewStyle>;
  /** Classic: the icon's style. */
  iconStyle?: StyleProp<TextStyle>;
  /** The label's style (on brutalist the colour is overridden by ink). */
  labelStyle?: StyleProp<TextStyle>;
  /** Brutalist: the box's outer (layout) style. */
  brutalStyle?: StyleProp<ViewStyle>;
  /** Classic: hitSlop (px), where today's button has one. */
  hitSlop?: number;
  /** No press (e.g. the plays of a recording are used up). */
  disabled?: boolean;
  /** Fixed width and height (px) on every palette (the big round dictation / listening buttons). */
  size?: number;
  /** Brutalist: the box's fill (default paper), e.g. 'a' for the accent-filled listening button. */
  fill?: BrutalFill;
  /** Brutalist, with `size`: a circle instead of the skin's corner and a line icon instead of the emoji (the three looks' new-word cards). */
  round?: boolean;
  /** With `round`: the circle's own background and icon colour, without a frame. */
  tones?: { bg: string; icon: string };
};

/** The icon is a font glyph, which Android enlarges with the system font: divided back, so that the fixed-size button never cuts it. */
export function LineIcon({ name, color, size }: { name: SymbolViewProps['name']; color: string; size: number }) {
  const { fontScale } = useWindowDimensions();
  return <SymbolView name={name} tintColor={color} size={size / (fontScale || 1)} style={{ width: size, height: size }} />;
}

export default function SpeakButton({
  onPress,
  speaking = false,
  icon: iconOwn,
  playing,
  slow,
  label,
  testID,
  accessibilityLabel,
  style,
  iconStyle,
  labelStyle,
  brutalStyle,
  hitSlop,
  disabled,
  size,
  fill,
  round,
  tones,
}: Props) {
  const iconProp = iconOwn ?? (playing === undefined ? undefined : playing ? '🔉' : slow ? '🐢' : '🔊');
  const g = useGrammarColors();
  // The three looks draw every speaker as a line icon, everywhere.
  const { look, shape } = useSkin().skin;
  // Race day: the speakers of its word panel are slanted like its buttons.
  const slant = round && size && tones && look === 'race' ? shape.slant : undefined;
  const status = useSpeechStatus();
  const [pressedRun, setPressedRun] = useState<number | null>(null);
  const active = pressedRun === status.id && speechBusy(status.phase);
  const [flash] = useState(() => new Animated.Value(0));
  // a flash still fading must not outlive the button
  useEffect(() => () => flash.stopAnimation(), [flash]);
  const press = () => {
    onPress();
    if (!iconProp) setPressedRun(speechStatus().id);
    flash.stopAnimation();
    flash.setValue(1);
    Animated.timing(flash, { toValue: 0, duration: FLASH_MS, useNativeDriver: true }).start();
  };
  const flashLayer = (
    <Animated.View
      testID={testID ? `${testID}-flash` : undefined}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, g.brutal ? null : styles.classicFlash, slant ? null : { backgroundColor: g.a }, { opacity: flash }]}
    >
      {slant ? <SlantFill color={g.a} cut={slant} height={size} /> : null}
    </Animated.View>
  );
  const icon = iconProp ?? (speaking ? '⏹' : active ? (status.phase === 'loading' ? '⏳' : '🔉') : '🔊');
  // icon-only (no visible label): a spoken name for the screen reader.
  const a11yLabel = accessibilityLabel ?? (label || iconProp ? undefined : speaking ? t().a11y.stopSpeaking : t().a11y.speak);
  if (g.brutal) {
    return (
      <BrutalBox
        testID={testID}
        accessibilityLabel={a11yLabel}
        offset={2}
        fill={fill}
        onPress={press}
        disabled={disabled}
        style={[styles.brutalOuter, brutalStyle]}
        boxStyle={[label ? styles.brutalBoxLabel : styles.brutalBox, styles.clip, size ? { width: size, height: size } : null, round && size ? { borderRadius: size / 2 } : null, tones ? { backgroundColor: tones.bg, borderWidth: 0 } : null, slant && size ? { width: Math.round(size * 1.2), borderRadius: 0, backgroundColor: 'transparent' } : null]}
      >
        {slant && tones ? <SlantFill color={tones.bg} cut={slant} height={size} /> : null}
        {flashLayer}
        {(round && size) || (look && LINE_ICON[icon]) ? (
          // The night tab bar's icon set (app/(tabs)/_layout.tsx), in the text color of the fill.
          <LineIcon name={LINE_ICON[icon] ?? LINE_ICON['🔊']} color={tones ? tones.icon : fill === 'b' ? g.onB : fill === 'a' ? g.onA : look === 'sweet' ? g.a : g.ink} size={size ? Math.round(size * 0.46) : 20} />
        ) : (
          <Text style={[styles.brutalIcon, size ? iconStyle : null]}>{icon}</Text>
        )}
        {label ? <KText style={[labelStyle, { color: g.ink }]}>{label}</KText> : null}
      </BrutalBox>
    );
  }
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={a11yLabel} accessibilityState={{ busy: active }} style={[style, size ? { width: size, height: size } : null]} onPress={press} hitSlop={hitSlop} disabled={disabled}>
      {flashLayer}
      <Text style={iconStyle}>{icon}</Text>
      {label ? <KText style={labelStyle}>{label}</KText> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  brutalOuter: { flexShrink: 0 },
  brutalBox: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  brutalBoxLabel: { height: 34, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  brutalIcon: { fontSize: 18 },
  clip: { overflow: 'hidden' },
  classicFlash: { borderRadius: 8 },
});
