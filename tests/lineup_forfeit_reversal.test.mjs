// A forfeited pick traded on MFL's own site: the worker reverses the WHOLE trade,
// switching MFL commissioner lockout off for it and back on after, and replies in
// the trade's #transactions thread tagging both owners (Keith 2026-10-12).
//   node tests/lineup_forfeit_reversal.test.mjs
//
// Everything here runs against a fake MFL (exports, the Abilities Setup page, the
// trade imports) and a fake Discord. No real trade, pick, setting or message.
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeD1, applyMigrations } from "./fixtures/d1_sqlite.mjs";
await import("./fixtures/register_md_loader.mjs");
const LK = await import("../worker/src/mfl_lockout.js");
const RV = await import("../worker/src/lineup_forfeit_reversal.js");
const F = await import("../worker/src/lineup_forfeits.js");
const { executeCommishTwoPartyTrade } = await import("../worker/src/trade_3way.js");

const SEASON = 2026, L = "74598";
const LINEUP = ["0129_lineup_compliance.sql", "0149_lineup_sat_announce_log.sql", "0171_lineup_rulings.sql", "0172_lineup_pick_reservation_state.sql"];
const db = () => { const d = makeD1({}); applyMigrations(d, LINEUP); return d; };
const quiet = console.error; console.error = () => {};

// ═════════════════════ the Abilities Setup page (fake) ═════════════════════
// Modeled on Keith's screenshot: a grid of per-franchise ability checkboxes, then
// "Commissioner Abilities — Commissioner Lockout: (o) No … (o) Yes …", then Save.
function abilitiesHtml(state) {
  const box = (name) => `<td><input type="checkbox" name="${name}" value="1"${state.boxes[name] ? " checked" : ""}></td>`;
  const rows = ["0001", "0002"].map((f) => `<tr><td>Team ${f}</td>${box(`ABIL_${f}_TRADE`)}${box(`ABIL_${f}_HOME`)}</tr>`).join("");
  const radio = (v, text) => `<input type="radio" name="COMMISH_LOCKOUT" value="${v}"${state.lockout === v ? " checked" : ""}> ${text}<br>`;
  return `<html><body><form method="POST" action="/2026/options">
    <input type="hidden" name="L" value="${state.league}"><input type="hidden" name="O" value="93">
    <table>${rows}</table>
    <table><tr><th>Commissioner Abilities</th></tr><tr><td>Commissioner Lockout:</td><td>
      ${radio("N", "No, the commissioner will have the ability to view pending owner-initiated transactions.")}
      ${radio("Y", "Yes, the commissioner will not have the ability to view pending owner-initiated transactions.")}
    </td></tr></table>
    <input type="submit" name="SAVE" value="SAVE ABILITIES"></form></body></html>`;
}
function fakeAbilitiesSite(state, { clobber = false } = {}) {
  const posts = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(String(url));
    if ((init.method || "GET") === "POST") {
      const body = new URLSearchParams(init.body);
      posts.push([...body]);
      state.lockout = body.get("COMMISH_LOCKOUT") || state.lockout;
      for (const k of Object.keys(state.boxes)) state.boxes[k] = body.getAll(k).includes("1");
      if (clobber && posts.length === 1) state.boxes.ABIL_0002_HOME = !state.boxes.ABIL_0002_HOME; // MFL changed something else
      return { ok: true, status: 200, text: async () => "saved" };
    }
    if (u.pathname.endsWith("/logout") && u.searchParams.get("BECOME") === "0000") return { ok: true, status: 200, headers: new Headers(), text: async () => "" };   // commissioner switch
    if (u.pathname.endsWith("/options") && u.searchParams.get("O") === "93") return { ok: true, status: 200, text: async () => abilitiesHtml(state) };
    throw new Error("unexpected " + url);
  };
  return { fetchImpl, posts };
}
const ENV = { MFL_COOKIE: "commish-cookie", MFL_APIKEY: "k" };

test("snapshots never show session-like values; fingerprints ignore only the lockout radio when asked", async () => {
  const html = abilitiesHtml({ league: L, lockout: "Y", boxes: { ABIL_0001_TRADE: true, ABIL_0001_HOME: false, ABIL_0002_TRADE: true, ABIL_0002_HOME: false } })
    .replace('<input type="hidden" name="O" value="93">', '<input type="hidden" name="O" value="93"><input type="hidden" name="MFL_USER_ID" value="aGVsbG9oZWxsb2hlbGxvaGVsbG8=">');
  const snap = await LK.snapshotPage(ENV, { season: SEASON, leagueId: L, page: "abilities", fetchImpl: async () => ({ ok: true, status: 200, text: async () => html }) });
  const sid = snap.fields.find(([k]) => k === "MFL_USER_ID")[1];
  t.match(sid, /^sha256:[0-9a-f]{12}$/); t.doesNotMatch(JSON.stringify(snap), /aGVsbG9oZWxsb2hl/);
  const flipped = html.replace('value="Y" checked', 'value="Y"').replace('value="N">', 'value="N" checked>');
  const snap2 = await LK.snapshotPage(ENV, { season: SEASON, leagueId: L, page: "abilities", fetchImpl: async () => ({ ok: true, status: 200, text: async () => flipped }) });
  t.notEqual(snap.digest, snap2.digest); t.equal(snap.digest_except_lockout, snap2.digest_except_lockout);
});

