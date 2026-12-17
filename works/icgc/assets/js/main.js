/* icgc landing page scripts, read out of index.html for reference.
   The page itself runs the same modules inline, in this order. */

/* ---- module 01 ---------------------------------------- ---- */

    // Motion states apply from the first paint, so nothing is shown and then
    // hidden again when the main script arrives. If the main script never
    // finishes, the page falls back to plain, fully visible content.
    document.documentElement.classList.add("js");
    document.addEventListener("DOMContentLoaded", function () {
      if (!window.icgcReady) document.documentElement.classList.remove("js");
    });
  

/* ---- module 02 ---------------------------------------- ---- */

      // The hero load-in starts as soon as the hero is on screen, not when
      // the rest of the page has arrived.
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          document.getElementById("hero-title").setAttribute("data-in", "");
        });
      });
    

/* ---- module 03 ---------------------------------------- ---- */
document.documentElement.classList.add("js");



/* ---- module 04 ---------------------------------------- ---- */

(function initMenu() {
  const toggle = document.querySelector("[data-menu-toggle]");
  const label = document.querySelector("[data-menu-label]");
  const panel = document.getElementById("menu-panel");
  if (!toggle || !panel) return;

  function setMenuOpen(isOpen) {
    document.body.classList.toggle("is-menu-open", isOpen);
    toggle.setAttribute("aria-expanded", String(isOpen));
    label.textContent = isOpen ? "Close" : "Menu";
  }

  toggle.addEventListener("click", () => {
    setMenuOpen(toggle.getAttribute("aria-expanded") !== "true");
  });

  panel.addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenuOpen(false);
  });

  document.addEventListener("click", (event) => {
    const isOpen = toggle.getAttribute("aria-expanded") === "true";
    if (isOpen && !panel.contains(event.target) && !toggle.contains(event.target)) {
      setMenuOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
      setMenuOpen(false);
      toggle.focus();
    }
  });

  const mobileMenu = window.matchMedia("(max-width: 767px), (orientation: portrait) and (max-width: 1100px)");
  mobileMenu.addEventListener("change", (event) => {
    if (!event.matches) setMenuOpen(false);
  });
})();




/* ---- module 05 ---------------------------------------- ---- */

