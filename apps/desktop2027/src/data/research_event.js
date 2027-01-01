// The watchlist or the comparison picks changed. Told once to the whole page; it carries nothing about who.
export const RESEARCH_CHANGED = 'ups:research';
export const researchChanged = () => { if (typeof globalThis.dispatchEvent === 'function' && typeof Event === 'function') globalThis.dispatchEvent(new Event(RESEARCH_CHANGED)); };
