// The five Front Office reports (approved December 31, 2026), drawn for every team as an owner would see them. Expected figures are the approved check values or are worked out here by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readStatistics, statisticsModule } from '../scripts/lib/statistics_snapshot.mjs';
const book = readStatistics(APP), source = statisticsModule(book); registerHooks({ load: (url, c, next) => (url.endsWith('/data/statistics_book.js') ? { format: 'module', shortCircuit: true, source } : next(url, c)) });
const { onPage, drawn } = await import('./lib/planner_page.mjs');
const { officeTeam } = await import('../src/data/cap_team.js');
const { openDesk } = await import('../src/components/front_office/desk.js');
const { Report, reportOn } = await import('../src/components/front_office/reports.js');
const { RosterTab } = await import('../src/components/front_office/roster_tab.js');
const { REPORTS, PLACES, viewsOf, VIEW_NAMES, scoresUsed } = await import('../src/data/report_views.js');
const { useView, saveNew, ownViews, removeOwn } = await import('../src/data/office_views.js');
const { store } = await import('../src/core/store.js');
const { setWhose } = await import('../src/core/whose.js');

const S = readPinnedProjection(APP), TEAMS = [...new Set(S.contracts.rows.map((r) => r.franchiseId))].sort(), desk = (me) => { const d = openDesk(S, officeTeam(S, me)); delete d.view.tables.report; return d; },   // what a visit set is kept for the visit; each test is a new one
   words = (n) => n.textContent.replace(/\s+/g, ' ');
const tag = (box, t) => box.all((n) => n.tagName === t), cls = (box, c) => box.all((n) => (n.attrs.class ?? n.className ?? '').split(' ').includes(c));
const open = (me, report, set = {}, d = desk(me)) => { useView('roster', REPORTS[report]); const { one, ...more } = set; Report(d, reportOn()); const v = d.view.tables.report; Object.assign(v, more); if (one) v.vw[report] = one; const box = drawn(Report(d, reportOn())); return { d, box, text: words(box) }; };