(function initReveal() {
  const sections = document.querySelectorAll("[data-reveal]");
  if (!("IntersectionObserver" in window)) {
    sections.forEach((section) => section.classList.add("is-inview"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-inview");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.3 });
  sections.forEach((section) => observer.observe(section));
})();



/* ---- module 06 ---------------------------------------- ---- */

(function initBurn() {
  // Each heading resolves as one element: a navy edge sweeps across it
  // while the blur clears and the line settles. Animating the heading as a
  // whole keeps the effect to a single layer, so scrolling stays smooth.
  const headings = document.querySelectorAll(".hero__title, .drive__title, .section-title, .section-subtitle");
  if (!headings.length) return;
  // Lede and actions follow while the sweep is still running, so the block
  // reads as one arrival rather than a queue.
  const FOLLOW_DELAYS = [0.12, 0.2, 0.26, 0.3];

  headings.forEach((heading) => {
    heading.classList.add("burn");
    heading.dataset.on = heading.classList.contains("hero__title") ? "load" : "view";
    let sibling = heading.nextElementSibling;
    let order = 0;
    while (sibling) {
      sibling.setAttribute("data-burn-follow", "");
      sibling.style.setProperty("--burn-follow-delay", `${FOLLOW_DELAYS[Math.min(order, FOLLOW_DELAYS.length - 1)]}s`);
      order += 1;
      sibling = sibling.nextElementSibling;
    }
    heading.addEventListener("transitionend", (event) => {
      if (event.target === heading && heading.hasAttribute("data-in") && event.propertyName.startsWith("background-position")) heading.setAttribute("data-done", "");
    });
    // The hero starts its load-in from an inline script before this one
    // runs, so its sweep may already be over; finish it on time instead.
    if (heading.hasAttribute("data-in")) setTimeout(() => heading.setAttribute("data-done", ""), 1000);
  });

  const show = (heading) => heading.setAttribute("data-in", "");
  const onLoad = document.querySelectorAll('.burn[data-on="load"]');
  requestAnimationFrame(() => requestAnimationFrame(() => onLoad.forEach(show)));

  const onView = document.querySelectorAll('.burn[data-on="view"]');
  if (!("IntersectionObserver" in window)) {
    onView.forEach(show);
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      show(entry.target);
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -6% 0px" });
  onView.forEach((heading) => observer.observe(heading));
})();



/* ---- module 07 ---------------------------------------- ---- */

(function initEntrances() {
  // Each group enters once as it scrolls into view; siblings follow one
  // another by 50ms (at most 200ms) so a row of cards reads left to right
  // without the last one arriving after the reader.
  const groups = [
    [".section-head", ":scope > *"],
    [".drive__content", ":scope > *"],
    [".drive__media", null],
    [".trip-widget", null],
    [".tiers__list", ".tier"],
    [".tiers__foot", ":scope > *"],
    [".how-steps", ".how-step"],
    [".trip-schedule", ".trip-schedule__header, .trip-schedule__row"],
    [".coverage__stage", null],
    [".coverage__groups", ":scope > *"],
    [".faq__list", ".faq__item"],
    [".site-footer__inner", ":scope > *"]
  ];
  // The safety photo fades; its wrapper is a scroll layer (initDepth).
  const fadeOnly = [".safety__photo"];
  const targets = [];

  groups.forEach(([containerSelector, itemSelector]) => {
    document.querySelectorAll(containerSelector).forEach((container) => {
      if (container.closest(".hero")) return;
      const items = itemSelector ? container.querySelectorAll(itemSelector) : [container];
      Array.from(items).filter((item) => !item.matches(".burn, [data-burn-follow]")).forEach((item, index) => {
        item.classList.add("reveal");
        item.style.setProperty("--reveal-delay", `${Math.min(index, 4) * 50}ms`);
        targets.push(item);
      });
    });
  });

  fadeOnly.forEach((selector) => {
    document.querySelectorAll(selector).forEach((item) => {
      item.classList.add("reveal", "reveal--fade");
      targets.push(item);
    });
  });

  if (!("IntersectionObserver" in window)) {
    targets.forEach((item) => item.classList.add("is-shown"));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-shown");
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -6% 0px" });
  targets.forEach((item) => observer.observe(item));
})();



/* ---- module 08 ---------------------------------------- ---- */

(function initCoverage() {
  const section = document.querySelector(".coverage");
  if (!section) return;
  const markers = section.querySelectorAll(".marker");
  const cities = section.querySelectorAll(".coverage__city");
  const images = section.querySelectorAll("[data-city-image]");
  const groups = section.querySelectorAll("[data-coverage-group]");
  const restingCity = cities.length ? cities[0].dataset.city : null;
  const pictured = new Set([...images].map((image) => image.dataset.cityImage));
  let pinned = null;

  // A city with no photo yet keeps the last pictured one in the circle.
  function setActive(cityId) {
    markers.forEach((marker) => marker.classList.toggle("is-active", marker.dataset.city === cityId));
    cities.forEach((city) => city.classList.toggle("is-active", city.dataset.city === cityId));
    if (!pictured.has(cityId)) return;
    images.forEach((image) => image.classList.toggle("is-visible", image.dataset.cityImage === cityId));
  }

  function bind(element) {
    const cityId = element.dataset.city;
    element.addEventListener("mouseenter", () => setActive(cityId));
    element.addEventListener("mouseleave", () => setActive(pinned || restingCity));
    element.addEventListener("focus", () => setActive(cityId));
    element.addEventListener("blur", () => setActive(pinned || restingCity));
    element.addEventListener("click", () => {
      pinned = pinned === cityId ? null : cityId;
      setActive(pinned || cityId);
    });
  }

  section.querySelectorAll(".marker__dot, .coverage__city").forEach(bind);
  setActive(restingCity);

  const desktop = window.matchMedia("(min-width: 600px)");
  function syncGroups() {
    groups.forEach((group, index) => { group.open = desktop.matches || index === 0; });
  }
  groups.forEach((group) => {
    group.querySelector("summary").addEventListener("click", (event) => {
      if (desktop.matches) event.preventDefault();
    });
  });
  desktop.addEventListener("change", syncGroups);
  syncGroups();
})();



/* ---- module 09 ---------------------------------------- ---- */

(function initTripPlanner() {
  const widget = document.querySelector(".trip-widget");
  if (!widget) return;
  const tabs = widget.querySelectorAll("[data-trip-mode]");
  const area = widget.querySelector("[data-trip-destination]");
  const tier = widget.querySelector("[data-trip-tier]");
  const price = widget.querySelector("[data-trip-price]");
  const action = widget.querySelector("[data-trip-action]");
  // The label of the chosen craft, used by the note under the widget.
  const craftLabel = () => (area.value ? area.options[area.selectedIndex].textContent : "");
  let period = "short";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const updatePrice = () => {
    const craft = craftLabel();
    const text = !craft
      ? "Choose a craft to see what a brief names"
      : period === "short"
        ? `A short brief: ${craft}`
        : `A ${period === "long" ? "longer" : "full"} brief: ${craft}`;
    if (price.textContent === text) return;
    const changed = price.textContent.trim() !== "";
    price.textContent = text;
    // A new rate settles in, so the change is noticed rather than missed.
    if (changed && !reduceMotion.matches && price.animate) {
      price.animate(
        [{ opacity: 0, translate: "0 4px" }, { opacity: 1, translate: "0 0" }],
        { duration: 240, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
      );
    }
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      period = tab.dataset.tripMode;
      tabs.forEach((other) => {
        const selected = other === tab;
        other.classList.toggle("is-selected", selected);
        other.setAttribute("aria-pressed", String(selected));
      });
      updatePrice();
    });
  });

  widget.querySelectorAll("[data-trip-select]").forEach((select) => {
    const value = select.parentElement.querySelector("[data-trip-value]");
    select.addEventListener("change", () => {
      value.textContent = select.options[select.selectedIndex].textContent;
      updatePrice();
    });
  });
  updatePrice();

  // A craft is needed before a brief goes anywhere, so it is chosen first.
  action.addEventListener("click", (event) => {
    if (area.value) return;
    event.preventDefault();
    area.focus();
    if (typeof area.showPicker === "function") {
      try { area.showPicker(); } catch (error) { /* picker needs a user gesture in some browsers */ }
    }
  });
})();

// Runs `callback` on the next animation frame, or after 50ms if no frame
// arrives. Some embedded previews on iPhone pause animation frames inside
// the page, and anything drawn only on them froze in its starting place.


/* ---- module 10 ---------------------------------------- ---- */

function nextFrame(callback) {
  let done = false;
  let raf = 0;
  let timer = 0;
  const run = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    callback(performance.now());
  };
  raf = requestAnimationFrame(run);
  timer = setTimeout(run, 50);
}



/* ---- module 11 ---------------------------------------- ---- */

const accordions = (function initAccordions() {
  // FAQ answers and the coverage lists open and close by animating their
  // height in script, the same in every browser. (The CSS-only way,
  // interpolate-size and ::details-content, works in Chrome alone, so on
  // iPhones they snapped open and shut.) One FAQ answer is open at a time;
  // while an answer above closes, the page keeps the tapped question still
  // under the finger instead of letting it slide away.
  const items = Array.from(document.querySelectorAll(".faq__item, [data-coverage-group]"));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";
  const running = new Map(); // item -> its height motion and answer fade
  const target = new Map(); // item -> where it is heading (open or not)

  // Exclusive groups are handled here so closing can animate; the browser's
  // own name-based grouping would snap the other answer shut.
  items.forEach((item) => {
    const group = item.getAttribute("name");
    if (group) {
      item.dataset.group = group;
      item.removeAttribute("name");
    }
  });

  function isOpening(item) {
    return target.has(item) ? target.get(item) : item.open;
  }

  function closedHeight(item) {
    const style = getComputedStyle(item);
    return item.querySelector("summary").getBoundingClientRect().height
      + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
      + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  }

  // Heights (and the scroll correction that keeps the tapped question
  // still) are set together in one frame loop, so nothing lags a frame.
  let frame = 0;
  let anchor = null; // { el, top } while the tapped question is held still

  // Matches the site's --ease-out (a quick start that settles gently).
  const easeOut = (t) => 1 - Math.pow(1 - t, 5);

  function tick(now) {
    frame = 0;
    running.forEach((motion, item) => {
      const t = Math.min(1, (now - motion.start) / motion.duration);
      if (t >= 1) {
        running.delete(item);
        target.delete(item);
        item.style.height = "";
        item.style.overflow = "";
        item.style.flex = "";
        item.classList.remove("is-closing");
        if (!motion.open) item.open = false;
        if (motion.fade) motion.fade.cancel();
        return;
      }
      item.style.height = `${(motion.from + (motion.to - motion.from) * easeOut(t)).toFixed(2)}px`;
    });
    if (anchor) {
      const delta = anchor.el.getBoundingClientRect().top - anchor.top;
      if (Math.abs(delta) > 0.5) window.scrollTo(window.scrollX, window.scrollY + delta);
    }
    if (running.size) {
      frame = 1;
      nextFrame(tick);
    }
    else {
      anchor = null;
      document.documentElement.style.overflowAnchor = "";
    }
  }

  function animate(item, open) {
    if (isOpening(item) === open && (running.has(item) || item.open === open)) return;
    target.set(item, open);
    const body = item.querySelector(":scope > :not(summary)");
    const from = item.getBoundingClientRect().height; // mid-animation height too
    const previous = running.get(item);
    if (previous && previous.fade) previous.fade.cancel();
    item.style.height = "";
    item.open = true; // render the answer so its full height can be measured
    const to = open ? item.getBoundingClientRect().height : closedHeight(item);
    const duration = reduceMotion.matches ? 200 : 360;
    item.style.overflow = "hidden";
    // The coverage lists sit in a flex column on phones, where a flex basis
    // would override the animated height.
    item.style.flex = "none";
    item.style.height = `${from}px`;
    // The icon and tint show the new state at once, not when the motion ends.
    item.classList.toggle("is-closing", !open);
    let fade = null;
    if (body && body.animate && !reduceMotion.matches) {
      fade = body.animate(
        open
          ? [{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }]
          : [{ opacity: 1 }, { opacity: 0 }],
        { duration: open ? duration : duration * 0.6, easing: open ? EASE : "ease", fill: "forwards" }
      );
    }
    running.set(item, { from, to, open, fade, duration, start: performance.now() });
    if (!frame) {
      frame = 1;
      nextFrame(tick);
    }
  }

  function setOpen(item, open, held) {
    if (held) {
      anchor = { el: held, top: held.getBoundingClientRect().top };
      // The browser's own scroll anchoring would fight the correction.
      document.documentElement.style.overflowAnchor = "none";
    }
    const group = item.dataset.group;
    if (open && group) {
      items.forEach((other) => {
        if (other !== item && other.dataset.group === group && isOpening(other)) animate(other, false);
      });
    }
    animate(item, open);
  }

  items.forEach((item) => {
    const summary = item.querySelector("summary");
    summary.addEventListener("click", (event) => {
      // The coverage lists stay open on larger screens (initCoverage).
      if (event.defaultPrevented) return;
      event.preventDefault();
      setOpen(item, !isOpening(item), summary);
    });
  });

  return {
    open(item) {
      setOpen(item, true, null);
    }
  };
})();



/* ---- module 12 ---------------------------------------- ---- */

(function initFaqLinks() {
  // Links to a specific question open that answer as well as scrolling to it.
  document.querySelectorAll('a[href^="#faq-"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const item = document.querySelector(link.getAttribute("href"));
      if (!item || item.tagName !== "DETAILS") return;
      event.preventDefault();
      accordions.open(item);
      // Opening it closes the other answers, so scroll once their 0.35s collapse
      // has settled; otherwise the question ends up above the viewport.
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => {
        item.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      }, reduce ? 0 : 380);
    });
  });
})();

