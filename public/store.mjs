export const products = [
  { id: 'vase', name: 'The Arc Vase', detail: 'Terracotta / Hand-finished', category: 'Living', price: 4800, badge: 'Bestseller', bg: '#ece6de', colors: ['#bf805e', '#e3d8c1', '#626e58'] },
  { id: 'headphones', name: 'Still Wireless Headphones', detail: 'Forest / Quiet by nature', category: 'Tech', price: 12900, badge: 'Good sound. Less noise.', bg: '#e3e7df', colors: ['#45584b', '#d2c9b8', '#393b39'] },
  { id: 'bag', name: 'The Everyday Tote', detail: 'Natural / Organic cotton', category: 'Everyday', price: 3600, badge: '', bg: '#eee9df', colors: ['#ded1b2', '#8a9278', '#353b37'] },
  { id: 'lamp', name: 'Milo Table Light', detail: 'Sand / A softer kind of glow', category: 'Living', price: 8900, badge: 'New addition', bg: '#e9e3d8', colors: ['#d3c09d', '#a4674e', '#747d64'] },
  { id: 'bottle', name: 'The Daybreak Bottle', detail: 'Sage / 750 ml insulated', category: 'Everyday', price: 3200, badge: '', bg: '#e4e8df', colors: ['#9ca98c', '#d2baa0', '#626e78'] },
  { id: 'chair', name: 'Sunday Lounge Chair', detail: 'Oak & linen / Take a moment', category: 'Living', price: 24900, badge: 'Made for slow Sundays', bg: '#ece8df', colors: ['#d8c9a9', '#8b9278'] }
];

export const MAX_QUANTITY = 20;
export const PROMO_CODE = 'FIELD10';
export const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(cents / 100);

export function updateCart(cart, id, quantity) {
  if (!products.some(product => product.id === id)) throw new Error('Unknown product');
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
    throw new Error(`Please choose a quantity between 0 and ${MAX_QUANTITY}.`);
  }
  const next = { ...cart };
  if (quantity === 0) delete next[id];
  else next[id] = quantity;
  return next;
}

export function parseCart(raw) {
  if (raw === null) return {};
  const value = JSON.parse(raw);
  if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('Invalid saved bag');
  return Object.entries(value).reduce((cart, [id, quantity]) => updateCart(cart, id, quantity), {});
}

export function evaluatePromo(code, subtotal) {
  if (code.trim().toUpperCase() !== PROMO_CODE) {
    return { discount: 0, error: 'Enter a valid promo code.' };
  }
  if (subtotal <= 5000) {
    return { discount: 0, error: `Your subtotal must be more than $50 to use ${PROMO_CODE}.` };
  }
  return { discount: Math.round(subtotal / 10), error: '' };
}

export function totals(cart, promoCode = '') {
  const subtotal = products.reduce((sum, product) => sum + product.price * (cart[product.id] || 0), 0);
  const count = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const shipping = subtotal === 0 || subtotal >= 10000 ? 0 : 800;
  const discount = promoCode ? evaluatePromo(promoCode, subtotal).discount : 0;
  return { subtotal, discount, shipping, total: subtotal - discount + shipping, count };
}
