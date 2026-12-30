// One set of staged lineup changes per team and week, for every page that shows them. Pure: kept in memory, never saved, never sent.
import { read, startersOf, checkLineup, movable, benchable, barred } from './lineup_check.js';
import { seatAll } from './lineup_changes.js';
import { arrangeByKickoff } from './lineup_core.js';

const freeze = (d) => Object.freeze({ ...d, slots: Object.freeze({ ...d.slots }), history: Object.freeze([...d.history]) });
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
const sameSlots = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] ?? null) === (b[k] ?? null));

/** A draft that starts as the lineup MFL has now. */
export const startDraft = ({ franchiseId, week, slots }) => freeze({ franchiseId, week, submitted: Object.freeze({ ...slots }), slots, history: [] });
/** Any edit: the new slots, and a few words for Undo. The draft passed in is never changed. */
export const stage = (draft, slots, label = 'Lineup change') => (sameSlots(draft.slots, slots) ? draft : freeze({ ...draft, slots, history: [...draft.history, { slots: draft.slots, label }] }));
export const canUndo = (draft) => draft.history.length > 0;
export const undo = (draft) => (canUndo(draft) ? freeze({ ...draft, slots: draft.history.at(-1).slots, history: draft.history.slice(0, -1) }) : draft);
/** Back to MFL's lineup. It can't be undone, so the page warns first. */
export const discard = (draft) => freeze({ ...draft, slots: draft.submitted, history: [] });
/** Against the lineup MFL has: who is in, who is out, and who is only shown in another slot (MFL doesn't record slots, so that is not a change). */
export function compareDraft(draft, submitted = draft.submitted) {
  const a = startersOf(submitted), b = startersOf(draft.slots), slotIn = (slots, id) => Object.keys(slots).find((k) => slots[k] === id);
  const start = b.filter((id) => !a.includes(id)), sit = a.filter((id) => !b.includes(id));
  return { start, sit, moved: b.filter((id) => a.includes(id) && slotIn(submitted, id) !== slotIn(draft.slots, id)), changed: start.length + sit.length > 0 };
}
/** How many changes to say are unsaved: one player for another is one change. */
export const countChanges = (draft) => { const { start, sit } = compareDraft(draft); return Math.max(start.length, sit.length); };

/** The one place drafts are kept. Both lineup views read and write here, so they always show the same one. */
export function createDrafts() {
  const kept = new Map(), listeners = new Set(), key = (franchiseId, week) => `${franchiseId}:${week}`;
  const tell = (d, k) => { for (const fn of [...listeners]) fn(d, k); };
  return Object.freeze({
    get: (franchiseId, week) => kept.get(key(franchiseId, week)) ?? null,
    set(draft) { const k = key(draft.franchiseId, draft.week); kept.set(k, draft); tell(draft, k); return draft; },
    drop(franchiseId, week) { const k = key(franchiseId, week); if (kept.delete(k)) tell(null, k); },
    all: () => [...kept.values()], unsaved: () => [...kept.values()].filter((d) => countChanges(d) > 0),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  });
}

/** Empties the spots of everyone who can still be moved. A player whose game started, or can't be confirmed, stays. */
export function clearUnlocked(slots, ctx) {
  const c = read(ctx), was = c.submitted ? new Set(c.submitted) : new Set(startersOf(slots));
  return Object.fromEntries(c.rules.slots.map((s) => { const id = slots?.[s.key] ?? null; return [s.key, id !== null && was.has(id) && !benchable(c.lock(id)) ? id : null]; }));
}
/** Can this player be put in, or taken out, right now? null: yes. */
function hold(c, id, was, coming) {
  const bar = coming ? barred(c, id) : null, lock = c.lock(id);
  if (bar) return bar;
  if (coming && lock.state === 'bye') return 'bye';
  if (!(coming ? movable : benchable)(lock) && was.has(id) !== coming) return lock.state === 'locked' ? 'kicked_off' : lock.code;
  return null;
}
const SAID = { not_on_roster: 'Not on this roster', taxi: 'On the taxi squad', ir: 'On injured reserve', status_unknown: 'Roster status not known', position_unknown: 'Position not known', bye: 'Bye this week', kicked_off: 'Game started',
  game_unknown: 'Game not known', kickoff_unknown: 'Kickoff time not known', no_nfl_team: 'No NFL team', no_room: 'No spot fits', wrong_slot: 'Can’t fill that spot' };
/**
 * One pick from a slot's list. playerId null empties it. Two starters trade spots when both fit. When the player in the slot has started he stays in the lineup and is
 * shown in another spot he fits. → {slots, ok, code, why, shifted: [id]}. When it can't be done the slots come back as they were.
 */
