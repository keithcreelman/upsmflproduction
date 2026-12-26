// What an owner saves on their own account (worker/src/owner_store.js, migration 0184): the REAL worker on real SQLite; MFL stubbed at the
// edge; nothing leaves the machine.   node tests/owner_store.test.mjs
//
// The expected answers come from the commissioner's requirements: private to the owner, the commissioner included; the team is proven, never named;
// a saved scenario never changes and must be checked again when opened; two devices never overwrite each other silently; off by default.
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY } from "./fixtures/worker_harness.mjs";
import { applyMigrations } from "./fixtures/d1_sqlite.mjs";
const OS = await import("../worker/src/owner_store.js");
const RD = await import("../worker/src/rule_draft_agent.js");
const { READ_PATHS } = await import("../worker/src/desktop_reads.js");

quiet();
const LG = "74598", READ = "/api/read/saved", SAVE = "/api/saved/save", REMOVE = "/api/saved/remove";
const OWNER = "tok-O", COMMISH = "tok-A", OTHER = "tok-B";      // franchises 0003, 0008 (the commissioner's own team), 0001
const RealDate = Date;
let NOW = 0;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } };

const world = (over = {}, { migrate = true } = {}) => {
  NOW = RealDate.parse("2026-12-28T17:00:00Z");
  const env = makeWorkerEnv({ LEAGUE_ID: LG, YEAR: "2026", OWNER_STORE_TEAMS: "all", ALERT_CHOICES_TEAMS: "all", OWNER_STORE_TERMS: "", ...over });
  const db = env.UPS_MFL_DB;
  if (migrate) applyMigrations(db, ["0184_owner_private_items.sql"]);
  db.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  const mfl = makeMfl(); mfl.install();
  const auth = (tok) => (tok ? `&MFL_USER_ID=${tok}` : "");
  const w = {
    env, db, mfl, raw: db.raw,
    rows: () => db.raw.prepare("SELECT * FROM owner_private_items ORDER BY franchise_id, kind, season, item_id").all(),
    wrote: () => Number(db.raw.prepare("SELECT total_changes() AS n").get().n),
    get: (q = "", tok = OWNER) => callWorker(env, "GET", `${READ}?L=${LG}${auth(tok)}${q}`),
    save: (body, tok = OWNER, q = "") => { NOW += 1000; return callWorker(env, "POST", `${SAVE}?L=${LG}${auth(tok)}${q}`, { body }); },
    remove: (body, tok = OWNER) => { NOW += 1000; return callWorker(env, "POST", `${REMOVE}?L=${LG}${auth(tok)}`, { body }); },
    end: () => { t.equal(mfl.writes().length, 0, "nothing is ever sent to MFL"); t.equal(mfl.st.discord.length, 0, "nothing is ever posted"); mfl.restore(); },
  };
  return w;
};
const SNAP = () => ({ moves: [{ k: "cut", id: "15000" }], pk: {}, buys: [], cap: { 2027: 300000 }, team: { 15000: { n: "Player", y: [30000] } }, other: {}, held: ["2027-1-0003"], season: 2026, lim: {}, booked: null, room: 41000, res: { room: [41000] } });
const scenarioText = (snap = SNAP(), at = 1798477200000) => JSON.stringify({ at, from: "My plan", snap });
const plan = (more = {}) => ({ kind: "plan", for_season: "2027", id: "p1", name: "My plan", base_version: 0, data: '{"moves":[]}', ...more });
const scenario = (more = {}) => ({ kind: "scenario", for_season: "2027", id: "s1", name: "Cut one", base_version: 0, data: scenarioText(), ...more });
const settings = (data, base_version = 0) => ({ kind: "settings", base_version, data: JSON.stringify(data) });
const is = (r, http, reason) => { t.equal(r.status, http, r.text.slice(0, 220)); if (reason) t.equal(r.json.reason, reason); return r.json; };

