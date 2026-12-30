// The owner's cap plans: up to eight with names, the scenarios saved from them, and undo. Kept in this browser for one person, one franchise and one season.
// core/whose.js says whose they are. Two tabs of one browser share them: what the other tab changed is brought in, never written over.
// Pure data. What a plan comes to is worked out by planner.js; nothing here knows a rule, and nothing here can send anything.
//
//   move:     { k:'cut', id, at? } · { k:'ext', id, years, first? } · { k:'tag', id } · { k:'mym', id, years } · { k:'opt', id } · { k:'rs', id, to } · { k:'up', id }
//             since: when it went into the plan, in milliseconds, so a step that has really happened can be told from an earlier one (plan_done.js)
//             { k:'trade', tid, fid, out, in, po, pi, cs, cg }
//   plan:     { id, n, moves, pk: { pick: { slot?, taxi? } }, buys: [{ id, pos, amt, years, who? }], cap: { season: dollars }, go: [player id] }
//             buys: money set aside for the auction. With who, one named player counted as won at that price; still only a guess.
//             go: players whose contract is ending that the owner has decided to let go. It says what they mean to do and changes no figure.
//             A part this version doesn't know, { v: its own version, … } under its own name, is carried as it is: a plan opened here never loses what a later version of
//             these pages put in it. It changes nothing here.
//   A book is for the season it PLANS, so it is the same book before and after contracts roll over to that season (league_season.js), and an earlier one can still be read.
//   scenario: { id, n, from, at, snap, txt, pk }   a copy of everything a plan rested on and came to on the day it was saved. It is never worked out again.
import { placeFor, onWhose } from '../core/whose.js';

export const MOST_PLANS = 8, MOST_SCENARIOS = 30, UNDO_STEPS = 60;
const MOST_MOVES = 60, KINDS = ['cut', 'ext', 'tag', 'mym', 'opt', 'rs', 'up'];
const isId = (v) => typeof v === 'string' && /^\d{1,7}$/.test(v), whole = (v) => Number.isInteger(v) && v >= 0 && v <= 1e6, isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v), copy = (v) => JSON.parse(JSON.stringify(v));
const isPick = (v) => typeof v === 'string' && /^\d{4}-\d-\d{4}$/.test(v), listOf = (v, test) => Array.isArray(v) && v.length <= 60 && v.every(test);
/** What a live plan can hold. A saved scenario is read by the same tests, so nothing in one can be dropped on its way into a plan. */
export const goodMove = (m) => isObject(m) && (m.k === 'trade' ? /^\d{4}$/.test(m.fid) && listOf(m.out, isId) && listOf(m.in, isId) && listOf(m.po, isPick) && listOf(m.pi, isPick) && whole(m.cs) && whole(m.cg)
  : KINDS.includes(m.k) && isId(m.id) && (m.k !== 'ext' || ([1, 2].includes(m.years) && (m.first == null || (m.years === 2 && whole(m.first))))) && (m.k !== 'mym' || [2, 3].includes(m.years)) && (m.k !== 'rs' || (listOf(m.to, whole) && [2, 3].includes(m.to.length))));
