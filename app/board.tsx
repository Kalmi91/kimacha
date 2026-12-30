import { Redirect } from 'expo-router';

// The weekly leaderboard had its own page until 2026-12-30: an old link or a tab left open on it lands on the Progress tab.
export default function BoardRedirect() {
  return <Redirect href="/stats" />;
}
