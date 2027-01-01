// The show's running order. Plain code with no page and no timer: it is told what MFL has confirmed and what time it is, and says what should be on the air.
// It never holds the draft. A newer confirmed pick always cuts in, picks that come faster than the show wait their turn and are caught up quickly, and
// who is on the clock comes straight from the feed on every screen.
import { counts, withReview } from './feed.js';
/**
 * One announcement: an opening, then short beats of facts, then the settled card. The beats are chosen when the pick goes on the air (facts.js, beats), each has
 * something of its own to say, and a pick with less to say has a shorter show. An approved highlight clip would take the beats' place.
 */
export const PACKAGES = Object.freeze({
  standard: Object.freeze({ open: [['sting', 1500], ['franchise', 4000], ['player', 3500]], beats: 3, beat: { 1: 7000, 2: 7000, 3: 6000 }, close: [['settle', 18000]] }),   // up to 45 s
  compact: Object.freeze({ open: [['sting', 1500], ['franchise', 3500], ['player', 3500]], beats: 1, beat: { 1: 6500 }, close: [['settle', 13000]] }),   // 28 s
  quick: Object.freeze({ open: [['sting', 1500]], beats: 0, beat: {}, close: [['settle', 6500]] }),   // while others are waiting
});
export function partsOf(name, beats = []) { const k = PACKAGES[name], list = beats.slice(0, k.beats); return [...k.open, ...list.map((id) => [id, k.beat[list.length]]), ...k.close]; }
/** The longest it can be. */
export const lengthOf = (name) => partsOf(name, Array.from({ length: PACKAGES[name].beats }, (_, i) => i)).reduce((n, [, ms]) => n + ms, 0);
/** Once another pick is waiting, each of these still stays up at least this long; the beats of facts give way at once. */
export const LEAST = Object.freeze({ franchise: 2000, player: 3000, settle: 5000 });
export const SLOT_MS = 12000, RECAP_MS = 24000, GROUP_MS = 10000, GROUP_AT = 4, GROUP_MOST = 12, CORRECTION_MS = 8000;
export const SLOTS = Object.freeze([['history', 'At this pick before'], ['trends', 'Draft trends'], ['trades', 'Pick trades'], ['tonight', 'Franchise recap'], ['owner', 'Owner’s record'], ['franchise', 'Franchise’s earlier picks'], ['titles', 'Franchise achievements'], ['league', 'League history'], ['feature', 'UPS Center feature']]);
const UNNAMED = new Set(['sting', 'franchise']);

