// UPS 2027 Trades v1 (Keith, 2026-11-26): the real app.js, lib/submit.js and lib/trades.js run against a stub page and a fake TEST worker.
// Proven: League › Trades loads the signed-in owner's offers and the trade lock; a new offer is checked, sent once and confirmed only when MFL's
// pending list shows it; an accept is reviewed first and confirmed only when the owner's MFL roster shows the players; decline and cancel are
// confirmed only when the offer is gone; nothing is sent without a tap, and every trade POST carries its own Idempotency-Key.
//   node tests/mobile2027_r13_trades_controller.test.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { finishedWeeks, LAST_COMPLETE } from "./fixtures/mobile2027/finished_weeks.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/public_reads.json"), "utf8"));
const BUILD = await import(pathToFileURL(path.join(HERE, "..", "apps", "mobile2027", "scripts", "build.mjs")).href);
const INJURY_PURE = BUILD.derivedBytes(BUILD.DERIVED[0], path.join(HERE, "fixtures/mobile2027/shared")).toString("utf8");
const read = (rel) => fs.readFileSync(path.join(SRC, rel), "utf8");
const tick = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

const ME = "0010", THEM = "0003";
const team = (fid) => FX.roster_workbench.teams.find((x) => x.franchise_id === fid);
const assetsOf = (fid) => ({ ok: true, players: team(fid).players.slice(0, 5).map((p) => ({ player_id: p.id, display: p.name, position: p.position, nfl_team: p.nfl_team, salary: p.salary, contract_year: p.years, contract_status: p.type, taxi: !!p.is_taxi, roster_status: p.status })),
  future_picks: [{ year: "2027", round: "1", original_fid: fid }, { year: "2027", round: "6", original_fid: fid }], forfeit_check: "ok" });
const COMPLIANCE = { cap: { status: "ok", rows: [{ franchise_id: ME, franchise_name: "Blake Bombers", used_after: 250000, cap_dollars: 300000, room_after: 50000, over_by: 0 }] }, roster: { status: "ok", rows: [] }, loaded_contracts: { status: "ok", executable: true, max: 5, rows: [] } };

