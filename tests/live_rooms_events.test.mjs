// Whole events through the live rooms' server code (worker/src/live_rooms/): a Free Agent Auction, an Expired Rookie Auction and a 72-pick draft, with twelve made-up
// teams acting in the same second, and with MFL, the database and the server failing on the way. After every step the money and rosters are worked out again here,
// from what the made-up MFL really holds, by arithmetic that shares nothing with the server's.
import { createHash } from "node:crypto";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { madeUpMfl, madeUpLeague, dice } from "./fixtures/made_up_mfl.mjs";
import { database, roomsWith, switchOn, poolAdd, ET, CALENDAR_2027, TEAMS } from "./fixtures/live_rooms_kit.mjs";
import { STOPPED_MS, NOT_MADE } from "../worker/src/live_rooms/requests.js";
console.warn = () => {};
// The same seed must play out the same way every time. The one thing here that finishes in its own time is the platform's hashing, so it is done in place.
crypto.subtle.digest = async (_, bytes) => new Uint8Array(createHash("sha256").update(bytes).digest()).buffer;
const MIN = 60000, HOUR = 60 * MIN;

/** Which made-up leagues to play. A wider sweep: ROOMS_SWEEP=era:1000-1059 node tests/live_rooms_events.test.mjs */
function leagues(event, usual) {
  const m = /^(faa|era|draft):(\d+)-(\d+)$/.exec(process.env.ROOMS_SWEEP || ""); if (!m) return usual;
  return m[1] === event ? Array.from({ length: Number(m[3]) - Number(m[2]) + 1 }, (_, i) => Number(m[2]) + i) : [];
}

// ── the independent calculation ──
// A legal lineup is 18 spots, each open to some positions. How many a roster can fill is found by trying to seat every player, moving others if it must.
const GROUP = { QB: "QB", RB: "RB", WR: "WR", TE: "TE", PK: "PK", PN: "PN", DE: "DL", DT: "DL", LB: "LB", CB: "DB", S: "DB" };
const SPOTS = ["QB", "RB", "RB", "WR", "WR", "TE", "PK", "PN", "DL", "DL", "LB", "LB", "DB", "DB", "RB WR TE", "RB WR TE", "QB RB WR TE", "DL LB DB"].map((x) => x.split(" "));
function filled(positions) {
  const sits = Array(SPOTS.length).fill(-1);
  const seat = (i, tried) => SPOTS.some((ok, k) => { if (tried.has(k) || !ok.includes(positions[i])) return false; tried.add(k); if (sits[k] === -1 || seat(sits[k], tried)) { sits[k] = i; return true; } return false; });
  return positions.reduce((n, _, i) => n + (seat(i, new Set()) ? 1 : 0), 0);
}
function books(mfl, team, now) {
  const { rosters, players, lots, adjustments } = mfl.truth, own = [...rosters].filter(([, p]) => p.team === team), active = own.filter(([, p]) => p.status === "ROSTER"), leads = [...lots.values()].filter((l) => !l.over && l.leader === team);
  const paid = active.reduce((n, [, p]) => n + p.salary, 0) + own.filter(([, p]) => p.status === "INJURED_RESERVE").reduce((n, [, p]) => n + p.salary / 2, 0), pos = (id) => GROUP[players.get(id).pos], held = (l) => (now >= l.since + l.clock ? l.price : l.max);
  const left = (extra, size, positions, tied) => 300000 - paid - adjustments[team] - tied - 1000 * Math.max(0, 27 - size, 18 - filled(positions)) - extra;
  const names = [...active.map(([id]) => pos(id)), ...leads.map((l) => pos(l.player))], tied = leads.reduce((n, l) => n + held(l), 0);
  return { size: active.length, leads: leads.length, spare: left(0, active.length + leads.length, names, tied), atMost: 300000 - paid - adjustments[team] - leads.reduce((n, l) => n + l.price, 0),
    most(player) { const mine = leads.find((l) => l.player === player); return mine ? left(0, active.length + leads.length, names, tied - held(mine)) : left(0, active.length + leads.length + 1, [...names, pos(player)], tied); } };
}

