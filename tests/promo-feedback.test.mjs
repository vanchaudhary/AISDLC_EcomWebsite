import test from 'node:test';
import assert from 'node:assert/strict';

test('promo form reports errors, removes discounts, and clears errors on success', async () => {
  const elements = new Map();
  function element(selector) {
    if (!elements.has(selector)) {
      const listeners = {};
      const attributes = {};
      const classes = new Set();
      elements.set(selector, {
        value: selector === '#sort' ? 'featured' : '',
        textContent: '',
        hidden: false,
        classList: {
          toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); },
          contains(name) { return classes.has(name); }
        },
        setAttribute(name, value) { attributes[name] = value; },
        getAttribute(name) { return attributes[name]; },
        addEventListener(type, listener) { listeners[type] = listener; },
        dispatch(type, event) { listeners[type](event); },
        reset() { element('#promo-code').value = ''; }
      });
    }
    return elements.get(selector);
  }

  const original = {
    document: globalThis.document,
    window: globalThis.window,
    localStorage: globalThis.localStorage
  };
  globalThis.document = { querySelector: element, querySelectorAll: () => [] };
  globalThis.window = element('window');
  globalThis.localStorage = { getItem: () => '{"vase":1}' };

  try {
    await import('../public/app.js');
    const input = element('#promo-code');
    const message = element('#promo-message');
    const discount = element('#discount-row');
    const submit = code => {
      input.value = code;
      let prevented = false;
      element('#promo-form').dispatch('submit', { preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
    };
    const changeBag = cart => element('window').dispatch('storage', {
      key: 'form-field-bag-v1', newValue: JSON.stringify(cart)
    });

    submit('FIELD10');
    assert.equal(message.textContent, 'Your subtotal must be more than $50 to use FIELD10.');
    assert.equal(input.getAttribute('aria-invalid'), 'true');
    assert.equal(message.classList.contains('is-error'), true);
    assert.equal(discount.hidden, true);
    assert.equal(element('#total').textContent, '$56.00');

    changeBag({ lamp: 1 });
    submit('invalid');
    assert.equal(message.textContent, 'Enter a valid promo code.');
    assert.equal(input.getAttribute('aria-invalid'), 'true');
    assert.equal(discount.hidden, true);
    assert.equal(element('#total').textContent, '$97.00');

    submit(' field10 ');
    assert.equal(message.textContent, 'FIELD10 applied: 10% off your subtotal.');
    assert.equal(input.getAttribute('aria-invalid'), 'false');
    assert.equal(message.classList.contains('is-error'), false);
    assert.equal(discount.hidden, false);
    assert.equal(element('#discount').textContent, '-$8.90');
    assert.equal(element('#total').textContent, '$88.10');

    submit('invalid');
    assert.equal(message.textContent, 'Enter a valid promo code.');
    assert.equal(input.getAttribute('aria-invalid'), 'true');
    assert.equal(discount.hidden, true);
    assert.equal(element('#total').textContent, '$97.00');

    submit('FIELD10');
    assert.equal(input.getAttribute('aria-invalid'), 'false');
    assert.equal(discount.hidden, false);
    assert.equal(element('#total').textContent, '$88.10');
  } finally {
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  }
});