// ---- What the reader can see ---------------------------------------------
// Both car animations follow the part of the page that is on screen.
// Usually that is simply the window's scroll position. Some hosts (the
// in-app preview on iPhone, for one) stretch the page's frame to its full
// height and scroll a panel around it instead: the page then never
// scrolls, gets no scroll events, and its "screen" is the whole page. For
// that case a column of invisible markers (with a guard above and below)
// reports through IntersectionObserver which part of the page is visible.


/* ---- module 13 ---------------------------------------- ---- */

const readerView = (function createReaderView() {
  const MARK = 24; // marker height in px; edges are read every 6px of scroll
  const HOST_GAP = 200; // px; well beyond any phone toolbar change
  const listeners = new Set();
  const regions = [];
  const latest = new Map();
  let markEls = [];
  let markRange = null;
  let seen = { top: null, bottom: null };
  let lastBottom = null;
  let measuredHeight = 0;
  let hostMode = false;

  const marks = document.createElement("div");
  marks.className = "scroll-marks";
  marks.setAttribute("aria-hidden", "true");
  (document.querySelector("main") || document.body).appendChild(marks);
  const guardAbove = document.createElement("b");
  const guardBelow = document.createElement("b");

  // The window's own height. Phone toolbars change window.innerHeight as
  // they slide; the root element's height does not, so this stays steady.
  function ownHeight() {
    return document.documentElement.clientHeight || window.innerHeight;
  }

  // For laying out markers: the window, but never more than the device
  // screen (a stretched frame reports the whole page).
  function guessHeight() {
    const own = ownHeight();
    const device = window.screen && window.screen.height ? window.screen.height : own;
    return Math.min(own, device);
  }

  function notify() {
    listeners.forEach((listener) => listener());
  }

  const observer = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
      entries.forEach((entry) => latest.set(entry.target, entry));
      read();
      notify();
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] })
    : null;

  function showing(element) {
    const entry = element && latest.get(element);
    return Boolean(entry && entry.isIntersecting && entry.intersectionRect.height > 0);
  }

  function read() {
    let top = null;
    let bottom = null;
    let topClear = false;
    let bottomClear = false;
    const shift = window.scrollY;
    for (let i = 0; i < markEls.length; i += 1) {
      const entry = latest.get(markEls[i]);
      if (!entry || !entry.isIntersecting || entry.intersectionRect.height <= 0) continue;
      const rect = entry.intersectionRect;
      if (top === null) {
        top = rect.top + shift;
        // An edge counts only if it falls inside the marked range.
        topClear = i > 0 || rect.top > entry.boundingClientRect.top + 0.5;
      }
      bottom = rect.bottom + shift;
      bottomClear = i < markEls.length - 1 || rect.bottom < entry.boundingClientRect.bottom - 0.5;
    }
    seen = { top: topClear ? top : null, bottom: bottomClear ? bottom : null };
    if (bottom !== null) lastBottom = bottomClear ? bottom : Infinity;
    if (seen.top !== null && seen.bottom !== null) measuredHeight = seen.bottom - seen.top;
    // A host is scrolling the frame when what is really on screen is far
    // from where the window's scroll position says it is, by either of the
    // window's heights (they differ by a phone's toolbars).
    if (seen.bottom !== null) {
      const gap = Math.min(
        Math.abs(seen.bottom - (shift + ownHeight())),
        Math.abs(seen.bottom - (shift + window.innerHeight))
      );
      hostMode = gap > HOST_GAP;
    }
  }

  function layout() {
    if (!observer || !regions.length) return;
    const view = guessHeight();
    const pageEnd = document.body.offsetHeight - 1;
    let from = Infinity;
    let to = -Infinity;
    regions.forEach((region) => {
      const range = region(view);
      if (!range) return;
      from = Math.min(from, range[0] - view - 2 * MARK);
      to = Math.max(to, range[1] + view + 2 * MARK);
    });
    if (!Number.isFinite(from)) return;
    from = Math.max(0, Math.floor(from));
    to = Math.min(pageEnd, Math.ceil(to));
    // The guards follow the page's length on every layout change, so they
    // never make the page longer than its content.
    guardAbove.style.top = "0px";
    guardAbove.style.height = `${from}px`;
    guardBelow.style.top = `${to}px`;
    guardBelow.style.height = `${Math.max(0, pageEnd - to)}px`;
    if (markRange && markRange.from === from && markRange.to === to) return;
    markRange = { from, to };
    observer.disconnect();
    latest.clear();
    marks.textContent = "";
    markEls = [];
    for (let top = from; top < to; top += MARK) {
      const mark = document.createElement("i");
      mark.style.top = `${top}px`;
      mark.style.height = `${Math.min(MARK, to - top)}px`;
      marks.appendChild(mark);
      markEls.push(mark);
      observer.observe(mark);
    }
    marks.append(guardAbove, guardBelow);
    observer.observe(guardAbove);
    observer.observe(guardBelow);
  }

  let measuredWidth = document.documentElement.clientWidth;
  window.addEventListener("scroll", notify, { passive: true });
  window.addEventListener("resize", () => {
    const width = document.documentElement.clientWidth;
    if (width !== measuredWidth) {
      measuredWidth = width;
      measuredHeight = 0;
      hostMode = false;
    }
  });

  return {
    // Consumers name the stretch of page they follow: a function of the
    // visible height returning [top, bottom] in page coordinates.
    addRegion(region) {
      regions.push(region);
    },
    relayout: layout,
    onChange(listener) {
      listeners.add(listener);
    },
    // The visible height the animations are laid out against.
    height() {
      return hostMode ? measuredHeight || guessHeight() : ownHeight();
    },
    // The bottom edge of what the reader sees, in page coordinates;
    // -Infinity / Infinity when the reader is above / below the markers.
    bottom() {
      if (!hostMode) return window.scrollY + ownHeight();
      if (seen.bottom !== null) return seen.bottom;
      if (lastBottom === Infinity && showing(markEls[markEls.length - 1])) return Infinity;
      if (showing(guardBelow)) return Infinity;
      if (showing(guardAbove)) return -Infinity;
      if (lastBottom === null || !markRange) return -Infinity;
      return lastBottom > (markRange.from + markRange.to) / 2 ? Infinity : -Infinity;
    }
  };
})();

