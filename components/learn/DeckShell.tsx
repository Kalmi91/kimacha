import type { ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { ActionButton } from '@/components/grammar/Themed';
import { ScreenHeader } from '@/components/ScreenHeader';
import type Colors from '@/constants/Colors';
import { keyboardDismissOnDrag } from '@/lib/keyboardTap';
import ScreenFeedback from '@/lib/screenFeedback';
import { getPcicTarget } from '@/data/pcic';
import { pairOf } from '@/lib/languagePair';
import type { Level } from '@/data/words';

// The frame the Mistakes deck and the Biology deck share: the loading spinner, the done card, and the round
// (header, scroll view, dock). It loads no deck data: the screens pass in what differs (the done texts, the card,
// the dock and the round's feedback button).

type Done = { title: string; buttonLabel: string; onPress: () => void; feedbackCard: string };

type Props = {
  colors: (typeof Colors)[keyof typeof Colors];
  state: 'loading' | 'done' | 'round';
  backTestID: string;
  title: string;
  onBack: () => void;
  level: Level;
  done: Done;
  dockH: number;
  dockLift: number;
  dock?: ReactNode;
  feedback?: ReactNode;
  children?: ReactNode;
};

export default function DeckShell({ colors, state, backTestID, title, onBack, level, done, dockH, dockLift, dock, feedback, children }: Props) {
  if (state === 'loading') {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }

  const header = (
    <ScreenHeader testID={backTestID} onBack={onBack} title={title} titleVariant="title" titleLines={1} kind="close" family="compact" />
  );

  if (state === 'done') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {header}
        <View style={styles.doneBody}>
          <Text style={styles.doneEmoji}>🎉</Text>
          <Text variant="title" style={[styles.doneTitle, { color: colors.text }]}>{done.title}</Text>
          <ActionButton
            fill="a"
            label={done.buttonLabel}
            onPress={done.onPress}
            brutalStyle={styles.brutalDone}
            classicStyle={[styles.btn, { backgroundColor: colors.tint }]}
            classicTextStyle={[styles.btnTextOnTint, { color: colors.onTint }]}
            classicRole={null}
          />
        </View>
        <ScreenFeedback level={level} languagePair={pairOf(getPcicTarget())} currentCard={done.feedbackCard} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header}

      <ScrollView
        style={styles.cardScroll}
        contentContainerStyle={[styles.cardScrollContent, { paddingBottom: 16 + dockH + dockLift }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={keyboardDismissOnDrag()}
      >
        {children}
      </ScrollView>

      {dock}

      {feedback}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, justifyContent: 'flex-start' },
  centered: { justifyContent: 'center' },
  cardScroll: { flex: 1, width: '100%' },
  cardScrollContent: { flexGrow: 1, justifyContent: 'flex-start', paddingTop: 8 },
  doneBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  doneEmoji: { fontSize: 52 },
  doneTitle: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  brutalDone: { alignSelf: 'stretch', marginTop: 10 },
  btn: { marginTop: 10, alignSelf: 'stretch', paddingVertical: 14, borderRadius: 26, alignItems: 'center' },
  btnTextOnTint: { fontSize: 16, fontWeight: '700' },
});
