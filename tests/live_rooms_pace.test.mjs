// When a page is told to ask again (worker/src/live_rooms/pace.js): how late an owner can see something when every page does as it is told, that the time never steps
// over anything while a clock is running out, and that a page which takes no notice of it changes nothing. Offline: a made-up MFL and a local database.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { madeUpMfl, madeUpLeague, dice } from "./fixtures/made_up_mfl.mjs";
import { database, roomsWith, switchOn, ET, CALENDAR_2027, TEAMS } from "./fixtures/live_rooms_kit.mjs";
import { readAgain, nextRead, closeOnes, receiptAgain, PACE } from "../worker/src/live_rooms/pace.js";
import { READ_EVERY } from "../worker/src/live_rooms/board.js";
console.warn = () => {};
const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN;
// the most time between MFL having something and a page showing it. The design (every 30 seconds, every 10 near a close, on top of a read every 20) allowed 50 and 30
const MOST = { usual: 50 * SEC, sooner: 30 * SEC, night: READ_EVERY.night + 30 * SEC };

function world({ at = "2027-08-02T13:00", event = "faa", level = "actions", seed = 3, ...over } = {}) {
  const clock = { at: ET(at) }, now = () => clock.at, mfl = madeUpMfl({ now, league: madeUpLeague({ seed }) }), db = database(CALENDAR_2027); switchOn(db);
  if (event !== "draft") mfl.openAuction(event);
  return { clock, mfl, db, event, rooms: roomsWith({ db, mfl, now, level, ...over }), again: (more) => roomsWith({ db, mfl, now, level, ...over, ...more }), go(ms) { clock.at += ms; } };
}
/** Cloudflare's cache, on the made-up clock. */
function cacheOn(clock) {
  const kept = new Map(), whole = (s) => s * 1000;
  return { kept, match: async (k) => { const v = kept.get(k); return v && v.until > clock.at ? new Response(v.text) : undefined; }, delete: async (k) => kept.delete(k),
    put: async (k, r) => { const s = /max-age=(\d+)$/.exec(r.headers.get("Cache-Control")); t.ok(s && Number(s[1]) > 0, "a whole number of seconds"); kept.set(k, { text: await r.text(), until: clock.at + whole(Number(s[1])) }); } };
}
const mflReads = (w, type = "transactions") => w.mfl.truth.reads.filter((x) => x === type).length;
const wrote = (w) => w.db.log.filter((x) => /^\s*(INSERT|UPDATE|DELETE)/i.test(x.sql)).length;

test("over a whole day, second by second: never past the promise, never past 8 a.m., never a rush", () => {
  const day = ET("2027-08-05T00:00"), eight = ET("2027-08-05T08:00");
  for (let now = day; now < day + 24 * HOUR; now += 7 * SEC + 13) for (const old of [0, 1, 4.9, 12, 19.999]) for (const led of [true, false]) for (const random of [0, 0.999]) {
    const claimedAt = now - old * SEC, r = readAgain({ claimedAt, mflReadAt: claimedAt, behind: false, close: [] }, now, { led, random }), night = now < eight;
    t.ok(Number.isInteger(r.in) && Number.isInteger(r.sooner) && r.sooner >= PACE.least && r.in >= r.sooner);
    if (night) { t.ok(now + r.in <= Math.max(claimedAt + 25 * SEC, Math.min(claimedAt + READ_EVERY.night, eight) + 6 * SEC)); t.equal(r.in, r.sooner); }
    else { t.ok(now + r.sooner - claimedAt <= 25 * SEC + 1, "sooner"); t.ok(now + r.in - claimedAt <= 45 * SEC + 1, "usually"); }
    // when it comes back, MFL may be read again: it is never sent back too early to see anything new
    t.ok(now + r.sooner >= nextRead({ claimedAt, behind: false }, now));
  }
});
test("MFL not answering, a list that doesn't fit, a database that isn't saving: sooner for everyone, and still never a rush", () => {
  const now = ET("2027-08-05T15:00"), head = (o) => ({ claimedAt: now - 6 * SEC, mflReadAt: now - 6 * SEC, behind: false, close: [], ...o });
  const failed = readAgain(head({ mflReadAt: now - 5 * MIN }), now); t.equal(failed.in, failed.sooner); t.equal(failed.in, 18 * SEC);
  const never = readAgain(head({ mflReadAt: null }), now); t.equal(never.in, 18 * SEC);
  const behind = readAgain(head({ behind: true }), now); t.equal(behind.in, 18 * SEC); t.equal(readAgain(head({ behind: true, claimedAt: ET("2027-08-05T03:00"), mflReadAt: ET("2027-08-05T03:00") }), ET("2027-08-05T03:00")).in, 24 * SEC, "at night too");
  // another page's question is with MFL at this moment: just after it should be done, once, then as usual
  const waiting = readAgain(head({ claimedAt: now - 1 * SEC, mflReadAt: now - 41 * SEC }), now); t.equal(waiting.in, 4500); t.equal(waiting.sooner, 4500);
  t.ok(readAgain(head({ claimedAt: now - 5 * SEC, mflReadAt: now - 41 * SEC }), now).in > 15 * SEC);
  t.ok(readAgain(head({ claimedAt: now + 9 * HOUR, mflReadAt: now + 9 * HOUR }), now).in <= READ_EVERY.night + 5 * SEC, "never longer than the night's wait");
  // nobody could take the read on, so the claim stays old
  for (const old of [30 * SEC, 10 * MIN, 48 * HOUR]) t.equal(readAgain(head({ claimedAt: now - old, mflReadAt: now - old }), now).in, READ_EVERY.day);
});