test("lockout page: finds exactly the Commissioner Lockout pair and the full form", () => {
  const p = LK.parseAbilitiesPage(abilitiesHtml({ league: L, lockout: "Y", boxes: { ABIL_0001_TRADE: true, ABIL_0001_HOME: false, ABIL_0002_TRADE: true, ABIL_0002_HOME: false } }));
  t.equal(p.ok, true);
  t.deepEqual(p.lockout, { name: "COMMISH_LOCKOUT", yesValue: "Y", noValue: "N", current: "Yes" });
  t.deepEqual(p.form.fields, [["L", L], ["O", "93"], ["ABIL_0001_TRADE", "1"], ["ABIL_0002_TRADE", "1"], ["COMMISH_LOCKOUT", "Y"], ["SAVE", "SAVE ABILITIES"]]);
  t.equal(LK.parseAbilitiesPage("<form><input type=radio name=X value=1> Yes</form>").ok, false, "no 'Commissioner Lockout' label → refuse");
  t.equal(LK.parseAbilitiesPage(`<form>Commissioner Lockout: <input type="radio" name="A" value="1"> Maybe <input type="radio" name="A" value="2" checked> Perhaps</form>`).error, "lockout_labels_unrecognised");
});

test("setLockout: flips ONLY the radio, re-sends every other field as loaded, verifies, and is a no-op when already set", async () => {
  const state = { league: L, lockout: "Y", boxes: { ABIL_0001_TRADE: true, ABIL_0001_HOME: false, ABIL_0002_TRADE: true, ABIL_0002_HOME: false } };
  const site = fakeAbilitiesSite(state);
  const off = await LK.setLockout(ENV, { season: SEASON, leagueId: L, on: false, fetchImpl: site.fetchImpl });
  const { digest_after: offDigest, ...offRest } = off;
  t.deepEqual(offRest, { ok: true, changed: true, from: "Yes", to: "No" });
  t.match(offDigest, /^[0-9a-f]{64}$/, "the page fingerprint as left");
  t.deepEqual(site.posts[0], [["L", L], ["O", "93"], ["ABIL_0001_TRADE", "1"], ["ABIL_0002_TRADE", "1"], ["COMMISH_LOCKOUT", "N"], ["SAVE", "SAVE ABILITIES"]]);
  t.deepEqual(state.boxes, { ABIL_0001_TRADE: true, ABIL_0001_HOME: false, ABIL_0002_TRADE: true, ABIL_0002_HOME: false }, "every franchise ability unchanged");
  const again = await LK.setLockout(ENV, { season: SEASON, leagueId: L, on: false, fetchImpl: site.fetchImpl });
  t.equal(again.changed, false); t.equal(site.posts.length, 1, "already off → nothing submitted");
  const stale = await LK.setLockout(ENV, { season: SEASON, leagueId: L, on: true, fetchImpl: site.fetchImpl, expectDigest: "not-the-page" });
  t.equal(stale.error, "page_differs_from_snapshot"); t.equal(site.posts.length, 1, "a stale fingerprint → nothing submitted");
  const on = await LK.setLockout(ENV, { season: SEASON, leagueId: L, on: true, fetchImpl: site.fetchImpl, expectDigest: offDigest });
  t.equal(on.ok, true); t.equal(state.lockout, "Y");
});

test("setLockout: if anything besides lockout changes, it puts the original form back and reports failure", async () => {
  const state = { league: L, lockout: "Y", boxes: { ABIL_0001_TRADE: true, ABIL_0001_HOME: false, ABIL_0002_TRADE: true, ABIL_0002_HOME: false } };
  const site = fakeAbilitiesSite(state, { clobber: true });
  const r = await LK.setLockout(ENV, { season: SEASON, leagueId: L, on: false, fetchImpl: site.fetchImpl });
  t.equal(r.ok, false); t.equal(r.error, "other_settings_changed"); t.equal(r.restored, true);
  t.equal(state.lockout, "Y", "lockout back as it was"); t.equal(state.boxes.ABIL_0002_HOME, false, "the clobbered ability restored");
  t.equal((await LK.setLockout({}, { season: SEASON, leagueId: L, on: false, fetchImpl: site.fetchImpl })).error, "no_commissioner_cookie");
});

