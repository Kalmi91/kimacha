// A double press on "send" (lib/cloud/forum.ts sendOnce): one request per draft, and a failed one can be sent again.
import { sendOnce } from '../forum';

it('two presses while the first is under way send once; after a failure it can be sent again', async () => {
  let finish!: (res: any) => void;
  const request = jest.fn(() => new Promise<any>((resolve) => { finish = resolve; }));
  const first = sendOnce('k', request);
  const second = sendOnce('k', request);
  await expect(second).resolves.toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
  finish({ ok: false, error: 'network' });
  await expect(first).resolves.toEqual({ ok: false, error: 'network' });
  const again = sendOnce('k', request);
  expect(request).toHaveBeenCalledTimes(2);
  finish({ ok: true, value: { id: 1 } });
  await expect(again).resolves.toEqual({ ok: true, value: { id: 1 } });
});
