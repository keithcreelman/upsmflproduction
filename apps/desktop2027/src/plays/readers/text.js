// One play's official description, with where it started, into scoring events as MFL's rules name them. It knows nothing about who sent the play: any provider whose
// plays carry the league's own play description can use it, and so can a page, a phone, a server or a study outside this app. Nothing here scores anything (scoring.js)
// or shows anything. What it can't read goes in `odd` and is left out, never guessed.
// Checked December 30, 2026, against MFL's final scores: 15,929 of 16,089 player-weeks of 2025 exactly right, a season it had never read, and all 611 quarterback weeks within
// a point; 14,009 of 14,231 in 2026, Weeks 1 to 15, which were used to correct it. How it reads the wording as it first appears during a game hasn't been measured.
// Any change here starts that check again.
const CODES = { ARZ: "ARI", BLT: "BAL", CLV: "CLE", HST: "HOU", LA: "LAR", WAS: "WSH", JAC: "JAX" };
const N = "(?<![A-Za-z])((?:[A-Z][A-Za-z'’]{0,3}\\.\\s?)+(?:(?:St|Van|De|Von|La|Le|Mc|Ya)\\.?[ -]?)?[A-Z][A-Za-z'’.-]*(?: (?:Jr|Sr|II|III|IV)\\.?)?)";
const YD = "(?:for (-?\\d+) yards?|for (no gain))";
const key = (s) => s.toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, "").replace(/[^a-z]/g, "");
const names = (s) => (s || "").split(/[;,]| and /).map((x) => x.trim()).filter(Boolean);
/** who(name, play, event) -> player id. play: {text, type, offCode, start: {team, down, distance, yte}, end, parts: [{type, id}], teamOf(id)}   yte: yards to the goal the offense attacks. -> {evs: [[player id, event, amount]], odd, reversed, void} */
export function read(play, who) {
  const evs = [], odd = []; let text = " " + play.text.replace(/\s+/g, " ").trim().replace(/\b(ARZ|BLT|CLV|HST|LA|WAS|WSH|JAC)(?= -?\d|-[A-Z]\.)/g, (c) => CODES[c] || c);
  const e = (nm, ev, v = 1, id) => { const p = id || (nm && who(nm, play, ev)); if (p) evs.push([p, ev, v]); else if (nm) odd.push(nm); };
  const off = play.start?.team, out = (x) => ({ evs, odd, note: x, void: /No Play|wiped/.test(x || "") });
  const rv = text.lastIndexOf("REVERSED."); let reversed = false;
  if (rv >= 0) { reversed = true; const rest = text.slice(rv + 9).trim(); if (/\d+ yards?|no gain|incomplete|INTERCEPTED|sacked|TOUCHDOWN/.test(rest)) text = " " + rest; else if (play.type === "Pass Incompletion") text = " " + text.trim().replace(/ pass (short|deep) (left|right|middle)/, (_, depth, side) => " pass incomplete " + depth + " " + side).replace(/ to [A-Z]{2,3} -?\d+ for .*$/, "."); }
  text = text.replace(/\*\* Injury Update: .*?[a-z]{2,}\.(?= |$)/g, "").replace(/\(Virtual Measurement\)\.?/g, "").replace(/^.*reported in as eligible\. /, " ").replace(/ Direct snap to [^ ]+(?: [A-Z][^ ]*)?\. /, " ").replace(/Penalty on [^.]*?declined\./gi, "").replace(/ (?:[A-Z][\w.'’]*(?: [A-Z][\w.'’]*)* challenged|The Replay (?:Official|Assistant) (?:reviewed|challenged)|The replay) .*?(?:Upheld\.|CONFIRMED\.)/g, "").replace(/The ruling on the field [^.]*\./gi, "").replace(/\(Timeout #\d[^)]*\)/g, "").replace(/ [A-Z][^.]*?reported in as eligible\./g, "");
  if (/No Play/.test(text)) return { ...out("No Play"), void: true };
  // a runner past the line who then throws keeps his run; the pass never counted
  if (/Illegal Forward Pass/.test(text)) { const f = text.match(new RegExp("^(.*?" + N + " [^.]*? for (?:-?\\d+ yards?|no gain)(?: \\([^)]*\\))?\\.) " + N + " pass ")); if (f && f[2] === f[3]) text = f[1]; }
  // a dropped snap the same player picks up and runs with is a run from the line of scrimmage
  { const own = play.offCode, sp = "(?:([A-Z]{2,3}) (-?\\d+)|50)", f = text.match(new RegExp("(?:" + N + " FUMBLES \\(Aborted\\) at [^,]*, and recovers at " + sp + "|" + N + " Aborted\\. [^,]*? FUMBLES[^,]*, recovered by [A-Z]{2,3}-" + N + " at " + sp + ")\\. " + N + " (pushed ob at|ran ob at|to) " + sp + " " + YD)), yte = play.start?.yte;
    if (f && own && yte != null && !/ pass | sacked |TOUCHDOWN/.test(text) && f[8] === (f[1] || f[5]) && (text.match(/ FUMBLES/g) || []).length === 1) { const end = f[11] == null ? 50 : f[10] === own ? +f[11] : 100 - +f[11], g = end - (100 - yte); if (g > 0) text = " " + f[8] + " " + f[9] + " " + (f[11] == null ? "50" : f[10] + " " + f[11]) + " for " + g + " yards" + text.slice(f.index + f[0].length); } }   // short of the line it is no yards at all, which is how it already reads
  // extra point or two-point try that follows a touchdown
  let m, tdText = text; const xp = text.match(new RegExp(N + " extra point is (GOOD|No Good|Blocked|Aborted)"));
  if (xp) { e(xp[1], /good$/i.test(xp[2]) && !/no good/i.test(xp[2]) ? "EP" : "EM"); if (/blocked/i.test(xp[2])) { const b = text.match(new RegExp("extra point is Blocked \\(" + N + "\\)")); if (b) e(b[1], "BLE"); } tdText = text.slice(0, xp.index); }
  const tw = text.indexOf("TWO-POINT CONVERSION ATTEMPT");
  if (tw >= 0) { const s = text.slice(tw), good = /ATTEMPT SUCCEEDS/.test(s); tdText = text.slice(0, tw);
    if (good) { if ((m = s.match(new RegExp(N + " pass to " + N + " is complete")))) { e(m[1], "P2"); e(m[2], "C2"); } else if ((m = s.match(new RegExp(N + " (?:rushes|scrambles)")))) e(m[1], "R2"); } }
  const d2 = text.match(new RegExp("DEFENSIVE TWO-POINT ATTEMPT\\. " + N + " .*?ATTEMPT SUCCEEDS")); if (d2) e(d2[1], "D2");
  { const a = tdText.match(new RegExp(" FUMBLES(?: \\([^)]*\\))?,? (?:touched at [^,]*, )?(?:recovered by [A-Z]{2,3}-" + N + "|and recovers) at (?:[A-Z]{2,3} -?\\d+|50)\\. (?=" + N + " (?:pass |sacked ))")); if (a) tdText = " " + tdText.slice(a.index + a[0].length); }
  text = tdText; const td = /TOUCHDOWN/.test(text) && !/TOUCHDOWN NULLIFIED/i.test(text), y = (a, b) => (b ? 0 : +a);
  const fum = text.search(/ FUMBLES/), back = (g, sack, side) => {   // a fumble recovered behind where it was lost: the yards count to the recovery
    const f = fum >= 0 && text.slice(fum).match(/(RECOVERED by|recovered by|and recovers|ball out of bounds).*? at (?:([A-Z]{2,3}) (-?\d+)|50)/); if (!f) return g;
    const b = text.slice(0, fum).match(/(?:to|at) (?:([A-Z]{2,3}) (-?\d+)|50) (?:for (-?\d+) yards?|for no gain)/); if (!b) return g;
    const off = side || play.offCode, abs = (t2, n) => (n == null ? 50 : t2 === off ? +n : 100 - +n); if (!off) return g; const x1 = abs(b[1], b[2]), x2 = abs(f[2], f[3]), tch = text.slice(fum).match(/^ FUMBLES[^,]*, touched at (?:([A-Z]{2,3}) (-?\d+)|50)/), x3 = tch ? abs(tch[1], tch[2]) : x2;
    if (f[1] === "and recovers") { const mv = text.slice(fum).match(new RegExp("and recovers at (?:[A-Z]{2,3} -?\\d+|50)\\. " + N + " (?:(?:pushed|ran) ob at |to )(?:[A-Z]{2,3} -?\\d+|50) " + YD)); return g + x2 - x1 + (mv ? y(mv[2], mv[3]) : 0); }
    if (sack && f[1] === "ball out of bounds" && x2 > x1) return g;   // out of bounds ahead of the spot comes back to it
    if (sack && !tch) { const mv = text.slice(fum).match(new RegExp("recovered by [A-Z]{2,3}-" + N + " at (?:[A-Z]{2,3} -?\\d+|50)\\. " + N + " (?:(?:pushed|ran) ob at |to )(?:[A-Z]{2,3} -?\\d+|50) " + YD)); if (mv) return Math.min(0, g + x2 - x1 + y(mv[3], mv[4])); }
    if (sack || g < 0) return Math.min(0, g + x3 - x1); return g + Math.min(0, x3 - x1); }, body = fum >= 0 ? text.slice(0, fum) : text;
  const pen = (g, end, team) => { const q = (rv >= 0 ? play.text.slice(play.text.lastIndexOf("REVERSED.")) : play.text).replace(/\b(ARZ|BLT|CLV|HST|LA|WAS|WSH|JAC)(?= -?\d|-[A-Z]\.|,)/g, (c) => CODES[c] || c).match(/PENALTY on ([A-Z]{2,3})[-,][^.]*?(?:\.[^.]*?)?, \d+ yards?, enforced at (?:([A-Z]{2,3}) (-?\d+)|50)/);
    if (!q || !team || q[1] !== team || !end) return g; const ab = (t2, n) => (n == null ? 50 : t2 === team ? +n : 100 - +n), z = end.match(/^([A-Z]{2,3}) (-?\d+)$/), cut = ab(z?.[1], z?.[2]) - ab(q[2], q[3]); return cut > 0 ? g - cut : g; };
  const wiped = /TOUCHDOWN NULLIFIED/i.test(text), GOAL = "ZZZ 0"; const endOf = (seg) => wiped ? GOAL : (seg.match(/(?:to|at) ([A-Z]{2,3} -?\d+|50) (?:for -?\d+ yards?|for no gain)/) || [])[1];
  const firstDown = (g) => { const s = play.start, x = play.end; if (td && !/INTERCEPTED/.test(text) && own6) return true; if (!s || !s.down || / RECOVERED by/.test(text)) return false; if (g < s.distance) {   // a teammate who picks the ball up far enough on makes it a first down
      const z = fum >= 0 ? text.slice(fum) : "", by = z.match(/recovered by ([A-Z]{2,3})-/); if (!by || by[1] !== play.offCode || s.yte == null) return false; const spot = [...z.matchAll(/ (?:at|to) (?:([A-Z]{2,3}) (-?\d+)|50)(?=[ .])/g)].at(-1), at = spot[2] == null ? 50 : spot[1] === play.offCode ? +spot[2] : 100 - +spot[2];
      return at - (100 - s.yte) >= s.distance && x?.team === s.team && x.down === 1; } if (x && x.team === s.team && x.down && x.down !== 1) return false; return true; };
  const tacklers = (seg, loss) => { const p = seg.match(/\(([^()]*)\)(?!.*\([^()]*\))/); if (!p || /Shotgun|No Huddle|:\d\d|Kick formation|Punt formation|Field Goal|Run formation|Pass formation/i.test(p[1])) return;
    if (p[1].includes(";")) for (const [i, n] of names(p[1]).entries()) { e(n, "AS"); if (loss && i < 2) loss2.push(n); } else names(p[1]).forEach((n, i) => { e(n, i ? "AS" : "TK"); if (loss && !i) e(n, "TKL"); }); };
  const loss2 = [], onAfter = fum >= 0 && new RegExp("(?:recovered by [A-Z]{2,3}-" + N + "|and recovers) at (?:[A-Z]{2,3} -?\\d+|50)\\. " + N + " (?:(?:pushed|ran) ob at |to )(?:[A-Z]{2,3} -?\\d+|50) " + YD + "(?: (\\([^()]*\\)))?").exec(text.slice(fum)); let raw = 0;
  const brk = /\[[^\]]+\]/.test(text), hits = () => { for (const h of text.matchAll(/\[([^\]]+)\]/g)) for (const n of names(h[1])) e(n, "QH"); };
  const ret = (seg, ev) => { let g = 0, last = 0; for (const r of seg.matchAll(new RegExp("(?:^|[.] )\\s*" + N + "(?: \\([^)]*\\))?,? (?:pushed ob at|ran ob at|to) (?:[A-Z]{2,3} -?\\d+|50|end zone) " + YD, "g"))) { const tm = play.teamOf?.(who(r[1], play)), gg = pen(back(y(r[2], r[3]), 0, tm), endOf(r[0]), tm); g += gg; last = r[1]; e(r[1], ev, gg); } for (const [n, v] of lat(seg)) { e(n, ev, v); last = n; } if (last) holder = last; if (!last) { const t2 = seg.match(new RegExp("(?:^|[.] )\\s*" + N + " for (-?\\d+) yards?, TOUCHDOWN")); if (t2) { last = t2[1]; g = pen(+t2[2], wiped ? GOAL : null, play.teamOf?.(who(t2[1], play))); e(last, ev, g); } } holder ??= last || undefined; return [g, last]; };
  let holder; const own6 = td && (fum < 0 || (/^ FUMBLES[^A-Z]*(?:\([^)]*\)[^A-Z]*)?(?:touched at (?:[A-Z]{2,3} -?\d+|50), )?and recovers at [^.]*\. (?:TOUCHDOWN|.*? for -?\d+ yards?, TOUCHDOWN)/.test(text.slice(fum))));   // the same player finished it
  const lat = (seg) => [...seg.matchAll(new RegExp("Lateral to " + N + " (?:(?:pushed|ran) ob at (?:[A-Z]{2,3} -?\\d+|50) |to (?:[A-Z]{2,3} -?\\d+|50|end zone) )?" + YD, "g"))].map((x) => [x[1], y(x[2], x[3])]);
  const block = (ev) => { if (!td) return; const b = text.match(new RegExp("RECOVERED by [A-Z]{2,3}-" + N + "(?:.*?\\. " + N + "[^.]*? for -?\\d+ yards?, TOUCHDOWN)?")); if (b) e(b[2] || b[1], ev); };
  if ((m = text.match(new RegExp(N + " kicks (-?\\d+) yards? from")))) { const seg = body.slice(m.index + m[0].length), [g, r] = ret(seg.replace(/^ [A-Z]{2,3} \d+ to [^.]*\.?/, "."), "KY"); if (r) { tacklers(seg); if (td && fum < 0) e(r, "KO", g); } }
  else if ((m = text.match(new RegExp(N + " punt(?:s|ed)? (-?\\d+) yards? to (end zone|[A-Z]{2,3} -?\\d+|50)")))) {
    const seg = body.slice(m.index + m[0].length), [g, r] = ret(seg, "UY"); const sp = seg.match(/(?:impetus ends|MUFFS catch, touched|MUFFS catch, (?:RECOVERED|recovered) by [A-Z]{2,3}-[^,]*?|MUFFS catch, and recovers) at ([A-Z]{2,3}) (-?\d+)/), at0 = m[3].match(/([A-Z]{2,3}) (-?\d+)/); e(m[1], "PUNT", +m[2] + (sp && at0 ? (sp[1] === at0[1] ? (/impetus/.test(sp[0]) ? +at0[2] - +sp[2] : Math.max(0, +at0[2] - +sp[2])) : 0) : 0)); const muff = seg.match(new RegExp(N + " MUFFS catch,.*?(?:recovered by [A-Z]{2,3}-" + N + "|and recovers|RECOVERED by [A-Z]{2,3}-" + N + ") at ([A-Z]{2,3}) (-?\\d+)"));
    const at = muff ? [0, muff[4], muff[5]] : at0, tb = /Touchback|end zone/.test(m[3] + seg.slice(0, 60)), k = who(m[1], play);   // the spot named in the text: the feed's own yard line is sometimes the wrong end
    if (!tb && at && k && !td && at[1] !== play.teamOf?.(k)) { const spot = +at[2] + g; if (spot < 20 && spot > 0) e(m[1], "PI"); }
    if (muff && muff[3]) { e(muff[3], "FC"); e(muff[1], "FL"); }
    if (r) { if (/\([^()]*\)/.test(seg)) tacklers(seg); if (td && fum < 0) e(r, "PR", g); }
  }
  else if ((m = text.match(new RegExp(N + " punt is BLOCKED by " + N, "i")))) { e(m[1], "HBP"); e(m[2], "BLP"); block("#BP"); }
  else if ((m = text.match(new RegExp(N + " (\\d+) yard field goal is (GOOD|No Good|BLOCKED)")))) { e(m[1], m[3] === "GOOD" ? "FG" : "MG", +m[2]); if (/blocked/i.test(m[3])) { const b = text.match(new RegExp("BLOCKED \\(" + N + "\\)", "i")); if (b) e(b[1], "BLF"); block("#BF"); } }
  else if ((m = text.match(new RegExp(N + " sacked (?:ob )?(?:at (?:[A-Z]{2,3} -?\\d+|50)|in End Zone) " + YD + "( \\(sack split by ([^)]*)\\))?")))) {
    holder = m[1]; { const own = play.start?.yte != null ? 100 - play.start.yte : 100; e(m[1], "TSY", Math.min(own, Math.abs(back(y(m[2], m[3]), 1)))); }   // a sack never costs more than the distance to his own goal line
    hits();
    if (m[4]) for (const n of names(m[5])) { e(n, "SK", .5); if (!brk && !/sacked ob/.test(text)) e(n, "QH"); e(n, "AS"); }
    else { const p = body.slice(m.index).match(/\(([^()]*)\)/); if (p) { const q = names(p[1]); if (q[0]) { e(q[0], "SK"); e(q[0], "TK"); raw = y(m[2], m[3]); if (raw < 0 && back(raw, 1) < 0 && !onAfter) e(q[0], "TKL"); if (!evs.some((v) => v[1] === "QH" && v[0] === who(q[0], play)) && fum < 0 && !/sacked ob/.test(text)) e(q[0], "QH"); } } }
    if (/SAFETY/.test(text)) { const s = text.match(/SAFETY \(([^)]*)\)/); if (s) e(names(s[1])[0], "SF"); }
  }
  else if ((m = text.match(new RegExp(N + " (?:spiked|pass incomplete|pass .*?INTERCEPTED|pass )")))) {
    const qb = m[1]; hits(); let r; holder = undefined;
    if ((r = text.match(new RegExp("INTERCEPTED by " + N)))) { e(qb, "IN"); e(r[1], "IC"); holder = r[1]; const after = text.slice(r.index + r[0].length), pd = after.match(/^ (?:\[[^\]]*\] )?\(([^()]*)\)/); if (pd) names(pd[1]).forEach((n) => e(n, "PD")); e(r[1], "PD");
      const seg = body.slice(r.index), t2 = seg.match(new RegExp(N + "[^.]*? for (-?\\d+) yards, TOUCHDOWN")); if (td && fum < 0) { e(r[1], "IR", t2 ? +t2[2] : 0); e(qb, "#IT"); } else { const z = seg.replace(/ at (?:[A-Z]{2,3} -?\d+|50)\s*(?:\([^)]*\))?/, ""); if (/ for (?:-?\d+ yards?|no gain) \([^)]*\)/.test(z)) { const c = z.match(/ for (?:-?\d+ yards?|no gain) (\([^)]*\))/); tacklers(c[1]); } } }
    else if (/ pass incomplete/.test(text)) { const d = text.slice(m.index).replace(/\[[^\]]*\]/g, "").match(/\(([^()]*)\)/); if (d) names(d[1]).forEach((n) => e(n, "PD")); }
    else if ((r = text.match(new RegExp(N + " pass (?:short |deep )?(?:left |right |middle )?to " + N + "(?: (?:pushed|ran) ob at (?:[A-Z]{2,3} -?\\d+|50)| to (?:[A-Z]{2,3} -?\\d+|50|end zone)| at (?:[A-Z]{2,3} -?\\d+|50))? " + YD)))) {
      const g = pen(back(y(r[3], r[4])), endOf(body.slice(r.index)), play.offCode); e(qb, "PY", g); e(r[2], "CC"); e(r[2], "CY", g); const L = lat(body.slice(r.index)), all = L.reduce((a, x) => a + x[1], g); L.forEach(([n, v]) => e(n, "CY", v)); if (all !== g) e(qb, "PY", all - g); raw = L.length ? all : y(r[3], r[4]);
      if (firstDown(all)) { e(qb, "FD"); if (fum < 0 || !play.start?.distance || raw >= play.start.distance || own6) e(r[2], "FD"); } holder = L.length ? L.at(-1)[0] : r[2]; if (own6) { e(qb, "PS", all); e(holder, "RC", all); } else tacklers(body.slice(r.index).replace(/\[[^\]]*\]/g, ""), raw < 0 && g < 0 && !onAfter); }
  }
  else if ((m = body.match(new RegExp(N + " (?:kneels|(?:scrambles |up the middle|left |right |FUMBLES).*?) ?(?:(?:pushed |ran )ob at |to |at )?(?:[A-Z]{2,3} -?\\d+|50)? ?" + YD)))) {
    const g = pen(back(y(m[2], m[3])), endOf(body.slice(m.index)), play.offCode); e(m[1], "RY", g); holder = m[1]; raw = y(m[2], m[3]); if (firstDown(g)) e(m[1], "FD"); if (own6) e(m[1], "RS", g); else if (!/kneels/.test(m[0])) tacklers(body.slice(m.index), raw < 0 && g < 0 && !onAfter);
  } else if ((m = body.match(new RegExp(N + " (?:(?:pushed|ran) ob at |to )(?:[A-Z]{2,3} -?\\d+|50) " + YD))) && off && !/ kicks | punts | pass /.test(body)) {
    const g = back(y(m[2], m[3])); e(m[1], "RY", g); holder = m[1]; raw = y(m[2], m[3]); if (firstDown(g)) e(m[1], "FD"); if (own6) e(m[1], "RS", g); else tacklers(body.slice(m.index), raw < 0 && g < 0 && !onAfter);
  } else if (/[A-Z]\.[A-Z]/.test(text) && !/^ ?(PENALTY|Timeout)/i.test(text)) odd.push("play type");
  if (fum >= 0) { const bits = text.slice(fum).split(/(?= FUMBLES)/), named = play.parts?.find((p) => p.type === "fumbler" && p.id)?.id; let before = text.slice(0, fum).match(new RegExp(N + "$")), own = holder ? who(holder, play) : named || (before && who(before[1], play));
    bits.forEach((s, i) => { const f = i ? own : named || own, ff = s.match(/^ FUMBLES \(([^)]*)\)/), by = s.match(new RegExp("Fumble Forced by " + N)); if (by) e(by[1], "FF"); else if (ff && ff[1] !== "Aborted") e(names(ff[1])[0], "FF");
      const op = s.match(new RegExp("(RECOVERED|recovered) by [A-Z]{2,3}-" + N)); if (!op) return; const lost = op[1] === "RECOVERED", rest = s.slice(op.index + op[0].length); if (lost) { e(op[2], "FC"); if (f) evs.push([f, "FL", 1]); }
      if (td && /TOUCHDOWN/.test(s)) { const z = rest.match(new RegExp(N + "[^.]*? for (-?\\d+) yards?, TOUCHDOWN")); if (lost) { e(z ? z[1] : op[2], "DR", z ? +z[2] : 0); if (f && !i) evs.push([f, "#FT", 1]); } else e(z ? z[1] : op[2], "FR", z ? Math.max(0, +z[2]) : 0); }
      if (lost) { const tk = rest.match(/ for (?:-?\d+ yards?|no gain) (\([^)]*\))/); if (tk) tacklers(tk[1]); } own = who(op[2], play); });
    if (onAfter && onAfter.at(-1)) { const b0 = body.match(/(?:to|at) (?:([A-Z]{2,3}) (-?\d+)|50) (?:for (-?\d+) yards?|for no gain)/), z = onAfter[0].match(/(?:ob at|to) (?:([A-Z]{2,3}) (-?\d+)|50) /), ab = (t2, n) => (n == null ? 50 : t2 === play.offCode ? +n : 100 - +n), los = play.start?.yte ? 100 - play.start.yte : b0 ? ab(b0[1], b0[2]) - raw : null; if (!/kicks|punts|INTERCEPTED/.test(body)) tacklers(onAfter.at(-1), z && los != null && ab(z[1], z[2]) < los); else tacklers(onAfter.at(-1)); }
  }
  if (loss2.length) loss2.forEach((n) => odd.push("shared loss " + n));
  return { evs, odd, reversed, void: false };
}
export { key };