export function putPlayer(slots, slotKey, playerId, ctx) {
  const c = read(ctx), slot = c.rules.slots.find((s) => s.key === slotKey), no = (code) => ({ slots, ok: false, code, why: SAID[code] ?? '', shifted: [] });
  if (!slot) return no('wrong_slot');
  const here = slots?.[slotKey] ?? null, id = playerId ?? null, was = c.submitted ? new Set(c.submitted) : new Set(startersOf(slots)), now = startersOf(slots);
  if (here === id) return { slots, ok: true, code: null, why: '', shifted: [] };
  const hereStuck = here === null ? null : hold(c, here, was, false);
  if (id === null) return hereStuck ? no(hereStuck) : { slots: { ...slots, [slotKey]: null }, ok: true, code: null, why: '', shifted: [] };
  const from = Object.keys(slots).find((k) => slots[k] === id) ?? null, stuck = from ? null : hold(c, id, was, true);
  if (stuck) return no(stuck);
  const p = c.byId.get(id); if (!p) return no('not_on_roster');
  if (from) {   // already starting: the two trade places, and nobody joins or leaves the lineup unless the other one fits nowhere
    if (!slot.allowed.includes(p.pos)) return no('wrong_slot');
    const other = here === null ? null : c.byId.get(here), back = c.rules.slots.find((s) => s.key === from);
    if (other && !back.allowed.includes(other.pos)) return no('wrong_slot');
    return { slots: { ...slots, [from]: here, [slotKey]: id }, ok: true, code: null, why: '', shifted: here === null ? [] : [here] };
  }
  if (slot.allowed.includes(p.pos) && !hereStuck) return { slots: { ...slots, [slotKey]: id }, ok: true, code: null, why: '', shifted: [] };
  const ids = [...now.filter((x) => x !== here || hereStuck), id], { slots: out, lost } = seatAll({ ...slots, [slotKey]: slot.allowed.includes(p.pos) ? id : hereStuck ? here : null }, ids, c);
  if (lost.length) return no(hereStuck && slot.allowed.includes(p.pos) ? hereStuck : 'no_room');
  return { slots: out, ok: true, code: null, why: '', shifted: now.filter((x) => x !== here || hereStuck).filter((x) => Object.keys(slots).find((k) => slots[k] === x) !== Object.keys(out).find((k) => out[k] === x)) };
}
/** Bench players who can go in for whoever is in this slot now: [{playerId, shifts: [id]}]. shifts: starters who would be shown in another spot (a started RB moving from Flex to RB, say). */
export function choicesForSlot(slots, slotKey, ctx) {
  const c = read(ctx), now = new Set(startersOf(slots));
  return c.players.filter((p) => !now.has(p.id)).map((p) => ({ p, r: putPlayer(slots, slotKey, p.id, c) })).filter(({ r }) => r.ok).map(({ p, r }) => ({ playerId: p.id, shifts: r.shifted }));
}
/** Starters who can trade places with whoever is in this slot now, both still open: [{playerId, from}]. The same people start, so MFL sees no change. */
export function swapsForSlot(slots, slotKey, ctx) {
  const c = read(ctx), here = slots?.[slotKey] ?? null, open = (id) => benchable(c.lock(id)); if (here === null || !open(here)) return [];
  return Object.keys(slots).filter((k) => k !== slotKey && slots[k] && open(slots[k]) && putPlayer(slots, slotKey, slots[k], c).ok).map((k) => ({ playerId: slots[k], from: k }));
}
/** Everyone whose position fits this slot and who can't go in it now, with the reason: [{playerId, code, why}]. */
export function heldFromSlot(slots, slotKey, ctx) {
  const c = read(ctx), slot = c.rules.slots.find((s) => s.key === slotKey), now = new Set(startersOf(slots)); if (!slot) return [];
  return c.players.filter((p) => slot.allowed.includes(p.pos) && p.id !== slots?.[slotKey]).flatMap((p) => {
    if (now.has(p.id)) { const lock = c.lock(p.id); return benchable(lock) ? [] : [{ playerId: p.id, code: 'starting', why: 'Already starting, and he can’t be moved' }]; }
    const r = putPlayer(slots, slotKey, p.id, c); return r.ok ? [] : [{ playerId: p.id, code: r.code, why: r.why }];
  });
}
/** The spots two sets of slots fill differently: [{key, from, to}]. */
export const slotChanges = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => (before[k] ?? null) !== (after[k] ?? null)).map((k) => ({ key: k, from: before[k] ?? null, to: after[k] ?? null }));
/** The draft's changes one at a time: who came in, for whom, and the slot he is in. The one he took the slot from first, then the same position, then anyone who is left. [{in, out, key}] */
export function changePairs(draft, ctx) {
  const c = read(ctx), { start, sit } = compareDraft(draft), pos = (id) => c.byId.get(id)?.pos, at = (id) => Object.keys(draft.slots).find((k) => draft.slots[k] === id) ?? null, ins = [...start], outs = [...sit], done = [];
  for (const same of [(a, b) => draft.submitted[at(a)] === b, (a, b) => pos(a) === pos(b), () => true]) for (const a of [...ins]) { const b = outs.find((x) => same(a, x)); if (b === undefined) continue; done.push({ in: a, out: b, key: at(a) }); ins.splice(ins.indexOf(a), 1); outs.splice(outs.indexOf(b), 1); }
  return [...done, ...ins.map((a) => ({ in: a, out: null, key: at(a) })), ...outs.map((b) => ({ in: null, out: b, key: null }))];
}
/** One change taken back, the others kept → the same answer putPlayer gives. */
export function undoChange(slots, pair, ctx) {
  const c = read(ctx), at = pair.in === null ? null : Object.keys(slots).find((k) => slots[k] === pair.in) ?? null;
  if (pair.in !== null && at === null) return { slots, ok: false, code: 'gone', why: 'That change isn’t in the draft anymore', shifted: [] };
  if (pair.in !== null) return putPlayer(slots, at, pair.out, c);
  for (const s of c.rules.slots) { if (slots[s.key]) continue; const r = putPlayer(slots, s.key, pair.out, c); if (r.ok) return r; }
  return { slots, ok: false, code: 'no_room', why: SAID.no_room, shifted: [] };
}