function boot(extra) {
  const now = Math.floor(Date.now() / 1000);
  const W = { three: [], threeOff: false, offers: { incoming: [], outgoing: [] }, roster: team(ME).players.map((p) => p.id), posts: [], next: 900, holdCreate: null, refuseAccept: false };
  W.offers.incoming.push({ trade_id: "777", from_franchise_id: THEM, to_franchise_id: ME, will_give_up: team(THEM).players[0].id, will_receive: team(ME).players[0].id, message: "" });
  W.offers.outgoing.push({ trade_id: "778", from_franchise_id: ME, to_franchise_id: "0004", will_give_up: team(ME).players[1].id, will_receive: "FP_0004_2027_1" });
  const calls = [];
  const answer = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), headers: { get: () => "" } });
  const fetchFake = async (url, opts) => {
    const u = new URL(url), p = u.pathname, m = (opts && opts.method) || "GET", b = opts && opts.body ? JSON.parse(opts.body) : null;
    calls.push({ url, path: p, method: m, opts, body: b });
    if (m === "POST") W.posts.push({ path: p, key: opts.headers["Idempotency-Key"], body: b });
    if (p === "/api/me") return answer(200, { configured: true, franchise_id: ME, franchise_name: "Blake Bombers" });
    if (p === "/api/league-events") return answer(200, { ok: true, trade_lock: W.lock || { state: "upcoming", start_unix: now + 7 * 86400, end_unix: now + 40 * 86400, label: "Thu, Dec 3, 8:15 PM ET" } });
    if (p === "/api/trades/proposals" && m === "GET") return answer(200, { ok: true, incoming: W.offers.incoming, outgoing: W.offers.outgoing });
    if (p === "/api/franchise-assets") return answer(200, assetsOf(u.searchParams.get("fid")));
    if (p === "/api/trades/3way" && m === "GET") return answer(200, { ok: true, trades: W.three });
    if (p === "/api/trades/3way" && m === "POST") {
      if (W.threeOff) return answer(400, { ok: false, code: "3way_disabled", error: "3-way trades aren't turned on right now." });
      const id = "t3-" + (W.next++);
      W.three.push({ id, status: "collecting", state_view: { label: "Waiting on 2 teams", terminal: false }, permissions: { can_cancel: true, can_recheck: false },
        participants: [b.initiator, b.team_b, b.team_c], movements: b.movements.map((x) => ({ from: { fid: x.from }, to: { fid: x.to }, assets: x.asset_tokens.map((tk) => ({ label: tk })) })) });
      return answer(200, { ok: true, trade: { id } });
    }
    if (p === "/api/trades/3way/respond") {
      const t3 = W.three.find((x) => x.id === b.id), mine = t3.participants.find((x) => x.fid === ME);
      if (b.action === "decline") { mine.state = "declined"; t3.status = "cancelled"; t3.state_view = { label: "Declined", terminal: true }; }
      else { mine.state = "accepted"; t3.state_view = { label: "Waiting on Pure Greatness", terminal: false }; }
      return answer(200, { ok: true, code: b.action === "decline" ? "declined" : "accepted_waiting" });
    }
    if (p === "/api/trades/3way/cancel") { const t3 = W.three.find((x) => x.id === b.id); t3.status = "cancelled"; t3.state_view = { label: "Called off", terminal: true }; t3.permissions = {}; return answer(200, { ok: true }); }
    if (p === "/api/trades/compliance-preview") return answer(200, { ok: true, compliance: COMPLIANCE });
    if (p === "/api/trades/proposals" && m === "POST") {
      if (W.holdCreate) await W.holdCreate;
      const L = b.payload.teams[0], R = b.payload.teams[1], net = L.traded_salary_adjustment_k - R.traded_salary_adjustment_k;
      const tok = (side, n) => side.selected_assets.map((a) => (a.type === "PLAYER" ? a.player_id : a.pick_key)).concat(n > 0 ? ["BB_" + n * 1000] : []);
      W.offers.outgoing.push({ trade_id: String(W.next++), from_franchise_id: ME, to_franchise_id: b.to_franchise_id, will_give_up: tok(L, net).join(","), will_receive: tok(R, -net).join(",") });
      return answer(201, { ok: true, mode: "direct_mfl" });
    }
    if (p === "/api/trades/proposals/action") {
      const tid = b.trade_id;
      if (b.action === "preview") return answer(200, { ok: true, compliance: COMPLIANCE, cap_ack: null });
      if (b.action === "accept") {
        if (W.refuseAccept) return answer(409, { ok: false, error: "That trade is no longer pending on MFL." });
        const o = W.offers.incoming.find((x) => x.trade_id === tid); W.offers.incoming = W.offers.incoming.filter((x) => x.trade_id !== tid);
        W.roster.push(...o.will_give_up.split(",")); return answer(200, { ok: true });
      }
      if (b.action === "COUNTER") {
        const o = W.offers.incoming.find((x) => x.trade_id === tid); W.offers.incoming = W.offers.incoming.filter((x) => x.trade_id !== tid);
        const P = b.counter_offer.payload, L = P.teams[0], R = P.teams[1], net = L.traded_salary_adjustment_k - R.traded_salary_adjustment_k;
        const tok = (side, n) => side.selected_assets.map((x) => (x.type === "PLAYER" ? x.player_id : x.pick_key)).concat(n > 0 ? ["BB_" + n * 1000] : []);
        W.offers.outgoing.push({ trade_id: String(W.next++), from_franchise_id: ME, to_franchise_id: o.from_franchise_id, will_give_up: tok(L, net).join(","), will_receive: tok(R, -net).join(",") });
        return answer(200, { ok: true });
      }
      if (b.action === "reject") { W.offers.incoming = W.offers.incoming.filter((x) => x.trade_id !== tid); return answer(200, { ok: true }); }
      if (b.action === "revoke") { W.offers.outgoing = W.offers.outgoing.filter((x) => x.trade_id !== tid); return answer(200, { ok: true }); }
    }
    if (p === "/api/mfl-export" && u.searchParams.get("TYPE") === "projectedScores") return answer(200, { projectedScores: { week: u.searchParams.get("W"), playerScore: [{ id: team(THEM).players[0].id, score: "24.5" }, { id: team(ME).players[0].id, score: "3.0" }] } });
    // Weeks 1-10 finished (12.25 a week for the incoming player), Week 11 being played
    if (p === "/api/lineup-matchups") return answer(200, { week: u.searchParams.get("W"), season: { lastCompleteWeek: LAST_COMPLETE }, matchups: {} });
    const fw = p === "/api/mfl-export" ? finishedWeeks(url, { [team(THEM).players[0].id]: [12.25, 10] }, { [team(THEM).players[0].id]: 40 }) : null;
    if (fw) return answer(200, fw);
    if (p === "/api/mfl-export" && u.searchParams.get("TYPE") === "rosters") return answer(200, { rosters: { franchise: { id: ME, player: W.roster.map((id) => ({ id })) } } });
    if (p === "/roster-workbench") return answer(200, FX.roster_workbench);
    if (p === "/api/current-lineup-week") return answer(200, FX.current_lineup_week);
    if (p === "/api/cap-penalty/preview") return answer(200, FX.cap_penalty);
    if (u.searchParams.get("TYPE") === "league") return answer(200, FX.league);
    if (u.searchParams.get("TYPE") === "weeklyResults") return answer(200, FX.weekly_results);
    return answer(404, {});
  };
  const listeners = {}, storage = { ups_mfl_user_id: "owner-token" };
  const appEl = { innerHTML: "", addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, contains: () => true, querySelector: () => null, querySelectorAll: () => [] };
  const location = { hash: "", pathname: "/m2/", search: "", href: "https://ups-test-25625.pages.dev/m2/" };
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, URL, URLSearchParams, Intl, JSON, Date, Math, Promise, Array, Object, String, Number, isFinite, parseInt, parseFloat, encodeURIComponent, Uint8Array, crypto: globalThis.crypto,
    document: { getElementById: (id) => (id === "app" ? appEl : null), documentElement: { setAttribute() {} }, activeElement: null, title: "" },
    localStorage: { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } },
    history: { state: null, pushState() {}, replaceState() {}, back() {} }, location,
  });
  // W.loseReply: the worker does the write but its reply never reaches the phone (Safari's "Load failed"); W.dropWrite: the request never arrives.
  ctx.window = ctx; ctx.self = ctx;
  ctx.fetch = async (url, opts) => {
    const post = opts && opts.method === "POST" && !/compliance-preview/.test(url) && !(opts.body && /"action":"preview"/.test(opts.body));
    if (post && W.dropWrite) { W.dropWrite--; throw new TypeError("Load failed"); }
    const r = await fetchFake(url, opts);
    if (post && W.loseReply) { W.loseReply--; throw new TypeError("Load failed"); }
    return r;
  };
  ctx.matchMedia = () => ({ matches: false, addEventListener() {} });
  ctx.addEventListener = () => {};
  vm.runInContext(INJURY_PURE, ctx);
  for (const f of ["config.js", "lib/format.js", "lib/contract.js", "lib/reviewed_names.js", "lib/adjust.js", "lib/model.js", "lib/roster.js", "lib/planner.js", "lib/coverage.js", "lib/data.js", "lib/recorded.js", "lib/photo.js", "lib/sample.js", "lib/clubhist.js", "lib/ranks.js", "lib/complete.js", "lib/boxlog.js", "lib/statranks.js", "lib/tabviews.js", "lib/breakdown.js", "lib/plcard.js", "lib/views.js", "lib/submit.js", "lib/tradeimpact.js", "lib/trades.js", "app.js"]) {
    vm.runInContext(read(f), ctx, { filename: f });
    if (f === "config.js") Object.assign(ctx.UPS2027_CONFIG, { data: "live", leagueId: "25625", workerBase: "https://ups-test.keith-creelman.workers.dev" }, extra || {});
  }
  const click = async (attrs) => { const el = { getAttribute: (k) => (k in attrs ? attrs[k] : null) }; (listeners.click || []).forEach((fn) => fn({ target: { closest: () => el } })); await tick(); };
  const type = async (id, value) => { (listeners.input || []).forEach((fn) => fn({ target: { id, value } })); await tick(2); };
  const typeCap = async (attrs, value, done) => {
    const el = { value, classList: { contains: (c) => c === "trcapin" }, getAttribute: (k) => (k in attrs ? attrs[k] : null) };
    (listeners.input || []).forEach((fn) => fn({ target: el }));
    if (done) { (listeners.change || []).forEach((fn) => fn({ target: el })); await new Promise((r) => setTimeout(r, 300)); }
    await tick(4);
  };
  return { W, calls, click, type, typeCap, html: () => appEl.innerHTML };
}