test('all five reports draw for all twelve teams, every position and every view, and every player is there once', () => {
  assert.equal(TEAMS.length, 12); let n = 0;
  onPage(() => { for (const me of TEAMS) { setWhose(() => me); const rows = officeTeam(S, me).rows.length; for (const report of Object.keys(REPORTS)) for (const pos of me === '0008' ? PLACES : ['All', 'RB']) for (const one of Object.keys(viewsOf(report, pos))) { let r; try { r = open(me, report, { pos, one }); } catch (e) { e.message = `${me} ${report} ${pos} ${one}: ${e.message}`; throw e; }
    assert.doesNotMatch(r.text, /undefined|NaN|\[object|Infinity/, `${me} ${report} ${pos} ${one}`); n++; if (pos === 'All' && one !== 'posn') assert.match(r.text, new RegExp(`${rows} players\\b`), `${me} ${report} ${one}`); } } });
  assert.ok(n > 150, `${n} drawn`);
});

const { makeColumns } = await import('../src/components/front_office/report_columns.js'), { weekFacts } = await import('../src/components/front_office/matchup_view.js');
const { periodOf, reportReader, recentForm, formBeforeWeek } = await import('../src/data/periods.js'), { statisticsBook } = await import('../src/data/statistics_model.js'), { cutFacts, aavFacts, aavLine } = await import('../src/data/contract_report.js');
const { groupOf, NextFigures } = await import('../src/components/front_office/report_next.js'), { SalaryAav } = await import('../src/components/kit/salary_aav.js');
const KEITH = '0008', named = (d, last) => d.team.rows.find((r) => r.name.endsWith(last)), all = (id) => { for (const t of TEAMS) { const r = officeTeam(S, t).rows.find((x) => x.name === id); if (r) return { t, r }; } return null; };
/** The columns of one report, asked straight. week: the facts of a week, with anything a test wants to be different. */
const columnsOf = (d, { report = 'cuts', view = 'deal', per = { key: 'reg' }, week = null, change = {} } = {}) => { const P = periodOf(d.index, statisticsBook(), per), f = week === null ? null : { ...weekFacts(d, () => {}, week), ...change }; return { f, ...makeColumns({ d, P, X: reportReader(P), T: recentForm(d.index, statisticsBook()), f, report, view, pos: 'All', later: () => {}, ids: d.team.rows.map((r) => r.id), letGo: new Set(), onLetGo: () => {}, shown: d.team.rows, weeks: 4, isOpen: () => false, openRow: () => {} }) }; };
const cell = (C, k, r) => { const box = drawn(C[k].render(r)); return words(box); }, row = (box, name) => { const tr = tag(box, 'TR').find((n) => words(n).startsWith(name)); return tr ? words(tr) : null; };

test('the five cut examples: today, after Week 17, after the rollover, and three seasons of room', () => {
  onPage(() => { setWhose(() => KEITH); const d = desk(KEITH), { cut } = columnsOf(d), want = { 'Bijan Robinson': [39324, 38500, [14000, 16676, 0], 'week17'], 'Maxx Crosby': [10471, 10000, [8000, -2471, 8000], 'week17'], 'Kyle Van Noy': null };
    for (const [name, w] of Object.entries(want)) { const r = named(d, name); if (!w) continue; const c = cut(r); assert.deepEqual([c.today, c.end, c.years.slice(0, w[2].length).map((y) => y?.net ?? 0), c.wait], w, name); assert.equal(c.saves, c.today - c.end, name); assert.equal(c.chargedTo, S.season + 1, name); }
    for (const [name, today, wait] of [['Brian Robinson', 1000, 'rollover'], ['Puka Nacua', 12294, 'week17']]) { const hit = all(name); assert.ok(hit, name); const e = desk(hit.t), c = columnsOf(e).cut(named(e, name)); assert.deepEqual([c.today, c.wait], [today, wait], name); if (wait === 'rollover') { assert.equal(c.unsettled, true); assert.equal(c.end, 0, 'free once contracts roll over'); } } });
});
test('for every contract in the league: what a cut frees is the salary less the penalty, and an amount that isn’t known is never a zero', () => {
  onPage(() => { let n = 0; for (const me of TEAMS) { const d = desk(me), { cut, F } = columnsOf(d); for (const r of d.team.rows) { const c = cut(r); if (!c) { assert.equal(F.cu1?.g(r) ?? null, null, r.name); continue; } n += 1; if (c.today !== null && r.cut.cost === null) assert.fail(r.name);
    for (const y of c.years) if (y && y.net !== null) assert.equal(y.net, (y.released ?? 0) - (y.penalty ?? 0), `${me} ${r.name}`); if (c.ends) assert.equal(c.end, null, `${r.name}: nothing to wait for`); if (c.saves !== null) assert.ok(c.saves >= 0, `${r.name}: waiting never costs more here`); } } assert.ok(n > 400, `${n} contracts`); });
});
test('AAV stands under a salary only when it differs, its rank only when the place differs, and one that isn’t on record is named', () => {
  assert.equal(aavLine(null, 5), null); assert.deepEqual(aavLine(5, null), { kind: 'missing' }); assert.deepEqual(aavLine(5000, 5000), { kind: 'same', from: null, rank: null }); assert.deepEqual(aavLine(1000, 30000, { rank: 12, payRank: 105 }), { kind: 'differs', way: 1, aav: 30000, rank: 12 });
  assert.equal(aavLine(5000, 4000, { rank: 3, payRank: 3 }).rank, null); assert.equal(aavLine(5000, 4000).way, -1); assert.deepEqual(aavLine(5000, 5000, { next: 15000 }), { kind: 'same', from: 15000, rank: null });
  onPage(() => { let same = 0, count = 0; for (const me of TEAMS) for (const r of officeTeam(S, me).rows) { if (r.years[0] == null || !r.contract) continue; const a = aavFacts(desk(KEITH).index, r.player, r.contract); if (r.contract.currentSalary == null) continue; count += 1; assert.notEqual(a.now, null, `${r.name}: on record`); same += Number(a.now === r.contract.currentSalary); } assert.equal(count - same > 20 && same > 400, true, `${same} of ${count} the same`);
    const say = (o) => words(drawn(SalaryAav({ season: 2026, ...o }))); assert.match(say({ salary: 14000, aav: 35000, pos: 'RB', rank: 5, payRank: 21, places: true }), /\$14K.*RB21.*AAV \$35K.*RB5/); assert.doesNotMatch(say({ salary: 5000, aav: 5000, pos: 'RB', rank: 9, payRank: 9, places: true }), /AAV/); assert.match(say({ salary: 5000, aav: null }), /AAV not on record/); assert.match(say({ salary: 5000, aav: 5000, next: 15000, season: 2027 }), /AAV \$15K from 2027/); });
});
test('the period changes the points and nothing about the contract, and today’s penalties stay as of the last finished week', () => {
  onPage(() => { setWhose(() => KEITH); const seen = ['reg', 'full', 'last4'].map((key) => { const { d, box, text } = open(KEITH, 'cuts', { per: { key } }); const r = named(d, 'Bijan Robinson'); assert.match(text, /Penalties are as of the last finished week, Week 16, whatever period you choose/); return row(box, 'Bijan Robinson') ?? r.name; }); assert.equal(new Set(seen).size, 1);
    const points = [['reg', 20.4], ['full', 19.6], ['last4', 12.4]].map(([key, v]) => { const d = desk(KEITH), { X } = { X: reportReader(periodOf(d.index, statisticsBook(), { key })) }; assert.equal(Math.round(X.of(named(d, 'Bijan Robinson').id).ppg * 10) / 10, v, key); return v; }); assert.equal(points.length, 3); });
});
test('position, period and filters stay when the report changes; sorting starts over; a filter whose column isn’t there waits and says so', () => {
  onPage(() => { setWhose(() => KEITH); const d = desk(KEITH); useView('roster', 'Performance'); Report(d, reportOn()); const v = d.view.tables.report; Object.assign(v, { pos: 'RB', per: { key: 'last4' }, sort: { key: 'ppg', dir: 'desc' } }); v.fils.perf = [{ k: 'ppg', o: 'min', v: 10 }];
    const few = tag(drawn(Report(d, reportOn())), 'TBODY').length; assert.ok(few > 0); useView('roster', 'Contracts & Cuts'); Report(d, reportOn()); assert.deepEqual([v.pos, v.per.key, v.sort], ['RB', 'last4', null]);
    useView('roster', 'Performance'); Report(d, reportOn()); assert.deepEqual(v.fils.perf, [{ k: 'ppg', o: 'min', v: 10 }]);
    v.fils.cuts = [{ k: 'vol', o: 'min', v: 5 }]; useView('roster', 'Contracts & Cuts'); v.pos = 'All'; assert.match(words(drawn(Report(d, reportOn()))), /Waiting for its column/); assert.match(words(drawn(Report(d, reportOn()))), new RegExp(`${d.team.rows.length} players`), 'and hides nobody'); });
});
test('a position without the view that was on opens its first one', () => {
  onPage(() => { document.getElementById = () => null; setWhose(() => KEITH); const d = desk(KEITH); for (const from of PLACES) for (const view of Object.keys(viewsOf('perf', from))) for (const to of PLACES) { open(KEITH, 'perf', { pos: from, one: view }, d); const box = drawn(Report(d, reportOn())), n = box.all((x) => x.attrs?.['data-fk'] === `rp-pos-${to}` || x.dataset?.fk === `rp-pos-${to}`)[0]; assert.ok(n, `${from} to ${to}`); n.heard.click({}); assert.ok(viewsOf('perf', to)[d.view.tables.report.vw.perf], `${from} ${view} to ${to}`); } });
});
test('each figure of a heading sorts by itself, a figure nobody has goes last, and a sort without its column is dropped', () => {
  onPage(() => { setWhose(() => KEITH); const { d, F, C } = { d: desk(KEITH), ...columnsOf(desk(KEITH)) }; for (const [k, c] of Object.entries(C)) for (const f of c.f) assert.ok(F[f]?.n && typeof F[f].g === 'function', `${k}: ${f}`);
    const order = (key, dir) => { const x = open(KEITH, 'cuts', { sort: { key, dir } }, d); return tag(x.box, 'TR').map(words); }, first = (l, a, b) => l.findIndex((t) => t.startsWith(a)) < l.findIndex((t) => t.startsWith(b)); const key = C.cu1 ? C.cu1.f[0] : 'cutc'; void key; const money = Object.keys(F).find((k) => F[k].g(named(d, 'Bijan Robinson')) === 39324); assert.ok(money, 'the penalty is a figure');
    assert.ok(first(order(money, 'desc'), 'Bijan Robinson', 'Maxx Crosby')); assert.ok(first(order(money, 'asc'), 'Maxx Crosby', 'Bijan Robinson')); const x = open(KEITH, 'cuts', { sort: { key: 'not-a-figure', dir: 'asc' } }, d); assert.equal(d.view.tables.report.sort, null); assert.ok(x.text.length); });
});
test('a view saved from a report brings back everything it was saved with, and leaving it puts back what was set before', () => {
  onPage(() => { setWhose(() => KEITH); const kept = { report: 'perf', view: 'pro', columns: ['ppg', 'l4'], sort: { key: 'l4', dir: 'desc' }, pos: 'WR', period: { key: 'custom', from: 3, to: 9 }, amounts: 'total', ranked: 'yes', show: 'next', saves: 0, filters: [{ k: 'ppg', o: 'min', v: 5 }] }; assert.equal(saveNew('roster', 'Receivers', kept, []), '');
    const back = ownViews('roster').Receivers; for (const k of ['report', 'view', 'pos', 'amounts', 'ranked', 'show']) assert.equal(back[k], kept[k], k); assert.deepEqual([back.columns, back.sort, back.period, back.filters], [kept.columns, kept.sort, kept.period, kept.filters]);
    const d = desk(KEITH); useView('roster', 'Performance'); Report(d, reportOn()); const v = d.view.tables.report; v.pos = 'QB'; useView('roster', 'Receivers'); Report(d, reportOn()); assert.deepEqual([v.pos, v.per.key, v.amt, v.show.perf], ['WR', 'custom', 'total', 'next']); useView('roster', 'Contracts & Cuts'); Report(d, reportOn()); assert.deepEqual([v.pos, v.per.key, v.amt], ['QB', 'reg', 'game']); assert.deepEqual(v.fils.perf ?? [], []); removeOwn('roster', 'Receivers'); });
});
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };
test('a view an owner saved before the reports opens in the table it was made in, with its own columns', () => {
  onPage(() => { setWhose(() => KEITH); assert.equal(saveNew('roster', 'My old one', { columns: ['y0', 'ppg', 'l4'], sort: { key: 'ppg', dir: 'desc' }, pos: null, how: null }, []), ''); useView('roster', 'My old one'); assert.equal(reportOn(), null); const text = words(drawn(RosterTab(desk(KEITH)))); assert.match(text, /Last 4/); assert.deepEqual(ownViews('roster')['My old one'].columns, ['y0', 'ppg', 'l4']); removeOwn('roster', 'My old one'); useView('roster', 'Overview'); });
});
test('Next Season counts each player in one group, and its room, salaries and coverage are the Cap Plan’s own', () => {
  onPage(() => { for (const me of TEAMS) { setWhose(() => me); const d = desk(me), n = {}; for (const r of d.team.rows) { const g = groupOf(d, r, new Set()); assert.ok(g, `${me} ${r.name}`); n[g] = (n[g] ?? 0) + 1; } assert.equal(Object.values(n).reduce((a, b) => a + b, 0), d.team.rows.length, me);
    const text = words(drawn(NextFigures(d, d.team.rows, new Set()))); assert.ok(text.includes(`${d.team.rows.length} players, each counted once`), me); const confirmed = d.x.total?.confirmed ?? null; if (confirmed !== null) assert.ok(text.includes(`${confirmed}`), me); } });
});
test('“planned to let go” marks him, sends nothing, and is kept for that team only', () => {
  onPage(() => { setWhose(() => KEITH); const d = desk(KEITH), r = d.team.rows.find((x) => groupOf(d, x, new Set()) === 'open'); assert.ok(r); assert.notEqual(groupOf(d, r, new Set([r.id])), 'open'); assert.equal(d.moves?.length ?? 0, desk(KEITH).moves?.length ?? 0); });
});
test('a week’s cell says what it is: a projection, points so far, a result with or without a saved projection, and each reason there is none', () => {
  onPage(() => { setWhose(() => KEITH); const d = desk(KEITH), r = named(d, 'CeeDee Lamb'), line = (x) => ({ now_: () => ({ week: 17, state: 'now', phase: null, game: { opponent: 'NYG', home: true, us: null, them: null, kickoff: null }, allows: null, ...x }) });
    const made = (result, o = {}, x = {}) => cell(columnsOf(d, { report: 'mat', view: 'one', week: 17, change: { ...line(x), result: () => result, projected: () => 14.4, readWhen: () => 'ahead', ...o } }).C, 'mp', r), ahead = { points: null, phase: 'ahead', played: null }, over = { points: 20, phase: 'over', played: true };
    assert.match(made(ahead), /^14\.4/); assert.match(made(ahead), /vs\. his PPG/); assert.doesNotMatch(made(ahead), /MFL projected|so far/); assert.equal(made(ahead, { projected: () => null }), 'No projection');
    assert.match(made({ points: 6.5, phase: 'playing', played: null }, { readWhen: () => 'pregame' }), /^6\.5 so far.*MFL projected 14\.4/); assert.match(made({ points: 6.5, phase: 'playing', played: null }, { readWhen: () => 'late' }), /^6\.5 so far.*no saved projection/);
    assert.match(made(over, { readWhen: () => 'pregame' }), /^20\.0.*MFL projected 14\.4, \+5\.6/); for (const when of ['late', 'archived', 'unknown']) { assert.match(made(over, { readWhen: () => when }), /^20\.0.*no saved projection/, when); assert.doesNotMatch(made(over, { readWhen: () => when }), /14\.4/, when); }
    assert.match(made({ points: 0, phase: 'over', played: null }), /^0\.0.*unknown if he played/); assert.match(made({ points: null, phase: 'over', played: false }), /Didn’t play/); assert.match(made({ points: null, phase: 'over', played: null }), /No MFL score/);
    const none = (x) => made({ points: null, phase: null, bye: true }, {}, { game: null, ...x }); const bye = none({ bye: true }), gone = none({ bye: false }); assert.match(bye, /Bye/); assert.notEqual(bye, gone); assert.doesNotMatch(bye + gone, /0\.0|14\.4/);
    // a Saturday: some are over, some aren't, and every heading says so
    const half = columnsOf(d, { report: 'mat', view: 'one', week: 17, change: { ...line({}), result: (x) => (x.id === r.id ? over : ahead), projected: () => 14.4, readWhen: () => 'ahead' } }); assert.equal(half.C.mp.label, 'Projection or result'); assert.match(half.C.mp.sub, /once his game is over/); const other = d.team.rows.find((x) => x.id !== r.id); assert.match(cell(half.C, 'mp', other), /MFL projection/); assert.equal(half.F.mpj.g(r), null, 'no projection is sorted among results'); assert.equal(half.F.mact.g(other), null); });
});
test('nothing that happened after the chosen week changes that week’s report', () => {
  const later = structuredClone(S); let moved = 0; for (const r of later.everyone.rows) r.weeks = r.weeks.map((v, i) => (i < 13 || v === null ? v : (moved += 1, 77 - v)));
  for (const l of later.playerScores.lineups) if (l.week > 13) { l.points = 1; for (const p of l.players) if (p.points !== null) p.points = 77 - p.points; } for (const p of later.playerScores.rows) if (p.week > 13 && Number.isFinite(p.points)) p.points = 77 - p.points; if (later.matchups?.rows) for (const m of later.matchups.rows) if (m.week > 13) [m.pointsA, m.pointsB] = [m.pointsB, m.pointsA];
  onPage(() => { setWhose(() => KEITH); const see = (snapshot, week, view) => { const d = openDesk(snapshot, officeTeam(snapshot, KEITH)); delete d.view.tables.report; useView('roster', 'Matchups & Projections'); Report(d, reportOn()); Object.assign(d.view.tables.report, { week }); d.view.tables.report.vw.mat = view; return tag(drawn(Report(d, reportOn())), 'TR').map(words); };
    assert.ok(moved > 100, `${moved} later scores changed`); assert.deepEqual(see(later, 13, 'one'), see(S, 13, 'one')); assert.notDeepEqual(see(later, 16, 'one'), see(S, 16, 'one'), 'and the change is really there'); });
});
const { nextChange, closedWords, watchWindows } = await import('../src/components/front_office/window_watch.js');
test('a contract window closes at its minute with the page open, and the page says so', () => {
  onPage(() => { let d = null, at = 0; for (const me of TEAMS) { setWhose(() => me); const x = desk(me), t = nextChange(x); if (t !== null && closedWords(new Map(), x) === '' && dueOf_(x, t)) { d = x; at = t; break; } } assert.ok(d, 'a team with a window ahead'); assert.ok(at > d.now);
    let now = d.now, drawn_ = 0, fire = null, wait = 0; const real = d; let page = real; const watch = watchWindows({ get: () => page, refresh: () => { drawn_ += 1; page = Object.create(real, { now: { value: now } }); }, moves: true, now: () => now, wait: (f, ms) => { fire = f; wait = ms; return 1; }, clear: () => { fire = null; } });
    watch.set(); assert.ok(fire && wait <= 30 * 60e3 && wait > 0); now = at - 1; fire(); assert.equal(drawn_, 0, 'not a second early'); now = at; fire(); assert.equal(drawn_, 1); assert.ok(nextChange(page) === null || nextChange(page) > at); watch.stop(); assert.equal(fire, null);
    const still = watchWindows({ get: () => real, refresh: () => assert.fail('a dated copy doesn’t move'), moves: false }); still.set(); still.check(); });
});
const dueOf_ = (d, t) => d.team.rows.some((r) => choices_(d, r).some((c) => c.to === t && c.st === 'open')), { choicesOf: choices_, dueOf } = await import('../src/components/front_office/report_columns.js');
test('a choice past its time is never offered, and what closed is said on his row', () => {
  onPage(() => { let n = 0; for (const me of TEAMS) { const d = desk(me); for (const r of d.team.rows) { const c = dueOf(d, r); if (!c) continue; n += 1; const past = Object.create(d, { now: { value: c.to } }); assert.ok(!choices_(past, r).some((x) => x.k === c.k && x.st !== 'closed'), `${r.name} ${c.k}`); } } assert.ok(n > 10, `${n} choices`); });
});

