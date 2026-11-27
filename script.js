'use strict';

const select = (selector, scope = document) => scope.querySelector(selector);
const selectAll = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const icon = name => `<svg class="icon icon-${name}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const currency = (cents) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0
}).format(cents / 100);

/* Read the sample catalog from the product grid so cards and commerce share one source. */
const productCards = selectAll('[data-product]');
const products = new Map(productCards.map(card => [card.dataset.product, {
  title: select('h3', card).textContent,
  price: Math.round(Number(card.dataset.price) * 100),
  image: select('.product-photo', card).getAttribute('src'),
  tone: select('.product-media', card).classList.contains('tone-mint') ? 'tone-mint' : 'tone-peach',
  card
}]));
products.set('terra-bundle', {
  title: 'Terra 120 Habitat Bundle', price: 49385,
  image: products.get('terra-120').image, tone: 'tone-peach'
});

const species = new Map(selectAll('.species-card').map(card => [
  card.dataset.speciesLink, select('h3', card).textContent
]));
const extraCategories = {
  decor: { label: 'Décor & Hides', products: ['stone-hide', 'cork'] },
  accessories: { label: 'Accessories', products: ['drainage', 'basking'] }
};
const filterButtons = selectAll('[data-filter]');
const catalogStatus = select('#catalog-status');

function filterCatalog(category = 'all', animal = '') {
  const extraCategory = extraCategories[category];
  let count = 0;
  for (const card of productCards) {
    const categoryMatch = category === 'all' || card.dataset.category === category ||
      extraCategory?.products.includes(card.dataset.product);
    const speciesMatch = !animal || card.dataset.species.split(' ').includes(animal);
    card.hidden = !(categoryMatch && speciesMatch);
    if (!card.hidden) count++;
  }
  for (const button of filterButtons) {
    button.setAttribute('aria-pressed', String(!animal && button.dataset.filter === category));
  }
  const label = species.get(animal) || extraCategory?.label;
  catalogStatus.textContent = label ? `${label} · ${count} products` : '';
}

for (const button of filterButtons) {
  button.addEventListener('click', () => filterCatalog(button.dataset.filter));
}

/* Navigation and native modal dialogs */
const shopMenu = select('.shop-menu');
const desktopLayout = matchMedia('(min-width: 64rem)');
const mobileMenu = select('#mobile-menu');
const dialogs = selectAll('dialog');
let dialogTrigger;

function openDialog(dialog, trigger) {
  if (dialog.open) return;
  const currentDialog = select('dialog[open]');
  const originalTrigger = currentDialog ? dialogTrigger : trigger;
  currentDialog?.close();
  dialogTrigger = originalTrigger;
  shopMenu.open = false;
  dialog.showModal();
}

function closeDialog(dialog, restoreFocus = true) {
  dialog.close();
  if (restoreFocus && dialogTrigger?.getClientRects().length) dialogTrigger.focus();
}

for (const dialog of dialogs) {
  select('[data-close]', dialog).addEventListener('click', () => closeDialog(dialog));
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeDialog(dialog);
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls = selectAll('a[href], button, input, summary', dialog)
      .filter(control => !control.disabled && control.getClientRects().length);
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) closeDialog(dialog);
  });
}

desktopLayout.addEventListener('change', () => {
  if (desktopLayout.matches && mobileMenu.open) closeDialog(mobileMenu, false);
  if (!desktopLayout.matches) shopMenu.open = false;
});
document.addEventListener('click', event => {
  if (shopMenu.open && !shopMenu.contains(event.target)) shopMenu.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && shopMenu.open) {
    shopMenu.open = false;
    select('summary', shopMenu).focus();
  }
});

function focusAnchor(id) {
  const target = document.getElementById(id);
  if (!target) return;
  if (target instanceof HTMLDetailsElement) target.open = true;
  const focusTarget = target.matches('main, body') ? target : select('h2, summary', target) || target;
  if (focusTarget.tabIndex < 0) focusTarget.setAttribute('tabindex', '-1');
  focusTarget.focus({ preventScroll: true });
  if (location.hash !== `#${id}`) history.replaceState(null, '', `#${id}`);
  target.scrollIntoView({ block: 'start' });
}

function showProduct(id) {
  const product = products.get(id);
  if (!product?.card) return;
  filterCatalog();
  closeDialog(select('#search-panel'), false);
  focusAnchor(`product-${id}`);
}

