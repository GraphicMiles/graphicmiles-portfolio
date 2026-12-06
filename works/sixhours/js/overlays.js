// Overlay contents: bag drawer, search, menu, delivery area picker and quick add.
import { categories, products } from "./data.js";
import { cartTotals, findProducts, getProduct, getVariant, minPrice, quoteDelivery, DELIVERY_POLICY, getCity, productAvailability, policyLabels } from "./domain.js";
import { icon } from "./icons.js";
import { money, escapeHTML, image, dial, $, $$, watchImages } from "./ui.js";
import { stepper, emptyState } from "./components.js";

/* ---------- Bag (lerinart drawer + clubzira "you may also like") ---------- */

export function bagContent(state) {
  const totals = cartTotals(state.cart);
  if (!totals.count) {
    const picks = findProducts().slice(0, 4);
    return `<div class="bag bag-empty">
      ${emptyState({ title: "Your bag is empty", text: "Looks like you haven’t added anything yet.", action: { href: "#shop", label: "Continue shopping", close: true } })}
      ${upsell(picks, "Popular right now")}
    </div>`;
  }
  const quote = quoteDelivery(state.location, state.cart);
  const inBag = new Set(totals.items.map((item) => item.productId));
  const picks = findProducts({ sort: "price-asc" }).filter((product) => !inBag.has(product.id) && product.category === "accessories").slice(0, 4);
  return `<div class="bag">
    <div class="bag-scroll">
      <div class="bag-clock" data-clock data-size="18"><span data-clock-line></span></div>
      <ul class="bag-lines">${totals.items.map((item) => {
        const limit = productAvailability(state.cart, item.productId, state.location?.city || null).limit;
        const max = Math.max(item.quantity, limit - (productAvailability(state.cart, item.productId, state.location?.city || null).inBag - item.quantity));
        return `<li class="bag-line" data-key="${item.key}">
          <a class="bag-media" href="#product/${item.productId}" data-close>${image(item.product.images[0], "", { width: 200, height: 200 })}</a>
          <div class="bag-info">
            <div class="bag-top"><a href="#product/${item.productId}" data-close>${escapeHTML(item.product.name)}</a><b>${money(item.lineTotal)}</b></div>
            <p class="muted small">${escapeHTML(item.variant.label)}${item.product.variants.length > 1 ? "" : ` · ${escapeHTML(item.product.finish)}`}</p>
            <div class="bag-controls">
              ${stepper({ value: item.quantity, key: item.key, max, size: "stepper-small" })}
              <button type="button" class="icon-button" data-remove="${item.key}" aria-label="Remove ${escapeHTML(item.product.name)}">${icon("trash", 18)}</button>
            </div>
          </div>
        </li>`;
      }).join("")}</ul>
      ${picks.length ? upsell(picks, "Pairs well with") : ""}
    </div>
    <div class="bag-foot">
      <dl class="totals">
        <div><dt>Subtotal</dt><dd>${money(totals.subtotal)}</dd></div>
        <div><dt>Delivery</dt><dd>${quote.fee === null ? `<button type="button" class="text-link" data-action="open-location">Choose area</button>` : money(quote.fee)}</dd></div>
      </dl>
      <a class="pill pill-dark pill-tall wide" href="#checkout" data-close>Checkout · ${money(totals.subtotal + (quote.fee || 0))}</a>
      <button type="button" class="pill pill-plain wide" data-close>Continue shopping</button>
    </div>
  </div>`;
}

function upsell(list, title) {
  return `<section class="upsell"><h3 class="h4">${title}</h3><div class="upsell-row">${list.map((product) => `<div class="upsell-item">
    <a href="#product/${product.id}" data-close class="upsell-media">${image(product.images[0], "", { width: 200, height: 200 })}</a>
    <a href="#product/${product.id}" data-close class="upsell-name">${escapeHTML(product.name)}</a>
    <span class="upsell-row-bottom"><span>${money(minPrice(product))}</span>${product.variants.length === 1 ? `<button type="button" class="round round-small" data-action="add" data-product="${product.id}" data-variant="${product.variants[0].id}" data-quiet aria-label="Add ${escapeHTML(product.name)}">${icon("plus", 16)}</button>` : ""}</span>
  </div>`).join("")}</div></section>`;
}

/* ---------- Search (clubzira floating card with recently viewed) ---------- */

export function searchContent() {
  return `<div class="search">
    <form class="search-form" role="search" data-search-form>
      ${icon("search", 20)}
      <input type="search" name="q" placeholder="Search phones, laptops, audio…" autocomplete="off" enterkeyhint="search" aria-label="Search gadgets" data-autofocus>
      <button type="button" class="text-link search-clear" data-search-clear hidden>Clear</button>
    </form>
    <div class="search-results" data-search-results aria-live="polite"></div>
  </div>`;
}