// ---------- what an independent recount found on December 31, 2026, each held here ----------
const { schedule } = await import('../src/data/matchups.js'), { gamesFor } = await import('../src/components/player/facts.js'), { ageWords } = await import('../src/components/front_office/reports_asof.js'), { savedBox } = await import('../src/data/profile_saved.js');
test('a player called up from the taxi squad is still free to cut later, while the weeks left can’t take him past three call-ups', () => {
  onPage(() => { let n = 0; for (const me of TEAMS) { const d = desk(me), { cut } = columnsOf(d); for (const r of d.team.rows) { if (r.cut.rule !== 'taxi') continue; const c = cut(r); if (c.ends) continue; n += 1; const left = 17 - d.team.completed;
    if (r.status === 'taxi' || r.taxi.most + left <= 3) assert.deepEqual([c.today, c.end, c.rollover], [0, 0, 0], r.name); else assert.ok(c.end === null || c.end === 0, `${r.name}: it may not be free by then, so no penalty is claimed`); } }
    assert.ok(n > 20, `${n} free today`); const hit = all('Pat Bryant'), d = desk(hit.t), r = named(d, 'Pat Bryant'), c = columnsOf(d).cut(r); assert.equal(r.status, 'active'); assert.deepEqual([c.today, c.end, c.years.find((y) => y.season === S.season + 1).net], [0, 0, 2000]); });
});
test('vs. xFP is the comparable figure as shown less the expected one as shown, for everybody and every period', () => {
  let n = 0; onPage(() => { const d = desk(KEITH); for (const per of [{ key: 'reg' }, { key: 'all' }, { key: 'last4' }]) { const P = periodOf(d.index, statisticsBook(), per), X = reportReader(P); for (const p of d.index.players) { const x = X.of(p.id); if (x?.xfp?.shown == null || x.v.xpm == null) continue; n += 1; assert.equal(x.v.xpm, x.xfp.shown.over, p.name); } } });
  if (!n) assert.ok(true, 'expected points aren’t in this copy');
});
test('a player MFL lists at no position has no rank', () => { onPage(() => { const d = desk(KEITH), p = d.index.players.find((x) => !x.pos && x.franchiseId && x.contract?.currentSalary > 0); if (!p) return; assert.equal(aavFacts(d.index, p).rank, null); assert.notEqual(aavFacts(d.index, p).now, null); }); });
test('a week a player sat out carries the game of the NFL team that listed him, and no game is claimed when nobody knows the team', () => {
  onPage(() => { const d = desk(KEITH), g = gamesFor(d.index, 17, () => {}), at = (name, week) => { const p = d.index.players.find((x) => x.name === name); return schedule(p, d.index, { games: g.games.data, box: g.boxOf(p), now: 0 })[week - 1]; };
    assert.equal(at('Daniel Jones', 15).game.opponent, 'WAS'); assert.notEqual(at('Audric Estime', 5).game?.opponent, 'NYJ', 'he wasn’t with Cleveland yet');
    assert.equal(at('Justin Joly', 8).game.opponent, 'NE', 'his only move came after the last finished week'); assert.equal(at('Justin Joly', 6).bye, true, 'a bye is still a bye for a player who changed teams'); assert.equal(at('Justin Joly', 6).teamUnknown, false);
    const gone = d.index.players.find((p) => String(p.id) === '16843'); if (gone) { const w = schedule(gone, d.index, { games: g.games.data, box: g.boxOf(gone), now: 0 })[12]; assert.equal(w.bye, false, 'released weeks before, so it isn’t his bye'); assert.equal(w.teamUnknown, true); }
    let unknown = 0; for (const p of d.index.players) for (const w of schedule(p, d.index, { games: g.games.data, box: g.boxOf(p), now: 0 })) if (w.teamUnknown) { unknown += 1; assert.equal(w.game, null); assert.equal(w.bye, false, `${p.name}: a team nobody knows has no bye`); } assert.ok(unknown > 0); });
});
test('every player with UPS points this season has his box score, so his points count against the team he faced', () => {
  assert.equal(book.coverage.withoutBox[book.season], 0); const s = book.seasons[book.season], line = s.players.find(([id]) => id === 17821)[1]; assert.deepEqual(line.map((w) => [w[0], w[1]]), [[9, 'NYG'], [10, 'NYG'], [12, 'NYG'], [13, 'NYG']], 'the team he played for, not the one he is on now');
});
test('a report says when MFL has changed scores since they were read, and names the player only where his row uses that week', () => {
  const d = desk(KEITH); assert.match(ageWords(d, { stats: true }), /statistics through Week 16, .*(corrections pending|not confirmed final), MFL has since changed 3 Week 16 scores; this copy has the earlier ones/);
  const said = 'MFL has since changed Nick Cross’s Week 16 score from 13.5 to 14.8, and Quay Walker’s Week 16 score from 6.5 to 6.0. This page uses the earlier ones.', P = (key) => periodOf(d.index, book, typeof key === 'string' ? { key } : key), uses = (report, cols, per, week) => scoresUsed(report, cols, P(per), week)(16);
  onPage(() => { setWhose(() => '0005'); assert.ok(open('0005', 'over').text.includes(said)); const none = S.rows.map((r) => r.franchiseId).find((id) => !S.everyone.changed.some((c) => desk(id).team.rows.some((r) => String(r.id) === String(c.playerId)))); setWhose(() => none); assert.doesNotMatch(open(none, 'over').text, /This page uses the earlier/); setWhose(() => KEITH); });
  // the weeks each view uses: [report, columns, period, Matchups' week, whether Week 16 is one of them]
  for (const [report, cols, per, week, want] of [['over', ['ppg', 'l4'], 'reg', null, true], ['over', ['ppg'], 'reg', null, false], ['over', ['ppg'], 'full', null, true], ['cuts', ['ct', 'sa0'], 'full', null, false], ['next', ['sa1', 'ppg'], 'reg', null, false],
    ['perf', ['ppg', 'l4'], '2025', null, false], ['perf', ['ppg', 'st'], { key: 'custom', from: 3, to: 9 }, null, false], ['perf', ['vol', 'av'], 'full', null, false], ['mat', ['mg', 'mf'], '2025', 17, true], ['mat', ['ru0', 'mf'], 'reg', 17, true], ['mat', ['mg', 'mf', 'mp'], 'reg', 8, false], ['mat', ['mp'], 'reg', 16, true], ['mat', ['mg', 'ma'], 'reg', 17, false]]) assert.equal(uses(report, cols, per, week), want, `${report} ${cols} ${JSON.stringify(per)} ${week}`);
});
test('what a team allowed is added up from the same scores the players’ rows show', () => {
  const d = desk(KEITH), s = book.seasons[book.season], at = book.groups.indexOf('DB') + 1; for (const c of S.everyone.changed) assert.equal(d.index.byId.get(String(c.playerId)).finishes.find((f) => f.week === c.week).points, c.was); assert.equal(s.allowed.MIN[15][at], 49.1);
});
test('a figure under its minimum is never drawn as missing: ordinary ink, no rank', () => { onPage(() => { const d = desk(KEITH), { C } = columnsOf(d, { report: 'over', view: 'sum' }), r = named(d, 'Kyler Murray'), box = drawn(C.ppg.render(r)); assert.equal(words(box).startsWith('14.1'), true); assert.equal(cls(box, 'rp-under').length, 1); assert.equal(cls(box, 'rp-few').length, 0); assert.doesNotMatch(words(box), /QB\d/); }); });
