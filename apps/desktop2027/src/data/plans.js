// The owner's cap plans: up to eight with names, the scenarios saved from them, and undo. Kept in this browser for one franchise and one season.
// Pure data. What a plan comes to is worked out by planner.js; nothing here knows a rule, and nothing here can send anything.
//
//   move:     { k:'cut', id, at? } · { k:'ext', id, years, first? } · { k:'tag', id } · { k:'mym', id, years } · { k:'opt', id } · { k:'rs', id, to } · { k:'up', id }
//             { k:'trade', tid, fid, out, in, po, pi, cs, cg }
//   plan:     { id, n, moves, pk: { pick: { slot?, taxi? } }, buys: [{ id, pos, amt, years }], cap: { season: dollars } }
//   scenario: { id, n, from, at, snap, txt, pk }   a copy of everything a plan rested on and came to on the day it was saved. It is never worked out again.
export const MOST_PLANS = 8, MOST_SCENARIOS = 30, UNDO_STEPS = 60;
const MOST_MOVES = 60, KINDS = ['cut', 'ext', 'tag', 'mym', 'opt', 'rs', 'up'];
const isId = (v) => typeof v === 'string' && /^\d{1,7}$/.test(v), whole = (v) => Number.isInteger(v) && v >= 0 && v <= 1e6, isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v), copy = (v) => JSON.parse(JSON.stringify(v));
const isPick = (v) => typeof v === 'string' && /^\d{4}-\d-\d{4}$/.test(v), listOf = (v, test) => Array.isArray(v) && v.length <= 60 && v.every(test);
/** What a live plan can hold. A saved scenario is read by the same tests, so nothing in one can be dropped on its way into a plan. */
export const goodMove = (m) => isObject(m) && (m.k === 'trade' ? /^\d{4}$/.test(m.fid) && listOf(m.out, isId) && listOf(m.in, isId) && listOf(m.po, isPick) && listOf(m.pi, isPick) && whole(m.cs) && whole(m.cg)
  : KINDS.includes(m.k) && isId(m.id) && (m.k !== 'ext' || ([1, 2].includes(m.years) && (m.first == null || (m.years === 2 && whole(m.first))))) && (m.k !== 'mym' || [2, 3].includes(m.years)) && (m.k !== 'rs' || (listOf(m.to, whole) && [2, 3].includes(m.to.length))));
