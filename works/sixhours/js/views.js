// Pages. Each view returns { title, html, skeleton?, mount?(root, ctx) }.
import { categories, products, bundles } from "./data.js";
import {
  getProduct, getVariant, minPrice, findProducts, productAvailability, getBundle, bundleItems, bundlePrice, bundleAvailability,
  cartTotals, quoteDelivery, DELIVERY_POLICY, policyLabels, getCity, locationLabel, validLocation
} from "./domain.js";
import { icon } from "./icons.js";
import { money, escapeHTML, image, dial, sk, skLine, skRepeat, plural } from "./ui.js";
import { productCard, productGrid, bundleCard, sectionHead, stepper, deliveryLine, emptyState, categoryLabel } from "./components.js";

const byIds = (ids) => ids.map(getProduct).filter(Boolean);

/* ---------- Home ---------- */

// The strip runs category by category, so the word line at the bottom can follow it.
const heroWords = ["phones", "laptops", "tablets", "audio", "accessories"];
const heroPicks = byIds(["iphone-16", "galaxy-a17", "macbook-air", "ipad-air", "ipad-mini", "airpods-pro", "beats-solo3", "jbl-flip-6", "airpods-4", "watch-series-10", "magic-keyboard", "magic-mouse", "airtag-pack"]);

function heroStrip() {
  return heroPicks.map((product, index) => `<a class="strip-tile" href="#product/${product.id}" draggable="false" data-cat="${product.category}" aria-label="${escapeHTML(product.name)}">${image(`images/hero/${product.id}.webp`, "", { width: 960, height: 480, eager: index < 6 })}</a>`).join("");
}

function heroLine() {
  return heroWords.map((word, index) => `<a href="#shop/${word}" data-word="${word}"${index ? "" : " aria-current=\"true\""}>${word}</a>`).join('<span class="hero-comma">, </span>');
}

function homeView(state) {
  const featured = findProducts({ sort: "featured" }).slice(0, 8);
  const spotlight = getBundle("workday-edit");
  const otherSets = bundles.filter((bundle) => bundle.id !== spotlight.id).slice(0, 4);
  const coverFor = { phones: "iphone-16", laptops: "macbook-air", tablets: "ipad-air", audio: "airpods-pro", accessories: "watch-series-10" };
  const recent = byIds(state.recent).slice(0, 4);
  return {
    title: "sixhours | Everyday tech, at your door in six hours",
    html: `
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-frame">
        <h1 id="hero-title" class="hero-title">Everyday tech,<br class="hero-br"> at your door in&nbsp;<span class="accent-text">six&nbsp;hours</span>.</h1>
        <div class="strip" data-strip aria-label="Featured gadgets">
          <div class="strip-track">${heroStrip()}</div>
        </div>
        <p class="hero-line" aria-label="Shop by category">${heroLine()}</p>
        <div class="hero-ctas">
          <a class="pill pill-accent" href="#shop">Shop gadgets</a>
          <a class="pill pill-quiet-dark" href="#promise">How it works</a>
        </div>
      </div>
    </section>

    <section class="container section" aria-labelledby="cat-title">
      ${sectionHead('<span id="cat-title">Shop by category</span>', { href: "#shop", label: "Shop all" })}
      <div class="covers" data-rail aria-label="Categories">
        ${categories.filter((category) => category.id !== "all").map((category) => {
          const product = getProduct(coverFor[category.id]);
          const from = Math.min(...products.filter((item) => item.category === category.id).map(minPrice));
          return `<a class="cover" href="#shop/${category.id}">
            <span class="cover-media">${image(product.images[0], "")}</span>
            <span class="cover-label">${escapeHTML(category.label)}</span>
            <span class="cover-count">From ${money(from)}</span>
          </a>`;
        }).join("")}
      </div>
    </section>

    <section class="container section" aria-labelledby="new-title">
      ${sectionHead('<span id="new-title">Most ordered this week</span>', { href: "#shop", label: "See all" })}
      ${productGrid(featured, state, { eagerCount: 0 })}
    </section>

    <section class="container section" aria-labelledby="set-title">
      <div class="spotlight">
        <a class="spotlight-media" href="#bundle/${spotlight.id}" aria-label="${escapeHTML(spotlight.name)}">${image(spotlight.image, "")}</a>
        <div class="spotlight-copy">
          <p class="kicker">Gift set</p>
          <h2 id="set-title" class="h1">${escapeHTML(spotlight.name)}</h2>
          <p class="lead">${escapeHTML(spotlight.description)}</p>
          <ul class="mini-list">${bundleItems(spotlight).map((item) => `<li>${image(item.product.images[0], "", { width: 120, height: 120 })}<span>${escapeHTML(item.product.name)}<small>${escapeHTML(item.variant.label)}</small></span><b>${money(item.lineTotal)}</b></li>`).join("")}</ul>
          <div class="row-actions">
            <button type="button" class="pill pill-dark" data-action="add-bundle" data-bundle="${spotlight.id}">Add set · ${money(bundlePrice(spotlight))}</button>
            <a class="pill pill-soft" href="#bundles">All gift sets</a>
          </div>
        </div>
      </div>
      <div class="rail" data-rail aria-label="Gift sets">${otherSets.map(bundleCard).join("")}</div>
    </section>

    <section class="container section" aria-labelledby="promise-title">
      <div class="promise">
        <div class="promise-head">
          <h2 id="promise-title" class="h1">How six hours works</h2>
          <a class="text-link" href="#promise">Delivery areas and fees${icon("arrow-right", 16)}</a>
        </div>
        <ol class="steps">
          <li>${dial(0.25, 56)}<h3 class="h3">Order by 3 pm</h3><p>The order window runs daily, ${policyLabels.orderWindow}.</p></li>
          <li>${dial(0.5, 56)}<h3 class="h3">Packed and on its way</h3><p>Your order leaves a nearby hub, sealed, within the hour.</p></li>
          <li>${dial(1, 56)}<h3 class="h3">At your door</h3><p>Within six hours of ordering, in selected Lagos and Abuja areas.</p></li>
        </ol>
      </div>
    </section>

    ${recent.length ? `<section class="container section" aria-labelledby="recent-title">
      ${sectionHead('<span id="recent-title">Recently viewed</span>')}
      ${productGrid(recent, state, { eagerCount: 0 })}
    </section>` : ""}`
  };
}

