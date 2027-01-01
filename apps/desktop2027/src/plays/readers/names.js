// The short names a play description uses ("J.Smith") to player ids, for the two teams in one game. A name that could be two men is settled by the side of the ball the
// event belongs to, then by the jersey the description gives. Anything else is counted and left out: a play is never credited to a guess.
import { key } from './text.js';
const OFFENSE = /^(PY|PS|FD|CC|CY|RC|RY|RS|TSY|P2|C2|R2)$/, DEFENSE = /^(TK|AS|TKL|SK|QH|PD|FF|SF)$/, TURNS = /INTERCEPTED|RECOVERED| kicks | punts |BLOCKED/;
/** people: [{id, team, last, first: [every first name he goes by], short: 'J.Smith' or null, jerseys: [numbers]}] -> {who(name, play, event), teamOf(id), missed, unsure}   unsure: the men a play was left out for, because it could have been either */
export function createNames(people) {
  const team = new Map(people.map((p) => [p.id, p.team])), byLast = new Map(), missed = { unknown: 0, unsettled: 0 }, unsure = new Set();
  for (const p of people) { const all = new Set([key(p.last)]); if (p.short) all.add(key(p.short.replace(/^(?:[A-Z][A-Za-z'’]{0,3}\.)/, ''))); for (const k of all) { if (!byLast.has(k)) byLast.set(k, []); byLast.get(k).push(p); } }
  const found = (name) => {
    const cuts = [...name.matchAll(/\.\s?/g)].map((m) => m.index + m[0].length);
    for (const loose of [false, true]) for (const cut of cuts) {
      const ini = key(name.slice(0, cut)), last = key(name.slice(cut)); if (!ini || !last) continue;
      const c = (byLast.get(last) ?? []).filter((p) => loose ? p.first.some((f) => key(f)[0] === ini[0]) : p.first.some((f) => key(f).startsWith(ini)) || p.short && key(p.short) === ini + last); if (c.length) return c;
    }
    return [];
  };
  return { teamOf: (id) => team.get(id), missed, unsure,
    /** play.jerseys: [[number, name]], when the description gives them. */
    who(name, play, ev) {
      const c = found(name); if (c.length === 1) return c[0].id; if (!c.length) { missed.unknown++; return undefined; }
      const side = !ev || !play.offCode || TURNS.test(play.text) ? null : OFFENSE.test(ev) ? true : DEFENSE.test(ev) ? false : null; if (side !== null) { const z = c.filter((p) => (p.team === play.offCode) === side); if (z.length === 1) return z[0].id; }
      const worn = new Set((play.jerseys ?? []).filter((j) => key(j[1]) === key(name)).map((j) => j[0])), z = c.filter((p) => p.jerseys.some((n) => worn.has(n))); if (worn.size === 1 && z.length === 1) return z[0].id; missed.unsettled++; c.forEach((p) => unsure.add(p.id)); return undefined;
    } };
}
