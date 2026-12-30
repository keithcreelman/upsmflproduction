// Our running points for each player beside MFL's. An owner sees one number: ours the moment a play is read, MFL's once a game is final.
// The two are compared quietly. Nothing is said while they agree or while MFL is only catching up. What is said is an exception:
//   late        MFL hasn't shown a play's points after CONFIRM_BY seconds
//   different   MFL's number is one none of our totals explains; MFL's is used from there on, and later plays add to it
//   review      the game is final and the two still differ; MFL's is shown and the commissioner has something to look at
// A play is never counted twice: MFL's number is always matched to one of our totals before anything is added to it.
import { credit, total, tenth } from './scoring.js';
/** Measured Dec 28, 2026 (Giants at Lions, 116 player-plays): MFL showed half within 175 seconds, 95 in 100 within 275, and the slowest after 558. Ten minutes is later than all of them. */
export const CONFIRM_BY = 600;
/** How long a number we can't match may wait for the play that explains it. MFL can be ahead of a play feed, and one MFL update can hold several plays. */
export const HOLD = 120;
const same = (a, b) => Math.abs(a - b) < 0.051;
export function createLedger({ rules = null, positionOf = () => null } = {}) {
  const men = new Map(), get = (id) => { if (!men.has(id)) men.set(id, { id, plays: [], run: [], official: null, matched: -1, off: 0, held: null, flag: null, final: false }); return men.get(id); };
  const after = (m, k = m.run.length - 1) => (k < 0 ? 0 : m.run[k].after);
  const step = (m, p) => { const c = credit(rules, positionOf(m.id), m.run.length ? m.run.at(-1).T : total(), p.events); m.run.push({ playId: p.playId, seen: p.seen, points: c.points, lines: c.lines, after: c.after, T: c.T, events: p.events }); };
  function settle(m, t) {
    if (m.official === null || m.final) return;
    for (const off of m.off ? [0, m.off] : [0]) for (let k = m.run.length - 1; k >= -1; k--) if (same(after(m, k) + off, m.official)) { m.off = off; m.matched = k; m.held = null; if (!off) m.flag = null; return; }
    if (!m.run.length && !rules) { m.held = null; return; } m.held ??= t;
  }
  return {
    /** One player's part of one play, or a new version of it. events: [[code, amount]]; null takes it away. order: where the play stands in his game. */
    play(id, playId, order, events, t) {
      const m = get(id), at = m.plays.findIndex((p) => p.playId === playId), p = { playId, order, events, seen: at < 0 ? t : m.plays[at].seen };
      if (at < 0 && events && (!m.plays.length || m.plays.at(-1).order <= order)) { m.plays.push(p); step(m, p); }
      else { if (at >= 0) m.plays.splice(at, 1); if (events) m.plays.push(p); m.plays.sort((a, b) => a.order - b.order); m.run = []; for (const x of m.plays) step(m, x); m.matched = Math.min(m.matched, m.run.length - 1); }
      settle(m, t); return m.run.find((r) => r.playId === playId) ?? null;
    },
    /** MFL's number for a player. */
    official(id, points, t) { const m = get(id); if (m.official === points) return; m.official = points; settle(m, t); },
    /** His game is over and MFL's number is its last. */
    finish(id, t) { const m = get(id); if (m.official === null) return; m.final = true; m.held = null; const ours = after(m); m.flag = m.run.length && !same(ours, m.official) || !m.run.length && rules && m.official ? { kind: 'review', since: t, ours, official: m.official, by: tenth(m.official - ours) } : null; },
    /** Time passes: what has waited too long becomes an exception. */
    tick(t) {
      for (const m of men.values()) {
        if (m.final || m.official === null) continue;
        if (m.held !== null && t - m.held >= HOLD) {
          let best = m.matched; for (let k = Math.max(0, m.matched); k < m.run.length; k++) if (Math.abs(m.official - after(m, k)) <= Math.abs(m.official - after(m, best))) best = k;
          m.off = tenth(m.official - after(m, best)); m.matched = best; m.flag = { kind: 'different', since: m.held, ours: after(m, best), official: m.official, by: m.off }; m.held = null;
        }
        if (m.flag?.kind === 'different') continue;
        const first = m.run.slice(m.matched + 1).find((r) => r.points); m.flag = first && t - first.seen >= CONFIRM_BY ? { kind: 'late', since: first.seen, ours: after(m), official: m.official, by: tenth(m.official - after(m)) } : null;
      }
    },
    /** The one number shown for him. */
    points(id) { const m = men.get(id); if (!m) return null; if (m.final) return m.official; if (!m.run.length) return m.official; return m.held !== null && m.matched === m.run.length - 1 ? m.official : tenth(after(m) + m.off); },
    /** Every play he has points or statistics from, with the running total after each. */
    runOf: (id) => men.get(id)?.run ?? [],
    officialOf: (id) => men.get(id)?.official ?? null,
    exceptions: () => [...men.values()].filter((m) => m.flag).map((m) => ({ id: m.id, ...m.flag })),
  };
}