// ═════════════════════════ the reversal (fake MFL + Discord) ═════════════════════════
// Week 6: Team 0004 forfeited its own 2027 4th. Then on MFL's own site 0004 traded
// that pick + player 111 to 0009 for player 222 and $3K cap money.
const TRADE_UNIX = 1792000000;
const RES = { holder_fid: "0004", week: 6, pick_year: 2027, pick_round: 4, original_owner: "0004", reserved_at_utc: "2026-10-12T00:00:00Z" };
function world(over = {}) {
  const w = {
    names: { "0004": "Pure Greatness", "0009": "Bear Down", "0002": "CBP" },
    rosters: { "0004": ["222", "333"], "0009": ["111", "444"] },
    picks: { "0009": [["0004", 2027, 4]], "0004": [["0004", 2027, 1]] },
    trades: [{ type: "TRADE", franchise: "0004", franchise1_gave_up: "FP_0004_2027_4,111,", franchise2: "0009", franchise2_gave_up: "222,BB_3000,", timestamp: String(TRADE_UNIX) }],
    txOk: true, ...over,
  };
  w.fetchImpl = async (url) => {
    const u = new URL(String(url)); const T = u.searchParams.get("TYPE");
    const json = (o) => ({ ok: true, status: 200, json: async () => o });
    if (T === "league") return json({ league: { franchises: { franchise: Object.entries(w.names).map(([id, name]) => ({ id, name })) } } });
    if (T === "transactions") return w.txOk ? json({ transactions: { transaction: w.trades } }) : { ok: false, status: 500, json: async () => null };
    if (T === "rosters") return json({ rosters: { franchise: Object.entries(w.rosters).map(([id, ps]) => ({ id, player: ps.map((p) => ({ id: p })) })) } });
    if (T === "futureDraftPicks") return json({ futureDraftPicks: { franchise: Object.entries(w.picks).map(([id, ps]) => ({ id, futureDraftPick: ps.map(([o, y, r]) => ({ originalPickFor: o, year: String(y), round: String(r) })) })) } });
    if (T === "draftResults") return json({ draftResults: { draftUnit: { draftPick: [] } } });
    throw new Error("unexpected " + url);
  };
  return w;
}
const THREAD_ID = String((BigInt(TRADE_UNIX * 1000 + 60000) - 1420070400000n) << 22n);
function fakeDiscord({ threads = [{ id: THREAD_ID, parent_id: RV.TRANSACTIONS_CHANNEL_DEFAULT, name: "Trade: Pure Greatness ↔ Bear Down" }] } = {}) {
  const calls = [];
  const discord = async (method, path, body) => {
    calls.push({ method, path, body });
    if (method === "GET" && path.includes("/threads/active")) return { ok: true, data: { threads } };
    if (method === "GET" && path.includes("/threads/archived")) return { ok: true, data: { threads: [] } };
    if (method === "GET") return { ok: true, data: { content: "" } };
    return { ok: true, data: { id: "999" } };
  };
  return { discord, calls, posts: () => calls.filter((c) => c.method === "POST") };
}
function harness({ w = world(), d = fakeDiscord(), execOk = true, unclear = "", lockOff = { ok: true, changed: true }, lockOn = { ok: true, changed: true }, flag = true } = {}) {
  const log = [];
  const told = [];
  const deps = {
    fetchImpl: w.fetchImpl, discord: d.discord, flagImpl: async () => flag,
    alertImpl: async (txt) => told.push(txt),
    resolveMentions: async (fids) => fids.map((f) => `u${f}`),
    lockout: { set: async (on, digest) => { log.push(on ? "lockout_on" : "lockout_off"); (deps.digests ||= []).push(digest); return on ? lockOn : lockOff; }, inspect: async () => ({ ok: true, lockout: "Yes" }) },
    execTrade: async (args) => {
      log.push("exec"); deps.lastExec = args;
      if (!execOk) return { ok: false, step: "accept", error: "MFL said no" };
      const lost = { ok: false, step: "accept", outcome: "unclear", tradeId: "55555", error: "no answer from MFL" };
      if (unclear === "not_seen") return lost;
      // the trade goes back on MFL
      w.rosters = { "0004": ["111", "333"], "0009": ["222", "444"] };
      w.picks = { "0004": [["0004", 2027, 1], ["0004", 2027, 4]], "0009": [] };
      return unclear ? lost : { ok: true, tradeId: "55555" };
    },
  };
  return { deps, log, told, w, d };
}
function reserve(d, state = "traded_away") {
  d.raw.prepare(`INSERT INTO ups_lineup_pick_reservations (season, league_id, holder_fid, week, pick_year, pick_round, original_owner, ownership_basis, reserved_at_utc, state) VALUES (?, ?, '0004', 6, 2027, 4, '0004', 'mfl_future_picks', '2026-10-12T00:00:00Z', ?)`).run(SEASON, L, state);
}
const call = (env, h, mode = "run", over = {}) => RV.reverseForfeitedPickTrade(env, { season: SEASON, leagueId: L, reservation: RES, owner: "0009", mode, nowUnix: TRADE_UNIX + 7200, deps: h.deps, ...over });

