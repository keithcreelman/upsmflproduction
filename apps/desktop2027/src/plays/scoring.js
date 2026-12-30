// UPS points for one play at a time, from the league's own MFL scoring rules. One engine for every page that shows what a play was worth: Prime Time, the player
// scoring breakdown and punter studies. It never replaces MFL's score: MFL is the record, and ledger.js compares the two.
// Checked on games it had not seen (Dec 30, 2026): 15,955 of 16,085 player-weeks of 2025 matched MFL exactly from the official play file.
const text = (v) => (v && typeof v === 'object' ? String(v.$t) : String(v));
/** MFL's rules export → [{pos, ev, lo, hi, pts, th}]. */
export function loadRules(body) {
  const out = [];
  for (const b of body.rules.positionRules) for (const r of [].concat(b.rule)) {
    const m = /^(-?[\d.]+)-(-?[\d.]+)$/.exec(text(r.range)); if (!m) continue;
    out.push({ pos: b.positions.split('|'), ev: text(r.event), lo: Number(m[1]), hi: Number(m[2]), pts: text(r.points), th: r.thresholdPoints ? Number(text(r.thresholdPoints)) : 0 });
  }
  return out;
}
/** What one rule gives for one amount: "*0.1" times it, "1/25" for every so many, or a flat number. */
const one = (r, v) => {
  if (v < r.lo || v > r.hi) return 0;
  if (r.pts[0] === '*') return v * Number(r.pts.slice(1));
  const per = /^(-?[\d.]+)\/([\d.]+)$/.exec(r.pts);
  return per ? r.th + (v / Number(per[2])) * Number(per[1]) : Number(r.pts);
};
/** Scored once for each play that has one, by its length, and not on a running total. */
/** A running count by event: an event that hasn't happened yet is a count of none. */
export const count = (o, k) => (k in o ? o[k] : 0);
const EACH = new Set(['PS', 'RS', 'RC', 'FG', 'MG', 'PR', 'KO', 'DR', 'FR', 'IR', 'MF']);
export const total = () => ({ n: {}, each: [], punt: [0, 0] });
export function add(T, ev, v) {
  if (EACH.has(ev)) T.each.push([ev, v]); else if (ev === 'PUNT') { T.punt[0]++; T.punt[1] += v; } else T.n[ev] = count(T.n, ev) + v;
}
const copy = (T) => ({ n: { ...T.n }, each: T.each.slice(), punt: T.punt.slice() });
/** Points by event for one player's running totals. MFL rounds every line to a tenth, a half going up, before it adds them. */
export function lines(rules, pos, T) {
  const out = {}, put = (e, p) => { const q = Math.floor(p * 10 + 0.5 + 1e-7) / 10; if (q) out[e] = count(out, e) + q; };
  for (const r of rules) if (r.pos.includes(pos)) {
    if (EACH.has(r.ev)) { for (const [e, v] of T.each) if (e === r.ev) put(e, one(r, v)); }
    else if (r.ev === 'ANY') { if (T.punt[0]) put('ANY', one(r, Math.floor((T.punt[1] / T.punt[0]) * 100) / 100)); }
    else if (T.n[r.ev]) put(r.ev, one(r, T.n[r.ev]));
  }
  return out;
}
export const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
export const tenth = (x) => { const y = Math.round((x + Math.sign(x) * 1e-9) * 10) / 10; return y === 0 ? 0 : y; };
/** What one play added → {T, after, points, lines: [{e, q, p} | {e, bonus, tot, p}]}. The lines after it less the lines before it, so a bonus reached on this play is a line of its own. */
export function credit(rules, pos, T, events) {
  const a = lines(rules, pos, T), N = copy(T), q = {}, out = []; for (const [e, v] of events) { add(N, e, v); q[e] = count(q, e) + v; }
  const b = lines(rules, pos, N), plain = (e) => { const r = EACH.has(e) ? null : rules.find((x) => x.ev === e && x.pos.includes(pos) && (x.pts[0] === '*' || x.pts.includes('/'))); return r ? one({ ...r, lo: -1e9, hi: 1e9, th: 0 }, count(q, e)) : null; };
  for (const e of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = count(b, e) - count(a, e), usual = plain(e); if (Math.abs(d) < 1e-9 && !q[e]) continue;
    // a tenth of rounding is part of the line; anything more is a bonus the running total reached
    if (usual !== null && Math.abs(d - usual) > 0.95) { if (Math.abs(usual) > 1e-9) out.push({ e, q: q[e], p: tenth(usual) }); out.push({ e, bonus: true, tot: N.n[e], p: tenth(d - tenth(usual)) }); }
    else if (Math.abs(d) > 1e-9) out.push({ e, q: q[e] ?? null, p: tenth(d) });
  }
  return { T: N, lines: out, points: tenth(sum(b) - sum(a)), after: tenth(sum(b)) };
}
