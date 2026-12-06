// App shell: router, event delegation, bag actions, hero strip, galleries and fly-to-cart.
import { getProduct, getVariant, addToCart, addBundleToCart, changeQuantity, cartTotals, quoteDelivery, getBundle, getCity, locationLabel, productAvailability } from "./domain.js";
import { createStore } from "./store.js";
import { icon } from "./icons.js";
import { $, $$, money, escapeHTML, toast, openOverlay, closeOverlay, overlayKind, overlayOwnsEntry, mountOverlay, mountAccordions, renderClocks, watchImages, reducedMotion, EASE } from "./ui.js";
import { views, buyBox } from "./views.js";
import { bagContent, searchContent, searchResults, menuContent, locationContent, quickAddContent, authContent, authTitle } from "./overlays.js";
import { validEmail } from "./store.js";

const store = createStore();
const view = $("#route-view");
let route = { name: "", params: {} };
let pdp = { variant: null, quantity: 1 };
let cleanups = [];
let renderToken = 0;
const seenRoutes = new Set();

/* ---------- Icons in static markup ---------- */
$$("[data-icon]").forEach((node) => {
  node.outerHTML = icon(node.dataset.icon, Number(node.dataset.size) || 20);
});

/* ---------- Routing ---------- */

function parse() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [path, search = ""] = raw.split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  const query = new URLSearchParams(search);
  const name = parts[0] || "home";
  return { name, id: parts[1] || "", query };
}

function resolve() {
  const { name, id, query } = parse();
  const state = store.get();
  switch (name) {
    case "home": return { name, page: () => views.home(store.get()) };
    case "shop": return { name, key: `shop/${id}`, page: () => views.shop(store.get(), { category: id || "all", query: query.get("q") || "", sort: query.get("sort") || "featured", view: sessionStorage.getItem("six-grid") || "4" }) };
    case "product": return { name, id, key: `product/${id}`, page: () => views.product(store.get(), id, pdp) };
    case "bundles": return { name, page: () => views.bundles(state) };
    case "bundle": return { name, id, key: `bundle/${id}`, page: () => views.bundle(store.get(), id) };
    case "checkout": return { name, page: () => views.checkout(store.get()) };
    case "demo": return { name, id, page: () => views.demo(store.get(), id) };
    case "promise": return { name, page: () => views.promise(store.get()) };
    default: return { name: "missing", page: () => views.notFound() };
  }
}

