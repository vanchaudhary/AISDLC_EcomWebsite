import { products, MAX_QUANTITY, PROMO_CODE, money, updateCart, parseCart, evaluatePromo, totals } from './store.mjs';
import { art } from './art.mjs';

const $ = selector => document.querySelector(selector);
const storageKey = 'form-field-bag-v1';
let cart = {};
let promoCode = '';
let category = 'All';
let toastTimer;

function notify(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 4000);
}

try {
  cart = parseCart(localStorage.getItem(storageKey));
} catch (error) {
  console.error('Unable to restore the shopping bag:', error);
  notify('Your saved bag could not be restored. Starting with an empty bag.');
}

function saveCart(next) {
  cart = next;
  try {
    localStorage.setItem(storageKey, JSON.stringify(cart));
  } catch (error) {
    console.error('Unable to save the shopping bag:', error);
    notify('Bag updated for this visit, but your browser could not save it.');
    renderCart();
    return false;
  }
  renderCart();
  return true;
}

function renderProducts() {
  const visible = products.filter(product => category === 'All' || product.category === category);
  const sort = $('#sort').value;
  if (sort !== 'featured') visible.sort((a, b) => sort === 'price-low' ? a.price - b.price : b.price - a.price);
  $('#products').innerHTML = visible.map(product => `
    <article class="product-card">
      <div class="product-art" style="--product-bg:${product.bg}" role="group" aria-label="${product.name}">
        ${art(product.id)}
        ${product.badge ? `<span class="product-badge">${product.badge}</span>` : ''}
        <button class="add-button" data-add="${product.id}" aria-label="Add ${product.name} to bag">+</button>
      </div>
      <div class="product-info"><div><h3>${product.name}</h3><p>${product.detail}</p></div><span class="price">${money(product.price)}</span></div>
      <div class="color-dots" aria-hidden="true">${product.colors.map(color => `<span style="--dot:${color}"></span>`).join('')}</div>
    </article>`).join('');
  $('#product-count').textContent = `${visible.length} considered essential${visible.length === 1 ? '' : 's'}.`;
}

function setCategory(next) {
  category = next;
  document.querySelectorAll('[data-category]').forEach(button => {
    const active = button.dataset.category === category;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  renderProducts();
}

function setPromoMessage(message, isError = false) {
  $('#promo-message').textContent = message;
  $('#promo-message').classList.toggle('is-error', isError);
  $('#promo-code').setAttribute('aria-invalid', String(isError));
}

function renderCart() {
  const summary = totals(cart, promoCode);
  if (summary.count === 0) {
    promoCode = '';
    $('#promo-form').reset();
    setPromoMessage('');
  } else if (promoCode) {
    const { error } = evaluatePromo(promoCode, summary.subtotal);
    setPromoMessage(error || `${PROMO_CODE} applied: 10% off your subtotal.`, Boolean(error));
  }
  $('#bag-count').textContent = summary.count;
  $('#open-cart').setAttribute('aria-label', `Open shopping bag, ${summary.count} items`);
  $('#cart-summary').hidden = summary.count === 0;
  $('#cart-items').innerHTML = summary.count === 0
    ? '<div class="empty-cart"><h3>A little room for good things.</h3><p>Your bag is empty. Find something you love.</p><button class="button button-dark" id="continue-shopping">Explore the collection &#8599;</button></div>'
    : products.filter(product => cart[product.id]).map(product => `
      <article class="cart-item">
        <div class="cart-item-art" style="--product-bg:${product.bg}">${art(product.id, 'cart')}</div>
        <div class="cart-item-detail"><h3>${product.name}</h3><p>${money(product.price * cart[product.id])}</p>
          <div class="quantity"><button data-change="${product.id}" data-delta="-1" aria-label="Decrease ${product.name} quantity">-</button><span aria-label="Quantity">${cart[product.id]}</span><button data-change="${product.id}" data-delta="1" aria-label="Increase ${product.name} quantity" ${cart[product.id] >= MAX_QUANTITY ? 'disabled' : ''}>+</button></div>
        </div>
        <button class="remove-item" data-remove="${product.id}" aria-label="Remove ${product.name}">Remove</button>
      </article>`).join('');
  $('#subtotal').textContent = money(summary.subtotal);
  $('#discount-row').hidden = summary.discount === 0;
  $('#discount').textContent = `-${money(summary.discount)}`;
  $('#shipping').textContent = summary.shipping === 0 ? 'Free' : money(summary.shipping);
  $('#total').textContent = money(summary.total);
}

$('#products').addEventListener('click', event => {
  const button = event.target.closest('[data-add]');
  if (!button) return;
  const id = button.dataset.add;
  if ((cart[id] || 0) >= MAX_QUANTITY) {
    notify(`You can add up to ${MAX_QUANTITY} of each item.`);
    return;
  }
  if (saveCart(updateCart(cart, id, (cart[id] || 0) + 1))) {
    notify(`${products.find(product => product.id === id).name} added to your bag.`);
  }
});
document.querySelectorAll('[data-category]').forEach(button => button.addEventListener('click', () => setCategory(button.dataset.category)));
document.querySelectorAll('[data-nav-category]').forEach(link => link.addEventListener('click', () => setCategory(link.dataset.navCategory)));
$('.nav-active').addEventListener('click', () => setCategory('All'));
$('#sort').addEventListener('change', renderProducts);
$('#promo-form').addEventListener('submit', event => {
  event.preventDefault();
  const { error } = evaluatePromo($('#promo-code').value, totals(cart).subtotal);
  promoCode = error ? '' : PROMO_CODE;
  if (promoCode) $('#promo-code').value = promoCode;
  setPromoMessage(error || `${PROMO_CODE} applied: 10% off your subtotal.`, Boolean(error));
  renderCart();
});
$('#open-cart').addEventListener('click', () => $('#cart').showModal());
$('#close-cart').addEventListener('click', () => $('#cart').close());
$('#cart').addEventListener('click', event => {
  if (event.target !== $('#cart')) return;
  const rect = $('#cart').getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) $('#cart').close();
});
$('#cart-items').addEventListener('click', event => {
  if (event.target.closest('#continue-shopping')) {
    $('#cart').close();
    $('#collection').scrollIntoView();
    $('.filter.active').focus({ preventScroll: true });
    return;
  }
  const button = event.target.closest('[data-change], [data-remove]');
  if (!button) return;
  const id = button.dataset.change || button.dataset.remove;
  const quantity = button.dataset.remove ? 0 : cart[id] + Number(button.dataset.delta);
  const label = button.getAttribute('aria-label');
  saveCart(updateCart(cart, id, quantity));
  const remaining = Array.from($('#cart-items').querySelectorAll('button')).find(candidate => candidate.getAttribute('aria-label') === label && !candidate.disabled);
  (remaining || $('#close-cart')).focus();
});
$('#checkout').addEventListener('click', () => {
  if (totals(cart).count === 0) return;
  const saved = saveCart({});
  $('#cart').close();
  notify(saved ? 'Demo order placed! No payment taken. Thanks for exploring Form & Field.' : 'Demo order placed. No payment taken; your saved bag could not be cleared.');
});
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  try {
    cart = parseCart(event.key === null ? null : event.newValue);
    renderCart();
  } catch (error) {
    console.error('Unable to synchronize the shopping bag:', error);
    notify('A bag update from another tab could not be read. Keeping this bag.');
  }
});
renderProducts();
renderCart();