export function searchResults(query, state) {
  const term = query.trim();
  if (!term) {
    const recent = state.recent.map(getProduct).filter(Boolean).slice(0, 4);
    return `${recent.length ? `<section><div class="search-head"><h3 class="h4">Recently viewed</h3><button type="button" class="text-link" data-clear-recent>Clear</button></div>${resultList(recent)}</section>` : ""}
      <section><h3 class="h4">Popular searches</h3><div class="chips">${["iPhone", "AirPods", "MacBook", "Speaker", "Charger", "iPad"].map((word) => `<button type="button" class="chip" data-suggest="${word}">${word}</button>`).join("")}</div></section>`;
  }
  const found = findProducts({ query: term });
  if (!found.length) return `<p class="search-none">No gadgets match “${escapeHTML(term)}”. Try a brand or a type, like Apple or speaker.</p>`;
  return `<section><h3 class="h4">${found.length} ${found.length === 1 ? "result" : "results"}</h3>${resultList(found.slice(0, 6))}</section>
    ${found.length > 6 ? `<a class="pill pill-soft wide" href="#shop?q=${encodeURIComponent(term)}" data-close>See all ${found.length} results</a>` : ""}`;
}

function resultList(list) {
  return `<ul class="result-list">${list.map((product) => `<li><a href="#product/${product.id}" data-close>
    <span class="result-media">${image(product.images[0], "", { width: 120, height: 120 })}</span>
    <span class="result-text"><span>${escapeHTML(product.name)}</span><small>${escapeHTML(product.brand)} · ${money(minPrice(product))}</small></span>
    ${icon("arrow-up-right", 18)}
  </a></li>`).join("")}</ul>`;
}

/* ---------- Menu (clubzira dark menu with section labels) ---------- */

export function menuContent(state) {
  return `<nav class="menu" aria-label="Menu">
    <p class="menu-label">Shop</p>
    <ul class="menu-links">${categories.map((category) => `<li><a href="#shop${category.id === "all" ? "" : `/${category.id}`}" data-close>${escapeHTML(category.label)}${icon("arrow-right", 20)}</a></li>`).join("")}
      <li><a href="#bundles" data-close>Gift sets${icon("arrow-right", 20)}</a></li></ul>
    <p class="menu-label">Help</p>
    <ul class="menu-links menu-links-small">
      <li><a href="#promise" data-close>Six-hour delivery</a></li>
      <li><button type="button" data-action="open-location">Delivery area</button></li>
      <li><a href="#checkout" data-close>Checkout</a></li>
    </ul>
    <div class="menu-clock" data-clock data-size="22"><span data-clock-line></span></div>
  </nav>`;
}

/* ---------- Delivery area picker ---------- */

export function locationContent(state, city = state.location?.city || "lagos") {
  const current = getCity(city);
  return `<div class="picker" data-picker data-city="${city}">
    <p class="muted">Six-hour delivery covers these areas. Orders are taken ${policyLabels.orderWindow}.</p>
    <div class="segmented" role="tablist" aria-label="City">${DELIVERY_POLICY.cities.map((item) => `<button type="button" role="tab" aria-selected="${item.id === city}" data-city="${item.id}">${escapeHTML(item.label)}<small>${money(item.fee)}</small></button>`).join("")}</div>
    <ul class="chips picker-areas">${current.areas.map((area) => `<li><button type="button" class="chip ${state.location?.city === city && state.location?.area === area.id ? "is-active" : ""}" data-set-area="${city}:${area.id}">${escapeHTML(area.label)}</button></li>`).join("")}</ul>
    ${state.location ? `<button type="button" class="pill pill-plain" data-clear-location>Clear my area</button>` : ""}
  </div>`;
}

/* ---------- Quick add (clubzira quick-add + variant picker) ---------- */

export function quickAddContent(product, state, variantId) {
  const variant = getVariant(product, variantId) || product.variants[0];
  const availability = productAvailability(state.cart, product.id, state.location?.city || null);
  return `<div class="quick" data-quick="${product.id}">
    <div class="quick-top">
      <div class="quick-media">${image(product.images[0], "")}</div>
      <div class="quick-info">
        <p class="muted">${escapeHTML(product.brand)}</p>
        <h3 class="h2">${escapeHTML(product.name)}</h3>
        <p class="pdp-price">${money(variant.price)}</p>
      </div>
    </div>
    <div class="quick-body">
      <div class="chips" role="radiogroup" aria-label="Option">${product.variants.map((item) => `<button type="button" class="chip chip-option ${item.id === variant.id ? "is-active" : ""}" role="radio" aria-checked="${item.id === variant.id}" data-quick-variant="${item.id}">${escapeHTML(item.label)}<small>${money(item.price)}</small></button>`).join("")}</div>
      <button type="button" class="pill pill-dark pill-tall wide" data-action="add" data-product="${product.id}" data-variant="${variant.id}" data-from-quick ${availability.reason ? "disabled" : ""} data-autofocus>Add to bag · ${money(variant.price)}</button>
      <a class="text-link" href="#product/${product.id}" data-close>View full details${icon("arrow-right", 16)}</a>
    </div>
  </div>`;
}

export { watchImages, $, $$, dial };

/* ---------- Account (clubzira / Shop sign-in sheet, sliding up from the bottom) ---------- */

const APPLE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>';

