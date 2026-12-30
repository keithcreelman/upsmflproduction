// Our running points for each player beside MFL's. An owner sees one number: ours the moment a play is read, MFL's once a game is final.
// The two are compared quietly. Nothing is said while they agree or while MFL is only catching up. What is said is an exception:
//   late        MFL hasn't shown a play's points, or a correction to one, after CONFIRM_BY seconds
//   different   MFL's number is one our plays can't make; MFL's is used from there on, and later plays add to it
//   review      the game is final and the two still differ; MFL's is shown and the commissioner has something to look at
// A play is never counted twice, whichever of the two is first:
//   MFL behind   its number is made of some of our plays, or of an older version of one: ours is shown
//   MFL ahead    its number holds points our plays don't make yet: its number is shown, with only the plays it can't already hold added. When the play behind those points
//                arrives it takes their place and adds nothing.
// Our own count is kept apart (runOf) and is never overwritten by MFL's, so using MFL's number is never mistaken for having worked it out.
import { credit, total, tenth } from './scoring.js';
/** Measured Dec 28, 2026 (Giants at Lions, 116 player-plays): MFL showed half within 175 seconds, 95 in 100 within 275, and the slowest after 558. Ten minutes is later than all of them. */
export const CONFIRM_BY = 600;
/** How long a number we can't match may wait for the play that explains it. MFL can be ahead of a play feed, and one MFL update can hold several plays. */
export const HOLD = 120;
const same = (a, b) => Math.abs(a - b) < 0.051, tens = (x) => Math.round(x * 10);
export function createLedger({ rules = null, positionOf = () => null } = {}) {
  // plays: {playId, order, events, happened, seen, sure, old}   sure: MFL's number holds it   old: what earlier versions of it were worth [{points, at}]   run: the same plays with their points and his total after each
  // gone: plays taken away again, with what they were worth, because MFL may still have them   touched: he has had a play from us, so having none now is a real 0
  // off: points in MFL's number that none of our plays explain, once they have waited HOLD   offWas, offAt: MFL's number and its time then   held: since when its number is one our plays can't make   revised: since when one of our plays has a newer version than MFL's number
  const men = new Map(), get = (id) => { if (!men.has(id)) men.set(id, { id, plays: [], run: [], gone: [], touched: false, official: null, officialAt: null, off: 0, offWas: null, offAt: null, held: null, revised: null, flag: null, over: null, final: false }); return men.get(id); };
  const after = (m, k = m.run.length - 1) => (k < 0 ? 0 : m.run[k].after), points = (m, k) => m.run[k].points, sure = (m) => tenth(m.plays.reduce((n, p, k) => n + (p.sure ? points(m, k) : 0), 0));
  const step = (m, p) => { const c = credit(rules, positionOf(m.id), m.run.length ? m.run.at(-1).T : total(), p.events); m.run.push({ playId: p.playId, seen: p.seen, happened: p.happened, points: c.points, lines: c.lines, after: c.after, T: c.T, events: p.events }); };
  /** MFL has exactly the first k plays, and off beside them. */
  const upTo = (m, off) => { for (let k = m.run.length - 1; k >= -1; k--) if (same(after(m, k) + off, m.official)) return k; return null; };
  /** MFL's number made of our plays with some of them not in it yet, or still in an older version. */
  function behind(m, off) {
    let can = new Set([0]); const want = tens(m.official - off), take = (list) => { const next = new Set(); for (const a of can) for (const b of list) next.add(a + b); can = next; };
    m.plays.forEach((p, k) => take(new Set([tens(points(m, k)), ...(p.sure ? [] : [0]), ...p.old.map((o) => tens(o.points))]))); for (const g of m.gone) take(new Set([0, ...g.old.map((o) => tens(o.points))])); return can.has(want);
  }
  function settle(m, t) {
    if (m.official === null || m.final) return; if (!m.touched && !rules) { m.held = null; return; }
    for (const off of m.off ? [0, m.off] : [0]) {
      const k = upTo(m, off); if (k === null) continue; m.plays.forEach((p, j) => { p.sure = j <= k; p.old = p.old.filter((o) => t - o.at < CONFIRM_BY); }); m.gone = m.gone.filter((g) => t - g.old.at(-1).at < CONFIRM_BY);
      Object.assign(m, { off, held: null, revised: null }); if (!off) m.flag = null; else if (m.flag?.kind === 'different') m.flag = { ...m.flag, ours: after(m, k), official: m.official, by: off }; return;
    }
    if (m.touched) for (const off of m.off ? [0, m.off] : [0]) if (behind(m, off)) { m.off = off; m.held = null; return; } m.held ??= t;
  }
  /** MFL's number with only the plays it can't already hold added: one played after it changed, or one that would take our count further from it. */
  function fromOfficial(m) {
    let x = m.official, ours = tenth(sure(m) + m.off); const inside = [];
    m.plays.forEach((p, k) => { if (p.sure) return; const worth = points(m, k); if (p.happened !== null && p.happened > m.officialAt) { x += worth; return; } const next = ours + worth; if (Math.abs(m.official - next) <= Math.abs(m.official - ours) + 1e-9) inside.push(p); else x += worth; ours = next; });
    return { points: tenth(x), inside };
  }
  function shown(m) {
    if (m.final || !m.touched) return m.official; const ours = tenth(after(m) + m.off); if (m.official === null || m.held === null) return ours;
    const x = fromOfficial(m).points, base = tenth(sure(m) + m.off); return Math.abs(x - base) >= Math.abs(ours - base) ? x : ours;   // while it waits, a number with only part of our plays doesn't pull ours back
  }
  const reviewed = (m) => { const ours = after(m); m.flag = m.official === null ? (ours ? { kind: 'review', since: m.over, ours, official: null, by: null } : null) : (m.touched || rules) && !same(ours, m.official) ? { kind: 'review', since: m.over, ours, official: m.official, by: tenth(m.official - ours) } : null; };
  return {
    /** One player's part of one play, or a new version of it. events: [[code, amount]]; null takes it away. order: where the play stands in his game. happened: when it was played; when that isn't known, MFL's number may already hold it. */
    play(id, playId, order, events, t, happened = null) {
      const m = get(id), at = m.plays.findIndex((p) => p.playId === playId), had = at < 0 ? null : m.plays[at]; if (!had && !events) return null; m.touched = true;
      if (had && events && had.order === order && JSON.stringify(had.events) === JSON.stringify(events)) return m.run[at];
      const g = m.gone.findIndex((x) => x.playId === playId), old = had ? [...had.old, { points: points(m, at), at: t }] : g < 0 ? [] : m.gone.splice(g, 1)[0].old, p = { playId, order, events, happened, seen: had ? had.seen : t, sure: false, old };
      if (!had && (!m.plays.length || m.plays.at(-1).order <= order)) { m.plays.push(p); step(m, p); }
      else { if (had) { m.plays.splice(at, 1); p.sure = had.sure; } if (events) m.plays.push(p); else m.gone.push({ playId, old }); const were = new Map(m.run.map((r) => [r.playId, r.points])); m.plays.sort((a, b) => a.order - b.order); m.run = []; for (const x of m.plays) { step(m, x); const w = were.get(x.playId); if (had && x !== p && w !== undefined && !same(w, m.run.at(-1).points)) x.old = [...x.old, { points: w, at: t }]; } }   // a yardage bonus can move a later play too
      if (!had && m.off && (happened === null || happened <= m.offAt)) {   // points MFL had and we couldn't explain: is this the play behind them?
        const k = Math.max(m.plays.indexOf(p), m.plays.findLastIndex((x) => x.sure)), rest = tenth(m.offWas - after(m, k)); if (Math.abs(rest) <= Math.abs(m.off) - 0.05) { m.plays.forEach((x, j) => { if (j <= k) x.sure = true; }); m.off = rest; if (same(rest, 0)) { m.off = 0; if (m.flag?.kind === 'different') m.flag = null; } }
      }
      settle(m, t); if (had && m.official !== null && !m.final && !m.plays.every((x) => x.sure)) m.revised ??= t; if (had && !m.final && m.official !== null && upTo(m, m.off) === null) m.revised ??= t;
      if (m.over !== null) reviewed(m); return m.run.find((r) => r.playId === playId) ?? null;
    },
    /** MFL's number for a player. */
    official(id, value, t) { const m = get(id); if (m.official === value) return; m.official = value; m.officialAt = t; if (m.over !== null) { m.final = true; m.held = null; reviewed(m); } else settle(m, t); },
    /** His game is over and MFL's number is its last. Without one, ours stays and is marked. */
    finish(id, t) { const m = get(id); m.over = t; m.final = m.official !== null; m.held = null; m.revised = null; reviewed(m); },
    /** Time passes: what has waited too long becomes an exception. */
    tick(t) {
      for (const m of men.values()) {
        if (m.over !== null || m.official === null) continue;
        if (m.held !== null) {   // waited long enough: MFL's number is used, and what our plays don't explain is kept beside them
          if (t - m.held < HOLD) continue; for (const p of fromOfficial(m).inside) p.sure = true; const ours = sure(m); m.off = tenth(m.official - ours); Object.assign(m, { offWas: m.official, offAt: m.officialAt, flag: { kind: 'different', since: m.held, ours, official: m.official, by: m.off }, held: null }); continue;
        }
        if (m.flag?.kind === 'different') continue;
        const waiting = m.plays.filter((p, k) => !p.sure && points(m, k)).map((p) => p.seen), since = m.revised ?? (waiting.length ? Math.min(...waiting) : null); m.flag = since !== null && t - since >= CONFIRM_BY ? { kind: 'late', since, ours: after(m), official: m.official, by: tenth(m.official - after(m)) } : null;
      }
    },
    /** The one number shown for him. */
    points(id) { const m = men.get(id); return m ? shown(m) : null; },
    /** Every play he has points or statistics from, with the running total after each. */
    runOf: (id) => men.get(id)?.run ?? [],
    /** Our own count for him, or null when he has had no play from us. It never holds anything MFL says. */
    oursOf: (id) => { const m = men.get(id); return m?.touched ? after(m) : null; },
    /** MFL's number is one we can't match yet, and the play behind it may still come. */
    waiting: (id) => { const m = men.get(id); return Boolean(m && m.held !== null); },
    officialOf: (id) => men.get(id)?.official ?? null, isFinal: (id) => Boolean(men.get(id)?.final),
    exceptions: () => [...men.values()].filter((m) => m.flag).map((m) => ({ id: m.id, ...m.flag })),
  };
}