async function render({ keepScroll = false, instant = false } = {}) {
  const token = ++renderToken;
  const next = resolve();
  const sameProduct = next.name === "product" && route.name === "product" && route.id === next.id;
  if (next.name === "product" && !sameProduct) {
    const product = getProduct(next.id);
    pdp = { variant: product?.variants[0].id || null, quantity: 1 };
  }
  const page = next.page();
  if (overlayKind() && !keepScroll) closeOverlay();
  const swap = () => {
    cleanups.forEach((cleanup) => cleanup());
    cleanups = [];
    document.title = page.title;
    document.body.dataset.route = next.name;
    view.innerHTML = page.html;
    mountView();
    const section = { product: "shop", bundle: "bundles" }[next.name] || next.name;
    $$(".primary-nav a").forEach((link) => {
      if (link.getAttribute("href") === `#${section}`) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  };
  const showSkeleton = page.skeleton && !keepScroll && !seenRoutes.has(next.key || next.name);
  if (next.key) seenRoutes.add(next.key);
  route = { name: next.name, id: next.id };
  if (keepScroll || instant || reducedMotion()) {
    const y = scrollY;
    swap();
    if (keepScroll) scrollTo(0, y);
    else scrollTo(0, 0);
    return;
  }
  // Hold the page open while it fades and loads, so the footer never jumps into view mid-transition.
  view.style.minHeight = `${Math.max(view.offsetHeight, innerHeight)}px`;
  await fade(0);
  if (token !== renderToken) return;
  scrollTo(0, 0);
  view.style.minHeight = `${innerHeight}px`;
  if (showSkeleton) {
    view.innerHTML = page.skeleton;
    document.body.dataset.route = next.name;
    await fade(1, 160);
    await wait(420);
    if (token !== renderToken) return;
    await fade(0, 140);
    if (token !== renderToken) return;
  }
  swap();
  view.style.minHeight = "";
  await fade(1, 260);
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
function fade(to, duration = 140) {
  return new Promise((done) => {
    const from = getComputedStyle(view).opacity;
    const animation = view.animate([{ opacity: from, transform: `translateY(${to ? 6 : 0}px)` }, { opacity: to, transform: "translateY(0)" }], { duration, easing: EASE, fill: "forwards" });
    animation.onfinish = () => {
      view.style.opacity = to;
      animation.cancel();
      done();
    };
  });
}

function mountView() {
  watchImages(view);
  mountAccordions(view);
  renderClocks(view);
  $$("[data-strip]", view).forEach((strip) => cleanups.push(mountStrip(strip)));
  $$("[data-gallery]", view).forEach((gallery) => cleanups.push(mountGallery(gallery)));
  $$("[data-rail]", view).forEach((rail) => {
    mountRail(rail);
    cleanups.push(mountRailDots(rail));
  });
  if (route.name === "product" && getProduct(route.id)) store.viewed(route.id);
  const form = $("[data-checkout]", view);
  if (form) form.addEventListener("submit", submitCheckout);
}

/* ---------- Header and bag count ---------- */

let lastCount = null;
function syncHeader(state) {
  const { count } = cartTotals(state.cart);
  $$("[data-bag-count]").forEach((badge) => {
    badge.textContent = count;
    badge.classList.toggle("is-visible", count > 0);
  });
  $$("[data-action=open-cart]").forEach((button) => button.setAttribute("aria-label", `Open bag, ${count} ${count === 1 ? "item" : "items"}`));
  if (lastCount !== null && count > lastCount && !reducedMotion()) {
    $$(".bag-button").forEach((button) => button.animate([{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: 420, easing: EASE }));
  }
  lastCount = count;
  $$("[data-header-area]").forEach((node) => (node.textContent = state.location ? locationLabel(state.location) : "Choose area"));
}

let lastCart = JSON.stringify(store.get().cart);
store.subscribe((state) => {
  syncHeader(state);
  const cart = JSON.stringify(state.cart);
  // Checkout mirrors the bag: editing the bag from the drawer updates the summary (or the empty state) behind it.
  if (cart !== lastCart && route.name === "checkout") rerender();
  lastCart = cart;
  if (overlayKind() === "bag") refreshBag();
  if (route.name === "product") refreshBuyBox();
});

/* ---------- Overlays ---------- */

function openBag() {
  openOverlay({ kind: "bag", title: `Your bag`, placement: innerWidth < 720 ? "bottom" : "right", render: () => bagContent(store.get()), onMount: (body) => renderClocks(body) });
  updateBagTitle();
}
function updateBagTitle() {
  const { count } = cartTotals(store.get().cart);
  const title = $(".overlay-title");
  if (title) title.innerHTML = `Your bag${count ? ` <span class="muted">${count}</span>` : ""}`;
}
function refreshBag() {
  const body = $(".overlay-body");
  const scroll = $(".bag-scroll", body)?.scrollTop || 0;
  body.innerHTML = bagContent(store.get());
  watchImages(body);
  renderClocks(body);
  const area = $(".bag-scroll", body);
  if (area) area.scrollTop = scroll;
  updateBagTitle();
}

function openSearch() {
  if (overlayKind() === "search") return closeOverlay();
  // The panel drops from under the header, so the header stays in view.
  header.classList.remove("is-hidden");
  const topbar = $(".topbar").getBoundingClientRect().bottom;
  $("#overlay").style.setProperty("--overlay-top", `${Math.max(0, topbar) + header.offsetHeight}px`);
  openOverlay({
    kind: "search", title: "Search", placement: "top", hideTitle: true, render: searchContent,
    onMount(body) {
      const input = $("input", body);
      const results = $("[data-search-results]", body);
      const clear = $("[data-search-clear]", body);
      const update = () => {
        results.innerHTML = searchResults(input.value, store.get());
        clear.hidden = !input.value;
        watchImages(results);
      };
      input.addEventListener("input", update);
      clear.addEventListener("click", () => { input.value = ""; update(); input.focus(); });
      $("[data-search-form]", body).addEventListener("submit", (event) => {
        event.preventDefault();
        if (input.value.trim()) navigate(`#shop?q=${encodeURIComponent(input.value.trim())}`);
      });
      const controller = new AbortController();
      body.addEventListener("click", (event) => {
        const suggestion = event.target.closest("[data-suggest]");
        if (suggestion) { input.value = suggestion.dataset.suggest; update(); input.focus(); }
        if (event.target.closest("[data-clear-recent]")) { store.clearRecent(); update(); }
      }, { signal: controller.signal });
      update();
      return () => controller.abort();
    }
  });
}

function openMenu() {
  openOverlay({ kind: "menu", title: "Menu", placement: "left", render: () => menuContent(store.get()), onMount: (body) => renderClocks(body) });
}

function openLocation(city) {
  openOverlay({ kind: "location", title: "Delivery area", placement: "center", render: () => locationContent(store.get(), city) });
}

/* ---------- Account sheet ---------- */

let auth = { view: "start", email: "", news: false, error: "" };

function openAccount(view = "start") {
  auth = { ...auth, view, error: "" };
  openOverlay({ kind: "account", title: authTitle(store.get(), auth.view), placement: "bottom", render: () => authContent(store.get(), auth), onMount: mountAuth });
}

function setAuth(patch) {
  auth = { ...auth, ...patch };
  const body = $(".overlay-body");
  const fill = () => {
    $(".overlay-title").textContent = authTitle(store.get(), auth.view);
    body.innerHTML = authContent(store.get(), auth);
    watchImages(body);
    ($("[data-autofocus]", body) || $(".overlay-close")).focus({ preventScroll: true });
  };
  if (reducedMotion()) return fill();
  const panel = $(".overlay-panel");
  body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: EASE }).onfinish = () => {
    const from = panel.offsetHeight;
    fill();
    const to = panel.offsetHeight;
    if (from !== to) panel.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 320, easing: EASE });
    body.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: EASE });
  };
}