export function createShow({ pkg = 'standard', mode = 'auto', slots = {} } = {}) {
  const s = { pkg, mode, muted: true, paused: null, air: null, queue: [], came: new Map(), known: new Map(), shown: [], review: new Set(), recapped: new Set(), rotation: 0, slotSince: 0, page: 0,
    slots: Object.fromEntries(SLOTS.map(([id]) => [id, slots[id] ?? id !== 'feature'])) };
  let view = null, usable = () => true, beatsOf = () => [];

  const keyOf = (p) => p.label + ':' + p.playerId;
  const rest = (now) => { s.air = null; s.rotation = 0; s.slotSince = now; s.page = 0; };
  const start = (label, now, name, again = false) => { s.air = { type: 'pick', label, parts: partsOf(name, PACKAGES[name].beats ? beatsOf(label, PACKAGES[name].beats) : []), part: 0, since: now, again }; };
  const markShown = (labels) => { for (const l of labels) if (!s.shown.includes(l)) s.shown.push(l); };
  /** Every pick of the round counts: one that is being checked, or that MFL hasn't confirmed, keeps the round open. */
  const roundOver = (round) => { const v = withReview(view, s.review); return v.slots.filter((x) => x.round === round).every((x) => counts(v, x)); };
  const roundDue = () => Math.max(0, ...s.shown.map((l) => Number(l[0])).filter((r) => roundOver(r) && !s.recapped.has(r)));
  const recapOf = (round, now) => { for (let r = 1; r <= round; r++) s.recapped.add(r); s.air = { type: 'recap', round, since: now }; };
  /** What comes after the thing on the air. */
  function after(now, { recap = true } = {}) {
    const last = s.air; if (last?.type === 'pick') markShown([last.label]); if (last?.type === 'group') markShown(last.labels);
    if (s.queue.length > GROUP_AT) { const labels = s.queue.splice(0, Math.min(GROUP_MOST, s.queue.length - 1)); s.air = { type: 'group', labels, since: now }; return; }
    if (s.queue.length) { const label = s.queue.shift(); start(label, now, s.queue.length ? 'quick' : s.pkg); return; }
    const round = view && last && last.type !== 'recap' && !last.again ? roundDue() : 0;
    if (recap && round) { recapOf(round, now); return; }
    rest(now);
  }
  function step(now) {
    const a = s.air;
    if (!a) {
      if (s.queue.length && s.mode === 'auto') { after(now); return true; }
      if (s.mode === 'auto' && now - s.slotSince >= SLOT_MS) { s.slotSince += SLOT_MS; if (now - s.slotSince >= SLOT_MS) s.slotSince = now; turn(); }
      return false;
    }
    if (s.mode === 'manual') return false;
    const gone = now - a.since, others = s.queue.length > 0;
    if (a.type === 'pick') {
      const [name, ms] = a.parts[a.part], least = !others ? ms : name in LEAST ? Math.min(ms, LEAST[name]) : name === 'sting' ? ms : 0;
      if (gone < least) return false;
      a.since = others ? now : a.since + ms; a.part++;
      if (a.part >= a.parts.length) after(now);
      return true;
    }
    const ms = { group: GROUP_MS, recap: RECAP_MS, correction: CORRECTION_MS }[a.type];
    if (gone < (others ? (a.type === 'recap' ? 0 : a.type === 'correction' ? LEAST.player : ms) : ms)) return false;
    after(now); return true;
  }
  const open = () => SLOTS.map(([id]) => id).filter((id) => s.slots[id] && usable(id));
  function turn() { const n = open().length; s.rotation = n ? (s.rotation + 1) % n : 0; s.page++; }

  const api = {
    /** The newest reading. quiet: a jump to another moment, so nothing that already happened is announced. usableSlot(id): whether that slot has anything to show. beatsFor(label, most): the facts worth a beat for a pick. */
    update(next, now, { quiet = false, usableSlot, beatsFor } = {}) {
      view = next; if (usableSlot) usable = usableSlot; if (beatsFor) beatsOf = beatsFor;
      const made = new Map(next.official.map((p) => [p.label, p])), fresh = [], undone = [];
      if (quiet) { s.known = new Map([...made].map(([l, p]) => [l, p.playerId])); s.shown = [...made.keys()]; s.queue = []; s.review.clear(); s.recapped = new Set(next.slots.map((x) => x.round).filter(roundOver)); rest(now); return { fresh, undone }; }
      for (const [label, playerId] of s.known) if (made.get(label)?.playerId !== playerId) { undone.push(label); s.known.delete(label); }
      for (const p of next.official) if (!s.known.has(p.label)) { s.known.set(p.label, p.playerId); fresh.push(p.label); }
      if (undone.length) {
        const wasSeen = undone.filter((l) => s.shown.includes(l) || (s.air?.type === 'pick' && s.air.label === l) || (s.air?.type === 'group' && s.air.labels.includes(l)));
        s.queue = s.queue.filter((l) => !undone.includes(l)); s.shown = s.shown.filter((l) => !undone.includes(l)); for (const l of undone) { s.review.delete(l); s.recapped.delete(Number(l[0])); }
        if (s.air?.type === 'group') s.air.labels = s.air.labels.filter((l) => !undone.includes(l));
        if (wasSeen.length) s.air = { type: 'correction', labels: wasSeen, since: now };
      }
      for (const l of fresh) s.came.set(l, now);
      s.queue.push(...fresh);
      return { fresh, undone };
    },
    tick(now) { if (!view || s.paused !== null) return; let guard = 0; while (step(now) && guard++ < 50); },
    /** Take puts on what Preview shows. Skip goes past the segment on the air, or to the next thing between picks. Board drops everything.
     *  take · skip · replay · board · pause · resume · mute · mode · package · slot · review. Nothing here can touch the draft. */
    command(name, arg, now) {
      if (!view) return false;
      const a = s.air;
      switch (name) {
        case 'take': if (!a) { if (s.queue.length) after(now); else { turn(); s.slotSince = now; } } else if (a.type === 'pick' && a.part < a.parts.length - 1) { a.part++; a.since = now; } else after(now); return true;
        case 'skip': if (a?.type === 'pick' && a.part < a.parts.length - 1) { a.part++; a.since = now; } else if (a) after(now); else { turn(); s.slotSince = now; } return true;
        case 'replay': { const label = s.shown.at(-1); if (!label) return false; if (a?.type === 'pick' && !a.again && a.label !== label) return false; start(label, now, s.pkg, true); return true; }
        case 'board': markShown([...(a?.type === 'pick' ? [a.label] : a?.type === 'group' ? a.labels : []), ...s.queue]); s.queue = []; rest(now); return true;
        case 'pause': if (s.paused === null) s.paused = now; return true;
        case 'resume': if (s.paused !== null) { const off = now - s.paused; if (s.air) s.air.since += off; s.slotSince += off; s.paused = null; } return true;
        case 'mute': s.muted = arg !== false; return true;
        case 'mode': if (!['auto', 'manual'].includes(arg)) return false; if (s.mode !== arg) { s.mode = arg; if (a) a.since = now; s.slotSince = now; } return true;
        case 'package': if (!['standard', 'compact'].includes(arg)) return false; s.pkg = arg; return true;
        case 'slot': if (!(arg?.id in s.slots)) return false; s.slots[arg.id] = arg.on === true; s.rotation = 0; return true;
        case 'review': { const label = arg; if (!s.known.has(label)) return false; if (!s.review.delete(label)) { s.review.add(label); return true; } const due = !a && s.mode === 'auto' ? roundDue() : 0; if (due) recapOf(due, now); return true; }   // the round this pick held open can be recapped now
        default: return false;
      }
    },
    /** Something other than the board is on the air or about to be. */
    busy: () => !!s.air || s.queue.length > 0 || s.paused !== null,
    get reviewed() { return s.review; },
    get settings() { return { pkg: s.pkg, mode: s.mode, muted: s.muted, paused: s.paused !== null, slots: { ...s.slots } }; },
    /** What is on the air now, as plain data another window can draw. */
    state(now) {
      const at = s.paused ?? now, a = s.air, base = { waiting: s.queue.length, behind: s.queue.length ? Math.max(0, Math.floor((now - Math.min(...s.queue.map((l) => s.came.get(l) ?? now))) / 1000)) : 0, review: [...s.review], hidden: [...s.queue], ...api.settings };
      const turnOf = () => { const ids = open(); return { slot: ids[s.rotation % Math.max(1, ids.length)] ?? null, slotCount: ids.length, slotAt: ids.length ? s.rotation % ids.length : 0, page: s.page }; };
      if (!view) return { phase: 'before', ...base, ...turnOf() };
      if (a?.type === 'pick') { const [part, ms] = a.parts[a.part], total = a.parts.reduce((n, x) => n + x[1], 0), done = a.parts.slice(0, a.part).reduce((n, x) => n + x[1], 0) + Math.min(ms, at - a.since);
        return { phase: 'pick', part, label: a.label, again: a.again, seconds: Math.floor(done / 1000), of: Math.round(total / 1000), ...base, ...turnOf(), hidden: a.again || !UNNAMED.has(part) ? base.hidden : [a.label, ...base.hidden] }; }
      if (a?.type === 'group') return { phase: 'group', labels: [...a.labels], ...base, ...turnOf() };
      if (a?.type === 'recap') return { phase: 'recap', round: a.round, ...base, ...turnOf() };
      if (a?.type === 'correction') return { phase: 'correction', labels: [...a.labels], ...base, ...turnOf() };
      return { phase: !view.open ? 'before' : view.done ? 'end' : 'board', ...base, ...turnOf() };
    },
    /** What "Take" would put on the air. */
    preview(now) {
      const st = api.state(now), a = s.air, next = s.queue[0];
      if (a?.type === 'pick' && a.part < a.parts.length - 1) return { ...st, part: a.parts[a.part + 1][0], hidden: s.queue.slice() };
      if (s.queue.length > GROUP_AT) return { ...st, phase: 'group', labels: s.queue.slice(0, Math.min(GROUP_MOST, s.queue.length - 1)) };
      if (next) return { ...st, phase: 'pick', part: 'sting', label: next, again: false };
      if (!a) { const ids = open(), i = ids.length ? (s.rotation + 1) % ids.length : 0; return { ...st, slot: ids[i] ?? null, slotAt: i, page: s.page + 1 }; }
      return { ...st, phase: view.done ? 'end' : view.open ? 'board' : 'before', part: null, slot: open()[0] ?? null, slotAt: 0, page: 0 };
    },
  };
  return api;
}
