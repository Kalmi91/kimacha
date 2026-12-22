// The news of the web app (GET /api/news, cloud/worker.ts; the contract is in PLAN-kozosseg.md): one small store for the
// tab's red dot and the Community screen. Web only: on native no request ever goes out. Nothing here throws.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

export const NEWS_SEEN_KEY = 'kimacha.news.seen';

export interface NewsText {
  title: string;
  body: string;
}
export interface NewsItem {
  id: number;
  createdAt: number;
  texts: { en: NewsText } & Record<string, NewsText | undefined>;
}
export interface NewsState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  items: NewsItem[];
}

const isText = (v: any): v is NewsText => typeof v?.title === 'string' && v.title !== '' && typeof v.body === 'string' && v.body !== '';

// One item of the answer, or null: a broken one is left out, the rest is shown.
function toItem(v: any): NewsItem | null {
  if (!Number.isSafeInteger(v?.id) || v.id <= 0 || !Number.isFinite(v.createdAt) || !isText(v.texts?.en)) return null;
  const texts: NewsItem['texts'] = { en: v.texts.en };
  for (const lang of ['hu', 'es', 'de']) if (isText(v.texts[lang])) texts[lang] = v.texts[lang];
  return { id: v.id, createdAt: v.createdAt, texts };
}

/** The list, or null when it did not come. */
export async function fetchNews(): Promise<NewsItem[] | null> {
  try {
    const res = await fetch('/api/news');
    const body = await res.json();
    if (!res.ok || !Array.isArray(body?.items)) return null;
    return (body.items as unknown[]).map(toItem).filter((i): i is NewsItem => i !== null);
  } catch {
    return null;
  }
}

/** The item in the interface language, or in English when it was not written in that one. */
export const newsText = (item: NewsItem, uiLang: string): NewsText => item.texts[uiLang] ?? item.texts.en;

const IDLE: NewsState = { status: 'idle', items: [] };
let state: NewsState = IDLE;
let seenInMemory = 0; // where localStorage is blocked, the dot still goes away for this page life
let running: Promise<void> | null = null;
const listeners = new Set<() => void>();

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

const notify = () => listeners.forEach((cb) => cb());

function set(next: NewsState): void {
  state = next;
  notify();
}

/** The highest news id this browser has seen. */
function seenId(): number {
  let stored = 0;
  try {
    stored = Number(localStorage.getItem(NEWS_SEEN_KEY)) || 0;
  } catch {
    // blocked site data: only what this page life saw
  }
  return Math.max(stored, seenInMemory);
}

const maxId = (items: NewsItem[]) => items.reduce((max, i) => Math.max(max, i.id), 0);

export function loadNews(): Promise<void> {
  if (Platform.OS !== 'web') return Promise.resolve();
  if (running) return running;
  // a refresh of a list already there stays 'ready', so the screen and the dot do not blink
  if (state.status !== 'ready') set({ status: 'loading', items: state.items });
  running = fetchNews().then((items) => {
    running = null;
    set(items ? { status: 'ready', items } : { status: 'error', items: state.items });
  });
  return running;
}

export function markNewsSeen(): void {
  const max = maxId(state.items);
  if (max <= seenId()) return;
  seenInMemory = max;
  try {
    localStorage.setItem(NEWS_SEEN_KEY, String(max));
  } catch {
    // not stored: the dot is back on the next visit
  }
  notify();
}

export const getNewsState = (): NewsState => state;
export const hasUnseenNews = (): boolean => state.status !== 'error' && maxId(state.items) > seenId();

export function useNews(): NewsState {
  return useSyncExternalStore(subscribe, getNewsState, () => IDLE);
}

export function useNewsUnseen(): boolean {
  return useSyncExternalStore(subscribe, hasUnseenNews, () => false);
}

/** Tests only: back to a fresh page life. */
export function resetNewsForTests(): void {
  state = IDLE;
  seenInMemory = 0;
  running = null;
  listeners.clear();
}
