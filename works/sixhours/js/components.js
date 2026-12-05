// Reusable markup: product and set cards, steppers, section heads and the delivery line.
import { categories } from "./data.js";
import { minPrice, bundleItems, bundlePrice, productAvailability, getCity, locationLabel } from "./domain.js";
import { icon } from "./icons.js";
import { money, escapeHTML, image, plural } from "./ui.js";

export const categoryLabel = (id) => categories.find((category) => category.id === id)?.label || "All gadgets";
export const productHref = (product) => `#product/${product.id}`;
export const shortName = (product) => product.name;

// Product card (lerinart): the whole photo on white, never cropped; name, price, one quiet meta line and a pill Add.
export function productCard(product, state, { eager = false } = {}) {
  const city = state.location?.city || null;
  const availability = productAvailability(state.cart, product.id, city);
  const soldOut = availability.reason === "city";
  const options = product.variants.length > 1;
  const from = options ? "From " : "";
  const label = soldOut ? "Sold out here" : options ? "Choose option" : "Add to bag";
  return `<article class="card" data-product="${product.id}">
    <a class="card-media" href="${productHref(product)}" aria-label="${escapeHTML(product.name)}">
      ${image(product.images[0], "", { eager, className: "card-img" })}
      ${product.images[1] ? image(product.images[1], "", { className: "card-img card-img-alt" }) : ""}
      ${soldOut ? `<span class="tag">Sold out in ${escapeHTML(getCity(city).label)}</span>` : ""}
    </a>
    <div class="card-body">
      <a class="card-title" href="${productHref(product)}">${escapeHTML(product.name)}</a>
      <p class="card-meta">${escapeHTML(product.brand)} · ${escapeHTML(product.finish)}</p>
      <p class="card-price">${from}${money(minPrice(product))}</p>
    </div>
    <button type="button" class="pill pill-dark pill-small card-add" data-action="${options ? "quick-add" : "add"}" data-product="${product.id}" data-variant="${product.variants[0].id}" ${soldOut ? "disabled" : ""}>${label}</button>
  </article>`;
}

export function productGrid(list, state, { columns = 4, eagerCount = 4, className = "" } = {}) {
  return `<div class="grid grid-${columns} ${className}">${list.map((product, index) => productCard(product, state, { eager: index < eagerCount })).join("")}</div>`;
}

export function bundleCard(bundle) {
  const items = bundleItems(bundle);
  return `<article class="set-card">
    <a class="set-media" href="#bundle/${bundle.id}" aria-label="${escapeHTML(bundle.name)}">${image(bundle.image, "")}</a>
    <div class="set-body">
      <a class="card-title" href="#bundle/${bundle.id}">${escapeHTML(bundle.name)}</a>
      <p class="card-meta">${items.map((item) => escapeHTML(item.product.name)).join(" + ")}</p>
      <p class="card-price">${money(bundlePrice(bundle))}</p>
    </div>
  </article>`;
}

export function sectionHead(title, link = null, sub = "") {
  return `<div class="section-head">
    <div><h2 class="h2">${title}</h2>${sub ? `<p class="section-sub">${sub}</p>` : ""}</div>
    ${link ? `<a class="text-link" href="${link.href}">${escapeHTML(link.label)}${icon("arrow-right", 16)}</a>` : ""}
  </div>`;
}

export function stepper({ value, key, min = 1, max = 9, label = "Quantity", size = "" }) {
  return `<div class="stepper ${size}" data-stepper="${escapeHTML(key)}" role="group" aria-label="${escapeHTML(label)}">
    <button type="button" data-step="-1" aria-label="Decrease quantity" ${value <= min ? "disabled" : ""}>${icon("minus", 16)}</button>
    <output aria-live="polite">${value}</output>
    <button type="button" data-step="1" aria-label="Increase quantity" ${value >= max ? "disabled" : ""}>${icon("plus", 16)}</button>
  </div>`;
}

export function deliveryLine(state) {
  return `<button type="button" class="delivery-line" data-action="open-location" data-clock data-size="20">
    <span><strong data-clock-line></strong><span>${state.location ? `To ${escapeHTML(locationLabel(state.location))}` : "Choose your area to check delivery"}</span></span>
    ${icon("chevron-right", 18)}
  </button>`;
}

export function emptyState({ title, text, action }) {
  return `<div class="empty">
    <span class="empty-icon">${icon("bag", 26)}</span>
    <h2 class="h3">${escapeHTML(title)}</h2>
    <p>${escapeHTML(text)}</p>
    ${action ? `<a class="pill pill-dark" href="${action.href}" ${action.close ? "data-close" : ""}>${escapeHTML(action.label)}</a>` : ""}
  </div>`;
}

export const countLabel = (count) => plural(count, "item");