test("Team › Trades (Keith 2026-11-28): the owner's offers and the lock load; nothing is POSTed until a tap", async () => {
  const a = boot(); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  const tx = text(a.html());
  t.match(tx, /To you · 1/); t.match(tx, /You sent · 1/); t.match(tx, /Trades lock Thu, Dec 3, 8:15 PM ET\./);
  t.match(a.html(), /data-act="trreview" data-v="777"/); t.match(a.html(), /data-act="trreview" data-v="778"/); t.match(a.html(), /data-act="trpropose"/);
  const off = a.calls.find((c) => c.path === "/api/trades/proposals"); t.equal(new URL(off.url).searchParams.get("MFL_USER_ID"), "owner-token"); t.equal(new URL(off.url).searchParams.get("franchise_id"), ME);
  t.equal(a.W.posts.length, 0, "reads only");
});

test("New offer: pick a team and players (round 6 off), check, send once; confirmed when MFL's pending list shows the offer", async () => {
  const a = boot(); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await a.click({ "data-act": "trpropose" }); await a.click({ "data-act": "trteams", "data-v": "to" }); await a.click({ "data-act": "trteampick", "data-v": THEM }); await tick(20);
  await a.click({ "data-act": "trnote" }); t.match(a.html(), /id="trnote"/, "the note opens on a tap");
  const mine = team(ME).players[2].id, theirs = team(THEM).players[1].id;
  await a.click({ "data-act": "trpick", "data-fid": ME }); await a.click({ "data-act": "trtoggle", "data-v": "P_" + mine }); await a.click({ "data-act": "trclose" });
  await a.click({ "data-act": "trpick", "data-fid": THEM }); await a.click({ "data-act": "trtoggle", "data-v": "P_" + theirs });
  t.match(a.html(), /data-v="FP_0003_2027_6" aria-pressed="false" disabled/, "round 6 can't be picked in the sheet");
  await a.click({ "data-act": "trclose" });
  t.doesNotMatch(a.html(), /data-act="trsend"/, "not checked: no Send");
  await a.click({ "data-act": "trsend" }); t.equal(a.W.posts.length, 0, "a Send tap on a disabled button sends nothing");
  await a.type("trnote", "Let's deal");
  await a.click({ "data-act": "trcheck" }); await tick(20);
  t.equal(a.W.posts.length, 1); t.equal(a.W.posts[0].path, "/api/trades/compliance-preview");
  t.match(text(a.html()), /Cap space Blake Bombers — \$50K after/); t.match(a.html(), /data-act="trsend">Send offer/);
  a.W.holdCreate = new Promise((r) => { a.W.releaseCreate = r; });
  await a.click({ "data-act": "trsend" }); await a.click({ "data-act": "trsend" });   // a second tap while sending
  a.W.releaseCreate(); await tick(40);
  const creates = a.W.posts.filter((p) => p.path === "/api/trades/proposals");
  t.equal(creates.length, 1, "sent once");
  const body = creates[0].body;
  t.equal(body.from_franchise_id, ME); t.equal(body.to_franchise_id, THEM); t.equal(body.message, "Let's deal");
  t.deepEqual(body.payload.teams[1].selected_assets.map((x) => x.asset_id), ["P_" + theirs], "round 6 was never selectable");
  t.match(text(a.html()), /Offer sent Confirmed on MFL\./);
  await a.click({ "data-act": "resultok" }); t.match(text(a.html()), /You sent · 2/, "back on the list, with the new one");
  t.equal(new Set(a.W.posts.map((p) => p.key)).size, a.W.posts.length, "every POST had its own key");
});

