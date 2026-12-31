/** Runs a long calculation piece by piece, so that taps and typing are answered in between. `work` yields after each small step; at most
 *  `ms` milliseconds are spent at once. Resolves with what the generator returns. */
export function inSlices<T>(work: Generator<void, T>, ms = 8): Promise<T> {
  return new Promise((resolve, reject) => {
    const slice = () => {
      try {
        const end = Date.now() + ms;
        for (;;) {
          const { done, value } = work.next();
          if (done) return resolve(value as T);
          if (Date.now() >= end) break;
        }
        setTimeout(slice, 0);
      } catch (e) {
        reject(e);
      }
    };
    setTimeout(slice, 0);
  });
}

/** The same calculation in one go. */
export function atOnce<T>(work: Generator<void, T>): T {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value as T;
  }
}