// ── off ──
test("off as shipped: wrangler.toml lists no team, nothing is read from MFL to save, and nothing is stored", async () => {
  const toml = fs.readFileSync(new URL("../worker/wrangler.toml", import.meta.url), "utf8");
  for (const name of ["OWNER_STORE_TEAMS", "ALERT_CHOICES_TEAMS", "OWNER_STORE_TERMS"]) t.match(toml, new RegExp(`^${name} = ""$`, "m"));
  for (const v of ["", undefined, " ", "yes", "1", "0008,", "8", "all,0008", "0003;0008"]) {
    const w = world({ OWNER_STORE_TEAMS: v, ALERT_CHOICES_TEAMS: v });
    const r = is(await w.get(), 200); t.equal(r.enabled, false, String(v)); t.equal(r.items, undefined, "it doesn't claim nothing is saved");
    is(await w.save(settings({ a: 1 })), 403, "not_enabled"); is(await w.remove({ everything: true, confirm: OS.CONFIRM_EVERYTHING }), 403, "not_enabled");
    t.equal(w.rows().length, 0); w.end();
  }
});
test("on for one team only: the others stay off", async () => {
  const w = world({ OWNER_STORE_TEAMS: "0003", ALERT_CHOICES_TEAMS: "" });
  is(await w.save(settings({ a: 1 })), 200); is(await w.save(settings({ a: 1 }), OTHER), 403, "not_enabled");
  t.equal(is(await w.get("", OTHER), 200).enabled, false);
  is(await w.save({ kind: "alerts", base_version: 0, data: '{"injury":false}' }), 403, "not_enabled"); t.equal(is(await w.get("&kind=alerts"), 200).enabled, false);
  t.deepEqual(is(await w.get(), 200).kinds, ["plan", "scenario", "check", "watchlist", "columns", "settings"]); t.equal(w.rows().length, 1); w.end();
});