test("finds the one trade that moved the pick, oriented forfeiting team → holder", () => {
  const trades = RV.normalizeTrades({ transactions: { transaction: world().trades } });
  const f = RV.findTradeForPick(trades, { canonical: "FP_0004_2027_4", holder: "0004", owner: "0009", sinceUnix: 0 });
  t.deepEqual(f.trade, { unix: TRADE_UNIX, from: "0004", to: "0009", from_gave: ["FP_0004_2027_4", "111"], to_gave: ["222", "BB_3000"] });
  t.equal(RV.findTradeForPick(trades, { canonical: "FP_0004_2027_4", holder: "0004", owner: "0009", sinceUnix: TRADE_UNIX + 1 }).error, "trade_not_found", "a trade before the reservation isn't this case");
  t.equal(RV.findTradeForPick([...trades, { ...trades[0], unix: TRADE_UNIX + 5 }], { canonical: "FP_0004_2027_4", holder: "0004", owner: "0009" }).error, "pick_traded_more_than_once");
  t.equal(RV.findTradeForPick(trades, { canonical: "FP_0004_2027_4", holder: "0004", owner: "0002" }).error, "trade_parties_mismatch");
});

test("preview writes nothing: plan, thread, lockout state, reply text with NO mention", async () => {
  const d = db(); reserve(d); const h = harness();
  const r = await call({ UPS_MFL_DB: d, DISCORD_GUILD_ID: "g" }, h, "preview");
  t.equal(r.ok, true); t.equal(r.writes, 0);
  t.deepEqual(r.plan.return_to_forfeiting_team, ["FP_0004_2027_4", "111"]);
  t.equal(r.thread.thread_id, THREAD_ID);
  t.equal(r.reply_preview, "This trade will be reversed. It included Pure Greatness's 2027 fourth-round pick, which was forfeited as a lineup-violation penalty (Week 6). Every player, pick and cap dollar goes back to its original team.");
  t.equal(h.d.posts().length, 0); t.deepEqual(h.log, []); t.equal(h.told.length, 0);
});

