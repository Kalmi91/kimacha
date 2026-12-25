import { StyleSheet } from 'react-native';

// Styles of the Grammar tab (app/(tabs)/course.tsx), kept apart so that screen stays under the file-length limit.
export const styles = StyleSheet.create({
  container: { flex: 1 },
  subtitle: { fontSize: 13, textAlign: 'center', marginTop: 2, marginBottom: 8 },
  body: { padding: 14, paddingBottom: 24, gap: 10 },
  levelBlock: { gap: 8 },
  levelHeader: { borderRadius: 14, borderWidth: 1.5, padding: 14, gap: 2 },
  randomCard: { borderRadius: 14, borderWidth: 1.5, padding: 14, gap: 2 },
  levelName: { fontSize: 17, fontWeight: '800' },
  levelMeta: { fontSize: 12 },
  unitBlock: { gap: 6, paddingLeft: 6 },
  topicList: { gap: 6 },
  unitName: { fontSize: 13, fontWeight: '700', marginTop: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, padding: 12 },
  topicTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  topicTitle: { fontSize: 15, fontWeight: '600' },
  topicBlurb: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  topicBadgeCol: { alignItems: 'flex-end', gap: 2 },
  topicBadge: { fontSize: 12, fontWeight: '700' },
  // neo-brutalist form styles (titles and buttons uppercase, weight 500).
  brutalBody: { padding: 16, paddingBottom: 32, gap: 10 },
  brutalSmall: { fontSize: 11, fontWeight: '500' },
  brutalUnit: { gap: 10 },
  brutalUnitName: { fontSize: 11, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 6 },
  brutalTopic: { padding: 12, gap: 6 },
  brutalTopicTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  brutalTopicTitle: { flexShrink: 1, fontSize: 15, fontWeight: '500', textTransform: 'uppercase' },
  brutalStickers: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  brutalBlurb: { fontSize: 12, lineHeight: 17 },
  brutalBar: { marginTop: 2 },
  brutalBadge: { fontSize: 12, fontWeight: '500', textTransform: 'uppercase' },
  // a laptop: the cards of a row are equally tall, their state at the bottom
  wideTopic: { flexGrow: 1 },
  wideUnit: { paddingLeft: 0 },
  wideBadge: { marginTop: 'auto' },
  footNote: { fontSize: 12, textAlign: 'center', marginTop: 18, lineHeight: 17 },
});