function authError(body, message) {
  const node = $("[data-auth-error]", body);
  if (node) node.textContent = message;
}

function mountAuth(body) {
  const controller = new AbortController();
  const signal = controller.signal;
  const signIn = (account, message) => {
    store.signIn({ ...account, news: auth.news, since: Date.now() });
    syncAccount();
    setAuth({ view: "start", error: "" });
    toast(message);
  };
  body.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.target.matches("[data-auth-email]")) {
      const email = event.target.email.value.trim();
      if (!validEmail(email)) {
        authError(body, email ? "That email doesn’t look right. Check it and try again." : "Enter your email to continue.");
        event.target.email.focus();
        return;
      }
      setAuth({ view: "code", email, error: "" });
    }
    if (event.target.matches("[data-auth-code]")) {
      const code = $$("[data-otp]", body).map((input) => input.value).join("");
      if (!/^\d{6}$/.test(code)) {
        authError(body, "Enter all six digits.");
        $$("[data-otp]", body).find((input) => !input.value)?.focus();
        return;
      }
      signIn({ method: "email", email: auth.email }, "You’re signed in");
    }
  }, { signal });
  body.addEventListener("input", (event) => {
    const otp = event.target.closest("[data-otp]");
    if (otp) {
      const digits = otp.value.replace(/\D/g, "").slice(0, 6 - Number(otp.dataset.otp));
      const inputs = $$("[data-otp]", body);
      const start = Number(otp.dataset.otp);
      if (digits.length > 1) {
        digits.split("").forEach((digit, offset) => { inputs[start + offset].value = digit; });
        inputs[Math.min(start + digits.length, 5)].focus();
      } else {
        otp.value = digits;
        if (digits && start < 5) inputs[start + 1].focus();
      }
      authError(body, "");
      if (inputs.every((input) => input.value)) $("[data-auth-code]", body).requestSubmit();
    }
    if (event.target.matches("#auth-email")) authError(body, "");
  }, { signal });
  body.addEventListener("keydown", (event) => {
    const otp = event.target.closest("[data-otp]");
    if (otp && event.key === "Backspace" && !otp.value && otp.dataset.otp !== "0") {
      const previous = $(`[data-otp="${Number(otp.dataset.otp) - 1}"]`, body);
      previous.value = "";
      previous.focus();
      event.preventDefault();
    }
  }, { signal });
  body.addEventListener("change", (event) => {
    if (event.target.matches("[data-auth-news]")) auth.news = event.target.checked;
  }, { signal });
  body.addEventListener("click", (event) => {
    const target = event.target;
    if (target.closest("[data-auth-apple]")) return signIn({ method: "apple" }, "Signed in with Apple");
    if (target.closest("[data-auth-back]")) return setAuth({ view: "start" });
    if (target.closest("[data-auth-resend]")) {
      $$("[data-otp]", body).forEach((input) => { input.value = ""; });
      $("[data-otp='0']", body)?.focus();
      return toast(`New code sent to ${auth.email}`);
    }
    const need = target.closest("[data-auth-need]");
    if (need) {
      authError(body, `Sign in to see your ${need.dataset.authNeed === "orders" ? "orders" : "profile"}.`);
      $("#auth-email", body)?.focus();
      return;
    }
    const view = target.closest("[data-auth-view]");
    if (view) return setAuth({ view: view.dataset.authView });
    if (target.closest("[data-auth-signout]")) {
      store.signOut();
      syncAccount();
      setAuth({ view: "start", email: "", error: "" });
      toast("You’re signed out");
    }
  }, { signal });
  return () => controller.abort();
}