// Scrolling sets where a car should be; the car glides there, so a wheel
// notch or a flick reads as driving rather than hopping. With reduced
// motion it follows the scroll directly, without the extra glide (the
// movement is the reader's own scrolling).


/* ---- module 14 ---------------------------------------- ---- */

function createGlide(goal, draw) {
  const GLIDE_MS = 110; // time constant: about 90% of the way in a quarter second
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let shown = null;
  let last = 0;

  function tick(now) {
    frame = 0;
    const target = goal();
    // Nothing measured yet, or a measurement that is not a number: drawing
    // with it would throw and leave the car where the HTML put it.
    if (target === null || !Number.isFinite(target)) return;
    if (shown === null || reduceMotion.matches) {
      shown = target;
      draw(target);
      return;
    }
    const dt = Math.min(64, now - (last || now));
    last = now;
    const next = shown + (target - shown) * (1 - Math.exp(-dt / GLIDE_MS));
    if (Math.abs(target - next) < 0.0005) {
      shown = target;
      draw(target);
      return;
    }
    shown = next;
    draw(next);
    frame = 1;
    nextFrame(tick);
  }

  readerView.onChange(() => update());
  reduceMotion.addEventListener("change", () => update());

  function update() {
    if (!frame) {
      last = performance.now();
      frame = 1;
      nextFrame(tick);
    }
  }

  return {
    update,
    // Draw where scrolling puts it right now, without waiting for a frame.
    placeNow() {
      const target = goal();
      if (target === null || !Number.isFinite(target)) return;
      if (shown === null) {
        shown = target;
        draw(target);
      }
    },
    // Place without gliding next time (the layout changed underneath).
    reset() {
      shown = null;
    }
  };
}



