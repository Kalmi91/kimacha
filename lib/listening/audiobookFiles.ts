import { Platform } from 'react-native';

import type { BookPart } from './catalogue';

// The audiobook files on the phone. lib/listening/audiobookFiles.web.ts is the twin of the web build, which downloads nothing.
//
//   <root>/catalogue.json          the last good catalogue
//   <root>/<book id>/<part id>.mp3 a whole part (its size was checked)
//   <root>/<book id>/<part id>.tmp a part while it downloads; what the app finds of these at its start is deleted
//
// <root> is not in the phone's cloud backup: Android's backup stops altogether past 25 MB, and it holds the learner's progress.
//
// The download runs in the app's own process (react-native-fs): it goes on in the background as long as Android lets the app live
// there, e.g. while the Listening player plays, and no longer. The library that could do more
// (react-native-background-downloader) is kept out of the Android build on purpose, see react-native.config.js.

type Fs = typeof import('@dr.pogodin/react-native-fs');
const getFs = (): Fs => require('@dr.pogodin/react-native-fs');

/** This build keeps audiobooks on the phone (false = it plays them from the internet). */
export const canDownload = true;

const rootOf = (fs: Fs): string =>
  // Context.getNoBackupFilesDir() is the sibling of the files folder
  `${Platform.OS === 'android' ? fs.DocumentDirectoryPath.replace(/\/files\/?$/, '/no_backup') : fs.DocumentDirectoryPath}/audiobooks`;
const makeDir = (fs: Fs, path: string) => fs.mkdir(path, { NSURLIsExcludedFromBackupKey: true });

const partPath = (key: string): string => `${rootOf(getFs())}/${key}.mp3`;
export const partUri = (key: string): string => `file://${partPath(key)}`;

export async function readCatalogue(): Promise<string | null> {
  const fs = getFs();
  const path = `${rootOf(fs)}/catalogue.json`;
  return (await fs.exists(path)) ? fs.readFile(path, 'utf8') : null;
}

export async function writeCatalogue(json: string): Promise<void> {
  const fs = getFs();
  const path = `${rootOf(fs)}/catalogue.json`;
  await makeDir(fs, rootOf(fs));
  await fs.writeFile(`${path}.tmp`, json, 'utf8');
  if (Platform.OS === 'ios') await fs.unlink(path).catch(() => {}); // a move does not replace there
  await fs.moveFile(`${path}.tmp`, path);
}

/** The whole parts on the phone with their sizes. Half ones, left by an app that was killed, are deleted. */
export async function listParts(): Promise<Map<string, number>> {
  const fs = getFs();
  const parts = new Map<string, number>();
  if (!(await fs.exists(rootOf(fs)))) return parts;
  for (const dir of await fs.readDir(rootOf(fs))) {
    if (!dir.isDirectory()) continue;
    for (const file of await fs.readDir(dir.path)) {
      if (file.name.endsWith('.mp3')) parts.set(`${dir.name}/${file.name.slice(0, -4)}`, Number(file.size));
      else if (file.name.endsWith('.tmp')) await fs.unlink(file.path).catch(() => {});
    }
  }
  return parts;
}

/** Infinity when the phone does not tell. */
export async function freeSpace(): Promise<number> {
  try {
    return (await getFs().getFSInfo()).freeSpace;
  } catch {
    return Infinity;
  }
}

/** Why a part did not arrive: the connection, or the file (not there, another size). */
export class PartError extends Error {
  constructor(readonly kind: 'network' | 'file', message: string) {
    super(message);
  }
}

/** Fetches one part. It gets its real name only when it is whole. `done` settles once nothing writes any more, also after `stop`. */
export function fetchPart(key: string, url: string, part: BookPart, onBytes: (bytes: number) => void): { done: Promise<void>; stop: () => void } {
  const fs = getFs();
  const target = partPath(key);
  const temp = `${target.slice(0, -4)}.tmp`;
  let stopped = false;
  let jobId: number | null = null;
  const goOn = () => {
    if (stopped) throw new PartError('network', 'stopped');
  };
  const run = async () => {
    await makeDir(fs, target.slice(0, target.lastIndexOf('/')));
    goOn();
    const transfer = fs.downloadFile({
      fromUrl: url,
      toFile: temp,
      progressInterval: 500,
      connectionTimeout: 15000,
      readTimeout: 20000,
      progress: ({ bytesWritten }) => onBytes(Math.min(bytesWritten, part.bytes)),
    });
    jobId = transfer.jobId;
    const result = await transfer.promise.catch((e: unknown) => {
      throw new PartError('network', String(e));
    });
    goOn();
    if (result.statusCode !== 200) throw new PartError('file', `HTTP ${result.statusCode}`);
    const size = Number((await fs.stat(temp)).size);
    if (size !== part.bytes) throw new PartError('file', `${size} bytes instead of ${part.bytes}`);
    if (part.sha256 && (await fs.hash(temp, 'sha256')).toLowerCase() !== part.sha256) throw new PartError('file', 'another content');
    goOn();
    if (Platform.OS === 'ios') await fs.unlink(target).catch(() => {});
    await fs.moveFile(temp, target);
  };
  const done = run().catch(async (e: unknown) => {
    await fs.unlink(temp).catch(() => {});
    throw e;
  });
  return {
    done,
    stop: () => {
      stopped = true;
      if (jobId !== null) fs.stopDownload(jobId);
    },
  };
}

const removePath = async (path: string): Promise<void> => {
  const fs = getFs();
  if (await fs.exists(path)) await fs.unlink(path);
};
export const removePart = (key: string): Promise<void> => removePath(partPath(key));
export const removeBook = (bookId: string): Promise<void> => removePath(`${rootOf(getFs())}/${bookId}`);