function syncAccount() {
  const account = store.get().account;
  $$(".account-button").forEach((button) => {
    button.setAttribute("aria-label", account ? "Your account" : "Sign in or create account");
    button.classList.toggle("is-signed-in", Boolean(account));
  });
}

function openQuickAdd(productId, variantId) {
  const product = getProduct(productId);
  if (!product) return;
  openOverlay({ kind: "quick", title: "Choose an option", placement: innerWidth < 720 ? "bottom" : "right", hideTitle: false, render: () => quickAddContent(product, store.get(), variantId) });
}

/* ---------- Bag actions ---------- */

function add(productId, variantId, quantity = 1, source = null, quiet = false) {
  const state = store.get();
  const result = addToCart(state.cart, productId, variantId, quantity, state.location?.city || null);
  if (!result.ok) {
    toast(result.message, { type: "error" });
    return false;
  }
  if (source) flyToBag(source);
  store.setCart(result.lines);
  const product = getProduct(productId);
  const variant = getVariant(product, variantId);
  if (!quiet && overlayKind() !== "bag") toast(`${product.name}${product.variants.length > 1 ? `, ${variant.label}` : ""} added to your bag`, { action: { label: "View bag", run: openBag } });
  return true;
}

function flyToBag(source) {
  if (reducedMotion()) return;
  const img = source.querySelector("img") || source;
  const target = $$(".bag-button").find((button) => button.offsetParent !== null);
  if (!img || !target) return;
  const from = img.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (!from.width) return;
  const ghost = img.cloneNode();
  ghost.removeAttribute("loading");
  ghost.className = "fly";
  Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.append(ghost);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const animation = ghost.animate([
    { transform: "translate(0,0) scale(1)", opacity: 1, borderRadius: "20px" },
    { transform: `translate(${dx * 0.55}px, ${dy * 0.35 - 40}px) scale(.5)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${dx}px, ${dy}px) scale(.08)`, opacity: 0.4, borderRadius: "50%" }
  ], { duration: 720, easing: "cubic-bezier(.5,0,.25,1)" });
  animation.onfinish = () => ghost.remove();
}

function refreshBuyBox() {
  const product = getProduct(route.id);
  const host = $("[data-buybox]", view);
  if (!product || !host) return;
  host.innerHTML = buyBox(product, store.get(), pdp);
}

/* ---------- Checkout ---------- */

function submitCheckout(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const state = store.get();
  const error = $("[data-form-error]", form);
  const data = Object.fromEntries(new FormData(form));
  const missing = [];
  form.querySelectorAll("[required]").forEach((input) => {
    const empty = !input.value.trim();
    input.closest(".field").classList.toggle("is-invalid", empty);
    if (empty) missing.push(input.closest(".field").querySelector("span").textContent.toLowerCase());
  });
  const phoneOk = /^[0-9+\s()-]{10,16}$/.test(data.phone || "");
  if (data.phone && !phoneOk) {
    form.phone.closest(".field").classList.add("is-invalid");
    missing.push("a valid phone number");
  }
  const quote = quoteDelivery(state.location, state.cart);
  if (quote.kind === "stock") {
    error.textContent = quote.detail;
    return;
  }
  if (!quote.eligible) missing.push("a delivery area");
  if (missing.length) {
    error.textContent = `Please add ${missing.join(", ")}.`;
    if (!state.location) openLocation();
    else form.querySelector(".is-invalid input")?.focus();
    return;
  }
  const totals = cartTotals(state.cart);
  const id = `SIX-${Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X")}`;
  store.completeOrder({
    id, name: data.name.trim(), address: data.address.trim(), location: state.location,
    delivery: { kind: quote.kind, headline: quote.headline },
    items: totals.items.map((item) => ({ name: item.product.name, option: item.variant.label, quantity: item.quantity, lineTotal: item.lineTotal, image: item.product.images[0] })),
    subtotal: totals.subtotal, fee: quote.fee, total: totals.subtotal + quote.fee, pay: data.pay === "delivery" ? "delivery" : "transfer"
  });
  // Replace the checkout entry: Back from the confirmation should not land on an emptied checkout.
  location.replace(`#demo/${id}`);
}