const text = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) : '');
export const newId = () => Math.random().toString(36).slice(2, 10);
const MOST_BUYS = 30, MOST_CHECKS = 200, SPARE = 2, counted = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`, were = (n) => (n === 1 ? 'was' : 'were'), notKept = (n, one) => `${counted(n, one)} couldn’t be kept and ${were(n)} left out.`;
/** What a plan loses when it is read, in plain sentences. Nothing is left out of a plan, or changed in it, without one. */
function lostFrom(p, n) {
  const out = [], put = (words) => out.push(`“${n}”: ${words}`), list = (v, what) => { if (v !== undefined && !Array.isArray(v)) put(`${what} couldn’t be read.`); return Array.isArray(v) ? v : []; };
  const all = list(p.moves, 'its moves'), moves = all.filter(goodMove), rows = list(p.buys, 'its planned auction buys'), buys = rows.filter(goodRow);
  if (all.length > moves.length) put(notKept(all.length - moves.length, 'move'));
  if (moves.length > MOST_MOVES) put(`${counted(moves.length - MOST_MOVES, 'move')} ${were(moves.length - MOST_MOVES)} left out. The most in one scenario is ${MOST_MOVES}.`);
  if (rows.length > buys.length) put(notKept(rows.length - buys.length, 'planned auction buy'));
  if (buys.length > MOST_BUYS) put(`${counted(buys.length - MOST_BUYS, 'planned auction buy')} ${were(buys.length - MOST_BUYS)} left out. The most in one scenario is ${MOST_BUYS}.`);
  if (p.go !== undefined && (!Array.isArray(p.go) || goOf(p).length < p.go.length)) put('some of the players you had decided to let go couldn’t be read.');
  for (const b of buys.slice(0, MOST_BUYS)) if (!goodYears(b.years)) put(`a planned auction buy of $${b.amt.toLocaleString('en-US')} had no length that can be used, so it now counts as one year.`);
  for (const [v, good, one, what] of [[p.pk, goodPick, 'draft pick choice', 'its draft pick choices'], [p.cap, goodCap, 'cap limit', 'its cap limits']]) {
    if (v !== undefined && !isObject(v)) { put(`${what} couldn’t be read.`); continue; }
    const bad = Object.entries(v ?? {}).filter((e) => !good(e)).length; if (bad) put(notKept(bad, one));
  }
  const parts = Object.entries(p).filter(isPart).length, left = parts - Object.keys(partsOf(p)).length; if (left) put(notKept(left, 'part'));
  return out;
}
export const goodYears = (y) => [1, 2, 3].includes(y), goodRow = (b) => isObject(b) && whole(b.amt), goodPick = ([k, v]) => isPick(k) && isObject(v), goodCap = ([y, v]) => /^\d{4}$/.test(y) && whole(v);
const goOf = (p) => (Array.isArray(p.go) ? [...new Set(p.go.filter(isId))].slice(0, MOST_MOVES) : []);
const OWN = new Set(['id', 'n', 'moves', 'pk', 'buys', 'cap', 'go']), MOST_PARTS = 4, PART_MOST = 20000;
const isPart = ([k, v]) => !OWN.has(k) && /^[a-z][A-Za-z0-9]{1,23}$/.test(k) && isObject(v) && Number.isInteger(v.v) && v.v > 0;
const partsOf = (p) => Object.fromEntries(Object.entries(p).filter((e) => isPart(e) && JSON.stringify(e[1]).length <= PART_MOST).slice(0, MOST_PARTS));
const planFrom = (p, fallback) => ({ id: text(p.id, 20) || newId(), n: text(p.n, 40) || fallback, moves: (Array.isArray(p.moves) ? p.moves : []).filter(goodMove).slice(0, MOST_MOVES),
  pk: isObject(p.pk) ? Object.fromEntries(Object.entries(p.pk).filter(goodPick)) : {}, buys: (Array.isArray(p.buys) ? p.buys : []).filter(goodRow).slice(0, MOST_BUYS).map((b) => ({ id: text(b.id, 20) || newId(), pos: text(b.pos, 2), amt: b.amt, years: goodYears(b.years) ? b.years : 1, ...(isId(b.who) ? { who: b.who } : {}) })),
  cap: isObject(p.cap) ? Object.fromEntries(Object.entries(p.cap).filter(goodCap)) : {}, go: goOf(p), ...partsOf(p) });
/** A plan nobody has put anything in or named. */
export const untouched = (p) => p.n === 'My plan' && !p.moves.length && !p.buys.length && !Object.keys(p.pk).length && !Object.keys(p.cap).length && !p.go?.length && !Object.keys(partsOf(p)).length;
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
  // two tabs together can pass a limit: nothing is dropped for that, and nothing more can be added until something is deleted
  const list = only(rows(raw.list, 'plans'), isObject, 'plan', MOST_PLANS * SPARE).map((p) => { const plan = planFrom(p, 'My plan'); lostFrom(p, plan.n).forEach(lost); return plan; });
  if (!list.length) list.push(blankPlan());
  const saved = only(rows(raw.saved, 'saved scenarios'), goodScenario, 'saved scenario', MOST_SCENARIOS * SPARE), of = rows(raw.checks, 'earlier checks').filter((c) => !isObject(c) || saved.some((s) => s.id === c.of));
  return { v: 1, cur: list.some((p) => p.id === raw.cur) ? raw.cur : list[0].id, list, saved, checks: only(of, goodCheck, 'earlier check', MOST_CHECKS * SPARE) };
}

// ---------- two tabs ----------
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), byId = (l) => new Map(l.map((x) => [x.id, x])), PARTS = ['list', 'saved', 'checks'], BOTH = ', second copy';
const bothKept = (n, other) => `“${n}” was changed in two tabs. Both are kept: “${n}” and “${other}”.`, secondName = (n, among = []) => unusedName(among, firstOf(text(n, 40), 40 - BOTH.length) + BOTH);
/**
 * What this tab has and what the other tab has, put together by id. before: what both started from. A change made in one place wins over none, a thing
 * changed in both is kept twice, and one deleted in one place but changed in the other stays. -> { rows, came, gone, news }: came and gone are the other
 * tab's doing, and undo here leaves them alone.
 */
function together(before, mine, theirs, twice) {
  const B = byId(before), M = byId(mine), T = byId(theirs), rows = [], added = [], came = [], gone = [], news = [], take = (x, to = rows) => { to.push(x); came.push(x); };
  for (const m of mine) {
    const b = B.get(m.id), t = T.get(m.id), kept = b && same(m, b);
    if (!t) { if (kept) gone.push(m.id); else rows.push(m); } else if (same(t, m) || (b && same(t, b))) rows.push(m); else if (kept) take(t);
    else { rows.push(m); const other = twice?.(t); if (other) { take(other); news.push(bothKept(t.n, other.n)); } }
  }
  for (const t of theirs) if (!M.has(t.id)) { const b = B.get(t.id); if (!b) take(t, added); else if (!same(t, b)) { take(t, added); if (t.n) news.push(`“${t.n}” was deleted here and changed in another tab, so it was kept.`); } }
  return { rows: twice ? [...rows, ...added] : [...added, ...rows], came, gone, news };   // plans in the order made; scenarios and checks newest first
}

const books = new Map();   // for each place things are kept: its books by name
onWhose(() => { for (const shelf of [...books.values()]) for (const book of [...shelf.values()]) book.tell(); });   // someone else signed in, or nobody is: the pages ask again whose plans to show
/** One person's plans for one franchise and the season being planned. The same object for the whole visit, so undo works across pages. */
export function planBook(browser, franchiseId, season) {
  const place = placeFor(browser, franchiseId), { store } = place, key = place.key(`plans.${franchiseId}.${season}`);
  if (!books.has(store)) books.set(store, new Map()); const shelf = books.get(store); if (shelf.has(key)) return shelf.get(key);
  let lost = [], news = []; const lose = (words) => { if (!lost.includes(words)) lost.push(words); }, heard = (words) => { if (!news.includes(words)) news.push(words); };
  const raw = store.get(key); if (!isObject(raw) && (raw !== null || store.keys?.().includes(key))) lose('Your saved scenarios couldn’t be read, so this is a new one.');
  let data = read(raw, store.get(place.key(`plan.${franchiseId}.${season}`)), lose), kept = !place.away, base = copy(data), seen = JSON.stringify(raw); const past = [], next = [], told = new Set(), heeded = new Set();
  const tell = () => told.forEach((fn) => fn());
  const join = (d, rows) => { for (const p of PARTS) d[p] = rows(p); if (!d.list.length) d.list = [blankPlan()]; if (!d.list.some((x) => x.id === d.cur)) d.cur = d.list[0].id; return d; };
  /** parts: { list, saved, checks }, each { came, gone } from somewhere else. The steps to undo take those in, so undoing takes back only what was done here. */
  const take = (parts, s) => join(s, (p) => {
    const { came, gone } = parts[p], C = byId(came), have = byId(s[p]), old = s[p].filter((x) => !gone.includes(x.id)).map((x) => C.get(x.id) ?? x), added = came.filter((x) => !have.has(x.id));
    return p === 'list' ? [...old, ...added] : [...added, ...old];
  });
  const steps = (parts, list, next) => { const out = list.map((s) => take(parts, s)); return out.filter((s, i) => !same(PARTS.map((p) => s[p]), PARTS.map((p) => (out[i + 1] ?? next)[p]))); };
  /** Brings in what another tab wrote since this one last looked. Steps to undo keep only this tab's own changes. -> whether anything here is different. */
  const bringIn = (cleared = false) => {
    const now = store.get(key), theirs = isObject(now) ? now : cleared ? {} : null, text = JSON.stringify(now); if (!theirs || text === seen) return false; seen = text;
    const other = isObject(now) ? read(now, null, lose) : { ...START(), list: [] }, had = JSON.stringify(PARTS.map((p) => data[p])), parts = Object.fromEntries(PARTS.map((p) => [p, together(base[p], data[p], other[p], p === 'list' ? (t) => ({ ...copy(t), id: newId(), n: secondName(t.n, [...data.list, ...other.list]) }) : null)]));
    for (const t of parts.list.came) if (t.n.includes(BOTH) && !parts.list.news.length) heard(`A scenario was changed in two tabs. Both are kept, and the other one is “${t.n}”.`);
    for (const p of PARTS) parts[p].news.forEach(heard);
    join(data, (p) => parts[p].rows); base = copy(other); if (cleared) { past.length = next.length = 0; } else for (const l of [past, next]) l.splice(0, l.length, ...steps(parts, l, data));
    return JSON.stringify(PARTS.map((p) => data[p])) !== had;
  };
  /** Keeps the plans, and tells who asked (watchDeleted) what this person has just deleted here. */
  const write = () => {
    bringIn(); const gone = PARTS.flatMap((p) => { const left = new Set(data[p].map((x) => x.id)); return base[p].filter((x) => !left.has(x.id)).map((x) => ({ part: p, id: x.id, of: x.of })); });
    base = copy(data); seen = JSON.stringify(data); if (gone.length) heeded.forEach((fn) => fn(gone)); kept = store.set(key, data); tell();
  };
  const book = {
    store, season, franchiseId, most: MOST_PLANS,
    get plans() { return data.list; }, get plan() { return data.list.find((p) => p.id === data.cur) ?? data.list[0]; }, get saved() { return data.saved; },
    /** false once this browser has refused to keep them past this visit, or while nobody is signed in. */
    get kept() { return kept; },
    /** Nobody is signed in: these are not the plans anyone saved. */
    away: place.away, tell,
    /** What was left out or changed when the plans were read, until the owner has seen it. */
    get lost() { return lost; }, seenLost() { lost = []; write(); },
    /** What became of a plan that two tabs changed, until the owner has seen it. */
    get news() { return news; }, seenNews() { news = []; tell(); },
    get canUndo() { return past.length > 0; }, get canRedo() { return next.length > 0; },
    checksOf: (id) => data.checks.filter((c) => c.of === id),
    get checks() { return data.checks; }, watchDeleted(fn) { heeded.add(fn); return () => heeded.delete(fn); },
    /** Takes in what came from this person's account: put and drop are { list, saved, checks }. It isn't a step to undo, and undo leaves it alone. */
    fromAccount({ put = {}, drop = {} }) {
      bringIn(); const got = read({ v: 1, list: [], ...put }, null, lose), nothingYet = seen === 'null' && data.list.length === 1 && untouched(data.list[0]) ? [data.list[0].id] : [];
      const parts = { list: { came: put.list?.length ? got.list : [], gone: [...(drop.list ?? []), ...(put.list?.length ? nothingYet : [])] }, saved: { came: got.saved, gone: drop.saved ?? [] }, checks: { came: (put.checks ?? []).filter(goodCheck), gone: [...(drop.checks ?? []), ...data.checks.filter((c) => drop.saved?.includes(c.of)).map((c) => c.id)] } };
      take(parts, data); for (const l of [past, next]) l.splice(0, l.length, ...steps(parts, l, data));
      base = copy(data); seen = JSON.stringify(data); kept = store.set(key, data); tell();
    },
    /** Every change goes through here, so every change can be undone. */
    edit(fn) { past.push(copy(data)); if (past.length > UNDO_STEPS) past.shift(); next.length = 0; fn(data, book.plan); data = read(data, null, lose); write(); },
    undo() { if (!past.length) return false; next.push(copy(data)); data = past.pop(); write(); return true; },
    redo() { if (!next.length) return false; past.push(copy(data)); data = next.pop(); write(); return true; },
    open(id) { if (data.list.some((p) => p.id === id)) { data.cur = id; write(); } },
    watch(fn) { told.add(fn); return () => told.delete(fn); },
    // ---------- plans ----------
    add(from = null, name = null) {
      if (data.list.length >= MOST_PLANS) return null;
      const made = planFrom({ ...copy(from ?? {}), id: newId() }, `Scenario ${data.list.length + 1}`); made.n = text(name, 40) || (from ? made.n : `Scenario ${data.list.length + 1}`);
      book.edit((d) => { d.list.push(made); d.cur = made.id; }); return made;
    },
    rename(name) { const n = text(name, 40); if (n && n !== book.plan.n) book.edit((_, p) => { p.n = n; }); },
    remove() { const gone = book.plan; book.edit((d) => { d.list = d.list.filter((p) => p.id !== gone.id); if (!d.list.length) d.list = [blankPlan()]; d.cur = d.list[0].id; }); return gone; },
    // ---------- saved scenarios ----------
    keep(name, { snap, txt, pk, at }) { if (data.saved.length >= MOST_SCENARIOS) return null; const id = newId(), from = book.plan.n; book.edit((d) => { d.saved.unshift({ id, n: text(name, 48) || from, from, at, snap: copy(snap), txt, pk }); }); return id; },
    check(of, result) { const id = newId(); book.edit((d) => { d.checks.unshift({ id, of, ...copy(result) }); }); return id; },
    forget(id) { book.edit((d) => { d.saved = d.saved.filter((s) => s.id !== id); d.checks = d.checks.filter((c) => c.of !== id); }); },
    // ---------- moves ----------
    /** A move that keeps a player takes back an earlier “let go”, in the same step to undo. */
    setMoves(moves) { book.edit((_, p) => { p.moves = moves; p.go = p.go.filter((id) => !moves.some((m) => m.id === id && !['trade', 'cut'].includes(m.k))); }); },
    /** Marks a player whose contract is ending as let go, and takes out whatever kept them; or takes the mark back. */
    letGo(id, on) { book.edit((_, p) => { if (on) p.moves = p.moves.filter((m) => m.k === 'trade' || m.id !== id); p.go = on ? [...new Set([...p.go, id])] : p.go.filter((x) => x !== id); }); },
  };
  store.watch?.(key, (cleared) => { if (bringIn(cleared)) tell(); });
  shelf.set(key, book); return book;
}
/** Two moves that ask for the same thing, whatever else they carry. */
export const moveKey = (m) => (m.k === 'trade' ? JSON.stringify([m.k, m.fid, [...m.out].sort(), [...m.in].sort(), [...m.po].sort(), [...m.pi].sort(), m.cs, m.cg]) : JSON.stringify([m.k, m.id, m.years ?? null, m.first ?? null, m.at ?? null, m.to ?? null]));
/** Whether a move touches this player. */
export const touches = (m, id) => (m.k === 'trade' ? m.out.includes(id) || m.in.includes(id) : m.id === id);
/** The start of a name, never ending inside an emoji. */
export const firstOf = (name, most) => name.slice(0, most).replace(/[\uD800-\uDBFF]$/, '').trim();
/** A name no other scenario has, whatever its capitals: the one asked for, or that with a number after it. plans: the book's. but: the id of the one being named. most: the longest a name can be. */
export function unusedName(plans, asked, but = null, most = 40) {
  const used = new Set(plans.filter((p) => p.id !== but).map((p) => p.n.toLowerCase())); let name = firstOf(asked, most);
  for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${firstOf(asked, most - String(n).length - 1)} ${n}`;
  return name;
}