/**
 * Pages that do as they are told: they ask when the answer said to, and use "sooner" when their team or their request is named. Something happens on MFL now and then.
 * → how late each page saw each thing: {late: [{ms, sooner, night}], polls}
 */
async function watched(w, { devices, until, happen, cache, step = 500, latency = 0 }) {
  const seen = [], things = [], late = []; let polls = 0;
  for (let i = 0; i < devices; i++) seen.push({ team: TEAMS[i % 12], version: 0, next: w.clock.at + i * 700, got: 0, near: false });
  const size = () => (w.event === "draft" ? w.mfl.truth.slots.filter((s) => s.player).length : w.mfl.truth.log.filter((x) => /^AUCTION/.test(x.type)).length);
  let had = size();
  for (; w.clock.at < until; w.clock.at += step) {
    w.mfl.tick(); happen(w.clock.at);
    for (let n = size(); had < n; had++) things.push({ at: w.clock.at, who: happen.about ? happen.about() : [] });
    for (const p of seen) if (w.clock.at >= p.next) {
      const r = await w.rooms("GET", `${w.event}/board${p.version ? `?since=${p.version}` : ""}`, { cache }), again = r.body.readAgain; polls++;
      t.equal(r.status, 200);
      if (r.body.status === "ok") {
        const n = (w.event === "draft" ? r.body.board.picks : r.body.board.records).length - had + things.length;
        for (let k = p.got; k < n; k++) late.push({ ms: w.clock.at - things[k].at, sooner: things[k].who.includes(p.team), at: things[k].at });
        p.got = Math.max(p.got, n); p.version = r.body.version;
      }
      p.next = w.clock.at + (again.soonerFor.teams.includes(p.team) ? again.sooner : again.in) + latency;
    }
  }
  return { late, polls, things, missing: seen.map((p) => things.filter((x, k) => k >= p.got && until - x.at > MOST.usual).length) };
}

