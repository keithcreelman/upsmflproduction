// Runs one Draft Night: reads the feed, moves the show on, and tells whoever draws it. Time only passes when step() is told how much, so a test needs no timer.
// A replay or a rehearsal can be paused and moved around, because it's a recording. A live draft can't: its clock is the real one.
import { createReader, withReview } from './feed.js';
import { createShow } from './show_model.js';

/** How a replay passes the time. 'show' keeps the announcements at full length and shortens the waits between picks. */
export const PACES = Object.freeze([['show', 'Shorten the waits'], ['real', 'Real time'], ['fast', '30 times as fast']]);
const WAIT_LEAST = 8000, WAIT_MOST = 26000, SPEEDUP = 30;
const LONGEST = 2000;   // a sleeping tab wakes up late: a recording goes on from where it was

export function createPlayer({ feed, facts, posOf, feature = null, pkg = 'standard', pace = feed.kind === 'replay' ? 'show' : 'real', from = feed.from, onPicks = () => {} }) {
  const reader = createReader(feed, posOf), show = createShow({ pkg }), told = new Set(), live = feed.kind === 'live';
  let at = from, playing = true, how = pace, clock = 0, view = null;
  /** What everything on the show is worked out from: MFL's record, with the picks the commissioner is checking marked. */
  const seen = () => (view = withReview(view, show.reviewed));
  const usableSlot = (id) => facts.has(id, seen(), feature);
  function read(quiet) {
    view = reader.read(at);
    const { fresh, undone } = show.update(view, clock, { quiet, usableSlot, beatsFor: (label, most) => facts.beats(seen(), label, most) });
    seen();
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
    get view() { return seen(); }, get at() { return at; }, get now() { return clock; }, get playing() { return live || playing; }, get pace() { return how; },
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

/** What a TV window says about itself, so the commissioner can tell a full-screen TV from a window somebody left behind another one. Its own size and nothing about the person. */
export function screenOf(id, w = globalThis) { const d = w.document, k = w.devicePixelRatio || 1; return { id, wide: Math.round(w.innerWidth * k), high: Math.round(w.innerHeight * k), full: !!d.fullscreenElement || (w.innerWidth >= w.screen.width && w.innerHeight >= w.screen.height), hidden: d.visibilityState === 'hidden' }; }
/** The TV windows the controls have heard from. The first one still talking is the one shown; the others get the same commands. */
export function createTvs(fresh = 3000) {
  const seen = new Map(), talking = (now) => [...seen.values()].filter((x) => now - x.at < fresh);
  return {
    hear(status, now) { if (!status) return; if (status.gone) seen.delete(status.gone); else seen.set(status.tv?.id ?? '', { status, at: now }); if (talking(now).length) for (const [id, x] of seen) if (now - x.at >= fresh) seen.delete(id); },
    /** status: what the TV shows, or null when none is answering. quiet: the last one heard, and for how many seconds it has said nothing. */
    now(now) { const on = talking(now), last = [...seen.values()].at(-1); return { status: on[0]?.status ?? null, count: on.length, quiet: !on.length && last ? { seconds: Math.floor((now - last.at) / 1000), hidden: last.status.tv?.hidden === true } : null }; },
  };
}
/** In words, for the controls. */
export function tvWords({ status, count, quiet }) {
  if (quiet) return `Lost · last heard ${quiet.seconds} s ago` + (quiet.hidden ? ', behind another window' : ''); if (!status) return 'Not open';
  const t = status.tv, more = count > 1 ? ` · ${count} windows` : ''; if (!t) return 'Connected' + more;
  return (t.hidden ? 'Open, but behind another tab or window' : 'Connected · ' + (t.full ? 'full screen' : 'in a window') + ` · ${t.wide} × ${t.high}`) + more;
}

/**
 * The commissioner's controls and the TV window, both open in the same browser. The TV says what it's showing; the controls ask it to do something. Nothing
 * leaves this computer, and a page opened from another site can't join. allowed(): whether this window is the signed-in commissioner's. The controls send nothing
 * without it, and the TV does nothing it's told without it: any other tab can only ask what's showing. Controls on a different device need the server.
 */
export function createLink(side, { onStatus, onCommand, allowed = () => false, name = 'ups-draft-night', Channel = globalThis.BroadcastChannel } = {}) {
  if (!Channel) return { send() {}, close() {}, works: false };
  const c = new Channel(name);
  c.onmessage = ({ data }) => { if (side === 'tv' && data?.to === 'tv' && (data.name === 'hello' || (data.from === 'commissioner' && allowed()))) onCommand?.(data.name, data.arg); if (side === 'controls' && data?.to === 'controls') onStatus?.(data.status); };
  return { works: true, send: (a, b) => { if (side === 'tv') c.postMessage({ to: 'controls', status: a }); else if (a === 'hello' || allowed()) c.postMessage({ to: 'tv', name: a, arg: b, from: 'commissioner' }); }, close: () => c.close() };
}
