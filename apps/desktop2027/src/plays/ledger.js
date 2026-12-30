// Our running points for each player beside MFL's. An owner sees one number: ours the moment a play is read, MFL's once a game is final.
// The two are compared quietly. Nothing is said while they agree or while MFL is only catching up. What is said is an exception:
//   late        MFL hasn't shown a play's points, or a correction to one, after CONFIRM_BY seconds
//   different   MFL's number is one none of our totals explains; MFL's is used from there on, and later plays add to it
//   review      the game is final and the two still differ; MFL's is shown and the commissioner has something to look at
// A play is never counted twice. When MFL is ahead of the plays, a play that happened before MFL's number changed is taken as already in it while it brings our count
// closer to that number; only a play that happened afterward, or one MFL's number can't hold, is added.
import { credit, total, tenth } from './scoring.js';
/** Measured Dec 28, 2026 (Giants at Lions, 116 player-plays): MFL showed half within 175 seconds, 95 in 100 within 275, and the slowest after 558. Ten minutes is later than all of them. */
export const CONFIRM_BY = 600;
/** How long a number we can't match may wait for the play that explains it. MFL can be ahead of a play feed, and one MFL update can hold several plays. */
export const HOLD = 120;
const same = (a, b) => Math.abs(a - b) < 0.051;
export function createLedger({ rules = null, positionOf = () => null } = {}) {
  // official, officialAt: MFL's number and when it changed to it   matched: how many of our plays it covers, less one, when it last fitted one of our totals   off: what MFL had beyond our count then
  // held: since when its number fits none of our totals   out: that has lasted HOLD, so MFL's is used   revised: since when one of our plays has a newer version than MFL's number
  const men = new Map(), get = (id) => { if (!men.has(id)) men.set(id, { id, plays: [], run: [], official: null, officialAt: null, matched: -1, off: 0, held: null, out: false, revised: null, flag: null, over: null, final: false }); return men.get(id); };
  const after = (m, k = m.run.length - 1) => (k < 0 ? 0 : m.run[k].after), base = (m) => tenth(after(m, m.matched) + m.off);
  const step = (m, p) => { const c = credit(rules, positionOf(m.id), m.run.length ? m.run.at(-1).T : total(), p.events); m.run.push({ playId: p.playId, seen: p.seen, happened: p.happened, points: c.points, lines: c.lines, after: c.after, T: c.T, events: p.events }); };
  const fits = (m) => { for (const off of m.off ? [0, m.off] : [0]) for (let k = m.run.length - 1; k >= -1; k--) if (same(after(m, k) + off, m.official)) return { off, k }; return null; };
  const settled = (m, f) => { Object.assign(m, { off: f.off, matched: f.k, held: null, out: false, revised: null }); if (!f.off) m.flag = null; else if (m.flag?.kind === 'different') m.flag = { ...m.flag, ours: after(m, f.k), official: m.official, by: f.off }; };
  /** MFL's number with only the plays it can't already hold added to it, and the last play it may cover. */
  function fromOfficial(m) {
    let x = m.official, ours = base(m), k = m.matched;
    for (let j = m.matched + 1; j < m.run.length; j++) { const p = m.run[j]; if (p.happened !== null && p.happened > m.officialAt) { x += p.points; continue; } const next = ours + p.points; if (Math.abs(m.official - next) <= Math.abs(m.official - ours) + 1e-9) k = j; else x += p.points; ours = next; }
    return { points: tenth(x), k };
  }
  function shown(m) {
    if (m.final || !m.run.length || m.official === null) return m.final || !m.run.length ? m.official : after(m); const ours = tenth(after(m) + m.off); if (m.held === null) return ours;
    const x = fromOfficial(m).points; return m.out || Math.abs(x - base(m)) >= Math.abs(ours - base(m)) ? x : ours;   // until HOLD is over, a number that has only part of our plays doesn't pull ours back
  }
  const settle = (m, t) => { if (m.official === null || m.final) return; const f = fits(m); if (f) return settled(m, f); if (!m.run.length && !rules) { m.held = null; return; } m.held ??= t; };
  const reviewed = (m) => { const ours = after(m); m.flag = m.official === null ? (m.run.length && ours ? { kind: 'review', since: m.over, ours, official: null, by: null } : null) : m.run.length ? (same(ours, m.official) ? null : { kind: 'review', since: m.over, ours, official: m.official, by: tenth(m.official - ours) }) : rules && m.official ? { kind: 'review', since: m.over, ours, official: m.official, by: m.official } : null; };
  return {
    /** One player's part of one play, or a new version of it. events: [[code, amount]]; null takes it away. order: where the play stands in his game. happened: when it was played; when that isn't known, MFL's number may already hold it. */
    play(id, playId, order, events, t, happened = null) {
      const m = get(id), at = m.plays.findIndex((p) => p.playId === playId), p = { playId, order, events, happened, seen: at < 0 ? t : m.plays[at].seen };
      if (at < 0 && events && (!m.plays.length || m.plays.at(-1).order <= order)) { m.plays.push(p); step(m, p); const f = m.official !== null && !m.final ? fits(m) : null; if (f) settled(m, f); }
      else {
        if (at >= 0) m.plays.splice(at, 1); if (events) m.plays.push(p); m.plays.sort((a, b) => a.order - b.order); m.run = []; for (const x of m.plays) step(m, x); m.matched = Math.min(m.matched, m.run.length - 1);
        if (m.official !== null && !m.final) { const f = fits(m); if (f) settled(m, f); else if (m.held === null) m.revised ??= t; }   // MFL's number fitted before this change, so it is the one that is behind
      }
      if (m.over !== null) reviewed(m); return m.run.find((r) => r.playId === playId) ?? null;
    },
    /** MFL's number for a player. */
    official(id, points, t) {
      const m = get(id); if (m.official === points) return;
      if (m.out) {   // what was shown for the plays its last number could hold is where the new one starts
        const had = { ...m, run: m.run.filter((r, k) => k <= m.matched || r.happened === null || r.happened <= m.officialAt) }, x = fromOfficial(had).points; m.matched = had.run.length ? m.run.indexOf(had.run.at(-1)) : -1; m.off = tenth(x - after(m, m.matched)); m.held = null; m.out = false;
      }
      m.official = points; m.officialAt = t; m.revised = null; if (m.over !== null) { m.final = true; m.held = null; reviewed(m); } else settle(m, t);
    },
    /** His game is over and MFL's number is its last. Without one, ours stays and is marked. */
    finish(id, t) { const m = get(id); m.over = t; m.final = m.official !== null; m.held = null; m.out = false; m.revised = null; reviewed(m); },
    /** Time passes: what has waited too long becomes an exception. */
    tick(t) {
      for (const m of men.values()) {
        if (m.over !== null || m.official === null) continue;
        if (m.held !== null) { if (t - m.held >= HOLD) { m.out = true; const { k } = fromOfficial(m), ours = after(m, k); m.flag = { kind: 'different', since: m.held, ours, official: m.official, by: tenth(m.official - ours) }; } continue; }
        if (m.flag?.kind === 'different') continue;
        const since = m.revised ?? m.run.slice(m.matched + 1).find((r) => r.points)?.seen ?? null; m.flag = since !== null && t - since >= CONFIRM_BY ? { kind: 'late', since, ours: after(m), official: m.official, by: tenth(m.official - after(m)) } : null;
      }
    },
    /** The one number shown for him. */
    points(id) { const m = men.get(id); return m ? shown(m) : null; },
    /** Every play he has points or statistics from, with the running total after each. */
    runOf: (id) => men.get(id)?.run ?? [],
    /** MFL's number is one we can't match yet, and the play behind it may still come. */
    waiting: (id) => { const m = men.get(id); return Boolean(m && m.held !== null && !m.out); },
    officialOf: (id) => men.get(id)?.official ?? null,
    exceptions: () => [...men.values()].filter((m) => m.flag).map((m) => ({ id: m.id, ...m.flag })),
  };
}