for (const shared of [true, false]) test(`free agents, from before 8 a.m. to the evening, ${shared ? "one shared cache" : "no cache at all"}: every bid and win is seen in time, and sooner by the teams it is about`, async () => {
  const w = world({ at: "2027-08-01T08:20", seed: 5 }), pool = w.mfl.league.pool.faa, roll = dice(shared ? 11 : 12), some = (l) => l[Math.floor(roll() * l.length)];
  for (let i = 0; i < 24; i++) { w.mfl.nominate(TEAMS[i % 12], pool[i], 3000); w.go(17 * MIN); }   // so somebody's time runs out about every 17 minutes the next day
  w.clock.at = ET("2027-08-02T07:30");
  let next = w.clock.at + 3 * MIN, about = [];
  const happen = (now) => {
    // half the bids come in somebody's last ten minutes
    if (now < next) return; next = now + (2 + 9 * roll()) * MIN;
    const open = [...w.mfl.truth.lots.values()].filter((l) => !l.over), last = open.filter((l) => l.since + l.clock - now < 9 * MIN && l.since + l.clock - now > MIN), l = last.length && roll() < 0.7 ? some(last) : some(open);
    if (!l) return; const by = some(TEAMS.filter((x) => x !== l.leader)); about = last.includes(l) ? [l.leader] : []; w.mfl.bid(by, l.player, l.price + 1000 + 1000 * Math.floor(3 * roll()));
  };
  happen.about = () => { const top = w.mfl.truth.log.find((x) => /^AUCTION/.test(x.type)); if (top.type === "AUCTION_WON") return [top.franchise]; const x = about; about = []; return x; };
  const out = await watched(w, { devices: 24, until: ET("2027-08-02T15:00"), happen, cache: shared ? cacheOn(w.clock) : null, latency: 300 });
  t.ok(out.things.length > 40, `${out.things.length} things happened`); t.ok(out.things.filter((x) => x.who.length).length >= 12, `${out.things.filter((x) => x.who.length).length} of them about somebody close`);
  t.deepEqual(out.missing, Array(24).fill(0));
  const eight = ET("2027-08-02T08:00"), day = out.late.filter((x) => x.at >= eight), worst = (l) => Math.max(...l.map((x) => x.ms));
  t.ok(day.length > 800); t.ok(worst(day) <= MOST.usual, `at most ${worst(day)} ms`); t.ok(worst(day.filter((x) => x.sooner)) <= MOST.sooner, `the teams it is about: at most ${worst(day.filter((x) => x.sooner))} ms`);
  t.ok(worst(out.late.filter((x) => x.at < eight)) <= MOST.night);
  // and it is well under one question every 30 seconds
  t.ok(out.polls < 24 * 7 * 120 * 0.8, `${out.polls} questions`);
});
test("the draft: every pick is seen in time, and sooner by the team on the clock and the next two", async () => {
  const w = world({ at: "2027-05-30T12:00", event: "draft" }), roll = dice(8), rookies = w.mfl.league.pool.draft; let next = w.clock.at + 2 * MIN, about = [];
  const happen = (now) => {
    if (now < next) return; next = now + (0.3 + 5 * roll()) * MIN; const left = w.mfl.truth.slots.filter((s) => !s.player); if (!left.length) return;
    about = left.slice(1, 3).map((s) => s.team); const s = left[0], ok = w.mfl.pick(s.team, rookies[72 - left.length], `${s.round}.${String(s.pick).padStart(2, "0")}`, s.team); t.ok(ok.ok);
  };
  happen.about = () => about;
  const out = await watched(w, { devices: 24, until: w.clock.at + 3 * HOUR, happen, cache: cacheOn(w.clock), latency: 300 }), worst = (l) => Math.max(...l.map((x) => x.ms));
  t.ok(out.things.length > 50); t.deepEqual(out.missing, Array(24).fill(0)); t.ok(worst(out.late) <= MOST.usual, `${worst(out.late)}`); t.ok(worst(out.late.filter((x) => x.sooner)) <= MOST.sooner, `${worst(out.late.filter((x) => x.sooner))}`);
  t.ok(out.polls < 24 * 3 * 180 * 0.7, `${out.polls} questions`);
});