// ── whose ──
test("the team is the one MFL shows for the sign-in; one named in the request changes nothing but the refusal", async () => {
  const w = world(); is(await w.save(plan()), 200); t.deepEqual(w.rows().map((r) => r.franchise_id), ["0003"]);
  for (const more of [{ franchise_id: "0001" }, { franchiseId: "1" }, { franchise: "0008" }]) is(await w.save(plan({ id: "x", ...more })), 403, "own_team_only");
  is(await w.save(plan({ id: "x" }), OWNER, "&franchise_id=0001"), 403); is(await w.save(plan({ id: "x" }), COMMISH, "&franchise_id=0003"), 403, "own_team_only");
  is(await w.save(plan({ id: "own", franchise_id: "0003" })), 200, undefined);
  for (const tok of ["", "made-up"]) { is(await w.save(plan({ id: "x" }), tok), 401); is(await w.get("", tok), 401); is(await w.remove({ everything: true, confirm: OS.CONFIRM_EVERYTHING }, tok), 401); }
  is(await w.save(plan({ id: "x" }), "tok-x"), 403); is(await w.get("", "tok-x"), 403); is(await w.get("", "tok-commish"), 403, "own_team_only"); is(await w.save(plan({ id: "x" }), "tok-commish"), 403, "own_team_only");
  t.deepEqual(w.rows().map((r) => r.item_id), ["own", "p1"]); w.end();
});
test("the commissioner can't see, change or delete what another owner saved: not by session, by key, by name, or through the rules assistant", async () => {
  const w = world(), SECRET = "ZQX-private-plan";
  is(await w.save(scenario({ name: SECRET, data: JSON.stringify({ at: 1, from: SECRET, snap: SNAP() }) })), 200);
  is(await w.save(plan({ name: SECRET, data: JSON.stringify({ n: SECRET }) })), 200);
  const before = JSON.stringify(w.rows()), KEY = `&APIKEY=${ADMIN_KEY}`;
  for (const [tok, more] of [[COMMISH, ""], ["tok-commish", ""], ["", KEY], [COMMISH, KEY]]) {
    for (const q of ["", "&data=1", "&franchise_id=0003&data=1", "&kind=scenario&for_season=2027&id=s1", "&franchise=0003&F=0003&FRANCHISE_ID=0003&data=1"]) {
      const r = await w.get(q + more, tok); t.ok(!r.text.includes(SECRET), `${tok} ${q}`); if (r.status === 200) t.deepEqual(r.json.items ?? [], []);
    }
    for (const fid of [undefined, "0003"]) {
      const r = await callWorker(w.env, "POST", `${REMOVE}?L=${LG}${tok ? `&MFL_USER_ID=${tok}` : ""}${more}`, { body: { everything: true, confirm: OS.CONFIRM_EVERYTHING, ...(fid ? { franchise_id: fid } : {}) } });
      t.ok(!r.text.includes(SECRET)); if (r.status === 200) t.equal(r.json.removed, 0);
    }
  }
  // a key is nobody's sign-in: the same answer as no sign-in at all, on all three routes
  for (const r of [await w.get(`&data=1${KEY}`, ""), await w.save(plan({ id: "k" }), "", KEY), await callWorker(w.env, "POST", `${REMOVE}?L=${LG}${KEY}`, { body: { everything: true, confirm: OS.CONFIRM_EVERYTHING } })]) is(r, 401);
  // the commissioner's own pages and the other owner answers
  for (const p of [...Object.values(READ_PATHS).filter((x) => x !== READ), "/admin/d1-status"]) for (const q of [`&MFL_USER_ID=${COMMISH}`, KEY]) t.ok(!(await callWorker(w.env, "GET", `${p}?L=${LG}&YEAR=2026&player_id=15000${q}`)).text.includes(SECRET), p);
  // the rules assistant may query the league's tables, and must not see this one however it is written
  for (const q of ["SELECT * FROM owner_private_items", 'select body from "OWNER_private_items" limit 1', "SELECT * FROM [owner_private_items]", "WITH a AS (SELECT * FROM main.`owner_private_items`) SELECT * FROM a"]) {
    const r = await RD.runGuardedSql(w.env, q); t.equal(r.ok, false, q); t.match(r.error, /private/); }
  t.equal((await RD.runGuardedSql(w.env, "SELECT COUNT(*) AS n FROM ups_settings")).ok, true, "other tables still can be asked");
  const listed = await RD.executeTool(w.env, "s", { name: "list_tables" }, {}); t.ok(listed.includes("ups_settings") && !listed.includes("owner_private_items"), String(listed).slice(0, 200));
  for (const table of ["owner_private_items", "OWNER_PRIVATE_ITEMS"]) t.deepEqual(await RD.executeTool(w.env, "s", { name: "describe_table", input: { table } }, {}), { error: "that table is private to its owner" });
  t.equal(JSON.stringify(w.rows()), before); t.equal(is(await w.get(), 200).items.length, 2); w.end();
});
test("only this league, and only its active season's sign-in", async () => {
  const w = world();
  t.equal((await callWorker(w.env, "POST", `${SAVE}?L=25625&MFL_USER_ID=${OWNER}`, { body: plan() })).status, 403);
  t.equal((await callWorker(w.env, "GET", `${READ}?L=25625&MFL_USER_ID=${OWNER}`)).status, 403);
  t.equal((await w.save(plan(), OWNER, "&YEAR=2025")).status, 403); t.equal(w.rows().length, 0);
  for (const y of ["2025", "2028", "27", ""]) is(await w.save(plan({ for_season: y })), 400); is(await w.save(plan({ for_season: "2026" })), 200); w.end();
});
test("a franchise that changes hands: the new owner starts empty and can't reach the last one's items; an unreadable setting closes everything", async () => {
  const w = world(); is(await w.save(scenario()), 200); is(await w.save(settings({ theme: "dark" })), 200);
  w.env.OWNER_STORE_TERMS = "0011:3, 0003:2";
  t.deepEqual(is(await w.get("&data=1"), 200).items, []); is(await w.get("&kind=scenario&for_season=2027&id=s1"), 404, "not_found");
  t.equal(is(await w.remove({ everything: true, confirm: OS.CONFIRM_EVERYTHING }), 200).removed, 0); is(await w.save(settings({ theme: "light" })), 200); t.equal(w.rows().length, 3);
  w.env.OWNER_STORE_TERMS = "0011:2"; t.equal(is(await w.get(), 200).items.length, 2);
  for (const bad of ["0003", "3:2", "0003:0", "0003:2,0003:1", "0003:2;", "0003:x"]) { w.env.OWNER_STORE_TERMS = bad; is(await w.get(), 503, "store_closed"); is(await w.save(settings({ a: 2 })), 503, "store_closed"); is(await w.remove({ everything: true, confirm: OS.CONFIRM_EVERYTHING }), 503); }
  t.equal(w.rows().length, 3); w.end();
});