/* ---------- Hero strip: drifts on its own, swipe or drag, and lights the matching word ---------- */

function mountStrip(strip) {
  const track = $(".strip-track", strip);
  const words = $$("[data-word]", strip.closest(".hero-frame"));
  const original = [...track.children];
  original.forEach((node) => {
    const clone = node.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    clone.tabIndex = -1;
    track.append(clone);
  });
  watchImages(track);
  const tiles = [...track.children];
  let position = 0;
  let paused = 0;
  let frame = 0;
  let last = performance.now();
  let hovering = false;
  let dragging = null;
  let active = "";
  const phone = innerWidth < 720;
  const speed = phone ? 26 : 34;
  const half = () => track.scrollWidth / 2;
  const wrap = () => {
    if (strip.scrollLeft >= half()) strip.scrollLeft -= half();
    else if (strip.scrollLeft <= 0 && position > 0) strip.scrollLeft += half();
  };
  // The tile nearest the centre names the word in the line below.
  const shape = () => {
    const box = strip.getBoundingClientRect();
    const centre = box.left + box.width / 2;
    let nearest = null;
    let best = Infinity;
    for (const tile of tiles) {
      const rect = tile.getBoundingClientRect();
      if (rect.right < box.left || rect.left > box.right) continue;
      const offset = Math.abs(rect.left + rect.width / 2 - centre);
      if (offset < best) { best = offset; nearest = tile; }
    }
    const cat = nearest?.dataset.cat;
    if (cat && cat !== active) {
      active = cat;
      words.forEach((word) => setCurrent(word, word.dataset.word === cat));
    }
  };
  const loop = (now) => {
    const delta = Math.min(now - last, 64);
    last = now;
    if (!hovering && !dragging && now > paused && !reducedMotion() && !document.hidden) {
      position += (speed * delta) / 1000;
      if (position >= half()) position -= half();
      strip.scrollLeft = position;
    }
    shape();
    frame = requestAnimationFrame(loop);
  };
  const hold = (ms = 2600) => { paused = performance.now() + ms; };
  const onScroll = () => {
    if (dragging || performance.now() < paused || hovering) {
      wrap();
      position = strip.scrollLeft;
    }
  };
  const down = (event) => {
    hold();
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    dragging = { x: event.clientX, start: strip.scrollLeft, moved: false };
  };
  const move = (event) => {
    if (!dragging) return;
    const dx = event.clientX - dragging.x;
    if (Math.abs(dx) > 4) dragging.moved = true;
    strip.scrollLeft = dragging.start - dx;
    strip.classList.toggle("is-dragging", dragging.moved);
  };
  const up = () => {
    if (!dragging) return;
    const moved = dragging.moved;
    dragging = null;
    hold();
    setTimeout(() => strip.classList.remove("is-dragging"), 0);
    if (moved) strip.addEventListener("click", (event) => event.preventDefault(), { capture: true, once: true });
  };
  strip.addEventListener("pointerdown", down);
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  strip.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse") hovering = true; });
  strip.addEventListener("pointerleave", () => { hovering = false; position = strip.scrollLeft; up(); });
  strip.addEventListener("touchstart", () => hold(), { passive: true });
  strip.addEventListener("wheel", () => hold(), { passive: true });
  strip.addEventListener("scroll", onScroll, { passive: true });
  strip.addEventListener("focusin", () => { hovering = true; });
  strip.addEventListener("focusout", () => { hovering = false; position = strip.scrollLeft; });
  frame = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(frame);
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
  };
}

/* aria-current needs an explicit "true": an empty value reads as false to assistive tech. */
function setCurrent(node, on) {
  if (on) node.setAttribute("aria-current", "true");
  else node.removeAttribute("aria-current");
}

/* ---------- Product gallery: swipe, arrows, dots ---------- */

