const { LIMIT_BYTES, sizeInBytes, bucketNames, plan, bytesAfter } = require('../lib/bookUpload.cjs');

test('the size of wrangler is read, and rounded up', () => {
  expect(sizeInBytes('0 B')).toBe(0);
  expect(sizeInBytes('750 MB')).toBe(750.5e6);
  expect(sizeInBytes('1.23 GB')).toBe(1.235e9);
  for (const text of ['', undefined, 'many', '12', '1 XB']) expect(sizeInBytes(text)).toBeNull();
});

test('the buckets of the list', () => {
  expect(bucketNames('Listing buckets...\nname:           one\ncreation_date:  2026\n\nname:           two\n')).toEqual(['one', 'two']);
});

test('only what is missing is sent, and a changed part is reported', () => {
  const files = [{ key: 'a', bytes: 1, sha256: 'x' }, { key: 'b', bytes: 2, sha256: 'y' }, { key: 'c', bytes: 3, sha256: 'z' }];
  const { missing, changed } = plan(files, { a: { bytes: 1, sha256: 'x' }, b: { bytes: 2, sha256: 'old' } });
  expect(missing.map((file) => file.key)).toEqual(['c']);
  expect(changed.map((file) => file.key)).toEqual(['b']);
});

test('all buckets count, and the larger one of the two numbers of this bucket', () => {
  const sent = { a: { bytes: 500 } };
  expect(bytesAfter({ otherBuckets: 1000, reported: 0, sent, missing: [{ bytes: 20 }] })).toBe(1520);
  expect(bytesAfter({ otherBuckets: 1000, reported: 700, sent, missing: [{ bytes: 20 }] })).toBe(1720);
  expect(LIMIT_BYTES).toBeLessThan(10e9);
});
