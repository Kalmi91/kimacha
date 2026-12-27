import { StyleSheet, View } from 'react-native';

import { NightWordArt } from '@/components/learn/NightWordCard';
import PlainWordArt from '@/components/learn/PlainWordArt';
import { useSoundCourse } from '@/lib/grammar/useSoundCourse';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';

// The word's picture, drawn in the style of the look on screen (data/wordArt.ts); nothing for a word without one.
export default function SoundArt({ word }: { word: string }) {
  const { look } = useSkin().skin;
  const g = useGrammarColors();
  const { art } = useSoundCourse().course.words[word];
  if (!art || !look || look === 'race' || look === 'folk') return null;
  return <View style={styles.box}>{look === 'night' ? <NightWordArt itemId={art} g={g} /> : <PlainWordArt itemId={art} look={look} width="100%" />}</View>;
}

const styles = StyleSheet.create({
  box: { alignSelf: 'center', alignItems: 'center', width: '100%', maxWidth: 260 },
});