function world(event, seed, start, make = {}) {
  const clock = { at: start }, roll = dice(seed * 7919 + 1), mfl = madeUpMfl({ now: () => clock.at, league: madeUpLeague({ seed, ...make }) }), db = database(CALENDAR_2027), rooms = roomsWith({ db, mfl, now: () => clock.at, sendWaitMs: 60000, mflWaitMs: 60000 });
  if (event !== "draft") mfl.openAuction(event); switchOn(db); poolAdd(db, "2027", mfl.league.pool.era);
  const w = { event, clock, roll, mfl, db, rooms, asked: [], n: 0, tally: {}, some: (list) => list[Math.floor(roll() * list.length)] };
  w.ask = async (as, body) => {
    const id = body.id || `${event}-${seed}-request-${++w.n}`, r = await rooms("POST", `${event}/requests`, { as, body: { id, ...body } }), q = r.body.request;
    if (!w.asked.some((x) => x.id === id && x.as === as)) w.asked.push({ id, as, ...body }); const said = q ? q.step : `http ${r.status}`; w.tally[said] = (w.tally[said] || 0) + 1; return { ...r.body, ...(q || {}), http: r.status };
  };
  w.board = async () => (await rooms("GET", `${event}/board`)).body;
  // what MFL gets to only after its own list has shown for minutes that it isn't there. Nothing can hold a team's money forever, so this one case can break a limit
  w.tooLate = new Map(); w.deliver = () => { for (const r of mfl.truth.waiting) { const row = db.raw.prepare("SELECT step FROM room_requests WHERE by_team=? AND id=?").get(r.by, r.id); if (row && row.step === "not_made") w.tooLate.set(r.id, r); } mfl.deliver(); };
  return w;
}
const rowOf = (w, x) => w.db.raw.prepare("SELECT * FROM room_requests WHERE by_team=? AND id=?").get(x.as, x.id);
/** Whatever went wrong, at every moment: one send at most, and what the record says is what MFL has, or it is unsettled and locked. */
function honest(w) {
  const by = new Map(); for (const a of w.mfl.truth.arrivals) { t.ok(!by.has(a.id), `sent twice: ${a.id}`); by.set(a.id, a); }
  for (const x of w.asked) {
    const row = rowOf(w, x), hit = by.get(x.id); if (!row) { t.ok(!hit, `sent and never saved: ${x.id}`); continue; }
    // MFL's list says who and whom, not which press
    // "confirmed" is this very one, or a twin of it: the same team, player and amount. "On MFL" is any of theirs that MFL took since, and never says which
    const theirs = w.mfl.truth.arrivals.filter((a) => a.done && a.team === row.team && a.player === row.player_id && (a.kind === row.kind || row.raised) && a.at >= row.sent_at);
    if (row.step === "confirmed") t.ok((hit && hit.done) || theirs.some((a) => (w.asked.find((y) => y.id === a.id) || {}).amount === x.amount), `confirmed, and MFL doesn't have it: ${x.id}`);
    else if (row.step === "on_mfl") t.ok(row.hold === null && (row.raised || theirs.length > 0), `on MFL, and nothing of theirs is: ${x.id}`);
    else if (row.step === "refused" || row.step === "not_made") {
      // a raise nobody can see any more, and an older one the same team has since asked for again, are the two that MFL's public list can't tell apart
      const replaced = w.asked.some((y) => y !== x && y.as === x.as && y.player === x.player && y.kind === x.kind && y.pick === x.pick && w.asked.indexOf(y) > w.asked.indexOf(x) && (by.has(y.id) || ["confirmed", "on_mfl"].includes((rowOf(w, y) || {}).step)));
      if (row.code !== "raise_moot" && !replaced && !(row.raised && w.tooLate.has(x.id))) t.ok(!(hit && hit.done), `${row.step}, and MFL has it: ${x.id} ${row.code}`);
    }
    else t.ok(row.hold && row.hold[0] === "!", `unsettled and not locked: ${x.id}`);
  }
  // a lock is only ever held by something unsettled
  t.equal(w.db.raw.prepare("SELECT COUNT(*) n FROM room_requests WHERE hold LIKE '!%' AND step IN ('confirmed','refused','not_made','on_mfl')").get().n, 0);
}
function money(w) { for (const team of TEAMS) { const b = books(w.mfl, team, w.clock.at); if (![...w.tooLate.values()].some((r) => r.team === team)) { t.ok(b.spare >= 0, `${team} is over by ${-b.spare}`); if (w.event === "faa") t.ok(b.size + b.leads <= 35, `${team} could have ${b.size + b.leads} players`); } } }
function publicMoney(w, answer) { if (!answer.board || !answer.board.teams || answer.behind) return; for (const x of answer.board.teams) { const b = books(w.mfl, x.team, w.clock.at); t.equal(x.roomAtMost, b.atMost, `${x.team} at most`); t.equal(x.size, b.size, `${x.team} roster`); } }
/** Owners check what isn't settled, the way a page would, until it is. */
async function settleAll(w, rounds = 6) {
  for (let i = 0; i < rounds; i++) {
    const open = w.asked.filter((x) => { const row = rowOf(w, x); return row && ["checking", "sending", "not_confirmed"].includes(row.step); }); if (!open.length) return;
    w.clock.at += Math.max(STOPPED_MS, NOT_MADE.after); w.mfl.tick(); for (const x of open) await w.rooms("POST", `requests/${x.id}/check`, { as: x.as, body: {} });
  }
}
/** One thing going wrong for a while, or nothing. */
function trouble(w) {
  const x = w.roll(); w.db.opts.beforeRun = null; w.mfl.setDown(false); w.mfl.setTwice(false);
  if (x < 0.1) w.mfl.next(...Array.from({ length: 3 }, () => w.some(["lost", "never", "refused", "empty", "delayed"])));
  else if (x < 0.15) { const every = 6 + Math.floor(w.roll() * 20); let i = 0; w.db.opts.beforeRun = () => { if (++i % every === 0) throw new Error("D1 failed once"); }; }
  else if (x < 0.18) w.db.opts.beforeRun = () => { throw new Error("D1 is down"); };
  else if (x < 0.21) w.mfl.setDown(true);
  else if (x < 0.25) w.mfl.behind(...Array.from({ length: 4 }, () => Math.floor(w.roll() * 3)));
  else if (x < 0.3) w.mfl.setTwice(true);
  return x < 0.3;
}
const calm = (w) => { w.db.opts.beforeRun = null; w.mfl.steady(); };

