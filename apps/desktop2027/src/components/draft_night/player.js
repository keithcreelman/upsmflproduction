// Runs one Draft Night: reads the feed, moves the show on, and tells whoever draws it. Time only passes when step() is told how much, so a test needs no timer.
// A replay or a rehearsal can be paused and moved around, because it's a recording. A live draft can't: its clock is the real one.
import { createReader } from './feed.js';
import { createShow } from './show_model.js';

/** How a replay passes the time. 'show' keeps the announcements at full length and shortens the waits between picks. */
export const PACES = Object.freeze([['show', 'Shorten the waits'], ['real', 'Real time'], ['fast', '30 times as fast']]);
const WAIT_LEAST = 8000, WAIT_MOST = 26000, SPEEDUP = 30;
const LONGEST = 2000;   // a sleeping tab wakes up late: a recording goes on from where it was

export function createPlayer({ feed, facts, posOf, feature = null, pkg = 'standard', pace = feed.kind === 'replay' ? 'show' : 'real', from = feed.from, onPicks = () => {} }) {
  const reader = createReader(feed, posOf), show = createShow({ pkg }), told = new Set(), live = feed.kind === 'live';
  let at = from, playing = true, how = pace, clock = 0, view = null;
  const usableSlot = (id) => facts.has(id, view, feature);
  function read(quiet) {
    view = reader.read(at);
    const { fresh, undone } = show.update(view, clock, { quiet, usableSlot, beatsFor: (label, most) => facts.beats(view, label, most) });
    if (fresh.length || undone.length) onPicks({ fresh, undone, view });
  }
  /** League time for each moment watched. */
  function rate() {
    if (how === 'fast') return SPEEDUP;
    if (how !== 'show') return 1;
    if (show.busy()) return 0;
    const next = feed.pickTimes.find((t) => t > at) ?? feed.to, last = [...feed.pickTimes].reverse().find((t) => t <= at) ?? (at < feed.opens ? feed.from : feed.opens), stop = at < feed.opens ? feed.opens : next, gap = Math.max(1, stop - last);
    return gap / Math.min(WAIT_MOST, Math.max(WAIT_LEAST, gap / SPEEDUP));
  }
  const tell = () => { for (const fn of [...told]) fn(); };
  read(true);
  const api = {
    feed, facts, show, feature,
    get view() { return view; }, get at() { return at; }, get now() { return clock; }, get playing() { return live || playing; }, get pace() { return how; },
    get ended() { return !live && at >= feed.to; },
    step(ms, wall = Date.now()) {
      clock += ms;
      if (live) at = feed.now?.() ?? wall;
      else if (playing && !(show.settings.paused && how === 'show')) { const stop = how === 'show' ? feed.pickTimes.find((t) => t > at) ?? feed.to : feed.to; at = Math.min(stop, at + Math.min(ms, LONGEST) * rate()); }   // sped-up waits end at the next pick, so two close together each get their whole announcement
      read(false); show.tick(clock); tell();
    },
    play(on) { if (!live) { playing = on; tell(); } },
    setPace(v) { if (!live && PACES.some(([id]) => id === v)) { how = v; tell(); } },
    /** To a moment of the recording, without announcing what happened before it. */
    go(ms) { if (live) return; at = Math.min(feed.to, Math.max(feed.from, ms)); reader.forget(); read(true); tell(); },
    /** To just before the next pick, so its announcement plays. */
    nextPick() { if (live) return; const t = feed.pickTimes.find((x) => x > at); if (t === undefined) return api.go(feed.to); api.go(t - 1); playing = true; api.step(1000); },
    lastPick() { if (live) return; const past = feed.pickTimes.filter((x) => x <= at), t = past.at(-2) ?? null; if (t === null) api.go(feed.from); else { api.go(t - 1); playing = true; api.step(1000); } },
    command(name, arg) { const ok = show.command(name, arg, clock); if (ok) tell(); return ok; },
    /** Everything another window needs to draw the same thing. */
    status: () => ({ kind: feed.kind, scenario: feed.scenario ?? null, from: feed.from, at, playing, pace: how, state: show.state(clock), next: show.preview(clock) }),
    watch(fn) { told.add(fn); return () => told.delete(fn); },
  };
  return api;
}

/**
 * The commissioner's controls and the TV window, both open in the same browser. The TV says what it's showing; the controls ask it to do something. Nothing
 * leaves this computer, and a page opened from another site can't join. Controls on a different device need the server.
 */
export function createLink(side, { onStatus, onCommand, Channel = globalThis.BroadcastChannel } = {}) {
  if (!Channel) return { send() {}, close() {}, works: false };
  const c = new Channel('ups-draft-night');
  c.onmessage = ({ data }) => { if (side === 'tv' && data?.to === 'tv') onCommand?.(data.name, data.arg); if (side === 'controls' && data?.to === 'controls') onStatus?.(data.status); };
  return { works: true, send: (a, b) => c.postMessage(side === 'tv' ? { to: 'controls', status: a } : { to: 'tv', name: a, arg: b }), close: () => c.close() };
}
