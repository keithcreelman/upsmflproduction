// The live rooms' own view, requests and switch (worker/src/live_rooms/): who may do what, every rule on a fresh read, one send for each request whatever happens, and
// what is left behind when a server, the database or MFL stops half way. Offline: a made-up MFL and SQLite in memory.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { madeUpMfl, madeUpLeague } from "./fixtures/made_up_mfl.mjs";
import { database, roomsWith, switchOn, poolAdd, dropAdd, ET, CALENDAR_2027, LEAGUE } from "./fixtures/live_rooms_kit.mjs";
console.warn = () => {};
const MIN = 60000, HOUR = 60 * MIN, AT = { faa: ET("2027-07-31T12:01"), era: ET("2027-05-31T06:01"), draft: ET("2027-05-30T12:01") };
let serial = 0; const newId = () => `request-${String(++serial).padStart(6, "0")}`;
function world(event = "faa", over = {}) {
  const clock = { at: AT[event] }, mfl = madeUpMfl({ now: () => clock.at, league: madeUpLeague({ seed: 11, ...(over.make || {}) }) }), db = database(CALENDAR_2027);
  if (event !== "draft") mfl.openAuction(event); switchOn(db); poolAdd(db, "2027", mfl.league.pool.era);
  const w = { clock, mfl, db, go: (ms) => { clock.at += ms; }, again: (more = {}) => roomsWith({ db, mfl, now: () => clock.at, sendWaitMs: 40, ...over, ...more }) };
  w.rooms = w.again(); w.sent = (id) => mfl.truth.arrivals.filter((a) => a.id === id).length;
  const ask = (rooms, as, body) => rooms("POST", `${event}/requests`, { as, body: { id: newId(), ...body } }).then((r) => ({ http: r.status, ...r.body, ...(r.body.request || {}), answer: r.body }));
  w.ask = (as, body, rooms = w.rooms) => ask(rooms, as, body);
  w.bid = (as, player, amount, more = {}) => w.ask(as, { kind: "bid", player, amount, ...more }); w.nominate = (as, player, amount = 1000, more = {}) => w.ask(as, { kind: "nominate", player, amount, ...more }); w.pick = (as, pick, player, more = {}) => w.ask(as, { kind: "pick", pick, player, ...more });
  w.receipt = async (as, id) => { const r = await w.rooms("GET", `requests/${id}`, { as }); return { http: r.status, ...(r.body.request || {}) }; };
  w.check = async (as, id, body = {}) => { const r = await w.rooms("POST", `requests/${id}/check`, { as, body }); return { http: r.status, ...(r.body.request || {}) }; };
  w.row = (id) => db.raw.prepare("SELECT * FROM room_requests WHERE id=?").get(id);
  w.mine = async (as) => (await w.rooms("GET", `${event}/mine`, { as })).body;
  return w;
}
const league = (w) => w.mfl.league.pool;
const byPos = (w, pool, want) => league(w)[pool].filter((id) => want.includes(w.mfl.league.players.get(id).pos));

// ── B: the owner's own view ──
test("mine: signed in only, own maximums only, and never from a team named in the request", async () => {
  const w = world(), [p1, p2] = league(w).faa;
  w.mfl.nominate("0003", p1, 21000); w.mfl.nominate("0001", p2, 33000); w.go(1000); w.mfl.bid("0002", p1, 7000);
  const out = await w.rooms("GET", "faa/mine"); t.equal(out.status, 401); t.equal("maximums" in out.body, false);
  await w.rooms("GET", "faa/board");
  const a = await w.mine("0003"); t.deepEqual(a.maximums, { [p1]: 21000 }); t.equal(a.team, "0003"); t.deepEqual(a.yourPushes, []);
  t.deepEqual((await w.mine("0002")).yourPushes, [`${Math.floor(w.clock.at / 1000)}|B|0003|${p1}|7000`]); t.deepEqual((await w.mine("0002")).maximums, {});
  const other = await w.rooms("GET", "faa/mine?franchise_id=0001&F=0001", { as: "0003" }); t.equal(other.body.team, "0003"); t.doesNotMatch(JSON.stringify(other.body), /33000/);
});
test("mine: a page that can't be read is said to be unread, never empty", async () => {
  const w = world(); for (const ownPage of [async () => null, async () => { throw new Error("x"); }, async () => ({})]) { const r = await w.again({ ownPage })("GET", "faa/mine", { as: "0003" }); t.equal(r.body.maximumsRead, false); t.equal(r.body.maximums, null); }
});
await run("live rooms: the own view");