/**
 * The draft against fresh rosters, games and MFL's lineup (ctx.submitted). The draft always comes back exactly as it was: what changed is flagged and the owner decides.
 * staged: the player is part of the owner's own change. blocking: the lineup can't be sent as it is.
 */
export function revalidate(draft, ctx) {
  const c = read(ctx), mine = compareDraft(draft), fresh = c.submitted, was = new Set(fresh ?? startersOf(draft.submitted)), flags = [];
  const flag = (playerId, code, text, blocking) => flags.push({ playerId, slot: Object.keys(draft.slots).find((k) => draft.slots[k] === playerId) ?? null, code, text, staged: mine.start.includes(playerId) || mine.sit.includes(playerId), blocking });
  const who = (id) => c.byId.get(id)?.name ?? `Player ${id}`;
  for (const id of startersOf(draft.slots)) {
    const bar = barred(c, id), lock = c.lock(id);
    if (bar === 'not_on_roster') flag(id, 'gone', `${who(id)} isn’t on this roster anymore.`, true);
    else if (bar) flag(id, bar, `${who(id)}: ${SAID[bar].replace(/^./, (x) => x.toLowerCase())}.`, true);
    else if (!was.has(id) && lock.state === 'locked') flag(id, 'kicked_off', `${who(id)} can’t be added now. The game has started.`, true);
    else if (lock.state === 'bye') flag(id, 'bye', `${who(id)} is on a bye.`, true);
    else if (!was.has(id) && lock.state === 'unknown') flag(id, lock.code, `${who(id)} can’t be confirmed: ${lock.text.replace(/^./, (x) => x.toLowerCase())}.`, true);
  }
  const inDraft = new Set(startersOf(draft.slots));
  for (const id of new Set([...mine.sit, ...was])) {
    if (inDraft.has(id)) continue; const gone = !c.byId.has(id), lock = c.lock(id);
    if (gone) { if (mine.sit.includes(id)) flag(id, 'gone', `${who(id)}, who you were benching, isn’t on this roster anymore.`, false); }
    else if (was.has(id) && c.byId.get(id).status === 'active' && lock.state === 'locked') flag(id, 'kicked_off', `${who(id)} can’t be benched now. The game has started.`, true);
    else if (was.has(id) && c.byId.get(id).status === 'active' && !benchable(lock)) flag(id, lock.code, `${who(id)} may not be free to bench: ${lock.text.replace(/^./, (x) => x.toLowerCase())}.`, true);
  }
  const before = startersOf(draft.submitted), submittedChanged = fresh && !sameSet(before, fresh) ? { added: fresh.filter((id) => !before.includes(id)), removed: before.filter((id) => !fresh.includes(id)) } : null;
  const check = checkLineup(draft.slots, c);
  const unsure = (f) => /unknown$|^no_nfl_team$/.test(f.code), certain = flags.some((f) => !unsure(f));
  return { state: certain || submittedChanged || check.state === 'illegal' ? 'attention' : flags.length || check.state === 'unconfirmed' ? 'unconfirmed' : 'ok', flags, submittedChanged, check, draft };
}
/** When the owner chooses to carry their changes onto MFL's new lineup: every change is either made again (kept) or listed with the reason it couldn't be (lost). */
export function rebase(draft, submittedSlots, ctx) {
  const mine = compareDraft(draft), now = startersOf(submittedSlots), c = read({ ...ctx, read: false, submitted: now }), was = new Set(now), kept = [], lost = [];
  const lose = (playerId, code) => lost.push({ playerId, code, text: `${c.byId.get(playerId)?.name ?? `Player ${playerId}`}: ${(SAID[code] ?? '').replace(/^./, (x) => x.toLowerCase())}.` });
  let ids = [...now];
  for (const id of mine.sit) { if (!was.has(id)) { kept.push(id); continue; } const stuck = hold(c, id, was, false); if (stuck) lose(id, stuck); else { ids = ids.filter((x) => x !== id); kept.push(id); } }
  let slots = seatAll(submittedSlots, ids, c).slots;
  for (const id of mine.start) {
    if (was.has(id)) { kept.push(id); continue; }
    const stuck = hold(c, id, was, true); if (stuck) { lose(id, stuck === 'not_on_roster' ? 'not_on_roster' : stuck); continue; }
    const next = seatAll(slots, [...ids, id], c); if (next.lost.length) { lose(id, 'no_room'); continue; }
    ids.push(id); slots = next.slots; kept.push(id);
  }
  return { draft: stage(startDraft({ franchiseId: draft.franchiseId, week: draft.week, slots: submittedSlots }), slots, 'Your earlier changes'), kept, lost };
}