// ── saved scenarios ──
test("a scenario comes back exactly as it was saved, marked to be checked again, and never changes", async () => {
  const w = world(), text = `{ "at": 1798477200000,  "note": "“cap” 🏈 \\u0000 L", "l": 25625, "league": "99999", "season": 2031, "franchise_id": "0001", "snap": ${JSON.stringify(SNAP())} }`;
  const s = is(await w.save(scenario({ data: text })), 200); t.deepEqual([s.saved, s.changed, s.item.needs_check], [true, true, true]);
  const back = is(await w.get("&kind=scenario&for_season=2027&id=s1"), 200); t.equal(back.item.data, text, "byte for byte"); t.equal(back.item.needs_check, true); t.equal(back.season, "2026");
  t.ok(is(await w.get("&data=1"), 200).items[0].needs_check); t.equal(is(await w.get(), 200).items[0].data, undefined, "a list carries no contents");
  const before = JSON.stringify(w.rows());
  for (const more of [{ data: scenarioText() }, { name: "Another name", data: text }]) for (const base_version of [0, s.item.version]) { const r = is(await w.save(scenario({ ...more, base_version })), 409, "never_changes"); t.equal(r.current.data, text); }
  t.equal(JSON.stringify(w.rows()), before);
  // changing the live plan it came from doesn't touch it, and the other way round
  is(await w.save(plan({ id: "s1" })), 200); is(await w.remove({ kind: "plan", for_season: "2027", id: "s1", base_version: w.rows().find((r) => r.kind === "plan").version }), 200);
  t.equal(JSON.stringify(w.rows()), before); w.end();
});
test("a scenario without everything it was based on isn't kept", async () => {
  const w = world();
  for (const part of ["moves", "pk", "buys", "cap", "team", "other", "held", "season", "lim", "booked", "room", "res"]) { const snap = SNAP(); delete snap[part]; is(await w.save(scenario({ data: scenarioText(snap) })), 400, "bad_contents"); }
  is(await w.save(scenario({ data: JSON.stringify({ snap: SNAP() }) })), 400, "bad_contents"); is(await w.save(scenario({ data: JSON.stringify({ at: 1 }) })), 400, "bad_contents"); is(await w.save(scenario({ name: "  " })), 400);
  t.equal(w.rows().length, 0); w.end();
});
test("a check belongs to a scenario that is there, never changes, and goes when the scenario goes; a neighbor's checks stay", async () => {
  const w = world(), check = (of, id, data = '{"found":[]}', season = "2027") => ({ kind: "check", for_season: season, of, id, base_version: 0, data });
  is(await w.save(check("s1", "c1")), 409, "scenario_missing");
  const s = is(await w.save(scenario()), 200); is(await w.save(scenario({ id: "s12" })), 200); is(await w.save(scenario({ id: "s1", for_season: "2026" })), 200);
  for (const c of [check("s1", "c1"), check("s1", "c2"), check("s12", "c1"), check("s1", "c1", '{"found":[]}', "2026")]) is(await w.save(c), 200);
  is(await w.save(check("s1", "c1", '{"found":[1]}')), 409, "never_changes"); is(await w.save({ ...check("s1", "c3"), of: undefined }), 400);
  const seen = is(await w.get("&kind=check&for_season=2027"), 200).items.map((i) => [i.of, i.id]); t.deepEqual(seen, [["s1", "c1"], ["s1", "c2"], ["s12", "c1"]]);
  is(await w.remove({ kind: "scenario", for_season: "2027", id: "s1", base_version: s.item.version + 1 }), 409, "changed_elsewhere"); t.equal(w.rows().length, 7, "a refused removal takes nothing, its checks included");
  t.equal(is(await w.remove({ kind: "scenario", for_season: "2027", id: "s1", base_version: s.item.version }), 200).removed, 3);
  t.deepEqual(w.rows().map((r) => `${r.kind} ${r.season} ${r.item_id}`), ["check 2026 s1.c1", "check 2027 s12.c1", "scenario 2026 s1", "scenario 2027 s12"]); w.end();
});

