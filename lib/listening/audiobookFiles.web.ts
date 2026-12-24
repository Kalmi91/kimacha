import type { BookPart } from './catalogue';

// Web twin of lib/listening/audiobookFiles.ts: the browser downloads nothing, the parts play from the internet. Only the last good
// catalogue is kept.

export const canDownload = false;

const KEY = 'kimacha-audiobook-catalogue';

export const partUri = (key: string): string => key;
export const readCatalogue = async (): Promise<string | null> => (typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY));
export const writeCatalogue = async (json: string): Promise<void> => {
  if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, json);
};
export const listParts = async (): Promise<Map<string, number>> => new Map();
export const freeSpace = async (): Promise<number> => 0;
export class PartError extends Error {
  readonly kind: 'network' | 'file' = 'file';
}
export const fetchPart = (_key: string, _url: string, _part: BookPart, _onBytes: (bytes: number) => void): { done: Promise<void>; stop: () => void } => ({
  done: Promise.reject(new PartError('no downloads on the web')),
  stop: () => {},
});
export const removePart = async (_key: string): Promise<void> => {};
export const removeBook = async (_bookId: string): Promise<void> => {};
