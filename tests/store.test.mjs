import test from 'node:test';
import assert from 'node:assert/strict';
import { updateCart, totals, parseCart, MAX_QUANTITY } from '../public/store.mjs';

test('adding, changing, and removing products does not mutate the existing bag', () => {
  const initial = {};
  const added = updateCart(initial, 'vase', 1);
  const changed = updateCart(added, 'vase', 3);
  assert.deepEqual(initial, {});
  assert.deepEqual(added, { vase: 1 });
  assert.deepEqual(changed, { vase: 3 });
  assert.deepEqual(updateCart(changed, 'vase', 0), {});
});

test('totals use integer cents and apply free shipping at exactly $100', () => {
  assert.deepEqual(totals({}), { subtotal: 0, shipping: 0, total: 0, count: 0 });
  assert.deepEqual(totals({ vase: 1 }), { subtotal: 4800, shipping: 800, total: 5600, count: 1 });
  assert.equal(totals({ vase: 2 }).shipping, 800);
  assert.deepEqual(totals({ bag: 1, bottle: 2 }), { subtotal: 10000, shipping: 0, total: 10000, count: 3 });
  assert.equal(totals({ headphones: 1 }).shipping, 0);
});

test('saved bags survive reloads and reject invalid or stale entries', () => {
  assert.deepEqual(parseCart(null), {});
  assert.deepEqual(parseCart('{"bag":2,"vase":1}'), { bag: 2, vase: 1 });
  for (const raw of ['broken', 'null', '[]', '{"unknown":1}', '{"bag":-1}', '{"bag":1.5}', '{"bag":"2"}', '{"bag":21}']) {
    assert.throws(() => parseCart(raw));
  }
});

test('quantity bounds prevent invalid cart changes', () => {
  assert.equal(updateCart({}, 'bag', MAX_QUANTITY).bag, MAX_QUANTITY);
  for (const quantity of [-1, 21, 0.5, NaN, '1']) {
    assert.throws(() => updateCart({}, 'bag', quantity));
  }
  assert.throws(() => updateCart({}, 'missing', 1));
});