test("a clock running out: the teams on that player are named from ten minutes before until MFL has had half an hour to record him, day and night", async () => {
  for (const [from, night] of [["2027-08-01T14:00", false], ["2027-08-01T03:30", true]]) {
    const w = world({ at: from }), [p1, p2] = w.mfl.league.pool.faa; w.mfl.nominate("0001", p1, 3000); w.go(MIN); w.mfl.bid("0002", p1, 9000); const closes = w.clock.at + 24 * HOUR; w.go(5 * HOUR); w.mfl.nominate("0004", p2, 3000);
    const ask = async (at) => { w.clock.at = at; return (await w.rooms("GET", "faa/board")).body.readAgain; };   // MFL records nothing here: tick is never called
    t.deepEqual((await ask(closes - 11 * MIN - (night ? 5 * MIN : 0))).soonerFor, { teams: [], players: [] });
    // a page that would be away when the ten minutes begin is told already
    const edge = await ask(closes - 10 * MIN - 20 * SEC); t.ok(edge.in >= 20 * SEC); t.deepEqual(edge.soonerFor.teams, ["0001", "0002"]);
    for (let at = closes - 10 * MIN; at < closes + 30 * MIN; at += 97 * SEC) {
      const r = await ask(at); t.deepEqual(r.soonerFor, { teams: ["0001", "0002"], players: [p1] }); t.ok(r.sooner <= (night ? READ_EVERY.night + 6 * SEC : 25 * SEC), `${r.sooner} ms at ${new Date(at).toISOString()}`);
    }
    t.deepEqual((await ask(closes + 31 * MIN)).soonerFor, { teams: [], players: [] });
  }
});
test("the event opens, and the draft ends: nobody is sent past the opening, and everybody is sent away for longer once nothing can change", async () => {
  for (const [event, opens] of [["draft", "2027-05-30T12:00"], ["era", "2027-05-31T06:00"], ["faa", "2027-07-31T12:00"]]) {
    const w = world({ event, at: opens }), open = w.clock.at;
    for (const before of [30 * HOUR, 3 * HOUR, 62 * MIN, 8 * MIN, 100 * SEC, 30 * SEC, 3 * SEC]) { w.clock.at = open - before; const r = (await w.rooms("GET", `${event}/board`)).body.readAgain; t.ok(r.in <= READ_EVERY.night + 6 * SEC); if (before <= 100 * SEC) t.ok(w.clock.at + r.in <= Math.max(open, w.clock.at) + (event === "era" ? READ_EVERY.night : 50 * SEC)); }
  }
  for (const [event, opens] of [["draft", "2027-05-30T12:00"], ["faa", "2027-07-31T12:00"]]) {   // at rest, until an hour before: everybody is back for the next read, five minutes on, not the one after
    const w = world({ event, at: opens }); w.go(-70 * MIN); const at = w.clock.at; await w.rooms("GET", `${event}/board`); w.go(100 * SEC); const r = (await w.rooms("GET", `${event}/board`)).body.readAgain, due = w.clock.at + r.in - at - READ_EVERY.night; t.equal(r.in, r.sooner); t.ok(due >= 0 && due <= 5 * SEC, `${event}: ${due / SEC}`);
  }
  const w = world({ at: "2027-05-30T12:00", event: "draft" }), rookies = w.mfl.league.pool.draft;
  t.deepEqual((await w.rooms("GET", "draft/board")).body.readAgain.soonerFor.teams, [...new Set(w.mfl.truth.slots.slice(0, 3).map((s) => s.team))].sort());
  w.mfl.truth.slots.forEach((s, i) => w.mfl.pick(s.team, rookies[i], `${s.round}.${String(s.pick).padStart(2, "0")}`, s.team)); w.go(MIN);
  const done = (await w.rooms("GET", "draft/board")).body.readAgain; t.deepEqual(done.soonerFor, { teams: [], players: [] }); t.equal(done.in, READ_EVERY.night);
});

