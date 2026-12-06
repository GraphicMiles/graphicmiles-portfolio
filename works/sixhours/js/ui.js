// Shared UI primitives: formatting, images, the brand dial, overlays, toasts and accordions.
import { DELIVERY_POLICY, policyLabels } from "./domain.js";
import { icon } from "./icons.js";

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const money = (value) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(value);
export const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const EASE = "cubic-bezier(.65, 0, .35, 1)";

// Images fade in once decoded so nothing pops; dimensions are always set to prevent layout shift.
export function image(src, alt = "", { width = 1000, height = 1000, eager = false, className = "" } = {}) {
  return `<img class="${className}" src="${escapeHTML(src)}" alt="${escapeHTML(alt)}" width="${width}" height="${height}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" data-fade>`;
}

export function watchImages(root = document) {
  $$("img[data-fade]:not(.is-loaded)", root).forEach((img) => {
    const done = () => img.classList.add("is-loaded");
    if (img.complete && img.naturalWidth) done();
    else {
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    }
  });
}

// The brand dial: a 12-hour face. Half filled is six hours, the length of the daily order window.
export function dial(fraction, size = 18, className = "") {
  const part = Math.min(Math.max(Number(fraction) || 0, 0), 1);
  let sector = "";
  if (part >= 1) sector = '<circle cx="50" cy="50" r="50"/>';
  else if (part > 0) {
    const angle = part * 2 * Math.PI;
    const x = (50 + 50 * Math.sin(angle)).toFixed(2);
    const y = (50 - 50 * Math.cos(angle)).toFixed(2);
    sector = `<path d="M50 50V0A50 50 0 ${part > 0.5 ? 1 : 0} 1 ${x} ${y}Z"/>`;
  }
  return `<svg class="dial ${className}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true" focusable="false"><circle class="dial-face" cx="50" cy="50" r="50"/><g class="dial-fill">${sector}</g></svg>`;
}

export function orderClock(now = new Date()) {
  const wat = new Date(now.getTime() + DELIVERY_POLICY.utcOffsetMinutes * 60000);
  const minutes = wat.getUTCHours() * 60 + wat.getUTCMinutes();
  const opens = DELIVERY_POLICY.startHour * 60;
  const closes = DELIVERY_POLICY.cutoffHour * 60;
  const half = DELIVERY_POLICY.hours / 12;
  if (minutes < opens) return { state: "before", fraction: half, line: `Order now for delivery today, ${policyLabels.deliveryRange}`, time: policyLabels.startTime, caption: "Ordering opens this morning" };
  if (minutes >= closes) return { state: "after", fraction: half, line: `Order now for delivery tomorrow, ${policyLabels.deliveryRange}`, time: policyLabels.startTime, caption: "Next order window opens tomorrow" };
  const left = closes - minutes;
  const hours = Math.floor(left / 60);
  const time = `${hours ? `${hours} h ` : ""}${left % 60} m`;
  return { state: "open", fraction: left / 720, line: `Order in the next ${time} for delivery today`, lineHTML: `Order in the next <b class="accent-text">${time}</b> for delivery today`, time, caption: "left to order for delivery today" };
}

export function renderClocks(root = document) {
  const clock = orderClock();
  $$("[data-clock]", root).forEach((host) => {
    const size = Number(host.dataset.size) || 18;
    const svg = host.querySelector(".dial");
    const fresh = dial(clock.fraction, size);
    if (svg) svg.outerHTML = fresh;
    else host.insertAdjacentHTML("afterbegin", fresh);
    const line = host.querySelector("[data-clock-line]");
    if (line) line.innerHTML = clock.lineHTML || clock.line;
    const time = host.querySelector("[data-clock-time]");
    if (time) time.textContent = clock.time;
    const caption = host.querySelector("[data-clock-caption]");
    if (caption) caption.textContent = clock.caption;
  });
}

