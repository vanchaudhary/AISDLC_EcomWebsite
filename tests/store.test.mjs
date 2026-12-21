import test from 'node:test';
import assert from 'node:assert/strict';
import { updateCart, totals, parseCart, evaluatePromo, MAX_QUANTITY } from '../public/store.mjs';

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
  assert.deepEqual(totals({}), { subtotal: 0, discount: 0, shipping: 0, total: 0, count: 0 });
  assert.deepEqual(totals({ vase: 1 }), { subtotal: 4800, discount: 0, shipping: 800, total: 5600, count: 1 });
  assert.equal(totals({ vase: 2 }).shipping, 800);
  assert.deepEqual(totals({ bag: 1, bottle: 2 }), { subtotal: 10000, discount: 0, shipping: 0, total: 10000, count: 3 });
  assert.equal(totals({ headphones: 1 }).shipping, 0);
});

test('FIELD10 ignores case and surrounding whitespace and rounds to integer cents', () => {
  for (const code of ['FIELD10', 'field10', 'FiElD10', ' \tfield10\n']) {
    assert.deepEqual(evaluatePromo(code, 5001), { discount: 500, error: '' });
    assert.deepEqual(evaluatePromo(code, 5005), { discount: 501, error: '' });
  }
});

test('promo eligibility is strictly above $50 and invalid codes never discount', () => {
  for (const subtotal of [0, 4999, 5000]) {
    assert.deepEqual(evaluatePromo('FIELD10', subtotal), {
      discount: 0, error: 'Your subtotal must be more than $50 to use FIELD10.'
    });
  }
  for (const code of ['', '   ', 'OTHER', 'FIELD 10', 'FIELD10extra']) {
    assert.deepEqual(evaluatePromo(code, 8900), { discount: 0, error: 'Enter a valid promo code.' });
    assert.equal(totals({ lamp: 1 }, code).discount, 0);
  }
});

test('promo totals discount only the subtotal, retain shipping, and do not stack', () => {
  const cart = { lamp: 1 };
  const expected = { subtotal: 8900, discount: 890, shipping: 800, total: 8810, count: 1 };
  assert.deepEqual(totals(cart, 'FIELD10'), expected);
  assert.deepEqual(totals(cart, ' field10 '), expected);
  assert.deepEqual(totals({ bag: 1, bottle: 2 }, 'FIELD10'), {
    subtotal: 10000, discount: 1000, shipping: 0, total: 9000, count: 3
  });
  assert.deepEqual(cart, { lamp: 1 });
});

test('promo eligibility and discount recalculate as the bag changes or empties', () => {
  assert.equal(totals({ vase: 2 }, 'FIELD10').discount, 960);
  assert.deepEqual(totals({ vase: 1 }, 'FIELD10'), {
    subtotal: 4800, discount: 0, shipping: 800, total: 5600, count: 1
  });
  assert.deepEqual(totals({}, 'FIELD10'), {
    subtotal: 0, discount: 0, shipping: 0, total: 0, count: 0
  });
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