/**
 * Another week's starters as a lineup for this one (ctx.week). Only who can start that week goes in; everyone else is named with the reason.
 * It is never done by itself: the owner asks for it. → {slots, left: [{playerId, code, text}]}
 */
export function copyLineup(ids, ctx) {
  const c = read({ ...ctx, read: false }), keep = [], left = [], lose = (id, code) => left.push({ playerId: id, code, text: `${c.byId.get(id)?.name ?? `Player ${id}`}: ${code === 'bye' ? 'on a bye that week' : (SAID[code] ?? '').replace(/^./, (x) => x.toLowerCase())}` });
  for (const id of [...new Set(ids.map(String))]) { const lock = c.lock(id), why = barred(c, id) ?? (lock.state === 'bye' ? 'bye' : lock.state === 'locked' ? 'kicked_off' : lock.state === 'unknown' ? lock.code : null); if (why) lose(id, why); else keep.push(c.byId.get(id)); }
  const { slots, unplaced } = arrangeByKickoff(keep, (id) => { const g = ctx.games?.[c.byId.get(id).nflTeam]; return g?.kickoff > 0 ? g.kickoff : null; }, { rules: c.rules });
  for (const id of unplaced) lose(id, 'no_room');
  return { slots, left };
}

const FRESH = 2 * 60 * 1000;
/**
 * The last check, on rosters, MFL's lineup and kickoffs read again just now. It sends nothing.
 * pass: MFL's rules allow it. fail: at least one reason it can't go. unconfirmed: nothing known to be wrong, but something needed isn't known.
 * confirm: what the owner has to accept first (an empty spot, someone listed out, MFL's lineup changed since they began, a starter they didn't touch whose game isn't known).
 */
export function readyToSend(draft, ctx, { rosterReadAt = null, gamesReadAt = null, maxAgeMs = FRESH } = {}) {
  const c = read(ctx), fail = [], unsure = [], confirm = [], say = (list, code, text, playerId = null, slot = null) => list.push({ code, playerId, slot, text });
  if (draft.week !== c.week) say(fail, 'wrong_week', `These changes are for Week ${draft.week}.`);
  const stale = (at) => !Number.isFinite(at) || c.now - at > maxAgeMs || at - c.now > maxAgeMs;
  if (stale(rosterReadAt)) say(unsure, 'old_rosters', 'Rosters need to be read again.');
  // in a week that is known to be later than MFL's own, nobody has started, so no kickoff time decides anything
  if (stale(gamesReadAt) && !(Number.isInteger(c.currentWeek) && c.week > c.currentWeek)) say(unsure, 'old_games', 'Kickoff times need to be read again.');
  const check = checkLineup(draft.slots, c), starters = startersOf(draft.slots);
  if (!starters.length) say(fail, 'no_starters', 'This lineup has no starters.');
  if (c.submitted && sameSet(c.submitted, starters)) say(fail, 'no_change', 'MFL already has this lineup.');
  for (const p of check.problems) say(fail, p.code, p.text, p.playerId, p.slot);
  for (const u of check.unknowns) say(u.changed ? unsure : confirm, u.code, u.text, u.playerId, u.slot);
  for (const w of check.warnings) say(confirm, w.code, w.text, w.playerId, w.slot);
  if (c.submitted && !sameSet(startersOf(draft.submitted), c.submitted)) say(confirm, 'submitted_changed', 'MFL’s lineup changed after you started. Sending this replaces it.');
  return { result: fail.length ? 'fail' : unsure.length ? 'unconfirmed' : 'pass', reasons: [...fail, ...unsure], confirm, starters, check };
}
