// COPY, do not edit: the released phone app's injury_status.js at 6180ab9d, without its comments. Made by tests/live_phone_copy.check.mjs --write.
// source sha256 b603856a7f347f5b7871667d88449fed32e4a9d6041ed11e964cb0c00dbe93ad
/* eslint-disable */
export default function install(self) {
const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});
(function (root) {
  "use strict";
  var TTL = 5 * 60 * 1000;
  var SHORT = { Out: "OUT", Doubtful: "D", Questionable: "Q" };
  var SEV = { Out: "out", Doubtful: "d", Questionable: "q" };
  var GAME_TOKEN = { OUT: "Out", DOUBTFUL: "Doubtful", QUESTIONABLE: "Questionable" };
  var ROSTER = { "IR": ["IR", "Injured reserve"], "IR-R": ["IR", "Injured reserve – designated to return"], "IR-PUP": ["PUP", "Physically unable to perform"],
    "IR-NFI": ["NFI", "Non-football injury list"], "SUSPENDED": ["SUSP", "Suspended"], "HOLDOUT": ["HOLD", "Holdout"], "RETIRED": ["RET", "Retired"] };
  var ROSTER_CHIP = { "IR-R": "IR" };
  var NFLV_TO_MFL = { GB: "GBP", JAX: "JAC", KC: "KCC", LA: "LAR", LV: "LVR", NE: "NEP", NO: "NOS", SF: "SFO", TB: "TBB" };
  var ABOUT = "Injury status uses MFL for the current designation and checks it against the official NFL report. If they disagree, the player page calls it out.";
  function str(v) { return v == null ? "" : String(v).trim(); }
  function int(v) { var n = parseInt(v, 10); return isFinite(n) ? n : 0; }
  var memo = { data: null, mapped: null };
  function mappedOf(d) {
    if (memo.data === d) return memo.mapped;
    var m = null;
    if (d && d.mapped_mfl_ids) { m = {}; d.mapped_mfl_ids.forEach(function (id) { m[String(id)] = 1; }); }
    memo.data = d; memo.mapped = m;
    return m;
  }
  function why(feed) {
    var r = str(feed && feed.reason);
    if (/not out yet/.test(r) || /has no Wk \d+ rows/.test(r)) return "Not posted yet";
    if (/id map/.test(r)) return "Players couldn’t be matched to it";
    if (/not updated for/.test(r)) return "Not updated recently";
    if (/current NFL week unknown/.test(r)) return "The current NFL week couldn’t be read";
    if (/age unknown/.test(r)) return "Couldn’t confirm it’s current";
    return "Couldn’t be read";
  }
  function practiceText(p) {
    return str(p).replace(/ (Participation )?in Practice$/i, "").replace(/^Did Not Participate$/i, "did not practice").toLowerCase();
  }
  function fresh(read, now) {
    return !!(read && read.state === "ok" && read.data && (now - (read.at || 0)) <= TTL);
  }
  function fromMflStore(store, season, week, pid) {
    if (!store || !store.status || !(int(week) > 0) || !store.known || !store.known(season, week)) return null;
    var tok = str(store.status(season, week, pid)).toUpperCase(), det = str(store.detail ? store.detail(season, week, pid) : "") || null;
    if (GAME_TOKEN[tok]) return { mfl: { status: GAME_TOKEN[tok], week: int(week), details: det } };
    if (ROSTER[tok]) return { roster: { chip: ROSTER[tok][0], label: ROSTER[tok][1], detail: det } };
    return { none: true, week: int(week) };
  }
  function chip(t, cls, title, src) { return { t: t, cls: cls, title: title, src: src }; }
  function backText(exp, now) {
    var s = str(exp); if (!s) return "";
    var m = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})$/.exec(s);
    if (m) {
      var mo = "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(m[1].toLowerCase()) / 3;
      var at = Date.UTC(parseInt(m[3], 10), mo, parseInt(m[2], 10)) + 24 * 3600 * 1000;
      if (mo === (mo | 0) && at < (now != null ? now : Date.now())) return "";
      return m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + " " + parseInt(m[2], 10);
    }
    return s.length > 24 ? s.slice(0, 23) + "…" : s;
  }
  function rosterChip(ro, now) {
    var t = ROSTER_CHIP[ro.chip] || ro.chip, back = backText(ro.exp_return, now);
    var c = chip(t, t === "HOLD" ? "ho" : "res", ro.label + (ro.detail ? " (" + ro.detail + ")" : "") + (back ? " · expected back " + back : ""), "roster");
    if (back) c.back = back;
    return c;
  }
  function gameChip(status, src, detail) {
    return chip(SHORT[status], SEV[status], status + (detail ? " (" + detail + ")" : ""), src);
  }
  function rosterLine(ro, now) { var b = backText(ro.exp_return, now); return "MFL roster: " + ro.label + (ro.detail ? " (" + ro.detail + ")" : "") + (b ? " · expected back " + b : ""); }
  function mflLine(m) { return "MFL: " + m.status + (m.details ? " (" + m.details + ")" : ""); }
  function resolve(read, pid, team, opts) {
    opts = opts || {};
    var now = opts.now != null ? opts.now : Date.now();
    pid = str(pid); team = str(team).toUpperCase(); team = NFLV_TO_MFL[team] || team;
    var out = { chips: [], warning: null, lines: [], disagree: false, label: "" };
    if (!fresh(read, now)) {
      var fb = opts.fallback;
      out.lines.push(read && read.state === "error" ? "Injury status couldn’t be loaded." : "Checking injury status…");
      if (fb && fb.roster) { out.chips.push(rosterChip(fb.roster, now)); out.lines.push(rosterLine(fb.roster, now).replace(/^MFL roster:/, "MFL roster (this page’s read):")); }
      else if (fb && fb.mfl) { out.chips.push(gameChip(fb.mfl.status, "mfl", fb.mfl.details)); out.lines.push(mflLine(fb.mfl).replace(/^MFL:/, "MFL (this page’s read):")); }
      else if (fb && fb.none) out.lines.push("MFL (this page’s read): No designation");
      out.label = out.chips.map(function (c) { return c.t; }).join(" ");
      return out;
    }
    var d = read.data, p = (d.players || {})[pid] || {};
    var rf = d.report_feed || {}, rof = d.roster_feed || {}, mf = d.mfl_feed || null;
    var mapped = mappedOf(d);
    var m = p.mfl || null, r = rf.current ? (p.report || null) : null, pr = p.prior || null, ro = p.roster || null;
    var rWeek = int(rf.week);
    var teamReported = rf.current && (rf.teams_mfl || []).indexOf(team) >= 0;
    var canMatch = !!(mapped && mapped[pid]) && team && team !== "FA" && team !== "FA*";
    var notListed = rf.current && teamReported && canMatch && !p.report;
    if (ro) out.chips.push(rosterChip(ro, now));
    else if (m) out.chips.push(gameChip(m.status, "mfl", m.details));
    else if (r && r.status) out.chips.push(gameChip(r.status, "nfl", r.injury));
    var mflSays = ro ? null : (m ? m.status : (mf && mf.ok ? "" : null));
    var nflSays = r && r.status ? r.status : (notListed ? "not listed" : null);
    if (mflSays !== null && nflSays !== null && mflSays !== nflSays && !(mflSays === "" && nflSays === "not listed")) {
      out.disagree = true;
      out.warning = { title: "Injury sources disagree", lines: [
        mflSays ? mflLine(m) : "MFL: No designation",
        "Official NFL report: " + (nflSays === "not listed" ? "Not listed for Week " + rWeek : nflSays + " for Week " + rWeek + (r.injury ? " (" + r.injury + ")" : "")),
      ] };
    }
    if (ro) out.lines.push(rosterLine(ro, now));
    else if (rof && rof.ok === false && mf && mf.ok) out.lines.push("MFL roster designations (IR, PUP …) couldn’t be read.");
    if (!out.disagree) {
      if (m) out.lines.push(mflLine(m));
      else if (ro) {   }
      else if (mf && mf.ok) out.lines.push("MFL: No designation");
      else out.lines.push("MFL: Couldn’t be read");
      if (!rf.current) out.lines.push("Official NFL report: " + (rf.ok || rf.reason ? why(rf) : "Unavailable"));
      else if (p.report) {
        out.lines.push("Official NFL report: " + (p.report.status ? p.report.status + " for Week " + rWeek : "Listed for Week " + rWeek + ", no game status yet") +
          (p.report.injury ? " (" + p.report.injury + ")" : "") + (p.report.practice ? " · practice: " + practiceText(p.report.practice) : ""));
      }
      else if (!mapped) out.lines.push("Official NFL report: Couldn’t tell whether he’s on it");
      else if (!mapped[pid]) out.lines.push("Official NFL report: No verified NFL id, so he can’t be matched");
      else if (!team || team === "FA" || team === "FA*") out.lines.push("Official NFL report: Free agent, not on a team’s report");
      else if (teamReported) out.lines.push("Official NFL report: Not listed for Week " + rWeek);
      else out.lines.push("Official NFL report: Week " + rWeek + " not posted yet for " + team + " (or a bye)");
    } else if (p.report && p.report.practice) {
      out.lines.push("Practice (official report): " + practiceText(p.report.practice));
    }
    if (pr) out.lines.push("Official NFL report for Week " + pr.week + " (final): " + pr.status + (pr.injury ? " (" + pr.injury + ")" : ""));
    out.label = out.chips.map(function (c) { return c.t; }).join(" ");
    return out;
  }
  function optText(res) {
    return res && res.chips.length ? "  ·  " + res.chips.map(function (c) { return c.t; }).join(" ") : "";
  }
  function aboutText() { return ABOUT; }
  function noteText(read, opts) {
    opts = opts || {};
    var now = opts.now != null ? opts.now : Date.now();
    if (!fresh(read, now)) {
      if (read && read.state === "error") return opts.fallback ? "Injury status couldn’t be loaded; tags are MFL’s from this page’s own read." : "Injury status couldn’t be loaded, so no injury tags are shown.";
      return "Checking injury status…";
    }
    var rf = read.data.report_feed || {}, mfBad = !(read.data.mfl_feed && read.data.mfl_feed.ok);
    var rfDown = rf.ok === false || (!rf.current && !/not out yet|has no Wk \d+ rows/.test(str(rf.reason)));
    if (mfBad && !rf.current) return "Injury status couldn’t be read, so injury tags may be missing.";
    if (mfBad) return "MFL’s injury list couldn’t be read; tags come from the official NFL report.";
    if (rfDown) return "The official NFL report can’t be checked right now; tags are MFL’s alone.";
    return "";
  }
  function createLoader(url, fetchImpl) {
    var st = { season: "", state: "idle", data: null, at: 0, loading: false };
    function load(season, onChange) {
      season = str(season);
      if (!season || st.loading) return;
      var now = Date.now();
      if (st.season === season && st.state === "ok" && now - st.at < TTL) return;
      if (st.season === season && st.state === "error" && now - st.at < 60 * 1000) return;
      if (st.season !== season) { st.data = null; st.state = "loading"; }
      st.season = season; st.loading = true;
      (fetchImpl || root.fetch)(url(season), { mode: "cors", credentials: "omit" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { st.data = j && j.ok ? j : null; st.state = st.data ? "ok" : "error"; },
              function () { st.data = null; st.state = "error"; })
        .then(function () { st.at = Date.now(); st.loading = false; if (onChange) onChange(); });
    }
    return { load: load, read: function () { return st; } };
  }
  root.UPSInjuryStatus = { backText: backText, TTL: TTL, resolve: resolve, optText: optText, noteText: noteText, aboutText: aboutText, fromMflStore: fromMflStore,
    createLoader: createLoader, fresh: fresh };
})(typeof window !== "undefined" ? window : this);
}