test("Accept: reviewed first, confirmed only when the owner's MFL roster shows the player; a refusal says why and changes nothing", async () => {
  const a = boot(); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await a.click({ "data-act": "traccept" }); t.equal(a.W.posts.length, 0, "no accept without a review");
  await a.click({ "data-act": "trreview", "data-v": "777" }); await tick(20);
  t.deepEqual(a.W.posts.map((p) => p.body.action), ["preview"]);
  t.match(a.html(), /data-act="traccept">Accept/); t.match(text(a.html()), /Cap space/);
  await a.click({ "data-act": "traccept" }); await tick(20);
  t.deepEqual(a.W.posts.map((p) => p.body.action), ["preview"], "D6: Accept asks first; nothing sent yet");
  t.match(a.html(), /role="alertdialog"[^>]*><h2 id="trc-t">Accept this trade\?<\/h2><p>You get [^<]+\. You give [^<]+\.<\/p><button class="rmok" data-act="tracceptgo">Accept<\/button><button class="btn blk" data-act="trconfback">Back<\/button>/);
  await a.click({ "data-act": "trconfback" }); t.equal(a.W.posts.length, 1, "Back sends nothing"); t.match(a.html(), /data-act="traccept">Accept/, "Back returns to the same review");
  t.doesNotMatch(a.html(), /alertdialog/);
  await a.click({ "data-act": "traccept" }); await a.click({ "data-act": "tracceptgo" }); await tick(40);
  t.deepEqual(a.W.posts.map((p) => p.body.action), ["preview", "accept"]);
  t.match(text(a.html()), /Trade accepted Confirmed on MFL\./);
  t.ok(a.calls.some((c) => c.path === "/api/mfl-export" && new URL(c.url).searchParams.get("TYPE") === "rosters"), "the roster was read back");
  const b = boot(); await tick(60); b.W.refuseAccept = true;
  await b.click({ "data-act": "nav", "data-v": "team" }); await b.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await b.click({ "data-act": "trreview", "data-v": "777" }); await tick(20); await b.click({ "data-act": "traccept" }); await b.click({ "data-act": "tracceptgo" }); await tick(30);
  t.match(text(b.html()), /Trade NOT accepted Nothing changed on MFL\. Why: That trade is no longer pending on MFL\./);
});