// Accordions: native <details>, with the height animated both ways.
export function mountAccordions(root = document) {
  $$("details[data-accordion]", root).forEach((details) => {
    const summary = details.querySelector("summary");
    const body = details.querySelector(".accordion-body");
    let animation = null;
    summary.addEventListener("click", (event) => {
      event.preventDefault();
      if (reducedMotion()) {
        details.open = !details.open;
        return;
      }
      const opening = !details.open || details.classList.contains("is-closing");
      animation?.cancel();
      // A closed <details> can still report its content height, so a closed body always starts from 0.
      const start = details.open ? body.offsetHeight : 0;
      if (opening) {
        details.classList.remove("is-closing");
        details.open = true;
      } else details.classList.add("is-closing");
      const end = opening ? body.scrollHeight : 0;
      animation = body.animate([{ height: `${start}px`, opacity: opening ? 0 : 1 }, { height: `${end}px`, opacity: opening ? 1 : 0 }], { duration: 380, easing: EASE });
      animation.onfinish = () => {
        animation = null;
        if (!opening) {
          details.open = false;
          details.classList.remove("is-closing");
        }
      };
    });
  });
}

// Toast: one message at a time, bottom of the viewport.
let toastTimer = 0;
export function toast(message, { type = "info", action = null } = {}) {
  const root = $("#toast");
  clearTimeout(toastTimer);
  root.innerHTML = `<div class="toast-inner">${icon(type === "error" ? "alert" : "check", 18)}<p>${escapeHTML(message)}</p>${action ? `<button type="button" class="toast-action">${escapeHTML(action.label)}</button>` : ""}</div>`;
  const overlay = $("#overlay");
  const sheetOpen = overlay.classList.contains("is-open") && (overlay.dataset.placement === "bottom" || (overlay.dataset.placement === "center" && innerWidth < 720));
  root.classList.toggle("is-top", sheetOpen);
  root.classList.add("is-visible");
  const hide = () => root.classList.remove("is-visible");
  if (action) root.querySelector(".toast-action").onclick = () => {
    hide();
    action.run();
  };
  toastTimer = setTimeout(hide, 4200);
}

// Overlay: a single layer that hosts drawers (left/right), dialogs (centre) and the full-screen gallery.
// Swapping between overlays crossfades the content instead of closing and reopening.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea, [tabindex]:not([tabindex="-1"])';
let current = null;
let swapTimer = 0;
let ignorePop = false;

// Each open overlay owns one history entry, so the phone's back button closes it instead of leaving the page.
export const overlayOwnsEntry = () => Boolean(history.state?.overlay);
addEventListener("popstate", (event) => {
  if (ignorePop) { ignorePop = false; return; }
  if (current) { closeOverlay({ fromHistory: true }); return; }
  // Landed on a stale overlay entry (left behind by an in-overlay navigation): skip past it.
  if (event.state?.overlay) { ignorePop = true; history.back(); }
});

export function openOverlay({ kind, title, render, onMount, placement = "right", returnFocus = document.activeElement, hideTitle = false }) {
  const root = $("#overlay");
  const panel = $(".overlay-panel", root);
  const heading = $(".overlay-title", root);
  const body = $(".overlay-body", root);
  const swapping = Boolean(current);
  $("#toast").classList.remove("is-visible");
  current?.cleanup?.();
  const fill = () => {
    root.dataset.kind = kind;
    root.dataset.placement = placement;
    heading.textContent = title;
    heading.classList.toggle("sr-only", hideTitle);
    body.innerHTML = render();
    body.scrollTop = 0;
    watchImages(body);
    const cleanup = onMount?.(body) || null;
    current = { kind, cleanup, returnFocus: swapping ? current?.returnFocus : returnFocus };
    requestAnimationFrame(() => ($("[data-autofocus]", body) || $(".overlay-close", root)).focus({ preventScroll: true }));
  };
  clearTimeout(swapTimer);
  root.classList.remove("is-swapping");
  if (swapping && root.dataset.placement !== placement && !reducedMotion()) {
    // Different placement: slide the current panel out, then bring the new one in from its own edge.
    root.classList.add("is-swapping");
    root.classList.remove("is-open");
    swapTimer = setTimeout(() => {
      panel.style.transition = "none";
      fill();
      panel.getBoundingClientRect();
      panel.style.transition = "";
      root.classList.add("is-open");
      root.classList.remove("is-swapping");
    }, 320);
    return;
  }
  if (swapping && root.dataset.placement === placement) {
    body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: EASE }).onfinish = () => {
      fill();
      body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: EASE });
    };
    return;
  }
  panel.style.transition = "none";
  fill();
  panel.getBoundingClientRect();
  panel.style.transition = "";
  if (!root.classList.contains("is-open")) {
    if (!overlayOwnsEntry()) history.pushState({ overlay: true }, "");
    const scrollbar = innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.setProperty("--scrollbar", `${scrollbar}px`);
    document.body.classList.add("is-locked");
    root.hidden = false;
    panel.getBoundingClientRect();
    root.classList.add("is-open");
  }
}