function mountGallery(gallery) {
  const track = $(".gallery-track", gallery);
  const slides = $$(".gallery-slide", gallery);
  const dots = $$("[data-dot]", gallery);
  if (slides.length < 2) return () => {};
  const index = () => Math.round(track.scrollLeft / track.clientWidth);
  const go = (to) => {
    const target = (to + slides.length) % slides.length;
    track.scrollTo({ left: target * track.clientWidth, behavior: reducedMotion() ? "auto" : "smooth" });
  };
  const sync = () => dots.forEach((dot, position) => setCurrent(dot, position === index()));
  gallery.addEventListener("click", (event) => {
    const slide = event.target.closest("[data-slide]");
    if (slide) go(index() + Number(slide.dataset.slide));
    const dot = event.target.closest("[data-dot]");
    if (dot) go(Number(dot.dataset.dot));
  });
  track.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") { event.preventDefault(); go(index() + 1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); go(index() - 1); }
  });
  let ticking = 0;
  const onScroll = () => {
    cancelAnimationFrame(ticking);
    ticking = requestAnimationFrame(sync);
  };
  track.addEventListener("scroll", onScroll, { passive: true });
  return () => cancelAnimationFrame(ticking);
}

/* Rail dots: one dot per reachable snap position, so users can see the row scrolls and where they are in it. */
function mountRailDots(rail) {
  const dots = document.createElement("div");
  dots.className = "dots rail-dots";
  dots.setAttribute("role", "group");
  dots.setAttribute("aria-label", `${rail.getAttribute("aria-label") || "Row"} position`);
  rail.after(dots);
  let stops = [];
  let frame = 0;
  const items = () => [...rail.children];
  const measure = () => {
    const max = rail.scrollWidth - rail.clientWidth;
    const start = items()[0]?.offsetLeft || 0;
    stops = [];
    if (max > 4) {
      for (const item of items()) {
        const left = Math.min(item.offsetLeft - start, max);
        if (!stops.length || left - stops[stops.length - 1] > 4) stops.push(left);
        if (left >= max) break;
      }
      if (stops[stops.length - 1] < max - 4) stops.push(max);
    }
    dots.hidden = stops.length < 2;
    dots.innerHTML = stops.map((_, index) => `<button type="button" data-rail-dot="${index}" aria-label="Go to position ${index + 1} of ${stops.length}"></button>`).join("");
    sync();
  };
  const sync = () => {
    const x = rail.scrollLeft;
    let active = 0;
    stops.forEach((stop, index) => { if (Math.abs(stop - x) < Math.abs(stops[active] - x)) active = index; });
    [...dots.children].forEach((dot, index) => setCurrent(dot, index === active));
  };
  const onScroll = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(sync);
  };
  dots.addEventListener("click", (event) => {
    const dot = event.target.closest("[data-rail-dot]");
    if (dot) rail.scrollTo({ left: stops[Number(dot.dataset.railDot)], behavior: reducedMotion() ? "auto" : "smooth" });
  });
  rail.addEventListener("scroll", onScroll, { passive: true });
  const observer = new ResizeObserver(measure);
  observer.observe(rail);
  measure();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
}

/* Desktop rails: mouse drag; touch swipes natively. */
function mountRail(rail) {
  let drag = null;
  rail.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse") return;
    drag = { x: event.clientX, start: rail.scrollLeft, moved: false };
  });
  rail.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    rail.scrollLeft = drag.start - dx;
  });
  const end = () => {
    if (drag?.moved) rail.addEventListener("click", (event) => event.preventDefault(), { capture: true, once: true });
    drag = null;
  };
  rail.addEventListener("pointerup", end);
  rail.addEventListener("pointerleave", end);
  rail.addEventListener("dragstart", (event) => event.preventDefault());
}

/* ---------- Navigation from inside an overlay ----------
   The open overlay owns a history entry. Navigating from inside it replaces that entry with the new page,
   so Back from the new page returns to where the user was, with no dead step in between. */
function navigate(hash) {
  if (overlayKind() && overlayOwnsEntry()) {
    closeOverlay({ keepEntry: true });
    history.replaceState(null, "", hash);
    render();
  } else location.hash = hash;
}

document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
  if (link.classList.contains("skip-link")) {
    event.preventDefault();
    $("#main").focus();
    return;
  }
  if (link.closest("#overlay") && overlayOwnsEntry()) {
    event.preventDefault();
    navigate(link.getAttribute("href"));
  }
}, true);

/* ---------- Delegated events ---------- */