test("Decline with a note, and Cancel: each confirmed only when the offer is gone from MFL's list", async () => {
  const a = boot(); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await a.click({ "data-act": "trdecline", "data-v": "777" }); await a.type("trdeclnote", "too rich");
  await a.click({ "data-act": "trdeclinego" }); await tick(30);
  t.equal(a.W.posts[0].body.action, "reject"); t.equal(a.W.posts[0].body.message, "too rich");
  t.match(text(a.html()), /Offer declined Confirmed on MFL\./);
  await a.click({ "data-act": "resultok" });
  await a.click({ "data-act": "trcancel", "data-v": "778" }); t.match(text(a.html()), /Cancel this offer\?/);
  await a.click({ "data-act": "trcancelgo" }); await tick(30);
  t.equal(a.W.posts[1].body.action, "revoke"); t.match(text(a.html()), /Offer canceled Confirmed on MFL\./);
});

test("3 teams: pick both teams, add assets, flip one's destination, check, send; it shows under 3-team and can be cancelled; a refusal says why", async () => {
  const a = boot(); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await a.click({ "data-act": "trpropose" }); await a.click({ "data-act": "trmode", "data-v": "3" });
  await a.click({ "data-act": "trteams", "data-v": "b" }); await a.click({ "data-act": "trteampick", "data-v": THEM });
  await a.click({ "data-act": "trteams", "data-v": "c" }); await a.click({ "data-act": "trteampick", "data-v": "0004" }); await tick(20);
  const mine = "P_" + team(ME).players[2].id, theirs = "P_" + team(THEM).players[1].id;
  await a.click({ "data-act": "trpick", "data-fid": ME }); await a.click({ "data-act": "trtoggle", "data-v": mine }); await a.click({ "data-act": "trclose" });
  await a.click({ "data-act": "trpick", "data-fid": THEM }); await a.click({ "data-act": "trtoggle", "data-v": theirs }); await a.click({ "data-act": "trclose" });
  await a.click({ "data-act": "trdest", "data-v": theirs, "data-fid": THEM });   // THEM → 0004 by default; flip it to me
  await a.click({ "data-act": "trcheck" }); await tick(20);
  t.equal(a.W.posts[0].path, "/api/trades/compliance-preview"); t.equal(a.W.posts[0].body.movements.length, 2);
  await a.click({ "data-act": "trsend" }); await tick(40);
  const cr = a.W.posts.find((x) => x.path === "/api/trades/3way");
  t.ok(cr, "sent to /api/trades/3way"); t.match(cr.key, /^m27-/);
  t.deepEqual(cr.body.movements.map((m) => [m.from, m.to, m.asset_tokens]), [[ME, THEM, [mine]], [THEM, ME, [theirs]]]);
  t.equal(cr.body.team_b.fid, THEM); t.equal(cr.body.team_c.fid, "0004");
  t.match(text(a.html()), /Ménage sent Waiting on both teams\./);
  await a.click({ "data-act": "resultok" }); t.match(text(a.html()), /Ménage · 1/);
  const id = a.W.three[0].id;
  await a.click({ "data-act": "tr3review", "data-v": id }); t.match(a.html(), /data-act="tr3cancel"/);
  await a.click({ "data-act": "tr3cancel", "data-v": id }); await a.click({ "data-act": "tr3cancelgo" }); await tick(30);
  t.equal(a.W.posts.at(-1).path, "/api/trades/3way/cancel"); t.equal(a.W.posts.at(-1).body.id, id);
  t.match(text(a.html()), /Ménage canceled Confirmed\./);
  const b = boot(); await tick(60); b.W.threeOff = true;
  await b.click({ "data-act": "nav", "data-v": "team" }); await b.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await b.click({ "data-act": "trpropose" }); await b.click({ "data-act": "trmode", "data-v": "3" });
  await b.click({ "data-act": "trteams", "data-v": "b" }); await b.click({ "data-act": "trteampick", "data-v": THEM });
  await b.click({ "data-act": "trteams", "data-v": "c" }); await b.click({ "data-act": "trteampick", "data-v": "0004" }); await tick(20);
  await b.click({ "data-act": "trpick", "data-fid": ME }); await b.click({ "data-act": "trtoggle", "data-v": mine }); await b.click({ "data-act": "trclose" });
  await b.click({ "data-act": "trcheck" }); await tick(20); await b.click({ "data-act": "trsend" }); await tick(30);
  t.match(text(b.html()), /Ménage NOT sent Nothing was sent\. Why: 3-way trades aren.{1,5}t turned on right now\./);
});

