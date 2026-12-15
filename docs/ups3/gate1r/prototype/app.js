/* UPS 3.0 replacement Gate 1 prototype. Local state only: nothing is sent anywhere.
   Data: window.UPS from data.js (test league 25625 copy + labeled SAMPLE points). */
{
const D = window.UPS, ME = D.meta.me, CAP = D.meta.cap, LIVEW = 14, LASTW = 13;
const F = Object.fromEntries(D.fr.map(f => [f.id, f]));
const TEAM = Object.fromEntries(D.teams.map(t => [t.id, t]));
const OWN = {}, REC = {};
D.teams.forEach(t => t.ros.forEach(r => { OWN[r.id] = t.id; REC[r.id] = r; }));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GRP = { DE: 'DL', DT: 'DL', CB: 'DB', S: 'DB' };
const PL = id => { const p = D.players[id]; return p ? { id, name: p[0], pos: p[1], g: GRP[p[1]] || p[1], nfl: p[2] } : null; };
const money = n => (n < 0 ? '−' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const k$ = n => (n < 0 ? '−' : '') + '$' + (Math.abs(n) >= 1000 ? (Math.round(Math.abs(n) / 100) / 10).toString().replace(/\.0$/, '') + 'K' : Math.abs(n));
const f1 = v => v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1);
const f2 = v => v == null ? '—' : (Math.round(v * 100) / 100).toFixed(2);
const short = n => { const p = n.split(' '); return p.length > 1 ? p[0][0] + '. ' + p.slice(1).join(' ') : n; };
const fp = (id, w) => gstate(id, w) === 'pre' ? '<span class="mu">—</span>' : f2(ptsAt(id, w));
const hue = id => (parseInt(id, 10) * 47 + 200) % 360;
const logo = (fid, sz = 42) => `<span class="logo" style="width:${sz}px;height:${sz}px;font-size:${Math.round(sz / 3.4)}px;background:hsl(${hue(fid)} 55% 36%)">${esc(F[fid].abbr.slice(0, 3))}</span>`;

/* ---------- week model: weeks 1-13 final, week 14 live (sample clock) ---------- */
const KICKS = [['Thu 8:15 PM', 'final'], ['Sun 1:00 PM', 'live'], ['Sun 1:00 PM', 'live'], ['Sun 1:00 PM', 'live'], ['Sun 1:00 PM', 'live'], ['Sun 4:25 PM', 'pre'], ['Sun 4:05 PM', 'pre'], ['Sun 8:20 PM', 'pre'], ['Mon 8:15 PM', 'pre']];
const kickOf = nfl => KICKS[[...nfl].reduce((a, c) => a + c.charCodeAt(0), 0) % KICKS.length];
const gstate = (pid, w) => {
  const p = PL(pid); if (!p) return 'pre';
  if (D.bye[p.nfl] === w) return 'bye';
  if (w < LIVEW) return 'final';
  return kickOf(p.nfl)[1];
};
const ptsAt = (pid, w) => {
  const v = (D.pts[pid] || [])[w - 1];
  if (v == null) return null;
  const st = gstate(pid, w);
  if (st === 'final') return v;
  if (st === 'live') return Math.round(v * 0.82 * 20) / 20;
  return 0;
};
const projAt = (pid, w) => {
  const st = gstate(pid, w), pj = D.proj[pid] || 0;
  if (st === 'bye') return 0;
  if (w < LIVEW || st === 'final') return ptsAt(pid, w);
  if (st === 'live') return ptsAt(pid, w) + pj * 0.2;
  return pj;
};
const gsLabel = (pid, w) => {
  const st = gstate(pid, w), p = PL(pid);
  if (st === 'bye') return '<span class="gs fn">Bye</span>';
  if (st === 'final') return `<span class="gs fn">Final</span>`;
  if (st === 'live') return '<span class="gs lv">4th qtr</span>';
  return `<span class="gs">${esc(kickOf(p.nfl)[0])}</span>`;
};
const locked = (pid, w) => w < LIVEW || ['final', 'live'].includes(gstate(pid, w));
const avgBefore = (pid, w) => { const a = (D.pts[pid] || []).slice(0, w - 1).map(x => x || 0); return a.length ? a.reduce((s, x) => s + x, 0) / Math.max(1, w - 1) : (D.proj[pid] || 0); };
const startable = r => r.st === 'ROSTER' && !['O', 'IR'].includes(D.inj[r.id]);
function lineupFor(fid, w) {
  if (fid === ME && w === LIVEW && S.lu) return S.lu;
  const pool = TEAM[fid].ros.filter(startable).map(r => r.id);
  const val = id => w ? ((D.pts[id] || [])[w - 1] == null ? -1 : avgBefore(id, w)) : D.proj[id];
  pool.sort((a, b) => val(b) - val(a));
  const used = new Set();
  return D.slots.map(s => { const el = D.slotElig[s]; const pick = pool.find(id => !used.has(id) && el.includes(PL(id).pos)); if (pick) used.add(pick); return pick || null; });
}
const LU = {};
const lu = (fid, w) => (fid === ME && w === LIVEW) ? lineupFor(fid, w) : (LU[fid + ':' + w] ||= lineupFor(fid, w));
const score = (fid, w) => lu(fid, w).reduce((s, id) => s + (id ? (ptsAt(id, w) || 0) : 0), 0);
const projScore = (fid, w) => lu(fid, w).reduce((s, id) => s + (id ? (projAt(id, w) || 0) : 0), 0);
const progress = (fid, w) => { const c = { final: 0, live: 0, pre: 0, bye: 0 }; lu(fid, w).forEach(id => id && c[gstate(id, w)]++); return c; };
const oppsOf = (fid, w) => (D.games[w] || []).filter(g => g.includes(fid)).map(g => g[0] === fid ? g[1] : g[0]);

/* standings through the last final week */
function standings(thru = LASTW) {
  const R = Object.fromEntries(D.fr.map(f => [f.id, { id: f.id, w: 0, l: 0, t: 0, dw: 0, dl: 0, aw: 0, al: 0, pf: 0, pa: 0, res: [] }]));
  for (let w = 1; w <= thru; w++) {
    const sc = Object.fromEntries(D.fr.map(f => [f.id, score(f.id, w)]));
    (D.games[w] || []).forEach(([a, b]) => {
      [[a, b], [b, a]].forEach(([x, y]) => {
        const r = R[x], res = sc[x] > sc[y] ? 'W' : sc[x] < sc[y] ? 'L' : 'T';
        r[res === 'W' ? 'w' : res === 'L' ? 'l' : 't']++; r.pa += sc[y]; r.res.push(res);
        if (F[x].div === F[y].div && res !== 'T') r[res === 'W' ? 'dw' : 'dl']++;
      });
    });
    D.fr.forEach(f => { R[f.id].pf += sc[f.id]; D.fr.forEach(g => { if (g.id !== f.id) R[f.id][sc[f.id] > sc[g.id] ? 'aw' : 'al']++; }); });
  }
  const rows = Object.values(R).map(r => ({ ...r, pct: (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t), dpct: r.dw / Math.max(1, r.dw + r.dl), ap: r.aw / Math.max(1, r.aw + r.al) }));
  rows.sort((a, b) => b.pct - a.pct || b.dpct - a.dpct || b.pf - a.pf);
  const divs = [...new Set(D.fr.map(f => f.div))];
  const winners = divs.map(d => rows.find(r => F[r.id].div === d).id);
  const wc = rows.filter(r => !winners.includes(r.id)).sort((a, b) => b.ap - a.ap).slice(0, 2).map(r => r.id);
  rows.forEach(r => { r.tag = winners.includes(r.id) ? 'DIV' : wc.includes(r.id) ? 'WC' : ''; r.streak = streak(r.res); });
  rows.forEach((r, i) => r.rank = i + 1);
  return rows;
}
const streak = res => { if (!res.length) return '—'; const last = res[res.length - 1]; let n = 0; for (let i = res.length - 1; i >= 0 && res[i] === last; i--) n++; return last + n; };
let STAND = null; const ST = () => (STAND ||= standings());

/* cap model (current season): active full, IR half, taxi zero; salary adjustments are not in the fixture */
function capOf(fid, ros) {
  ros = ros || TEAM[fid].ros;
  const used = ros.reduce((s, r) => s + (r.st === 'ROSTER' ? r.sal : r.st === 'INJURED_RESERVE' ? r.sal / 2 : 0), 0);
  const c = { ROSTER: 0, TAXI_SQUAD: 0, INJURED_RESERVE: 0 }; ros.forEach(r => c[r.st]++);
  return { used, space: CAP - used, act: c.ROSTER, taxi: c.TAXI_SQUAD, ir: c.INJURED_RESERVE };
}
const yearsCommit = (fid, ros) => { ros = ros || TEAM[fid].ros; const out = {}; [2026, 2027, 2028, 2029].forEach((y, i) => { out[y] = ros.reduce((s, r) => s + (r.fut[i] != null ? (r.st === 'TAXI_SQUAD' && i === 0 ? 0 : r.st === 'INJURED_RESERVE' && i === 0 ? r.fut[i] / 2 : r.fut[i]) : 0), 0); }); return out; };

/* ---------- state ---------- */
const ROUTES = ['home', 'team', 'matchup', 'market', 'trades', 'league', 'history'];
const S = {
  route: ROUTES.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home',
  view: 'auto', team: ME, tv: 'lineup', mw: LIVEW, mt: ME, mo: 0, pid: null, dtab: 'contract', ctx: [],
  lu: null, mv: null, pos: 'All', avail: 'avail', nfl: 'All', sort: { k: 'ppg', d: -1 }, q: '', gq: '', mtab: 'players',
  bid: null, bids: [{ g: 1, add: null, amt: 0, drop: null }].filter(() => false), tw: '0012', give: new Set(), get: new Set(), tstep: 0,
  lt: 'standings', txf: 'All', toast: null, sheet: null, showBench: false
};
S.lu = lineupFor(ME, LIVEW).slice();
try { const v = localStorage.getItem('ups3-view'); if (['auto', 'desk', 'phone'].includes(v)) S.view = v; } catch (e) {}
const mode = () => S.view === 'auto' ? (innerWidth < 768 ? 'phone' : 'desk') : S.view;
let LIST = [];

/* ---------- shared bits ---------- */
const pill = p => `<span class="pill p-${p.g}">${esc(p.pos === 'DE' || p.pos === 'DT' ? 'DL' : p.pos === 'CB' || p.pos === 'S' ? 'DB' : p.pos)}</span>`;
const injChip = id => D.inj[id] ? `<span class="chip c-${D.inj[id]}">${D.inj[id]}</span>` : '';
const typeChip = r => r ? `<span class="ct">${esc(r.type || '—')}</span>` : '';
function pcell(id, { meta = true, own = false } = {}) {
  const p = PL(id); if (!p) return '<span class="mu">Empty</span>';
  LIST.push(id);
  const o = OWN[id];
  return `<div class="pc">${pill(p)}<div style="min-width:0"><button class="nm" data-a="p:${id}">${esc(p.name)}</button>${meta ? `<div class="meta">${esc(p.nfl)}${own ? ' · ' + (o ? esc(F[o].name) : 'Free agent') : ''}</div>` : ''}</div>${injChip(id)}</div>`;
}
const SAMPLE_NOTE = `<span class="sample" title="${esc(D.meta.sample)}">Sample points</span>`;
const seasonStats = id => { const a = (D.pts[id] || []).slice(0, LASTW); const g = a.filter(x => x != null); const tot = g.reduce((s, x) => s + x, 0); const l4 = a.slice(-4).filter(x => x != null); return { g: g.length, tot, ppg: g.length ? tot / g.length : 0, l4: l4.length ? l4.reduce((s, x) => s + x, 0) / l4.length : 0, hi: g.length ? Math.max(...g) : 0 }; };
const POSRANK = (() => { const by = {}; Object.keys(D.players).forEach(id => { const p = PL(id); (by[p.g] ||= []).push([seasonStats(id).tot, id]); }); const out = {}; Object.entries(by).forEach(([g, a]) => a.sort((x, y) => y[0] - x[0]).forEach(([, id], i) => out[id] = g + ' ' + (i + 1))); return out; })();
const statusText = id => {
  const o = OWN[id];
  if (o) return { t: F[o].name, cls: o === ME ? 'b' : '' };
  return locked(id, LIVEW) ? { t: 'Locked · game started', cls: 'mu' } : { t: 'Free agent · open until kickoff', cls: 'ok' };
};
function toast(msg) { S.toast = msg; render(); clearTimeout(toast.t); toast.t = setTimeout(() => { S.toast = null; render(); }, 3200); }
const NOSEND = 'Prototype only: nothing is sent to MFL or the Worker.';

/* ---------- queue (rule-based, from canon + fixture) ---------- */
function queue() {
  const c = capOf(ME), q = [];
  const lu0 = lu(ME, LIVEW);
  const empty = lu0.filter(x => !x).length;
  const out = lu0.filter(id => id && ['Q', 'D'].includes(D.inj[id]) && !locked(id, LIVEW));
  const pre = lu0.filter(id => id && gstate(id, LIVEW) === 'pre').length;
  if (empty) q.push(['cr', `${empty} empty starting slot${empty > 1 ? 's' : ''}`, 'Every slot must be filled before its kickoff.', 'team']);
  out.forEach(id => q.push(['wn', `${PL(id).name} is ${D.inj[id] === 'Q' ? 'questionable' : 'doubtful'}`, `Starts at ${kickOf(PL(id).nfl)[0]} · swap before kickoff`, 'team']));
  q.push(['', `${pre} starters not locked yet`, 'Each player locks at his own kickoff (Sun 4:05 PM next).', 'team']);
  q.push(['', 'Free agency is first come until each kickoff', '$1,000 · 1 year · WW contract. Next blind bid run Thu 9:00 AM ET.', 'market']);
  if (c.act >= D.meta.rosterMax) q.push(['wn', `Active roster full · ${c.act} of ${D.meta.rosterMax}`, 'Any add needs a drop, a taxi move or an IR move.', 'team']);
  return q;
}

/* ---------- activity ---------- */
function actRows(list, { phone = false } = {}) {
  const d = ts => new Date(ts * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const nm = id => { const p = PL(id); return p ? `${pill(p)}<button class="nm lnk" style="color:var(--tx);font-weight:600" data-a="p:${id}">${esc(p.name)}</button>` : ''; };
  return list.map(e => {
    let ty = '', body = '';
    if (e.type === 'TRADE') { ty = 'Trade'; body = `<div class="ln b">${esc(F[e.f].name)} ⇄ ${esc(F[e.f2].name)}</div>${e.g1.map(id => `<div class="ln"><span class="minus">→</span>${nm(id)}<span class="mu xs">to ${esc(F[e.f2].name)}</span></div>`).join('')}${e.g2.map(id => `<div class="ln"><span class="plus">←</span>${nm(id)}<span class="mu xs">to ${esc(F[e.f].name)}</span></div>`).join('')}`; }
    else if (e.type === 'BBID_WAIVER') { ty = 'Blind bid won'; body = `${e.add.map(id => `<div class="ln"><span class="plus">+</span>${nm(id)}<span class="mu xs">${money(e.bid)} · WW</span></div>`).join('')}${e.drop.map(id => `<div class="ln"><span class="minus">−</span>${nm(id)}<span class="mu xs">dropped</span></div>`).join('')}`; }
    else if (e.type === 'TAXI') { ty = 'Taxi'; body = `${e.up.map(id => `<div class="ln"><span class="plus">↑</span>${nm(id)}<span class="mu xs">called up</span></div>`).join('')}${e.down.map(id => `<div class="ln"><span class="minus">↓</span>${nm(id)}<span class="mu xs">to taxi</span></div>`).join('')}`; }
    else if (e.type === 'IR') { ty = 'Injured reserve'; body = `${e.on.map(id => `<div class="ln"><span class="minus">↓</span>${nm(id)}<span class="mu xs">to IR (half salary)</span></div>`).join('')}${e.off.map(id => `<div class="ln"><span class="plus">↑</span>${nm(id)}<span class="mu xs">activated</span></div>`).join('')}`; }
    else { ty = 'Free agent'; body = `${e.add.map(id => `<div class="ln"><span class="plus">+</span>${nm(id)}</div>`).join('')}${e.drop.map(id => `<div class="ln"><span class="minus">−</span>${nm(id)}</div>`).join('')}`; }
    const mine = e.f === ME || e.f2 === ME;
    return `<div class="act${mine ? ' mine' : ''}"><div><div class="ty">${ty}</div><div class="when">${d(e.ts)}</div></div><div>${body}</div><div class="xs mu">${e.type === 'TRADE' ? '' : esc(F[e.f]?.name || '')}</div></div>`;
  }).join('');
}

/* =====================================================================
   DESKTOP
   ===================================================================== */
const NAV = [['home', 'Home'], ['team', 'Team'], ['matchup', 'Matchup'], ['market', 'Market'], ['trades', 'Trades'], ['league', 'League'], ['history', 'History']];
function dTop() {
  const res = S.gq.length > 1 ? Object.keys(D.players).filter(id => D.players[id][0].toLowerCase().includes(S.gq.toLowerCase())).slice(0, 8) : [];
  return `<header class="top"><div class="in">
    <a class="brand" href="#home" data-a="nav:home"><b>UPS</b><span>Salary Cap Dynasty · 2026</span></a>
    <div class="wk"><span>Week 14</span><span class="live">Live · Sun 3:40 PM ET</span></div>
    <div class="srch"><input id="gq" placeholder="Search players, teams" value="${esc(S.gq)}" autocomplete="off" aria-label="Search players">
      ${res.length ? `<div class="sres">${res.map(id => { const p = PL(id); return `<button data-a="p:${id}">${pill(p)}<span class="b">${esc(p.name)}</span><span class="mu sm">${esc(p.nfl)} · ${OWN[id] ? esc(F[OWN[id]].name) : 'Free agent'}</span></button>`; }).join('')}</div>` : ''}</div>
    <label class="me-sw"><span style="color:var(--navm)">Signed in as</span><select disabled aria-label="Your team"><option>${esc(F[ME].name)}</option></select></label>
  </div></header>
  <nav class="pnav" aria-label="Primary"><div class="in">
    ${NAV.map(([r, l]) => `<button data-a="nav:${r}" ${S.route === r ? 'aria-current="page"' : ''}>${l}</button>`).join('')}
    <span class="sp"></span>
    <button class="aux" data-a="toast:Rules open the league rulebook (canon) in Gate 2.">Rules</button>
    <button class="aux" data-a="toast:Commissioner tools appear here only for the commissioner.">Commish</button>
    ${vmode()}
  </div></nav>`;
}
const vmode = () => `<div class="vmode" role="group" aria-label="Preview as">Preview ${[['auto', 'Auto'], ['desk', 'Desktop'], ['phone', 'Phone']].map(([v, l]) => `<button data-a="vm:${v}" aria-pressed="${S.view === v}">${l}</button>`).join('')}</div>`;

function strip(w) {
  const rows = D.fr.map(f => ({ id: f.id, s: score(f.id, w), p: projScore(f.id, w) })).sort((a, b) => b.s - a.s);
  return `<div class="strip" role="list"><div class="lab"><span>Week ${w}</span><span>${w === LIVEW ? 'All-play live' : 'All-play final'}</span></div>
  ${rows.map((r, i) => `<button role="listitem" class="${r.id === ME ? 'mine' : ''}" data-a="mteam:${r.id}"><div class="r1"><span class="trunc">${i + 1}. ${esc(F[r.id].name)}</span></div><div class="r1"><b>${f2(r.s)}</b><span class="mu xs">${w === LIVEW ? 'proj ' + f1(r.p) : ''}</span></div><div class="r2"><span>${oppsOf(r.id, w).length} games</span><span>${11 - i}-${i} AP</span></div></button>`).join('')}</div>`;
}

function dHome() {
  const w = LIVEW, my = score(ME, w), opps = oppsOf(ME, w), st = ST(), me = st.find(r => r.id === ME), pr = progress(ME, w);
  const rank = D.fr.map(f => score(f.id, w)).filter(s => s > my).length + 1;
  const divs = [...new Set(D.fr.map(f => f.div))];
  return `<div class="phd"><h1>Week 14 · Sunday</h1><span class="sub">Final regular-season week · playoffs start Week 15</span>${SAMPLE_NOTE}</div>
  ${strip(w)}
  <div class="grid g-home">
   <div class="grid">
    <section class="panel"><div class="ph"><h2>Your week · ${esc(F[ME].name)}</h2><div class="r"><button class="lnk" data-a="nav:matchup">Open matchup ›</button></div></div>
     <div class="pb" style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:18px;align-items:center">
      <div><div class="big">${f2(my)}</div><div class="sm mu">proj ${f1(projScore(ME, w))} · ${rank}${['st', 'nd', 'rd'][rank - 1] || 'th'} of 12 this week</div>
       <div class="prog"><span><b>${pr.final}</b> final</span><span><b>${pr.live}</b> playing</span><span><b>${pr.pre}</b> yet to play</span></div></div>
      <table class="t"><thead><tr><th>Opponent</th><th class="num">Them</th><th class="num">Margin</th><th class="num">Proj margin</th><th>Status</th></tr></thead><tbody>
       ${opps.map((o, i) => { const s = score(o, w), m = my - s, pm = projScore(ME, w) - projScore(o, w); return `<tr><td><button class="nm b" data-a="mopp:${i}">${esc(F[o].name)}</button> <span class="mu xs">${esc(F[o].div)}</span></td><td class="num">${f2(s)}</td><td class="num ${m >= 0 ? 'ok' : 'cr'} b">${m >= 0 ? '+' : ''}${f2(m)}</td><td class="num">${pm >= 0 ? '+' : ''}${f1(pm)}</td><td>${m >= 0 ? 'Leading' : 'Trailing'}</td></tr>`; }).join('')}
      </tbody></table></div></section>
    <section class="panel"><div class="ph"><h2>League scoreboard · Week 14</h2><div class="r"><span class="xs mu">Each team plays ${opps.length} games this week</span></div></div>
     <div class="tw"><table class="t"><thead><tr><th>Home</th><th class="num">Score</th><th class="num">Score</th><th>Away</th><th class="num">Playing / yet to play</th></tr></thead><tbody>
      ${(D.games[w] || []).map(([a, b]) => { const sa = score(a, w), sb = score(b, w), pa = progress(a, w), pb = progress(b, w); return `<tr class="${a === ME || b === ME ? 'mine' : ''}"><td><button class="nm ${sa >= sb ? 'b' : ''}" data-a="mteam:${a}">${esc(F[a].name)}</button></td><td class="num ${sa >= sb ? 'b' : 'mu'}">${f2(sa)}</td><td class="num ${sb > sa ? 'b' : 'mu'}">${f2(sb)}</td><td><button class="nm ${sb > sa ? 'b' : ''}" data-a="mteam:${b}">${esc(F[b].name)}</button></td><td class="num mu xs">${pa.live}/${pa.pre} · ${pb.live}/${pb.pre}</td></tr>`; }).join('')}
     </tbody></table></div></section>
    <section class="panel"><div class="ph"><h2>Recent activity</h2><div class="r"><button class="lnk" data-a="lt:transactions">All transactions ›</button></div></div>${actRows(D.tx.slice(0, 8))}</section>
   </div>
   <div class="grid" style="align-content:start">
    <section class="panel"><div class="ph"><h2>Needs attention</h2></div>${queue().map(([c, t, d, go]) => `<div class="q"><span class="dot ${c}"></span><div><div class="tt">${esc(t)}</div><div class="dd">${esc(d)}</div></div><button class="go lnk" data-a="nav:${go}">Open</button></div>`).join('')}</section>
    <section class="panel"><div class="ph"><h2>Standings</h2><div class="r"><button class="lnk" data-a="lt:standings">Full ›</button></div></div>
     <table class="t"><tbody>${divs.map(d => `<tr class="grp"><td colspan="4">${esc(d)}</td></tr>` + st.filter(r => F[r.id].div === d).map(r => `<tr class="${r.id === ME ? 'mine' : ''}"><td style="width:34px">${r.tag ? `<span class="ct">${r.tag}</span>` : ''}</td><td><button class="nm" data-a="team:${r.id}">${esc(F[r.id].name)}</button></td><td class="num">${r.w}-${r.l}</td><td class="num mu">${(r.ap * 100).toFixed(1)}%</td></tr>`).join('')).join('')}</tbody></table>
     <div class="pb xs mu">W-L is head-to-head through Week 13. % is all-play.</div></section>
    <section class="panel"><div class="ph"><h2>Your team</h2><div class="r"><button class="lnk" data-a="nav:team">Team ›</button></div></div><div class="pb">${ledger(ME)}</div>
     <div class="pb xs mu" style="padding-top:0">${me.w}-${me.l} head-to-head · ${(me.ap * 100).toFixed(1)}% all-play · ${me.tag ? (me.tag === 'DIV' ? 'leads its division' : 'holds a wild card') : 'outside the playoff line'}</div></section>
   </div>
  </div>`;
}

function ledger(fid, compact) {
  const c = capOf(fid), pct = Math.min(100, c.used / CAP * 100);
  return `<div class="ledger"><div><span class="mu">Cap space </span><b class="${c.space < 0 ? 'cr' : ''}">${money(c.space)}</b><span class="meter${pct > 95 ? ' full' : ''}"><i style="width:${pct}%"></i></span></div>
  <div><span class="mu">Used </span>${money(c.used)} <span class="mu">of ${k$(CAP)}</span></div>
  <div><span class="mu">Active </span><b>${c.act}</b><span class="mu">/${D.meta.rosterMax}</span></div>
  <div><span class="mu">Taxi </span><b>${c.taxi}</b><span class="mu">/${D.meta.taxiMax}</span></div>
  <div><span class="mu">IR </span><b>${c.ir}</b><span class="mu">/${D.meta.irMax}</span></div>
  ${compact ? '' : `<div><span class="mu">2027 committed </span>${money(yearsCommit(fid)[2027])}</div>`}</div>`;
}

function teamHead(fid) {
  const r = ST().find(x => x.id === fid);
  return `<div class="thd">${logo(fid)}<div><h1>${esc(F[fid].name)}</h1><div class="rec">${esc(F[fid].div)} · ${r.w}-${r.l} H2H · ${(r.ap * 100).toFixed(1)}% all-play · ${r.rank}${['st', 'nd', 'rd'][r.rank - 1] || 'th'} overall${r.tag ? ' · ' + (r.tag === 'DIV' ? 'division leader' : 'wild card') : ''}</div></div>
   <label class="fld" style="margin-left:18px">Viewing<select data-c="team">${D.fr.map(f => `<option value="${f.id}" ${f.id === fid ? 'selected' : ''}>${esc(f.name)}${f.id === ME ? ' (you)' : ''}</option>`).join('')}</select></label>
   <div class="acts"><button class="btn" data-a="nav:market">Add player</button><button class="btn" data-a="trade:${fid === ME ? '' : fid}">${fid === ME ? 'Start a trade' : 'Propose trade'}</button></div></div>`;
}

const TVIEWS = [['lineup', 'Lineup'], ['season', 'Season'], ['contracts', 'Contracts'], ['cap', 'Cap plan'], ['picks', 'Draft picks']];
function dTeam() {
  const fid = S.team, w = LIVEW;
  return `${teamHead(fid)}
  <section class="panel"><div class="bar">${ledger(fid)}</div>
   <div class="bar"><div class="seg" role="group" aria-label="View">${TVIEWS.map(([v, l]) => `<button data-a="tv:${v}" aria-pressed="${S.tv === v}">${l}</button>`).join('')}</div>
   ${S.tv === 'lineup' ? `<span class="stepper"><button disabled aria-label="Previous week">‹</button><span>Week 14 · live</span><button disabled aria-label="Next week">›</button></span>${SAMPLE_NOTE}` : ''}
   ${S.tv === 'lineup' && fid === ME ? `<span class="xs mu" style="margin-left:auto">${S.mv ? (moveOptions() === 0 ? '<b class="wn">No unlocked player can make that swap.</b> Cancel to choose another.' : '<b>Choose where to move him</b> · green buttons are legal · Esc cancels') : 'Move swaps a starter and a bench player. Players lock at their own kickoff.'}</span>` : ''}</div>
   ${S.tv === 'lineup' ? tLineup(fid, w) : S.tv === 'season' ? tSeason(fid) : S.tv === 'contracts' ? tContracts(fid) : S.tv === 'cap' ? tCap(fid) : tPicks(fid)}
  </section>`;
}

function moveOptions() {
  const L = lu(ME, LIVEW), sel = S.mv; if (!sel) return 0;
  if (sel.kind === 'bench') return L.filter((id, i) => !(id && locked(id, LIVEW)) && canHere(sel.pid, i)).length;
  const inL = new Set(L); return TEAM[ME].ros.filter(r => r.st === 'ROSTER' && !inL.has(r.id) && !locked(r.id, LIVEW) && canHere(r.id, sel.i) && !['O', 'IR'].includes(D.inj[r.id])).length;
}
function canHere(id, slotIdx) { const s = D.slots[slotIdx]; return D.slotElig[s].includes(PL(id).pos); }
function tLineup(fid, w) {
  const L = lu(fid, w), mine = fid === ME, sel = S.mv;
  const starters = L.map((id, i) => {
    const lk = id && locked(id, w), r = id ? REC[id] : null;
    let act = '';
    if (mine) {
      if (sel && sel.kind === 'bench') act = (!lk && canHere(sel.pid, i)) ? `<button class="btn sm here" data-a="here:${i}">Here</button>` : '';
      else if (sel && sel.kind === 'slot' && sel.i === i) act = `<button class="btn sm" data-a="mvx">Cancel</button>`;
      else act = lk ? '<span class="lock">Locked</span>' : `<button class="btn sm" data-a="mv:${i}">Move</button>`;
    }
    return `<tr class="${sel && sel.kind === 'slot' && sel.i === i ? 'sel' : ''}"><td class="slot">${D.slots[i]}</td><td>${id ? pcell(id) : '<span class="cr b">Empty slot</span>'}</td>${mine ? `<td>${act}</td>` : ''}
     <td class="gl">${id ? gsLabel(id, w) : ''}</td><td class="num">${id ? f1(projAt(id, w)) : ''}</td><td class="num b">${id ? fp(id, w) : ''}</td>
     <td class="num gl">${id ? f1(seasonStats(id).ppg) : ''}</td><td class="num mu">${id ? esc(POSRANK[id]) : ''}</td><td class="num gl">${r ? k$(r.sal) : ''}</td><td class="num">${r ? r.yrs : ''}</td><td>${r ? typeChip(r) : ''}</td></tr>`;
  }).join('');
  const inL = new Set(L), bench = TEAM[fid].ros.filter(r => r.st === 'ROSTER' && !inL.has(r.id)), taxi = TEAM[fid].ros.filter(r => r.st === 'TAXI_SQUAD'), ir = TEAM[fid].ros.filter(r => r.st === 'INJURED_RESERVE');
  const brow = (r, kind) => {
    const id = r.id, lk = locked(id, w); let act = '';
    if (mine && kind === 'bench') {
      if (sel && sel.kind === 'slot') act = (!lk && canHere(id, sel.i) && !['O', 'IR'].includes(D.inj[id])) ? `<button class="btn sm here" data-a="hereb:${id}">Here</button>` : '';
      else if (sel && sel.kind === 'bench' && sel.pid === id) act = `<button class="btn sm" data-a="mvx">Cancel</button>`;
      else act = lk ? '<span class="lock">Locked</span>' : `<button class="btn sm" data-a="mvb:${id}">Move</button>`;
    }
    return `<tr class="${sel && sel.kind === 'bench' && sel.pid === id ? 'sel' : ''}"><td class="slot">${kind === 'bench' ? 'BN' : kind === 'taxi' ? 'TX' : 'IR'}</td><td>${pcell(id)}</td>${mine ? `<td>${act}</td>` : ''}<td class="gl">${gsLabel(id, w)}</td><td class="num">${f1(projAt(id, w))}</td><td class="num">${fp(id, w)}</td><td class="num gl">${f1(seasonStats(id).ppg)}</td><td class="num mu">${esc(POSRANK[id])}</td><td class="num gl">${kind === 'ir' ? `${k$(r.sal / 2)} <span class="mu xs">(½)</span>` : kind === 'taxi' ? `<span class="mu">$0</span>` : k$(r.sal)}</td><td class="num">${r.yrs}</td><td>${typeChip(r)}</td></tr>`;
  };
  const cols = mine ? 11 : 10;
  return `<div class="tw"><table class="t"><thead><tr class="gh"><th colspan="${mine ? 3 : 2}"></th><th colspan="3" class="gl">Week 14</th><th colspan="2" class="gl">Season</th><th colspan="3" class="gl">Contract</th></tr>
   <tr><th>Slot</th><th>Player</th>${mine ? '<th>Action</th>' : ''}<th class="gl">Game</th><th class="num">Proj</th><th class="num">Pts</th><th class="num gl">PPG</th><th class="num">Pos rank</th><th class="num gl">Salary</th><th class="num">Yrs</th><th>Type</th></tr></thead>
   <tbody><tr class="grp"><td colspan="${cols}">Starters · 18</td></tr>${starters}
   <tr class="tot"><td></td><td>Starters total</td>${mine ? '<td></td>' : ''}<td class="gl"></td><td class="num">${f1(projScore(fid, w))}</td><td class="num">${f2(score(fid, w))}</td><td class="gl" colspan="5"></td></tr>
   <tr class="grp"><td colspan="${cols}">Bench · ${bench.length}</td></tr>${bench.map(r => brow(r, 'bench')).join('')}
   <tr class="grp"><td colspan="${cols}">Taxi squad · ${taxi.length} of ${D.meta.taxiMax} · no cap charge</td></tr>${taxi.map(r => brow(r, 'taxi')).join('') || `<tr><td colspan="${cols}" class="mu sm">No taxi players.</td></tr>`}
   <tr class="grp"><td colspan="${cols}">Injured reserve · ${ir.length} of ${D.meta.irMax} · half salary counts</td></tr>${ir.map(r => brow(r, 'ir')).join('') || `<tr><td colspan="${cols}" class="mu sm">No one on IR.</td></tr>`}
   </tbody></table></div>`;
}

function tSeason(fid) {
  const ros = TEAM[fid].ros.slice().sort((a, b) => seasonStats(b.id).tot - seasonStats(a.id).tot);
  return `<div class="bar">${SAMPLE_NOTE}<span class="xs mu">Weeks 1-13. xFP and Over Expectations show "Not available" until their method is approved.</span></div>
  <div class="tw"><table class="t"><thead><tr><th>Player</th><th>Status</th><th class="num">G</th><th class="num">Pts</th><th class="num">PPG</th><th class="num">xFP PPG</th><th class="num">Over exp.</th><th class="num">Last 4</th><th class="num">Best</th><th class="num">Pos rank</th><th>Weekly (1-13)</th></tr></thead><tbody>
  ${ros.map(r => { const s = seasonStats(r.id); const a = (D.pts[r.id] || []).slice(0, LASTW); const mx = Math.max(1, ...a.map(x => x || 0)); return `<tr><td>${pcell(r.id)}</td><td class="xs mu">${r.st === 'ROSTER' ? 'Active' : r.st === 'TAXI_SQUAD' ? 'Taxi' : 'IR'}</td><td class="num">${s.g}</td><td class="num b">${f1(s.tot)}</td><td class="num">${f1(s.ppg)}</td><td class="num na">N/A</td><td class="num na">N/A</td><td class="num">${f1(s.l4)}</td><td class="num">${f1(s.hi)}</td><td class="num mu">${esc(POSRANK[r.id])}</td><td><span style="display:inline-flex;gap:2px;align-items:flex-end;height:18px">${a.map(x => `<i title="${x == null ? 'bye' : f1(x)}" style="display:block;width:5px;height:${x == null ? 2 : Math.max(2, Math.round((x || 0) / mx * 18))}px;background:${x == null ? 'var(--line)' : 'var(--ac)'}"></i>`).join('')}</span></td></tr>`; }).join('')}
  </tbody></table></div>`;
}

function tContracts(fid) {
  const ros = TEAM[fid].ros.slice().sort((a, b) => a.yrs - b.yrs || b.sal - a.sal);
  const groups = {}; ros.forEach(r => (groups[2025 + r.yrs] ||= []).push(r));
  return `<div class="bar"><span class="xs mu">Contracts as stored on MFL for the test league copy. "Years" counts the current season. Cut cost is computed by the Worker in Gate 2 (not in this prototype).</span></div>
  <div class="tw"><table class="t"><thead><tr class="gh"><th colspan="4"></th><th colspan="4" class="gl">Salary by season</th><th colspan="3" class="gl">Terms</th></tr>
  <tr><th>Player</th><th>Type</th><th>Status</th><th class="num">Yrs</th><th class="num gl">2026</th><th class="num">2027</th><th class="num">2028</th><th class="num">2029</th><th class="num gl">TCV</th><th class="num">AAV</th><th>Notes</th></tr></thead><tbody>
  ${Object.keys(groups).sort().map(y => { const g = groups[y]; return `<tr class="grp"><td colspan="11">Expires after ${y} · ${g.length} players · ${k$(g.reduce((s, r) => s + r.sal, 0))} this season</td></tr>` + g.map(r => `<tr><td>${pcell(r.id)}</td><td>${typeChip(r)}</td><td class="xs mu">${r.st === 'ROSTER' ? 'Active' : r.st === 'TAXI_SQUAD' ? 'Taxi · $0 cap' : 'IR · ½ cap'}</td><td class="num">${r.yrs}</td>${[0, 1, 2, 3].map(i => `<td class="num${i === 0 ? ' gl b' : ''}">${r.fut[i] != null ? k$(r.fut[i]) : '<span class="mu">—</span>'}</td>`).join('')}<td class="num gl">${r.tcv ? k$(r.tcv) : '—'}</td><td class="num">${esc(r.aav || '—')}</td><td class="xs mu trunc" style="max-width:220px">${esc([r.ext ? 'Ext: ' + r.ext : '', ...(r.notes || [])].filter(Boolean).join(' · '))}${r.sx ? ' <span class="sample">sample row</span>' : ''}</td></tr>`).join(''); }).join('')}
  </tbody></table></div>`;
}

function tCap(fid) {
  const yc = yearsCommit(fid), yrs = [2026, 2027, 2028, 2029];
  const cnt = y => TEAM[fid].ros.filter(r => r.fut[y - 2026] != null).length;
  const byG = {}; TEAM[fid].ros.forEach(r => { const g = PL(r.id).g; const k = ['DL', 'LB', 'DB'].includes(g) ? 'IDP' : ['PK', 'PN'].includes(g) ? 'K/P' : g; byG[k] ||= [0, 0, 0, 0]; r.fut.forEach((v, i) => { if (i < 4) byG[k][i] += v; }); });
  const col = { QB: 'var(--qb)', RB: 'var(--rb)', WR: 'var(--wr)', TE: 'var(--te)', IDP: 'var(--idp)', 'K/P': 'var(--sp)' };
  return `<div class="grid g-2" style="padding:12px">
   <div><h3 style="margin:0 0 8px;font-size:14px">Committed salary by season</h3>
    <div class="bars">${yrs.map((y, i) => `<div class="row"><b>${y}</b><div class="trk">${Object.entries(byG).map(([g, a]) => `<i title="${g} ${k$(a[i])}" style="width:${a[i] / CAP * 100}%;background:${col[g]}"></i>`).join('')}</div><span class="num">${k$(yc[y])} · ${cnt(y)} pl</span></div>`).join('')}</div>
    <div class="chips" style="margin-top:8px">${Object.keys(byG).map(g => `<span class="xs" style="display:inline-flex;gap:5px;align-items:center"><i style="width:10px;height:10px;border-radius:2px;background:${col[g]};display:inline-block"></i>${g}</span>`).join('')}</div>
    <p class="xs mu">The cap ceiling is $300K a season. 2026 counts IR at half and taxi at $0. Later seasons show contracted salary only: no drop penalties, adjustments or rookie picks.</p></div>
   <div><h3 style="margin:0 0 8px;font-size:14px">Room by season</h3>
    <table class="imp"><thead><tr><th>Season</th><th>Committed</th><th>Room under $300K</th><th>Players</th></tr></thead><tbody>${yrs.map(y => `<tr><td class="b">${y}</td><td>${money(yc[y])}</td><td class="${CAP - yc[y] < 0 ? 'cr' : 'ok'} b">${money(CAP - yc[y])}</td><td>${cnt(y)}</td></tr>`).join('')}</tbody></table>
    <h3 style="margin:14px 0 8px;font-size:14px">By position group</h3>
    <table class="imp"><thead><tr><th>Group</th>${yrs.map(y => `<th>${y}</th>`).join('')}</tr></thead><tbody>${Object.entries(byG).map(([g, a]) => `<tr><td class="b">${g}</td>${a.map(v => `<td>${v ? k$(v) : '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}
function tPicks(fid) {
  const pk = D.picks[fid] || [];
  return `<div class="pb"><table class="imp" style="max-width:520px"><thead><tr><th>Season</th><th>Round</th><th>Originally</th></tr></thead><tbody>${pk.map(([y, r, o]) => `<tr><td>${y}</td><td>Round ${r}</td><td>${o === fid ? 'Own' : esc(F[o]?.name || o)}</td></tr>`).join('') || '<tr><td colspan="3" class="mu">No future picks.</td></tr>'}</tbody></table>
  <p class="xs mu">From the test league's future draft picks. Slots are set only by actual draft results, never by standings.</p></div>`;
}

/* matchup */
function dMatchup() {
  const w = S.mw, fid = S.mt, opps = oppsOf(fid, w), oi = Math.min(S.mo, opps.length - 1), o = opps[oi];
  return `<div class="phd"><h1>Matchup</h1><span class="sub">${esc(F[fid].name)} · Week ${w}${w === LIVEW ? ' · live' : ' · final'}</span>
   <span class="stepper" style="margin-left:auto"><button data-a="mw:${w - 1}" ${w <= 1 ? 'disabled' : ''} aria-label="Previous week">‹</button><span>Week ${w}</span><button data-a="mw:${w + 1}" ${w >= LIVEW ? 'disabled' : ''} aria-label="Next week">›</button></span>
   <label class="fld">Team<select data-c="mt">${D.fr.map(f => `<option value="${f.id}" ${f.id === fid ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>${SAMPLE_NOTE}</div>
  ${strip(w)}
  <section class="panel">
   <div class="otabs" role="group" aria-label="Opponents this week">${opps.map((x, i) => { const m = score(fid, w) - score(x, w); return `<button data-a="mopp:${i}" aria-pressed="${i === oi}"><div class="o1">Game ${i + 1} of ${opps.length}</div><div class="o2">vs ${esc(F[x].name)}</div><div class="xs ${m >= 0 ? 'ok' : 'cr'} b">${w === LIVEW ? (m >= 0 ? 'Leading by ' : 'Trailing by ') : (m >= 0 ? 'Won by ' : 'Lost by ')}${f2(Math.abs(m))}</div></button>`; }).join('')}
    <div class="xs mu" style="align-self:center;margin-left:auto;max-width:300px">UPS plays ${opps.length} head-to-head games this week: one score counts against each opponent, and against all 11 other teams for all-play.</div></div>
   ${o ? matchHead(fid, o, w) + spine(fid, o, w) : '<div class="pb mu">No game this week.</div>'}
  </section>`;
}
function matchHead(a, b, w) {
  const sa = score(a, w), sb = score(b, w), pa = progress(a, w), pb = progress(b, w);
  const side = (id, s, p, pr, r) => `<div class="side${r ? ' r' : ''}">${logo(id, 46)}<div><div class="b" style="font-size:16px">${esc(F[id].name)}</div><div class="xs mu">${esc(F[id].div)}</div><div class="prog"${r ? ' style="justify-content:flex-end"' : ''}><span><b>${pr.final}</b> final</span><span><b>${pr.live}</b> playing</span><span><b>${pr.pre}</b> to play</span></div></div><div style="text-align:${r ? 'left' : 'right'};margin-${r ? 'right' : 'left'}:auto"><div class="sc ${s < (r ? sa : sb) ? 'lo' : ''}">${f2(s)}</div><div class="pj">proj ${f1(p)}</div></div></div>`;
  return `<div class="mhd">${side(a, sa, projScore(a, w), pa, false)}<div class="vs">${w === LIVEW ? 'LIVE' : 'FINAL'}</div>${side(b, sb, projScore(b, w), pb, true)}</div>`;
}
function spine(a, b, w) {
  const A = lu(a, w), B = lu(b, w);
  const cell = (id, r) => id ? `<td class="${r ? 'rr' : ''}">${pcell(id)}</td><td class="xs${r ? '' : ' num'}">${gsLabel(id, w)}</td><td class="num mu">${f1(projAt(id, w))}</td>` : `<td class="mu">Empty</td><td></td><td></td>`;
  const rows = D.slots.map((s, i) => { const pa = A[i] ? ptsAt(A[i], w) || 0 : 0, pb = B[i] ? ptsAt(B[i], w) || 0 : 0; return `<tr>${cell(A[i], false)}<td class="num pts ${pa > pb ? 'win' : ''}">${A[i] ? fp(A[i], w) : ''}</td><td class="pos">${s}</td><td class="pts ${pb > pa ? 'win' : ''}">${B[i] ? fp(B[i], w) : ''}</td><td class="num mu">${B[i] ? f1(projAt(B[i], w)) : ''}</td><td class="xs">${B[i] ? gsLabel(B[i], w) : ''}</td><td class="rr">${B[i] ? pcell(B[i]) : '<span class="mu">Empty</span>'}</td></tr>`; }).join('');
  return `<div class="tw"><table class="t spine"><thead><tr><th>${esc(F[a].name)}</th><th class="num">Game</th><th class="num">Proj</th><th class="num">Pts</th><th style="text-align:center">Slot</th><th>Pts</th><th class="num">Proj</th><th>Game</th><th style="text-align:right">${esc(F[b].name)}</th></tr></thead><tbody>${rows}
  <tr class="tot"><td>Total</td><td></td><td class="num">${f1(projScore(a, w))}</td><td class="num">${f2(score(a, w))}</td><td class="pos">—</td><td>${f2(score(b, w))}</td><td class="num">${f1(projScore(b, w))}</td><td></td><td></td></tr></tbody></table></div>
  <div class="pb xs mu">Projections are sample values. No win probability is shown: UPS has no approved model for one.</div>`;
}

/* market */
function marketList() {
  let ids = S.avail === 'avail' ? D.fa.slice() : S.avail === 'mine' ? TEAM[ME].ros.map(r => r.id) : Object.keys(D.players);
  if (S.pos !== 'All') ids = ids.filter(id => S.pos === 'IDP' ? ['DL', 'LB', 'DB'].includes(PL(id).g) : PL(id).g === S.pos);
  if (S.nfl !== 'All') ids = ids.filter(id => PL(id).nfl === S.nfl);
  if (S.q) ids = ids.filter(id => PL(id).name.toLowerCase().includes(S.q.toLowerCase()));
  const key = { ppg: id => seasonStats(id).ppg, pts: id => seasonStats(id).tot, l4: id => seasonStats(id).l4, proj: id => D.proj[id] || 0, sal: id => REC[id]?.sal || 0, name: id => PL(id).name }[S.sort.k];
  ids.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * S.sort.d; });
  return ids;
}
const POSF = ['All', 'QB', 'RB', 'WR', 'TE', 'PK', 'PN', 'DL', 'LB', 'DB', 'IDP'];
function dMarket() {
  const ids = marketList(), shown = ids.slice(0, 80);
  const th = (k, l) => `<th class="num" ${S.sort.k === k ? `aria-sort="${S.sort.d < 0 ? 'descending' : 'ascending'}"` : ''}><button data-a="sort:${k}">${l}</button></th>`;
  const nfls = [...new Set(Object.values(D.players).map(p => p[2]))].sort();
  return `<div class="phd"><h1>Market</h1><span class="sub">Free agency is first come until each player's kickoff · next blind bid run Thu 9:00 AM ET</span>${SAMPLE_NOTE}</div>
  <div class="tabs" style="margin-bottom:10px">${[['players', 'Players'], ['bids', `Bids · ${S.bids.length}`], ['watch', 'Watch list']].map(([t, l]) => `<button data-a="mtab:${t}" aria-selected="${S.mtab === t}">${l}</button>`).join('')}</div>
  ${S.mtab === 'bids' ? bidsView() : S.mtab === 'watch' ? '<div class="panel pb mu">Your watch list is empty. Star a player from his profile.</div>' : `
  <div class="grid" style="grid-template-columns:minmax(0,1fr) ${S.bid ? '360px' : '0px'}">
  <section class="panel"><div class="bar" style="align-items:flex-end">
    <label class="fld" style="min-width:220px">Search<input data-c="q" value="${esc(S.q)}" placeholder="Player name"></label>
    <div class="fld">Position<div class="chips">${POSF.map(p => `<button data-a="pos:${p}" aria-pressed="${S.pos === p}">${p}</button>`).join('')}</div></div>
    <label class="fld">Show<select data-c="avail"><option value="avail" ${S.avail === 'avail' ? 'selected' : ''}>Available</option><option value="all" ${S.avail === 'all' ? 'selected' : ''}>All players</option><option value="mine" ${S.avail === 'mine' ? 'selected' : ''}>My team</option></select></label>
    <label class="fld">NFL team<select data-c="nfl"><option>All</option>${nfls.map(n => `<option ${S.nfl === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <span class="xs mu" style="margin-left:auto">${ids.length} players${ids.length > 80 ? ' · showing 80' : ''}</span></div>
   <div class="tw"><table class="t"><thead><tr><th></th><th ${S.sort.k === 'name' ? `aria-sort="${S.sort.d < 0 ? 'descending' : 'ascending'}"` : ''}><button data-a="sort:name">Player</button></th><th>Status</th><th class="num">Bye</th>${th('pts', 'Pts')}${th('ppg', 'PPG')}${th('l4', 'Last 4')}${th('proj', 'Wk 14 proj')}<th class="num">Pos rank</th>${th('sal', 'Salary')}<th class="num">Yrs</th></tr></thead><tbody>
   ${shown.map(id => { const s = seasonStats(id), st = statusText(id), r = REC[id]; const fa = !OWN[id]; return `<tr class="${OWN[id] === ME ? 'mine' : ''}${S.bid && S.bid.pid === id ? ' sel' : ''}"><td style="width:110px">${fa ? `<span style="display:flex;gap:4px">${!locked(id, LIVEW) ? `<button class="btn sm pri" data-a="fcfs:${id}" title="First come: $1,000, 1 year">Add $1K</button>` : ''}<button class="btn sm" data-a="bid:${id}">Bid</button></span>` : OWN[id] !== ME ? `<button class="btn sm" data-a="trade:${OWN[id]}:${id}">Trade</button>` : ''}</td><td>${pcell(id)}</td><td class="xs ${st.cls}">${esc(st.t)}</td><td class="num mu">${D.bye[PL(id).nfl] || '—'}</td><td class="num">${f1(s.tot)}</td><td class="num b">${f1(s.ppg)}</td><td class="num">${f1(s.l4)}</td><td class="num">${f1(D.proj[id])}</td><td class="num mu">${esc(POSRANK[id])}</td><td class="num">${r ? k$(r.sal) : '<span class="mu">—</span>'}</td><td class="num">${r ? r.yrs : ''}</td></tr>`; }).join('')}
   </tbody></table></div></section>
   ${S.bid ? bidPanel() : '<div></div>'}</div>`}`;
}
function bidPanel() {
  const b = S.bid, p = PL(b.pid), c = capOf(ME);
  const drop = b.drop ? REC[b.drop] : null;
  const capAfter = c.space - b.amt + (drop ? (drop.st === 'ROSTER' ? drop.sal : drop.st === 'INJURED_RESERVE' ? drop.sal / 2 : 0) : 0);
  const actAfter = c.act + 1 - (drop && drop.st === 'ROSTER' ? 1 : 0);
  const msgs = [];
  if (b.amt > c.space + (drop ? drop.sal : 0)) msgs.push(['cr', 'Over the cap', `This bid would leave ${money(capAfter)} of cap space. MFL will not award a bid that puts you over $300K.`]);
  if (actAfter > D.meta.rosterMax) msgs.push(['wn', 'Needs a drop', `You have ${c.act} of ${D.meta.rosterMax} active players. Choose a drop, or this bid cannot be awarded.`]);
  if (!msgs.length) msgs.push(['ok', 'Fits', `If this bid wins: ${actAfter} of ${D.meta.rosterMax} active · ${money(capAfter)} cap space.`]);
  return `<aside class="panel side-panel"><div class="ph"><h2>Blind bid · Thu 9:00 AM ET</h2><div class="r"><button class="lnk" data-a="bidx">Close</button></div></div><div class="pb">
   <div class="pc" style="margin-bottom:10px">${pill(p)}<b>${esc(p.name)}</b><span class="mu sm">${esc(p.nfl)}</span>${injChip(b.pid)}</div>
   <label class="fld">Bid (becomes his 2026 salary, WW contract)<input type="number" min="1000" step="1000" value="${b.amt}" data-c="bamt" inputmode="numeric"></label>
   <label class="fld" style="margin-top:8px">Drop if this bid wins<select data-c="bdrop"><option value="">No drop</option>${TEAM[ME].ros.filter(r => r.st !== 'TAXI_SQUAD').sort((x, y) => x.sal - y.sal).map(r => `<option value="${r.id}" ${b.drop === r.id ? 'selected' : ''}>${esc(PL(r.id).name)} · ${PL(r.id).pos} · ${k$(r.sal)}${r.st === 'INJURED_RESERVE' ? ' · IR' : ''}</option>`).join('')}</select></label>
   <label class="fld" style="margin-top:8px">Group<select data-c="bgrp">${[1, 2, 3].map(g => `<option ${b.g === g ? 'selected' : ''} value="${g}">Group ${g}</option>`).join('')}</select></label>
   <p class="xs mu" style="margin:6px 0 0">In each group the highest award-able bid wins; groups are not priorities.</p>
   ${msgs.map(([c, t, d]) => `<div class="msg ${c}"><b>${t}</b>${d}</div>`).join('')}
   <table class="imp"><thead><tr><th></th><th>Now</th><th>If won</th></tr></thead><tbody><tr><td>Cap space</td><td>${money(c.space)}</td><td class="b">${money(capAfter)}</td></tr><tr><td>Active</td><td>${c.act}/30</td><td class="b">${actAfter}/30</td></tr></tbody></table>
   <p class="xs mu">A dropped player's cut penalty is not included here (Worker calculation in Gate 2).</p>
   <div style="display:flex;gap:8px;margin-top:8px"><button class="btn pri" data-a="bidsave">Save to Bids</button><button class="btn" data-a="bidx">Cancel</button></div>
   <p class="xs mu">${NOSEND}</p></div></aside>`;
}
function bidsView() {
  if (!S.bids.length) return `<div class="panel pb"><b>No bids drafted.</b> <span class="mu">Choose Bid on any free agent in Players. Bids stay here until you submit them, and the prototype never submits.</span></div>`;
  const groups = {}; S.bids.forEach(b => (groups[b.g] ||= []).push(b));
  const c = capOf(ME); const worst = Object.values(groups).reduce((s, g) => s + Math.max(...g.map(b => b.amt - (b.drop ? REC[b.drop].sal : 0))), 0);
  const actAll = c.act + Object.values(groups).length - Object.values(groups).filter(g => g.every(b => b.drop && REC[b.drop].st === 'ROSTER')).length;
  return `<section class="panel"><div class="bar"><b>If every group wins:</b><span class="${actAll > 30 ? 'wn b' : ''}">${actAll} of 30 active${actAll > 30 ? ' · over the limit: add a drop' : ''}</span><span class="mu">·</span><span>Worst-case cap space <b>${money(c.space - worst)}</b></span><span class="xs mu" style="margin-left:auto">${NOSEND}</span></div>
  ${Object.keys(groups).sort().map(g => `<div class="ph"><h2>Group ${g}</h2></div><table class="t"><tbody>${groups[g].map((b, i) => `<tr><td style="width:30px" class="mu">${i + 1}</td><td>${pcell(b.pid)}</td><td class="num b">${money(b.amt)}</td><td>${b.drop ? 'drop ' + esc(PL(b.drop).name) : '<span class="mu">no drop</span>'}</td><td class="num"><button class="btn sm" data-a="bidrm:${S.bids.indexOf(b)}">Remove</button></td></tr>`).join('')}</tbody></table>`).join('')}</section>`;
}

/* trades */
function tradeCalc() {
  const mine = TEAM[ME].ros, theirs = TEAM[S.tw].ros;
  const giveR = mine.filter(r => S.give.has(r.id)), getR = theirs.filter(r => S.get.has(r.id));
  const arrive = r => ({ ...r, st: 'ROSTER' });
  const myAfter = mine.filter(r => !S.give.has(r.id)).concat(getR.map(arrive));
  const thAfter = theirs.filter(r => !S.get.has(r.id)).concat(giveR.map(arrive));
  return { giveR, getR, me0: capOf(ME), me1: capOf(ME, myAfter), th0: capOf(S.tw), th1: capOf(S.tw, thAfter), my0: yearsCommit(ME), my1: yearsCommit(ME, myAfter), ty0: yearsCommit(S.tw), ty1: yearsCommit(S.tw, thAfter) };
}
function tradeChecks(t) {
  const m = [];
  if (!t.giveR.length && !t.getR.length) return [['', 'Pick players', 'Select players on both sides to see cap and roster impact.']];
  [[ME, t.me1], [S.tw, t.th1]].forEach(([fid, c]) => {
    if (c.space < 0) m.push(['cr', `${F[fid].name} would be ${money(-c.space)} over the cap`, 'The cap is a hard stop when a trade is accepted. Exactly at the cap is allowed; one dollar over is not. No override.']);
    if (c.act > D.meta.rosterMax) m.push(['wn', `${F[fid].name}: ${c.act} of ${D.meta.rosterMax} active`, 'Roster counts warn only. Arriving players count as active, even taxi players, until moved.']);
  });
  if (!m.some(x => x[0] === 'cr')) m.unshift(['ok', 'Both teams stay under the cap', `${F[ME].name} ${money(t.me1.space)} · ${F[S.tw].name} ${money(t.th1.space)} of space after the trade.`]);
  return m;
}
function dTrades() {
  const t = tradeCalc(), chk = tradeChecks(t);
  const side = (fid, set, act) => `<section class="panel"><div class="ph">${logo(fid, 26)}<h2>${esc(F[fid].name)}</h2><div class="r xs mu">${fid === ME ? 'You send' : 'You receive'} · ${set.size} selected</div></div>
   <div class="tw" style="max-height:520px;overflow:auto"><table class="t"><thead><tr><th></th><th>Player</th><th>Status</th><th class="num">Salary</th><th class="num">Yrs</th><th class="num">PPG</th></tr></thead><tbody>
   ${TEAM[fid].ros.slice().sort((a, b) => b.sal - a.sal).map(r => `<tr class="${set.has(r.id) ? 'sel' : ''}"><td style="width:30px"><input type="checkbox" class="ck" data-a="${act}:${r.id}" ${set.has(r.id) ? 'checked' : ''} aria-label="Select ${esc(PL(r.id).name)}"></td><td>${pcell(r.id)}</td><td class="xs mu">${r.st === 'ROSTER' ? 'Active' : r.st === 'TAXI_SQUAD' ? 'Taxi' : 'IR'}</td><td class="num">${k$(r.sal)}</td><td class="num">${r.yrs}</td><td class="num">${f1(seasonStats(r.id).ppg)}</td></tr>`).join('')}
   </tbody></table></div><div class="pb xs mu">Draft picks: ${(D.picks[fid] || []).map(([y, r, o]) => `${y} R${r}${o !== fid ? ' (' + esc(F[o]?.abbr || o) + ')' : ''}`).join(' · ') || 'none'}. Pick trading is shown in Gate 2.</div></section>`;
  return `<div class="phd"><h1>Trade builder</h1><span class="sub">Choose what you send and what you get. Cap and roster checks update as you go.</span>
   <label class="fld" style="margin-left:auto">Trade with<select data-c="tw">${D.fr.filter(f => f.id !== ME).map(f => `<option value="${f.id}" ${f.id === S.tw ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label></div>
  <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr) 340px;align-items:start">
   ${side(ME, S.give, 'tg')}${side(S.tw, S.get, 'tr')}
   <aside class="panel side-panel"><div class="ph"><h2>Offer</h2></div><div class="pb">
    <div class="sm"><b>You send</b>${t.giveR.map(r => `<div class="pc" style="margin:4px 0">${pill(PL(r.id))}${esc(PL(r.id).name)}<span class="mu xs">${k$(r.sal)} · ${r.yrs}y</span></div>`).join('') || '<div class="mu">Nothing yet</div>'}</div>
    <div class="sm" style="margin-top:8px"><b>You get</b>${t.getR.map(r => `<div class="pc" style="margin:4px 0">${pill(PL(r.id))}${esc(PL(r.id).name)}<span class="mu xs">${k$(r.sal)} · ${r.yrs}y</span></div>`).join('') || '<div class="mu">Nothing yet</div>'}</div>
    ${chk.map(([c, h, d]) => `<div class="msg ${c || 'wn'}"><b>${esc(h)}</b>${esc(d)}</div>`).join('')}
    <table class="imp"><thead><tr><th>Cap space</th><th>2026</th><th>2027</th><th>2028</th></tr></thead><tbody>
     <tr><td class="b">${esc(F[ME].abbr)} now</td><td>${k$(t.me0.space)}</td><td>${k$(CAP - t.my0[2027])}</td><td>${k$(CAP - t.my0[2028])}</td></tr>
     <tr><td class="b">${esc(F[ME].abbr)} after</td><td class="b ${t.me1.space < 0 ? 'cr' : ''}">${k$(t.me1.space)}</td><td>${k$(CAP - t.my1[2027])}</td><td>${k$(CAP - t.my1[2028])}</td></tr>
     <tr><td class="b">${esc(F[S.tw].abbr)} now</td><td>${k$(t.th0.space)}</td><td>${k$(CAP - t.ty0[2027])}</td><td>${k$(CAP - t.ty0[2028])}</td></tr>
     <tr><td class="b">${esc(F[S.tw].abbr)} after</td><td class="b ${t.th1.space < 0 ? 'cr' : ''}">${k$(t.th1.space)}</td><td>${k$(CAP - t.ty1[2027])}</td><td>${k$(CAP - t.ty1[2028])}</td></tr></tbody></table>
    <p class="xs mu">2026 uses live cap math (IR half, taxi $0, arrivals count active at full salary). Later years are contracted salary only. Salary adjustments are not in the prototype data.</p>
    <div style="display:flex;gap:8px"><button class="btn pri" data-a="toast:${NOSEND}" ${chk.some(x => x[0] === 'cr') || (!t.giveR.length && !t.getR.length) ? 'disabled' : ''}>Send offer</button><button class="btn" data-a="tclear">Clear</button></div></div></aside>
  </div>`;
}

/* league */
const LT = [['standings', 'Standings'], ['scores', 'Scores'], ['transactions', 'Transactions'], ['divisions', 'Divisions']];
function dLeague() {
  return `<div class="phd"><h1>League</h1><span class="sub">12 teams · 4 divisions · through Week 13 (Week 14 live)</span>${SAMPLE_NOTE}</div>
  <div class="tabs" style="margin-bottom:10px">${LT.map(([t, l]) => `<button data-a="lt:${t}" aria-selected="${S.lt === t}">${l}</button>`).join('')}</div>
  ${S.lt === 'standings' ? standTbl(false) : S.lt === 'divisions' ? standTbl(true) : S.lt === 'scores' ? `${strip(LIVEW)}<section class="panel"><div class="ph"><h2>Week 14 games</h2></div>${scoresTbl(LIVEW)}</section>` : txView()}`;
}
function standTbl(byDiv) {
  const st = ST();
  const row = (r, i) => `<tr class="${r.id === ME ? 'mine' : ''}${!byDiv && i === 5 ? ' cut' : ''}"><td class="num" style="width:34px">${r.rank}</td><td style="width:44px">${r.tag ? `<span class="ct">${r.tag}</span>` : ''}</td><td><div class="pc">${logo(r.id, 24)}<button class="nm" data-a="team:${r.id}">${esc(F[r.id].name)}</button></div></td><td class="mu xs">${esc(F[r.id].div)}</td><td class="num b gl">${r.w}-${r.l}${r.t ? '-' + r.t : ''}</td><td class="num">${(r.pct * 100).toFixed(1)}%</td><td class="num">${r.dw}-${r.dl}</td><td class="num gl">${r.aw}-${r.al}</td><td class="num b">${(r.ap * 100).toFixed(1)}%</td><td class="num gl">${f1(r.pf)}</td><td class="num">${f1(r.pf / LASTW)}</td><td class="num">${f1(r.pa)}</td><td class="num gl">${r.streak}</td><td>${r.res.slice(-6).map(x => `<span class="${x === 'W' ? 'ok' : 'cr'} b xs">${x}</span>`).join(' ')}</td><td class="num gl">${k$(capOf(r.id).space)}</td></tr>`;
  const head = `<thead><tr class="gh"><th colspan="4"></th><th colspan="3" class="gl">Head to head</th><th colspan="2" class="gl">All-play</th><th colspan="3" class="gl">Points</th><th colspan="2" class="gl">Form</th><th class="gl">Cap</th></tr><tr><th>#</th><th></th><th>Team</th><th>Division</th><th class="num gl">W-L</th><th class="num">Pct</th><th class="num">Div</th><th class="num gl">W-L</th><th class="num">Pct</th><th class="num gl">PF</th><th class="num">PF/wk</th><th class="num">PA</th><th class="num gl">Streak</th><th>Last 6 games</th><th class="num gl">Space</th></tr></thead>`;
  const body = byDiv ? [...new Set(D.fr.map(f => f.div))].map(d => `<tr class="grp"><td colspan="15">${esc(d)}</td></tr>` + st.filter(r => F[r.id].div === d).map(row).join('')).join('') : st.map(row).join('');
  return `<section class="panel"><div class="tw"><table class="t">${head}<tbody>${body}</tbody></table></div>
  <div class="pb xs mu">DIV = leads its division; WC = one of two wild cards (best all-play among non-leaders). The blue line marks the six playoff spots. Order here is by head-to-head percentage; final seeding follows the bylaws' tiebreak ladder. Standings are computed from sample points.</div></section>`;
}
function scoresTbl(w) {
  return `<div class="tw"><table class="t"><thead><tr><th>Team</th><th class="num">Score</th><th class="num">Score</th><th>Team</th><th class="num">Proj</th></tr></thead><tbody>${(D.games[w] || []).map(([a, b]) => { const sa = score(a, w), sb = score(b, w); return `<tr class="${a === ME || b === ME ? 'mine' : ''}"><td><button class="nm" data-a="mteam:${a}">${esc(F[a].name)}</button></td><td class="num ${sa >= sb ? 'b' : 'mu'}">${f2(sa)}</td><td class="num ${sb > sa ? 'b' : 'mu'}">${f2(sb)}</td><td><button class="nm" data-a="mteam:${b}">${esc(F[b].name)}</button></td><td class="num mu">${f1(projScore(a, w))} – ${f1(projScore(b, w))}</td></tr>`; }).join('')}</tbody></table></div>`;
}
function txView() {
  const f = S.txf, list = D.tx.filter(e => f === 'All' || (f === 'Trades' && e.type === 'TRADE') || (f === 'Bids' && e.type === 'BBID_WAIVER') || (f === 'IR / taxi' && ['IR', 'TAXI'].includes(e.type)) || (f === 'Mine' && (e.f === ME || e.f2 === ME)));
  return `<section class="panel"><div class="bar"><div class="chips">${['All', 'Trades', 'Bids', 'IR / taxi', 'Mine'].map(x => `<button data-a="txf:${x}" aria-pressed="${f === x}">${x}</button>`).join('')}</div><span class="xs mu" style="margin-left:auto">Test league 25625 records. Contract events (extensions, MYM, restructures) join this feed in Gate 2.</span></div>${actRows(list)}</section>`;
}

/* history (real public champions data) */
function dHistory() {
  const ch = D.champs;
  return `<div class="phd"><h1>League history</h1><span class="sub">Champions and title leaders from the UPS site data (real). All-time records come from the UPS history database in Gate 2.</span></div>
  <div class="grid g-2">
   <section class="panel"><div class="ph"><h2>Champions</h2></div><table class="t"><thead><tr><th>Season</th><th>Champion</th><th class="num">All-play</th><th class="num">Title</th></tr></thead><tbody>${ch.recent_winners.map(r => `<tr><td class="b">${r.year}</td><td>${esc(r.franchise)}</td><td class="num">${(r.all_play_pct * 100).toFixed(1)}%</td><td class="num">#${r.title_number}</td></tr>`).join('')}</tbody></table></section>
   <section class="panel"><div class="ph"><h2>Title leaders</h2></div><table class="t"><thead><tr><th>Owner</th><th class="num">Titles</th><th>Seasons</th></tr></thead><tbody>${ch.title_leaders.map(r => `<tr><td class="b">${esc(r.franchise || r.owner || r.name)}</td><td class="num b">${esc(r.titles ?? r.count ?? '')}</td><td class="mu">${esc(Array.isArray(r.years) ? r.years.join(', ') : (r.years || ''))}</td></tr>`).join('')}</tbody></table></section>
  </div>
  <section class="panel" style="margin-top:14px"><div class="ph"><h2>Planned in this section</h2></div><div class="pb sm">Franchise pages with owner tenure, all-time all-play and head-to-head, season-by-season finishes, record book (highest weeks, longest streaks), auction and rookie draft history, contract history per player. UPS already stores these; this prototype shows only the champion lists.</div></section>`;
}

/* player drawer (desktop) / sheet (phone) */
function playerBody(id) {
  const p = PL(id), r = REC[id], o = OWN[id], s = seasonStats(id), tab = S.dtab;
  const tabs = [['contract', 'Contract'], ['perf', 'Performance'], ['log', 'Game log'], ['news', 'News']];
  let body = '';
  if (tab === 'contract') {
    body = r ? `<div class="kv"><div><b>${money(r.sal)}</b><span>2026 salary${r.st === 'INJURED_RESERVE' ? ' (½ on IR)' : r.st === 'TAXI_SQUAD' ? ' ($0 on taxi)' : ''}</span></div><div><b>${r.yrs}${r.yrs === 1 ? ' (final)' : ''}</b><span>Years left</span></div><div><b>${esc(r.type || '—')}</b><span>Contract type</span></div><div><b>${r.tcv ? money(r.tcv) : '—'}</b><span>TCV</span></div><div><b>${esc(r.aav || '—')}</b><span>AAV</span></div><div><b class="na">Worker</b><span>If cut now</span></div></div>
      <h3 style="font-size:13px;margin:0 0 6px">Salary by season</h3><table class="imp"><tbody>${r.fut.map((v, i) => `<tr><td>${2026 + i}</td><td class="b">${money(v)}</td></tr>`).join('')}</tbody></table>
      ${(r.ext || (r.notes || []).length) ? `<p class="sm" style="margin-top:10px">${esc([r.ext ? 'Extension: ' + r.ext : '', ...(r.notes || [])].filter(Boolean).join(' · '))}</p>` : ''}
      ${r.sx ? '<p class="sample">Sample roster row added to complete this test-league roster.</p>' : ''}
      <p class="xs mu">Contract history (auction, extensions, restructures, trades) comes from D1 in Gate 2.</p>`
      : `<div class="kv"><div><b>Free agent</b><span>Status</span></div><div><b>${locked(id, LIVEW) ? 'Locked' : 'Open'}</b><span>${locked(id, LIVEW) ? 'Game started' : 'Until kickoff'}</span></div><div><b>Thu 9 AM</b><span>Next blind bid</span></div></div>
         <p class="sm">First come now: <b>$1,000 · 1 year · WW</b>. A blind bid sets his 2026 salary to the bid amount.</p>`;
  } else if (tab === 'perf') {
    body = `<div class="kv"><div><b>${f1(s.ppg)}</b><span>Actual PPG</span></div><div><b class="na">Not available</b><span>xFP PPG</span></div><div><b class="na">Not available</b><span>Over expectations</span></div><div><b>${f1(s.tot)}</b><span>Points (wk 1-13)</span></div><div><b>${esc(POSRANK[id])}</b><span>Position rank</span></div><div><b>${s.g}</b><span>Games</span></div></div>
      <p class="xs mu">xFP and Over Expectations stay "Not available" until their method is approved. ${SAMPLE_NOTE}</p>`;
  } else if (tab === 'log') {
    const a = (D.pts[id] || []);
    body = `<table class="imp"><thead><tr><th>Week</th><th>Pts</th><th>${o ? 'Started' : ''}</th></tr></thead><tbody>${a.slice(0, LIVEW).map((v, i) => { const w = i + 1; const started = o && lu(o, w).includes(id); return `<tr><td>${w}${w === LIVEW ? ' · live' : ''}</td><td class="b">${v == null ? '<span class="mu">Bye</span>' : f2(ptsAt(id, w))}</td><td>${o ? (started ? 'Yes' : '<span class="mu">Bench</span>') : ''}</td></tr>`; }).join('')}</tbody></table>`;
  } else body = `<p class="sm mu">News comes from the Worker's news feed (already live in UPS 2.0). Not loaded in this prototype.</p>`;
  return { p, r, o, tabs, body };
}
function dDrawer() {
  const id = S.pid; if (!id) return '';
  const { p, r, o, tabs, body } = playerBody(id), i = S.ctx.indexOf(id);
  const prev = i > 0 ? S.ctx[i - 1] : null, next = i >= 0 && i < S.ctx.length - 1 ? S.ctx[i + 1] : null;
  return `<div class="scrim" data-a="close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(p.name)}">
   <div class="dh"><div class="r1">${pill(p)}<h2>${esc(p.name)}</h2><span style="margin-left:auto;display:flex;gap:4px"><button class="btn sm" data-a="p:${prev}" ${prev ? '' : 'disabled'} aria-label="Previous player">‹</button><button class="btn sm" data-a="p:${next}" ${next ? '' : 'disabled'} aria-label="Next player">›</button><button class="btn sm" data-a="close" aria-label="Close">✕</button></span></div>
    <div class="meta">${esc(p.nfl)} · bye ${D.bye[p.nfl] || '—'} · ${o ? `<button class="lnk" data-a="team:${o}">${esc(F[o].name)}</button>` : 'Free agent'} ${injChip(id)}${D.inj[id] ? '<span class="xs">sample injury</span>' : ''}</div>
    <div class="tabs" style="border:0">${tabs.map(([t, l]) => `<button data-a="dtab:${t}" aria-selected="${S.dtab === t}">${l}</button>`).join('')}</div></div>
   <div class="db">${body}</div>
   <div class="dfoot">${o === ME ? `<button class="btn" data-a="nav:team">Lineup</button><button class="btn" data-a="trade::${id}">Trade him</button><button class="btn" data-a="toast:${NOSEND}">Drop…</button>` : o ? `<button class="btn pri" data-a="trade:${o}:${id}">Propose trade</button>` : `${!locked(id, LIVEW) ? `<button class="btn pri" data-a="fcfs:${id}">Add $1,000 · 1 yr</button>` : ''}<button class="btn" data-a="bid:${id}">Blind bid</button>`}<span class="xs mu" style="margin-left:auto">${i >= 0 ? `${i + 1} of ${S.ctx.length} in this list` : ''}</span></div></aside>`;
}

/* =====================================================================
   PHONE (builds on UPS 2.0: 4 tabs, segments, rows, sheets)
   ===================================================================== */
const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>',
  team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.6 5.2"/></svg>',
  market: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/></svg>',
  league: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8"/></svg>'
};
const PTAB = { home: 'home', matchup: 'home', team: 'team', trades: 'team', market: 'market', league: 'league', history: 'league' };
const prow = (id, right, { sl = '', cls = '' } = {}) => { const p = PL(id); if (!p) return `<div class="row"><span class="sl">${sl}</span><span class="main mu">Empty slot</span></div>`; LIST.push(id); return `<button class="row ${cls}" data-a="p:${id}">${sl ? `<span class="sl">${sl}</span>` : ''}${pill(p)}<span class="main"><b>${esc(p.name)} ${injChip(id)}</b><small>${right.sub || esc(p.nfl)}</small></span><span class="val">${right.v}</span></button>`; };
function pHome() {
  const w = LIVEW, my = score(ME, w), opps = oppsOf(ME, w);
  const rows = D.fr.map(f => ({ id: f.id, s: score(f.id, w) })).sort((a, b) => b.s - a.s);
  return `<div class="card"><div class="ch"><h2>Your week · live</h2><span class="r">${SAMPLE_NOTE}</span></div><div class="cb">
   <div style="display:flex;align-items:baseline;gap:10px"><span class="big">${f2(my)}</span><span class="sm mu">proj ${f1(projScore(ME, w))}</span></div>
   ${opps.map((o, i) => { const m = my - score(o, w); return `<button class="row" data-a="pmopp:${i}" style="padding-inline:0"><span class="main"><b>vs ${esc(F[o].name)}</b><small>${f2(score(o, w))} · proj ${f1(projScore(o, w))}</small></span><span class="val"><b class="${m >= 0 ? 'ok' : 'cr'}">${m >= 0 ? '+' : ''}${f2(m)}</b>${m >= 0 ? 'leading' : 'trailing'}</span></button>`; }).join('')}
   <button class="btn pri" style="width:100%;margin-top:6px" data-a="nav:matchup">Open matchup</button></div></div>
  <div class="card"><div class="ch"><h2>Needs attention</h2></div>${queue().slice(0, 4).map(([c, t, d, go]) => `<button class="row" data-a="nav:${go}"><span class="q" style="padding:0;border:0"><span class="dot ${c}"></span></span><span class="main"><b>${esc(t)}</b><small>${esc(d)}</small></span><span class="val">›</span></button>`).join('')}</div>
  <div class="card"><div class="ch"><h2>All-play live · week 14</h2></div><div class="cb"><div class="hs">${rows.map((r, i) => `<button class="mini${r.id === ME ? ' mine' : ''}" data-a="mteam:${r.id}"><div class="xs mu">${i + 1} of 12</div><div class="b trunc">${esc(F[r.id].name)}</div><div class="b" style="font-size:17px">${f2(r.s)}</div></button>`).join('')}</div></div></div>
  <div class="card"><div class="ch"><h2>Recent activity</h2><span class="r"><button class="lnk" data-a="lt:transactions">All ›</button></span></div>${actRows(D.tx.slice(0, 5), { phone: true })}</div>`;
}
const PTV = [['lineup', 'Lineup'], ['season', 'Season'], ['contracts', 'Contracts'], ['trades', 'Trades']];
function pTeam() {
  const fid = S.team, c = capOf(fid), w = LIVEW, L = lu(fid, w);
  const head = `<div class="card"><div class="cb" style="padding-top:10px">
   <label class="fld">Viewing<select data-c="team" style="height:44px;font-size:16px">${D.fr.map(f => `<option value="${f.id}" ${f.id === fid ? 'selected' : ''}>${esc(f.name)}${f.id === ME ? ' (you)' : ''}</option>`).join('')}</select></label>
   <div class="sm" style="margin-top:8px"><b>${c.act} of 30</b> active · Taxi ${c.taxi}/10 · IR ${c.ir}/15</div>
   <div style="display:flex;align-items:baseline;gap:8px;margin-top:4px"><span class="big" style="font-size:24px">${money(c.space)}</span><span class="sm mu">cap space</span></div></div></div>`;
  if (S.tv === 'contracts' || S.tv === 'cap') {
    const ros = TEAM[fid].ros.slice().sort((a, b) => a.yrs - b.yrs || b.sal - a.sal); const groups = {}; ros.forEach(r => (groups[2025 + r.yrs] ||= []).push(r));
    return head + Object.keys(groups).sort().map(y => `<div class="card"><div class="ch"><h2>Expires after ${y} · ${groups[y].length}</h2><span class="r xs mu">${k$(groups[y].reduce((s, r) => s + r.sal, 0))} in 2026</span></div>${groups[y].map(r => prow(r.id, { v: `<b>${k$(r.sal)}</b>${r.yrs}y · ${esc(r.type)}`, sub: `${esc(PL(r.id).nfl)} · ${r.fut.map((v, i) => `${2026 + i} ${k$(v)}`).join(' · ')}` })).join('')}</div>`).join('');
  }
  if (S.tv === 'season') {
    const ros = TEAM[fid].ros.slice().sort((a, b) => seasonStats(b.id).ppg - seasonStats(a.id).ppg);
    return head + `<div class="card"><div class="ch"><h2>Season · weeks 1-13</h2><span class="r">${SAMPLE_NOTE}</span></div>${ros.map(r => { const s = seasonStats(r.id); return prow(r.id, { v: `<b>${f1(s.ppg)}</b>PPG · ${esc(POSRANK[r.id])}`, sub: `${esc(PL(r.id).nfl)} · ${f1(s.tot)} pts · last 4 ${f1(s.l4)}` }); }).join('')}</div>`;
  }
  const inL = new Set(L);
  return head + `<div class="card"><div class="ch"><h2>Starters · week 14</h2><span class="r b">${f2(score(fid, w))}</span></div>${L.map((id, i) => prow(id, { v: `<b>${id ? fp(id, w) : ''}</b>${id ? 'proj ' + f1(projAt(id, w)) : ''}`, sub: id ? `${esc(PL(id).nfl)} · ${gstate(id, w) === 'pre' ? esc(kickOf(PL(id).nfl)[0]) : gstate(id, w) === 'live' ? '4th qtr' : gstate(id, w) === 'bye' ? 'Bye' : 'Final'}` : '' }, { sl: D.slots[i] })).join('')}</div>
   <div class="card"><div class="ch"><h2>Bench</h2></div>${TEAM[fid].ros.filter(r => r.st === 'ROSTER' && !inL.has(r.id)).map(r => prow(r.id, { v: `<b>${fp(r.id, w)}</b>proj ${f1(projAt(r.id, w))}` }, { sl: 'BN' })).join('')}</div>
   <div class="card"><div class="ch"><h2>Taxi · IR</h2></div>${TEAM[fid].ros.filter(r => r.st !== 'ROSTER').map(r => prow(r.id, { v: `<b>${r.st === 'TAXI_SQUAD' ? '$0' : k$(r.sal / 2)}</b>${r.st === 'TAXI_SQUAD' ? 'taxi' : 'IR · ½'}` }, { sl: r.st === 'TAXI_SQUAD' ? 'TX' : 'IR' })).join('') || '<div class="row mu">None</div>'}</div>
   ${fid === ME ? '<p class="xs mu" style="margin:0 4px">Tap a player for Move, profile and contract. Players lock at their own kickoff.</p>' : ''}`;
}
function pMatchup() {
  const w = S.mw, fid = S.mt, opps = oppsOf(fid, w), oi = Math.min(S.mo, opps.length - 1), o = opps[oi];
  if (!o) return '<div class="card cb">No game this week.</div>';
  const A = lu(fid, w), B = lu(o, w), sa = score(fid, w), sb = score(o, w);
  return `<div class="seg" style="width:100%;display:flex">${opps.map((x, i) => `<button style="flex:1" data-a="mopp:${i}" aria-pressed="${i === oi}">vs ${esc(F[x].abbr)}</button>`).join('')}</div>
   <div class="card"><div class="cb" style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding-top:10px">
    <div><div class="b sm trunc">${esc(F[fid].name)}</div><div class="big ${sa < sb ? 'mu' : ''}">${f2(sa)}</div><div class="xs mu">proj ${f1(projScore(fid, w))}</div></div><div class="xs mu">${w === LIVEW ? 'LIVE' : 'FINAL'}</div>
    <div style="text-align:right"><div class="b sm trunc">${esc(F[o].name)}</div><div class="big ${sb < sa ? 'mu' : ''}">${f2(sb)}</div><div class="xs mu">proj ${f1(projScore(o, w))}</div></div></div>
    ${D.slots.map((s, i) => { const pa = A[i] ? ptsAt(A[i], w) || 0 : 0, pb = B[i] ? ptsAt(B[i], w) || 0 : 0; const pv = id => !id ? '' : gstate(id, w) === 'pre' ? '<span class="mu">–</span>' : f1(ptsAt(id, w)); const n = id => id ? `<button class="n" data-a="p:${id}" style="text-align:inherit">${esc(short(PL(id).name))}</button><span class="xs mu">${gstate(id, w) === 'pre' ? esc(kickOf(PL(id).nfl)[0]) : gstate(id, w) === 'live' ? '4th qtr' : gstate(id, w) === 'bye' ? 'Bye' : 'Final'}</span>` : '<span class="mu">Empty</span>'; if (A[i]) LIST.push(A[i]); if (B[i]) LIST.push(B[i]); return `<div class="mspine"><div class="l"><div style="display:flex;justify-content:space-between;gap:6px"><span style="min-width:0;display:flex;flex-direction:column">${n(A[i])}</span><span class="p ${pa > pb ? 'ok' : ''}">${pv(A[i])}</span></div></div><div class="s">${s}</div><div class="r"><div style="display:flex;justify-content:space-between;gap:6px"><span class="p ${pb > pa ? 'ok' : ''}">${pv(B[i])}</span><span style="min-width:0;display:flex;flex-direction:column;align-items:flex-end">${n(B[i])}</span></div></div></div>`; }).join('')}</div>
   <p class="xs mu" style="margin:0 4px">${opps.length} games this week; one score counts in each. ${SAMPLE_NOTE}</p>`;
}
function pMarket() {
  if (S.mtab === 'bids') return bidsPhone();
  const ids = marketList().slice(0, 60);
  return `<input data-c="q" value="${esc(S.q)}" placeholder="Search players" style="height:44px;border:1px solid var(--line);border-radius:10px;padding:0 12px;font-size:16px;background:var(--sf)">
  <div class="hs">${POSF.map(p => `<span class="chips"><button data-a="pos:${p}" aria-pressed="${S.pos === p}">${p}</button></span>`).join('')}</div>
  <div class="seg" style="display:flex">${[['avail', 'Available'], ['all', 'All'], ['mine', 'Mine']].map(([v, l]) => `<button style="flex:1" data-a="avail:${v}" aria-pressed="${S.avail === v}">${l}</button>`).join('')}</div>
  <div class="card">${ids.map(id => { const s = seasonStats(id), st = statusText(id); return prow(id, { v: `<b>${f1(s.ppg)}</b>PPG`, sub: `${esc(PL(id).nfl)} · <span class="${st.cls}">${esc(OWN[id] ? F[OWN[id]].name + ' · ' + k$(REC[id].sal) : st.t)}</span>` }); }).join('')}</div>`;
}
function bidsPhone() {
  if (!S.bids.length) return '<div class="card cb"><b>No bids drafted.</b><p class="sm mu">Open a free agent and choose Blind bid.</p></div>';
  return `<div class="card">${S.bids.map((b, i) => prow(b.pid, { v: `<b>${money(b.amt)}</b>Group ${b.g}`, sub: b.drop ? 'drop ' + esc(PL(b.drop).name) : 'no drop' })).join('')}</div><p class="xs mu">${NOSEND}</p>`;
}
function pTrades() {
  const t = tradeCalc(), chk = tradeChecks(t), steps = ['Partner', 'You send', 'You get', 'Review'];
  const list = (fid, set, act) => `<div class="card">${TEAM[fid].ros.slice().sort((a, b) => b.sal - a.sal).map(r => `<label class="row" style="cursor:pointer"><input type="checkbox" class="ck" data-a="${act}:${r.id}" ${set.has(r.id) ? 'checked' : ''}>${pill(PL(r.id))}<span class="main"><b>${esc(PL(r.id).name)}</b><small>${esc(PL(r.id).nfl)} · ${r.yrs}y · ${esc(r.type)}</small></span><span class="val"><b>${k$(r.sal)}</b>${f1(seasonStats(r.id).ppg)} PPG</span></label>`).join('')}</div>`;
  const body = S.tstep === 0 ? `<div class="card">${D.fr.filter(f => f.id !== ME).map(f => `<button class="row" data-a="tw:${f.id}">${logo(f.id, 32)}<span class="main"><b>${esc(f.name)}</b><small>${esc(f.div)} · ${k$(capOf(f.id).space)} cap space</small></span><span class="val">${f.id === S.tw ? '✓' : '›'}</span></button>`).join('')}</div>`
    : S.tstep === 1 ? list(ME, S.give, 'tg') : S.tstep === 2 ? list(S.tw, S.get, 'tr')
    : `${chk.map(([c, h, d]) => `<div class="msg ${c || 'wn'}"><b>${esc(h)}</b>${esc(d)}</div>`).join('')}<div class="card cb"><table class="imp"><thead><tr><th>Cap space</th><th>Now</th><th>After</th></tr></thead><tbody><tr><td>${esc(F[ME].name)}</td><td>${k$(t.me0.space)}</td><td class="b">${k$(t.me1.space)}</td></tr><tr><td>${esc(F[S.tw].name)}</td><td>${k$(t.th0.space)}</td><td class="b">${k$(t.th1.space)}</td></tr><tr><td>Your 2027</td><td>${k$(CAP - t.my0[2027])}</td><td class="b">${k$(CAP - t.my1[2027])}</td></tr></tbody></table></div><button class="btn pri" style="width:100%" data-a="toast:${NOSEND}" ${chk.some(x => x[0] === 'cr') ? 'disabled' : ''}>Send offer</button>`;
  return `<div class="seg" style="display:flex">${steps.map((s, i) => `<button style="flex:1;padding:0 4px" data-a="tstep:${i}" aria-pressed="${S.tstep === i}">${s}</button>`).join('')}</div>
   <div class="sm"><b>${esc(F[S.tw].name)}</b> · you send ${S.give.size} · you get ${S.get.size}</div>${body}
   ${S.tstep < 3 ? `<button class="btn pri" style="width:100%" data-a="tstep:${S.tstep + 1}">Next: ${steps[S.tstep + 1]}</button>` : ''}`;
}
function pLeague() {
  if (S.lt === 'transactions') return `<div class="card">${actRows(D.tx.slice(0, 30), { phone: true })}</div>`;
  if (S.lt === 'scores') return `<div class="card">${(D.games[LIVEW] || []).map(([a, b]) => `<button class="row ${a === ME || b === ME ? 'mine' : ''}" data-a="mteam:${a}"><span class="main"><b>${esc(F[a].name)} <span class="${score(a, LIVEW) >= score(b, LIVEW) ? '' : 'mu'}">${f2(score(a, LIVEW))}</span></b><small>${esc(F[b].name)} ${f2(score(b, LIVEW))}</small></span><span class="val">›</span></button>`).join('')}</div>`;
  if (S.lt === 'history') return pHistory();
  const st = ST();
  return `<div class="card"><div class="ch"><h2>Standings · through week 13</h2><span class="r">${SAMPLE_NOTE}</span></div>
   <div style="display:grid;grid-template-columns:22px minmax(0,1fr) 52px 54px;gap:6px;padding:6px 12px;font-size:11px;color:var(--mu);font-weight:700"><span>#</span><span>Team</span><span style="text-align:right">H2H</span><span style="text-align:right">All-play</span></div>
   ${st.map((r, i) => `<button class="row ${r.id === ME ? 'mine' : ''}" data-a="team:${r.id}" style="display:grid;grid-template-columns:22px minmax(0,1fr) 52px 54px;gap:6px;${i === 5 ? 'border-bottom:2px solid var(--ac)' : ''}"><span class="mu">${r.rank}</span><span class="main"><b>${esc(F[r.id].name)} ${r.tag ? `<span class="ct">${r.tag}</span>` : ''}</b><small>${esc(F[r.id].div)} · ${r.streak}</small></span><span style="text-align:right" class="b">${r.w}-${r.l}</span><span style="text-align:right">${(r.ap * 100).toFixed(1)}%</span></button>`).join('')}</div>`;
}
const pHistory = () => `<div class="card"><div class="ch"><h2>Champions</h2></div>${D.champs.recent_winners.map(r => `<div class="row"><span class="sl" style="width:40px">${r.year}</span><span class="main"><b>${esc(r.franchise)}</b><small>All-play ${(r.all_play_pct * 100).toFixed(1)}% · title #${r.title_number}</small></span></div>`).join('')}</div>`;
const PSEG = {
  team: PTV, market: [['players', 'Players'], ['bids', 'Bids']], league: [['standings', 'Standings'], ['scores', 'Scores'], ['transactions', 'Transactions'], ['history', 'History']]
};
function phone() {
  const r = S.route === 'history' ? 'league' : S.route;
  const titles = { home: 'Home', team: 'Team', matchup: 'Matchup', market: 'Market', trades: 'Trade', league: 'League' };
  const back = ['matchup', 'trades'].includes(r);
  const seg = PSEG[r];
  const cur = r === 'team' ? S.tv : r === 'market' ? S.mtab : r === 'league' ? (S.route === 'history' ? 'history' : S.lt) : '';
  const body = { home: pHome, team: pTeam, matchup: pMatchup, market: pMarket, trades: pTrades, league: pLeague }[r]();
  let sheet = '';
  if (S.pid) {
    const { p, o, tabs, body: b } = playerBody(S.pid);
    sheet = `<div class="ph-scrim" data-a="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(p.name)}"><div style="padding:12px 14px 0;display:flex;gap:8px;align-items:center">${pill(p)}<b style="font-size:19px;flex:1" class="trunc">${esc(p.name)}</b><button class="btn sm" data-a="close">Close</button></div>
     <div class="xs mu" style="padding:4px 14px">${esc(p.nfl)} · ${o ? esc(F[o].name) : 'Free agent'} ${injChip(S.pid)}</div>
     <div class="ph-seg" style="background:var(--sf)">${tabs.map(([t, l]) => `<button data-a="dtab:${t}" aria-selected="${S.dtab === t}">${l}</button>`).join('')}</div>
     <div style="overflow:auto;padding:12px 14px">${b}</div>
     <div style="padding:10px 14px;border-top:1px solid var(--line);display:flex;gap:8px">${o === ME ? `<button class="btn" style="flex:1" data-a="toast:Move: choose a slot. ${NOSEND}">Move</button><button class="btn" style="flex:1" data-a="trade::${S.pid}">Trade</button>` : o ? `<button class="btn pri" style="flex:1" data-a="trade:${o}:${S.pid}">Propose trade</button>` : `${!locked(S.pid, LIVEW) ? `<button class="btn pri" style="flex:1" data-a="fcfs:${S.pid}">Add $1K · 1 yr</button>` : ''}<button class="btn" style="flex:1" data-a="pbid:${S.pid}">Blind bid</button>`}</div></div>`;
  }
  const app = `<div class="ph-app"><div class="ph-env">UPS 3.0 prototype · sample points · nothing is sent</div>
   <div class="ph-hd">${back ? `<button class="ib" data-a="nav:${r === 'matchup' ? 'home' : 'team'}" aria-label="Back">‹</button>` : ''}<h1>${titles[r]}</h1><button class="ib" data-a="psearch" aria-label="Search">⌕</button><button class="ib" data-a="vm:${S.view === 'phone' ? 'auto' : 'desk'}" aria-label="Switch to desktop layout" title="Desktop layout">⧉</button></div>
   <div class="ph-asof">✓ Week 14 · live · Sun 3:40 PM ET (sample clock)</div>
   ${seg ? `<div class="ph-seg" role="tablist">${seg.map(([v, l]) => `<button role="tab" data-a="pseg:${r}:${v}" aria-selected="${cur === v}">${l}</button>`).join('')}</div>` : ''}
   <div class="ph-scroll"><div class="ph-body">${S.psearch ? pSearch() : body}</div></div>
   <nav class="ph-tab" aria-label="Primary">${['home', 'team', 'market', 'league'].map(t => `<button data-a="nav:${t}" ${PTAB[S.route] === t ? 'aria-current="page"' : ''}>${ICONS[t]}${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</nav>
   ${sheet}${S.toast ? `<div class="toast" style="position:absolute">${esc(S.toast)}</div>` : ''}</div>`;
  return (S.view === 'phone' && innerWidth >= 500) ? `<div style="background:var(--nav);color:var(--navt);padding:8px 16px;display:flex;gap:12px;align-items:center;font-size:13px"><b>UPS 3.0 · phone layout</b><span style="color:var(--navm)">Same data and state as desktop.</span><span style="margin-left:auto"></span>${vmode().replace('class="vmode"', 'class="vmode" style="color:var(--navm)"')}</div><div class="phone-wrap"><div class="ph-frame">${app}</div></div>` : app;
}
function pSearch() {
  const res = S.gq.length > 1 ? Object.keys(D.players).filter(id => D.players[id][0].toLowerCase().includes(S.gq.toLowerCase())).slice(0, 20) : [];
  return `<input id="gq" value="${esc(S.gq)}" placeholder="Search players" style="height:44px;border:1px solid var(--line);border-radius:10px;padding:0 12px;font-size:16px;background:var(--sf)" autofocus>
   <div class="card">${res.map(id => prow(id, { v: OWN[id] ? esc(F[OWN[id]].abbr) : 'FA' })).join('') || '<div class="row mu">Type two letters</div>'}</div><button class="btn" data-a="psearch">Done</button>`;
}

/* =====================================================================
   render + events
   ===================================================================== */
const root = document.getElementById('app');
function render() {
  LIST = [];
  const keep = document.activeElement && document.activeElement.id === 'gq' ? document.activeElement.selectionStart : null;
  const keepC = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.c : null;
  if (mode() === 'phone') { root.innerHTML = phone(); }
  else {
    const pg = { home: dHome, team: dTeam, matchup: dMatchup, market: dMarket, trades: dTrades, league: dLeague, history: dHistory }[S.route]();
    root.innerHTML = dTop() + `<main class="page">${pg}</main><div class="foot">${esc(D.meta.real)} ${esc(D.meta.sample)} Built ${esc(D.meta.built)}.</div>` + dDrawer() + (S.toast ? `<div class="toast" role="status">${esc(S.toast)}</div>` : '');
  }
  if (!S.pid) S.ctx = [...new Set(LIST)];
  if (keep != null) { const g = document.getElementById('gq'); if (g) { g.focus(); g.setSelectionRange(keep, keep); } }
  else if (keepC) { const el = root.querySelector(`[data-c="${keepC}"]`); if (el && el.tagName === 'INPUT') { el.focus(); const v = el.value; if (el.type !== 'number') el.setSelectionRange(v.length, v.length); } }
}
function go(route) { S.route = route; S.pid = null; S.psearch = false; if (location.hash.slice(1) !== route) history.replaceState(null, '', '#' + route); render(); if (mode() === 'desk') scrollTo(0, 0); else { const sc = root.querySelector('.ph-scroll'); if (sc) sc.scrollTop = 0; } }
function act(a, el) {
  const [k, x, y] = a.split(':');
  switch (k) {
    case 'nav': if (x === 'league' && mode() === 'phone' && S.route === 'league') S.lt = 'standings'; go(x); break;
    case 'p': if (x && x !== 'null') { S.pid = x; if (!S.ctx.includes(x)) S.ctx = [x]; if (S.dtab === 'news') S.dtab = 'contract'; render(); } break;
    case 'close': S.pid = null; render(); break;
    case 'dtab': S.dtab = x; render(); break;
    case 'team': S.team = x; S.tv = S.tv === 'trades' ? 'lineup' : S.tv; S.pid = null; go('team'); break;
    case 'tv': S.tv = x; S.mv = null; render(); break;
    case 'mv': S.mv = { kind: 'slot', i: +x }; render(); break;
    case 'mvb': S.mv = { kind: 'bench', pid: x }; render(); break;
    case 'mvx': S.mv = null; render(); break;
    case 'here': { const i = +x, out = S.lu[i]; S.lu[i] = S.mv.pid; S.mv = null; toast(`${PL(S.lu[i]).name} now starts at ${D.slots[i]}${out ? '; ' + PL(out).name + ' to the bench' : ''}. ${NOSEND}`); break; }
    case 'hereb': { const i = S.mv.i, out = S.lu[i]; S.lu[i] = x; S.mv = null; toast(`${PL(x).name} now starts at ${D.slots[i]}${out ? '; ' + PL(out).name + ' to the bench' : ''}. ${NOSEND}`); break; }
    case 'mteam': S.mt = x; S.mo = 0; S.mw = LIVEW; go('matchup'); break;
    case 'mopp': S.mo = +x; S.mt = S.route === 'home' ? ME : S.mt; if (S.route !== 'matchup') go('matchup'); else render(); break;
    case 'pmopp': S.mt = ME; S.mo = +x; go('matchup'); break;
    case 'mw': S.mw = Math.max(1, Math.min(LIVEW, +x)); S.mo = 0; render(); break;
    case 'mtab': S.mtab = x; render(); break;
    case 'pos': S.pos = x; render(); break;
    case 'avail': S.avail = x; render(); break;
    case 'sort': S.sort = { k: x, d: S.sort.k === x ? -S.sort.d : (x === 'name' ? 1 : -1) }; render(); break;
    case 'bid': S.bid = { pid: x, amt: 1000, drop: null, g: 1 }; S.pid = null; S.mtab = 'players'; if (S.route !== 'market') { S.avail = 'avail'; go('market'); } else render(); break;
    case 'pbid': { const c = capOf(ME); const drop = TEAM[ME].ros.filter(r => r.st === 'ROSTER').sort((a, b) => a.sal - b.sal)[0]; S.bids.push({ pid: x, amt: 1000, drop: c.act >= 30 ? drop.id : null, g: 1 }); S.pid = null; S.mtab = 'bids'; toast(`Bid drafted: ${PL(x).name} $1,000${c.act >= 30 ? ', drop ' + PL(drop.id).name : ''}. ${NOSEND}`); go('market'); break; }
    case 'bidx': S.bid = null; render(); break;
    case 'bidsave': if (S.bid) { S.bids.push({ ...S.bid }); toast(`Saved to Bids: ${PL(S.bid.pid).name} ${money(S.bid.amt)}. ${NOSEND}`); S.bid = null; } break;
    case 'bidrm': S.bids.splice(+x, 1); render(); break;
    case 'fcfs': toast(`Add ${PL(x).name}: $1,000 · 1 year · WW. ${capOf(ME).act >= 30 ? 'You would need a drop first (30 of 30). ' : ''}${NOSEND}`); break;
    case 'trade': S.pid = null; if (x) { S.tw = x; } S.give = new Set(); S.get = new Set(); if (y) { (OWN[y] === ME ? S.give : S.get).add(y); } S.tstep = x ? (y && OWN[y] === ME ? 2 : 1) : 0; if (y && OWN[y] === ME) S.tstep = 0; go('trades'); break;
    case 'tw': S.tw = x; S.get = new Set(); if (mode() === 'phone') S.tstep = 1; render(); break;
    case 'tg': S.give.has(x) ? S.give.delete(x) : S.give.add(x); render(); break;
    case 'tr': S.get.has(x) ? S.get.delete(x) : S.get.add(x); render(); break;
    case 'tclear': S.give = new Set(); S.get = new Set(); render(); break;
    case 'tstep': S.tstep = +x; render(); break;
    case 'lt': S.lt = x; S.route === 'league' ? render() : go('league'); break;
    case 'txf': S.txf = x; render(); break;
    case 'pseg': if (x === 'team') { if (y === 'trades') { go('trades'); break; } S.tv = y; } if (x === 'market') S.mtab = y; if (x === 'league') { if (y === 'history') { S.route = 'history'; } else { S.lt = y; S.route = 'league'; } } render(); break;
    case 'psearch': S.psearch = !S.psearch; render(); break;
    case 'vm': S.view = x; try { localStorage.setItem('ups3-view', x); } catch (e) {} S.pid = null; render(); break;
    case 'toast': toast(a.slice(6)); break;
  }
}
root.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  if (el.tagName === 'INPUT' && el.type === 'checkbox') { act(el.dataset.a, el); return; }
  if (el.tagName === 'A') e.preventDefault();
  act(el.dataset.a, el);
});
root.addEventListener('change', e => {
  const c = e.target.dataset.c; if (!c) return; const v = e.target.value;
  if (c === 'team') { S.team = v; S.mv = null; render(); }
  else if (c === 'mt') { S.mt = v; S.mo = 0; render(); }
  else if (c === 'avail') { S.avail = v; render(); }
  else if (c === 'nfl') { S.nfl = v; render(); }
  else if (c === 'tw') { S.tw = v; S.get = new Set(); render(); }
  else if (c === 'bdrop') { S.bid.drop = v || null; render(); }
  else if (c === 'bgrp') { S.bid.g = +v; render(); }
  else if (c === 'bamt') { S.bid.amt = Math.max(0, Math.round((+v || 0) / 1000) * 1000); render(); }
});
root.addEventListener('input', e => {
  if (e.target.id === 'gq') { S.gq = e.target.value; render(); }
  else if (e.target.dataset.c === 'q') { S.q = e.target.value; render(); }
});
addEventListener('keydown', e => { if (e.key === 'Escape') { if (S.pid) { S.pid = null; render(); } else if (S.mv) { S.mv = null; render(); } else if (S.gq) { S.gq = ''; render(); } } });
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (ROUTES.includes(h) && h !== S.route) go(h); });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (S.view === 'auto') render(); }, 120); });
render();
}
