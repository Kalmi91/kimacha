import assert from 'node:assert/strict';
import test from 'node:test';
import { findNotificationPromoDecline } from './chrome-promo.mjs';

const wrap = (inner) => `<?xml version='1.0'?><hierarchy rotation="0">${inner}</hierarchy>`;

test('finds the No thanks button center when the promo is shown', () => {
  const xml = wrap(
    '<node text="Chrome notifications make things easier" resource-id="" bounds="[48,800][1032,900]" />' +
      '<node text="Continue" resource-id="" bounds="[600,1500][1000,1600]" />' +
      '<node text="No thanks" resource-id="" bounds="[100,1500][500,1600]" />',
  );
  assert.deepEqual(findNotificationPromoDecline(xml), { x: 300, y: 1550 });
});

test('returns null without the promo', () => {
  assert.equal(findNotificationPromoDecline(wrap('<node text="No thanks" bounds="[0,0][10,10]" />')), null);
  assert.equal(findNotificationPromoDecline(wrap('<node text="Hello" bounds="[0,0][10,10]" />')), null);
  assert.equal(findNotificationPromoDecline(''), null);
});