document.addEventListener("click", async (event) => {
  const target = event.target;
  const action = target.closest("[data-action]");
  if (action && !action.disabled) {
    const name = action.dataset.action;
    if (name === "open-cart") return openBag();
    if (name === "open-search") return openSearch();
    if (name === "open-account") return openAccount();
    if (name === "open-menu") return openMenu();
    if (name === "open-location") return openLocation();
    if (name === "quick-add") return openQuickAdd(action.dataset.product, action.dataset.variant);
    if (name === "add") {
      const card = action.closest(".card, .upsell-item");
      const fromQuick = action.hasAttribute("data-from-quick");
      const source = fromQuick ? $(".quick-media") : card?.querySelector(".card-media, .upsell-media");
      const ok = add(action.dataset.product, action.dataset.variant, 1, source);
      if (ok && fromQuick) closeOverlay();
      return;
    }
    if (name === "add-selected" || name === "buy-now") {
      const ok = add(route.id, pdp.variant, pdp.quantity, name === "add-selected" ? $(".gallery-slide img", view) : null, name === "buy-now");
      if (ok) {
        pdp.quantity = 1;
        refreshBuyBox();
        if (name === "buy-now") location.hash = "#checkout";
      }
      return;
    }
    if (name === "add-bundle") {
      const state = store.get();
      const result = addBundleToCart(state.cart, action.dataset.bundle, state.location?.city || null);
      if (!result.ok) return toast(result.message, { type: "error" });
      flyToBag($(".spotlight-media, .gallery-slide", view) || action);
      store.setCart(result.lines);
      toast(`${getBundle(action.dataset.bundle).name} added to your bag`, { action: { label: "View bag", run: openBag } });
      return;
    }
    if (name === "share") {
      const product = getProduct(route.id);
      const url = location.href;
      try {
        if (navigator.share) await navigator.share({ title: product.name, url });
        else {
          await navigator.clipboard.writeText(url);
          toast("Link copied");
        }
      } catch {
        // Share sheet dismissed.
      }
      return;
    }
  }

  const stepButton = target.closest("[data-step]");
  if (stepButton && !stepButton.disabled) {
    const group = stepButton.closest("[data-stepper]");
    const key = group.dataset.stepper;
    const delta = Number(stepButton.dataset.step);
    if (key === "pdp") {
      const product = getProduct(route.id);
      const availability = productAvailability(store.get().cart, product.id, store.get().location?.city || null);
      pdp.quantity = Math.min(Math.max(1, pdp.quantity + delta), Math.max(1, availability.remaining));
      refreshBuyBox();
      $("[data-buybox] [data-step='" + delta + "']", view)?.focus();
      return;
    }
    const state = store.get();
    const line = state.cart.find((item) => `${item.productId}:${item.variantId}` === key);
    if (!line) return;
    const result = changeQuantity(state.cart, key, line.quantity + delta, state.location?.city || null);
    if (!result.ok) return toast(result.message, { type: "error" });
    store.setCart(result.lines);
    $(`[data-stepper="${key}"] [data-step="${delta}"]`)?.focus();
    return;
  }

  const remove = target.closest("[data-remove]");
  if (remove) {
    const state = store.get();
    const key = remove.dataset.remove;
    const before = state.cart;
    const line = before.find((item) => `${item.productId}:${item.variantId}` === key);
    const row = remove.closest(".bag-line");
    const commit = () => {
      store.setCart(store.get().cart.filter((item) => `${item.productId}:${item.variantId}` !== key));
      toast(`${getProduct(line.productId).name} removed`, { action: { label: "Undo", run: () => store.setCart(before) } });
    };
    if (row && !reducedMotion()) {
      row.style.height = `${row.offsetHeight}px`;
      row.animate([{ opacity: 1, height: `${row.offsetHeight}px` }, { opacity: 0, height: "0px", paddingTop: "0px", paddingBottom: "0px" }], { duration: 300, easing: EASE, fill: "forwards" }).onfinish = commit;
    } else commit();
    return;
  }

  const variantChip = target.closest("[data-variant].chip-option");
  if (variantChip && route.name === "product" && variantChip.closest("[data-buybox]")) {
    pdp.variant = variantChip.dataset.variant;
    refreshBuyBox();
    $(`[data-buybox] [data-variant="${pdp.variant}"]`, view)?.focus();
    return;
  }

  const quickVariant = target.closest("[data-quick-variant]");
  if (quickVariant) {
    const productId = quickVariant.closest("[data-quick]").dataset.quick;
    const body = $(".overlay-body");
    body.innerHTML = quickAddContent(getProduct(productId), store.get(), quickVariant.dataset.quickVariant);
    watchImages(body);
    $(`[data-quick-variant="${quickVariant.dataset.quickVariant}"]`, body)?.focus();
    return;
  }

  const city = target.closest("[data-picker] [data-city]");
  if (city) {
    const body = $(".overlay-body");
    body.innerHTML = locationContent(store.get(), city.dataset.city);
    $(`[data-city="${city.dataset.city}"]`, body)?.focus();
    return;
  }

  const setArea = target.closest("[data-set-area]");
  if (setArea) {
    const [cityId, area] = setArea.dataset.setArea.split(":");
    store.setLocation({ city: cityId, area });
    const label = locationLabel(store.get().location);
    if (overlayKind() === "location") closeOverlay();
    await rerender();
    toast(`Delivering to ${label}`);
    return;
  }
  if (target.closest("[data-clear-location]")) {
    store.setLocation(null);
    closeOverlay();
    rerender();
    return;
  }

  const grid = target.closest("[data-grid]");
  if (grid) {
    sessionStorage.setItem("six-grid", grid.dataset.grid);
    const list = $(".shop-grid", view);
    $$("[data-grid]", view).forEach((button) => button.setAttribute("aria-pressed", button === grid));
    if (!list) return;
    const swap = () => {
      list.classList.toggle("grid-4", grid.dataset.grid === "4");
      list.classList.toggle("grid-2", grid.dataset.grid === "2");
    };
    if (reducedMotion()) return swap();
    list.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: EASE }).onfinish = () => {
      swap();
      list.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: EASE });
    };
  }
});