/* ---------- Shop ---------- */

const SORTS = [["featured", "Featured"], ["price-asc", "Price, low to high"], ["price-desc", "Price, high to low"], ["name", "Name, A to Z"]];

function shopSkeleton() {
  return `<div class="container page">
    <div class="shop-head">${skLine(240, 44)}${skLine(96, 16)}</div>
    <div class="shop-bar">
      <div class="chips">${skRepeat(6, () => sk("sk-pill"))}</div>
      <div class="shop-tools">${sk("sk-pill", "width:150px")}${sk("sk-pill", "width:88px")}</div>
    </div>
    <div class="grid grid-4">${skRepeat(8, () => `<div class="card">${sk("sk-square")}<div class="card-body">${skLine("82%", 15)}${skLine("48%", 12)}${skLine("38%", 15)}</div>${sk("sk-pill sk-pill-wide")}</div>`)}</div>
  </div>`;
}

function shopView(state, { category = "all", query = "", sort = "featured", view = "4" }) {
  const valid = categories.some((item) => item.id === category) ? category : "all";
  const list = findProducts({ category: valid, query, sort });
  const title = query ? `Results for “${escapeHTML(query)}”` : valid === "all" ? "All gadgets" : categoryLabel(valid);
  const href = (id) => `#shop${id === "all" ? "" : `/${id}`}`;
  return {
    title: `${query ? `Search: ${query}` : categoryLabel(valid)} | sixhours`,
    skeleton: shopSkeleton(),
    html: `<div class="container page">
      <div class="shop-head">
        <h1 class="h1">${title}</h1>
        <p class="muted">${plural(list.length, "product")}</p>
      </div>
      <div class="shop-bar">
        <nav class="chips" aria-label="Categories">${categories.map((item) => `<a class="chip ${item.id === valid && !query ? "is-active" : ""}" href="${href(item.id)}" ${item.id === valid && !query ? 'aria-current="page"' : ""}>${escapeHTML(item.label)}</a>`).join("")}</nav>
        <div class="shop-tools">
          <label class="select"><span class="sr-only">Sort by</span>
            <select data-sort>${SORTS.map(([id, label]) => `<option value="${id}" ${id === sort ? "selected" : ""}>${label}</option>`).join("")}</select>
            ${icon("chevron-down", 16)}
          </label>
          <div class="toggle" role="group" aria-label="Grid size">
            <button type="button" data-grid="4" aria-label="Small tiles" aria-pressed="${view === "4"}">${gridIcon(4)}</button>
            <button type="button" data-grid="2" aria-label="Large tiles" aria-pressed="${view === "2"}">${gridIcon(2)}</button>
          </div>
        </div>
      </div>
      ${list.length ? productGrid(list, state, { columns: view === "2" ? 2 : 4, className: "shop-grid" }) : `<div class="empty">
        <span class="empty-icon">${icon("search", 26)}</span>
        <h2 class="h3">Nothing matches “${escapeHTML(query)}”</h2>
        <p>Try a brand or a product type, like Apple, speaker or charger.</p>
        <a class="pill pill-dark" href="#shop">Clear search</a>
      </div>`}
    </div>`
  };
}

