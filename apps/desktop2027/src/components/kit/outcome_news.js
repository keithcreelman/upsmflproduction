// Tells a page how an action window ended, so it can list what was sent. It carries what the person was already shown, and keeps nothing.
const told = new Set();
export const onOutcome = (fn) => { told.add(fn); return () => told.delete(fn); };
/** Never lets a listener's mistake reach the action window. */
export const tellOutcome = (news) => told.forEach((fn) => { try { fn(news); } catch (e) { queueMicrotask(() => { throw e; }); } });
