// Persistent client state: bag lines, delivery area, last demo order and recently viewed products.
import { sanitizeCart, validLocation, getProduct } from "./domain.js";

const STORAGE_KEY = "sixhours:v2";
const RECENT_LIMIT = 6;

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  } catch {
    return null;
  }
}

function sanitizeOrder(value) {
  if (!value || !/^SIX-[A-Z0-9]{6}$/.test(value.id) || !Array.isArray(value.items) || !value.items.length) return null;
  if (![value.subtotal, value.fee, value.total].every((number) => Number.isSafeInteger(number) && number >= 0)) return null;
  if (value.subtotal + value.fee !== value.total || !validLocation(value.location)) return null;
  return value;
}

export function createStore() {
  const saved = readSaved();
  let state = {
    cart: sanitizeCart(saved?.cart),
    location: validLocation(saved?.location) ? { city: saved.location.city, area: saved.location.area } : null,
    recent: Array.isArray(saved?.recent) ? saved.recent.filter((id) => getProduct(id)).slice(0, RECENT_LIMIT) : [],
    order: sanitizeOrder(saved?.order)
  };
  const listeners = new Set();

  function publish(patch) {
    state = { ...state, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ cart: state.cart, location: state.location, recent: state.recent, order: state.order }));
    } catch {
      // Private browsing or full storage: the session keeps working in memory.
    }
    listeners.forEach((listener) => listener(state));
    return state;
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setCart: (lines) => publish({ cart: sanitizeCart(lines) }),
    setLocation: (location) => publish({ location: validLocation(location) ? { city: location.city, area: location.area } : null }),
    viewed(id) {
      if (!getProduct(id)) return state;
      return publish({ recent: [id, ...state.recent.filter((item) => item !== id)].slice(0, RECENT_LIMIT) });
    },
    clearRecent: () => publish({ recent: [] }),
    completeOrder(order) {
      const valid = sanitizeOrder(order);
      if (!valid) throw new Error("Invalid order summary.");
      return publish({ order: valid, cart: [] });
    }
  };
}