function gridIcon(columns) {
  const cells = columns === 4 ? [[3, 3], [10.5, 3], [3, 10.5], [10.5, 10.5]] : [[3, 3], [3, 10.5]];
  const width = columns === 4 ? 4.5 : 12;
  return `<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">${cells.map(([x, y]) => `<rect x="${x}" y="${y}" width="${width}" height="4.5" rx="1.5"/>`).join("")}</svg>`;
}

/* ---------- Product ---------- */

function gallery(images, name) {
  return `<div class="gallery" data-gallery>
    <div class="gallery-track" tabindex="0" aria-label="${escapeHTML(name)} images">
      ${images.map((src, index) => `<figure class="gallery-slide">${image(src, `${name}, view ${index + 1} of ${images.length}`, { eager: index === 0 })}</figure>`).join("")}
    </div>
    ${images.length > 1 ? `<div class="gallery-nav">
      <button type="button" class="round" data-slide="-1" aria-label="Previous image">${icon("chevron-left", 18)}</button>
      <div class="dots">${images.map((_, index) => `<button type="button" data-dot="${index}" aria-label="Image ${index + 1}" ${index === 0 ? 'aria-current="true"' : ""}></button>`).join("")}</div>
      <button type="button" class="round" data-slide="1" aria-label="Next image">${icon("chevron-right", 18)}</button>
    </div>` : ""}
  </div>`;
}

function productSkeleton() {
  return `<div class="container page">
    ${skLine(132, 14)}
    <div class="pdp">
      <div class="pdp-info">
        ${skLine(72, 12)}
        ${skLine("88%", 36)}
        ${skLine("78%", 14)}
        ${skLine("64%", 14)}
        <div class="sk-accordions">${skLine("100%", 52)}${skLine("100%", 52)}${skLine("100%", 52)}</div>
      </div>
      <div class="pdp-gallery">
        ${sk("sk-square sk-gallery")}
        <div class="gallery-nav">${skLine(148, 36)}</div>
      </div>
      <div class="pdp-buy">
        ${skLine(148, 28)}
        ${skLine(72, 12)}
        <div class="chips">${sk("sk-pill")}${sk("sk-pill")}</div>
        ${skLine(64, 12)}
        ${sk("sk-pill", "width:132px;height:40px")}
        <div class="buy-row">${sk("sk-pill", "width:118px;height:56px")}${sk("sk-pill", "width:150px;height:56px")}</div>
        ${sk("sk-pill sk-pill-wide sk-tall")}
        ${sk("sk-box")}
        <div class="sk-notes">${skLine("70%", 13)}${skLine("55%", 13)}</div>
      </div>
    </div>
  </div>`;
}