for (const seed of leagues("faa", [1, 2])) test(`a whole Free Agent Auction, made-up league ${seed}`, async () => {
  const start = ET("2027-07-31T12:00"), w = world("faa", seed, start, { free: 300 }), { mfl } = w, pool = mfl.league.pool.faa.slice(), lastDay = ET("2027-08-10T00:00"); let compared = 0, sameSecond = 0, manyAtOnce = 0;
  const live = () => [...mfl.truth.lots.values()].filter((l) => !l.over && w.clock.at < l.since + l.clock);
  while (w.clock.at < lastDay || live().length) {
    trouble(w); const open = live(), target = open.length ? w.some(open).player : null, acts = [];
    for (const team of TEAMS) {
      const x = w.roll(), lot = open.length ? w.some(open) : null;
      if (x < 0.35 && w.clock.at < lastDay) acts.push([team, { kind: "nominate", player: w.some(pool), amount: 1000 * (1 + Math.floor(w.roll() * 12)) }]);
      else if (x < 0.55 && target) acts.push([team, { kind: "bid", player: target, amount: mfl.truth.lots.get(target).price + 1000 * (1 + Math.floor(w.roll() * 9)) }]);   // several teams on one player
      else if (x < 0.85 && lot) acts.push([team, { kind: "bid", player: lot.player, amount: lot.price + 1000 * (1 + Math.floor(w.roll() * 25)) }]);
      else if (x < 0.88 && lot) acts.push([team, { kind: "bid", player: lot.player, amount: 299000 }]);   // far too much
      else if (x < 0.895 && open.length > 3) { const b = books(mfl, team, w.clock.at); for (let i = 0; i < 3; i++) { const p = w.some(open).player, most = Math.floor(b.most(p) / 1000) * 1000; if (most > 0) { acts.push([team, { kind: "bid", player: p, amount: most }]); manyAtOnce++; } } }   // all it has, on several players at once
    }
    if (acts.length > 1) sameSecond++;
    const extra = acts.length && w.roll() < 0.2 ? [acts[0][0], { ...acts[0][1], id: `${w.event}-${seed}-again-${w.clock.at}` }] : null;   // one press that arrives three times
    await Promise.all([...acts, ...(extra ? [extra, extra, extra] : [])].map(([team, b]) => w.ask(team, b)));
    honest(w); money(w); calm(w);
    if (w.roll() < 0.5) w.deliver();   // what was delayed arrives after all
    w.clock.at += MIN; mfl.tick(); honestAfterLate(w); publicMoney(w, await w.board()); money(w);
    if (live().length) {   // one team alone asks for far too much: the most the server gives is the most worked out here
      const team = w.some(TEAMS), player = w.some(live()).player, r = await w.ask(team, { kind: "bid", player, amount: 299000 }); if (r.code === "too_high") { t.equal(r.most, Math.max(0, books(mfl, team, w.clock.at).most(player)), "the most this team can bid"); compared++; }
    }
    if (w.roll() < 0.6) await settleAll(w, 3);
    w.clock.at += Math.floor((0.5 + w.roll() * 3.5) * HOUR); mfl.tick(); money(w);
  }
  w.deliver(); w.clock.at += 27 * HOUR; mfl.tick(); await w.board(); await settleAll(w); w.clock.at += 10 * MIN; const end = await w.board(); honest(w); money(w); publicMoney(w, end);
  // MFL's results, the board and the rosters say the same thing
  const wins = mfl.truth.log.filter((x) => x.type === "AUCTION_WON").map((x) => [x.franchise, ...x.transaction.split("|").slice(0, 2)].join("|")).sort(), board = end.board.records.filter((r) => r[1] === "W").map((r) => [r[2], r[3], `${r[4]}.00`].join("|")).sort();
  t.deepEqual(board, wins); t.ok(wins.length > 80, `${wins.length} players won`); for (const r of end.board.records.filter((x) => x[1] === "W")) t.deepEqual([mfl.truth.rosters.get(r[3]).team, mfl.truth.rosters.get(r[3]).salary], [r[2], r[4]]);
  const days = {}; for (const r of end.board.records) if (r[1] === "N" && r[0] * 1000 < ET("2027-08-09T00:00") && ![...w.tooLate.values()].some((x) => x.kind === "nominate" && x.team === r[2] && x.player === r[3])) { const k = `${r[2]}|${new Date(r[0] * 1000 - 4 * HOUR).toISOString().slice(0, 10)}`; days[k] = (days[k] || 0) + 1; } t.ok(Object.values(days).every((n) => n <= 2), "never more than two nominations a day");
  t.ok(compared > 5, `${compared} most-you-can-bid figures compared`); t.ok(sameSecond > 40); t.ok(manyAtOnce > 10); for (const step of ["confirmed", "refused", "not_confirmed"]) t.ok(w.tally[step] > 3, `${step}: ${w.tally[step]}`); t.ok(w.asked.some((x) => (rowOf(w, x) || {}).step === "on_mfl"));
  t.equal(w.db.raw.prepare("SELECT COUNT(*) n FROM room_requests WHERE step IN ('checking','sending','not_confirmed')").get().n, 0);
  if (process.env.ROOMS_TALLY) console.log("       ", JSON.stringify({ requests: w.asked.length, ...w.tally, wins: wins.length, compared }));
});
/** Something late can arrive after it was found not made. The next read of MFL puts the record right; until then only that is allowed to differ. */
function honestAfterLate(w) { const ids = new Set(); for (const a of w.mfl.truth.arrivals) { t.ok(!ids.has(a.id)); ids.add(a.id); } }

