/* REVIEW COPY ONLY (never part of a release build): a stand-in for the UPS worker, running inside the page, answering from RECORDED public data
   (preview_data.js: the league's roster workbench as read from the public route, the league settings, and the team's cap lines) plus a few
   SIMULATED answers that need a sign-in (marked below). Every address on another origin is answered here; none is ever requested from the network.
   Nothing a person taps is sent: preview_guard.js refuses every non-GET, and this file answers no write.
   Scenarios (?preview=inseason | offseason):
     inseason   the team is "signed in" as Blake Bombers (0010), the recorded public roster. RECORDED: the 36 contracts, cap, salaries. SIMULATED: when four of the players were
                picked up (so Extend and MYM chips show), and the Worker's MYM count ("used 2 of 4"; the Worker's own count needs a real sign-in).
     offseason  an ILLUSTRATION: the same team, with next season's real calendar dates (tag and rookie-extension deadline May 27, contract deadline
                Sep 5) and SIMULATED tag and restructure usage (Offense tag 0 of 1, Defense/ST tag 1 of 1, restructures 1 of 3). Real numbers do not exist yet.
   Simulated numbers carry a "Simulated" badge on the Contracts header (the page's own label, set by window.UPS2027_REVIEW_LIMITS). */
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
  window.UPS2027_REVIEW_LIMITS = scn === "offseason" ? { tagsOffense: 0, tagsDefense: 1, restructures: 1 } : {};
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
    if (p === "/api/current-lineup-week") return answer(200, D.current_lineup_week);
    if (p === "/api/cap-penalty/preview") return answer(200, D.cap_penalty);
    if (p === "/api/cap-adjustments/next-season" && D.next_season) return answer(200, D.next_season);
    if (p === "/api/league-events") return answer(200, { ok: true, season: u.searchParams.get("season") || "2026", events: EVENTS, week_kickoffs: scn === "inseason" ? KO : KO27 });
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
    var el = document.createElement("div"); el.className = "pvbanner"; el.textContent = "REVIEW COPY · " + (scn === "offseason" ? "OFFSEASON ILLUSTRATION" : "recorded + simulated") + " · nothing is sent";
    document.body.appendChild(el);
  });
})();