export function closeOverlay({ fromHistory = false, keepEntry = false } = {}) {
  const root = $("#overlay");
  if (!current) return;
  if (!fromHistory && !keepEntry && overlayOwnsEntry()) { ignorePop = true; history.back(); }
  const { returnFocus, cleanup } = current;
  cleanup?.();
  current = null;
  clearTimeout(swapTimer);
  root.classList.remove("is-open", "is-swapping");
  const done = () => {
    if (current) return;
    root.hidden = true;
    $(".overlay-body", root).innerHTML = "";
    document.body.classList.remove("is-locked");
  };
  if (reducedMotion()) done();
  else setTimeout(done, 460);
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
}

export const overlayKind = () => current?.kind || null;

function isSheet(root) {
  return ["bottom", "center"].includes(root.dataset.placement) && innerWidth < 720;
}

// Bottom sheets can be dragged down from their header to dismiss, like native sheets.
function mountSheetDrag(root) {
  const panel = $(".overlay-panel", root);
  let drag = null;
  panel.addEventListener("pointerdown", (event) => {
    if (!isSheet(root) || event.pointerType === "mouse" || !event.target.closest(".overlay-head") || event.target.closest("button")) return;
    drag = { y: event.clientY, dy: 0, at: performance.now() };
    panel.style.transition = "none";
    panel.setPointerCapture(event.pointerId);
  });
  panel.addEventListener("pointermove", (event) => {
    if (!drag) return;
    drag.dy = Math.max(0, event.clientY - drag.y);
    panel.style.transform = `translateY(${drag.dy}px)`;
  });
  const end = () => {
    if (!drag) return;
    const fast = drag.dy / Math.max(1, performance.now() - drag.at) > 0.6;
    const dismiss = drag.dy > 110 || (fast && drag.dy > 40);
    drag = null;
    panel.style.transition = "";
    panel.style.transform = "";
    if (dismiss) closeOverlay();
  };
  panel.addEventListener("pointerup", end);
  panel.addEventListener("pointercancel", end);
}

export function mountOverlay() {
  const root = $("#overlay");
  mountSheetDrag(root);
  root.addEventListener("click", (event) => {
    if (event.target === root || event.target.closest("[data-close]")) closeOverlay();
  });
  document.addEventListener("keydown", (event) => {
    if (!current) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeOverlay();
    }
    if (event.key === "Tab") {
      const items = $$(FOCUSABLE, $(".overlay-panel", root)).filter((item) => item.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
}

// Skeleton primitives: one light band sweeps across every block in step.
export const sk = (className = "", style = "") => `<span class="sk ${className}"${style ? ` style="${style}"` : ""}></span>`;
export const skLine = (width, height = 14) => sk("sk-line", `width:${typeof width === "number" ? `${width}px` : width};height:${height}px`);
export const skRepeat = (count, make) => Array.from({ length: count }, (_, index) => make(index)).join("");