test("twenty-four pages at the same instant while MFL is slow: one read, and the rest are back within six seconds and see it", async () => {
  const w = world(), [p1] = w.mfl.league.pool.faa, cache = cacheOn(w.clock); await w.rooms("GET", "faa/board", { cache }); w.mfl.nominate("0001", p1, 5000); w.go(READ_EVERY.day);
  let let_go; const held = new Promise((ok) => { let_go = ok; }), slow = w.again({ read: async (s, a, b) => { if (a === "transactions") await held; return w.mfl.read(a, b); } }), before = mflReads(w);
  const all = Array.from({ length: 24 }, () => slow("GET", "faa/board?since=1", { cache })); await new Promise((ok) => setTimeout(ok, 20)); w.go(1500); let_go();
  const got = (await Promise.all(all)).map((r) => r.body), fresh = got.filter((b) => b.version === 2), early = got.filter((b) => b.version === 1);
  t.equal(mflReads(w) - before, 1); t.equal(fresh.length, 1); t.equal(early.length, 23); t.ok(early.every((b) => b.readAgain.in <= 6 * SEC && b.readAgain.sooner === b.readAgain.in));
  // the one that did the reading is sent back first, at the moment the next is due
  t.equal(w.clock.at + fresh[0].readAgain.sooner, w.clock.at - 1500 + READ_EVERY.day);
  w.go(4000); const back = await w.rooms("GET", "faa/board?since=1", { cache }); t.equal(back.body.version, 2, "an old answer was not kept"); t.ok(back.body.readAgain.in > 30 * SEC);
});
test("a page that takes no notice, asking four times a second: MFL is read no more, nothing more is written, and it sees the same board", async () => {
  const play = async (every) => {
    const w = world(), [p1, p2] = w.mfl.league.pool.faa, cache = cacheOn(w.clock), end = w.clock.at + 20 * MIN; let r, n = 0, bids = 0; w.mfl.nominate("0001", p1, 3000); await w.rooms("GET", "faa/board", { cache });
    for (let next = 0; w.clock.at < end; w.go(250)) { const left = end - w.clock.at; if (left % (5 * MIN) === 0 && left < 20 * MIN) w.mfl[bids++ ? "bid" : "nominate"](TEAMS[bids + 2], p2, 3000 * bids); if (w.clock.at < next) continue; r = (await w.rooms("GET", "faa/board", { cache })).body; n++; next = w.clock.at + (every || r.readAgain.sooner); }
    return { n, reads: mflReads(w), wrote: wrote(w), board: r.board.records, version: r.version };
  };
  const good = await play(0), rude = await play(250); t.ok(rude.n > 50 * good.n); t.deepEqual(rude.board, good.board); t.equal(rude.version, good.version); t.equal(good.board.length, 4);
  t.ok(rude.reads <= 20 * 3 + 1, `${rude.reads} reads in 20 minutes`); t.ok(rude.wrote <= good.wrote + 8, `${rude.wrote} and ${good.wrote}`);
});
test("a page that comes back hours late, after the clock ran out: the first answer is the whole truth, and an old screen can't act on the past", async () => {
  const w = world(), [p1, p2] = w.mfl.league.pool.faa, cache = cacheOn(w.clock); w.mfl.nominate("0001", p1, 5000); w.mfl.nominate("0004", p2, 5000); const old = (await w.rooms("GET", "faa/board", { cache })).body;
  w.go(HOUR); w.mfl.bid("0002", p2, 20000); w.go(23 * HOUR + MIN); w.mfl.tick(); const sent = w.mfl.truth.arrivals.length;
  const bid = (player, amount, id) => w.rooms("POST", "faa/requests", { as: "0003", cache, body: { id, kind: "bid", player, amount } });
  const gone = await bid(p1, 9000, "late-bid-1"); t.equal(gone.body.request.step, "refused"); const low = await bid(p2, 2000, "late-bid-2"); t.equal(low.body.request.step, "refused"); t.equal(w.mfl.truth.arrivals.length, sent, "nothing left");
  const now = (await w.rooms("GET", `faa/board?since=${old.version}`, { cache })).body; t.equal(now.status, "ok"); t.deepEqual(now.board.records.filter((r) => r[1] === "W").map((r) => [r[2], r[3]]), [["0001", p1]]); t.equal(now.mflReadAt <= w.clock.at && w.clock.at - now.mflReadAt < READ_EVERY.day, true);
});
test("the shared cache never holds an answer past the next read, or one from before a read that has just finished somewhere else", async () => {
  const w = world(), [p1, p2] = w.mfl.league.pool.faa, cache = cacheOn(w.clock); await w.rooms("GET", "faa/board", { cache }); w.mfl.nominate("0001", p1, 5000); w.go(READ_EVERY.day - 2 * SEC); t.equal((await w.rooms("GET", "faa/board", { cache })).body.version, 1); w.go(2 * SEC + 100); t.equal((await w.rooms("GET", "faa/board", { cache })).body.version, 2, "the read was due");
  // a read under way in another city, with a cache of its own
  w.mfl.nominate("0002", p2, 5000); w.go(READ_EVERY.day); let let_go; const held = new Promise((ok) => { let_go = ok; }), away = w.again({ read: async (s, a, b) => { if (a === "transactions") await held; return w.mfl.read(a, b); } })("GET", "faa/board", { cache: cacheOn(w.clock) });
  await new Promise((ok) => setTimeout(ok, 20)); w.go(500); t.equal((await w.rooms("GET", "faa/board", { cache })).body.version, 2); let_go(); await away; w.go(SEC); t.equal((await w.rooms("GET", "faa/board", { cache })).body.version, 3, "the one before was not kept");
});
test("an owner who has just acted sees it in the receipt and the own view at once, and on the shared board with everyone else, at its next read", async () => {
  const w = world(), [p1] = w.mfl.league.pool.faa, cache = cacheOn(w.clock); w.mfl.nominate("0001", p1, 3000); const v = (await w.rooms("GET", "faa/board", { cache })).body.version; w.go(1000);
  const r = await w.rooms("POST", "faa/requests", { as: "0003", cache, body: { id: "my-bid-0001", kind: "bid", player: p1, amount: 9000 } }); t.equal(r.body.request.step, "confirmed"); t.equal(r.body.readAgain, null);
  t.deepEqual((await w.rooms("GET", "faa/mine", { as: "0003", cache })).body.maximums, { [p1]: 9000 }); t.equal((await w.rooms("GET", `faa/board?since=${v}`, { cache })).body.status, "no_change");
  w.go(READ_EVERY.day - 1000); const next = (await w.rooms("GET", `faa/board?since=${v}`, { cache })).body; t.equal(next.version, v + 1); t.equal(next.board.records.at(-1)[2], "0003");
  // and after a check
  w.mfl.next("delayed"); w.go(1000); const d = await w.rooms("POST", "faa/requests", { as: "0004", cache, body: { id: "my-bid-0002", kind: "bid", player: p1, amount: 19000 } }); t.equal(d.body.request.step, "not_confirmed");
  const v2 = (await w.rooms("GET", "faa/board", { cache })).body.version; w.go(500); w.mfl.deliver(); const c = await w.rooms("POST", "requests/my-bid-0002/check", { as: "0004", cache, body: {} }); t.equal(c.body.request.code, "team_bid_seen");
  t.equal((await w.rooms("GET", `faa/board?since=${v2}`, { cache })).body.status, "no_change"); w.go(READ_EVERY.day); t.equal((await w.rooms("GET", `faa/board?since=${v2}`, { cache })).body.status, "ok");
});
test("nothing anyone can see moves when an owner presses: the same looks at the board, with presses between them and without, are the same to the byte", async () => {
  const start = () => { const w = world(), [p1, p2, p3] = w.mfl.league.pool.faa, cache = cacheOn(w.clock); w.mfl.nominate("0003", p1, 9000); w.mfl.nominate("0001", p2, 5000); return { w, p1, p2, p3, cache, seen: [] }; };
  let n = 0; const press = (x, as, body, way) => { if (way) x.w.mfl.next(way); return x.w.rooms("POST", "faa/requests", { as, cache: x.cache, body: { id: `twin-${String(++n).padStart(6, "0")}`, ...body } }).then((r) => r.body.request); };
  const quietly = start(), pressed = start(), steps = [
    (x) => press(x, "0003", { kind: "bid", player: x.p1, amount: 30000 }), (x) => press(x, "0003", { kind: "bid", player: x.p1, amount: 45000 }, "never"), (x) => press(x, "0002", { kind: "bid", player: x.p2, amount: 299000 }), (x) => press(x, "0004", { kind: "bid", player: x.p2, amount: 7000 }, "never"),
    async (x) => { const id = `twin-${String(n).padStart(6, "0")}`, r = await x.w.rooms("POST", `requests/${id}/check`, { as: "0004", cache: x.cache, body: {} }); await x.w.rooms("GET", "faa/mine", { as: "0004", cache: x.cache }); return r.body.request || { step: "nothing to check" }; }, (x) => press(x, "0008", { kind: "nominate", player: x.p3, amount: 1500 }), ];
  const look = async (x) => { const from = x.w.mfl.truth.reads.length, r = await x.w.rooms("GET", "faa/board", { cache: x.cache }); x.seen.push(JSON.stringify(r)); x.seen.push(JSON.stringify([...x.cache.kept])); x.seen.push(x.w.mfl.truth.reads.slice(from).join()); for (const table of ["room_board", "room_reader", "room_events"]) x.seen.push(JSON.stringify(x.w.db.raw.prepare(`SELECT * FROM ${table}`).all())); };
  const words = []; await press(pressed, "0002", { kind: "bid", player: pressed.p2, amount: 299000 });   // the first press comes before anybody has looked
  for (let i = 0; i < 90; i++) for (const x of [quietly, pressed]) { await look(x); x.w.go(3000); if (x === pressed && i % 5 === 2) words.push((await steps[(i - 2) / 5 % steps.length](x)).step); x.w.go(1000); }
  t.ok(words.includes("confirmed") && words.includes("refused") && words.includes("not_confirmed"), words.join()); t.equal(quietly.seen.length, pressed.seen.length); quietly.seen.forEach((v, i) => t.equal(pressed.seen[i], v));
  t.ok(new Set(quietly.seen.filter((_, i) => i % 6 === 0).map((v) => JSON.parse(v).body.mflReadAt)).size > 10, "and it did go on being read");
});
test("a nomination a request saw, and the commissioner then took back: once it is off the shared board, the next request goes through", async () => {
  const w = world(), [p1, p2, p3] = w.mfl.league.pool.faa, ask = (as, id, player) => w.rooms("POST", "faa/requests", { as, body: { id, kind: "nominate", player, amount: 1000 } }).then((r) => r.body.request), version = async () => (await w.rooms("GET", "faa/board")).body;
  w.mfl.nominate("0001", p1, 1000); await version(); t.equal((await ask("0003", "taken-00001", p2)).step, "confirmed"); const at = w.clock.at; w.go(READ_EVERY.day); t.ok((await version()).board.records.some((r) => r[3] === p2)); w.go(1000);
  w.mfl.truth.log.splice(w.mfl.truth.log.findIndex((x) => x.transaction.startsWith(p2)), 1); w.mfl.dropLot(p2); t.equal((await ask("0004", "taken-00002", p3)).code, "not_checked", "still on the board"); while ((await version()).board.records.some((r) => r[3] === p2)) w.go(READ_EVERY.day);
  t.ok(w.clock.at - at < 5 * MIN); t.equal((await ask("0004", "taken-00003", p3)).step, "confirmed");
});
test("another owner's press doesn't move this owner's receipt, and a list behind what a request has just seen is not acted on", async () => {
  const w = world(), [p1, p2] = w.mfl.league.pool.faa, ask = (as, id, body) => w.rooms("POST", "faa/requests", { as, body: { id, ...body } }).then((r) => r.body.request), receipt = async () => (await w.rooms("GET", "requests/mine-000001", { as: "0003" })).body.request;
  w.mfl.nominate("0001", p1, 3000); await w.rooms("GET", "faa/board"); w.mfl.next("delayed"); await ask("0003", "mine-000001", { kind: "bid", player: p1, amount: 9000 }); const was = await receipt(); w.mfl.deliver(); w.go(1000);
  t.equal((await ask("0004", "their-00001", { kind: "nominate", player: p2, amount: 1000 })).step, "confirmed"); t.deepEqual(await receipt(), was); w.go(READ_EVERY.day); await w.rooms("GET", "faa/board"); t.equal((await receipt()).code, "team_bid_seen", "at the scheduled read");
  // the shared board hasn't had this nomination, and another request has: a server that doesn't show it is behind, five minutes on or an hour
  const p3 = w.mfl.league.pool.faa[2], p4 = w.mfl.league.pool.faa[3]; t.equal((await ask("0005", "third-00001", { kind: "nominate", player: p3, amount: 1000 })).step, "confirmed"); for (const wait of [1000, HOUR]) { w.go(wait); w.mfl.behind(1); t.equal((await ask("0006", `fourth-${wait}`, { kind: "nominate", player: p4, amount: 1000 })).code, "not_checked"); w.mfl.steady(); }
  t.equal((await ask("0006", "fourth-last", { kind: "nominate", player: p4, amount: 1000 })).step, "confirmed");
});
test("a request that is open: its own team is told to look again soon, nobody else is told anything", async () => {
  const w = world(), [p1] = w.mfl.league.pool.faa; w.mfl.nominate("0001", p1, 3000); await w.rooms("GET", "faa/board"); w.mfl.next("never");
  const r = await w.rooms("POST", "faa/requests", { as: "0003", body: { id: "open-one-01", kind: "bid", player: p1, amount: 9000 } }); t.equal(r.body.request.step, "not_confirmed"); const soon = { in: PACE.request, id: "open-one-01", check: false }; t.deepEqual(r.body.readAgain, soon);
  t.deepEqual((await w.rooms("GET", "requests/open-one-01", { as: "0003" })).body.readAgain, soon); t.deepEqual((await w.rooms("GET", "faa/mine", { as: "0003" })).body.readAgain, soon);
  t.equal((await w.rooms("GET", "faa/mine", { as: "0004" })).body.readAgain, null); t.deepEqual((await w.rooms("GET", "faa/board")).body.readAgain.soonerFor, { teams: [], players: [] });
  // done as told, it is settled as soon as the rule for "not made" allows: two checks, from two minutes on, twenty seconds apart. Nothing is sent again
  const from = w.clock.at; let now = r.body, checks = 0;
  while (now.readAgain) { t.equal(now.readAgain.id, "open-one-01"); w.go(now.readAgain.in); if (now.readAgain.check) checks++; now = (await w.rooms(now.readAgain.check ? "POST" : "GET", `requests/open-one-01${now.readAgain.check ? "/check" : ""}`, { as: "0003", body: {} })).body; }
  t.equal(now.request.step, "not_made"); t.equal(checks, 2); t.equal(w.clock.at - from, 140 * SEC); t.equal(w.mfl.truth.arrivals.length, 0);
});
test("which of a team's open requests to look at next, and how", () => {
  const row = { id: "a", by_team: "0003", team: "0003", step: "not_confirmed", code: "unclear", raised: 0, made_at: 0, sent_at: 1000, clear_at: null }, at = (now, ...rows) => receiptAgain(rows, now, "0003");
  t.deepEqual(at(5000, row), { in: 10000, id: "a", check: false }); t.deepEqual(at(115000, row), { in: 6000, id: "a", check: true }); t.deepEqual(at(121000, { ...row, clear_at: 121000 }), { in: 10000, id: "a", check: false }); t.deepEqual(at(136000, { ...row, clear_at: 121000 }), { in: 5000, id: "a", check: true });
  t.deepEqual(at(121000, row), { in: 10000, id: "a", check: true }); t.deepEqual(at(10 * MIN, row), { in: MIN, id: "a", check: true }, "one nobody can settle isn't asked about every ten seconds for ever");
  t.deepEqual(at(5000, { ...row, raised: 1 }), { in: 10000, id: "a", check: false }); t.deepEqual(at(5000, { ...row, code: "refused_unread" }), { in: 10000, id: "a", check: true });
  t.deepEqual(at(5000, { ...row, step: "sending" }), { in: 10000, id: "a", check: false }); t.deepEqual(at(5000, { ...row, by_team: "0008" }), { in: 10000, id: null, check: false }, "the commissioner's, for this team");
  for (const step of ["confirmed", "refused", "not_made", "on_mfl"]) t.equal(at(5000, { ...row, step }), null); t.equal(at(61000, { ...row, step: "checking", sent_at: null }), null, "it stopped, and nothing was sent"); t.equal(at(5000), null);
  t.deepEqual(at(115000, { ...row, id: "b", sent_at: 110000 }, row).id, "a");
});
test("only added to: every field the pages already read is still there, and the time says nothing the board doesn't", async () => {
  const w = world(), [p1] = w.mfl.league.pool.faa; w.mfl.nominate("0001", p1, 47000); w.go(1000); w.mfl.bid("0002", p1, 9000); w.clock.at += 23 * HOUR + 55 * MIN;
  const keys = async (path, as, more = {}) => Object.keys((await w.rooms("GET", path, { as, ...more })).body).sort(), base = ["asOf", "behind", "event", "league_id", "mflReadAt", "ok", "season", "status", "version"];
  t.deepEqual(await keys("faa/board"), [...base, "board", "changedAt", "readAgain"].sort()); t.deepEqual(await keys("faa/board?since=1"), [...base, "readAgain"].sort());
  t.deepEqual(await keys("faa/mine", "0003"), ["actions", "asOf", "event", "league_id", "maximums", "maximumsRead", "ok", "readAgain", "season", "status", "team", "version", "waiting", "yourPushes"]);
  const b = (await w.rooms("GET", "faa/board")).body; t.deepEqual(b.readAgain.soonerFor, { teams: ["0001"], players: [p1] }, "the losing bidder is not named"); t.deepEqual(Object.keys(b.readAgain), ["in", "sooner", "soonerFor"]);
  t.deepEqual(closeOnes("faa", { event: b.board.event, records: b.board.records }, w.clock.at).map((c) => c.teams), [["0001"]]);
  const off = world({ level: "" }); t.ok(!("readAgain" in (await off.rooms("GET", "faa/board")).body));
});
await run("live rooms: when to ask again");
