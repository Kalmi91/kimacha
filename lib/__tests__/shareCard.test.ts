import { fit, shareCard, shareUrl, wrap } from '@/lib/shareCard';

const chars = (s: string) => s.length;

it('breaks a line at spaces, and never drops a word', () => {
  expect(wrap('I learned 5 Hungarian words today!', 18, chars)).toEqual(['I learned 5', 'Hungarian words', 'today!']);
  expect(wrap('Donaudampfschifffahrt!', 5, chars)).toEqual(['Donaudampfschifffahrt!']);
});

it('makes a long headline smaller until it fits, down to the smallest size', () => {
  const measure = (s: string, size: number) => s.length * size;
  expect(fit('aaaa bbbb', 400, 2, 80, 20, measure)).toEqual({ size: 80, lines: ['aaaa', 'bbbb'] });
  expect(fit('aaaaaaaa', 400, 2, 80, 20, measure).size).toBe(50);
  expect(fit('a'.repeat(99), 400, 2, 80, 20, measure).size).toBe(20);
});

it('the link opens the learned language and counts as a share', () => {
  expect(shareUrl('hu')).toBe('https://app.kimacha.com/?learn=hu&src=share');
});

describe('shareCard', () => {
  const blob = new Blob(['x']);
  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const withNavigator = (value: unknown) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value });
  beforeAll(() => {
    (globalThis as { File?: unknown }).File ??= class {};
  });
  afterEach(() => {
    if (real) Object.defineProperty(globalThis, 'navigator', real);
  });

  it('opens the share sheet with the picture and the text', async () => {
    const share = jest.fn().mockResolvedValue(undefined);
    withNavigator({ canShare: () => true, share });
    expect(await shareCard(blob, 'text')).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [expect.anything()], text: 'text' });
  });

  it('closing the share sheet saves nothing', async () => {
    const closed = Object.assign(new Error('closed'), { name: 'AbortError' });
    withNavigator({ canShare: () => true, share: jest.fn().mockRejectedValue(closed) });
    expect(await shareCard(blob, 'text')).toBe('shared');
  });
});