test("3 teams, as a partner, on a worker without the app answer (the Beta, threeRespond false): Discord answers, no Accept or Decline here", async () => {
  const a = boot({ threeRespond: false });
  a.W.three.push({ id: "t3-d", status: "collecting", state_view: { label: "Waiting on 2 teams", terminal: false }, permissions: { can_cancel: false },
    participants: [{ slot: "initiator", fid: THEM, name: "C-Town", state: "" }, { slot: "team_b", fid: ME, name: "Blake Bombers", state: "pending" }, { slot: "team_c", fid: "0004", name: "Pure Greatness", state: "pending" }],
    movements: [{ from: { fid: THEM }, to: { fid: ME }, assets: [{ label: "Player X" }] }] });
  await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await a.click({ "data-act": "tr3review", "data-v": "t3-d" });
  t.doesNotMatch(a.html(), /data-act="tr3accept"|data-act="tr3decline"/); t.match(text(a.html()), /Your answer goes in Discord\. Use the Accept or Decline buttons on this trade.s Discord post\./);
  t.equal(a.W.posts.length, 0);
});

test("3 teams, as a partner: Accept and Decline on the card; confirmed only when the worker's list shows the answer", async () => {
  const seed = (a) => { a.W.three.push({ id: "t3-p", status: "collecting", state_view: { label: "Waiting on 2 teams", terminal: false }, permissions: { can_cancel: false },
    participants: [{ slot: "initiator", fid: THEM, name: "C-Town", state: "" }, { slot: "team_b", fid: ME, name: "Blake Bombers", state: "pending" }, { slot: "team_c", fid: "0004", name: "Pure Greatness", state: "pending" }],
    movements: [{ from: { fid: THEM }, to: { fid: ME }, assets: [{ label: "Player X" }] }] }); };
  const a = boot(); seed(a); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await a.click({ "data-act": "tr3review", "data-v": "t3-p" });
  t.match(a.html(), /data-act="tr3accept" data-v="t3-p">Accept/); t.match(a.html(), /data-act="tr3decline" data-v="t3-p"/); t.doesNotMatch(a.html(), /data-act="tr3cancel"/);
  await a.click({ "data-act": "tr3accept", "data-v": "t3-p" }); t.match(text(a.html()), /Accept this ménage\?/); t.equal(a.W.posts.length, 0, "nothing until confirmed");
  await a.click({ "data-act": "tr3acceptgo" }); await tick(30);
  t.equal(a.W.posts[0].path, "/api/trades/3way/respond"); t.deepEqual([a.W.posts[0].body.id, a.W.posts[0].body.action], ["t3-p", "accept"]); t.match(a.W.posts[0].key, /^m27-/);
  t.match(text(a.html()), /Accepted Waiting on Pure Greatness\./);
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "tr3review", "data-v": "t3-p" }); t.doesNotMatch(a.html(), /data-act="tr3accept"/, "answered: no buttons");
  const b = boot(); seed(b); await tick(60);
  await b.click({ "data-act": "nav", "data-v": "team" }); await b.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await b.click({ "data-act": "tr3review", "data-v": "t3-p" }); await b.click({ "data-act": "tr3decline", "data-v": "t3-p" }); await b.click({ "data-act": "tr3declinego" }); await tick(30);
  t.equal(b.W.posts[0].body.action, "decline"); t.match(text(b.html()), /Ménage declined Confirmed\./);
});

