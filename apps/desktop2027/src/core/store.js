// Local-only persistence (G2-12: localStorage only; account sync is post-launch). Every key lives under one prefix.
// If localStorage is unavailable or full (private mode), values stay in memory for the session and the caller is told.
const PREFIX = 'ups2.f0.';
export function createStore(storage) {
  let ok = true;
  const mem = new Map();
  let backing = storage;
  try { backing = backing || window.localStorage; backing.setItem(PREFIX + '_probe', '1'); backing.removeItem(PREFIX + '_probe'); } catch { ok = false; backing = null; }
  return {
    get persistent() { return ok; },
    get(key, fallback = null) {
      try {
        const raw = ok ? backing.getItem(PREFIX + key) : mem.get(key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch { return fallback; }
    },
    set(key, value) {
      const raw = JSON.stringify(value);
      if (ok) { try { backing.setItem(PREFIX + key, raw); return true; } catch { ok = false; } }
      mem.set(key, raw); return false;
    },
    remove(key) { if (ok) { try { backing.removeItem(PREFIX + key); } catch { /* ignore */ } } mem.delete(key); },
    /** fn(cleared) runs when another tab of this browser changes that key, or clears it. */
    watch(key, fn) {
      if (typeof addEventListener !== 'function') return () => {};
      const on = (e) => { if (ok && e.storageArea === backing && (e.key === null || e.key === PREFIX + key)) fn(e.key === null || e.newValue === null); };
      addEventListener('storage', on); return () => removeEventListener('storage', on);
    },
    keys() { return ok ? Object.keys(backing).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)) : [...mem.keys()]; },
  };
}
export const store = createStore();
