// Which part of the app a learning minute belongs to. Pure: the timer's caller (app/_layout.tsx), the store
// (lib/usageSectionsDb.ts) and the server (cloud/logic.ts) share the one list, so an unknown name never reaches the admin page.
export const USAGE_SECTIONS = ['words', 'grammar', 'sentences', 'listening', 'speaking', 'practice', 'exam', 'other'] as const;
export type UsageSection = (typeof USAGE_SECTIONS)[number];

// Minutes per section; a section without any is left out.
export type SectionMinutes = Partial<Record<UsageSection, number>>;

// [local date YYYY-MM-DD, that day's minutes per section]
export type SectionDay = [string, SectionMinutes];

// Route name (app/ and app/(tabs)/) -> section. A route that is not here counts as 'other'.
const SECTION_OF_ROUTE = new Map<string, UsageSection>([
  ['index', 'words'],
  ['missed-words', 'words'],
  ['course', 'grammar'],
  ['grammar', 'grammar'],
  ['sentences', 'sentences'],
  ['listening', 'listening'],
  ['speak', 'speaking'],
  ['practice', 'practice'],
  ['mistakes', 'practice'],
  ['exam-tab', 'exam'],
  ['exam', 'exam'],
  ['mock-exam', 'exam'],
  ['placement', 'exam'],
]);

// `segments`: the current route segments (useSegments), e.g. ['(tabs)', 'speak']; the Words tab is the bare ['(tabs)'].
export function sectionOf(segments: readonly string[]): UsageSection {
  const route = segments[0] === '(tabs)' ? (segments[1] ?? 'index') : segments[0];
  return SECTION_OF_ROUTE.get(route) ?? 'other';
}
