/* UPS 2.0 player card (R33, Keith 2026-12-02): the Schedule tab (this week's matchup and his NFL team's season), the injury detail with
   MFL's expected return, and the bio. Plain script (browser) and CommonJS (tests). Pure: no network, no DOM, no storage; the clock is a
   parameter (now, in ms). ES5 only. Every value that comes from a data source goes through esc().

   Sources (all already read by the production worker's public routes, no sign-in):
     schedule   S.intel.cal.data.days: MFL's whole-season NFL schedule (kickoff, seconds left, each club's score), byeOf: MFL's bye weeks
     matchup    S.intel.mu[week].data.games: the worker's lineup matchups (each club's game this week and its MFL defense ranks)
     injury     S.intel.status.data: /api/player-status (MFL's injuries export, MFL roster designations, the official NFL report), with
                MFL's expected return kept apart in data.returns (lib/data.js) so the lineup checks never read it
     bio        S.intel.bio[id]: MFL's player details (TYPE=players&DETAILS=1 for one player)
   Nothing is guessed: a missing field is left out or said to be missing; a week with no game listed is a bye only when MFL's bye week says so. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.plcard = api; }
})(typeof self !== "undefined" ? self : this, function (F) {
  "use strict";
  var esc = F.esc;
  var REG_WEEKS = 18;   // the NFL regular season; MFL's schedule also lists the postseason, which is not shown
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function str(v) { return v == null ? "" : String(v).trim(); }
  function intOf(v) { var s = str(v); return /^-?\d+$/.test(s) ? parseInt(s, 10) : null; }
  function ordinal(n) { var v = n % 100; return n + (v >= 11 && v <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"); }

  // ---------- dates, all in Eastern Time ----------
  function etParts(ms) {
    if (!isFinite(ms)) return null;
    try {
      var m = {};
      new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })
        .formatToParts(new Date(ms)).forEach(function (p) { m[p.type] = p.value; });
      return m;
    } catch (e) { return null; }
  }
  // "2026-12-06" for a moment, as the calendar date in Eastern Time
  function etYmd(ms) {
    var m = etParts(ms); if (!m) return "";
    return m.year + "-" + ("0" + m.month).slice(-2) + "-" + ("0" + m.day).slice(-2);
  }
  // "Sun 12/6 · 1:00 PM ET" for a kickoff in Unix seconds
  function kickoffText(unix) {
    var n = Number(unix); if (!isFinite(n) || n <= 0) return "";
    var m = etParts(n * 1000); if (!m) return "";
    return m.weekday + " " + m.month + "/" + m.day + " · " + m.hour + ":" + m.minute + " " + (m.dayPeriod || "") + " ET";
  }
  // a plain calendar date ("2026-12-06" or MFL's "Dec 6, 2026") -> { ymd, text } or null; never a guess
  function calDate(v) {
    var s = str(v), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) { var mo = parseInt(m[2], 10), d = parseInt(m[3], 10); if (mo < 1 || mo > 12 || d < 1 || d > 31) return null; return { ymd: s, text: MONTHS[mo - 1] + " " + d + ", " + m[1] }; }
    m = /^([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}), (\d{4})$/.exec(s);
    if (m) { var i = MONTHS.indexOf(m[1]); if (i < 0) return null; var dd = parseInt(m[2], 10); if (dd < 1 || dd > 31) return null; return { ymd: m[3] + "-" + ("0" + (i + 1)).slice(-2) + "-" + ("0" + dd).slice(-2), text: MONTHS[i] + " " + dd + ", " + m[3] }; }
    return null;
  }
  function stamp(iso) { return F.etStamp(iso) || ""; }

  // ---------- Schedule tab ----------
  // His club's game in one week of the season schedule -> { kind: "game", opp, home, kickoff, state: "final"|"live"|"scheduled"|"unknown", us, them }
  //                                                       { kind: "bye" } | { kind: "none" } (no game listed and MFL's bye week is another week)
  function weekGame(cal, club, w) {
    var days = cal && cal.days && cal.days[String(w)];
    var list = Array.isArray(days) ? days : [];
    for (var i = 0; i < list.length; i++) {
      var g = list[i], tm = g && Array.isArray(g.teams) ? g.teams : [];
      if (tm.length !== 2) continue;
      var a = tm[0], b = tm[1], mine = str(a.id).toUpperCase() === club ? a : str(b.id).toUpperCase() === club ? b : null;
      if (!mine) continue;
      var opp = mine === a ? b : a, secs = intOf(g.secs), us = intOf(mine.score), them = intOf(opp.score);
      var scored = us != null && them != null;
      var state = secs === 0 && scored ? "final" : secs != null && secs > 0 && secs < 3600 ? "live" : secs === 3600 && !scored ? "scheduled" : "unknown";
      if (secs === 3600 && scored && us === 0 && them === 0) state = "scheduled";
      return { kind: "game", opp: str(opp.id).toUpperCase(), home: str(mine.isHome) === "1", kickoff: intOf(g.kickoff), state: state, us: us, them: them };
    }
    var bye = cal && cal.byeOf ? cal.byeOf[club] : null;
    return bye === w ? { kind: "bye" } : { kind: "none" };
  }
  // the opponent's MFL defense rank against what this player does (QB, WR, TE: pass; RB: run), from this week's matchup read; else null
  function defRank(mu, opp, pos) {
    var g = mu && mu.games ? mu.games[opp] : null; if (!g) return null;
    var k = pos === "RB" ? "rushDefRank" : pos === "QB" || pos === "WR" || pos === "TE" ? "passDefRank" : "";
    var n = k ? g[k] : null;
    return typeof n === "number" && n >= 1 && n <= 32 ? { n: n, what: pos === "RB" ? "run" : "pass" } : null;
  }
  function oppLabel(x) { return (x.home ? "vs " : "@ ") + esc(x.opp); }
  function resultText(x) {
    if (x.state === "final") return "Final · " + (x.us > x.them ? "W" : x.us < x.them ? "L" : "T") + " " + x.us + "–" + x.them;
    if (x.state === "live") return "In progress";
    var k = kickoffText(x.kickoff);
    if (x.state === "scheduled") return k || "Kickoff not set";
    return k ? k + " · result not in yet" : "Result not in yet";
  }

  // The whole tab. opts: { now } (ms). S.model.week is the current fantasy week.
  function scheduleTab(S, p, opts) {
    var club = str(p.nflTeam).toUpperCase(), cur = S.model ? S.model.week : null;
    if (!club || club === "FA") return '<div class="sec2 first">Schedule</div><div class="ex">No NFL team, so no NFL schedule.</div>';
    var rec = S.intel && S.intel.cal;
    if (!rec || rec.state === "loading") return '<div class="sec2 first">Schedule</div><div class="ex" aria-busy="true">Loading the NFL schedule…</div>';
    if (rec.state !== "ok" || !rec.data || !rec.data.days) return '<div class="sec2 first">Schedule</div><div class="ex wn">The NFL schedule didn’t load. <button class="link" data-act="plschedretry">Try again</button></div>';
    var cal = rec.data, mr = S.intel.mu && cur ? S.intel.mu[cur] : null, mu = mr && mr.state === "ok" ? mr.data : null;
    var out = "";
    // this week's matchup
    if (cur) {
      var t = weekGame(cal, club, cur);
      out += '<div class="sec2 first">This week · Week ' + esc(cur) + "</div>";
      if (t.kind === "bye") out += '<div class="ex">Bye week. No game.</div>';
      else if (t.kind === "none") out += '<div class="ex">No game listed for ' + esc(club) + " this week.</div>";
      else {
        var r = defRank(mu, t.opp, p.pos);
        out += '<div class="kv"><b>Opponent</b><span>' + oppLabel(t) + "</span><b>" + (t.state === "final" || t.state === "live" ? "Game" : "Kickoff") + "</b><span>" + esc(resultText(t)) + "</span>" +
          (r ? "<b>" + esc(t.opp) + " " + r.what + " defense</b><span>" + esc(ordinal(r.n)) + " of 32<small class=\"mu\">MFL rank; 1st is the toughest</small></span>" : "") + "</div>";
      }
    }
    // the season
    var rows = "";
    for (var w = 1; w <= REG_WEEKS; w++) {
      if (!own(cal.days, String(w)) && !(cal.byeOf && cal.byeOf[club] === w)) continue;
      var x = weekGame(cal, club, w), now = cur === w;
      var opp = x.kind === "game" ? oppLabel(x) : x.kind === "bye" ? "Bye" : "—";
      var when = x.kind === "game" ? esc(resultText(x)) : x.kind === "bye" ? "No game" : "No game listed";
      var rk = x.kind === "game" && x.state !== "final" && x.state !== "live" && w > (cur || 0) ? defRank(mu, x.opp, p.pos) : null;
      rows += "<tr" + (now ? ' class="lgme" aria-current="true"' : "") + '><td class="rk">' + w + '</td><td class="t">' + opp + '</td><td class="t">' + when + (rk ? '<small class="mu plrk">' + esc(x.opp) + " " + rk.what + " D " + esc(ordinal(rk.n)) + "</small>" : "") + "</td></tr>";
    }
    out += '<div class="sec2">' + esc(club) + " season</div>" +
      (rows ? '<div class="lgtw"><table class="lgt plsch"><thead><tr><th scope="col" class="t">Wk</th><th scope="col" class="t">Opp</th><th scope="col" class="t">Kickoff or result</th></tr></thead><tbody>' + rows + "</tbody></table></div>" : '<div class="ex">No games listed.</div>');
    out += '<div class="ex mt6">' + esc(club) + "’s games, his current NFL team. Times are Eastern. Source: MFL’s NFL schedule" + (rec.at ? ", read " + esc(F.etStamp(new Date(rec.at).toISOString()) || "") : "") + ".</div>";
    return out;
  }

  // ---------- injury detail ----------
  var PRACTICE = { "Did Not Participate In Practice": "Did not practice", "Limited Participation in Practice": "Limited practice", "Full Participation in Practice": "Full practice" };
  // -> { has: bool, html } . fresh: the injury read is still inside the freshness window the roster chips use (lib/roster.js injuryFresh).
  function injuryInfo(S, p, opts) {
    var now = opts && opts.now, fresh = !!(opts && opts.fresh);
    var rec = S.intel && S.intel.status;
    if (!rec || rec.state === "loading") return { has: false, line: "", html: '<div class="sec2">Injury</div><div class="ex" aria-busy="true">Checking injuries…</div>' };
    if (rec.state !== "ok" || !rec.data || !fresh) return { has: false, line: "", html: '<div class="sec2">Injury</div><div class="ex wn">Injury status can’t be checked right now.</div>' };
    var d = rec.data, e = (d.players && d.players[p.id]) || {}, ret = (d.returns && d.returns[p.id]) || {};
    var mf = d.mfl_feed || {}, rf = d.report_feed || {}, of = d.roster_feed || {};
    // Each source counts only while it is valid on its own, by the shared resolver's rules (site/shared/injury_status.js resolve): the official
    // report only when report_feed.current is true (a fresh read can still carry last week's rows: #1572 Codex finding 1); MFL's game status and
    // MFL's roster designations unless their feed says it failed (ok === false). MFL's expected return goes with the MFL source it came from.
    var mflOk = mf.ok !== false, rosOk = of.ok !== false, repOk = rf.current === true;
    var mfl = mflOk ? e.mfl || null : null, rep = repOk ? e.report || null : null, ros = rosOk ? e.roster || null : null;
    var kv = [], line = [];
    if (ros && (ros.label || ros.status)) {
      kv.push(["Roster designation", esc(ros.label || ros.status) + (ros.detail ? " · " + esc(ros.detail) : ""), "MFL" + (of.updated_utc ? ", updated " + esc(stamp(of.updated_utc)) : "")]);
      line.push(str(ros.label || ros.status));
    }
    if (mfl && mfl.status) {
      kv.push(["Game status", esc(mfl.status) + (mfl.details ? " · " + esc(mfl.details) : "") + (mfl.week ? " · Week " + esc(mfl.week) : ""), "MFL injuries" + (mf.updated_utc ? ", updated " + esc(stamp(mf.updated_utc)) : "")]);
      line.push(str(mfl.status) + (mfl.details ? " · " + str(mfl.details) : ""));
    }
    if (rep && (rep.status || rep.injury || rep.practice)) {
      var pr = rep.practice ? (PRACTICE[rep.practice] || str(rep.practice)) : "";
      kv.push(["Official NFL report", [rep.status ? esc(rep.status) : "No game status", rep.injury ? esc(rep.injury) : "", pr ? esc(pr) : ""].filter(Boolean).join(" · "),
        "Week " + esc(rf.week || "") + (rf.updated_utc ? ", updated " + esc(stamp(rf.updated_utc)) : "")]);
      if (!line.length && rep.status) line.push(str(rep.status) + (rep.injury ? " · " + str(rep.injury) : ""));
    }
    // MFL's expected return: its own estimate (Keith 2026-12-02), never a clearance; the lineup checks don't use it
    var rm = mfl ? ret.mfl : null, rr = ros ? ret.roster : null;
    var rd = calDate(rm && rm.return_date) || calDate(rm && rm.exp_return) || calDate(rr && rr.exp_return);
    var rawRet = str((rm && (rm.exp_return || rm.return_date)) || (rr && rr.exp_return));
    if (kv.length) {
      var today = now != null ? etYmd(now) : "";
      if (rd) kv.push(["Expected return", esc(rd.text) + (today && rd.ymd < today ? '<small class="wn">This date has passed; MFL hasn’t updated it.</small>' : ""), "MFL’s estimate"]);
      else if (rawRet) kv.push(["Expected return", esc(rawRet), "MFL’s estimate, as MFL wrote it"]);
      else kv.push(["Expected return", "No date given", "MFL"]);
      if (rd && !(today && rd.ymd < today)) line.push("MFL est. return " + rd.text.replace(/, \d{4}$/, ""));
    }
    var facts = kv.length, notes = [];
    if (!repOk) notes.push("The official NFL report isn’t available right now.");
    if (!mflOk) notes.push("MFL’s injury list couldn’t be read right now.");
    var none = mflOk ? "No injury listed" + (mf.updated_utc ? " (MFL, " + esc(stamp(mf.updated_utc)) + ")" : "") + "." : "";
    var html = '<div class="sec2">Injury</div>' + (facts ? '<div class="kv">' + kv.map(function (r) { return "<b>" + esc(r[0]) + "</b><span>" + r[1] + (r[2] ? '<small class="mu">' + r[2] + "</small>" : "") + "</span>"; }).join("") + "</div>" : (none ? '<div class="ex">' + none + "</div>" : "")) +
      notes.map(function (n) { return '<div class="ex">' + n + "</div>"; }).join("");
    return { has: facts > 0 && line.length > 0, line: line.join(" · "), html: html };
  }

  // ---------- bio ----------
  // rec: S.intel.bio[id] = { state, data: MFL's player row } ; -> html
  function bioBlock(rec, opts) {
    var now = opts && opts.now;
    if (!rec || rec.state === "loading") return '<div class="sec2">Bio</div><div class="ex" aria-busy="true">Loading…</div>';
    if (rec.state === "absent") return "";
    if (rec.state !== "ok" || !rec.data) return '<div class="sec2">Bio</div><div class="ex wn">His bio didn’t load. <button class="link" data-act="plbioretry">Try again</button></div>';
    var b = rec.data, kv = [];
    var born = intOf(b.birthdate);
    if (born != null && born > 0 && now != null) {
      var by = etParts(born * 1000), ny = etParts(now);
      if (by && ny) {
        var age = parseInt(ny.year, 10) - parseInt(by.year, 10);
        if (parseInt(ny.month, 10) < parseInt(by.month, 10) || (ny.month === by.month && parseInt(ny.day, 10) < parseInt(by.day, 10))) age--;
        if (age > 15 && age < 60) kv.push(["Age", age + '<small class="mu">Born ' + esc(MONTHS[parseInt(by.month, 10) - 1] + " " + by.day + ", " + by.year) + "</small>"]);
      }
    }
    var ht = intOf(b.height), wt = intOf(b.weight);
    if (ht != null && ht >= 60 && ht <= 90) kv.push(["Height", Math.floor(ht / 12) + "′" + (ht % 12) + "″"]);
    if (wt != null && wt >= 140 && wt <= 420) kv.push(["Weight", wt + " lb"]);
    if (str(b.college)) kv.push(["College", esc(b.college)]);
    var dy = intOf(b.draft_year), dr = intOf(b.draft_round), dp = intOf(b.draft_pick);
    if (dy != null && dr != null && dr >= 1) kv.push(["NFL draft", esc(dy) + " · round " + dr + (dp != null && dp >= 1 ? ", pick " + dp : "") + (str(b.draft_team) ? " · " + esc(b.draft_team) : "")]);
    else if (dy != null) kv.push(["NFL draft", esc(dy) + " class"]);
    if (str(b.jersey)) kv.push(["Jersey", "#" + esc(b.jersey)]);
    if (!kv.length) return '<div class="sec2">Bio</div><div class="ex">MFL lists no bio details for him.</div>';
    return '<div class="sec2">Bio</div><div class="kv">' + kv.map(function (r) { return "<b>" + r[0] + "</b><span>" + r[1] + "</span>"; }).join("") + '</div><div class="ex">Source: MFL player details.</div>';
  }

  return { scheduleTab: scheduleTab, weekGame: weekGame, defRank: defRank, kickoffText: kickoffText, calDate: calDate, etYmd: etYmd, injuryInfo: injuryInfo, bioBlock: bioBlock };
});