test("run: replies once in the thread tagging both owners → lockout off → reverse → lockout on → verified → reservation back to reserved", async () => {
  const d = db(); reserve(d); const h = harness();
  const env = { UPS_MFL_DB: d, DISCORD_GUILD_ID: "g" };
  const r = await call(env, h);
  t.equal(r.ok, true);
  t.deepEqual(h.log, ["lockout_off", "exec", "lockout_on"]);
  const post = h.d.posts();
  t.equal(post.length, 1);
  t.equal(post[0].path, `/channels/${THREAD_ID}/messages`);
  t.match(post[0].body.content, /^<@u0004> <@u0009> This trade will be reversed\./);
  t.deepEqual(post[0].body.allowed_mentions, { users: ["u0004", "u0009"], parse: [] });
  t.deepEqual({ from: h.deps.lastExec.fromFid, to: h.deps.lastExec.toFid, give: h.deps.lastExec.give, receive: h.deps.lastExec.receive, raw: h.deps.lastExec.mflTokens },
    { from: "0009", to: "0004", give: ["FP_0004_2027_4", "111"], receive: ["222", "BB_3000"], raw: true });
  t.deepEqual(h.deps.lastExec.returnForfeited, { canonical: "FP_0004_2027_4", toFid: "0004" });
  // The note MFL keeps on the reversing trade says plainly what happened and why.
  t.equal(h.deps.lastExec.commentTag, RV.reversalNote({ holderName: "Pure Greatness", ownerName: "Bear Down", pick: { year: 2027, round: 4 }, week: RES.week, tradeUnix: TRADE_UNIX }));
  t.match(h.deps.lastExec.commentTag, /^TRADE REVERSED by the commissioner \(UPS lineup rule G3\): this undoes the \w{3} \d{1,2} trade between Pure Greatness and Bear Down\. It included Pure Greatness's 2027 fourth-round pick, which was forfeited as a lineup-violation penalty \(Week \d+\) and cannot be traded\. Every player, pick and cap dollar goes back to its original team\.$/);
  t.equal(h.deps.lastExec.comments, "");
  const row = d.raw.prepare("SELECT * FROM ups_lineup_forfeit_reversals").get();
  t.equal(row.state, "reversed"); t.equal(row.lockout_turned_off, 1); t.equal(row.lockout_restored, 1); t.equal(row.mfl_trade_id, "55555"); t.equal(row.discord_message_id, "999");
  t.equal(d.raw.prepare("SELECT state FROM ups_lineup_pick_reservations").get().state, "reserved", "the pick is with its team again, still forfeited");
  t.equal(d.raw.prepare("SELECT event FROM ups_lineup_forfeit_events").get().event, "trade_reversed");
  t.match(h.told.at(-1), /^✅ Reversed the Pure Greatness\/Bear Down trade/);
  // A second run (or an overlapping one) does nothing.
  const again = await call(env, harness({ w: h.w }));
  t.equal(again.skipped, true); t.equal(again.reason, "already_reversed");
  t.deepEqual(h.deps.digests, [undefined, undefined], "no snapshot fingerprint given → none demanded (the hourly path)");
});

test("with a snapshot fingerprint: lockout off must match it, and the switch back on must match the page as left", async () => {
  const d = db(); reserve(d);
  const h = harness({ lockOff: { ok: true, changed: true, digest_after: "after-off" } });
  const r = await call({ UPS_MFL_DB: d, DISCORD_GUILD_ID: "g" }, h, "run", { expectDigest: "snap-123" });
  t.equal(r.ok, true);
  t.deepEqual(h.deps.digests, ["snap-123", "after-off"]);
});

test("never a partial reversal: an asset that moved since → held, no post, no lockout, no trade", async () => {
  const d = db(); reserve(d);
  const w = world(); w.rosters["0009"] = ["444"]; w.rosters["0007"] = ["111"]; // 0009 already traded player 111 on
  const h = harness({ w });
  const r = await call({ UPS_MFL_DB: d }, h);
  t.equal(r.held, true); t.equal(r.reason, "assets_moved"); t.deepEqual(r.moved.map((m) => m.asset), ["111"]);
  t.deepEqual(h.log, []); t.equal(h.d.posts().length, 0);
  t.match(h.told[0], /A partial reversal isn't allowed\. Nothing was changed/);
});

test("MFL refuses the reversal → lockout still switched back on, ledger 'failed', commissioner told", async () => {
  const d = db(); reserve(d); const h = harness({ execOk: false });
  const r = await call({ UPS_MFL_DB: d }, h);
  t.equal(r.ok, false); t.equal(r.reason, "reversal_failed");
  t.deepEqual(h.log, ["lockout_off", "exec", "lockout_on"], "lockout restored even though the trade failed");
  t.equal(d.raw.prepare("SELECT state FROM ups_lineup_forfeit_reversals").get().state, "failed");
  t.match(h.told.at(-1), /was NOT reversed: MFL refused/);
});

test("MFL never answers the reversal: where the assets are decides, and it is never called a refusal", async () => {
  { const d = db(); reserve(d); const h = harness({ unclear: "landed" }); const r = await call({ UPS_MFL_DB: d }, h);
    t.equal(r.ok, true); t.deepEqual(h.log, ["lockout_off", "exec", "lockout_on"], "sent once"); t.equal(d.raw.prepare("SELECT state FROM ups_lineup_forfeit_reversals").get().state, "reversed");
    t.equal(d.raw.prepare("SELECT state FROM ups_lineup_pick_reservations").get().state, "reserved"); }
  { const d = db(); reserve(d); const h = harness({ unclear: "not_seen" }); const r = await call({ UPS_MFL_DB: d }, h);
    t.equal(r.ok, false); t.equal(r.reason, "reversal_unconfirmed"); t.match(h.told.at(-1), /can't tell yet whether/); t.ok(!h.told.some((x) => /refused|NOT reversed/.test(x)));
    t.equal((await call({ UPS_MFL_DB: d }, h)).skipped, true, "never sent again"); }
});

test("lockout can't be switched back on → urgent DM", async () => {
  const d = db(); reserve(d); const h = harness({ lockOn: { ok: false, error: "reload_failed" } });
  await call({ UPS_MFL_DB: d }, h);
  t.ok(h.told.some((x) => /🚨 MFL lockout is still OFF/.test(x)));
});

test("lockout can't be switched off → held, nothing traded", async () => {
  const d = db(); reserve(d); const h = harness({ lockOff: { ok: false, error: "other_settings_changed", restored: true } });
  const r = await call({ UPS_MFL_DB: d }, h);
  t.equal(r.reason, "lockout_off_failed"); t.deepEqual(h.log, ["lockout_off"]);
  t.equal(d.raw.prepare("SELECT state FROM ups_lineup_forfeit_reversals").get().state, "held");
});

test("a run that died mid-way is never re-run blind: lockout switched back on, held, commissioner told", async () => {
  const d = db(); reserve(d); const h = harness();
  const env = { UPS_MFL_DB: d };
  d.raw.exec(`CREATE TABLE IF NOT EXISTS ups_lineup_forfeit_reversals (reversal_key TEXT PRIMARY KEY, league_id TEXT NOT NULL, season INTEGER NOT NULL, holder_fid TEXT NOT NULL, owner_fid TEXT NOT NULL, week INTEGER, pick TEXT NOT NULL, trade_unix INTEGER NOT NULL, state TEXT NOT NULL, lease_until_unix INTEGER, plan_json TEXT, discord_thread_id TEXT, discord_message_id TEXT, mfl_trade_id TEXT, lockout_turned_off INTEGER NOT NULL DEFAULT 0, lockout_restored INTEGER NOT NULL DEFAULT 0, error TEXT, created_at_utc TEXT NOT NULL, updated_at_utc TEXT NOT NULL)`);
  d.raw.prepare(`INSERT INTO ups_lineup_forfeit_reversals (reversal_key, league_id, season, holder_fid, owner_fid, week, pick, trade_unix, state, lease_until_unix, lockout_turned_off, lockout_restored, created_at_utc, updated_at_utc) VALUES (?, ?, ?, '0004', '0009', 6, 'FP_0004_2027_4', ?, 'executing', ?, 1, 0, 'x', 'x')`)
    .run(`${L}|${SEASON}|${TRADE_UNIX}|0004|0009`, L, SEASON, TRADE_UNIX, TRADE_UNIX);
  const r = await call(env, h);
  t.equal(r.reason, "interrupted"); t.deepEqual(h.log, ["lockout_on"], "relock only — no trade");
  t.match(h.told[0], /was interrupted\. It was NOT retried/);
});

test("switch off → nothing read, nothing written; the test league never posts or DMs", async () => {
  const d = db(); reserve(d);
  const off = harness({ flag: false });
  t.equal((await call({ UPS_MFL_DB: d }, off)).reason, "reversal_disabled"); t.deepEqual(off.log, []);
  t.equal((await call({ UPS_MFL_DB: d }, harness({ flag: false }), "run", { leagueId: RV.TEST_LEAGUE_ID })).reason, "reversal_disabled", "the test league needs the switch too");
  const tl = harness({ flag: true });
  const r = await call({ UPS_MFL_DB: d }, tl, "run", { leagueId: RV.TEST_LEAGUE_ID });
  t.equal(r.ok, true);
  t.deepEqual(tl.log, ["lockout_off", "exec", "lockout_on"]);
  t.equal(tl.d.calls.length, 0, "no Discord call at all"); t.equal(tl.told.length, 0, "no DM");
  t.equal(tl.deps.lastExec.cookieAuth, true, "the test league trades with the commissioner cookie (MFL keys are per league)");
});

test("the backstop lets ONLY that pick go back to the team that forfeited it", async () => {
  const d = db(); reserve(d);
  const env = { UPS_MFL_DB: d, MFL_APIKEY: "k" };
  const sent = [];
  const realFetch = globalThis.fetch;
  // a small MFL: the offer it takes is the offer it lists (the bot accepts only an offer it has read back with exactly these terms)
  let offer = null; const reads = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url), f = new URLSearchParams((init && init.body) || "");
    if (u.includes("TYPE=pendingTrades")) { reads.push(u); const body = { pendingTrades: { pendingTrade: offer } }; return { ok: true, status: 200, text: async () => JSON.stringify(body), json: async () => body }; }
    sent.push(u);
    if (u.includes("tradeProposal")) offer = { trade_id: "77777", offeringteam: f.get("FRANCHISE_ID"), offeredto: f.get("OFFEREDTO"), will_give_up: f.get("WILL_GIVE_UP") + ",", will_receive: f.get("WILL_RECEIVE") + "," };
    return { ok: true, status: 200, text: async () => (u.includes("tradeProposal") ? '{"TradeID":"77777"}' : "<status>OK</status>") };
  };
  try {
    const back = await executeCommishTwoPartyTrade(env, { leagueId: L, year: SEASON, fromFid: "0009", toFid: "0004", give: ["FP_0004_2027_4", "111"], receive: ["222"], mflTokens: true, returnForfeited: { canonical: "FP_0004_2027_4", toFid: "0004" }, commentTag: "[x]" });
    t.equal(back.ok, true); t.equal(sent.length, 2, "propose + accept");
    t.ok(sent.every((u) => /APIKEY=k/.test(u)), "real league: APIKEY");
    sent.length = 0;
    const ck = await executeCommishTwoPartyTrade({ ...env, MFL_COOKIE: "c" }, { leagueId: "25625", year: SEASON, fromFid: "0001", toFid: "0002", give: ["111"], receive: ["222"], mflTokens: true, cookieAuth: true });
    t.equal(ck.ok, true); t.ok(sent.length === 2 && sent.every((u) => !/APIKEY/.test(u)) && !/APIKEY/.test(reads[1]), "test league: cookie, no APIKEY in the URL");
    sent.length = 0;
    const elsewhere = await executeCommishTwoPartyTrade(env, { leagueId: L, year: SEASON, fromFid: "0009", toFid: "0002", give: ["FP_0004_2027_4"], receive: ["555"], mflTokens: true, returnForfeited: { canonical: "FP_0004_2027_4", toFid: "0004" } });
    t.equal(elsewhere.step, "pick_forfeited"); t.equal(sent.length, 0, "to anyone else: refused before MFL");
    const noExempt = await executeCommishTwoPartyTrade(env, { leagueId: L, year: SEASON, fromFid: "0009", toFid: "0004", give: ["FP_0004_2027_4"], receive: ["222"], mflTokens: true });
    t.equal(noExempt.step, "pick_forfeited", "without the reversal's exemption: refused");
  } finally { globalThis.fetch = realFetch; }
});

test("the hourly forfeit check hands a native trade of a reserved pick to the reversal", async () => {
  const d = db(); reserve(d, "reserved");
  const w = world();
  const realFetch = globalThis.fetch;
  globalThis.fetch = w.fetchImpl;
  const seen = [];
  try {
    const out = await F.reconcileForfeitedPicks({ UPS_MFL_DB: d }, { season: SEASON, leagueId: L, alertImpl: async () => {}, ownerDmImpl: async () => {},
      reverseImpl: async (a) => { seen.push(a); return { ok: false, held: true, reason: "reversal_disabled" }; } });
    t.equal(out.results[0].state, "traded_away");
    t.deepEqual(out.results[0].reversal, { ok: false, reason: "reversal_disabled" });
    t.equal(seen[0].owner, "0009"); t.equal(seen[0].mode, "run");
    t.deepEqual({ h: seen[0].reservation.holder_fid, y: seen[0].reservation.pick_year, r: seen[0].reservation.pick_round }, { h: "0004", y: 2027, r: 4 });
  } finally { globalThis.fetch = realFetch; }
});

// ═════════════════════ Trades Setup (test league only) ═════════════════════
function tradesHtml(st) {
  const sel = (name, opts, cur) => `<select name="${name}">${opts.map((o) => `<option value="${o}"${o === cur ? " selected" : ""}>${o}</option>`).join("")}</select>`;
  return `<form method="POST" action="/2026/csetup"><input type="hidden" name="L" value="25625"><input type="hidden" name="C" value="TRADES">
    Future Draft Picks: number of future years ${sel("FUTURE_YEARS", ["0", "1", "2"], st.years)}
    Picks per round ${sel("FUTURE_PICKS", ["1", "2"], st.perRound)}
    Trade deadline <input type="text" name="DEADLINE" value="${st.deadline}">
    <input type="submit" name="SAVE" value="Save Trades Setup"></form>`;
}
function fakeTradesSite(st, { clobber = false } = {}) {
  const posts = [];
  return { posts, fetchImpl: async (url, init = {}) => {
    if ((init.method || "GET") === "POST") {
      const b = new URLSearchParams(init.body); posts.push([...b]);
      st.years = b.get("FUTURE_YEARS"); st.perRound = b.get("FUTURE_PICKS"); st.deadline = b.get("DEADLINE");
      if (clobber && posts.length === 1) st.deadline = "changed";
      return { ok: true, status: 200, text: async () => "ok" };
    }
    if (String(url).includes("BECOME=0000")) return { ok: true, status: 200, headers: new Headers(), text: async () => "" };   // commissioner switch
    if (String(url).includes("C=TRADES")) return { ok: true, status: 200, text: async () => tradesHtml(st) };
    throw new Error("unexpected " + url);
  } };
}

test("Trades Setup: changes ONLY the named field, refuses unknown fields, restores the page if anything else moved", async () => {
  const st = { years: "0", perRound: "1", deadline: "11/24" };
  const site = fakeTradesSite(st);
  const r = await LK.setPageFields(ENV, { season: SEASON, leagueId: "25625", page: "trades", changes: { FUTURE_YEARS: "1" }, fetchImpl: site.fetchImpl });
  t.equal(r.ok, true); t.deepEqual(r.before, [["FUTURE_YEARS", "0"]]); t.deepEqual(r.after, [["FUTURE_YEARS", "1"]]);
  t.deepEqual(site.posts[0], [["L", "25625"], ["C", "TRADES"], ["FUTURE_YEARS", "1"], ["FUTURE_PICKS", "1"], ["DEADLINE", "11/24"], ["SAVE", "Save Trades Setup"]]);
  t.deepEqual(st, { years: "1", perRound: "1", deadline: "11/24" });
  t.equal((await LK.setPageFields(ENV, { season: SEASON, leagueId: "25625", page: "trades", changes: { NOPE: "1" }, fetchImpl: site.fetchImpl })).error, "unknown_fields");
  const snap = await LK.snapshotPage(ENV, { season: SEASON, leagueId: "25625", page: "trades", fetchImpl: site.fetchImpl });
  t.deepEqual(snap.fields.find(([k]) => k === "FUTURE_YEARS"), ["FUTURE_YEARS", "1"]);
  // Stop-if-different: a fingerprint from before the change no longer matches → no write.
  const posted = site.posts.length;
  const stale = await LK.setPageFields(ENV, { season: SEASON, leagueId: "25625", page: "trades", changes: { FUTURE_YEARS: "0" }, fetchImpl: site.fetchImpl, expectDigest: "0".repeat(64) });
  t.equal(stale.error, "page_differs_from_snapshot"); t.equal(site.posts.length, posted, "nothing submitted");
  const ok2 = await LK.setPageFields(ENV, { season: SEASON, leagueId: "25625", page: "trades", changes: { FUTURE_YEARS: "0" }, fetchImpl: site.fetchImpl, expectDigest: snap.digest });
  t.equal(ok2.ok, true, "the current fingerprint lets the restore through"); t.equal(st.years, "0");
  const st2 = { years: "0", perRound: "1", deadline: "11/24" };
  const bad = fakeTradesSite(st2, { clobber: true });
  const r2 = await LK.setPageFields(ENV, { season: SEASON, leagueId: "25625", page: "trades", changes: { FUTURE_YEARS: "1" }, fetchImpl: bad.fetchImpl });
  t.equal(r2.error, "other_settings_changed"); t.equal(r2.restored, true); t.deepEqual(st2, { years: "0", perRound: "1", deadline: "11/24" });
});

// ═════════════ the production league can't be targeted (real worker routes) ═════════════
const worker = (await import("../worker/src/index.js")).default;
test("the supervised-test harness is gone: its routes 404; a real-league run needs confirm + the switch", async () => {
  const d = db();
  // YEAR: the operator pin. An /admin write that names no season otherwise reads the ACTIVE season from MFL (#1237),
  // which this stub doesn't model.
  const env = { UPS_MFL_DB: d, COMMISH_API_KEY: "admin-key", MFL_COOKIE: "c", MFL_APIKEY: "k", LINEUP_FORFEIT_REVERSAL_ENABLED: "0", YEAR: "2026" };
  const mflUrls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => { mflUrls.push(String(u)); return { ok: true, status: 200, text: async () => "", json: async () => ({}) }; };
  const hit = async (method, path, body) => {
    const res = await worker.fetch(new Request(`https://w.test${path}`, { method, headers: { "X-COMMISH-APIKEY": "admin-key", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil() {}, passThroughOnException() {} });
    const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch (_) {}
    return { status: res.status, json };
  };
  try {
    for (const [m, p] of [["POST", "/admin/mfl/lockout"], ["POST", "/admin/test-league/trade"], ["GET", "/admin/test-league/settings-snapshot?page=trades"], ["POST", "/admin/test-league/settings-set"], ["POST", "/admin/test-league/forfeit-check"], ["POST", "/admin/test-league/mfl-call"]]) {
      const r = await hit(m, `${p}${p.includes("?") ? "&" : "?"}L=74598`, m === "GET" ? undefined : { league_id: "25625", on: false, page: "trades", changes: { FUTURE_YEARS: "1" }, expect_digest: "x", kind: "import", method: "POST", params: { TYPE: "fcfsWaiver" } });
      t.equal(r.status, 404, `${p} is gone`);
    }
    t.equal(mflUrls.length, 0, "nothing reached MFL");
    t.equal((await hit("POST", "/admin/lineup/forfeit-reversal?L=74598", { league_id: "25625", mode: "run", holder_fid: "0004", owner_fid: "0009", pick_year: 2027, pick_round: 4 })).json.error, "confirm_required", "even the test league needs confirm now");
    t.equal((await hit("POST", "/admin/lineup/forfeit-reversal?L=74598", { league_id: "25625", mode: "run", confirm: "reverse", holder_fid: "0004", owner_fid: "0009", pick_year: 2027, pick_round: 4 })).json.error, "expect_digest_required", "…and the snapshot fingerprint");
    const off = await hit("POST", "/admin/lineup/forfeit-reversal?L=74598", { league_id: "74598", mode: "run", confirm: "reverse", holder_fid: "0004", owner_fid: "0009", pick_year: 2027, pick_round: 4 });
    t.equal(off.json.reason, "reversal_disabled", "the production switch (off) stops it");
    t.equal(mflUrls.length, 0, "…before any MFL call");
  } finally { globalThis.fetch = realFetch; }
});

await run("lineup_forfeit_reversal");
console.error = quiet;