document.addEventListener("change", (event) => {
  const sort = event.target.closest("[data-sort]");
  if (sort) {
    const { name, id, query } = parse();
    query.set("sort", sort.value);
    if (sort.value === "featured") query.delete("sort");
    const search = query.toString();
    history.replaceState(null, "", `#${name}${id ? `/${id}` : ""}${search ? `?${search}` : ""}`);
    rerender();
  }
});

document.addEventListener("input", (event) => {
  const field = event.target.closest(".field.is-invalid");
  if (field && event.target.value.trim()) field.classList.remove("is-invalid");
  // Once every flagged field is fixed, the error line goes away instead of going stale.
  const form = event.target.closest("[data-checkout]");
  if (form && !form.querySelector(".is-invalid")) $("[data-form-error]", form).textContent = "";
});

/* Footer newsletter: checked in place, no browser validation bubble. */
const joinForm = $(".join-form");
joinForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = joinForm.querySelector("input");
  const button = joinForm.querySelector("button");
  if (!validEmail(input.value)) {
    joinForm.classList.add("is-invalid");
    input.focus();
    return;
  }
  joinForm.classList.remove("is-invalid");
  input.value = "";
  button.textContent = "You’re on the list";
  button.disabled = true;
});
joinForm?.addEventListener("input", () => joinForm.classList.remove("is-invalid"));

// Re-render in place (bag or area changed) without losing anything typed into the page's forms.
async function rerender() {
  const fields = $$("input[name], select[name], textarea[name]", view).map((field) => [field.name, field.type, field.type === "radio" || field.type === "checkbox" ? field.checked : field.value, field.value]);
  const focused = document.activeElement?.closest("#route-view") ? document.activeElement.name : null;
  await render({ keepScroll: true });
  for (const [name, type, state, value] of fields) {
    const selector = type === "radio" ? `[name="${name}"][value="${CSS.escape(value)}"]` : `[name="${name}"]`;
    const field = $(selector, view);
    if (!field) continue;
    if (type === "radio" || type === "checkbox") field.checked = state;
    else field.value = state;
  }
  if (focused) $(`[name="${focused}"]`, view)?.focus({ preventScroll: true });
}

/* ---------- Header behaviour: shadowless shrink on scroll ---------- */

const header = $(".site-header");
let lastY = 0;
addEventListener("scroll", () => {
  const y = scrollY;
  header.classList.toggle("is-scrolled", y > 8);
  header.classList.toggle("is-hidden", y > 320 && y > lastY + 2 && !overlayKind());
  if (y < lastY - 2) header.classList.remove("is-hidden");
  lastY = y;
}, { passive: true });

/* ---------- Boot ---------- */

mountOverlay();
syncHeader(store.get());
syncAccount();
addEventListener("hashchange", () => render());
render();
renderClocks();
setInterval(() => renderClocks(), 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) renderClocks(); });
$("#year").textContent = new Date().getFullYear();