for (const seed of leagues("era", [3, 4, 5])) test(`a whole Expired Rookie Auction, made-up league ${seed}`, async () => {
  const start = ET("2027-05-31T06:00"), w = world("era", seed, start, { expired: 40 }), { mfl } = w, pool = mfl.league.pool.era, close = start + 72 * HOUR, live = () => [...mfl.truth.lots.values()].filter((l) => !l.over && w.clock.at < l.since + l.clock);
  while (w.clock.at < close || live().length) {
    trouble(w); const open = live(), target = open.length ? w.some(open).player : null;
    await Promise.all(TEAMS.flatMap((team) => { const x = w.roll(); return x < 0.3 && w.clock.at < close ? [w.ask(team, { kind: "nominate", player: w.roll() < 0.1 ? mfl.league.pool.faa[0] : w.some(pool), amount: 1000 * (1 + Math.floor(w.roll() * 9)) })] : x < 0.7 && target ? [w.ask(team, { kind: "bid", player: w.roll() < 0.5 ? target : w.some(open).player, amount: mfl.truth.lots.get(target).price + 1000 * (1 + Math.floor(w.roll() * 4)) })] : []; }));
    honest(w); calm(w); if (w.roll() < 0.5) w.deliver(); w.clock.at += MIN; mfl.tick(); honestAfterLate(w); await w.board(); if (w.roll() < 0.7) await settleAll(w, 3); w.clock.at += Math.floor((1 + w.roll() * 6) * HOUR); mfl.tick();
    if (w.clock.at > start + 12 * 24 * HOUR) break;
  }
  w.deliver(); w.clock.at += 40 * HOUR; mfl.tick(); await w.board(); await settleAll(w); w.clock.at += 10 * MIN; const end = await w.board(); honest(w);
  const wins = mfl.truth.log.filter((x) => x.type === "AUCTION_WON").map((x) => `${x.franchise}|${x.transaction}`).sort(); t.deepEqual(end.board.records.filter((r) => r[1] === "W").map((r) => `${r[2]}|${r[3]}|${r[4]}.00|`).sort(), wins); t.ok(wins.length > 8);
  const windows = {}; for (const r of end.board.records) if (r[1] === "N" && ![...w.tooLate.values()].some((x) => x.kind === "nominate" && x.team === r[2] && x.player === r[3])) { t.ok(pool.includes(r[3])); const k = `${r[2]}|${Math.floor((r[0] * 1000 - start) / (12 * HOUR))}`; windows[k] = (windows[k] || 0) + 1; t.ok(r[0] * 1000 < close); } t.ok(Object.values(windows).every((n) => n === 1));
  for (const r of end.board.records.filter((x) => x[1] === "W")) t.deepEqual([mfl.truth.rosters.get(r[3]).team, mfl.truth.rosters.get(r[3]).salary], [r[2], r[4]]);
  if (process.env.ROOMS_TALLY) console.log("       ", JSON.stringify({ requests: w.asked.length, ...w.tally, wins: wins.length }));
});