test("Counter: from the Review, the builder starts from the offer; Send counter declines the original and sends ours back; confirmed when MFL shows both", async () => {
  const a = boot(); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await a.click({ "data-act": "trreview", "data-v": "777" }); await tick(20);
  await a.click({ "data-act": "trcounter", "data-v": "777" }); await tick(20);
  const h = text(a.html());
  t.match(h, /Counter offer/); t.doesNotMatch(a.html(), /data-act="trmode"/, "a counter is two teams only"); t.doesNotMatch(a.html(), /data-act="trteams" data-v="to"/, "the other team is fixed");
  t.match(h, new RegExp(team(ME).players[0].name.split(",")[0])); t.match(h, new RegExp(team(THEM).players[0].name.split(",")[0]), "starts from the offer");
  await a.click({ "data-act": "trpick", "data-fid": THEM }); await a.click({ "data-act": "trtoggle", "data-v": "P_" + team(THEM).players[1].id }); await a.click({ "data-act": "trclose" });
  await a.click({ "data-act": "trcheck" }); await tick(20); await a.click({ "data-act": "trsend" }); await tick(40);
  const c = a.W.posts.find((x) => x.body && x.body.action === "COUNTER");
  t.ok(c, "a COUNTER action"); t.equal(c.body.trade_id, "777"); t.equal(c.body.counter_offer.from_franchise_id, ME); t.equal(c.body.counter_offer.to_franchise_id, THEM);
  t.deepEqual(c.body.counter_offer.payload.teams[1].selected_assets.map((x) => x.player_id).sort(), [team(THEM).players[0].id, team(THEM).players[1].id].sort());
  t.match(text(a.html()), /Counter sent Confirmed on MFL\./);
  await a.click({ "data-act": "resultok" }); t.match(text(a.html()), /You sent · 2/); t.doesNotMatch(text(a.html()), /To you/);
});

test("Lineup impact: opening a Review reads MFL's projections (this week to 17) and the finished weeks once; Details drills down; nothing is POSTed", async () => {
  const a = boot(); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await a.click({ "data-act": "trreview", "data-v": "777" }); await tick(40);
  const pj = a.calls.filter((c) => c.path === "/api/mfl-export" && new URL(c.url).searchParams.get("TYPE") === "projectedScores").map((c) => +new URL(c.url).searchParams.get("W"));
  t.ok(pj.length >= 1 && pj[pj.length - 1] === 17, "weeks through 17: " + pj.join(","));
  const scoreReads = () => a.calls.filter((c) => new URL(c.url).searchParams.get("TYPE") === "playerScores").map((c) => new URL(c.url).searchParams.get("W"));
  t.deepEqual(scoreReads().filter((w) => !/^\d+$/.test(w)), [], "weekly scores, not MFL's YTD and AVG");
  const first = scoreReads().length;
  t.match(a.html(), /data-act="trimpact"/); t.match(text(a.html()), /Lineup impact .*You \+/);
  await a.click({ "data-act": "trimpact", "data-v": ME }); t.match(text(a.html()), /Week by week/); t.match(text(a.html()), /122\.5 12\.3 /, "season points and PPG of the incoming player, finished weeks only");
  t.match(text(a.html()), /Season and PPG: finished weeks, through Week 10\./); t.doesNotMatch(text(a.html()), /162\.5/, "Week 11 is not in it");
  await a.click({ "data-act": "trimpback" }); t.match(a.html(), /data-act="traccept"/);
  await a.click({ "data-act": "trback" }); await a.click({ "data-act": "trreview", "data-v": "777" }); await tick(20);
  t.equal(scoreReads().length, first, "read once per visit");
  t.deepEqual(a.W.posts.map((p) => p.body && p.body.action), ["preview", "preview"], "only the accept reviews (read-only)");
});