export function authTitle(state, view) {
  if (state.account) return view === "orders" ? "Your orders" : view === "profile" ? "Profile" : "Your account";
  return view === "code" ? "Enter your code" : "Sign in or create account";
}

export function authContent(state, { view = "start", email = "", news = false, error = "" } = {}) {
  if (state.account) return accountContent(state, view);
  if (view === "code") {
    return `<form class="auth" data-auth-code novalidate>
      <p class="auth-lead">We sent a 6-digit code to <strong>${escapeHTML(email)}</strong>. Any six digits work in this preview.</p>
      <div class="otp" role="group" aria-label="6-digit code">${Array.from({ length: 6 }, (_, index) => `<input inputmode="numeric" autocomplete="${index ? "off" : "one-time-code"}" maxlength="1" aria-label="Digit ${index + 1}" data-otp="${index}" ${index ? "" : "data-autofocus"}>`).join("")}</div>
      <p class="auth-error" data-auth-error aria-live="assertive">${escapeHTML(error)}</p>
      <button type="submit" class="pill pill-dark pill-tall wide">Verify and continue</button>
      <div class="auth-row">
        <button type="button" class="text-link" data-auth-back>${icon("arrow-left", 16)}Use a different email</button>
        <button type="button" class="text-link" data-auth-resend>Resend code</button>
      </div>
    </form>`;
  }
  return `<div class="auth">
    <button type="button" class="pill pill-dark pill-tall wide" data-auth-apple>${APPLE}Continue with Apple</button>
    <p class="auth-or">or</p>
    <form class="auth-email" data-auth-email novalidate>
      <label class="sr-only" for="auth-email">Email</label>
      <input id="auth-email" type="email" name="email" placeholder="Email" autocomplete="email" inputmode="email" enterkeyhint="go" value="${escapeHTML(email)}" data-autofocus>
      <button type="submit" class="auth-go" aria-label="Continue with email">${icon("arrow-right", 20)}</button>
    </form>
    <p class="auth-error" data-auth-error aria-live="assertive">${escapeHTML(error)}</p>
    <label class="check"><input type="checkbox" name="news" data-auth-news ${news ? "checked" : ""}><span class="check-box">${icon("check", 14)}</span><span>Email me with new arrivals and offers</span></label>
    <div class="auth-shortcuts">
      <button type="button" class="pill pill-soft" data-auth-need="orders">${icon("package", 18)}Orders</button>
      <button type="button" class="pill pill-soft" data-auth-need="profile">${icon("circle-user", 18)}Profile</button>
    </div>
    <p class="auth-fine">A design preview. Nothing leaves this device.</p>
  </div>`;
}

function accountContent(state, view) {
  const account = state.account;
  if (view === "orders") {
    const order = state.order;
    return `<div class="auth">
      ${order ? `<a class="order-row" href="#demo/${order.id}" data-close>
        <span class="order-thumbs">${order.items.slice(0, 3).map((item) => image(item.image, "", { width: 120, height: 120 })).join("")}</span>
        <span class="order-text"><strong>${escapeHTML(order.id)}</strong><small>${order.items.reduce((sum, item) => sum + item.quantity, 0)} items · ${money(order.total)}</small></span>
        ${icon("chevron-right", 18)}
      </a>` : `<p class="auth-lead">No orders yet. Orders you place in this preview show up here.</p>`}
      <button type="button" class="text-link" data-auth-view="start">${icon("arrow-left", 16)}Back to account</button>
    </div>`;
  }
  if (view === "profile") {
    return `<div class="auth">
      <dl class="profile">
        <div><dt>Signed in with</dt><dd>${account.method === "apple" ? "Apple" : escapeHTML(account.email)}</dd></div>
        <div><dt>Delivery area</dt><dd>${state.location ? escapeHTML(locationName(state)) : "Not set"}</dd></div>
        <div><dt>News and offers</dt><dd>${account.news ? "Subscribed" : "Off"}</dd></div>
      </dl>
      <button type="button" class="pill pill-soft wide" data-action="open-location">Change delivery area</button>
      <button type="button" class="text-link" data-auth-view="start">${icon("arrow-left", 16)}Back to account</button>
    </div>`;
  }
  return `<div class="auth">
    <div class="account-card">
      <span class="account-avatar">${escapeHTML((account.method === "apple" ? "A" : account.email[0]).toUpperCase())}</span>
      <span><small>Signed in as</small><strong>${account.method === "apple" ? "Apple ID" : escapeHTML(account.email)}</strong></span>
    </div>
    <div class="auth-shortcuts">
      <button type="button" class="pill pill-soft" data-auth-view="orders">${icon("package", 18)}Orders</button>
      <button type="button" class="pill pill-soft" data-auth-view="profile">${icon("circle-user", 18)}Profile</button>
    </div>
    <button type="button" class="pill pill-plain wide" data-auth-signout>${icon("log-out", 18)}Sign out</button>
  </div>`;
}

function locationName(state) {
  const city = getCity(state.location.city);
  return `${city.areas.find((area) => area.id === state.location.area)?.label}, ${city.label}`;
}