const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
export const newId = () => Math.random().toString(36).slice(2, 10);
const MOST_BUYS = 30, MOST_CHECKS = 200, counted = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`, were = (n) => (n === 1 ? 'was' : 'were'), notKept = (n, one) => `${counted(n, one)} couldn’t be kept and ${were(n)} left out.`;
/** What a plan loses when it is read, in plain sentences. Nothing is left out of a plan, or changed in it, without one. */
function lostFrom(p, n) {
  const out = [], put = (words) => out.push(`“${n}”: ${words}`), list = (v, what) => { if (v !== undefined && !Array.isArray(v)) put(`${what} couldn’t be read.`); return Array.isArray(v) ? v : []; };
  const all = list(p.moves, 'its moves'), moves = all.filter(goodMove), rows = list(p.buys, 'its planned auction buys'), buys = rows.filter(goodRow);
  if (all.length > moves.length) put(notKept(all.length - moves.length, 'move'));
  if (moves.length > MOST_MOVES) put(`${counted(moves.length - MOST_MOVES, 'move')} ${were(moves.length - MOST_MOVES)} left out. The most in one plan is ${MOST_MOVES}.`);
  if (rows.length > buys.length) put(notKept(rows.length - buys.length, 'planned auction buy'));
  if (buys.length > MOST_BUYS) put(`${counted(buys.length - MOST_BUYS, 'planned auction buy')} ${were(buys.length - MOST_BUYS)} left out. The most in one plan is ${MOST_BUYS}.`);
  for (const b of buys.slice(0, MOST_BUYS)) if (!goodYears(b.years)) put(`a planned auction buy of $${b.amt.toLocaleString('en-US')} had no length that can be used, so it now counts as one year.`);
  for (const [v, good, one, what] of [[p.pk, goodPick, 'draft pick choice', 'its draft pick choices'], [p.cap, goodCap, 'cap limit', 'its cap limits']]) {
    if (v !== undefined && !isObject(v)) { put(`${what} couldn’t be read.`); continue; }
    const bad = Object.entries(v ?? {}).filter((e) => !good(e)).length; if (bad) put(notKept(bad, one));
  }
  return out;
}
export const goodYears = (y) => [1, 2, 3].includes(y), goodRow = (b) => isObject(b) && whole(b.amt), goodPick = ([k, v]) => isPick(k) && isObject(v), goodCap = ([y, v]) => /^\d{4}$/.test(y) && whole(v);
const planFrom = (p, fallback) => ({ id: text(p.id, 20) || newId(), n: text(p.n, 40) || fallback, moves: (Array.isArray(p.moves) ? p.moves : []).filter(goodMove).slice(0, MOST_MOVES),
  pk: isObject(p.pk) ? Object.fromEntries(Object.entries(p.pk).filter(goodPick)) : {}, buys: (Array.isArray(p.buys) ? p.buys : []).filter(goodRow).slice(0, MOST_BUYS).map((b) => ({ id: text(b.id, 20) || newId(), pos: text(b.pos, 2), amt: b.amt, years: goodYears(b.years) ? b.years : 1 })),
  cap: isObject(p.cap) ? Object.fromEntries(Object.entries(p.cap).filter(goodCap)) : {} });
export const blankPlan = (n = 'My plan') => planFrom({}, n);
const START = () => { const first = blankPlan(); return { v: 1, cur: first.id, list: [first], saved: [], checks: [] }; };

/** Moves kept by the earlier one-plan version of this page, in today's form. */
export const fromOlder = (list) => (Array.isArray(list) ? list : []).map((m) => (!isObject(m) ? null : m.kind === 'extend' ? { k: 'ext', id: m.id, years: m.years, ...(m.first == null ? {} : { first: m.first }) } : m.kind === 'restructure' ? { k: 'rs', id: m.id, to: m.to } : ['cut', 'tag'].includes(m.kind) ? { k: m.kind, id: m.id } : null)).filter(goodMove);
const goodScenario = (s) => isObject(s) && typeof s.id === 'string' && isObject(s.snap), goodCheck = (c) => isObject(c) && Array.isArray(c.found) && c.found.every(isObject) && Number.isFinite(c.at);
/** Anything that doesn't read as a plan is left out, and told to lost() in words; there is always one plan to work in. A damaged scenario stays, and its page says what is missing. */
function read(raw, before, lost = () => {}) {
  if (!isObject(raw)) { const s = START(), older = Array.isArray(before) ? before : [], moves = fromOlder(older); s.list[0].moves = moves; if (older.length > moves.length) lost(`“${s.list[0].n}”: ${notKept(older.length - moves.length, 'move')}`); return s; }
  const rows = (v, what) => { if (v !== undefined && !Array.isArray(v)) lost(`Your ${what} couldn’t be read.`); return Array.isArray(v) ? v : []; };
  const only = (all, good, one, most) => { const kept = all.filter(good); if (all.length > kept.length) lost(notKept(all.length - kept.length, one)); if (kept.length > most) lost(`${counted(kept.length - most, one)} ${were(kept.length - most)} left out. The most is ${most}.`); return kept.slice(0, most); };
  const list = only(rows(raw.list, 'plans'), isObject, 'plan', MOST_PLANS).map((p) => { const plan = planFrom(p, 'My plan'); lostFrom(p, plan.n).forEach(lost); return plan; });
  if (!list.length) list.push(blankPlan());
  const saved = only(rows(raw.saved, 'saved scenarios'), goodScenario, 'saved scenario', MOST_SCENARIOS), of = rows(raw.checks, 'earlier checks').filter((c) => !isObject(c) || saved.some((s) => s.id === c.of));
  return { v: 1, cur: list.some((p) => p.id === raw.cur) ? raw.cur : list[0].id, list, saved, checks: only(of, goodCheck, 'earlier check', MOST_CHECKS) };
}

const books = new Map();
/** One franchise's plans for the season being planned. The same object for the whole visit, so undo works across pages. */
export function planBook(store, franchiseId, season) {
  const key = `plans.${franchiseId}.${season}`;
  if (books.has(key) && books.get(key).store === store) return books.get(key);
  let lost = []; const lose = (words) => { if (!lost.includes(words)) lost.push(words); };
  const raw = store.get(key); if (!isObject(raw) && (raw !== null || store.keys?.().includes(key))) lose('Your saved plans couldn’t be read, so this is a new plan.');
  let data = read(raw, store.get(`plan.${franchiseId}.${season}`), lose), kept = true; const past = [], next = [], told = new Set();
  const write = () => { kept = store.set(key, data); told.forEach((fn) => fn()); };
  const book = {
    store, season, franchiseId, most: MOST_PLANS,
    get plans() { return data.list; }, get plan() { return data.list.find((p) => p.id === data.cur) ?? data.list[0]; }, get saved() { return data.saved; },
    /** false once this browser has refused to keep them past this visit. */
    get kept() { return kept; },
    /** What was left out or changed when the plans were read, until the owner has seen it. */
    get lost() { return lost; }, seenLost() { lost = []; write(); },
    get canUndo() { return past.length > 0; }, get canRedo() { return next.length > 0; },
    checksOf: (id) => data.checks.filter((c) => c.of === id),
    /** Every change goes through here, so every change can be undone. */
    edit(fn) { past.push(copy(data)); if (past.length > UNDO_STEPS) past.shift(); next.length = 0; fn(data, book.plan); data = read(data, null, lose); write(); },
    undo() { if (!past.length) return false; next.push(copy(data)); data = past.pop(); write(); return true; },
    redo() { if (!next.length) return false; past.push(copy(data)); data = next.pop(); write(); return true; },
    open(id) { if (data.list.some((p) => p.id === id)) { data.cur = id; write(); } },
    watch(fn) { told.add(fn); return () => told.delete(fn); },
    // ---------- plans ----------
    add(from = null, name = null) {
      if (data.list.length >= MOST_PLANS) return null;
      const made = planFrom({ ...copy(from ?? {}), id: newId() }, `Plan ${data.list.length + 1}`); made.n = text(name, 40) || (from ? made.n : `Plan ${data.list.length + 1}`);
      book.edit((d) => { d.list.push(made); d.cur = made.id; }); return made;
    },
    rename(name) { const n = text(name, 40); if (n && n !== book.plan.n) book.edit((_, p) => { p.n = n; }); },
    remove() { const gone = book.plan; book.edit((d) => { d.list = d.list.filter((p) => p.id !== gone.id); if (!d.list.length) d.list = [blankPlan()]; d.cur = d.list[0].id; }); return gone; },
    // ---------- saved scenarios ----------
    keep(name, { snap, txt, pk, at }) { if (data.saved.length >= MOST_SCENARIOS) return null; const id = newId(), from = book.plan.n; book.edit((d) => { d.saved.unshift({ id, n: text(name, 48) || from, from, at, snap: copy(snap), txt, pk }); }); return id; },
    check(of, result) { const id = newId(); book.edit((d) => { d.checks.unshift({ id, of, ...copy(result) }); }); return id; },
    forget(id) { book.edit((d) => { d.saved = d.saved.filter((s) => s.id !== id); d.checks = d.checks.filter((c) => c.of !== id); }); },
    // ---------- moves ----------
    setMoves(moves) { book.edit((_, p) => { p.moves = moves; }); },
  };
  books.set(key, book); return book;
}
/** Two moves that ask for the same thing, whatever else they carry. */
export const moveKey = (m) => (m.k === 'trade' ? JSON.stringify([m.k, m.fid, [...m.out].sort(), [...m.in].sort(), [...m.po].sort(), [...m.pi].sort(), m.cs, m.cg]) : JSON.stringify([m.k, m.id, m.years ?? null, m.first ?? null, m.at ?? null, m.to ?? null]));
/** Whether a move touches this player. */
export const touches = (m, id) => (m.k === 'trade' ? m.out.includes(id) || m.in.includes(id) : m.id === id);
