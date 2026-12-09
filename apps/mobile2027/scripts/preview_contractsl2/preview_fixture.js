/* REVIEW COPY ONLY (never part of a release build): a stand-in for the UPS worker, running inside the page, answering from RECORDED public data
   (preview_data.js: the league's roster workbench as read from the public route, the league settings, and the team's cap lines) plus a few
   SIMULATED answers that need a sign-in (marked below). Every address on another origin is answered here; none is ever requested from the network.
   Nothing a person taps is sent: preview_guard.js refuses every non-GET, and this file answers no write.
   Scenarios (?preview=inseason | offseason):
     inseason   the team is "signed in" as Blake Bombers (0010), the recorded public roster. RECORDED: the 36 contracts, cap, salaries. SIMULATED: when four of the players were
                picked up (so Extend and MYM chips show), and the Worker's MYM count ("used 2 of 4"; the Worker's own count needs a real sign-in).
     offseason  an ILLUSTRATION: the same team, with next season's real calendar dates (tag and rookie-extension deadline May 27, contract deadline
                Sep 5) and SIMULATED usage (Offense tag 0 of 1, Defense/ST tag 1 of 1, restructures 1 of 3). Real numbers do not exist yet.
   Simulated numbers carry a "Simulated" badge on the Contracts header (the page's own label, set by window.UPS2027_REVIEW_LIMITS; the counts come from the simulated /api/contracts/usage answer below). */
