import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import SpeakButton from '@/components/SpeakButton';
import { audioTranscript } from '@/lib/exam/mock/audio';
import type { MockAudioLine } from '@/lib/exam/mock/types';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import { mockStyles as styles } from './mockStyles';
import type { MockAudio } from './useMockAudio';

// The player of a recording: play button + plays left; without a voice on the device the transcript is offered instead.
// `testKey` tells the players of one task apart (mock-play-<key>); a task with one recording has no key (mock-play).

type Props = {
  audio: MockAudio;
  /** The recording's id within the task (the plays are counted per id). */
  id: string;
  lines: MockAudioLine[];
  canSpeak: boolean;
  testKey?: string;
};

export default function MockPlayer({ audio, id, lines, canSpeak, testKey }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().mockExam;
  const [showTranscript, setShowTranscript] = useState(false);
  const suffix = testKey === undefined ? '' : `-${testKey}`;
  const left = audio.playsLeft(id);
  const playing = audio.playingId === id;

  return (
    <View style={[styles.audioBox, { borderColor: colors.border, backgroundColor: colors.card }]}>
      {canSpeak ? (
        <>
          <SpeakButton
            testID={`mock-play${suffix}`}
            playing={playing}
            label={playing ? t().audio.playing : s.play}
            onPress={() => audio.play(id, lines)}
            disabled={left <= 0 || audio.playingId !== null}
            style={[styles.playBtn, styles.playRow, { backgroundColor: left <= 0 ? colors.border : colors.tint }]}
            iconStyle={[styles.playText, { color: colors.onTint }]}
            labelStyle={[styles.playText, { color: colors.onTint }]}
          />
          <Text testID={`mock-plays-left${suffix}`} style={[styles.small, { color: colors.textMuted }]}>
            {s.playsLeft(left)}
          </Text>
        </>
      ) : null}
      {(!canSpeak || audio.failed) && (
        <>
          {!canSpeak && <Text style={[styles.body, { color: colors.warningText }]}>{s.noVoice}</Text>}
          <Pressable testID={`mock-transcript-toggle${suffix}`} accessibilityRole="button" style={styles.linkBox} onPress={() => setShowTranscript((v) => !v)}>
            <Text style={[styles.link, { color: colors.tintText }]}>{showTranscript ? s.hideTranscript : s.showTranscript}</Text>
          </Pressable>
          {showTranscript && (
            <Text testID={`mock-transcript${suffix}`} style={[styles.small, { color: colors.textMuted }]}>
              {audioTranscript(lines, [s.speakerA, s.speakerB])}
            </Text>
          )}
        </>
      )}
    </View>
  );
}