/* Static cart. Store integer cents and keep the mock cart across reloads when supported. */
const cartPanel = select('#cart-panel');
const cartItems = select('#cart-items');
const shippingMessage = select('#shipping-message');
const shippingProgress = select('#shipping-progress');
const checkout = select('#checkout');
const checkoutStatus = select('#checkout-status');
const freeShipping = Number(shippingProgress.max);
const storageKey = 'terralume-demo-cart-v1';
const cart = new Map();

try {
  const saved = JSON.parse(localStorage.getItem(storageKey)) || [];
  for (const [id, quantity] of saved) {
    if (products.has(id) && Number.isInteger(quantity) && quantity > 0) {
      cart.set(id, Math.min(99, quantity));
    }
  }
} catch { /* Storage is optional, including when opened directly as a file. */ }

function renderCart() {
  let subtotal = 0;
  let count = 0;
  const lines = [];
  for (const [id, quantity] of cart) {
    const { title, price, image, tone } = products.get(id);
    count += quantity;
    subtotal += price * quantity;
    lines.push(`<article class="cart-item" data-cart-line="${id}">
      <img class="art product-photo ${tone}" src="${image}" width="72" height="72" alt="" decoding="async">
      <div><h3>${title}</h3><div class="quantity" aria-label="Quantity controls">
        <button class="icon-button" type="button" data-quantity="-1" aria-label="Decrease quantity for ${title}">${icon('minus')}</button>
        <span aria-label="Quantity ${quantity}">${quantity}</span>
        <button class="icon-button" type="button" data-quantity="1" aria-label="Increase quantity for ${title}" ${quantity === 99 ? 'disabled' : ''}>${icon('plus')}</button>
        <button class="remove-item" type="button" data-remove aria-label="Remove ${title}">Remove</button>
      </div></div><strong class="cart-item-price">${currency(price * quantity)}</strong>
    </article>`);
  }
  cartItems.innerHTML = lines.join('') || '<div class="empty-cart"><p>Your cart is empty.</p><a href="#bestsellers" class="button button-jade" data-shop-filter="all">Browse products</a></div>';
  for (const counter of selectAll('[data-cart-count]')) counter.textContent = count > 99 ? '99+' : count;
  for (const trigger of selectAll('[data-cart-open]')) trigger.setAttribute('aria-label', `Cart, ${count} ${count === 1 ? 'item' : 'items'}`);
  shippingProgress.value = Math.min(subtotal, freeShipping);
  shippingMessage.textContent = subtotal >= freeShipping ? 'Your cart qualifies for free shipping.' :
    `${currency(freeShipping - subtotal)} away from free shipping.`;
  select('#cart-total').textContent = currency(subtotal);
  checkout.disabled = count === 0;
  checkoutStatus.textContent = 'Demo cart';
}

function updateCart(id, quantity) {
  if (!products.has(id)) return;
  if (quantity > 0) cart.set(id, Math.min(99, quantity));
  else cart.delete(id);
  try {
    localStorage.setItem(storageKey, JSON.stringify([...cart]));
  } catch { /* Continue with the in-memory cart. */ }
  renderCart();
}

cartItems.addEventListener('click', event => {
  const control = event.target.closest('[data-quantity], [data-remove]');
  if (!control) return;
  const line = control.closest('[data-cart-line]');
  const id = line.dataset.cartLine;
  const change = Number(control.dataset.quantity);
  updateCart(id, control.hasAttribute('data-remove') ? 0 : cart.get(id) + change);
  const updatedLine = select(`[data-cart-line="${id}"]`, cartItems);
  const next = updatedLine && select(`[data-quantity="${change}"]:not(:disabled)`, updatedLine);
  (next || select('button, a', updatedLine || cartItems) || select('[data-close]', cartPanel)).focus();
});
checkout.addEventListener('click', () => {
  checkoutStatus.textContent = 'Checkout preview. This storefront concept does not place orders.';
});
renderCart();

/* Search, editorial previews, and mock service entry points */
const searchPanel = select('#search-panel');
const searchInput = select('#search-input');
const searchResults = select('#search-results');

