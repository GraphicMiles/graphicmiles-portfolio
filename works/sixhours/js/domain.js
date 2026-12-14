// Domain rules: catalogue queries, bag arithmetic, delivery windows and gift sets.
// Pure functions only; no DOM access.
import { products, bundles } from "./data.js";

export const getProduct = (id) => products.find((product) => product.id === id);
export const getVariant = (product, id) => product?.variants.find((variant) => variant.id === id);
export const minPrice = (product) => Math.min(...product.variants.map((variant) => variant.price));
export function findProducts({ category = "all", query = "", sort = "featured", maxPrice = Infinity } = {}) {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const matches = products.filter((product) => (category === "all" || product.category === category) && minPrice(product) <= maxPrice && words.every((word) => `${product.name} ${product.cardName || ""} ${product.brand} ${product.category} ${product.subtitle} ${product.finish} ${product.description} ${(product.keywords || []).join(" ")}`.toLocaleLowerCase().includes(word)));
  const comparators = {
    featured: (a, b) => a.featured - b.featured,
    "price-asc": (a, b) => minPrice(a) - minPrice(b),
    "price-desc": (a, b) => minPrice(b) - minPrice(a),
    name: (a, b) => a.name.localeCompare(b.name)
  };
  return matches.sort(comparators[sort] || comparators.featured);
}

export const MAX_QUANTITY = 9;
export const lineKey = (productId, variantId) => `${productId}:${variantId}`;
export function sanitizeCart(value) {
  if (!Array.isArray(value)) return [];
  const combined = new Map();
  for (const raw of value.slice(0, 100)) {
    if (!raw || typeof raw !== "object") continue;
    const product = getProduct(raw.productId);
    if (!getVariant(product, raw.variantId) || !Number.isInteger(raw.quantity) || raw.quantity < 1) continue;
    const key = lineKey(raw.productId, raw.variantId);
    const existing = combined.get(key);
    const otherQty = [...combined.values()].filter((line) => line.productId === product.id && line.variantId !== raw.variantId).reduce((sum, line) => sum + line.quantity, 0);
    const quantity = Math.min(MAX_QUANTITY - otherQty, (existing?.quantity || 0) + raw.quantity);
    if (quantity > 0) combined.set(key, { productId: product.id, variantId: raw.variantId, quantity });
  }
  return [...combined.values()];
}
export function hydrateCart(lines) {
  return sanitizeCart(lines).map((line) => {
    const product = getProduct(line.productId);
    const variant = getVariant(product, line.variantId);
    return { ...line, key: lineKey(line.productId, line.variantId), product: product, variant, unitPrice: variant.price, lineTotal: variant.price * line.quantity };
  });
}
export function cartTotals(lines) {
  const items = hydrateCart(lines);
  return { items, count: items.reduce((sum, item) => sum + item.quantity, 0), subtotal: items.reduce((sum, item) => sum + item.lineTotal, 0) };
}
export function productQuantity(lines, productId) {
  return lines.filter((line) => line.productId === productId).reduce((sum, line) => sum + line.quantity, 0);
}
export function productAvailability(lines, productId, city = null) {
  const product = getProduct(productId);
  const limit = !product ? 0 : city && city in product.stock ? Math.min(MAX_QUANTITY, product.stock[city]) : MAX_QUANTITY;
  const inBag = productQuantity(lines, productId);
  const remaining = Math.max(0, limit - inBag);
  return { limit, inBag, remaining, reason: !product ? "unknown" : limit === 0 ? "city" : remaining === 0 ? "bag" : null };
}
export function changeQuantity(lines, key, quantity, city = null) {
  const current = lines.find((line) => lineKey(line.productId, line.variantId) === key);
  if (!current) return { ok: false, message: "That item is no longer in your bag." };
  if (!Number.isInteger(quantity) || quantity < 0) return { ok: false, message: "Please choose a whole quantity." };
  if (quantity === 0) return { ok: true, lines: lines.filter((line) => line !== current) };
  const product = getProduct(current.productId);
  const { limit } = productAvailability(lines, product.id, city);
  const others = productQuantity(lines, product.id) - current.quantity;
  if (quantity + others > limit && quantity >= current.quantity) return { ok: false, message: limit === 0 ? "This item is unavailable in your selected city in the preview." : `The preview allows up to ${limit} of this product${city ? " in your selected city" : ""}.` };
  return { ok: true, lines: lines.map((line) => line === current ? { ...line, quantity } : line) };
}
export function addToCart(lines, productId, variantId, quantity = 1, city = null) {
  const product = getProduct(productId);
  if (!product || !getVariant(product, variantId)) return { ok: false, message: "Please choose an available product option." };
  if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, message: "Please choose a valid quantity." };
  const key = lineKey(productId, variantId);
  const current = lines.find((line) => lineKey(line.productId, line.variantId) === key);
  const working = current ? lines : [...lines, { productId, variantId, quantity: 0 }];
  return changeQuantity(working, key, (current?.quantity || 0) + quantity, city);
}