(function () {
  "use strict";
  var D = window.UPS_PREVIEW_DATA, ME = "0010", guarded = window.fetch.bind(window), NOW = Date.now(), DAY = 86400000;
  var q = new URLSearchParams(location.search), scn = q.get("preview") === "offseason" ? "offseason" : "inseason", T = NOW;
  function answer(status, body) { return Promise.resolve(new Response(JSON.stringify(body), { status: status, headers: { "content-type": "application/json" } })); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  var rw = clone(D.roster_workbench), tm = rw.teams.filter(function (x) { return x.franchise_id === ME; })[0];
  function byName(n) { return tm.players.filter(function (p) { return p.name === n; })[0]; }
  // ---- SIMULATED pickups (inseason): the cutoffs fall tomorrow 9:00 AM ET (Extend) and 9:00 AM ET (three MYMs), and next week (one MYM) ----
  function tomorrow9() { var d = new Date(T + DAY); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 14, 0, 0); }   // 9:00 AM ET in winter
  var tx = [];
  function add(name, closeMs, days) { var p = byName(name); if (!p) return; tx.push({ type: "BBID_WAIVER", franchise: ME, transaction: p.id + ",|1000|", timestamp: String(Math.floor((closeMs - days * DAY) / 1000)) }); }
  if (scn === "inseason") {
    add("Vele, Devaughn", tomorrow9(), 28);   // Extend: days 15 to 28 after the add
    ["Winston, Kevin", "Williams, Quinnen", "Gray, Cedric"].forEach(function (n) { add(n, tomorrow9(), 14); });   // MYM: the first 14 days
    add("Dixon, Riley", T + 6 * DAY, 14);
  }
  var MYM = {}; ["Winston, Kevin", "Williams, Quinnen", "Gray, Cedric", "Dixon, Riley"].forEach(function (n) { var p = byName(n); if (p) MYM[p.id] = p; });
  // ---- the calendar ----
  var KO = { "1": Math.floor(Date.UTC(2026, 8, 10, 0, 20) / 1000), "3": Math.floor(Date.UTC(2026, 8, 24, 0, 20) / 1000), "5": Math.floor(Date.UTC(2026, 9, 8, 0, 20) / 1000) };
  var KO27 = { "1": Math.floor(Date.UTC(2027, 8, 9, 0, 20) / 1000), "3": Math.floor(Date.UTC(2027, 8, 23, 0, 20) / 1000), "5": Math.floor(Date.UTC(2027, 9, 7, 0, 20) / 1000) };
  var EVENTS = scn === "inseason"
    ? [{ event: "ups_rookie_draft", date: "2026-05-24" }, { event: "ups_fa_auction_start", date: "2026-07-25" }, { event: "ups_contract_deadline", date: "2026-09-06" }, { event: "ups_trade_deadline", date: "2026-11-25" }]
    : [{ event: "ups_tag_deadline", date: "2027-05-27" }, { event: "ups_rookieextension_deadline", date: "2027-05-27" }, { event: "ups_rookie_draft", date: "2027-05-30" }, { event: "ups_fa_auction_start", date: "2027-07-31" }, { event: "ups_contract_deadline", date: "2027-09-05" }];
  // ---- the simulated tag and restructure usage (the offseason illustration only; the page labels it "Simulated") ----
  // The page reads the Worker's GET /api/contracts/usage; the answer below is SIMULATED (the real one needs a sign-in), so this label makes the header say "Simulated".
  // Add &usage=unavailable to the address to see what the header shows when the Worker cannot verify a count ("Not available").
  window.UPS2027_REVIEW_LIMITS = { simulated: true };
  // ---- future draft picks: this team's real summary (holds Gride's R1; its R3 went to Cleon Ca$h), the rest each their own ----
  var fr = rw.teams.map(function (x) {
    var ps = [];
    [2027, 2028].forEach(function (y) { for (var r = 1; r <= 5; r++) { if (x.franchise_id === ME && y === 2027) continue; ps.push({ year: String(y), round: String(r), originalPickFor: x.franchise_id }); } });
    return { id: x.franchise_id, futureDraftPick: ps };
  });
  function frOf(id) { return fr.filter(function (f) { return f.id === id; })[0]; }
  // this team: its own 2027 R1, R2, R4 and R5 (R3 went to Cleon Ca$h), plus Gride's 2027 R1; the others hold their own
  frOf(ME).futureDraftPick = [{ year: "2027", round: "1", originalPickFor: ME }, { year: "2027", round: "1", originalPickFor: "0003" }, { year: "2027", round: "2", originalPickFor: ME },
    { year: "2027", round: "4", originalPickFor: ME }, { year: "2027", round: "5", originalPickFor: ME }].concat([1, 2, 3, 4, 5].map(function (r) { return { year: "2028", round: String(r), originalPickFor: ME }; }));
  frOf("0003").futureDraftPick = frOf("0003").futureDraftPick.filter(function (p) { return !(p.year === "2027" && p.round === "1"); });
  frOf("0011").futureDraftPick.push({ year: "2027", round: "3", originalPickFor: ME });
  var players = rw.teams.reduce(function (a, t) { return a.concat(t.players.map(function (p) { return { id: p.id, name: p.name, position: p.position, team: p.nfl_team }; })); }, []);
  try {
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf("ups2027-p0-") === 0 || k.indexOf("ups2027_cxsent_") === 0) localStorage.removeItem(k); });   // every load starts over
    localStorage.setItem("ups_mfl_user_id", "preview-not-a-real-session");
  } catch (e) { /* storage blocked: the screen still draws */ }
  var seconds = function (ms) { return Math.floor(ms / 1000); };
  function mymTerms(p, n) {
    var k = Math.round(p.salary / 1000), ys = []; for (var i = 0; i < n; i++) ys.push(p.salary);
    var by = {}; ys.forEach(function (v, i) { by[i + 1] = v; });
    return { term: "MYM" + n, years: n, status: "Vet-MYM", salary_year1: p.salary, salary_by_year: by, contract_length: n, contract_year: n, tcv: p.salary * n, aav: p.salary, gtd: p.salary * n,
      contract_info: "CL " + n + "| TCV " + (k * n) + "K| AAV " + k + "K" };
  }
  // SIMULATED: three completed contract moves on this team, in the log's own shapes, so the history link (League › Transactions › Contracts) has rows
  function clog() {
    var flat = function (sal, yrs, info, st) { return { contract_status: st || "Vet-WW", salary: sal, contract_year: yrs, contract_info: info }; };
    var iso = function (d) { return new Date(T - d * DAY).toISOString().replace(/\.\d+Z$/, ".000Z"); };
    var pick = function (n) { return byName(n) || {}; };
    var rec = function (o) { var p = pick(o.pn); return Object.assign({ position: p.position || "", franchise_id: ME, player_id: p.id || "", player_name: p.name || "", prior: null }, o); };
    return { ok: true, season: String(rw.season || "2026"), league_id: "74598", submissions: [
      rec({ id: 1, kind: "mym", pn: "Dixon, Riley", table: "ups_mym_submissions", source: "owner-mym", submitted_at_utc: iso(9), prior: flat(1000, 1, "CL 1| TCV 1K| AAV 1K"), new: flat(1000, 3, "CL 3|TCV 3K|AAV 1K|Y1-1K, Y2-1K, Y3-1K|GTD: 3K", "Vet-MYM") }),
      rec({ id: 2, kind: "extension", pn: "Henry, Derrick", table: "ups_extension_submissions", source: "front-office-v2-extension-submit", submitted_at_utc: iso(21), prior: flat(44000, 1, "CL 1| TCV 44K| AAV 44K", "Vet-FAA"), new: flat(44000, 2, "CL 2|TCV 88K|AAV 44K|Y1-44K, Y2-44K|GTD: 66K", "Vet-Ext1") }),
      rec({ id: 3, kind: "restructure", pn: "Purdy, Brock", table: "ups_restructure_submissions", source: "owner-restructure", submitted_at_utc: iso(40), prior: flat(28000, 2, "CL 2|TCV 56K|AAV 28K|Y1-28K, Y2-28K|GTD: 42K", "Vet-FAA"), new: flat(22000, 2, "CL 2|TCV 56K|AAV 28K|Y1-22K, Y2-34K|GTD: 42K", "Vet-FAA-FL") })
    ].filter(function (r) { return r.player_id; }) };
  }
  function route(u, m) {
    var p = u.pathname, T0 = u.searchParams.get("TYPE");
    if (p === "/api/me") return answer(200, { configured: true, franchise_id: ME, franchise_name: tm.franchise_name });
    if (m !== "GET") return answer(405, { ok: false, error: "preview_no_write" });
    if (p === "/roster-workbench") return answer(200, rw);
    if (p === "/api/mfl-export" && T0 === "league") return answer(200, D.league);
    if (p === "/api/mfl-export" && T0 === "weeklyResults") return answer(200, D.weekly_results);
    if (p === "/api/mfl-export" && T0 === "players") return answer(200, { players: { player: players } });
    if (p === "/api/mfl-export" && T0 === "transactions") return answer(200, { transactions: { transaction: tx } });
    if (p === "/api/mfl-export" && T0 === "futureDraftPicks") return answer(200, { futureDraftPicks: { franchise: fr } });
    if (p === "/admin/contract-submissions") return answer(200, clog());   // SIMULATED completed moves (the real log is private to the league office)
    if (p === "/api/current-lineup-week") return answer(200, D.current_lineup_week);
    if (p === "/api/cap-penalty/preview") return answer(200, D.cap_penalty);
    if (p === "/api/cap-adjustments/next-season" && D.next_season) return answer(200, D.next_season);
    if (p === "/api/league-events") return answer(200, { ok: true, season: u.searchParams.get("season") || "2026", events: EVENTS, week_kickoffs: scn === "inseason" ? KO : KO27 });
    if (p === "/api/contracts/usage") {   // SIMULATED: the Worker's own answer needs a real sign-in (same shape as worker/src/owner_usage.js)
      if (q.get("usage") === "unavailable") return answer(200, { ok: true, season: "2026", league_id: "74598", franchise_id: ME,
        mym: { status: "unavailable", reason: "mym_count_unreadable" }, tags: { status: "unavailable", reason: "tag_record_unreadable" }, restructures: { status: "unavailable", reason: "restructure_count_unreadable", through: "2027-09-05" } });
      return answer(200, { ok: true, season: "2026", league_id: "74598", franchise_id: ME,
        mym: { status: "ok", used: 2, max: 4, left: 2 }, tags: { status: "ok", offense: { used: 0, max: 1 }, defense_st: { used: 1, max: 1 } },
        restructures: { status: "ok", used: 1, max: 3, left: 2, through: "2027-09-05" } });
    }
    if (p === "/api/contracts/mym-options") {   // SIMULATED: the Worker's own answer needs a real sign-in
      var pid = u.searchParams.get("player_id"), pl = MYM[pid];
      if (scn !== "inseason" || !pl) return answer(200, { enabled: true, ok: false, reason: "not_one_year", message: "Only a player on a 1-year contract can be given a Mid-Year Multi." });
      return answer(200, { enabled: true, ok: true, eligible: true, options: [{ key: "mym2", label: "2-Year MYM", terms: mymTerms(pl, 2) }, { key: "mym3", label: "3-Year MYM", terms: mymTerms(pl, 3) }],
        window_closes_unix: seconds(pl && tx.length ? tomorrow9() : T), mym_used: 2, mym_max: 4 });
    }
    return answer(404, { ok: false, error: "not_recorded" });
  }
  window.fetch = function (url, o) {
    var u; try { u = new URL(typeof url === "string" ? url : url.url, location.href); } catch (e) { return Promise.reject(new TypeError("Preview: bad address")); }
    var m = String((o && o.method) || "GET").toUpperCase();
    if (u.origin === location.origin) return guarded(url, o);   // the page's own files (the guard still refuses a write)
    return route(u, m);   // every other address: answered here, never requested
  };
  window.__pvScenario = scn;
  document.addEventListener("DOMContentLoaded", function () {
    var el = document.createElement("div"); el.className = "pvbanner"; el.textContent = "REVIEW COPY · " + (scn === "offseason" ? "offseason illustration" : "in season") + " · view only";
    document.body.appendChild(el);
  });
})();