export function buyBox(product, state, selected) {
  const variant = getVariant(product, selected.variant) || product.variants[0];
  const city = state.location?.city || null;
  const availability = productAvailability(state.cart, product.id, city);
  const max = Math.max(1, availability.remaining);
  const quantity = Math.min(selected.quantity, max);
  const blocked = availability.reason !== null;
  const note = availability.reason === "city" ? `Not available in ${getCity(city).label} right now.` : availability.reason === "bag" ? `You have the maximum of ${availability.limit} in your bag.` : availability.inBag ? `${availability.inBag} already in your bag.` : "";
  return `<div class="price-row"><p class="pdp-price">${money(variant.price * quantity)}</p><button type="button" class="round" data-action="share" aria-label="Share ${escapeHTML(product.name)}">${icon("share", 18)}</button></div>
    ${product.variants.length > 1 ? `<div class="field-label">Option</div><div class="chips" role="radiogroup" aria-label="Option">${product.variants.map((item) => `<button type="button" class="chip chip-option ${item.id === variant.id ? "is-active" : ""}" role="radio" aria-checked="${item.id === variant.id}" data-variant="${item.id}">${escapeHTML(item.label)}<small>${money(item.price)}</small></button>`).join("")}</div>` : ""}
    <div class="field-label">Finish</div><p class="finish"><span class="swatch" style="background:${product.swatch}"></span>${escapeHTML(product.finish)}</p>
    <div class="buy-row">
      ${stepper({ value: quantity, key: "pdp", max, size: "stepper-tall" })}
      <button type="button" class="pill pill-soft pill-tall grow" data-action="add-selected" ${blocked ? "disabled" : ""}>Add to bag</button>
    </div>
    <button type="button" class="pill pill-dark pill-tall wide" data-action="buy-now" ${blocked ? "disabled" : ""}>Buy it now</button>
    <p class="buy-note" aria-live="polite">${note}</p>`;
}