test("Keith 2026-11-27: a lost reply is checked against MFL. The counter went through: Confirmed. Nothing arrived: No answer, and nothing is resent", async () => {
  const a = boot(); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await a.click({ "data-act": "trreview", "data-v": "777" }); await tick(20);
  await a.click({ "data-act": "trcounter", "data-v": "777" }); await tick(20);
  await a.click({ "data-act": "trcheck" }); await tick(20);
  a.W.loseReply = 1; await a.click({ "data-act": "trsend" }); await tick(40);
  t.equal(a.W.posts.filter((x) => x.body && x.body.action === "COUNTER").length, 1, "sent once");
  t.match(text(a.html()), /Counter sent Confirmed on MFL\./, "MFL shows the counter and the original is gone, so it's confirmed");
  await a.click({ "data-act": "resultok" }); t.match(text(a.html()), /You sent · 2/);

  const b = boot(); await tick(60);
  await b.click({ "data-act": "nav", "data-v": "team" }); await b.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await b.click({ "data-act": "trpropose" }); await tick(20);
  await b.click({ "data-act": "trteams", "data-v": "to" }); await b.click({ "data-act": "trteampick", "data-v": THEM }); await tick(20);
  await b.click({ "data-act": "trpick", "data-fid": ME }); await b.click({ "data-act": "trtoggle", "data-v": "P_" + team(ME).players[0].id }); await b.click({ "data-act": "trclose" });
  await b.click({ "data-act": "trpick", "data-fid": THEM }); await b.click({ "data-act": "trtoggle", "data-v": "P_" + team(THEM).players[0].id }); await b.click({ "data-act": "trclose" });
  await b.click({ "data-act": "trcheck" }); await tick(20);
  b.W.dropWrite = 1; const before = b.W.offers.outgoing.length; await b.click({ "data-act": "trsend" }); await tick(40);
  t.equal(b.W.offers.outgoing.length, before, "nothing reached MFL");
  t.match(text(b.html()), /No answer It isn’t on MFL’s offer list\. Check MFL before sending again\./); t.doesNotMatch(text(b.html()), /worker|Load failed/i);

  const c = boot(); await tick(60);
  await c.click({ "data-act": "nav", "data-v": "team" }); await c.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await c.click({ "data-act": "trreview", "data-v": "778" }); await tick(20);
  c.W.loseReply = 1; await c.click({ "data-act": "trcancel", "data-v": "778" }); await c.click({ "data-act": "trcancelgo" }); await tick(40);
  t.match(text(c.html()), /Offer canceled Confirmed on MFL\./, "a lost reply on Cancel: the offer is gone from MFL, so it's confirmed");
});

test("Keith 2026-11-27: a player's name opens his profile; cap money can be typed (held to its max); a counter has an open note that goes to MFL", async () => {
  const a = boot(); await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  await a.click({ "data-act": "trreview", "data-v": "777" }); await tick(20);
  const pidThem = team(THEM).players[0].id;
  t.match(a.html(), new RegExp('<button class="plk" data-act="card" data-pid="' + pidThem + '" data-x="1">'), "the name is a button");
  await a.click({ "data-act": "card", "data-pid": pidThem, "data-x": "1" }); await tick(20);
  t.match(a.html(), /aria-label="Player profile: /, "the site's player profile opens over the trade");
  await a.click({ "data-act": "close" }); await tick(20);
  t.doesNotMatch(a.html(), /aria-label="Player profile: /); t.match(text(a.html()), /Accept/, "back on the Review");

  await a.click({ "data-act": "trcounter", "data-v": "777" }); await tick(20);
  t.match(a.html(), new RegExp('<div class="trsel">(?:<span class="face sm"[^>]*><img [^>]*></span>)?<span class="in"><button class="plk" data-act="card" data-pid="' + pidThem + '" data-x="1">'), "in the builder too");
  t.match(a.html(), /<textarea id="trnote" class="pfq trn" maxlength="2000" rows="2" placeholder="Note to [^"]+ \(optional\)">/, "the counter's note box is open");
  await a.type("trnote", "Add a pick and it's done");
  await a.typeCap({ "data-cap": "trcapt", "data-fid": "", "data-to": "" }, "999", true);
  const max = (() => { const m = /value="(\d+)" data-cap="trcapt"/.exec(a.html()); return m ? Number(m[1]) : -1; })();
  t.ok(max > 0 && max < 999, "typed 999: held to the max (" + max + ")");
  await a.click({ "data-act": "trcheck" }); await tick(20); await a.click({ "data-act": "trsend" }); await tick(40);
  const c = a.W.posts.find((x) => x.body && x.body.action === "COUNTER");
  t.equal(c.body.message, "Add a pick and it's done", "the note is MFL's decline comment"); t.equal(c.body.counter_offer.message, "Add a pick and it's done", "and the counter's message");
  t.equal(c.body.counter_offer.payload.teams[1].traded_salary_adjustment_k, max, "the typed cap money is sent");
});

test("trading closed: a tap on Propose trade opens nothing and sends nothing (roadmap item 5)", async () => {
  const a = boot(); a.W.lock = { state: "closed", start_unix: 1795654800, end_unix: null, events: [] }; await tick(60);
  await a.click({ "data-act": "nav", "data-v": "team" }); await a.click({ "data-act": "sub", "data-v": "trades" }); await tick(30);
  t.match(text(a.html()), /Trading is closed until the offseason\./); t.match(a.html(), /data-act="trpropose" disabled/);
  await a.click({ "data-act": "trpropose" });
  t.doesNotMatch(a.html(), /data-act="trteams"/, "the builder did not open"); t.match(a.html(), /data-act="trreview" data-v="777"/, "still on the list");
  t.equal(a.W.posts.length, 0);
});

await run("mobile2027_r13_trades_controller");