export const DELIVERY_POLICY = {
  timezone: "Africa/Lagos",
  utcOffsetMinutes: 60,
  startHour: 9,
  cutoffHour: 15,
  hours: 6,
  cities: [
    { id: "lagos", label: "Lagos", fee: 3500, areas: [
      ["victoria-island", "Victoria Island"],
      ["ikoyi", "Ikoyi"],
      ["lekki-phase-1", "Lekki Phase 1"],
      ["oniru", "Oniru"],
      ["ajah", "Ajah"],
      ["marina", "Marina"],
      ["yaba", "Yaba"],
      ["surulere", "Surulere"],
      ["ikeja", "Ikeja"],
      ["maryland", "Maryland"],
      ["gbagada", "Gbagada"],
      ["magodo", "Magodo"]
    ].map(([id, label]) => ({ id, label })) },
    { id: "abuja", label: "Abuja", fee: 4500, areas: [
      ["maitama", "Maitama"],
      ["wuse", "Wuse"],
      ["wuse-2", "Wuse 2"],
      ["garki", "Garki"],
      ["asokoro", "Asokoro"],
      ["jabi", "Jabi"],
      ["utako", "Utako"],
      ["gwarinpa", "Gwarinpa"]
    ].map(([id, label]) => ({ id, label })) }
  ]
};
export const hourLabel = (hour) => `${hour % 12 || 12} ${hour >= 12 ? "pm" : "am"}`;
export const policyLabels = Object.freeze({
  startTime: hourLabel(DELIVERY_POLICY.startHour),
  cutoffTime: hourLabel(DELIVERY_POLICY.cutoffHour),
  orderWindow: `${hourLabel(DELIVERY_POLICY.startHour)} to ${hourLabel(DELIVERY_POLICY.cutoffHour)} WAT`,
  betweenWindow: `${hourLabel(DELIVERY_POLICY.startHour)} and ${hourLabel(DELIVERY_POLICY.cutoffHour)} WAT`,
  deliveryRange: `${hourLabel(DELIVERY_POLICY.startHour)} to ${hourLabel(DELIVERY_POLICY.startHour + DELIVERY_POLICY.hours)}`
});
export const getCity = (id) => DELIVERY_POLICY.cities.find((city) => city.id === id);
export const getArea = (cityId, areaId) => getCity(cityId)?.areas.find((area) => area.id === areaId);
export const validLocation = (value) => Boolean(value && getArea(value.city, value.area));
export const locationLabel = (value) => validLocation(value) ? `${getArea(value.city, value.area).label}, ${getCity(value.city).label}` : "Choose your area";
export const formatWatTime = (date) => new Intl.DateTimeFormat("en-NG", { timeZone: DELIVERY_POLICY.timezone, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(date)).replaceAll("AM", "am").replaceAll("PM", "pm");
export function deliveryWindow(now = new Date()) {
  const date = new Date(now);
  if (!Number.isFinite(date.getTime())) throw new TypeError("A valid date is required.");
  const wat = new Date(date.getTime() + DELIVERY_POLICY.utcOffsetMinutes * 6e4);
  const hour = wat.getUTCHours();
  const kind = hour >= DELIVERY_POLICY.startHour && hour < DELIVERY_POLICY.cutoffHour ? "express" : "scheduled";
  const nextDay = hour >= DELIVERY_POLICY.cutoffHour ? 1 : 0;
  const startAt = kind === "express" ? date : new Date(Date.UTC(wat.getUTCFullYear(), wat.getUTCMonth(), wat.getUTCDate() + nextDay, DELIVERY_POLICY.startHour - DELIVERY_POLICY.utcOffsetMinutes / 60));
  const deadlineAt = new Date(startAt.getTime() + DELIVERY_POLICY.hours * 36e5);
  return {
    kind,
    startAt: startAt.toISOString(),
    deadlineAt: deadlineAt.toISOString(),
    headline: kind === "express" ? `Within ${DELIVERY_POLICY.hours} hours, by ${formatWatTime(deadlineAt)}` : `Next window: ${nextDay ? "tomorrow" : "today"}, ${policyLabels.deliveryRange}`,
    detail: kind === "express" ? `For eligible items confirmed in the ${policyLabels.orderWindow} order window.` : `The order window is daily, ${policyLabels.orderWindow}. After cutoff, the six-hour clock starts at ${policyLabels.startTime} next day.`
  };
}
export function quoteDelivery(location, lines = [], now = new Date()) {
  if (!validLocation(location)) return { eligible: false, fee: null, kind: "unsupported", headline: "Choose your delivery area", detail: "Choose a supported city and area. Outside the listed areas, six-hour delivery is not available in this preview.", stockIssues: [] };
  const city = getCity(location.city);
  const stockIssues = [];
  const seen = new Set();
  for (const { product: product } of cartTotals(lines).items) {
    if (seen.has(product.id)) continue;
    seen.add(product.id);
    const requested = productQuantity(lines, product.id);
    if (requested > product.stock[city.id]) stockIssues.push({ productId: product.id, name: product.name, available: product.stock[city.id], requested });
  }
  if (stockIssues.length) return { eligible: false, fee: city.fee, kind: "stock", headline: "Adjust your bag", detail: `${stockIssues.map((issue) => issue.name).join(", ")} exceeds the illustrative stock for ${city.label}. Remove the item or reduce its quantity to continue.`, stockIssues };
  return { eligible: true, fee: city.fee, ...deliveryWindow(now), stockIssues: [] };
}

export const getBundle = (id) => bundles.find((bundle) => bundle.id === id);
export function bundleItems(bundle) {
  return bundle.items.map((item) => {
    const product = getProduct(item.productId);
    const variant = getVariant(product, item.variantId);
    return { ...item, product: product, variant, lineTotal: variant.price * item.quantity };
  });
}
export const bundlePrice = (bundle) => bundleItems(bundle).reduce((total, item) => total + item.lineTotal, 0);
export function addBundleToCart(lines, bundleId, city = null) {
  const bundle = getBundle(bundleId);
  if (!bundle) return { ok: false, message: "That set is not available." };
  let next = lines;
  for (const item of bundle.items) {
    const result = addToCart(next, item.productId, item.variantId, item.quantity, city);
    if (!result.ok) return { ...result, productId: item.productId };
    next = result.lines;
  }
  return { ok: true, lines: next };
}
export function bundleAvailability(lines, bundleId, city = null) {
  const bundle = getBundle(bundleId);
  const result = addBundleToCart(lines, bundleId, city);
  const cityUnavailable = bundle && city && bundleItems(bundle).some((item) => item.product.stock[city] < item.quantity);
  const name = getProduct(result.productId)?.name;
  return { available: result.ok, reason: result.ok ? null : !bundle ? "unknown" : cityUnavailable ? "city" : "bag", message: result.ok ? "" : `${name ? `${name}: ` : ""}${result.message}` };
}