// ── two devices ──
test("two devices: the second save is refused with what is there now, and nothing is overwritten", async () => {
  const w = world(), v1 = is(await w.save(settings({ theme: "dark" })), 200).item.version;
  const v2 = is(await w.save(settings({ theme: "light" }, v1)), 200).item.version; t.ok(v2 > v1);
  const r = is(await w.save(settings({ theme: "hc" }, v1)), 409, "changed_elsewhere"); t.equal(r.saved, false); t.equal(r.current.data, '{"theme":"light"}'); t.equal(r.current.version, v2);
  is(await w.save(settings({ theme: "hc" })), 409, "changed_elsewhere"); t.equal(w.rows()[0].body, '{"theme":"light"}');
  is(await w.save(settings({ theme: "hc" }, r.current.version)), 200); for (const bad of [-1, 1.5, "3", "x", {}]) is(await w.save(settings({ theme: "x" }, bad)), 400);
  // at the same instant: exactly one lands
  const p = is(await w.save(plan()), 200).item.version;
  const both = await Promise.all(["a", "b"].map((n) => w.save(plan({ data: JSON.stringify({ n }), base_version: p })))); t.deepEqual(both.map((x) => x.status).sort(), [200, 409]);
  t.equal(w.rows().find((x) => x.kind === "plan").body, JSON.stringify({ n: both[0].status === 200 ? "a" : "b" }));
  const fresh = await Promise.all(["a", "b"].map((n) => w.save(plan({ id: "new", data: JSON.stringify({ n }) })))); t.deepEqual(fresh.map((x) => x.status).sort(), [200, 409]); w.end();
});
test("the other device's save lands between this one's look and its save: it is kept, and this one is told", async () => {
  const w = world(), v = is(await w.save(settings({ n: 0 })), 200).item.version, prepare = w.db.prepare.bind(w.db); let between = null;
  w.db.prepare = (sql) => { if (between && /^\s*(INSERT|UPDATE|DELETE)/.test(sql)) { const go = between; between = null; go(); } return prepare(sql); };
  between = () => w.raw.exec(`UPDATE owner_private_items SET body = '{"n":"theirs"}', version = ${v + 1}`);
  const r = is(await w.save(settings({ n: "mine" }, v)), 409, "changed_elsewhere"); t.equal(r.current.data, '{"n":"theirs"}'); t.equal(w.rows()[0].body, '{"n":"theirs"}');
  between = () => w.raw.exec("DELETE FROM owner_private_items"); is(await w.save(settings({ n: "mine" }, v + 1)), 409, "deleted_elsewhere"); t.equal(w.rows().length, 0);
  const s = is(await w.save(plan()), 200).item.version; between = () => w.raw.exec(`UPDATE owner_private_items SET version = ${s + 1}`);
  is(await w.remove({ kind: "plan", for_season: "2027", id: "p1", base_version: s }), 409, "changed_elsewhere"); t.equal(w.rows().length, 1); t.equal(between, null); w.end();
});
test("deleted on one device: the other's save doesn't bring it back, and an old version number never fits a new item", async () => {
  const w = world(), v = is(await w.save(settings({ a: 1 })), 200).item.version;
  is(await w.remove({ kind: "settings", base_version: v }), 200); is(await w.save(settings({ a: 2 }, v)), 409, "deleted_elsewhere"); t.equal(w.rows().length, 0);
  const again = is(await w.remove({ kind: "settings", base_version: v }), 200); t.deepEqual([again.removed, again.already], [0, true]);
  is(await w.save(settings({ a: 3 })), 200); is(await w.save(settings({ a: 2 }, v)), 409, "changed_elsewhere"); is(await w.remove({ kind: "settings", base_version: v }), 409, "changed_elsewhere");
  is(await w.remove({ kind: "settings" }), 400); t.equal(w.rows()[0].body, '{"a":3}'); w.end();
});
test("versions rise even when the clock doesn't", async () => {
  const w = world(); let v = is(await w.save(settings({ n: 0 })), 200).item.version;
  for (let n = 1; n < 4; n++) { NOW -= 5000; const next = is(await w.save(settings({ n }, v)), 200).item.version; t.ok(next > v); v = next; } w.end();
});

