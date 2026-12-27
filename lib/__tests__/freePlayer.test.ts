// Emulator, 2026-12-27: every recorded card kept 3 sound tracks open, and after about 13 cards no recording played any more.
import { Platform } from 'react-native';

const mockCreate = jest.fn();
jest.mock('../packPlayer', () => ({ makePackPlayer: (path: string) => mockCreate(path) }));

import { freePlayer } from '../freePlayer';
import { playPackFile, stopPack } from '../packAudio';

const fakePlayer = () => ({ play: jest.fn(), pause: jest.fn(), remove: jest.fn(), release: jest.fn(), addListener: jest.fn((..._args: unknown[]) => ({ remove: jest.fn() })) });

beforeEach(() => mockCreate.mockReset());
afterEach(() => jest.restoreAllMocks());

it('on the phone the player is released too, also when it was already removed', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const player = fakePlayer();
  player.remove.mockImplementation(() => {
    throw new Error('gone');
  });
  freePlayer(player);
  expect(player.release).toHaveBeenCalledTimes(1);
});

it('in a browser remove() is enough', () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  const player = fakePlayer();
  freePlayer(player);
  expect(player.remove).toHaveBeenCalledTimes(1);
  expect(player.release).not.toHaveBeenCalled();
});

it('every recorded word frees its player: at its end, when it is stopped and when the next one starts', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const players = [fakePlayer(), fakePlayer(), fakePlayer()];
  players.forEach((player) => mockCreate.mockReturnValueOnce(player));
  const onDone = jest.fn();
  playPackFile('/a.mp3', { onDone });
  const onStatus = players[0].addListener.mock.calls[0][1] as (status: object) => void;
  onStatus({ isLoaded: true, didJustFinish: true });
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(players[0].release).toHaveBeenCalledTimes(1);
  playPackFile('/b.mp3');
  playPackFile('/c.mp3');
  expect(players[1].release).toHaveBeenCalledTimes(1);
  stopPack();
  expect(players[2].release).toHaveBeenCalledTimes(1);
});