/* ---- module 15 ---------------------------------------- ---- */

function clamp01(value) {
  return Math.min(Math.max(value, 0), 1);
}



/* ---- module 16 ---------------------------------------- ---- */

(function initSafetyRoute() {
  // A car drives the highlighted route across the safety section's road map,
  // tied to scrolling: it starts once the whole road is on screen and arrives
  // while the road is still in view; scrolling back reverses it. The car
  // belongs to the road art, so it can never leave the road.
  const svg = document.querySelector("[data-safety-roads]");
  if (!svg) return;
  const route = svg.querySelector("[data-safety-route]");
  const car = svg.querySelector("[data-safety-car]");
  const section = svg.closest(".safety");
  const photo = section.querySelector(".safety__photo");
  const total = route.getTotalLength();
  const STEP = 4;
  const CAR_CLEARANCE = 44; // px kept between the car and the section edges

  // The road art is wider than the screen and cropped differently per
  // breakpoint, so the car only travels the longest stretch of route that is
  // inside the section and clear of the round photo. `road` holds it as path
  // lengths plus its vertical extent in page coordinates.
  let road = null;

  // The photo's wrapper drifts a little against the page (a scroll layer).
  // Measure the photo where it rests, so the chosen stretch is clear of it
  // at every scroll position.
  function photoDrift() {
    const media = photo && photo.closest(".safety__media");
    const value = media ? getComputedStyle(media).translate : "none";
    if (!value || value === "none") return 0;
    return parseFloat(value.split(" ")[1] || "0") || 0;
  }

  function measureRoad() {
    const matrix = route.getScreenCTM();
    if (!matrix) return;
    const box = section.getBoundingClientRect();
    const left = box.left + CAR_CLEARANCE;
    const right = box.right - CAR_CLEARANCE;
    const bottom = box.bottom - CAR_CLEARANCE;
    const circle = photo ? photo.getBoundingClientRect() : null;
    const cx = circle ? circle.left + circle.width / 2 : 0;
    const cy = circle ? circle.top + circle.height / 2 - photoDrift() : 0;
    const reach = circle ? circle.width / 2 + CAR_CLEARANCE : 0;
    let best = null;
    let run = null;
    for (let length = 0; length <= total; length += STEP) {
      const point = route.getPointAtLength(length);
      const x = matrix.a * point.x + matrix.c * point.y + matrix.e;
      const y = matrix.b * point.x + matrix.d * point.y + matrix.f;
      const underPhoto = circle && Math.hypot(x - cx, y - cy) < reach;
      if (x >= left && x <= right && y <= bottom && !underPhoto) {
        if (!run) run = { start: length, end: length, top: y, bottom: y };
        run.end = length;
        run.top = Math.min(run.top, y);
        run.bottom = Math.max(run.bottom, y);
        if (!best || run.end - run.start > best.end - best.start) best = run;
      } else {
        run = null;
      }
    }
    road = best && {
      start: best.start,
      end: best.end,
      top: best.top + window.scrollY,
      bottom: best.bottom + window.scrollY
    };
  }

  // Progress runs from 0 when the lowest point of the road is 5% of the
  // visible height above the bottom edge (the whole road is in view) to 1
  // over the next stretch of scrolling, sized so the road is still on
  // screen when the car arrives.
  function progress() {
    if (!road) return null;
    const view = readerView.height();
    const bottom = readerView.bottom();
    if (bottom === Infinity) return 1;
    if (bottom === -Infinity) return 0;
    const span = road.bottom - road.top;
    const startAt = road.bottom + view * 0.05;
    const travel = Math.max(view * 0.75 - span, view * 0.25);
    return clamp01((bottom - startAt) / travel);
  }

  function place(share) {
    const length = road.start + (road.end - road.start) * share;
    if (!Number.isFinite(length)) return;
    const point = route.getPointAtLength(length);
    const ahead = route.getPointAtLength(Math.min(length + 1, total));
    const behind = route.getPointAtLength(Math.max(length - 1, 0));
    const from = length + 1 > total ? behind : point;
    const to = length + 1 > total ? point : ahead;
    const angle = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
    car.setAttribute("transform", `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)}) rotate(${angle.toFixed(2)})`);
    route.style.strokeDasharray = `${length.toFixed(2)} ${total}`;
  }

  const glide = createGlide(progress, place);
  readerView.addRegion((view) => road && [road.top, road.bottom + 1.2 * view]);

  // A new width crops the road differently, so the car is placed again
  // without gliding; any other layout change keeps the glide going.
  let measuredWidth = 0;
  function remeasure() {
    measureRoad();
    readerView.relayout();
    const width = document.documentElement.clientWidth;
    if (width !== measuredWidth) {
      measuredWidth = width;
      glide.reset();
    }
    glide.placeNow();
    glide.update();
  }

  window.addEventListener("resize", remeasure);
  window.addEventListener("load", remeasure);
  if ("ResizeObserver" in window) {
    const resized = new ResizeObserver(remeasure);
    resized.observe(section);
    resized.observe(document.body);
  }
  remeasure();
})();



