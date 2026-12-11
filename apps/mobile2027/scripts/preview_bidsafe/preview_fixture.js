/* REVIEW COPY ONLY (never part of a release build): a stand-in for the UPS worker, running inside the page, answering from RECORDED public data
   (preview_data.js: the sample team and cap read from tests/fixtures/mobile2027/public_reads.json, already public in this repository).
   Every address on another origin is answered here; none is ever requested from the network. A bid "sent" from this page is written into this page's
   memory only, so the Bids tab can show what a real send would leave on MFL; reloading starts over. Anything else on another origin answers 404.
   Scenarios (?preview=roster | skip | cap | never | verify | older | saved | needdrop | capnone | first | gap | shared) set the team's roster, cap room, what MFL "holds", whether the cut prices can be read,
   and any unsent drafts. A drop written "ACTn" is the team's n-th active player; "LOW1" / "LOW2" the first two active players paid $1,000 to $8,000. */
(function () {
  "use strict";
  var D = window.UPS_PREVIEW_DATA, ME = "0010", guarded = window.fetch.bind(window);
  var q = new URLSearchParams(location.search), scn = /^(roster|skip|cap|never|verify|older|saved|needdrop|capnone|first|gap|shared)$/.test(q.get("preview") || "") ? q.get("preview") : "roster";
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  // ---- the scenario ----
  var S = {
    // 1 · 29 of 30; group 1 and group 2 each add a player with no drop: group 2 would be the 31st
    roster: { active: 29, room: 20000, held: [], cart: { 1: [["90001", 1000]], 2: [["90002", 1000]] } },
    // 2 · blocked MIDDLE group: group 2 doesn't fit; group 3 would (it swaps an active player) but waits behind it, so only group 1 goes
    skip: { active: 29, room: 20000, held: [], cart: { 1: [["90001", 1000]], 2: [["90002", 1000]], 3: [["90003", 1000, "ACT3"]] } },
    // 3 · cap: groups 1-4 use the $10,000 of room; group 5 is $2,000 over
    cap: { active: 25, room: 10000, held: [], cart: { 1: [["90001", 3000]], 2: [["90002", 3000]], 3: [["90003", 2000]], 4: [["90004", 2000]], 5: [["90005", 2000]] } },
    // 4 · a bid too big even on its own: group 2 is blocked with its reason; groups 3 and 4 wait behind it, so only group 1 goes
    never: { active: 25, room: 10000, held: [], cart: { 1: [["90001", 3000]], 2: [["90002", 15000]], 3: [["90003", 2000, "LOW1"]], 4: [["90004", 20000, "LOW2"]] } },
    // 5 · cap can't be verified (cut prices unreadable): group 2 can't be verified; group 3 can never fit, so it stays and the override sends groups 1 and 2
    verify: { active: 25, room: 10000, held: [], penFail: true, cart: { 1: [["90001", 3000]], 2: [["90003", 8000, "ACT3"]], 3: [["90002", 15000]] } },
    // 6 · MFL already holds groups 1 and 2 (Rudolph $1K, Linebacker $1K). Group 1 is raised to $2K (fits); the change to group 2 (Quiet $5K) doesn't, so the older group 2 stays
    //     active on MFL and groups 3 and 4 (which would each fit) wait behind it. Only the edit to group 1 is sent.
    older: { active: 28, room: 5000, held: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 1000, drop_pid: "" }] }, { round: 2, picks: [{ add_pid: "90003", bid_dollars: 1000, drop_pid: "" }] }],
      bases: { 1: [["90001", 1000]], 2: [["90003", 1000]] }, cart: { 1: [["90001", 2000]], 2: [["90004", 5000]], 3: [["90002", 1000]], 4: [["90005", 1000, "ACT3"]] } },
    // 7 · already saved on MFL: the screenshot's two groups
    // 8 · a full roster (30 of 30): group 1 swaps a player (goes); group 2 has no drop and needs one; group 3 swaps a player but waits behind group 2
    needdrop: { active: 30, room: 20000, held: [], cart: { 1: [["90001", 1000, "ACT3"]], 2: [["90002", 1000]], 3: [["90003", 1000, "ACT4"]] } },
    // 10 · the FIRST group is blocked (30 of 30, no drop): nothing is sent, even though groups 2 and 3 swap a player and would fit
    first: { active: 30, room: 20000, held: [], cart: { 1: [["90001", 1000]], 2: [["90002", 1000, "ACT3"]], 3: [["90003", 1000, "ACT4"]] } },
    // 11 · group 2 is empty: MFL numbers groups by position, so group 3 would be held as group 2; it is held, and group 1 goes
    gap: { active: 25, room: 20000, held: [], cart: { 1: [["90001", 1000]], 3: [["90003", 1000]] } },
    // 9 · the cap balance itself can't be read (no cap figure at all): Try again fails again here, then one Submit anyway
    capnone: { active: 25, room: null, held: [], cart: { 1: [["90001", 3000]], 2: [["90002", 2000, "ACT3"]] } },
    // 12 · the owner's case (Keith 2026-12-10, DR-BIDGROUPS-SHAREDDROP-01): 30 of 30; MFL holds group 1 (three bids, three drops); the new group 2 drops the same
    //      player as group 1's third bid. MFL can drop him once and skips the other bid, so it is a note, not a block: group 2 goes
    shared: { active: 30, room: 50000, held: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 15000, drop_pid: "ACT3" }, { add_pid: "90003", bid_dollars: 15000, drop_pid: "ACT4" }, { add_pid: "90005", bid_dollars: 15000, drop_pid: "ACT5" }] }],
      cart: { 2: [["90002", 1000, "ACT5"]] } },
    saved: { active: 29, room: 20000, held: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "" }] }, { round: 2, picks: [{ add_pid: "90004", bid_dollars: 1000, drop_pid: "" }] }], cart: null }
  }[scn];
  var rw = clone(D.roster_workbench), tm = rw.teams.filter(function (x) { return x.franchise_id === ME; })[0];
  var extra = tm.players.filter(function (p) { return !p.is_ir && !p.is_taxi; }).length - S.active;   // the recorded team has 30 active; take the last ones off
  tm.players = tm.players.filter(function (p, i) { if (extra > 0 && !p.is_ir && !p.is_taxi && i > 0) { extra--; return false; } return true; });
  var actives = tm.players.filter(function (p) { return !p.is_ir && !p.is_taxi; });
  var lows = actives.filter(function (p) { return p.salary >= 1000 && p.salary <= 8000; });
  function drop(d) { var m = /^ACT(\d+)$/.exec(d || ""), l = /^LOW(\d+)$/.exec(d || ""); return m ? actives[+m[1]].id : l ? lows[+l[1] - 1].id : (d || ""); }
  function hit(p) { return p.is_taxi ? 0 : p.is_ir ? (p.salary || 0) / 2 : p.salary || 0; }
  if (S.room != null) {
    rw.salary_cap_dollars = tm.players.reduce(function (s, p) { return s + hit(p); }, 0) + S.room;
    rw.teams.forEach(function (x) { x.summary = { cap_total_dollars: x.players.reduce(function (s, p) { return s + hit(p); }, 0), salary_adjustment_total_dollars: 0, cap_unresolved: [] }; });
  }
  var pen = clone(D.cap_penalty); pen.charge = { ok: true, applies_to_season: 2027, bucket: "post_auction_next_season", reason: "" };
  var W = { rounds: clone(S.held).map(function (r) { return { round: r.round, picks: r.picks.map(function (p) { return { add_pid: p.add_pid, bid_dollars: p.bid_dollars, drop_pid: drop(p.drop_pid) }; }) }; }), runUnix: Math.floor(Date.now() / 1000) + 5 * 3600 };
  // free agents (the same few the tests use)
  var FA = [{ id: "90001", name: "Rudolph, Mason", position: "QB", team: "PIT" }, { id: "90002", name: "Aiyuk, Brandon", position: "WR", team: "WAS" },
    { id: "90003", name: "Linebacker, Larry", position: "LB", team: "BAL" }, { id: "0517", name: "Giants, New York", position: "Def", team: "NYG" },
    { id: "90004", name: "Quiet, Ronnie", position: "RB", team: "CIN" }, { id: "90005", name: "Wallace, Harrison", position: "WR", team: "PIT" }];
  var HOT = [{ id: "90001", percent: 27.4 }, { id: "90002", percent: 14.6 }, { id: "90003", percent: 3.1 }];
  var players = D.roster_workbench.teams.reduce(function (a, t) { return a.concat(t.players.map(function (p) { return { id: p.id, name: p.name, position: p.position, team: p.nfl_team }; })); }, []).concat(FA);
  // ---- unsent drafts the phone "kept" (cap scenario): written before the app starts, as a closed page leaves them ----
  var cfgText = D.config || {}, L = cfgText.leagueId || "74598", Y = cfgText.season || "2026";
  try {
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf("ups2027-p0-") === 0) localStorage.removeItem(k); });   // every load starts over
    localStorage.setItem("ups_mfl_user_id", "preview-not-a-real-session");
    if (S.cart) {
      var rounds = {};
      Object.keys(S.cart).forEach(function (r) {
        var pk = function (x) { return { add_pid: x[0], bid_dollars: x[1], drop_pid: drop(x[2]) }; };
        rounds[r] = { base: ((S.bases || {})[r] || []).map(pk), work: S.cart[r].map(pk), stale: false };
      });
      localStorage.setItem("ups2027-p0-bidcart-" + L + "-" + Y + "-" + ME, JSON.stringify({ v: 1, L: L, Y: String(Y), fid: ME, runAt: Date.now() + 5 * 3600 * 1000, rounds: rounds }));
    }
  } catch (e) { /* storage blocked: the roster and saved scenarios still work */ }
  // ---- the worker's answers ----
  function answer(status, body) { return Promise.resolve(new Response(JSON.stringify(body), { status: status, headers: { "content-type": "application/json" } })); }
  function route(u, m, b) {
    var p = u.pathname, T = u.searchParams.get("TYPE");
    if (p === "/api/me") return answer(200, { configured: true, franchise_id: ME, franchise_name: tm.franchise_name || "Preview team" });
    if (p === "/api/waivers/state") return answer(200, { ok: true, write_enabled: true, window: { mode: "bbid", next_bbid_run_label: "Sat Dec 12, 9:00 AM ET", fcfs_closes_label: "" }, limits: { known: true, bbid_minimum: 1000, bbid_increment: 1000, max_rounds: 8, roster_size: 30 } });
    if (p === "/api/waivers/availability") return answer(200, { ok: true, next_run_unix: W.runUnix, players: {}, by_team: {}, no_game: { code: "waivers", badge: "", headline: "Waivers — next run: Saturday" } });
    if (p === "/api/waivers/pending") return answer(200, { ok: true, franchise_id: ME, known: true, rounds: W.rounds });
    if (p === "/api/hot-cold") return answer(200, { ok: true, hot: { known: true, players: HOT }, cold: { known: true, players: [] } });
    if (p === "/api/waivers/bbid-plan" && m === "POST") {   // SIMULATED: this page's memory only
      // MFL keeps its groups as an ordered list (observed 2026-12-09): a round past the end is appended, a clear moves the later groups down
      var list = W.rounds.slice().sort(function (a, c) { return a.round - c.round; }).map(function (x) { return x.picks; });
      b.rounds.slice().sort(function (a, c) { return a.round - c.round; }).forEach(function (r) {
        var cp = r.picks.map(function (x) { return { add_pid: x.add_pid, bid_dollars: x.bid_dollars, drop_pid: x.drop_pid || "" }; });
        if (cp.length) { if (r.round <= list.length) list[r.round - 1] = cp; else list.push(cp); } else if (r.round <= list.length) list.splice(r.round - 1, 1);
      });
      W.rounds = list.map(function (picks, i) { return { round: i + 1, picks: picks }; });
      return answer(200, { ok: true, rounds_written: b.rounds.map(function (r) { return r.round; }), verify_known: true, verified: { known: true, rounds: W.rounds.filter(function (x) { return b.rounds.some(function (r) { return r.round === x.round; }); }) } });
    }
    if (m !== "GET") return answer(405, { ok: false, error: "preview_no_write" });
    if (p === "/api/mfl-export" && T === "freeAgents") return answer(200, { freeAgents: { leagueUnit: { player: FA.map(function (x) { return { id: x.id, status: "locked" }; }) } } });
    if (p === "/api/mfl-export" && T === "players") return answer(200, { players: { player: players } });
    if (p === "/api/mfl-export" && T === "projectedScores") return answer(200, { projectedScores: { week: u.searchParams.get("W"), playerScore: [{ id: "90001", score: "13.6" }, { id: "90002", score: "9" }, { id: "90003", score: "" }] } });
    if (p === "/api/mfl-export" && T === "playerScores") return answer(200, { playerScores: { week: u.searchParams.get("W"), playerScore: [{ id: "90001", score: "11.25" }, { id: "90004", score: "3" }] } });
    if (p === "/api/mfl-export" && T === "league") return answer(200, D.league);
    if (p === "/api/mfl-export" && T === "weeklyResults") return answer(200, D.weekly_results);
    if (p === "/roster-workbench") return answer(200, rw);
    if (p === "/api/current-lineup-week") return answer(200, D.current_lineup_week);
    if (p === "/api/cap-penalty/preview") return S.penFail ? answer(503, { ok: false, error: "preview_cut_prices_off" }) : answer(200, pen);   // verify: the cut prices can't be read, every time (Try again fails again)
    if (p === "/api/league-events") return answer(200, { ok: true, events: [{ event: "ups_contract_deadline", date: "2026-09-06" }] });
    return answer(404, { ok: false, error: "not_recorded" });
  }
  window.fetch = function (url, o) {
    var u; try { u = new URL(typeof url === "string" ? url : url.url, location.href); } catch (e) { return Promise.reject(new TypeError("Preview: bad address")); }
    var m = String((o && o.method) || "GET").toUpperCase();
    if (u.origin === location.origin) return guarded(url, o);   // the page's own files (the guard still refuses a write)
    var b = null; try { b = o && o.body ? JSON.parse(o.body) : null; } catch (e) { b = null; }
    return route(u, m, b);   // every other address: answered here, never requested
  };
  window.__pvScenario = scn;
  document.addEventListener("DOMContentLoaded", function () {
    var el = document.createElement("div"); el.className = "pvbanner"; el.textContent = "PREVIEW · recorded data · nothing is sent";
    document.body.appendChild(el);
  });
})();