function productView(state, id, selected) {
  const product = getProduct(id);
  if (!product) return notFound();
  const related = findProducts({ category: product.category }).filter((item) => item.id !== product.id);
  const more = [...related, ...findProducts().filter((item) => item.category !== product.category)].slice(0, 4);
  const recent = byIds(state.recent.filter((item) => item !== id)).slice(0, 4);
  return {
    title: `${product.name} | sixhours`,
    skeleton: productSkeleton(),
    html: `<div class="container page">
      <a class="back" href="#shop/${product.category}">${icon("arrow-left", 16)}${escapeHTML(categoryLabel(product.category))}</a>
      <div class="pdp">
        <div class="pdp-info">
          <div class="pdp-intro">
            <p class="kicker">${escapeHTML(product.brand)}</p>
            <h1 class="h1 pdp-title">${escapeHTML(product.name)}</h1>
            <p class="lead">${escapeHTML(product.subtitle)}</p>
          </div>
          <div class="accordions">
            <details data-accordion open><summary>Overview${icon("chevron-down", 18)}</summary><div class="accordion-body"><p>${escapeHTML(product.description)}</p></div></details>
            <details data-accordion><summary>Specifications${icon("chevron-down", 18)}</summary><div class="accordion-body"><dl class="specs">${product.specs.map(([term, value]) => `<div><dt>${escapeHTML(term)}</dt><dd>${escapeHTML(value)}</dd></div>`).join("")}</dl></div></details>
            <details data-accordion><summary>In the box${icon("chevron-down", 18)}</summary><div class="accordion-body"><p>${escapeHTML(product.inBox)}</p></div></details>
            <details data-accordion><summary>Delivery and returns${icon("chevron-down", 18)}</summary><div class="accordion-body"><p>Order ${policyLabels.betweenWindow} for delivery within six hours in selected Lagos and Abuja areas. Unopened items can be returned within 7 days. This is a design preview, so no real orders are placed.</p></div></details>
          </div>
        </div>
        <div class="pdp-gallery">${gallery(product.images, product.name)}</div>
        <div class="pdp-buy">
          <div data-buybox>${buyBox(product, state, selected)}</div>
          ${deliveryLine(state)}
          <ul class="assurances">
            <li>${icon("shield", 18)}Sealed, with the maker’s warranty</li>
            <li>${icon("truck", 18)}${money(getCity("lagos").fee)} delivery in Lagos, ${money(getCity("abuja").fee)} in Abuja</li>
          </ul>
        </div>
      </div>
      <section class="section" aria-labelledby="more-title">
        ${sectionHead('<span id="more-title">You may also like</span>', { href: `#shop/${product.category}`, label: `More ${categoryLabel(product.category).toLowerCase()}` })}
        ${productGrid(more, state, { eagerCount: 0 })}
      </section>
      ${recent.length ? `<section class="section" aria-labelledby="recent-title">${sectionHead('<span id="recent-title">Recently viewed</span>')}${productGrid(recent, state, { eagerCount: 0 })}</section>` : ""}
    </div>`
  };
}

/* ---------- Gift sets ---------- */

function bundlesView() {
  return {
    title: "Gift sets | sixhours",
    html: `<div class="container page">
      <div class="shop-head">
        <h1 class="h1">Gift sets</h1>
        <p class="muted">Pairs that belong together, delivered in one trip. ${plural(bundles.length, "set")}.</p>
      </div>
      <div class="grid grid-3 sets-grid">${bundles.map(bundleCard).join("")}</div>
    </div>`
  };
}

function bundleView(state, id) {
  const bundle = getBundle(id);
  if (!bundle) return notFound();
  const items = bundleItems(bundle);
  const availability = bundleAvailability(state.cart, bundle.id, state.location?.city || null);
  const images = [bundle.image, ...items.map((item) => item.product.images[0])];
  return {
    title: `${bundle.name} | sixhours`,
    skeleton: productSkeleton(),
    html: `<div class="container page">
      <a class="back" href="#bundles">${icon("arrow-left", 16)}Gift sets</a>
      <div class="pdp pdp-set">
        <div class="pdp-gallery">${gallery(images, bundle.name)}</div>
        <div class="pdp-buy">
          <p class="kicker">Gift set</p>
          <h1 class="h1 pdp-title">${escapeHTML(bundle.name)}</h1>
          <p class="lead">${escapeHTML(bundle.description)}</p>
          <ul class="mini-list">${items.map((item) => `<li><a href="#product/${item.product.id}">${image(item.product.images[0], "", { width: 120, height: 120 })}</a><span><a href="#product/${item.product.id}">${escapeHTML(item.product.name)}</a><small>${escapeHTML(item.variant.label)}${item.quantity > 1 ? ` × ${item.quantity}` : ""}</small></span><b>${money(item.lineTotal)}</b></li>`).join("")}</ul>
          <p class="pdp-price">${money(bundlePrice(bundle))}</p>
          <button type="button" class="pill pill-dark pill-tall wide" data-action="add-bundle" data-bundle="${bundle.id}" ${availability.available ? "" : "disabled"}>Add set to bag</button>
          <p class="buy-note">${availability.available ? "Every item ships together in one delivery." : escapeHTML(availability.message)}</p>
          ${deliveryLine(state)}
        </div>
      </div>
      <section class="section" aria-labelledby="sets-title">
        ${sectionHead('<span id="sets-title">More gift sets</span>', { href: "#bundles", label: "All sets" })}
        <div class="rail" data-rail aria-label="Gift sets">${bundles.filter((item) => item.id !== bundle.id).map(bundleCard).join("")}</div>
      </section>
    </div>`
  };
}

/* ---------- Checkout ---------- */

function checkoutView(state) {
  const totals = cartTotals(state.cart);
  if (!totals.count) {
    return {
      title: "Checkout | sixhours",
      html: `<div class="container page">${emptyState({ title: "Your bag is empty", text: "Add something first, then come back to check out.", action: { href: "#shop", label: "Continue shopping" } })}</div>`
    };
  }
  const quote = quoteDelivery(state.location, state.cart);
  const fee = quote.fee ?? 0;
  return {
    title: "Checkout | sixhours",
    html: `<div class="container page">
      <a class="back" href="#shop">${icon("arrow-left", 16)}Keep shopping</a>
      <h1 class="h1">Checkout</h1>
      <div class="checkout">
        <form class="checkout-form" novalidate data-checkout>
          <section class="form-block">
            <h2 class="h3">Contact</h2>
            <div class="fields">
              <label class="field"><span>Full name</span><input name="name" autocomplete="name" required placeholder="Ada Okafor"></label>
              <label class="field"><span>Phone</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="0803 000 0000"></label>
              <label class="field field-wide"><span>Email <em>(optional)</em></span><input name="email" type="email" autocomplete="email" placeholder="ada@example.com"></label>
            </div>
          </section>
          <section class="form-block">
            <h2 class="h3">Delivery</h2>
            <button type="button" class="area-button" data-action="open-location">
              ${icon("pin", 20)}<span><small>Area</small>${escapeHTML(locationLabel(state.location))}</span><span class="text-link">Change</span>
            </button>
            <div class="fields">
              <label class="field field-wide"><span>Street address</span><input name="address" autocomplete="street-address" required placeholder="House number, street and landmark"></label>
              <label class="field field-wide"><span>Note for the rider <em>(optional)</em></span><input name="note" placeholder="Gate code, floor or a call before arrival"></label>
            </div>
            <div class="window ${quote.eligible ? "" : "is-warning"}">${quote.eligible ? dial(0.5, 28) : icon("alert", 22)}<span><strong>${escapeHTML(quote.headline)}</strong><span>${escapeHTML(quote.detail)}</span></span></div>
          </section>
          <section class="form-block">
            <h2 class="h3">Payment</h2>
            <div class="choices" role="radiogroup" aria-label="Payment">
              <label class="choice"><input type="radio" name="pay" value="transfer" checked><span><strong>Bank transfer</strong><small>Account details on the next screen</small></span></label>
              <label class="choice"><input type="radio" name="pay" value="delivery"><span><strong>Pay on delivery</strong><small>Card or transfer to the rider</small></span></label>
            </div>
            <p class="muted small">This is a design preview. No order is placed and no payment is taken.</p>
          </section>
          <p class="form-error" data-form-error aria-live="assertive"></p>
          <button type="submit" class="pill pill-dark pill-tall wide checkout-submit">Place order · ${money(totals.subtotal + fee)}</button>
        </form>
        <aside class="summary" aria-label="Order summary">
          <h2 class="h3">Your bag <span class="muted">${plural(totals.count, "item")}</span></h2>
          <ul class="summary-list">${totals.items.map((item) => `<li>${image(item.product.images[0], "", { width: 120, height: 120 })}<span>${escapeHTML(item.product.name)}<small>${escapeHTML(item.variant.label)} · Qty ${item.quantity}</small></span><b>${money(item.lineTotal)}</b></li>`).join("")}</ul>
          <dl class="totals">
            <div><dt>Subtotal</dt><dd>${money(totals.subtotal)}</dd></div>
            <div><dt>Delivery</dt><dd>${quote.fee === null ? "Choose area" : money(fee)}</dd></div>
            <div class="total"><dt>Total</dt><dd>${money(totals.subtotal + fee)}</dd></div>
          </dl>
        </aside>
      </div>
    </div>`
  };
}

/* ---------- Order confirmation ---------- */

function demoView(state, id) {
  const order = state.order;
  if (!order || order.id !== id) return notFound("We couldn’t find that order", "Orders in this preview are kept on this device only.");
  return {
    title: `Order ${order.id} | sixhours`,
    html: `<div class="container page narrow">
      <div class="confirm">
        <span class="confirm-dial">${dial(0.5, 88)}</span>
        <p class="kicker">Order ${escapeHTML(order.id)}</p>
        <h1 class="h1">Thank you, ${escapeHTML(order.name.split(" ")[0])}. It’s on the clock.</h1>
        <p class="lead">${escapeHTML(order.delivery.headline)}, to ${escapeHTML(order.address)}, ${escapeHTML(locationLabel(order.location))}.</p>
      </div>
      <ul class="summary-list">${order.items.map((item) => `<li>${image(item.image, "", { width: 120, height: 120 })}<span>${escapeHTML(item.name)}<small>${escapeHTML(item.option)} · Qty ${item.quantity}</small></span><b>${money(item.lineTotal)}</b></li>`).join("")}</ul>
      <dl class="totals">
        <div><dt>Subtotal</dt><dd>${money(order.subtotal)}</dd></div>
        <div><dt>Delivery</dt><dd>${money(order.fee)}</dd></div>
        <div class="total"><dt>Total</dt><dd>${money(order.total)}</dd></div>
      </dl>
      ${order.pay === "transfer" ? `<div class="transfer">
        <h2 class="h3">Pay by bank transfer</h2>
        <dl>
          <div><dt>Amount</dt><dd>${money(order.total)}</dd></div>
          <div><dt>Bank</dt><dd>Preview Bank</dd></div>
          <div><dt>Account</dt><dd>0123456789</dd></div>
          <div><dt>Name</dt><dd>sixhours Demo</dd></div>
          <div><dt>Reference</dt><dd>${escapeHTML(order.id)}</dd></div>
        </dl>
      </div>` : `<p class="lead center">Pay the rider on delivery, by card or transfer.</p>`}
      <p class="muted small center">A design preview: nothing was charged and no rider is coming.</p>
      <div class="row-actions center"><a class="pill pill-dark" href="#shop">Continue shopping</a><a class="pill pill-soft" href="#home">Back home</a></div>
    </div>`
  };
}

/* ---------- Delivery promise ---------- */

const FAQ = [
  ["When does the six hours start?", `When your order is confirmed inside the daily window, ${policyLabels.orderWindow}. Orders after 3 pm start the clock at 9 am the next day.`],
  ["Which areas do you cover?", "Selected areas of Lagos and Abuja, listed above. Outside these areas, six-hour delivery isn’t available yet."],
  ["How much is delivery?", `${money(getCity("lagos").fee)} anywhere on the Lagos list and ${money(getCity("abuja").fee)} in Abuja, per order, however many items.`],
  ["Can I return something?", "Unopened items can be returned within 7 days. Opened items are covered by the maker’s warranty."],
  ["Is this a real store?", "No. sixhours is a working design preview. You can browse, fill a bag and check out, but no order is placed and nothing is charged."]
];

function promiseView(state) {
  return {
    title: "Six-hour delivery | sixhours",
    html: `<div class="container page">
      <div class="promise-hero">
        <div>
          <h1 class="display-sm">Order by 3 pm. At your door within six&nbsp;hours.</h1>
          <p class="lead">Every order is packed at a hub close to you and handed to a rider who only covers your part of the city.</p>
        </div>
        <div class="promise-clock" data-clock data-size="160"><p><strong data-clock-time></strong><span data-clock-caption></span></p></div>
      </div>
      <ol class="steps">
        <li>${dial(0.25, 56)}<h3 class="h3">9 am to 3 pm</h3><p>Order inside the daily window and the six-hour clock starts straight away.</p></li>
        <li>${dial(0.5, 56)}<h3 class="h3">Packed nearby</h3><p>Sealed stock leaves the closest hub within the hour.</p></li>
        <li>${dial(1, 56)}<h3 class="h3">Delivered</h3><p>A rider brings it to your door. You get a call before arrival.</p></li>
      </ol>
      <section class="section" aria-labelledby="areas-title">
        ${sectionHead('<span id="areas-title">Where we deliver</span>')}
        <div class="areas">${DELIVERY_POLICY.cities.map((city) => `<div class="area-city">
          <div class="area-head"><h3 class="h3">${escapeHTML(city.label)}</h3><span>${money(city.fee)} per order</span></div>
          <ul class="chips">${city.areas.map((area) => `<li><button type="button" class="chip ${state.location?.area === area.id ? "is-active" : ""}" data-set-area="${city.id}:${area.id}">${escapeHTML(area.label)}</button></li>`).join("")}</ul>
        </div>`).join("")}</div>
      </section>
      <section class="section faq" aria-labelledby="faq-title">
        ${sectionHead('<span id="faq-title">Questions</span>')}
        <div class="accordions">${FAQ.map(([question, answer]) => `<details data-accordion><summary>${escapeHTML(question)}${icon("chevron-down", 18)}</summary><div class="accordion-body"><p>${escapeHTML(answer)}</p></div></details>`).join("")}</div>
      </section>
    </div>`
  };
}

function notFound(title = "This page wandered off", text = "The link may be old. Everything in the shop is still here.") {
  return {
    title: "Not found | sixhours",
    html: `<div class="container page"><div class="empty">
      <span class="empty-icon">${dial(0.5, 30)}</span>
      <h1 class="h3">${escapeHTML(title)}</h1><p>${escapeHTML(text)}</p>
      <a class="pill pill-dark" href="#shop">Go to the shop</a>
    </div></div>`
  };
}

export const views = { home: homeView, shop: shopView, product: productView, bundles: bundlesView, bundle: bundleView, checkout: checkoutView, demo: demoView, promise: promiseView, notFound };
export { productCard, validLocation };