/* ---- module 17 ---------------------------------------- ---- */

(function initDriveCar() {
  // The top-down car in Drive & earn glides 72px into place as its section
  // arrives: from the moment the section's top enters at the bottom of the
  // screen until it is 70% of a screen up, easing out as it lands.
  const host = document.querySelector(".driver-tech");
  const car = host && host.querySelector(".driver-tech__car");
  if (!car) return;
  const DISTANCE = 72;
  let hostTop = 0;

  function arrived() {
    const view = readerView.height();
    const bottom = readerView.bottom();
    if (bottom === Infinity) return 1;
    if (bottom === -Infinity) return 0;
    return clamp01((bottom - hostTop) / (view * 0.7));
  }

  function draw(share) {
    if (!Number.isFinite(share)) return;
    const eased = 1 - Math.pow(1 - share, 3);
    car.style.translate = `0 ${(DISTANCE * (1 - eased)).toFixed(2)}px`;
  }

  const glide = createGlide(arrived, draw);
  readerView.addRegion((view) => [hostTop, hostTop + 0.7 * view]);

  let measuredWidth = 0;
  function remeasure() {
    hostTop = host.getBoundingClientRect().top + window.scrollY;
    readerView.relayout();
    const width = document.documentElement.clientWidth;
    if (width !== measuredWidth) {
      measuredWidth = width;
      glide.reset();
    }
    glide.placeNow();
    glide.update();
  }

  window.addEventListener("resize", remeasure);
  window.addEventListener("load", remeasure);
  if ("ResizeObserver" in window) new ResizeObserver(remeasure).observe(document.body);
  remeasure();
})();



/* ---- module 18 ---------------------------------------- ---- */

(function initRiderPile() {
  // The audience cards form one pile in a section of natural height.
  // As the pile travels up through the viewport (its centre moving from 85%
  // to 20% of the viewport height), scroll chooses which card is in front;
  // the change itself is a short CSS transition, so a card never rests
  // half-faded. Each card gets data-depth: -1 has left, 0 is in front, 1 and
  // 2 show as edges beneath, 3 is hidden. Scroll handling reads scrollY
  // against cached offsets and writes attributes only when the front card
  // changes.
  // A card's slot is about one wheel notch, so scroll sets a goal and the
  // pile walks to it one card per STEP_MS. A quick scroll plays the cards in
  // order instead of skipping some and piling transitions on top of each
  // other; a slow scroll looks exactly like direct tracking.
  const pile = document.querySelector("[data-rider-pile]");
  if (!pile) return;
  const section = pile.closest(".rider-story");
  const cards = Array.from(pile.querySelectorAll(".rider-pile__card"));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const last = cards.length - 1;
  const BAND_START = 0.85; // pile centre at 85% of the viewport: first card
  const BAND_END = 0.2; // pile centre at 20%: last card
  const HYSTERESIS = 0.15; // of a slot, so scroll jitter at a boundary never flips cards back and forth
  const STEP_MS = 300; // the card move (0.5s ease-out) is mostly done by then
  const CATCH_UP_MS = 150; // while more than one card behind, so the pile keeps up with a quick scroll
  let metrics = null;
  let front = -1;
  let goal = -1;
  let stepTimer = 0;
  let lastStep = 0;
  let frame = 0;
  let width = window.innerWidth;

  function measure() {
    const box = pile.getBoundingClientRect();
    // The layout viewport height ignores the mobile toolbar, so slots stay put.
    const viewport = document.documentElement.clientHeight;
    metrics = {
      centre: box.top + window.scrollY + box.height / 2,
      start: viewport * BAND_START,
      slot: (viewport * (BAND_START - BAND_END)) / cards.length
    };
  }

  function show(index) {
    front = index;
    cards.forEach((card, i) => {
      card.dataset.depth = String(Math.max(-1, Math.min(3, i - index)));
    });
  }

  function step() {
    stepTimer = 0;
    if (front === goal) return;
    show(front + Math.sign(goal - front));
    lastStep = performance.now();
    if (front !== goal) stepTimer = window.setTimeout(step, Math.abs(goal - front) > 1 ? CATCH_UP_MS : STEP_MS);
  }

  function update() {
    frame = 0;
    if (!metrics) return;
    const centre = metrics.centre - window.scrollY;
    const slot = (metrics.start - centre) / metrics.slot;
    const target = Math.max(0, Math.min(last, Math.floor(slot)));
    if (target === goal) return;
    if (goal >= 0 && slot > goal - HYSTERESIS && slot < goal + 1 + HYSTERESIS) return;
    goal = target;
    // Off screen (a jump link, a reload mid-page) the pile is set directly.
    const viewport = document.documentElement.clientHeight;
    if (centre < -viewport * 0.5 || centre > viewport * 1.5) {
      window.clearTimeout(stepTimer);
      stepTimer = 0;
      show(goal);
      return;
    }
    const pace = Math.abs(goal - front) > 1 ? CATCH_UP_MS : STEP_MS;
    if (!stepTimer) stepTimer = window.setTimeout(step, Math.max(0, lastStep + pace - performance.now()));
  }

  function requestUpdate() {
    if (!frame && metrics) {
      frame = 1;
      nextFrame(update);
    }
  }

  function clear() {
    section.classList.remove("is-piled");
    cards.forEach((card) => {
      delete card.dataset.depth;
      card.style.removeProperty("z-index");
    });
    metrics = null;
    front = -1;
    goal = -1;
    window.clearTimeout(stepTimer);
    stepTimer = 0;
  }

  function sync() {
    if (reduceMotion.matches) {
      clear();
      return;
    }
    cards.forEach((card, i) => { card.style.zIndex = String(cards.length - i); });
    section.classList.add("is-piled");
    measure();
    if (front < 0) {
      show(0);
      goal = 0;
    }
    update();
  }

  if ("ResizeObserver" in window) {
    // Height changes above the pile (web fonts settling, images) re-measure.
    new ResizeObserver(() => {
      if (!metrics) return;
      measure();
      requestUpdate();
    }).observe(document.body);
  }

  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", () => {
    // Mobile toolbars change only the height; the slots ignore that.
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    sync();
  });
  reduceMotion.addEventListener("change", sync);
  sync();
})();