// ── few writes, and honest answers when something fails ──
test("the same contents again write nothing; a change writes one row", async () => {
  const w = world(), v = is(await w.save(settings({ a: 1 })), 200).item.version, n = w.wrote();
  for (const base of [v, 0, 5]) { const r = is(await w.save(settings({ a: 1 }, base)), 200); t.deepEqual([r.changed, r.item.version], [false, v]); }
  t.equal(w.wrote(), n); is(await w.save(settings({ a: 2 }, v)), 200); t.equal(w.wrote(), n + 1);
  is(await w.save(scenario()), 200); is(await w.save(scenario()), 200); t.equal(w.wrote(), n + 2); w.end();
});
test("a lost answer: saved is true when it is there, null when nobody can tell, never false for one that may have landed", async () => {
  const w = world(), prepare = w.db.prepare.bind(w.db); let mode = "";
  const wrap = (st, sql) => ({ ...st, bind: (...a) => wrap(st.bind(...a), sql), run: async () => { if (!/^\s*(INSERT|UPDATE|DELETE)/.test(sql)) return st.run(); if (mode === "lands") { await st.run(); throw new Error("lost"); } if (mode === "blind") { await st.run(); mode = "dark"; throw new Error("lost"); } if (mode === "fails") throw new Error("no"); return st.run(); },
    first: async (...a) => { if (mode === "dark") throw new Error("down"); return st.first(...a); }, all: async () => { if (mode === "dark") throw new Error("down"); return st.all(); } });
  w.db.prepare = (sql) => wrap(prepare(sql), sql);
  mode = "lands"; const ok = is(await w.save(settings({ a: 1 })), 200); t.equal(ok.saved, true); t.equal(w.rows().length, 1);
  mode = "fails"; t.equal(is(await w.save(settings({ a: 2 }, ok.item.version)), 503, "not_confirmed").saved, null);
  mode = "blind"; t.equal(is(await w.save(settings({ a: 2 }, ok.item.version)), 503, "not_confirmed").saved, null);
  mode = ""; const r = is(await w.save(settings({ a: 2 }, ok.item.version)), 200); t.equal(r.changed, false, "the retry finds it and doesn't save it twice");
  mode = "fails"; t.equal(is(await w.remove({ kind: "settings", base_version: r.item.version }), 503, "not_confirmed").saved, null);
  mode = "dark"; is(await w.get(), 503, "saved_unreadable"); t.equal(is(await w.save(settings({ a: 3 }, r.item.version)), 503, "store_unavailable").saved, false); mode = ""; w.end();
});
test("before the migration is applied: unavailable, never an empty list, and the table is never made here", async () => {
  const w = world({}, { migrate: false }), r = is(await w.get(), 503, "saved_unreadable"); t.equal(r.items, undefined); is(await w.save(settings({ a: 1 })), 503, "store_unavailable");
  t.equal(w.raw.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'owner_private_items'").get().n, 0); w.end();
});

// ── limits ──
test("how many: 8 plans and 30 scenarios a season, 200 checks; two at once can't pass the last place; another season and another owner have their own", async () => {
  const w = world();
  for (let i = 0; i < 7; i++) is(await w.save(plan({ id: `p${i}` })), 200);
  const last = await Promise.all(["x", "y"].map((id) => w.save(plan({ id })))); t.deepEqual(last.map((r) => r.status).sort(), [200, 409]); t.equal(last.find((r) => r.status === 409).json.reason, "full");
  is(await w.save(plan({ id: "z", for_season: "2026" })), 200); is(await w.save(plan({ id: "z" }), OTHER), 200);
  const p0 = w.rows().find((r) => r.item_id === "p0"); is(await w.save(plan({ id: "p0", data: '{"n":2}', base_version: p0.version })), 200);   // a full account can still change what it has
  for (let i = 0; i < 30; i++) is(await w.save(scenario({ id: `s${i}` })), 200); is(await w.save(scenario({ id: "s30" })), 409, "full");
  for (let i = 0; i < 200; i++) is(await w.save({ kind: "check", for_season: "2027", of: "s1", id: `c${i}`, base_version: 0, data: "{}" }), 200);
  is(await w.save({ kind: "check", for_season: "2027", of: "s1", id: "c200", base_version: 0, data: "{}" }), 409, "full"); w.end();
});
test("how large: the limit counts bytes, at the limit fits and one more doesn't; the account has a total; one item can't be saved all day", async () => {
  const w = world(), of = (n) => { const x = JSON.stringify({ a: "é" }), pad = n - Buffer.byteLength(x); return JSON.stringify({ a: "é" + "x".repeat(pad) }); };
  t.equal(Buffer.byteLength(of(20000)), 20000); is(await w.save({ kind: "watchlist", base_version: 0, data: of(20001) }), 413, "too_large"); is(await w.save({ kind: "watchlist", base_version: 0, data: of(20000) }), 200);
  is(await w.save({ kind: "watchlist", base_version: 0, data: "x".repeat(300000) }), 413, "too_large");
  // fill the account to just under its total, then one more
  const put = w.raw.prepare("INSERT INTO owner_private_items VALUES ('74598','0003',1,'scenario','2020',?,1,'n',?,'d',1,'x','{}')"); put.run("big", OS.MOST_BYTES - 20000 - 10);
  is(await w.save(plan({ data: JSON.stringify({ a: "123" }) })), 409, "full"); is(await w.save(plan({ data: '{"a":123}' })), 200);
  const d = world(); let v = is(await d.save(settings({ n: 0 })), 200).item.version;
  for (let n = 1; n < OS.SAVES_A_DAY; n++) v = is(await d.save(settings({ n }, v)), 200).item.version;
  is(await d.save(settings({ n: -1 }, v)), 429, "too_many_saves"); t.equal(d.rows()[0].version, v); NOW += 24 * 3600 * 1000; is(await d.save(settings({ n: -1 }, v)), 200); t.equal(d.rows()[0].saves_today, 1); d.end(); w.mfl.restore();
});
test("what isn't kept: anything but a JSON object sent as text, unknown kinds, wrong names, and a sign-in", async () => {
  const w = world();
  for (const data of [{ a: 1 }, undefined, null, 5, "", "[]", "null", '"x"', "{", '{"a":"\ud800"}']) is(await w.save({ kind: "settings", base_version: 0, data }), 400);
  for (const more of [{ kind: "secrets" }, { kind: "constructor" }, { kind: "__proto__" }, { id: "a.b" }, { id: "a/b" }, { id: "" }, { id: "x".repeat(41) }, { of: "s1" }]) is(await w.save(plan(more)), 400);
  is(await w.save({ ...settings({ a: 1 }), id: "second" }), 400); is(await w.save({ ...settings({ a: 1 }), for_season: "2027" }), 400);
  is(await w.save(settings({ note: `x${OWNER}y` })), 400, "bad_contents");
  for (const body of ["not json", "[]", "null"]) t.equal((await callWorker(w.env, "POST", `${SAVE}?L=${LG}&MFL_USER_ID=${OWNER}`, { body })).status, 400);
  for (const [m, p] of [["GET", SAVE], ["PUT", SAVE], ["DELETE", REMOVE], ["POST", READ]]) t.ok([404, 405].includes((await callWorker(w.env, m, `${p}?L=${LG}&MFL_USER_ID=${OWNER}`)).status), `${m} ${p}`);
  t.equal(w.rows().length, 0); w.end();
});

// ── take it out, delete it ──
test("export has everything exactly; deleting everything needs its own words and takes only this owner's", async () => {
  const w = world(); is(await w.save(plan()), 200); is(await w.save(scenario()), 200); is(await w.save(settings({ a: 1 })), 200); is(await w.save(plan(), OTHER), 200);
  is(await w.save({ kind: "alerts", base_version: 0, data: '{"injury":false}' }), 200);
  const e = is(await w.get("&data=1"), 200); t.equal(e.format, "ups-saved/1");
  t.deepEqual(e.items.map((i) => [i.kind, i.data]).sort(), [["alerts", '{"injury":false}'], ["plan", '{"moves":[]}'], ["scenario", scenarioText()], ["settings", '{"a":1}']]);
  for (const b of [{ everything: true }, { everything: "true", confirm: OS.CONFIRM_EVERYTHING }, { everything: true, confirm: "yes" }]) is(await w.remove(b), 400, "not_confirmed"); t.equal(w.rows().length, 5);
  t.equal(is(await w.remove({ everything: true, confirm: OS.CONFIRM_EVERYTHING }), 200).removed, 4); t.deepEqual(w.rows().map((r) => r.franchise_id), ["0001"]); t.deepEqual(is(await w.get(), 200).items, []); w.end();
});

// ── alert choices ──
test("alert choices are stored and nothing more: only the ones an owner may turn off, and nothing is sent", async () => {
  const w = world(), a = (v, base_version = 0) => ({ kind: "alerts", base_version, data: JSON.stringify(v) });
  for (const bad of [{ deadline: false }, { injury: "no" }, { injury: null }, { injury: true, lineup: true }]) is(await w.save(a(bad)), 400, "bad_contents");
  is(await w.save(a({ injury: false, outbid: true })), 200); t.equal(is(await w.get("&kind=alerts&id=main"), 200).item.data, '{"injury":false,"outbid":true}');
  const users = fs.readdirSync(new URL("../worker/src/", import.meta.url)).filter((f) => f.endsWith(".js") && /ALERT_CHOICES|owner_private_items/.test(fs.readFileSync(new URL(`../worker/src/${f}`, import.meta.url), "utf8")));
  t.deepEqual(users, ["owner_store.js"], "nothing that sends an alert reads them"); w.end();
});

// ── cost ──
test("cost: every statement searches the primary key, and a save is three statements", async () => {
  const w = world(), s = is(await w.save(scenario()), 200), seen = new Set(), count = async (fn) => { w.db.log.length = 0; await fn(); const mine = w.db.log.filter((x) => /owner_private_items/.test(x.sql)); mine.forEach((x) => seen.add(x.sql)); return mine.length; };
  t.equal(await count(() => w.save(plan())), 3); const v = w.rows().find((r) => r.kind === "plan").version;
  t.equal(await count(() => w.save(plan({ base_version: v }))), 1); t.equal(await count(() => w.save(plan({ data: '{"n":1}', base_version: v }))), 3);
  for (const q of ["", "&data=1", "&kind=plan", "&kind=plan&for_season=2027&data=1", "&kind=plan&for_season=2027&id=p1"]) t.equal(await count(() => w.get(q)), 1, q);
  t.equal(await count(() => w.remove({ kind: "scenario", for_season: "2027", id: "s1", base_version: s.item.version })), 2); await count(() => w.remove({ kind: "plan", for_season: "2027", id: "p1", base_version: 1 })); await count(() => w.remove({ everything: true, confirm: OS.CONFIRM_EVERYTHING }));
  t.ok(seen.size >= 9, String(seen.size));
  for (const sql of seen) for (const { detail } of w.raw.prepare("EXPLAIN QUERY PLAN " + sql).all(...Array((sql.match(/\?/g) || []).length).fill(1))) t.ok(!/^SCAN (?!\(subquery|SUBQUERY|CONSTANT ROW)/.test(detail), `${detail} ← ${sql.replace(/\s+/g, " ").slice(0, 90)}`);
  w.end();
});

await run("owner_store");
