// The new English lessons on the lesson screen (the player: test-utils/playEnLessons.tsx). Mock pattern: typedKinds.play.test.tsx.

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(), getAvailableVoicesAsync: jest.fn(async () => []) }));
jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('@/lib/xpAward', () => ({ ...jest.requireActual('@/lib/xpAward'), awardXpThen: jest.fn() }));
let mockTopicId = 'object_pronouns';
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: mockTopicId }),
}));
// the card id of the feedback button tells which item is on the screen
jest.mock('@/components/FeedbackModal', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: (p: { currentCard: string }) => <Text testID="fb-card">{p.currentCard}</Text> };
});

import { playEnLessons } from '@/test-utils/playEnLessons';

playEnLessons(
  [
    'object_pronouns',
    'imperatives',
    'some_any',
    'would_like',
    'indefinite_pronouns',
    'subject_questions',
    'adverbs_manner',
    'ed_ing_adjectives',
    'make_do',
    'reflexive_pronouns',
    'indirect_questions',
    'so_such',
    'possessive_pronouns',
    'zero_conditional',
    'adjective_order',
    'so_do_i',
    'too_enough',
    'was_going_to',
    'adjective_verb_prepositions',
    'the_or_no_article',
  ],
  (topic) => {
    mockTopicId = topic;
  }
);