/* ---- module 19 ---------------------------------------- ---- */

(function initDepth() {
  // Scroll-linked layers: each moves a little faster or slower than the page
  // while its host is on screen, and nothing moves on its own. Offsets use the
  // translate property so they compose with existing transforms and never
  // affect layout. `t` runs from -1 (host entering at the bottom) to 1 (host
  // leaving at the top); "settle" layers ease into place as the host arrives.
  // The hero is deliberately not a layer: it scrolls with the page.
  // Where the browser has scroll timelines, styles.css drives these layers on
  // the compositor, in the same frame as the scroll. Script-driven layers
  // land one frame behind the page and wobble, so this is only a fallback.
  if (window.CSS && CSS.supports("animation-timeline: view()")) return;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const config = [
    { target: ".trip-plan__visual .trip-schedule", host: ".trip-plan__visual", y: -28 },
    { target: ".app-get__photo", host: ".app-get", y: -24, base: -24 },
    { target: ".safety__media", host: ".safety", y: 20 },
    { target: ".site-footer__giant svg", host: ".site-footer__giant", mode: "settle", span: "host", share: 0.3 }
  ];

  const layers = [];
  config.forEach((entry) => {
    const host = document.querySelector(entry.host);
    if (!host) return;
    host.querySelectorAll(entry.target).forEach((el) => layers.push({ ...entry, el, hostEl: host }));
  });
  if (!layers.length) return;

  const active = new Set();
  let frame = 0;

  function offset(layer, box, viewport) {
    if (layer.mode === "settle") {
      // "host" span: the layer settles over its own height, so a host that
      // only just fits on screen at the end of the page still lands in place.
      const span = layer.span === "host" ? box.height : viewport * 0.7;
      const arrived = Math.min(1, Math.max(0, (viewport - box.top) / span));
      const eased = 1 - Math.pow(1 - arrived, 3);
      // "share" layers move a fraction of their own height, so the distance
      // stays in proportion on every screen size.
      const distance = layer.share ? layer.el.getBoundingClientRect().height * layer.share : layer.y;
      return { x: 0, y: (1 - eased) * distance };
    }
    const t = Math.min(1, Math.max(-1, ((viewport - box.top) / (viewport + box.height)) * 2 - 1));
    return { x: (layer.x || 0) * t, y: (layer.base || 0) + (layer.y || 0) * t };
  }

  function update() {
    frame = 0;
    const viewport = window.innerHeight;
    const boxes = new Map();
    active.forEach((host) => boxes.set(host, host.getBoundingClientRect()));
    layers.forEach((layer) => {
      const box = boxes.get(layer.hostEl);
      if (!box) return;
      const { x, y } = offset(layer, box, viewport);
      layer.el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    });
  }

  function requestUpdate() {
    if (!frame) {
      frame = 1;
      nextFrame(update);
    }
  }

  function start() {
    if (reduceMotion.matches) {
      layers.forEach((layer) => { layer.el.style.translate = ""; });
      return;
    }
    requestUpdate();
  }

  const hosts = new Set(layers.map((layer) => layer.hostEl));
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) active.add(entry.target);
        else active.delete(entry.target);
      });
      start();
    }, { rootMargin: "10% 0px" });
    hosts.forEach((host) => observer.observe(host));
  } else {
    hosts.forEach((host) => active.add(host));
  }

  window.addEventListener("scroll", () => { if (!reduceMotion.matches) requestUpdate(); }, { passive: true });
  window.addEventListener("resize", start);
  reduceMotion.addEventListener("change", start);
  start();
})();



/* ---- module 20 ---------------------------------------- ---- */

