// Local-only persistence (G2-12: localStorage only; account sync is post-launch). Every key lives under one prefix.
// If localStorage is unavailable or full (private mode), values stay in memory for the session and the caller is told.
const PREFIX = 'ups2.f0.';
export function createStore(storage) {
  let ok = true;
  const mem = new Map(), told = new Set();
  let backing = storage;
  try { backing = backing || window.localStorage; backing.setItem(PREFIX + '_probe', '1'); backing.removeItem(PREFIX + '_probe'); } catch { ok = false; backing = null; }
  return {
    get persistent() { return ok; },
    get(key, fallback = null) {
      try {
        const raw = mem.has(key) ? mem.get(key) : backing ? backing.getItem(PREFIX + key) : null;   // once the browser is full, what it kept before is still there to read
        return raw == null ? fallback : JSON.parse(raw);
      } catch { return fallback; }
    },
    set(key, value) {
      const raw = JSON.stringify(value); let kept = false;
      if (ok) { try { backing.setItem(PREFIX + key, raw); kept = true; } catch { ok = false; } }
      if (!kept) mem.set(key, raw);
      told.forEach((fn) => fn(key)); return kept;
    },
    remove(key) { if (backing) { try { backing.removeItem(PREFIX + key); } catch { /* ignore */ } } mem.delete(key); },
    /** fn(key) after this tab keeps something. */
    onSet(fn) { told.add(fn); return () => told.delete(fn); },
    /** fn(cleared) runs when another tab of this browser changes that key, or clears it. */
    watch(key, fn) {
      if (typeof addEventListener !== 'function') return () => {};
      const on = (e) => { if (ok && e.storageArea === backing && (e.key === null || e.key === PREFIX + key)) fn(e.key === null || e.newValue === null); };
      addEventListener('storage', on); return () => removeEventListener('storage', on);
    },
    keys() { return [...new Set([...(backing ? Object.keys(backing).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)) : []), ...mem.keys()])]; },
  };
}
export const store = createStore();