for (const seed of leagues("draft", [6, 7, 8])) test(`a whole 72-pick draft, made-up league ${seed}`, async () => {
  const w = world("draft", seed, ET("2027-05-30T12:00"), { rookies: 200 }), { mfl } = w, holds = new Map(mfl.league.order.map(([r, p, team]) => [`${r}.${String(p).padStart(2, "0")}`, team])), order = [...holds.keys()], pool = mfl.league.pool.draft; let raced = 0, trades = 0; await w.board();
  for (let turn = 0; turn < 2000 && mfl.truth.slots.some((s) => !s.player); turn++) {
    trouble(w); const label = order[mfl.truth.slots.findIndex((s) => !s.player)], team = holds.get(label), left = pool.filter((id) => !mfl.truth.slots.some((s) => s.player === id)), acts = [];
    if (w.roll() < 0.75) acts.push([team, { kind: "pick", team, pick: label, player: w.some(left) }]); if (w.roll() < 0.5) acts.push(["0008", { kind: "pick", team, pick: label, player: w.some(left) }]);
    if (w.roll() < 0.3) { const by = w.some(TEAMS); acts.push([by, { kind: "pick", team: by, pick: label, player: w.some(left) }]); } if (w.roll() < 0.1) acts.push(["0008", { kind: "pick", team: w.some(TEAMS), pick: label, player: w.some(left) }]); if (w.roll() < 0.1) acts.push([team, { kind: "pick", team, pick: label, player: w.some(mfl.league.pool.faa) }]);
    if (acts.length > 1) raced++; const before = mfl.truth.slots.filter((s) => s.player).length; await Promise.all(acts.map(([as, b]) => w.ask(as, b))); t.ok(mfl.truth.slots.filter((s) => s.player).length <= before + 1, "one pick at a time"); honest(w); calm(w);
    if (w.roll() < 0.5) w.deliver(); w.clock.at += MIN; honestAfterLate(w); await w.board(); if (w.roll() < 0.8) await settleAll(w, 3);
    if (w.roll() < 0.12) { const open = mfl.truth.slots.filter((s) => !s.player && s.round < 6), s = open.length ? w.some(open) : null, to = w.some(TEAMS); if (s && s.team !== to && !w.db.raw.prepare("SELECT 1 FROM room_requests WHERE hold LIKE '!%'").get()) { mfl.trade(s.team, to, [`DP_${s.round - 1}_${s.pick - 1}`], []); holds.set(`${s.round}.${String(s.pick).padStart(2, "0")}`, to); trades++; } }
    w.clock.at += 1000 * (20 + Math.floor(w.roll() * 200));
  }
  w.deliver(); await settleAll(w); w.clock.at += 10 * MIN; const end = await w.board(); honest(w); t.equal(end.board.picks.length, 72);
  for (const [round, pick, team, player] of end.board.picks) { const label = `${round}.${String(pick).padStart(2, "0")}`; t.equal(team, holds.get(label), `${label} belongs to the team that held it`); t.ok(pool.includes(player)); if (round === 6) t.ok(["DL", "LB", "DB", "PK", "PN"].includes(GROUP[mfl.league.players.get(player).pos])); }
  t.equal(new Set(end.board.picks.map((p) => p[3])).size, 72); t.deepEqual(end.board.order, mfl.league.order); t.equal(end.board.trades.length, trades); t.ok(raced > 15 && trades > 1);
  if (process.env.ROOMS_TALLY) console.log("       ", JSON.stringify({ requests: w.asked.length, ...w.tally, trades, raced }));
});
await run("live rooms: whole events");