(function initAccountScreen() {
  const view = document.querySelector("[data-auth-view]");
  if (!view) return;

  const routes = {
    "#sign-in": { mode: "sign-in" },
    "#sign-up": { mode: "sign-up" },
    "#find-a-creative": { mode: "sign-up", role: "client" },
    "#register-creative": { mode: "sign-up", role: "creative" }
  };
  const modeByHash = Object.fromEntries(Object.entries(routes).map(([hash, route]) => [hash, route.mode]));
  let frame = null;
  let returnFocus = null;
  let openedFromPage = false;

  function currentMode() {
    return modeByHash[window.location.hash];
  }

  function sendMode(mode) {
    const route = routes[window.location.hash];
    const role = route && route.role ? route.role : null;
    frame.contentWindow.postMessage({ source: "icgc-landing", type: "mode", mode, role }, "*");
  }

  // The screen fades in and out in script, so it does the same in every
  // browser (Safari cannot fade an element in or out of display: none).
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let fading = null;

  function fade(from, to) {
    if (fading) fading.cancel();
    fading = null;
    if (!view.animate || reduceMotion.matches) return null;
    fading = view.animate([{ opacity: from }, { opacity: to }], { duration: 220, easing: "ease" });
    return fading;
  }

  function open(mode) {
    const closing = Boolean(fading) && !view.hidden && !document.body.classList.contains("is-auth-open");
    if (view.hidden || closing) {
      if (view.hidden) returnFocus = document.activeElement;
      view.hidden = false;
      fade(closing ? Number(getComputedStyle(view).opacity) : 0, 1);
    }
    if (!frame) {
      frame = document.createElement("iframe");
      frame.className = "auth-view__frame";
      frame.title = "icgc account";
      frame.addEventListener("load", () => sendMode(currentMode() || mode));
      frame.src = "auth.html";
      view.append(frame);
    } else {
      sendMode(mode);
    }
    document.body.classList.add("is-auth-open");
    frame.focus();
  }

  function close() {
    // Hidden already, or already fading out.
    if (view.hidden || !document.body.classList.contains("is-auth-open")) return;
    document.body.classList.remove("is-auth-open");
    const out = fade(1, 0);
    if (out) {
      out.onfinish = () => {
        fading = null;
        view.hidden = true;
      };
    } else {
      view.hidden = true;
    }
    if (returnFocus) returnFocus.focus({ preventScroll: true });
  }

  function clearHash() {
    try {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch (_) {
      /* opaque file previews block URL updates; the view is already closed */
    }
  }

  function leave() {
    if (openedFromPage) {
      history.back();
      // If the preview blocks history navigation, close directly.
      window.setTimeout(() => {
        if (!view.hidden) { close(); clearHash(); }
      }, 300);
    } else {
      close();
      clearHash();
    }
    openedFromPage = false;
  }

  function sync() {
    const mode = currentMode();
    if (mode) open(mode);
    else if (!view.hidden) close();
  }

  window.addEventListener("hashchange", () => {
    if (view.hidden && currentMode()) openedFromPage = true;
    sync();
  });

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!frame || event.source !== frame.contentWindow || !data || data.source !== "icgc-auth") return;
    if (data.type === "close") leave();
    if (data.type === "mode" && modeByHash[`#${data.mode}`]) {
      try { history.replaceState(null, "", `#${data.mode}`); } catch (_) { /* see clearHash */ }
    }
  });

  sync();
})();



/* ---- module 21 ---------------------------------------- ---- */

(function initNotices() {
  // Privacy, terms, cookies, accessibility and about open in one dialog, so
  // every footer link leads to real content without leaving the page.
  const dialog = document.querySelector("[data-notice-dialog]");
  if (!dialog || typeof dialog.showModal !== "function") return;
  const docs = dialog.querySelectorAll("[data-notice]");
  const panel = dialog.querySelector(".notice-dialog__panel");
  let returnFocus = null;
  let closing = null;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";
  const SHOWN = { opacity: 1, transform: "none" };
  const LOWERED = { opacity: 0, transform: "translateY(12px)" };
  const DIMMED = { backgroundColor: "rgb(17 17 20 / 0.55)" };
  const CLEAR = { backgroundColor: "rgb(17 17 20 / 0)" };

  // Opening rises 12px and fades in; closing reverses it before the dialog
  // leaves. Script runs it so it looks the same in Safari, which cannot
  // animate a dialog in or out of the page by CSS alone.
  function motion(frames, backdrop, duration) {
    if (!dialog.animate || reduceMotion.matches) return null;
    try {
      dialog.animate(backdrop, { duration, easing: "ease", pseudoElement: "::backdrop" });
    } catch (_) {
      /* no backdrop animation in this browser; the dim simply appears */
    }
    return dialog.animate(frames, { duration, easing: EASE });
  }

  function close() {
    if (!dialog.open || closing) return;
    const out = motion([SHOWN, LOWERED], [DIMMED, CLEAR], 240);
    if (!out) {
      dialog.close();
      return;
    }
    closing = out;
    dialog.style.opacity = "0"; // stay hidden between the last frame and close()
    out.onfinish = () => {
      closing = null;
      dialog.close();
      dialog.style.opacity = "";
    };
  }

  function open(name) {
    const doc = dialog.querySelector(`[data-notice="${name}"]`);
    if (!doc) return false;
    if (closing) {
      closing.onfinish = null;
      closing.cancel();
      closing = null;
      dialog.style.opacity = "";
    }
    docs.forEach((item) => { item.hidden = item !== doc; });
    dialog.setAttribute("aria-labelledby", `notice-${name}-title`);
    returnFocus = document.activeElement;
    if (!dialog.open) {
      dialog.showModal();
      motion([LOWERED, SHOWN], [CLEAR, DIMMED], 280);
    }
    panel.scrollTop = 0;
    return true;
  }

  document.querySelectorAll("[data-notice-open]").forEach((link) => {
    link.addEventListener("click", (event) => {
      if (open(link.dataset.noticeOpen)) event.preventDefault();
    });
  });
  dialog.querySelector("[data-notice-close]").addEventListener("click", close);
  // A click on the backdrop (outside the panel) closes it too.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  // Escape fades out the same way.
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("close", () => {
    if (returnFocus) returnFocus.focus({ preventScroll: true });
  });

  const fromHash = window.location.hash.slice(1);
  if (fromHash) open(fromHash);
})();

// Everything above ran: keep the motion states (see the inline script in <head>).
window.icgcReady = true;
