import { Stack } from 'expo-router';

// The syllabus itself became the Grammar tab
// (app/(tabs)/course.tsx), this stack only carries the lesson.
export default function GrammarLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* the random grammar round; the static route comes before [topic]. */}
      <Stack.Screen name="random" />
      {/* the level test (an endless stream from one level, FB571). */}
      <Stack.Screen name="level-test" />
      {/* the Big test (placement test, 45 questions A1 to C1). */}
      <Stack.Screen name="big-test" />
      {/* the Small test (one per level, 10 adaptive questions per round). */}
      <Stack.Screen name="small-test" />
      {/* the exam round (two gap texts built around the weakest topics). */}
      <Stack.Screen name="exam-round" />
      {/* the German tense drill. */}
      <Stack.Screen name="tense-drill" />
      {/* the letters and sounds of the learned language: the board, a letter, a sound lesson. */}
      <Stack.Screen name="sounds" />
      <Stack.Screen name="[topic]" />
      {/* the table-deck practice screen. */}
      <Stack.Screen name="deck/[topic]" />
      <Stack.Screen name="form-check/[topic]" />
    </Stack>
  );
}
