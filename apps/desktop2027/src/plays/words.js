// Plain words for scoring events, written here from the events alone. No feed's own sentence is ever shown.
import { count } from './scoring.js';
export const LABEL = { TK: 'Tackle', AS: 'Assisted tackle', TKL: 'Tackle for a loss', SK: 'Sack', QH: 'Hit on the quarterback', PD: 'Pass defended', FF: 'Forced fumble', FC: 'Fumble recovery', IC: 'Interception', FD: 'First down',
  PY: 'Passing yards', RY: 'Rushing yards', CY: 'Receiving yards', CC: 'Reception', UY: 'Punt return yards', KY: 'Kickoff return yards', IN: 'Interception thrown', FL: 'Fumble lost', TSY: 'Yards lost on sacks',
  PS: 'Passing touchdown', RS: 'Rushing touchdown', RC: 'Receiving touchdown', FG: 'Field goal', MG: 'Missed field goal', EP: 'Extra point', EM: 'Missed extra point', PI: 'Punt inside the 20', ANY: 'Punt average',
  P2: '2-point pass', R2: '2-point run', C2: '2-point catch', D2: 'Defensive 2-point return', PR: 'Punt return touchdown', KO: 'Kickoff return touchdown', DR: 'Fumble return touchdown', FR: 'Own fumble recovered for a touchdown', IR: 'Interception return touchdown', MF: 'Missed field goal return touchdown',
  '#IT': 'Interception returned for a touchdown', '#FT': 'Fumble returned for a touchdown', '#BF': 'Blocked field goal touchdown', '#BP': 'Blocked punt touchdown', BLF: 'Blocked field goal', BLP: 'Blocked punt', BLE: 'Blocked extra point', HBP: 'Punt blocked', SF: 'Safety' };
const gained = (n, noun, first) => (n > 0 ? `${n}-yard ${noun}${first}` : n < 0 ? `${noun[0].toUpperCase()}${noun.slice(1)}, loss of ${-n}` : `${noun[0].toUpperCase()}${noun.slice(1)} for no gain`);
/** What one player did on one play: "20-yard touchdown run". */
export function say(events) {
  const g = {}; for (const [e, v] of events) g[e] = count(g, e) + v; const o = [], has = (e) => e in g, first = has('FD') ? ', first down' : '';
  if (has('RC')) o.push(`${g.RC}-yard touchdown catch`); else if (has('CC')) o.push(gained(count(g, 'CY'), 'catch', first)); else if (has('CY')) o.push(`${g.CY} yards after a lateral`);
  if (has('PS')) o.push(`${g.PS}-yard touchdown pass`); else if (has('PY')) o.push(gained(g.PY, 'completion', first));
  if (has('RS')) o.push(`${g.RS}-yard touchdown run`); else if (has('RY')) o.push(gained(g.RY, 'run', first));
  if (has('TSY')) o.push(g.TSY ? `Sacked, loss of ${g.TSY}` : 'Sacked'); if (has('IR')) o.push(`${g.IR}-yard interception return touchdown`); else if (has('IC')) o.push('Interception'); if (has('IN')) o.push('Intercepted');
  if (has('SK')) o.push(g.SK < 1 ? 'Half a sack' : 'Sack'); if (has('FF')) o.push('Forced fumble'); if (has('DR')) o.push(`${g.DR}-yard fumble return touchdown`); else if (has('FC')) o.push('Fumble recovery'); if (has('FL')) o.push('Fumble lost'); if (has('SF')) o.push('Safety');
  if (has('FR')) o.push('Recovered a loose ball for a touchdown'); if (has('MF')) o.push('Missed field goal returned for a touchdown'); if (has('#BP') || has('#BF')) o.push('Blocked kick returned for a touchdown');
  if (has('PD') && !has('IC')) o.push('Pass broken up'); if (!has('SK') && !has('FF')) { if (has('TKL')) o.push('Tackle for a loss'); else if (has('TK')) o.push(g.TK > 1 ? 'Two tackles' : 'Tackle'); else if (has('AS')) o.push('Assisted tackle'); } if (has('QH') && !has('SK') && !o.length) o.push('Hit on the quarterback');
  if (has('FG')) o.push(`${g.FG}-yard field goal`); if (has('MG')) o.push(`Missed ${g.MG}-yard field goal`); if (has('EP')) o.push('Extra point'); if (has('EM')) o.push('Missed extra point'); if (has('PUNT')) o.push(`${g.PUNT}-yard punt${has('PI') ? ', inside the 20' : ''}`); if (has('HBP')) o.push('Punt blocked'); if (has('BLP')) o.push('Blocked a punt'); if (has('BLF')) o.push('Blocked a field goal'); if (has('BLE')) o.push('Blocked an extra point');
  if (has('PR')) o.push(`${g.PR}-yard punt return touchdown`); else if (g.UY) o.push(`${g.UY}-yard punt return`); if (has('KO')) o.push(`${g.KO}-yard kickoff return touchdown`); else if (g.KY) o.push(`${g.KY}-yard kickoff return`);
  if (has('P2')) o.push('2-point pass'); if (has('C2')) o.push('2-point catch'); if (has('R2')) o.push('2-point run'); if (has('D2')) o.push('2-point return');
  if (!o.length && has('FD')) o.push('First down');
  return o.map((x, i) => (i ? x : x[0].toUpperCase() + x.slice(1))).join('. ') || 'On the play';
}
/** Several plays' lines as one row for each kind of scoring: [{key, title, points, plays}], in the order they first happened. */
export function byKind(plays) {
  const out = new Map(); for (const p of plays) for (const l of p.lines) { const key = (l.bonus ? '+' : '') + l.e; if (!out.has(key)) out.set(key, { key, e: l.e, bonus: Boolean(l.bonus), n: 0, points: 0, plays: [] }); const k = out.get(key); if (l.q) k.n += l.q; k.points += l.p; k.plays.push({ play: p, points: l.p }); }
  return [...out.values()].map((k) => { const name = LABEL[k.e], times = LENGTH.has(k.e) ? k.plays.length : k.n; return { ...k, points: Math.round(k.points * 10) / 10, title: k.bonus ? `Bonus for ${name.toLowerCase()}` : k.e === 'ANY' ? name : YARDS.has(k.e) ? `${name}: ${k.n}` : times === 1 ? name : `${name} × ${times}` }; });
}
const YARDS = new Set(['PY', 'RY', 'CY', 'UY', 'KY', 'TSY']), LENGTH = new Set(['FG', 'MG', 'PS', 'RS', 'RC', 'PR', 'KO', 'DR', 'IR', 'FR', 'MF']);
/** One line of a play's points: "Rushing yards: 20", "Bonus, 104 receiving yards in the game". */
export function lineWords(l, events = []) {
  if (l.bonus) return `Bonus, ${l.tot} ${LABEL[l.e].toLowerCase()} in the game`; if (l.e === 'ANY') return 'Punt average, up to now'; const n = l.q ?? events.find((x) => x[0] === l.e)?.[1] ?? null;
  if (YARDS.has(l.e)) return `${LABEL[l.e]}: ${n}`; if (LENGTH.has(l.e)) return n ? `${LABEL[l.e]}, ${n} yards` : LABEL[l.e]; return n === 0.5 ? `Half a ${LABEL[l.e].toLowerCase()}` : n > 1 ? `${LABEL[l.e]} × ${n}` : LABEL[l.e];
}