function renderSearch() {
  const tokens = searchInput.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = [...products].filter(([, { card, title }]) => {
    if (!card) return false;
    const animals = card.dataset.species.split(' ').map(id => species.get(id)).join(' ');
    const searchable = `${title} ${select('.spec', card).textContent} ${animals} ${card.dataset.category}`.toLowerCase();
    return tokens.every(token => searchable.includes(token));
  });
  searchResults.innerHTML = matches.map(([id, product]) =>
    `<a href="#product-${id}" data-search-result="${id}">${product.title} ${icon('diagonal')}</a>`
  ).join('') || '<p>No matches. Try a species, enclosure or lighting term.</p>';
}
searchInput.addEventListener('input', renderSearch);

const messagePanel = select('#message-panel');
const messages = {
  account: ['Your account', 'The account area is a storefront preview. Order history and sign-in will be available through the live store.'],
  contact: ['Talk to a keeper', 'When you reach out, include your reptile’s species, current enclosure dimensions and what you want to change.', 'The contact channel will open with the live store.'],
  share: ['Share your build', 'When submissions open, send a photo of the full enclosure, your reptile’s species and the handle you want us to credit.'],
  instagram: ['Terralume on Instagram', 'The Instagram profile will be linked when the brand account is ready.'],
  youtube: ['Terralume on YouTube', 'The YouTube channel will be linked when the brand account is ready.']
};
const guides = {
  'dragon-guide': ['Setting up a bearded dragon habitat', 'Set aside space for a basking platform at one end and a cooler retreat at the other. Leave an open path between them so the bearded dragon can move freely.', 'Before your reptile moves in, check the temperatures at both ends, confirm the UVB fixture placement, and make sure rocks and branches cannot shift.'],
  'humidity-guide': ['Humidity 101', 'Place a digital hygrometer where the reptile spends time. A reading near a mist nozzle or directly above a water dish can give a different picture from the rest of the habitat.', 'Record readings before and after misting and as the enclosure dries. Compare that daily pattern with care guidance for the species you keep.'],
  'bioactive-guide': ['Bioactive for beginners', 'Choose drainage, substrate, live plants and a compatible clean-up crew around the needs of your reptile. In a planted tropical setup, a mesh separator helps keep substrate out of the drainage layer.', 'Give the plants and clean-up crew time to establish. Keep checking conditions and remove food and visible waste during daily care.']
};

function showMessage([title, ...paragraphs], trigger) {
  select('#message-title').textContent = title;
  select('#message-copy').replaceChildren(...paragraphs.map(text => {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    return paragraph;
  }));
  openDialog(messagePanel, trigger);
}

document.addEventListener('click', event => {
  const trigger = event.target.closest('a, button');
  if (!trigger || event.defaultPrevented) return;
  if (trigger instanceof HTMLAnchorElement && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
  const data = trigger.dataset;
  if (data.open) {
    const dialog = document.getElementById(data.open);
    if (dialog === searchPanel) {
      searchInput.value = '';
      renderSearch();
    }
    openDialog(dialog, trigger);
  } else if (data.message || data.guide) {
    event.preventDefault();
    showMessage(data.message ? messages[data.message] : guides[data.guide], trigger);
  } else if (data.cartOpen !== undefined) {
    openDialog(cartPanel, trigger);
  } else if (data.add) {
    updateCart(data.add, (cart.get(data.add) || 0) + 1);
    openDialog(cartPanel, trigger);
  } else if (data.searchResult) {
    event.preventDefault();
    showProduct(data.searchResult);
  } else if (trigger.hash) {
    const id = trigger.hash.slice(1);
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    if (data.shopFilter || data.speciesLink) filterCatalog(data.shopFilter || 'all', data.speciesLink);
    const dialog = trigger.closest('dialog');
    if (dialog?.open) closeDialog(dialog, false);
    shopMenu.open = false;
    focusAnchor(id);
  }
});

const newsletter = select('#newsletter-form');
newsletter.addEventListener('submit', event => {
  event.preventDefault();
  select('#newsletter-status').textContent = 'Signup preview complete. Your email was not collected.';
  newsletter.reset();
});

if (location.hash.startsWith('#faq-')) {
  const question = document.getElementById(location.hash.slice(1));
  if (question instanceof HTMLDetailsElement) question.open = true;
}

/* Keep content visible even without JavaScript or motion. */
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.2 });
  for (const item of selectAll('.reveal')) observer.observe(item);
}
