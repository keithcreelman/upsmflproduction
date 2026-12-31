/* UPS 2027 Preview 0: draws the two screens as HTML strings. Pure functions of one state object, so they run the same in
   a phone, in the headless browser check and in the offline tests. Every piece of text that comes from a data source goes
   through esc(). There are no buttons that change anything: a row opens a profile, a chip opens an explanation, and that is all. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(
    req ? require("./format.js") : root.UPS2027.format,
    req ? require("./contract.js") : root.UPS2027.contract,
    req ? require("./model.js") : root.UPS2027.model,
    req ? require("./photo.js") : root.UPS2027.photo,
    req ? require("./sample.js") : root.UPS2027.sample,
    req ? require("./roster.js") : root.UPS2027.roster,
    req ? require("./tabviews.js") : root.UPS2027.tabviews,
    req ? require("./coverage.js") : root.UPS2027.coverage,
    req ? require("./planner.js") : root.UPS2027.planner,
    req ? require("./standview.js") : root.UPS2027.standview,
    req ? require("./plcard.js") : root.UPS2027.plcard
  );
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.views = api; }
})(typeof self !== "undefined" ? self : this, function (F, C, M, P, SM, R, TV, COV, PL, SV, PC) {
  "use strict";

  var esc = F.esc, money = F.money, commonCode = F.commonCode;
  var NAVS = [
    ["home", "Home", "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"],
    ["team", "Team", "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.3 2.7-5 6-5s6 1.7 6 5M16 11a2.5 2.5 0 1 0 0-5M17 15c2.5.3 4 1.8 4 5"],
    ["market", "Market", "M3 12l9-9h8v8l-9 9zM15 8.5h.01"],
    ["league", "League", "M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8"]
  ];
  var LATER = {
    home: "Your lineup check, deadlines and what needs you. Home is reviewed last, so it is not in Preview 0.",
    market: "Find players, bids and waivers. Market is still in design review, so it is not in Preview 0.",
    league: "Standings, scores and schedule. Not in Preview 0."
  };

  // R9: K and P on every badge, heading and label (MFL's PK and PN remain the color class only)
  function posText(pos) { return pos === "PK" ? "K" : pos === "PN" ? "P" : pos; }
  function pcx(pos) { return '<span class="pc ' + esc(pos) + '">' + esc(posText(pos)) + "</span>"; }
  function chip(cls, text) { return '<span class="chip ' + cls + '">' + text + "</span>"; }
  function team(S) { return S.model && S.model.teams.filter(function (t) { return t.id === S.teamId; })[0] || (S.model && S.model.teams[0]) || null; }

  function skeletonRows(n) {
    var s = "";
    for (var i = 0; i < n; i++) s += '<div class="rx"><div class="in"><div class="sk w60"></div><div class="sk w40"></div></div><div class="sk w20"></div></div>';
    return s;
  }

  // R8: the heading and the freshness line are the first thing INSIDE the scrolling area (#scroll), so they scroll away; the Team tabs that follow
  // them stick to its top (.tabs.stk), and the marker above it stays one line.
  // `help` (Standings): the heading's ⓘ opens that screen's Help, which links on to About
  // R22 (Keith 2026-11-30): on the live targets every heading carries 🔍, which opens Players (search and leaders, lib/finder.js)
  var FIND_ON = false, FIND_LABEL = "Find a player";
  // D1 (Keith 2026-11-30, "Split them"): ⓘ always means help for this screen; the gear always opens Settings (account and sign-in, display, reload)
  // Keith 2026-11-30 ("that settings gear is wonky"): a standard, symmetric gear; the search button uses the matching line icon (the 🔍 emoji was gray)
  var SETTINGS_BTN = '<button class="ib" data-act="about" aria-label="Settings"><svg class="gear" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg></button>';
  var FIND_ICON = '<svg class="gear" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/></svg>';
  function header(title, asof, help) {
    return '<div class="hdw"><div class="hd"><h1>' + esc(title) + "</h1>" + (FIND_ON ? '<button class="ib" data-act="find" aria-label="' + FIND_LABEL + '">' + FIND_ICON + "</button>" : "") + (help ? '<button class="ib" data-act="help" aria-label="Help for this screen">ⓘ</button>' : "") + SETTINGS_BTN + "</div>" + (asof ? '<div class="asof">' + asof + "</div>" : "") + "</div>";
  }

  // Site review C-18: one freshness line (Home and Team) with the data's age; ▲ in the warning color once it is older than 15 minutes, or when
  // the background refresh (C-25) couldn't update it. The age is worked out on each redraw (a tap, data arriving, coming back to the app).
  var STALE_MS = 15 * 60 * 1000;
  function asOfLine(S) {
    var m = S.model;
    if (!m) return S.load.core === "error" ? '<span class="wn">▲</span> Couldn’t reach the league data' : "Loading…";
    var t = F.etStamp(m.asOf), at = Date.parse(m.asOf), bg = S.bg || {};
    // the recorded copy (Preview 0) is a dated snapshot by design and says so elsewhere: no age, no warning mark
    if (S.recorded) return '<span class="ok">✓</span> Data as of ' + esc(t || "just now") + (m.week ? " · Week " + m.week : "");
    var warn = !isFinite(at) || Date.now() - at > STALE_MS || bg.state === "failed";
    return (warn ? '<span class="wn">▲</span>' : '<span class="ok">✓</span>') + " Data as of " + esc(t || "just now") +
      (isFinite(at) ? ' · ' + esc(F.ageText(at)) : "") + (m.week ? " · Week " + m.week : "") +
      (bg.state === "loading" ? " · updating…" : bg.state === "failed" ? " · couldn’t update" : "");
  }

  // ---------- Team screen ----------
  // The team picker row carries the Team screen's ONE help control (ⓘ). Its text depends on the tab (tabviews.helpHtml).
  // site review D-02: the team and the week are one context bar (team, week, help), so the roster starts higher; weekBtn is "" where no week applies
  function teamPicker(t, weekBtn) {
    return '<div class="tprow ctxbar"><button class="tp" data-act="teams" aria-label="Viewing ' + esc(t.name) + '. Change team">' +
      '<span class="tpi"><img alt="" data-chain="' + esc(JSON.stringify(t.icon ? [t.icon] : [])) + '" referrerpolicy="no-referrer"></span>' +
      '<span class="tpt"><small>Viewing</small><b>' + esc(t.name) + "</b></span><span class=\"go\" aria-hidden=\"true\">▾</span></button>" + (weekBtn || "") +
      '<button class="ib" data-act="help" aria-label="Help for this screen">ⓘ</button></div>';
  }
  function helpSheet(S) {
    return '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Help for this screen" tabindex="-1"><div class="grab"></div><div class="top"><h3>Help</h3><button class="btn" data-act="close">Close</button></div><div class="helpb">' + TV.screenHelp(S) + "</div></div></div>";
  }

  function countsLine(t, lim) {
    function of(n, l) { return n + (l ? " of " + l : ""); }
    return '<div class="cap"><b>Active ' + of(t.counts.active, lim.roster) + "</b> · Taxi " + of(t.counts.taxi, lim.taxi) + " · IR " + of(t.counts.ir, lim.ir) + "</div>";
  }

  var VIEWS = [["lineup", "Lineup"], ["byes", "Byes"]];
  function seg(view) {
    return '<div class="seg" role="group" aria-label="Roster view">' +
      VIEWS.map(function (o) { return '<button data-act="view" data-v="' + o[0] + '" aria-pressed="' + (view === o[0]) + '">' + o[1] + "</button>"; }).join("") + "</div>";
  }

  // "(4th)": where the opponent ranks in UPS points allowed per game to his position, 1st = the most (a good matchup). From the same games read as
  // the opponent and kickoff, so no extra request. Nothing is drawn when there is no rank. Top third green, bottom third red; the number says it too.
  function matchupRank(S, p, wk) {
    var mr = S.intel && S.intel.mu && S.intel.mu[wk], g = R.gameOf(S, p.nflTeam, wk);
    if (!PC || !mr || mr.state !== "ok" || !g || !g.opp || R.onBye(p, wk)) return "";
    var r = PC.defRank(mr.data, String(g.opp).toUpperCase(), p.pos, "ok");
    if (!r || r.none || !r.n) return "";
    var third = Math.floor(r.of * 10 / 32), tone = r.n <= third ? " good" : r.n > r.of - third ? " tough" : "";
    var words = esc(F.commonCode(g.opp)) + " allows the " + esc(ordinalOf(r.n)) + "-most UPS points to his position, of " + r.of;
    return ' <span class="mrk' + tone + '" title="' + words + '" aria-label="' + words + '">(' + esc(ordinalOf(r.n)) + ")</span>";
  }
  function ordinalOf(n) { var v = n % 100, t = n % 10; return n + (v >= 11 && v <= 13 ? "th" : t === 1 ? "st" : t === 2 ? "nd" : t === 3 ? "rd" : "th"); }

  // Keith 2026-12-09 ("all needs to be aligned keep it consistent"): the swap sheets write a player the way his lineup row does, team, opponent with
  // its rank and kickoff, with the projection in its own right column. `skip`: words already said beside it ("Bye week").
  function matchupLine(S, p, wk, skip) {
    var o = R.oppText(S, p, wk), k = R.onBye(p, wk) ? { state: "none" } : R.kickoffInfo(S, p, wk);
    return [p.nflTeam ? nw(F.commonCode(p.nflTeam)) : "", o && o !== skip ? nw(o) + matchupRank(S, p, wk) : "",
      k.state === "known" ? nw(k.text) : k.state === "unknown" ? "Kickoff unavailable" : ""].filter(Boolean).join(" · ");
  }
  function projCol(text) {
    if (!text) return "";
    var m = /^Proj\. (.+)$/.exec(text);
    return '<span class="sopj">' + (m ? "Proj. <b>" + esc(m[1]) + "</b>" : esc(text)) + "</span>";
  }

  // ---------- the week on screen ----------
  function weekBar(S, wi) {
    if (!wi.cur) return "";
    var past = wi.past, ahead = !past && wi.sel > wi.cur;
    // site review D-02 (Keith 2026-12-04 "next"): a compact week button that sits in the context bar beside the team; a past week says Played
    return '<button class="wsel' + (past ? " past" : "") + '" data-act="weeks" aria-label="Week ' + wi.sel + (past ? ", past" : ahead ? ", ahead" : ", current") + '. Change week"><span class="r1"><span class="w1">Week ' + wi.sel +
      '</span><span class="go" aria-hidden="true">▾</span></span><span class="w2">' + (past ? "Played" : ahead ? "ahead" : "current") + "</span></button>";
  }
  // The week sheet (Keith 2026-11-28: "Show current week as an option, prior weeks as a dropdown then future weeks. Not one list"): the current week,
  // then the played weeks folded away (open while one of them is on screen), then the later weeks (set ahead, when the worker checks a future week).
  function weekSheet(S) {
    var wi = R.weekInfo(S), ch = R.weekChoices(wi.cur);
    function opt(c, label, off) {
      var on = c.n === wi.sel;
      return '<button class="so' + (off ? " off" : "") + '" data-act="pickweek" data-v="' + c.n + '"' + (off ? " disabled" : "") + ' aria-pressed="' + on + '"><span class="in"><b>Week ' + c.n + "</b><small>" + label + "</small></span>" + (on ? '<span class="ok">✓</span>' : "") + "</button>";
    }
    var cur = ch.filter(function (c) { return c.kind === "current"; }), past = ch.filter(function (c) { return c.kind === "past"; }), later = ch.filter(function (c) { return c.kind === "future"; });
    var openPast = !!S.flags.wkpast || !!wi.past;
    var h = cur.map(function (c) { return opt(c, "Current week", false); }).join("");
    if (past.length) h += '<button class="xt" data-act="tog" data-v="wkpast" aria-expanded="' + openPast + '"><span>Played weeks · ' + past.length + '</span><span class="go" aria-hidden="true">' + (openPast ? "▾" : "▸") + "</span></button>" +
      (openPast ? past.map(function (c) { return opt(c, "Played", false); }).join("") : "");
    if (later.length) h += '<div class="lps wklater">Later weeks</div>' + (S.futureOk ? later.map(function (c) { return opt(c, "Set your lineup ahead", false); }).join("") : '<div class="ex">Not available in this preview.</div>');
    if (!wi.cur) h = ch.map(function (c) { return opt(c, "Unavailable", true); }).join("");
    return '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Choose a week" tabindex="-1"><div class="grab"></div><div class="top"><h3>Choose a week</h3><button class="btn" data-act="close">Close</button></div>' +
      '<div class="ex">Past weeks show that week’s lineup and scores.' + (S.futureOk ? " Later weeks let you set your lineup ahead." : "") + "</div>" + h + "</div></div>";
  }

  // ---------- rows ----------
  function nw(text) { return '<span class="nw">' + esc(text) + "</span>"; } // keeps "@ CHI" or "vs MIA" from breaking in the middle on a narrow phone
  function statusWord(p) { return p.status === "ir" ? "injured reserve" : p.status === "taxi" ? "taxi squad" : "bench"; }

  // `o.wk` is the week the row speaks for; `o.tag` the starter's slot tag. A row in a past week shows only HISTORICAL facts (the recorded
  // lineup order and score); injury chips, opponents, kickoffs and cap notes are CURRENT and are drawn only for the current week.
  function row(p, S, o) {
    o = o || {};
    var wi = R.viewWeek(S), wk = o.wk != null ? o.wk : wi.cur, past = !!o.past;
    var team = p.nflTeam ? F.commonCode(p.nflTeam) : "No NFL team"; // the common code, as the opponent beside it and Market write it
    var small = "", right = "", chips = [];
    var view = past ? "past" : S.view;
    if (view === "byes") {
      // a row inside a bye group: the group already says which week, so the row says who he is to today's lineup. R9: the row carries his
      // position badge (the group is by position), never a lineup slot
      small = nw(team) + " · " + (o.starter ? (wi.cur ? "Week " + wi.cur + " starter" : "current starter") : statusWord(p)) + (p.bye && wi.cur && p.bye < wi.cur ? " · bye was Week " + p.bye : "");
      if (p.status === "ir") chips.push(R.irBadge());
    } else {
      var parts = [esc(team)];
      var inPlay = past || p.status === "active";
      if (p.status === "gone") { inPlay = false; parts = []; }
      // An IR row: the injury and MFL's expected return (Keith 2026-12-08, after the 12-02 R33 card ruling), labeled as MFL's estimate; no IR
      // chip (the section heading already says injured reserve). Nothing is added when the injury read can't be used or gives neither.
      if (!past && p.status === "ir") { var irl = PC ? PC.irRowLine(S, p, { now: nowMs(S), fresh: R.injuryFresh(S) }) : ""; if (irl) irl.split(" · ").forEach(function (x) { parts.push(nw(x)); }); }   // each piece stays whole ("Dec 21" never splits)
      else if (!past && p.status === "taxi") parts.push(p.taxi.used == null ? "Call-ups unavailable" : p.taxi.used + "/" + (p.taxi.max || 3) + " call-ups");
      else if (past) {
        // MAT-1 (Codex, review of dc5b35d7): none of the reads says which NFL club a player was with in a past week, and his club today
        // may not be the one he played for then, so today's club cannot be used to look up that week's opponent or bye. The recorded
        // lineup and score stay; the club is labeled "now"; the opponent is Unavailable.
        if (p.status !== "gone") parts = [nw(esc(team) + " now"), nw("Opponent unavailable")];
      } else if (inPlay) {
        var opp = R.oppText(S, p, wk);
        // Keith 2026-12-09 ("similar to yahoo"): the opponent's rank against his position, on the lineup rows of this week and later ones
        if (opp) parts.push(nw(opp) + (S.view === "lineup" ? matchupRank(S, p, wk) : ""));
        if (S.view === "lineup") {
          // R6: every matchup on the Lineup view shows its kickoff in Eastern Time, Sunday 1:00 PM included; an unknown time says so
          var ko = R.onBye(p, wk) ? { state: "none" } : R.kickoffInfo(S, p, wk); // a bye has no kickoff
          if (ko.state === "known") parts.push(nw(ko.text)); else if (ko.state === "unknown") parts.push("Kickoff unavailable");
        }
      }
      if (p.status === "gone") parts.push("No longer on a UPS roster");
      else if (past && p.franchiseId && S.teamId && p.franchiseId !== S.teamId) parts.push("now on another team");
      if (view === "past") {
        // R2b, P4: the bold number is the recorded score of the past week chosen, labeled "Wk N" right under it. A score that is not recorded,
        // or a read that failed, says so; nothing is filled in.
        var rd = R.scoreRead(S, wk), sc = R.scoreOf(S, p.id, wk);
        right = '<div class="rt"><b>' + (rd === "loading" ? "…" : R.pts(sc)) + '</b><span class="mu sm">' + esc(rd === "error" ? "Unavailable" : "Wk " + wk) + "</span></div>";
      }
      small = parts.join(" · ");
      // R11: the lineup week's projection on each lineup row (existing source and pregame rule; "Proj. —" when there is none, never a guess)
      if (!past && S.view === "lineup" && p.status === "active" && TV.projectionSlot) {
        // the row's own week: a later week being set shows that week's projection, never this week's (parity item 3, Keith 2026-12-06)
        var pj = TV.projectionSlot(S, p, wk), wait = wk > S.model.week && (pj.why === "loading" || pj.why === "no_read");
        right = '<div class="rt pjr"><span class="mu sm">Proj. ' + (pj.value != null ? "<b>" + esc(pj.text) + "</b>" : wait ? '<b class="na" aria-label="Loading">…</b>' : '<b class="na" aria-label="Projection not available">—</b>') + "</span></div>";
      }
    }
    // Parity item 2 (Keith 2026-12-06): this week's rows carry actual points over the projection, from Scores' own reads, and say the game's
    // state (Live, Final) apart from the lineup lock (Locked). A player Scores' read doesn't have keeps the projection-only column above.
    var lv = o.live && !past && S.view === "lineup" && p.status === "active" ? o.live.players[p.id] : null;
    if (lv) {
      right = '<div class="rt lpt' + (lv.on ? " on" : "") + '"><button class="scpb' + (lv.pre ? " scpre" : "") + '" data-act="scbd" data-cur="1" data-pid="' + esc(p.id) + '" aria-label="' + esc(p.name + (lv.pre ? ": not played yet" : ": " + lv.pts + " points") + ". Show the stats") + '">' + lv.pts + "</button>" +
        '<span class="mu sm">' + esc(lv.proj) + "</span></div>";
    }
    if (o.live && !past && S.view === "lineup" && p.status === "active") {
      // two questions, two lines: the lineup lock beside his club, the game's state with its score below. "Game times not loaded" or "game not
      // known" is not a lock to announce
      var lk = PL.lockOf(S, p, wk), lock = lk.locked && (/started|final/i.test(lk.why) || (lv && lv.tag)) ? ' · <span class="llock">🔒 Locked</span>' : "";
      if (lv && lv.tag) small = nw(team) + lock + ' <span class="lln"><b class="lst ' + lv.cls + '">' + lv.tag + "</b>" + (lv.line ? " " + esc(lv.line).replace(/(@|\bv) /, "$1\u00a0") : "") + "</span>";   // "@ NYG" and "v KC" stay together
      else small += lock;
    }
    if (o.planned) chips.push(chip("pl", esc(o.planned)));   // R12: a slot the plan changed ("Planned"), or a recorded starter the plan benched ("Was starting")
    if (!past) {
      // the same chips on both views (current information); a bye chip only for a starter on the Lineup view
      if (R.onBye(p, wk) && o.tag && S.view === "lineup") chips.push(chip("wn", "▲ Bye week"));
      var ic = R.injuryChip(S, p);
      if (ic) chips.push(ic.code === "IR" ? R.irBadge() : chip(ic.cls, esc(ic.text)));
    }
    // a past week's rows carry the recorded order (1, 2, 3 ...), never a slot or a position: neither is recorded for that week
    var sl = o.tag ? R.slotByTag(o.tag) : null;
    var tag = o.tag ? slotTag(sl || { tag: o.tag }, p, o.plan) : o.ord ? '<span class="tag sl" role="img" aria-label="Recorded starter number ' + o.ord + '">' + esc(o.ord) + "</span>" :
      // F4 (Keith 2026-11-26): while planning, a bench player's badge opens the slots he can fill, the same way a starter's slot badge does
      o.planFor ? '<button class="tag pp pbt" data-act="planfor" data-v="' + esc(p.id) + '" aria-label="' + esc(p.name + ", " + posText(p.pos) + ". Plan a change: the slots he can fill") + '">' + pcx(p.pos) + "</button>" :
      '<span class="tag pp">' + pcx(p.pos) + "</span>";
    return '<div class="rx' + (o.problem ? " prob" : "") + '">' + tag + P.face(p.espnId, p.id) + '<div class="in"><button class="nm" data-act="card" data-pid="' + esc(p.id) + '" aria-label="' + esc(p.name) + ', open player profile"><span class="n1">' + esc(p.name) + "</span><small>" + small + "</small></button>" +
      (chips.length ? '<div class="fl">' + chips.join("") + "</div>" : "") + "</div>" + right + '<span class="go" aria-hidden="true">›</span></div>';
  }
  // R6: a starting slot's badge. A filled badge takes the position color of the player in it (a QB in SFX is QB-colored; the colors are the
  // existing ones, so K and P stay neutral); an empty one is neutral. The text label always stays, so color is never the only identifier, and
  // a flex badge also prints the occupying player's position under its label.
  var POS_CLS = /^(QB|RB|WR|TE|PK|PN|DL|LB|DB)$/;
  // R12: `plan` makes the badge the Lineup planner's control (a button that opens the slot's choices). Same look, same label; the player's NAME
  // still opens his profile.
  function slotTag(slot, p, plan) {
    var pos = p && POS_CLS.test(p.pos) ? p.pos : "";
    var cls = "tag sl" + (pos ? " ps " + pos : "") + (slot.flex ? " fx" : "") + (plan ? " pbt" : "");
    var aria = slot.tag + (slot.flex ? ", " + slot.label : "") + (p ? ", " + (posText(pos) || "position unknown") : ", empty");
    if (plan) return '<button class="' + cls + '" data-act="plan" data-v="' + esc(slot.id || slot.tag) + '" aria-label="' + esc(aria + ". Plan a change for this slot") + '">' + (slot.flex ? "<b>" + esc(slot.tag) + "</b>" + (pos ? "<i>" + esc(posText(pos)) + "</i>" : "") : esc(slot.tag)) + "</button>";
    if (!slot.flex) return '<span class="' + cls + '">' + esc(slot.tag) + "</span>";
    return '<span class="' + cls + '" role="img" aria-label="' + esc(aria) + '"><b>' + esc(slot.tag) + "</b>" + (pos ? "<i>" + esc(posText(pos)) + "</i>" : "") + "</span>";
  }
  function emptyRow(slot, current, plan) {
    return '<div class="rx empty' + (current ? " prob" : "") + '">' + slotTag(slot, null, plan) + '<div class="in"><b>Empty</b></div></div>';
  }
  // A starter MFL names who is not in this roster read: no name, position, slot, bye or injury is claimed for him, and no lineup warning is drawn.
  function unresolvedRow(id) {
    return '<div class="rx"><div class="in"><b>Not on this roster</b><small>MFL lists him as a starter</small><div class="fl">' + chip("wn", "Can’t check") + "</div></div></div>";
  }
  function unresolvedNote(n) {
    return n ? '<div class="ex wn mt4">' + n + (n === 1 ? " starter isn’t" : " starters aren’t") + " on this roster, so " + (n === 1 ? "he isn’t" : "they aren’t") + " checked.</div>" : "";
  }

  // R6: Bench, Injured reserve and Taxi squad are one card each ("bench", "ir", "taxi"), open by default so the full list shows; the heading
  // collapses or expands it. R8: every bye group of the Byes view (bw<week>, bwpast, bwnone) starts collapsed; its heading already says the week and
  // which starters it leaves out.
  function groupDefault(S, key) {
    return !/^bw/.test(key);
  }
  function isOpen(S, key) { return S.open && S.open[key] !== undefined ? !!S.open[key] : groupDefault(S, key); }

  // One section card. `groups` is [{ pos, players }] for the bench (grouped by position, each under a small position label) or one
  // unlabeled group for injured reserve and taxi. An empty section is a heading only, with nothing to open.
  function section(S, key, title, count, groups, reasons, rowOpt) {
    reasons = reasons || [];
    var label = "<b>" + esc(title) + " · " + count + "</b>" + (reasons.length ? " " + chip("wn", "Needs you") : "");
    var n = groups.reduce(function (k, g) { return k + g.players.length; }, 0);
    if (!n) return '<div class="card rows lsec"><div class="lsh"><span class="t">' + label + "</span></div></div>";
    var open = isOpen(S, key);
    var head = '<button class="lsh" data-act="grp" data-g="' + esc(key) + '" aria-expanded="' + open + '"><span class="t">' + label + '</span><span class="chev" aria-hidden="true">' + (open ? "▾" : "▸") + "</span></button>";
    if (!open) return '<div class="card rows lsec">' + head + "</div>";
    var body = groups.map(function (g) {
      return (g.pos ? '<div class="lps">' + esc(posText(g.pos)) + " · " + g.players.length + "</div>" : "") + g.players.map(function (p) { return row(p, S, rowOpt ? rowOpt(p) : {}); }).join("");
    }).join("");
    return '<div class="card rows lsec">' + head + body + reasons.map(function (r) { return '<div class="ex lsr">' + esc(r) + ".</div>"; }).join("") + "</div>";
  }

  // ---------- Home: Needs you (Keith 2026-11-28: "Home 'needs you'"; the current phone app's attention queue, site/m views/home.js + contracts.js
  // renderActionCenter, rebuilt on what the 2.0 app already reads). Each row opens the screen that fixes it. Facts only: a read that hasn't
  // answered is said as such, never as "nothing to do" (R6). Contract windows and league deadlines come later (the 2.0 app has no contract
  // actions yet). ----
  function hrow(tone, text, sub, dest) {
    var inner = '<span class="in"><b>' + esc(text) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>";
    return dest ? '<button class="hnr' + (tone ? " " + tone : "") + '" data-act="hgo" data-v="' + dest + '">' + inner + '<span class="lgchev" aria-hidden="true"></span></button>'
      : '<div class="hnr' + (tone ? " " + tone : "") + '">' + inner + "</div>";
  }
  // ---- Keith 2026-12-08 (fix #5): how to get in, whose team a signed-out owner is looking at, and how to get back ----
  // the sign-in itself is unchanged: MFL, then 1.0, whose gear opens 2.0 with it
  function signedOut(S) { var me = S.me || {}; return !!(S.submitMode && S.writes !== false && !sampleOn(S) && S.me && me.state !== "loading" && !me.signedIn); }
  var REAL = "Lineup and roster changes you send from here are real: they change your team on MFL.";
  function signInHelp(S) {
    return (S.mflHomeUrl ? '<a class="btn pri blk" href="' + esc(S.mflHomeUrl) + '">Sign in through UPS 1.0</a>' : "") +
      '<ol class="steps">' + F.SIGNIN_STEPS.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>" +
      '<div class="ex">Do this in the browser you’ll come back in, like Safari or Chrome.</div><div class="ex"><b>' + REAL + "</b></div>";
  }
  function signInCard(S) {
    if (!signedOut(S)) return "";
    var had = !!S.me.had;
    return '<div class="card sicard"><h2>' + (had ? "Couldn’t confirm your sign-in" : "You’re not signed in") + "</h2>" +
      (had ? '<div class="ex">It may have expired. Try again, or sign in through UPS 1.0 again.</div><button class="btn blk" data-act="signcheck">Try again</button>' : "") + signInHelp(S) + "</div>";
  }
  function returnHelp() {
    return '<ul class="pl"><li><b>Save this page</b> in your regular browser. iPhone Safari: Share, then Add Bookmark or Add to Favorites. Android Chrome: ⋮, then the star.</li>' +
      "<li><b>Opened inside another app?</b> Sign in again from Safari or Chrome, and save it there.</li>" +
      "<li><b>Signed out later?</b> " + esc(F.SIGNIN_HOW) + '</li></ul><div class="ex"><b>' + REAL + "</b></div>";
  }
  function returnCard(S) {
    var me = S.me || {};
    if (!S.submitMode || S.writes === false || sampleOn(S) || !me.signedIn || S.backSeen) return "";
    return '<div class="card sicard"><h2>Save your way back</h2>' + returnHelp() + '<button class="btn blk" data-act="backseen">Got it</button></div>';
  }
  function browsingLine(S) {
    var t = signedOut(S) && S.model ? team(S) : null;
    return t ? '<div class="ex pad browsing"><b>Not signed in.</b> You’re browsing <b>' + esc(t.name) + "</b>.</div>" : "";
  }
  function homeTop(S) { return signedOut(S) ? signInCard(S) + needsCard(S) : returnCard(S) + needsCard(S); }
  function needsCard(S) {
    if (!S.model) return "";
    var me = S.me && S.me.signedIn ? S.model.teams.filter(function (x) { return x.id === S.me.fid; })[0] : null, t = me || team(S);
    // Keith 2026-12-06 "hide Needs you while signed out": the card is about your team, so without it there is no card (it used to describe
    // whatever team was on screen). The one sign-in line stays (A5); while the sign-in is still being checked, nothing.
    // fix #5: signed out, the sign-in card above Needs you says it; a view-only copy keeps its one line
    if (S.submitMode && !me) return !S.me || S.me.state === "loading" || S.me.signedIn || S.writes !== false ? "" : '<div class="card"><div class="ex">' + F.signIn("see your trades and bids") + "</div></div>";
    if (!t) return "";
    var now = [], soon = [], m = S.model, cur = R.viewWeek(S).cur;
    // this week's lineup: no lineup set, or starters Out / designated / Doubtful / on bye, and empty slots (R.attention, the Roster screen's own check)
    if (cur) {
      var lu = t.lineup.state === "ok" ? R.lineupFor(S, t, cur) : null;
      if (!lu || lu.state !== "ok") now.push(hrow("wn", "Week " + cur + " lineup couldn’t be read", "", "lineup"));
      else if (noSubmission(lu)) now.push(hrow("wn", "No lineup set for Week " + cur, "Lineups reset every week.", "lineup"));
      else {
        var a = R.attention(S, lu, cur), bits = a.items.slice(0, 3).map(function (it) { return it.slot.tag + " " + it.player.name + ": " + it.issues.map(function (x) { return x.text; }).join(", "); });
        var empty = a.empties.length + a.emptyCount; if (empty) bits.push(empty + (empty === 1 ? " empty slot" : " empty slots"));
        if (a.n) now.push(hrow("wn", a.n + (a.n === 1 ? " lineup issue" : " lineup issues") + " for Week " + cur, bits.join(" · "), "lineup"));
        else soon.push(hrow("", lineupCount(lu), a.injuriesChecked ? "" : "Injuries not checked yet.", "lineup"));
      }
    }
    // roster limit (active only; taxi and IR don't count, canon)
    var lim = m.limits && m.limits.roster;
    if (lim && t.counts.active > lim) now.push(hrow("wn", "Active roster " + t.counts.active + " of " + lim, (t.counts.active - lim) + " over the limit.", "roster"));
    // an active player carrying an MFL designation (IR, PUP, NFI, SUSP, RET): IR is worth money (50% cap relief and off the active count, canon §B3)
    var des = t.players.filter(function (p) { return p.status === "active"; }).map(function (p) { return { p: p, c: R.injuryChip(S, p) }; }).filter(function (x) { return x.c && x.c.kind === "res"; });
    // A6 (11-30): say what MFL lists them as, and what moving an IR player to IR does (not as if they were there already)
    if (des.length) {
      var codes = des.map(function (x) { return x.c.code; }).filter(function (c, i, a) { return a.indexOf(c) === i; });
      now.push(hrow("wn", des.length + " active " + (des.length === 1 ? "player is" : "players are") + " listed " + (codes.length > 2 ? codes.slice(0, -1).join(", ") + " or " + codes[codes.length - 1] : codes.join(" or ")),
        des.slice(0, 3).map(function (x) { return x.p.name + " (" + x.c.code + ")"; }).join(" · ") + (des.length > 3 ? " · +" + (des.length - 3) + " more" : "") +
        (codes.indexOf("IR") >= 0 ? ". Moving a player to IR counts 50% of his salary." : ""), "roster"));
    }
    // trades waiting on you (signed in only)
    if (S.tr) {
      var O = S.tr.offers;
      if (!me) soon.push('<div class="hnr"><span class="in hsign">' + F.signIn("see your trades and bids") + "</span></div>");   // A5 (11-30): the one sign-in prompt, with How
      else if (O.state === "ok" && O.inc.length) now.push(hrow("wn", O.inc.length + (O.inc.length === 1 ? " trade offer" : " trade offers") + " to you", "", "trades"));
      else if (O.state === "error") soon.push(hrow("", "Your trades couldn’t be read", "", "trades"));
    }
    // waivers: the next run and the bids you hold
    if (S.mk) {
      var st = S.mk.st.state === "ok" ? S.mk.st.data : null, w = st && st.window, pend = me && S.mk.pend.state === "ok" ? S.mk.pend.data : null;
      var groups = pend ? pend.length : 0, held = pend ? (groups ? "You hold " + groups + (groups === 1 ? " bid group" : " bid groups") + "." : "No bids held.") : "";
      if (w && w.mode === "bbid") soon.push(hrow("", "Blind bids · next run " + (w.next_bbid_run_label || "not set"), held, groups ? "bids" : "market"));
      else if (w && w.mode === "fcfs") soon.push(hrow("", "Free agents: first come, first served", held, groups ? "bids" : "market"));
    }
    var tag = now.length ? '<span class="sctag">' + now.length + (now.length === 1 ? " item" : " items") + "</span>" : "";
    return '<div class="card bandc hneed"><h2 class="band"><span class="in">Needs you · ' + esc(t.name) + "</span>" + tag + "</h2>" + now.join("") +
      (soon.length ? '<div class="lps">This week</div>' + soon.join("") : "") + "</div>";
  }

  // ---------- summary lines ----------
  function sumCard(html) { return '<div class="card sumc">' + html + "</div>"; }
  // "n need attention", counted per starting slot (R.attention). R6: no "nothing needs attention" success wording; an injury read that is
  // not usable still says so, so a quiet line never claims injuries were checked.
  function attentionText(a) {
    var base = a.n ? a.n + (a.n === 1 ? " needs" : " need") + " attention" : a.injuriesChecked ? "" : "injuries not checked";
    var un = a.unresolved && a.unresolved.length ? a.unresolved.length + " can’t be checked" : "";
    return [base, un].filter(Boolean).join(" · ");
  }
  // R6: the one starter count, "Starting lineup · 18/18": the starters MFL lists over the slots of the lineup model (R.SLOTS, canon §B4).
  function slotCount() { return R.SLOTS.length; }
  function lineupCount(lineup) { return "Starting lineup · " + lineup.count + "/" + slotCount(); }
  // F1 (Keith 2026-11-26): lineups reset every week, so a week with no submission is one line, "No lineup set", never 18 empty slots.
  function noSubmission(lineup) { return !!lineup && !lineup.recorded && !lineup.planned && lineup.count === 0 && !(lineup.unresolved && lineup.unresolved.length); }
  function statusLine(S, lineup, wi, view) {
    if (noSubmission(lineup)) return sumCard("<b>Starting lineup</b> · No lineup set" + (view !== "lineup" ? ' <button class="link" data-act="view" data-v="lineup">Open Lineup</button>' : ""));
    var a = R.attention(S, lineup, wi.cur), at = attentionText(a);
    return sumCard("<b>" + lineupCount(lineup) + "</b>" + (at ? " · " + esc(at) : "") +
      (view !== "lineup" ? ' <button class="link" data-act="view" data-v="lineup">Open Lineup</button>' : ""));
  }
  // R6: the lineup warning, drawn ONLY when there is an actual lineup issue (an Out, designated, Doubtful or bye starter, an empty slot, a
  // starter no slot takes, a starter not in the roster read, or MFL listing a different number of starting spots than the slot model). One
  // short line per issue; the name opens the profile. No success box and no read-only explanation (R2b's card is withdrawn).
  function lineupWarn(S, wi, lineup, unsubmitted) {
    var cur = wi.cur, a = R.attention(S, lineup, cur), lim = S.model.limits.starters;
    var spots = lim != null && lim !== slotCount();
    if (unsubmitted) {
      // F1: no lineup submitted this week (the plan may hold a few starters): the open slots are not "issues"; only a real starter problem is
      var n = a.items.length + a.extras.length;
      a = { n: n, items: a.items, empties: [], emptyCount: 0, extras: a.extras, unresolved: a.unresolved, injuriesChecked: a.injuriesChecked };
    }
    if (!a.n && !a.unresolved.length && !spots) return "";
    var items = a.items.map(function (it) {
      var p = it.player, k = R.kickoffInfo(S, p, cur), isBye = it.issues.some(function (x) { return x.kind === "bye"; });
      // a player on a bye has no opponent or kickoff to show: the issue already says "Bye week"
      // R33: while the games read is still out the line says nothing yet (it used to say "Opponent unavailable · Kickoff unavailable" until the read
      // landed); a failed read says "Opponent unavailable" once; "Kickoff unavailable" only for a known game with no time
      var o = isBye ? "" : R.oppText(S, p, cur), rest = !o ? [] : [nw(o)].concat(k.state === "known" ? [nw(k.text)] : k.state === "unknown" ? ["Kickoff unavailable"] : []);
      return '<div class="rx lw"><div class="in"><button class="nm" data-act="card" data-pid="' + esc(p.id) + '" aria-label="' + esc(p.name) + ', open player profile"><span class="n1">' + esc(it.slot.tag) + " · " + esc(p.name) + "</span><small><b class=\"wn\">" +
        esc(it.issues.map(function (x) { return x.text; }).join(" · ")) + "</b>" + (rest.length ? " · " + rest.join(" · ") : "") + "</small></button></div></div>";
    }).join("") + a.empties.map(function (sl) {
      return '<div class="rx lw"><div class="in"><b>' + esc(sl.tag) + ' · Empty</b><small>No starter is set for this slot</small></div></div>';
    }).join("") + (a.emptyCount ? '<div class="rx lw"><div class="in"><b>' + a.emptyCount + (a.emptyCount === 1 ? " slot has" : " slots have") + ' no starter</b><small>Counted even if every unmatched starter fills a slot</small></div></div>' : "") + a.extras.map(function (p) {
      return '<div class="rx lw"><div class="in"><button class="nm" data-act="card" data-pid="' + esc(p.id) + '" aria-label="' + esc(p.name) + ', open player profile"><span class="n1">' + esc(p.name) + "</span><small><b class=\"wn\">Starter fits no lineup slot</b> · " + esc(p.pos) + "</small></button></div></div>";
    }).join("");
    var at = attentionText(a);
    return '<div class="card warnc lwarn" role="status"><div class="lwh"><b class="wn">▲ ' + esc(at || "Check the lineup") + "</b></div>" + items + unresolvedNote(a.unresolved.length) +
      (spots ? '<div class="ex wn mt4">MFL lists ' + esc(lim) + " starting spots; this lineup has " + slotCount() + " slots.</div>" : "") + "</div>";
  }

  // F7 (Keith 2026-11-26): the starting lineup's projected total in its header (" · Proj. 142.6"), from the same per-player numbers the rows show,
  // updating with every change. Starters with no projection add nothing and are counted ("2 without"); no number at all, no total.
  function projTotal(S, lineup, wk) {
    if (!TV.projectionSlot || !lineup || !lineup.slots) return "";
    var sum = 0, have = 0, miss = 0, wait = false, later = wk > S.model.week;
    lineup.slots.forEach(function (x) { if (!x.player) return; var g = TV.projectionSlot(S, x.player, wk); if (g && g.value != null) { sum += g.value; have++; } else { miss++; wait = wait || (g && (g.why === "loading" || g.why === "no_read")); } });
    if (!have) return later && miss ? " · Proj. " + (wait ? "…" : "—") : "";   // a later week with nothing to add up says so
    return " · Proj. " + (Math.round(sum * 10) / 10).toFixed(1) + (miss ? " (" + miss + " without)" : "");
  }
  // Parity item 3 (Keith 2026-12-06): this week's rows, the swap lists and Optimal take a player's projection from the same place, so they
  // can't disagree: Scores' number (injuries counted) when this week's live scoring is on screen, else MFL's projection for the week.
  function lineupLiveFor(S, t, D) {
    if (!S.scoresUi || !S.sc || !S.model) return null;
    var cur = R.viewWeek(S).cur, lineup = t && t.lineup.state === "ok" ? R.lineupFor(S, t, cur) : null;
    if (!lineup || lineup.state !== "ok") return null;
    var shown = D && D.planned ? PL.lineupOf(S, t, D.draft) : lineup;
    if (noSubmission(shown)) return null;
    var starterIds = (shown.slots || []).filter(function (x) { return x.player; }).map(function (x) { return String(x.player.id); }).concat((shown.extra || []).map(function (p) { return String(p.id); }));
    return S.scoresUi.lineupLive(S, { injuryChip: R.injuryChip, assignSlots: R.assignSlots }, t.id, t.players.map(function (p) { return String(p.id); }), (D && D.unsaved) || t.lineup.sent ? starterIds : null, !!(D && D.unsaved));
  }
  function rowProj(S, p, wk, live) {
    var lv = live && live.state === "ok" && wk === S.model.week ? live.players[p.id] : null;
    if (lv) return { value: lv.value, text: lv.proj };
    var g = TV.projectionSlot ? TV.projectionSlot(S, p, wk) : null;
    return g ? { value: g.value, text: "Proj. " + (g.value == null ? "—" : g.text) } : { value: null, text: "" };
  }
  // Parity item 2: the starters' actual total, large, with the projected finish under it (the Scores header's numbers).
  function liveStrip(lv) {
    if (!lv || lv.state === "none") return "";
    if (lv.state === "error") return '<div class="card lscore" role="status"><div class="in"><b>Couldn’t read live points.</b><small class="mu">Projections are shown below.</small></div><button class="btn" data-act="scretry">Try again</button></div>';
    var wait = lv.state === "loading";
    return '<div class="card lscore"><div class="in"><b>Starters’ points</b><small class="mu">' + esc(lv.asOf) + "</small></div>" +
      '<div class="lsn"><b aria-label="' + esc(wait ? "Loading" : lv.total === "–" ? "No starter has played yet" : lv.total + " points") + '">' + (wait ? "…" : lv.total) + "</b>" +
      (wait ? "" : '<small class="mu">' + esc(lv.proj) + (lv.without ? " · " + lv.without + " without" : "") + "</small>") + "</div></div>";
  }
  function lineupBlock(S, t, wi, lineup, past, plan, live) {
    var lim = S.model.limits.starters || 18, wk = wi.sel;
    if (lineup.recorded) {
      // the recorded starters, in the recorded order, with the recorded count: no slots, no empty slots, no filled-slot count (MAT-2)
      return '<div class="grp"><span>Recorded starters · Week ' + wk + " · " + lineup.count + (lim ? " of " + lim : "") + '</span></div><div class="card rows">' +
        (lineup.starters.length ? lineup.starters.map(function (p, i) { return row(p, S, { ord: i + 1, wk: wk, past: true }); }).join("") : '<div class="rx"><div class="in"><b>No starters recorded</b></div></div>') + "</div>" +
        '<div class="ex pad">Past weeks show starters only, not slots.</div>';
    }
    var held = !!(lineup.unresolved && lineup.unresolved.length); // an empty slot cannot be named while unmatched starters may fill it
    var unsub = !!(plan && plan.unsubmitted) || noSubmission(lineup);
    if (unsub && !lineup.count) return '<div class="card rows lsec"><div class="lsh"><span class="t"><b>Starting lineup</b> · No lineup set</span></div></div>';
    var rows = lineup.slots.map(function (x) {
      if (!x.player && (held || unsub)) return "";
      var pl = !!plan && !past, ch = pl && plan.changed.indexOf(x.slot.id) >= 0;
      return x.player ? row(x.player, S, { live: live, tag: x.slot.tag, wk: wk, past: past, plan: pl, planned: ch && !S.submitMode ? "Planned" : "", problem: !past && (R.onBye(x.player, wk) || (function () { var c = R.injuryChip(S, x.player); return !!(c && (c.kind === "out" || c.kind === "res")); })()) }) : emptyRow(x.slot, !past, pl);
    }).concat(lineup.extra.map(function (p) { return row(p, S, { live: live, wk: wk, past: past }); }), (lineup.unresolved || []).map(unresolvedRow)).join("");
    // D-02: the roster counts are a small second line of this card's header (they were their own line above the controls)
    return '<div class="card rows lsec"><div class="lsh"><span class="t"><b>' + esc(lineupCount(lineup)) + "</b>" + (past || (live && live.state === "ok") ? "" : esc(projTotal(S, lineup, wk))) + "</span>" +
      (past ? "" : countsLine(t, S.model.limits).replace('<div class="cap">', '<div class="cap lcap">')) + "</div>" + rows + "</div>";
  }

  // ---------- R12: the Lineup planner (plan only, never submitted) ----------
  // The one line above the lineup. Without a plan: how to start one. With a plan: "Plan only · not submitted", how many slots changed, Reset, and
  // where the plan lives (this page's memory: it survives a team switch, a profile, other tabs and views, and is gone on reload or close).
  var PLAN_LABEL = "Plan only · not submitted";
  // R13 F3 (Keith 2026-11-26): in the Test target (S.submitMode, lib/submit.js loaded) a change shows ONE "Submit Lineup" button (with Undo),
  // no "Plan only" wording and no "Planned" chips. Only the signed-in owner's team can submit; a lineup with a real problem (two slots, wrong slot,
  // bye, over a range) can't be sent; a short lineup can, with one line saying so. The last submit's result stays until the next one.
  function submitBar(S, t, D) {
    var me = S.me || {}, own = !!(me.signedIn && me.fid === t.id), last = S.submit && S.submit.fid === t.id ? S.submit : null;
    // the result itself is the pop-up (resultSheet); the bar only says a submit is on its way
    var sending = !!(last && last.state === "sending"), res = "";
    // F10: another team, or nobody signed in, has no planner. Signed out says once how to sign in; another team says nothing.
    if (!D) return res + (S.me && S.me.state !== "loading" && !me.signedIn && S.view === "lineup" ? '<div class="ex pad plh">' + F.signIn("change your lineup") + "</div>" : "");
    if (!D.ok) return res + '<div class="ex pad">Lineup changes are off for this team: ' + esc(D.why) + ".</div>";
    var who = own ? "" : "You can submit only your own team’s lineup.", fut = PL.isFuture(S), fw = PL.planWeek(S);
    var projOk = !!(S.intel && S.intel.proj && S.model && S.intel.proj[S.model.week] && S.intel.proj[S.model.week].state === "ok");   // this week
    // F5 (Keith 2026-11-26; label 2026-12-24: UPS picks the lineup, MFL supplies the projections): fills the best legal lineup by projected points as a plan to review; nothing is sent until Submit Lineup
    var opt = own && !fut ? '<button class="btn blk" data-act="optimal"' + (projOk && !sending ? "" : " disabled") + ">Optimal Lineup · MFL projections</button>" + (projOk ? "" : '<div class="ex">Projections not loaded.</div>') : "";
    var note = S.optNote && S.optNote.fid === t.id ? '<div class="ex" role="status">' + esc(S.optNote.text) + "</div>" : "";
    // a future week MFL holds no lineup for starts EMPTY; copying this week's is an option (Keith 2026-11-28), and leaves out players who can't start then
    var copyBtn = own && fut && D.from === "none" && !D.planned ? '<button class="btn blk" data-act="plancopy">Copy Week ' + S.model.week + " lineup</button>" : "";
    var copied = S.copyNote && S.copyNote.fid === t.id && S.copyNote.week === fw && S.copyNote.left.length ? '<div class="ex wn">Left out: ' + esc(S.copyNote.left.map(function (x) { return x.name + " (" + x.why + ")"; }).join(" · ")) + ".</div>" : "";
    // Keith 2026-12-08 (fix #2): Submit and Undo are on the bar pinned above the bottom navigation (submitDock), not in the page
    if (!D.unsaved) return res + '<div class="ex pad plh">' + esc(own ? (fut && D.from === "none" ? "Tap a bench player’s badge to add a starter, or copy this week’s lineup." : "Tap a badge to change your lineup.") : who) + "</div>" + note + copyBtn + opt;
    return res + (who ? '<div class="ex">' + esc(who) + "</div>" : "") + copied + note + opt;
  }
  // Keith 2026-12-08 (fix #2): "When I change a starter, show 'Unsaved changes' and keep Submit pinned at the bottom while I scroll ... Keep the
  // unsaved indicator until UPS confirms the save on MFL." It takes its own space under the list, so it covers no row and not the navigation.
  function submitDock(S, t, D) {
    if (!D || !D.ok || !D.unsaved) return "";
    var me = S.me || {}, own = !!(me.signedIn && me.fid === t.id), fut = PL.isFuture(S), fw = PL.planWeek(S);
    // Keith 2026-11-26 ("A"): MFL's lineup import requires at least one starter ("Missing Starters"), so an empty lineup can't be sent
    var v = PL.validate(S, t, D.draft), sending = !!(S.submit && S.submit.fid === t.id && S.submit.state === "sending"), empty = !v.filled, can = own && !v.problems && !sending && !empty;
    var why = v.problems ? v.errors.join(" · ") : empty ? "MFL needs at least one starter." : "", short = !why && v.filled < v.total ? "Short lineup: " + v.filled + " of " + v.total + " starters." : "";
    var n = D.note, link = n && n.link && /^https:\/\/www48\.myfantasyleague\.com\//.test(n.link) ? ' <a class="link" href="' + esc(n.link) + '" target="_blank" rel="noopener noreferrer">' + esc(n.linkText || "Check on MFL") + "</a>" : "";
    return '<div class="ldock" role="status"><div class="ldt"><b>Unsaved changes</b><small class="mu">' + plural(D.players, "change", "changes") + "</small></div>" +
      '<div class="ldb"><button class="btn" data-act="planreset"' + (sending ? " disabled" : "") + '>Undo</button><button class="btn pri" data-act="submit"' + (can ? "" : " disabled") + ">" + (sending ? "Submitting…" : fut ? "Set Week " + fw + " lineup" : "Submit Lineup") + "</button></div>" +
      (n && !sending ? '<div class="ldx wn">' + esc(n.text) + link + "</div>" : "") +
      (why ? '<div class="ldx wn">' + esc(why) + "</div>" : short ? '<div class="ldx mu">' + short + "</div>" : "") + "</div>";
  }
  // Which team and week the bar belongs to: the signed-in owner's own Lineup, this week or a later one
  function lineupDock(S) {
    if (!S.submitMode || !S.model || S.tab !== "team" || S.sub !== "roster" || S.view !== "lineup" || S.load.core === "loading") return "";
    var t = team(S), me = S.me || {}; if (!t || !me.signedIn || me.fid !== t.id) return "";
    var sel = R.weekInfo(S); if (sel.past || !R.lineupCoherence(S, t).ok) return "";
    if (sel.cur && sel.sel > sel.cur) return S.futureOk ? submitDock(S, t, PL.draftOf(S, t)) : "";
    var cur = R.viewWeek(S).cur, lineup = t.lineup.state === "ok" ? R.lineupFor(S, t, cur) : null;
    return lineup && lineup.state === "ok" ? submitDock(S, t, PL.draftOf(S, t)) : "";
  }
  function planBar(S, t, D) {
    if (S.submitMode) return submitBar(S, t, D);
    if (!D) return "";
    if (!D.ok) return '<div class="ex pad">Lineup planner is off for this team: ' + esc(D.why) + ".</div>";
    if (!D.planned) return '<div class="ex pad plh">Tap a position badge to plan a change. ' + esc(PLAN_LABEL) + "." + (D.stale ? " An earlier plan was cleared because MFL’s lineup for this week is different now." : "") + "</div>";
    var n = D.changed.length, v = PL.validate(S, t, D.draft);
    return '<div class="card planc" role="status"><div class="plt"><b>' + esc(PLAN_LABEL) + "</b>" + '<button class="btn sm" data-act="planreset">Reset</button></div>' +
      '<div class="ex">' + plural(n, "slot changed", "slots changed") + ". MFL still has the recorded lineup. This plan stays on this page until you reset it, reload or close the page.</div>" +
      (v.problems ? '<div class="ex wn">' + esc(v.errors.join(" · ")) + "</div>" : "") + "</div>";
  }
  // The plan's bench: today's bench in its usual order without the players the plan starts, plus the recorded starters the plan benched.
  function planBench(t, D) {
    var inD = {}; Object.keys(D.draft).forEach(function (k) { inD[D.draft[k]] = true; });
    var groups = M.benchGroups(t).map(function (g) { return { pos: g.pos, players: g.players.filter(function (p) { return !inD[String(p.id)]; }) }; });
    Object.keys(D.base).forEach(function (k) {
      var pid = D.base[k]; if (inD[pid]) return;
      var p = t.players.filter(function (x) { return String(x.id) === pid; })[0]; if (!p) return;
      var g = groups.filter(function (x) { return x.pos === p.pos; })[0];
      if (!g) { g = { pos: p.pos, players: [] }; groups.push(g); }
      g.players.push(p);
    });
    groups.sort(function (a, b) { return F.POS_ORDER.indexOf(a.pos) - F.POS_ORDER.indexOf(b.pos); });
    return groups.filter(function (g) { return g.players.length; });
  }
  // The slot's choices (planner.options): only players whose position the slot takes; a listed player who can't move says why in a few words.
  function planSheet(S) {
    var t = team(S), slotId = S.planPick, D = PL.draftOf(S, t), wk = PL.planWeek(S);
    var head = '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Plan a lineup change" tabindex="-1"><div class="grab"></div>';
    if (!D.ok) return head + '<div class="top"><h3>Lineup planner</h3><button class="btn" data-act="close">Close</button></div><div class="ex">Lineup planner is off for this team: ' + esc(D.why) + ".</div></div></div>";
    var O = PL.options(S, t, D.draft, slotId), sl = O.slot;
    if (!sl) return head + '<div class="top"><h3>Lineup planner</h3><button class="btn" data-act="close">Close</button></div></div></div>';
    var live = wk === S.model.week ? lineupLiveFor(S, t, D) : null;
    function proj(p) { return rowProj(S, p, wk, live).text; }   // the week being set
    var occ = O.occupant;
    var out = head + '<div class="top"><h3>' + esc(sl.tag) + (sl.flex ? " · " + esc(sl.label) : "") + "</h3>" + '<button class="btn" data-act="close">Close</button></div>' +
      '<div class="ex">' + (S.submitMode ? "" : "<b>" + esc(PLAN_LABEL) + ".</b> ") + "Takes " + esc(sl.acc.map(posText).join(", ")) + ". " + (occ ? "Now: " + esc(occ.name) + " (" + esc(posText(occ.pos)) + ")" + [matchupLine(S, occ, wk), esc(proj(occ))].filter(Boolean).map(function (x) { return " · " + x; }).join("") + "." : "Now: empty.") + "</div>";
    if (O.blocked) return out + '<div class="ex wn" role="status">' + esc(O.why) + "</div></div></div>";
    // F9 (Keith 2026-11-26): a starter can come out without anyone replacing him (to leave room for a pickup, or just to sit him). Only an unlocked
    // occupant (a locked one already returned above); the slot is left empty in the plan.
    if (occ) out += '<div class="lbl">Bench</div><button class="so" data-act="planbench" aria-label="' + esc("Move " + occ.name + " to the bench; " + sl.tag + " is left empty") + '"><span class="in"><b>Move ' + esc(occ.name) + " to the bench</b><small>" + esc(sl.tag) + " is left empty</small></span></button>";
    // injured reserve and taxi players are one short line (they are not on the active roster); every other player who can't move here is listed with why
    var ok = O.choices.filter(function (c) { return c.ok; }), res = O.choices.filter(function (c) { return !c.ok && (c.p.status === "ir" || c.p.status === "taxi"); });
    var no = O.choices.filter(function (c) { return !c.ok && res.indexOf(c) < 0; });
    function choice(c) {
      // F2 (Keith 2026-11-26): keep it clean. The row is the player, his opponent, kickoff and projection; a starter from another slot
      // also says which ("From SFX"). The full move stays in the button's accessible name.
      var p = c.p, act = !c.ok ? (c.from ? "In " + c.from : "On the bench") : c.from ? "Swap with " + c.from + (occ ? " · " + occ.name + " moves to " + c.from : "") : (occ ? "From the bench · " + occ.name + " goes to the bench" : "From the bench");
      var ic = R.injuryChip(S, p), sub = [c.ok ? (c.from ? "From " + esc(c.from) : "") : esc(act), matchupLine(S, p, wk, c.ok ? "" : c.why)].filter(Boolean).join(" · ");   // "Bye week" is said once, as the reason
      return '<button class="so' + (c.ok ? "" : " off") + '" data-act="planpick" data-v="' + esc(p.id) + '"' + (c.ok ? "" : " disabled") + ' aria-label="' + esc(p.name + ", " + posText(p.pos) + ". " + (c.ok ? act : "Not available: " + c.why)) + '">' +
        '<span class="in"><b>' + esc(p.name) + " " + pcx(p.pos) + "</b>" + (ic ? " " + chip(ic.cls, esc(ic.text)) : "") + "<small>" + sub + "</small>" + (c.ok ? "" : '<small class="wn">' + esc(c.why) + "</small>") + "</span>" + projCol(proj(p)) + "</button>";
    }
    if (!ok.length && !no.length && !res.length) return out + '<div class="ex">No other player on this roster can play ' + esc(sl.tag) + ".</div></div></div>";
    out += (ok.length ? '<div class="lbl">Swap</div>' + ok.map(choice).join("") : '<div class="ex">No one can move here right now.</div>');
    if (no.length) out += '<div class="lbl">Can’t move here now</div>' + no.map(choice).join("");
    if (res.length) out += '<div class="ex">Not on the active roster (injured reserve or taxi), so they can’t start: ' + esc(res.map(function (c) { return c.p.name; }).join(", ")) + ".</div>";
    return out + "</div></div>";
  }

  // R13 F3 (Keith 2026-11-26: "a pop-up similar to what we have on the MFL app ... color-coded to match the theme"): the submit result, mirroring the
  // classic app's lineup pop-up (site/shared/lineup_result_modal.js): a big ✓ / ✕ / !, a bold title, the message, the reason in a "Why:" box and a hint
  // for a failure, and one OK. Green for submitted and confirmed, red for not submitted, amber when MFL took it but couldn't be shown to match.
  // Like the classic one, only OK (or Escape) closes it; a tap on the dimmed background does not.
  function resultHint(r) {
    if (r.kind === "trade") return r.state === "unconfirmed" ? "Check MFL before trying again." : "";   // Trades v1: the lineup hints don't apply
    if (r.uncertain) return r.alerted ? "The commissioner has been told." : "";   // item 2: the message already says to check MFL first
    var why = String(r.reason || "");
    if (why === F.SIGNIN_EXPIRED) return F.SIGNIN_HOW;   // item 6: say what to do next
    if (/cookie|sign in|signed in|another team|MFL_USER_ID|401|403/i.test(why)) return "Sign in with your own team.";
    if (!r.kind && !r.action) {   // lineup results only: on a roster move or add, "locked" says nothing about a game (item 6)
      if (/bye/i.test(why)) return "Bench the bye-week player.";
      if (/lock|kick/i.test(why)) return "His game has started.";
    }
    return r.state === "unconfirmed" && !/check mfl/i.test(String(r.text || "")) ? "Check MFL before trying again." : "";   // never said twice
  }
  function resultSheet(S) {
    var r = S.submit || {}, k = r.state === "confirmed" ? "ok" : r.state === "refused" ? "err" : "wn";
    var title = r.state === "confirmed" ? r.okTitle || "Lineup submitted" : r.state === "refused" ? r.noTitle || "Lineup NOT submitted" : r.state === "pending" ? "Pending approval" : r.title || "Submitted, not confirmed", hint = resultHint(r);
    return '<div class="layer ctrl"><div class="scrim"></div><div class="rm ' + k + (r.uncertain ? " unsure" : "") + '" role="alertdialog" aria-modal="true" aria-labelledby="rm-t" aria-describedby="rm-b" tabindex="-1">' +
      '<div class="rm-ic" aria-hidden="true">' + (k === "ok" ? "✓" : k === "err" ? "✕" : r.uncertain ? "?" : "!") + "</div>" +
      '<h2 id="rm-t">' + esc(title) + '</h2><p id="rm-b">' + esc(r.text || "") + "</p>" +
      (r.reason ? '<div class="why">' + (r.uncertain ? "" : "<b>Why:</b> ") + esc(r.reason) + "</div>" : "") + (hint ? '<div class="hint">' + esc(hint) + "</div>" : "") +
      // Keith 2026-12-06: a direct MFL link in the error state (no permanent menu). Only MFL's own pages; the address is built by the app.
      (r.link && /^https:\/\/www48\.myfantasyleague\.com\//.test(r.link) ? '<a class="btn blk rmmfl" href="' + esc(r.link) + '" target="_blank" rel="noopener noreferrer">' + esc(r.linkText || "Check on MFL") + "</a>" : "") +
      '<button class="rmok" data-act="resultok">OK</button></div></div>';
  }
  // R13 F3: leaving the Lineup with changes not submitted (app.js leaveGuard holds the navigation)
  function leaveSheet(S) {
    return '<div class="layer"><div class="scrim" data-act="leavestay"></div><div class="sheet" role="alertdialog" aria-modal="true" aria-label="Lineup changes not submitted" tabindex="-1"><div class="grab"></div>' +
      '<div class="top"><h3>Lineup not submitted</h3></div><div class="ex">Changes not sent to MFL.</div>' +
      '<button class="btn pri blk" data-act="leavesubmit">Submit Lineup</button><button class="btn blk" data-act="leavediscard">Discard changes</button><button class="btn blk" data-act="leavestay">Keep editing</button></div></div>';
  }
  // F4 (Keith 2026-11-26): a bench player's choices, the reverse of planSheet: every slot he can fill now, with who is there. The same
  // planner.options rules decide each one, and choosing one applies the same swap a starter's slot badge would.
  function planForSheet(S) {
    var t = team(S), pid = String(S.planFor || ""), D = PL.draftOf(S, t), wk = PL.planWeek(S), p = S.model.byId[pid];
    var head = '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Plan a lineup change" tabindex="-1"><div class="grab"></div>';
    if (!D.ok || !p) return head + '<div class="top"><h3>Lineup planner</h3><button class="btn" data-act="close">Close</button></div>' + (D.ok ? "" : '<div class="ex">Lineup planner is off for this team: ' + esc(D.why) + ".</div>") + "</div></div>";
    var live = wk === S.model.week ? lineupLiveFor(S, t, D) : null;
    var where = [matchupLine(S, p, wk), esc(rowProj(S, p, wk, live).text)].filter(Boolean).join(" · ");
    var out = head + '<div class="top"><h3>' + esc(p.name) + " " + pcx(p.pos) + '</h3><button class="btn" data-act="close">Close</button></div>' +
      '<div class="ex">' + (S.submitMode ? "" : "<b>" + esc(PLAN_LABEL) + ".</b>") + (where ? " " + where : "") + "</div>";
    var slots = [], why = "";
    PL.SLOTS.forEach(function (sl) {
      var O = PL.options(S, t, D.draft, sl.id); if (O.blocked) return;
      var c = O.choices.filter(function (x) { return String(x.p.id) === pid; })[0]; if (!c) return;
      if (c.ok) slots.push({ sl: sl, occ: O.occupant }); else if (!why) why = c.why;
    });
    if (!slots.length) return out + '<div class="ex wn" role="status">' + esc(why || "He can’t start in any open slot right now.") + "</div></div></div>";
    return out + '<div class="lbl">Swap</div>' + slots.map(function (x) {
      var occ = x.occ, ic = occ ? R.injuryChip(S, occ) : null, line = occ ? matchupLine(S, occ, wk) : "";
      return '<button class="so" data-act="planforpick" data-v="' + esc(x.sl.id) + '" aria-label="' + esc(x.sl.tag + (x.sl.flex ? ", " + x.sl.label : "") + ". " + (occ ? p.name + " starts; " + occ.name + " goes to the bench" : p.name + " starts in an empty slot")) + '">' +
        '<span class="in"><b>' + esc(x.sl.tag) + (x.sl.flex ? " · " + esc(x.sl.label) : "") + "</b><small>" + (occ ? esc(occ.name) : "Empty") + "</small>" + (line ? "<small>" + line + "</small>" : "") + (ic ? chip(ic.cls, esc(ic.text)) : "") + "</span>" + (occ ? projCol(rowProj(S, occ, wk, live).text) : "") + "</button>";
    }).join("") + "</div></div>";
  }

  // R2b, P6: the Byes view. Players grouped by bye week in week order from this week on; already-played byes are collapsed.
  // `subHtml` is HTML the caller has already escaped.
  function byeGroupHead(S, key, label, count, open, sub, subHtml) {
    return '<button class="gh" data-act="grp" data-g="' + esc(key) + '" aria-expanded="' + open + '"><span class="chev" aria-hidden="true">' + (open ? "▾" : "▸") + '</span><span class="t"><b>' + esc(label) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + (subHtml ? "<small>" + subHtml + "</small>" : "") + "</span></button>";
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  // R9 (Keith, 2026-11-23): lineup coverage. Each week says whether the WHOLE legal lineup can still be filled from the active roster
  // (lib/coverage.js: an exact assignment, required slots first, then OFX/SFX/DFX by eligibility, never one player in two slots). Only a bye, an MFL
  // designation (every week, R10) or an Out (current week only) removes a player; Questionable and Doubtful never do. Taxi and IR players are options,
  // kept apart; a short week only an uncertain return would complete carries a dependency note (R10).
  // R9 (K and P everywhere): MFL's PK / PN read as K / P in every Byes heading and coverage line
  function posLbl(k) { return k === "PK" ? "K" : k === "PN" ? "P" : k; }
  function shortLine(s) { return posLbl(s.key) + (s.flex ? " (" + s.acc.map(posLbl).join("/") + ")" : "") + " · " + s.available + " available / " + s.required + " required"; }
  function coverageSub(cv) {
    var bits = [];
    if (cv.short.length) bits.push('<b class="wn">▲ Short ' + (cv.total - cv.filled) + ": " + esc(cv.short.map(function (s) { return posLbl(s.key) + " " + s.available + "/" + s.required; }).join(", ")) + "</b>");
    else bits.push("Full lineup " + cv.filled + "/" + cv.total);
    if (cv.dependencyText) bits.push(esc(cv.dependencyText));
    if (cv.absent.length) bits.push(esc(cv.absent.length + " out or designated"));
    if (cv.uncertain && cv.uncertain.length) bits.push(esc(cv.uncertain.length + " not confirmed"));
    if (!cv.injuriesChecked) bits.push("injuries not checked");
    return bits.join(" · ");
  }
  // R10 (decision 7): each recent week labeled, "W8 3.0 · W9 — · W10 −1.5": zero and negative scores as numbers, "—" only for no score entry.
  function pointsText(o, cut) {
    if (o.points.length) return "Recent: " + o.points.map(function (x) { return "W" + x.week + " " + x.text; }).join(" · ");
    return cut && cut.state === "loading" ? "Loading recent points…" : "Recent points not available";
  }
  // One line above the taxi list: taxi players are never counted in coverage, and what the recent weeks are.
  function pointsKey(tx) {
    var w = tx.weeks || [];
    return '<div class="ex cvo">Not counted in coverage.' + (w.length ? " Recent: last 3 weeks, through W" + w[w.length - 1] + ". — = no score." : "") + "</div>";
  }
  // A taxi or IR option: who he is, the verified facts, and the obstacles that are his alone (chips beside him). No control changes anything.
  function optionRow(p, facts, obstacles, pointsLine) {
    var chips = obstacles.map(function (x) { return chip("wn", "▲ " + esc(x.text)); });
    return '<div class="rx"><span class="tag pp">' + pcx(p.pos) + '</span><div class="in"><button class="nm" data-act="card" data-pid="' + esc(p.id) + '" aria-label="' + esc(p.name) + ', open player profile"><span class="n1">' + esc(p.name) + "</span><small>" + facts + "</small><small>" + esc(pointsLine) + "</small></button>" +
      (chips.length ? '<div class="fl">' + chips.join("") + "</div>" : "") + '</div><span class="go" aria-hidden="true">›</span></div>';
  }
  function teamObstacleLines(list) { return list.map(function (x) { return '<div class="ex wn cvo">▲ ' + esc(x.text) + "</div>"; }).join(""); }
  function optionToggle(S, key, label) {
    var open = isOpen(S, key);
    return { open: open, html: '<button class="lsh cvt" data-act="grp" data-g="' + esc(key) + '" aria-expanded="' + open + '"><span class="t"><b>' + esc(label) + '</b></span><span class="chev" aria-hidden="true">' + (open ? "▾" : "▸") + "</span></button>" };
  }
  function taxiBlock(S, cv) {
    var tx = cv.taxi, tg = optionToggle(S, "bwtx" + cv.week, "Taxi options · " + plural(tx.eligible, "eligible", "eligible") + (tx.options.length > tx.eligible ? " of " + tx.options.length : ""));
    if (!tx.options.length) return '<div class="lsh cvt"><span class="t"><b>Taxi options · none</b><small>No taxi player fits the open slots.</small></span></div>';
    if (!tg.open) return tg.html;
    var head = tx.team.length ? teamObstacleLines(tx.team) : '<div class="ex cvo">An active roster spot is open. Cap space isn’t checked here.</div>';
    return tg.html + head + pointsKey(tx) + tx.options.map(function (o) {
      var facts = esc(F.commonCode(o.player.nflTeam) || "No NFL team") + " · " + esc(o.eligibility) + (o.eligible ? " · " + esc(o.leftText) : "");
      return optionRow(o.player, facts, o.obstacles, pointsText(o, tx.cut));
    }).join("");
  }
  function irBlock(S, cv, cur) {
    var ir = cv.ir;
    if (!ir.options.length) {
      var why = cv.week !== cur ? "The NFL injury report covers Week " + cur + " only." : !ir.checked ? "Injury status isn’t available right now." : "No IR player who fits is listed to return this week.";
      return '<div class="lsh cvt"><span class="t"><b>Possible IR returns · none</b><small>' + esc(why) + "</small></span></div>";
    }
    var tg = optionToggle(S, "bwir" + cv.week, "Possible IR returns · " + ir.options.length);
    if (!tg.open) return tg.html;
    return tg.html + teamObstacleLines(ir.team) + '<div class="ex cvo">Possible, based on this week’s NFL report.</div>' + ir.options.map(function (o) {
      return optionRow(o.player, R.irBadge() + " " + esc(o.evidence), o.obstacles, pointsText(o, cv.taxi && cv.taxi.cut));
    }).join("");
  }
  // The bye players of one week, grouped by their own position (never by a lineup or flex slot).
  function byPositionRows(S, players, cur, slotOf) {
    var groups = {};
    players.forEach(function (p) { (groups[p.pos] = groups[p.pos] || []).push(p); });
    var order = F.POS_ORDER.concat(Object.keys(groups).filter(function (k) { return F.POS_ORDER.indexOf(k) < 0; }));
    return order.filter(function (k) { return groups[k]; }).map(function (k) {
      return '<div class="lps">' + esc(posLbl(k)) + " · " + groups[k].length + "</div>" + groups[k].map(function (p) { return row(p, S, { starter: slotOf[p.id] !== undefined, wk: cur }); }).join("");
    }).join("");
  }
  function weekCard(S, cv, x, cur, slotOf) {
    var body = "";
    if (cv.short.length) {
      body += '<div class="cvs">' + cv.short.map(function (s) { return '<div class="cvl"><b class="wn">' + esc(shortLine(s)) + "</b></div>"; }).join("") +
        // R10: a lineup only an uncertain return would complete: said once, and the week stays short
        (cv.dependencyText ? '<div class="cvl cvd">' + esc(cv.dependencyText) + ". Not counted as available.</div>" : "") + "</div>";
      body += taxiBlock(S, cv) + irBlock(S, cv, cur);
    }
    if (cv.absent.length) {
      body += '<div class="lps">Not counted · out or designated · ' + cv.absent.length + "</div>" + cv.absent.map(function (a) { return row(a.player, S, { starter: slotOf[a.player.id] !== undefined, wk: cur }); }).join("");
    }
    var unc = cv.uncertain || [];
    if (unc.length) {
      // a later week: an MFL designation with no verified duration. Not counted as available, not a confirmed absence.
      body += '<div class="lps">Not counted · availability not confirmed · ' + unc.length + "</div>" + unc.map(function (a) { return row(a.player, S, { starter: slotOf[a.player.id] !== undefined, wk: cur }); }).join("");
    }
    if (x && x.players.length) body += (cv.short.length || cv.absent.length || unc.length ? '<div class="lps">On bye · ' + x.players.length + "</div>" : "") + byPositionRows(S, x.players, cur, slotOf);
    else if (!cv.absent.length && !unc.length && !cv.short.length) body += '<div class="rx"><div class="in"><small>No one is on bye this week.</small></div></div>';
    return '<div class="card rows lsec cvc">' + body + "</div>";
  }
  function byesBody(S, t, wi, lineup) {
    var cur = wi.cur, g = R.byeGroups(S, t, cur, lineup), out = "";
    var byWeek = {}; g.groups.forEach(function (x) { byWeek[x.week] = x; });
    var wks = Object.keys(byWeek).map(Number); if (cur && !byWeek[cur]) wks.push(cur);
    wks.sort(function (a, b) { return a - b; });
    var cut = TV.seasonCutoff(S);   // R10: the shared settled-week cutoff W*, for the options' recent points
    var covs = wks.map(function (w) { return COV.week(S, t, w, cut); });
    var shortWks = covs.filter(function (c) { return c.short.length; });
    out += sumCard("<b>Lineup coverage</b> · " + (shortWks.length ? '<span class="wn">▲ Short in ' + esc(shortWks.map(function (c) { return "Week " + c.week + " (" + c.short.map(function (s) { return posLbl(s.key); }).join(", ") + (c.dependency ? ", depends on a return" : "") + ")"; }).join(" · ")) + "</span>" : "A full lineup can be set in every week below") +
      (covs.some(function (c) { return !c.injuriesChecked; }) ? " · injuries not checked" : ""));
    covs.forEach(function (cv) {
      var x = byWeek[cv.week], n = x ? x.players.length : 0, key = "bw" + cv.week, open = isOpen(S, key);
      out += byeGroupHead(S, key, (cv.week === cur ? "This week · Week " : "Week ") + cv.week + " · " + (n ? n + " on bye" : "no byes"), n, open, "", coverageSub(cv));
      if (open) out += weekCard(S, cv, x, cur, g.slotOf);
    });
    if (g.past.length) {
      var open2 = isOpen(S, "bwpast");
      out += byeGroupHead(S, "bwpast", "Already played · " + g.past.length + " player" + (g.past.length === 1 ? "" : "s"), g.past.length, open2, "their bye week has passed");
      if (open2) out += '<div class="card rows">' + g.past.map(function (p) { return row(p, S, { starter: g.slotOf[p.id] !== undefined, wk: cur }); }).join("") + "</div>";
    }
    if (g.none.length) {
      var open3 = isOpen(S, "bwnone");
      out += byeGroupHead(S, "bwnone", "Bye week unavailable · " + g.none.length + " player" + (g.none.length === 1 ? "" : "s"), g.none.length, open3, "no bye week on file");
      if (open3) out += '<div class="card rows">' + g.none.map(function (p) { return row(p, S, { starter: g.slotOf[p.id] !== undefined, wk: cur }); }).join("") + "</div>";
    }
    return out;
  }

  // Contracts and Byes are always "as of now" (R2b, P2): a plain line instead of the week bar, so a past week is never shown over today's data.
  function nowLine(wi) {
    return sumCard("<b>As of now" + (wi.cur ? " · Week " + wi.cur : "") + "</b> · Today’s roster, injuries and lineup.");
  }

  // Roster data that does not hold together is said so, once, in place of everything that would be judged from it (starters, bench, contracts,
  // performance, warnings). Nothing is guessed in its place.
  function dataUnavailableCard(S, t, coh) {
    return '<div class="card warnc" role="alert"><h2>Roster and lineup data don’t match</h2><div class="ex">MFL’s Week ' + esc(S.model.week) + " lineup lists " + coh.total + " starters, but " + coh.unresolved +
      " of them aren’t on this team’s roster (it has " + coh.active + " active player" + (coh.active === 1 ? "" : "s") + "), so this team’s lineup, contracts and scores aren’t shown. Try again shortly.</div>" +
      '<button class="btn blk" data-act="retry">Reload the data</button></div>';
  }
  function rosterBody(S) {
    var t = team(S), m = S.model, sel = R.weekInfo(S), wi = R.viewWeek(S), out = "";
    var weekAware = S.view === "lineup";
    out += teamPicker(t, weekAware ? weekBar(S, sel) : "");
    var coh = R.lineupCoherence(S, t);
    if (!coh.ok) return out + countsLine(t, m.limits) + dataUnavailableCard(S, t, coh);   // the counts are part of what doesn't add up: kept here
    if (S.load.core !== "ok" && S.load.coreNotes && S.load.coreNotes.length) {
      out += '<div class="card warnc"><h2>Not everything loaded</h2>' + S.load.coreNotes.map(function (n) { return '<div class="ex">' + esc(n) + "</div>"; }).join("") + "</div>";
    }
    out += seg(S.view) + (weekAware ? "" : nowLine(wi) + countsLine(t, m.limits));   // D-02: Lineup carries the counts in its card's header

    // A past week (Lineup and Performance only): only what MFL recorded for that week.
    if (weekAware && sel.past) {
      out += sumCard("<b>Week " + sel.sel + " · played</b> · That week’s lineup and scores. Opponents, byes and injuries aren’t shown for past weeks.<div><button class=\"link\" data-act=\"pickweek\" data-v=\"" + sel.cur + "\">Go to Week " + sel.cur + " (current)</button></div>");
      var pl = R.lineupFor(S, t, sel.sel);
      if (pl.state === "loading") return out + '<div class="card rows" aria-busy="true">' + skeletonRows(6) + '</div><div class="mu ctr sm">Loading Week ' + sel.sel + "…</div>";
      if (pl.state !== "ok") return out + '<div class="card warnc"><h2>Week ' + sel.sel + '</h2><div class="ex">' + (pl.state === "missing" ? "No lineup on MFL for this team that week." : "Couldn’t load that week’s lineup.") + '</div><button class="btn blk" data-act="pickweek" data-v="' + sel.sel + '">Try again</button></div>';
      return out + lineupBlock(S, t, sel, pl, true) + '<div class="ex pad">Bench, IR and taxi aren’t shown for past weeks.</div>';
    }

    // A future week (Keith 2026-11-28 ruling "A": "important to SET your lineup for future weeks"). Only with a worker that checks a future week
    // (S.futureOk), only the signed-in owner's own team. The lineup is the plan: MFL's own lineup for that week, or a copy of this week's, said which.
    // Byes, opponents and locks are that week's; injury chips are today's.
    if (weekAware && sel.cur && sel.sel > sel.cur) return out + futureBody(S, t, sel);
    var cur = wi.cur, lineup = t.lineup.state === "ok" ? R.lineupFor(S, t, cur) : null;
    var inj = R.injuryNote(S);
    // R12: the Lineup planner (current week, Lineup view only). With a plan, the slots, the count, the warnings and the bench are drawn from the plan
    // through the same code that draws the recorded lineup; without one, exactly the recorded lineup. Byes always uses the recorded lineup.
    // F10 (Keith 2026-11-26): in the Test target only the signed-in owner's own team can be changed; any other team's lineup is shown as it is,
    // with no planner controls at all (a tap on its badges does nothing).
    var canPlan = !S.submitMode || !!(S.me && S.me.signedIn && S.me.fid === t.id);
    var D = canPlan && S.view === "lineup" && lineup && lineup.state === "ok" ? PL.draftOf(S, t) : null, planOn = !!(D && D.ok);
    var shown = D && D.planned ? PL.lineupOf(S, t, D.draft) : lineup;
    var live = S.view === "lineup" ? lineupLiveFor(S, t, D) : null;
    if (lineup && lineup.state === "ok") {
      var unsub = noSubmission(lineup);   // F1: MFL holds no lineup for this week
      if (S.view === "lineup") out += liveStrip(live) + planBar(S, t, D) + lineupWarn(S, wi, shown, unsub);
      else out += statusLine(S, lineup, wi, S.view);
      if (inj) out += '<div class="ex pad">' + esc(inj) + "</div>";
      if (S.view === "byes") return out + byesBody(S, t, wi, lineup);
      out += lineupBlock(S, t, wi, shown, false, planOn ? { changed: D.changed, unsubmitted: unsub } : null, live);
    } else {
      out += '<div class="card warnc"><h2>Lineup not available</h2><div class="ex">Couldn’t load this team’s lineup from MFL, so everyone shows under Bench. The lineup isn’t empty.</div></div>';
      if (S.view === "byes") return out + byesBody(S, t, wi, null);
    }
    // R6: Bench, Injured reserve and Taxi squad, one compact card each; the bench grouped by position inside its card
    var groups = D && D.planned ? planBench(t, D) : M.benchGroups(t);
    var benchN = groups.reduce(function (n, g) { return n + g.players.length; }, 0);
    var reasons = groups.reduce(function (r, g) { return r.concat(R.groupReasons(S, g.players)); }, []);
    var wasStart = {}; if (D && D.planned) Object.keys(D.base).forEach(function (k) { wasStart[D.base[k]] = true; });
    out += section(S, "bench", "Bench", String(benchN), groups, reasons, function (p) { var o = { live: live }; if (planOn && S.view === "lineup") { o.planFor = p.status === "active"; if (D.planned && !S.submitMode && wasStart[String(p.id)]) o.planned = "Was starting"; } return o; });
    var ir = irByReturn(S, M.reserve(t, "ir")), tx = M.reserve(t, "taxi");
    out += section(S, "ir", "Injured reserve", ir.length + (m.limits.ir ? " of " + m.limits.ir : ""), [{ pos: "", players: ir }]);
    out += section(S, "taxi", "Taxi squad", tx.length + (m.limits.taxi ? " of " + m.limits.taxi : ""), [{ pos: "", players: tx }]);
    return out;
  }

  function futureBody(S, t, sel) {
    var fw = sel.sel, wiF = { cur: fw, sel: fw, past: false }, mine = !!(S.submitMode && S.me && S.me.signedIn && S.me.fid === t.id);
    if (!S.futureOk) return '<div class="card warnc"><div class="ex">Later weeks can’t be set here yet.</div></div>';
    if (!mine) return '<div class="card"><div class="ex">' + (S.me && S.me.signedIn ? esc("Only your own team’s lineup can be set ahead.") : F.signIn("set your lineup ahead")) + "</div></div>";
    var D = PL.draftOf(S, t);
    if (!D.ok) return /^Loading/.test(D.why) ? '<div class="card rows" aria-busy="true">' + skeletonRows(6) + '</div><div class="mu ctr sm">' + esc(D.why) + "…</div>" : '<div class="card warnc"><div class="ex">Week ' + fw + " can’t be set: " + esc(D.why) + ".</div></div>";
    var shown = PL.lineupOf(S, t, D.draft), out = "";
    out += sumCard("<b>Week " + fw + " · ahead</b> · " + (D.from === "mfl" ? "Your Week " + fw + " lineup on MFL." : "No Week " + fw + " lineup on MFL yet.") + " Injuries are as of today.");
    var pj = S.intel.proj && S.intel.proj[fw];
    if (pj && pj.state === "error") out += '<div class="card warnc" role="status"><div class="ex">Week ' + fw + ' projections didn’t load.</div><button class="btn" data-act="projretry">Try again</button></div>';
    else if (pj && pj.state === "ok" && !t.players.some(function (p) { var g = TV.projectionSlot(S, p, fw); return g && g.value != null; })) out += '<div class="ex pad" role="status">No Week ' + fw + " projection yet.</div>";
    out += planBar(S, t, D) + lineupWarn(S, wiF, shown, false) + lineupBlock(S, t, wiF, shown, false, { changed: D.changed, unsubmitted: false });
    var groups = PL.benchOf(t, D.draft, F.POS_ORDER), benchN = groups.reduce(function (n, g) { return n + g.players.length; }, 0);
    out += section(S, "bench", "Bench", String(benchN), groups, [], function (p) { return { planFor: p.status === "active", wk: fw }; });
    var ir = irByReturn(S, M.reserve(t, "ir")), tx = M.reserve(t, "taxi"), m = S.model;
    out += section(S, "ir", "Injured reserve", ir.length + (m.limits.ir ? " of " + m.limits.ir : ""), [{ pos: "", players: ir }]);
    out += section(S, "taxi", "Taxi squad", tx.length + (m.limits.taxi ? " of " + m.limits.taxi : ""), [{ pos: "", players: tx }]);
    return out;
  }

  function irByReturn(S, list) { return PC && PC.irOrder ? PC.irOrder(S, list, { now: nowMs(S), fresh: R.injuryFresh(S) }) : list; }

  function later(name, text) {
    return '<div class="card"><h2>' + esc(name) + "</h2><p class=\"m0\">" + esc(text) + "</p></div>";
  }

  function teamScreen(S, TRUI) {
    var body;
    // Keith 2026-11-28 ("Trades should be in Team ... it shouldn't be in League"): in the Test target, Trades takes the 4th tab, where Cap & picks is still an empty placeholder
    var tabs = '<div class="tabs tabs4 stk" role="tablist">' + [["roster", "Roster"], ["performance", "Performance"], ["contracts", "Contracts"], TRUI ? ["trades", "Trades"] : ["cap", "Cap & picks"]].map(function (o) {
      return '<button role="tab" data-act="sub" data-v="' + o[0] + '" aria-selected="' + (S.sub === o[0]) + '">' + esc(o[1]) + "</button>";
    }).join("") + "</div>";
    if (S.load.core === "loading") body = '<div class="card rows" aria-busy="true">' + skeletonRows(7) + '</div><div class="mu ctr sm">Loading the league…</div>';
    else if (S.load.core === "error" || !S.model) body = '<div class="card hl"><h2>Roster</h2><div class="big2"><b>Couldn’t load the league. Try again.</b></div><button class="btn pri blk" data-act="retry">Try again</button></div>';
    else if ((S.sub === "contracts" || S.sub === "performance") && !R.lineupCoherence(S, team(S)).ok) body = teamPicker(team(S)) + (S.sub === "contracts" ? countsLine(team(S), S.model.limits) : "") + dataUnavailableCard(S, team(S), R.lineupCoherence(S, team(S)));
    // Contracts (Keith 2026-11-29 "let's have contracts up with actions. We don't need a separate bucket."): live targets put each player's open actions on his row
    else if (S.sub === "contracts") { var cxa = S.cxUi && S.cx ? S.cxUi.teamActions(S, team(S)) : null; body = teamPicker(team(S)) + countsLine(team(S), S.model.limits) + (cxa ? cxa.head : "") + TV.contractsBody(S, cxa); }
    else if (S.sub === "performance") body = teamPicker(team(S)) + TV.performanceBody(S);
    else if (S.sub === "trades" && TRUI) return TRUI.screen(S, { header: function () { return ""; }, scroller: function (top, inner) { return scroller(header("Team", asOfLine(S)) + tabs, inner); } });
    else if (S.sub === "cap") body = later("Cap & picks", "Not in this preview. Cap space is left out on purpose until it can be checked against the Front Office number.");
    else body = rosterBody(S);
    return scroller(header("Team", asOfLine(S)) + tabs, browsingLine(S) + body);
  }
  // R8: one scrolling area (#scroll) holds the heading, the sticky tabs and the screen body (#screen), so the heading scrolls away under the marker.
  function scroller(top, body) { return '<div id="scroll" class="scroll">' + top + '<div id="screen">' + body + "</div></div>"; }

  // League › Standings (#1503): Race, Divisions and Scoring (lib/standview.js draws them from the model in S.lgd.model)
  function leagueScreen(S) {
    if (S.load.core === "error" || (!S.model && S.load.core !== "loading")) return scroller(header("Standings", ""), F.noLeague(S));   // C-24
    return scroller(header("Standings", SV.asOf(S), true) + SV.tabs(S), SV.body(S));
  }

  function leagueStandings(S, top) {
    if (S.load.core === "error" || (!S.model && S.load.core !== "loading")) return scroller(top("", false), F.noLeague(S));   // C-24: not "Not in Preview 0"
    var smp = S.lgd && S.lgd.sample, note = smp && S.lgd.model ? '<div class="card lgsample" role="note"><b>Sample: real UPS standings, ' + esc(smp.label) + '</b><div class="ex">Through Week ' + esc(String(smp.through)) + ". The test league has no results yet, so this saved copy stands in. It never updates.</div></div>" : "";
    return scroller(top(SV.asOf(S) + (note ? " · sample" : ""), true) + SV.tabs(S).replace('class="tabs stk"', 'class="tabs lgsubt"'), note + SV.body(S));
  }

  function placeholderScreen(id) {
    var name = NAVS.filter(function (n) { return n[0] === id; })[0][1];
    return scroller(header(name, ""), later(name, LATER[id]));
  }

  function nav(S) {
    return '<nav class="bar4" aria-label="Main">' + NAVS.map(function (n) {
      return '<button data-act="nav" data-v="' + n[0] + '"' + (S.tab === n[0] ? ' aria-current="page"' : "") + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + n[2] + '"/></svg>' + n[1] + "</button>";
    }).join("") + "</nav>";
  }

  // ---------- Player profile ----------
  function penaltyRow(S, pid) {
    var d = S.penalty && S.penalty.state === "ok" ? S.penalty.data : null;
    return d ? d[pid] || null : null;
  }

  function kv(pairs) {
    return '<div class="kv">' + pairs.map(function (p) { return "<b>" + esc(p[0]) + "</b><span>" + p[1] + "</span>"; }).join("") + "</div>";
  }

  function tog(S, k, label) {
    var on = !!(S.flags && S.flags[k]);
    return '<button class="xt" data-act="tog" data-v="' + k + '" aria-expanded="' + on + '"><span>' + esc(label) + '</span><span class="go" aria-hidden="true">' + (on ? "▾" : "▸") + "</span></button>";
  }

  function contractTab(S, p) {
    var season = S.model.season;
    var sched = C.schedule(p, season);
    var pstate = S.penalty ? S.penalty.state : "idle";
    var row = penaltyRow(S, p.id);
    var ok = pstate === "ok";
    var e = C.earned(row), g = TV.cutCharge(S, p);
    var wk = ok && S.penalty.meta ? S.penalty.meta.earnedThroughWeek : null;
    var out = "";

    var salary = p.salary == null ? '<b class="wn">Not recorded</b>' : "<b>" + money(p.salary) + "</b>";
    var left = !p.years ? "—" : p.years === 1 ? "1 (final)" : String(p.years);
    var earnedCell, cutCell;
    if (pstate === "loading" || pstate === "idle") { earnedCell = cutCell = '<b class="mu">Loading…</b>'; }
    else if (pstate === "error") { earnedCell = cutCell = '<b class="wn">Not available</b>'; }
    else {
      earnedCell = e.kind === "amount" ? "<b>" + money(e.amount) + "</b>" : e.kind === "rule" || e.kind === "na" ? "<b>" + esc(e.label) + "</b>" : '<b class="wn">Not available</b>';
      // R8: the one primary amount is the cut charge (the Worker's, under its own rule); there is no Remaining guarantee tile
      cutCell = g.kind === "amount" ? "<b>" + esc(g.text) + "</b>" : g.kind === "review" ? '<b class="wn">Under review</b>' : '<b class="wn">Not available</b>';
    }
    var blank = p.salaryUnresolved ? '<div class="ex wn mt4">No salary on MFL for this player.</div>' : "";
    // Keith 2026-12-04 phone review ("there is some duplicative stuff in here"): the four figures stay; If cut now and Earned to date open their
    // own explanation right under them (they were also separate rows), and How cuts work sits inside the cut one
    var cutOpen = !!(S.flags && S.flags.cut), earnOpen = !!(S.flags && S.flags.earned);
    var tile = function (k, inner, label, open) { return '<button class="k2t" data-act="tog" data-v="' + k + '" aria-expanded="' + open + '">' + inner + "<small>" + label + ' <span class="go" aria-hidden="true">' + (open ? "▾" : "▸") + "</span></small></button>"; };
    out += blank + '<div class="k2"><div>' + salary + "<small>Salary " + season + "</small></div><div><b>" + esc(left) + "</b><small>Years left</small></div>" +
      tile("cut", cutCell, "If cut now" + (g.tag ? " · " + esc(g.tag) : ""), cutOpen) + tile("earned", earnedCell, "Earned to date", earnOpen) + "</div>";
    if (cutOpen) {
      // R8: the amount and the rule in one sentence (no arithmetic); the guarantee and what is earned of it only under the guarantee rule
      out += '<div class="xb">' + (!ok ? "<b>Not available yet.</b>" : '<div class="kv"><b>Cut charge</b><span>' + TV.cutLine(S, g) + "</span>" + TV.guaranteeFacts(S, g) + "</div>") +
        (S.rulesUi ? '<div class="rblink"><button class="link" data-act="rulesopen" data-v="cutting">How cuts work ›</button></div>' : "") + "</div>";   // D2 (11-30)
    }
    if (earnOpen) {
      var eb;
      if (!ok || !row) eb = "Not available yet.";
      else if (e.kind === "amount") {
        var sw = C.startWeek(row, C.history(p, season).restructured);
        eb = "<b>" + money(e.amount) + "</b> = " + money(row.prior_earned) + " from played years + " + money(row.current_year_earned) + " this season (" + esc(row.eligible_weeks) + (row.eligible_weeks === 1 ? " eligible week)." : " eligible weeks).") +
          (sw ? (sw.began ? " Contract began Week " : " This season’s weeks start at Week ") + esc(sw.week) + "." : "");
      }
      else if (e.kind === "rule") eb = "<b>Full-year rule.</b> A contract paying the minimum every year has no weekly earned amount.";
      else if (e.kind === "na") eb = "<b>Not applicable.</b> A one-year waiver pickup of $4K or less has no earned amount.";
      else eb = "<b>Not available.</b> " + esc(e.why);
      var wf = ok && row ? TV.weeklyFacts(S, p) : "";
      out += '<div class="xb">' + eb + (ok && wk != null ? " Counted through Week " + wk + "." : "") + (wf ? '<div class="kv mt6">' + wf + "</div>" : "") + "</div>";
    }
    if (pstate === "error") out += TV.failCard("retrypen");
    if (ok && e.kind === "unavailable") out += '<div class="ex mt4 wn">' + esc(e.why) + ".</div>";

    // salary by year
    // Keith 2026-12-04: only the years he is under contract (no "—" box for a year he isn't), sized so the amounts don't clip
    var yrsN = Math.max(1, Math.min(3, sched.rows.length));
    out += '<div class="sec2">Salary by year</div><div class="k' + yrsN + ' kyr">' + [0, 1, 2].slice(0, yrsN).map(function (i) {
      var r = sched.rows[i];
      var v = !r ? "<b>—</b>" : r.amount == null ? '<b class="wn">Not recorded</b>' : "<b>" + money(r.amount) + "</b>";
      return "<div>" + v + "<small>" + (season + i) + "</small></div>";
    }).join("") + "</div>";
    if (sched.rows.length > 3) {
      out += '<div class="ex wn mt6"><b>Beyond ' + (season + 2) + ":</b> " + sched.rows.slice(3).map(function (r) { return r.year + " " + (r.amount == null ? "not recorded" : money(r.amount)); }).join(", ") + "</div>";
    }
    if (sched.option) out += '<div class="ex mt6"><b>Option ' + sched.option.year + ":</b> " + money(sched.option.amount) + ". An unexercised rookie option, not an obligation.</div>";
    if (sched.notes.indexOf("current_year_token_differs") >= 0) out += '<div class="ex wn mt6">This year’s amount in the contract differs from his roster salary. The roster salary is shown.</div>';

    // rules and totals
    // R8: the contract's facts in owner words (Term, Contract Type, Contract Source, Later changes, Salary structure; shared with Team › Contracts), then
    // the totals. The raw contract type code is not shown.
    // R9: the AAV is one of the facts, labeled by the years it applies to (lib/contract.js aavYears); the Contract history follows, collapsed
    // Keith 2026-12-04: one Contract details row (the facts, the total value, then the history) instead of two
    out += tog(S, "rules", "Contract details");
    if (S.flags && S.flags.rules) {
      out += '<div class="xb"><div class="kv">' + TV.contractFactsFor(S, p) + TV.tcvFact(S, p) + "</div>" + '<div class="sec2">Contract history</div>' + TV.historyHtml(S, p) + "</div>";
    }
    // (the raw contract text is not shown on any owner screen: its diagnostic destination is deferred, #1496 D6)

    // Keith 2026-11-30 design review A2: on the live targets no methodology on the owner's screen, only when it was updated; the Preview keeps its source line
    if (S.submitMode) out += '<div class="ex mt6">Updated ' + esc(F.etStamp(S.model.asOf) || "just now") + ".</div>";
    else out += '<div class="sec2">Where these numbers come from</div><div class="ex">Contract: MFL, as of ' + esc(F.etStamp(S.model.asOf) || "just now") + ". Earned, guarantee and cut cost: UPS cap rules" + (ok && S.penalty.meta && S.penalty.meta.calculatedAt ? ", as of " + esc(F.etStamp(S.penalty.meta.calculatedAt) || S.penalty.meta.calculatedAt) : "") + ".</div>";
    return out;
  }

  // R6: the profile's Performance tab is the Breakdown: the settled season line, the season stats, and the weekly game log with each game's detail.
  // Points are MFL's; the stats are the NFL box score. No projection or expected-points figure is drawn here.
  function performanceTab(S, p) {
    return '<div class="sec2 first">Breakdown</div>' + TV.gameLog(S, p);
  }
  // R33 (Keith 2026-12-02): this week's matchup and his NFL team's season (lib/plcard.js)
  function scheduleTab(S, p) { return PC ? PC.scheduleTab(S, p, { now: nowMs(S) }) : ""; }
  function nowMs(S) { return S.nowMs != null ? S.nowMs : Date.now(); }
  // Market R14: a free agent has no UPS contract; the tab says what a pickup signs (canon §A4 blind bid, §A5 first come, first served).
  function freeAgentContract() {
    return '<div class="sec2 first">Free agent</div><div class="ex">No UPS contract.</div>' + kv([
      ["Blind bid", "1 year · the winning bid is his salary this season"],
      ["First come, first served", "1 year · $1K"]
    ]);
  }
  function moreTab(S, p) {
    return '<div class="sec2 first">Status</div>' + kv([
      ["Roster spot", p.status === "fa" ? "Free agent" : p.status === "ir" ? "Injured reserve" : p.status === "taxi" ? "Taxi squad" : p.starter ? "Starter, Week " + S.model.week : "Bench"],
      ["Team", p.status === "fa" ? "None" : esc(p.franchiseName)],
      ["Acquired", esc(p.acquisition || "Not recorded")]
    ]) +
      (p.status === "taxi" ? '<div class="sec2">Taxi</div>' + kv([["Call-ups used", p.taxi.used == null ? "Not available" : p.taxi.used + (p.taxi.max ? " of " + p.taxi.max : "")], ["Eligibility", esc(p.taxi.text || "Not available")]]) : "") +
      (PC ? PC.injuryInfo(S, p, { now: nowMs(S), fresh: R.injuryFresh(S) }).html + PC.bioBlock(S.intel && S.intel.bio ? S.intel.bio[p.id] : null, { now: nowMs(S) }) : "");   // R33: injury detail and bio
  }

  function profile(S) {
    var p = M.playerOf(S, S.profile.pid);
    if (!p) {
      var pr = S.intel && S.intel.players, wait = !!pr && pr.state === "loading";   // only while MFL's player list is actually being read
      return '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet full" role="dialog" aria-modal="true" aria-label="Player profile" tabindex="-1"><div class="grab"></div><div class="top"><h3>' + (wait ? "Loading player…" : "Player not found") + '</h3></div>' + (wait ? "" : '<div class="ex">This player isn’t in the data that loaded.</div>') + '<button class="btn blk" data-act="close">Close</button></div></div>';
    }
    var fa = p.status === "fa", tab = S.profile.tab || (fa ? "perf" : "contract");
    var pills = (p.status === "ir" ? R.irBadge("IR", "hpb") : p.status === "taxi" ? pill("Taxi") : "") + (p.bye && p.bye === S.model.week ? pill("▲ Bye week") : "");
    // the Test target's player card adds News (his depth-chart spot and ESPN's news on him; Keith 2026-11-29 "Player card + Market")
    var RS = S.rsUi && S.rs ? S.rsUi : null;
    // R33 (Keith 2026-12-02): Schedule is its own tab on every target; News joins it where the NFL routes exist (the Test target today).
    // #1572 (Keith's phone review): Contract first, all the way left: Contract | Stats | Schedule | (News) | More.
    // Keith 2026-12-07 ("Change performance to stats"): the card's tab reads Stats, as the current app's does. Its key stays "perf" (saved addresses).
    var tabs = [["contract", "Contract"], ["perf", "Stats"], ["sched", "Schedule"]].concat(RS ? [["news", "News"]] : []).concat([["more", "More"]]);
    var body = tab === "perf" ? performanceTab(S, p) : tab === "news" && RS ? RS.profileTab(S, M, p, S.mflPlayerUrl ? S.mflPlayerUrl(p.id) : "") : tab === "sched" ? scheduleTab(S, p) : tab === "more" ? moreTab(S, p) : fa ? freeAgentContract(S) : contractTab(S, p);   // contract actions are in the Actions box above (actionsBlock)
    var top = '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet full phero" role="dialog" aria-modal="true" aria-label="Player profile: ' + esc(p.name) + '" tabindex="-1">' + hero(p, pills, !!S.submitMode);
    var head = injuryLine(S, p, tab) + actionsBlock(S, p);
    // Keith 2026-12-03 ("Play[er] profile still jumps when I look at it"): the injury line and the Actions box sit above the tabs and each arrives
    // with its own read, so drawing them as they came pushed the tabs and the contract down two or three times. Below the photo, the profile now
    // waits (at most HEAD_WAIT_MS from opening) until those reads are in, then draws once.
    if (S.profile && S.profile.at && Date.now() - S.profile.at < HEAD_WAIT_MS && headPending(S, p, head))
      return top + '<div class="card rows phold" aria-busy="true">' + skeletonRows(4) + '</div><div class="mu ctr sm">Loading his profile…</div></div></div>';
    return top + head +
      '<div class="ptabs' + (tabs.length > 4 ? " p5" : "") + '" role="tablist">' + tabs.map(function (t) { return '<button role="tab" data-act="ptab" data-v="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + "</button>"; }).join("") + "</div>" +
      '<div class="pbody">' + body + "</div></div></div>";
  }
  // What the area above the tabs still waits for: the injury read (the line under his name), and any Actions-box line marked busy (contract
  // actions being checked, his cut price loading, his extension price on its way). A free agent's box is Market's and is drawn as it comes.
  var HEAD_WAIT_MS = 1500;
  function headPending(S, p, head) {
    if (!p || p.status === "fa") return false;
    var st = S.intel && S.intel.status;
    if (PC && (!st || st.state === "loading")) return true;
    return /aria-busy="true"/.test(head);
  }
  // R33: a current injury, in one line under his name; it opens More, where the detail and MFL's expected return are
  function injuryLine(S, p, tab) {
    if (!PC) return "";
    var inf = PC.injuryInfo(S, p, { now: nowMs(S), fresh: R.injuryFresh(S) });
    if (!inf.has) return "";
    return '<button class="plinj" data-act="ptab" data-v="more" aria-label="Injury: ' + esc(inf.line) + (tab === "more" ? "" : ", open details") + '">▲ ' + esc(inf.line) + (tab === "more" ? "" : " ›") + "</button>";
  }
  // ---------- R13 F8 (Keith 2026-11-26): roster moves on the owner's own player (Test target only) ----------
  // Only the moves available now are listed (the approved profile rule). The worker owns the authoritative checks (IR eligibility from MFL's
  // designations; the full taxi gate); the app adds canon §B3 (docs/league_context_v1.md 420-421: IR players don't count toward the 27-player
  // minimum, so a team at exactly 27 active can't use IR) and the active-roster maximum for a player coming back.
  var ROSTER_MIN = 27;
  var MOVE_LABEL = { deactivate_ir: "Move to IR", activate_ir: "Activate from IR", demote_taxi: "Move to taxi", promote_taxi: "Promote from taxi", drop_player: "Drop" };
  // Drop (Keith 2026-11-26 "Drop"; rulings 2026-11-18): held ONLY when the worker's cut price is missing, unresolved or flagged for review, when the
  // season it's charged to isn't confirmed, or when his game has kicked off this week (canon line 1489: no move after kickoff until the week ends).
  // swap: the drop goes with an add (a bid or an add in Market), so the active count doesn't fall and the minimum is not a reason (site review B-02)
  function dropCheck(S, p, swap) {
    var pen = S.penalty || {}, row = pen.state === "ok" && pen.data ? pen.data[p.id] : null, ch = pen.meta && pen.meta.charge;
    // Offseason cuts (Keith 2026-12-31): none from the end of the season until the commissioner confirms rollover. Planning a cut is not held.
    if (S.cuts && S.cuts.closed) return { ok: false, why: S.cuts.closed.why, short: S.cuts.closed.short };
    // Keith 2026-11-26: "WAYYYYY too much additional verbiage" (standing rule: one short line on screen); never the worker's review text
    if (pen.state !== "ok") return { ok: false, why: pen.state === "loading" ? "Loading cut price…" : "Cut price not loaded." };
    if (!row) return { ok: false, why: "No cut price yet." };
    if (row.needs_review) return { ok: false, why: "Cut price not confirmed yet." };
    var amt = Number(row.penalty);
    if (row.penalty == null || !isFinite(amt) || amt < 0) return { ok: false, why: "Cut price not available." };
    if (!ch || !ch.ok) return { ok: false, why: "Charge season not confirmed." };
    if (p.status === "active" && PL.lockOf(S, p, S.model.week).locked) return { ok: false, why: "Locked: his game has started." };
    // the 27-player active minimum (canon §B3; MFL refuses a drop below it: "Less Than Lower Limit of 27", 25625, 2026-10-07)
    var tm = S.model.teams.filter(function (x) { return x.id === p.franchiseId; })[0];
    if (!swap && p.status === "active" && tm && tm.counts.active <= ROSTER_MIN) return { ok: false, why: "At the " + ROSTER_MIN + "-player minimum." };
    return { ok: true, why: "", penalty: amt, season: ch.season, exempt: !!row.exempt, exemptWhy: String(row.exempt_reason || "") };
  }
  function movesFor(S, p) {
    var me = S.me || {};
    if (!S.submitMode || !me.signedIn || !p || p.franchiseId !== me.fid || !S.model) return [];
    var t = S.model.teams.filter(function (x) { return x.id === p.franchiseId; })[0]; if (!t) return [];
    var active = t.counts.active, max = S.model.limits.roster, full = max != null && active >= max, out = [];
    if (p.status === "active") {
      var c = R.injuryChip(S, p), code = c && c.code ? String(c.code).toUpperCase() : "";
      if (/^(IR|SUSP|HOLD|PUP|NFI)/.test(code)) out.push({ act: "deactivate_ir", ok: active > ROSTER_MIN, why: active > ROSTER_MIN ? "" : "At the " + ROSTER_MIN + "-player minimum." });
      // taxi players are off the active roster too, so Move to taxi keeps the same 27-player active minimum (canon §B3, as IR and Drop do)
      if (p.taxi && p.taxi.eligible) out.push({ act: "demote_taxi", ok: active > ROSTER_MIN, why: active > ROSTER_MIN ? "" : "At the " + ROSTER_MIN + "-player minimum." });
    } else if (p.status === "ir") out.push({ act: "activate_ir", ok: !full, why: full ? "Active roster full." : "" });
    else if (p.status === "taxi") out.push({ act: "promote_taxi", ok: !full, why: full ? "Active roster full." : "" });
    if (p.status === "active" || p.status === "ir" || p.status === "taxi") { var dc = dropCheck(S, p); out.push({ act: "drop_player", ok: dc.ok, why: dc.ok ? "" : dc.why }); }
    return out;
  }
  function actionsBlock(S, p) {
    if (p.status === "fa") return S.marketUi && S.mk ? S.marketUi.profileBlock(S, p) : "";   // Market R14: projection, window and Bid / Add
    // Keith 2026-11-29: ONE Actions box: the open contract actions (MYM, Extend…, with their deadlines) and the roster moves (Drop, IR, taxi) together
    var m = movesFor(S, p), cx = S.cxUi && S.cx ? S.cxUi.profileActions(S, p) : { items: [], note: "" };
    if (!m.length && !cx.items.length && !cx.note) return "";
    return '<div class="pact"><div class="lbl">Actions</div>' + cx.items.join("") + m.map(function (x) {
      return '<button class="btn" data-act="move" data-v="' + esc(x.act) + '"' + (x.ok ? "" : " disabled") + ">" + esc(MOVE_LABEL[x.act]) + "</button>";
    }).join("") + m.filter(function (x) { return x.why; }).map(function (x) { return '<div class="ex"' + (/^Loading/.test(x.why) ? ' aria-busy="true"' : "") + ">" + esc(MOVE_LABEL[x.act]) + ": " + esc(x.why) + "</div>"; }).join("") + cx.note + "</div>";
  }
  // The confirm step: what the move does, in a few words; Confirm sends it, Cancel goes back.
  function moveSheet(S) {
    var mv = S.move || {}, p = S.model && S.model.byId[mv.pid];
    if (!p || !MOVE_LABEL[mv.act]) return "";
    var used = p.taxi && p.taxi.used, max = (p.taxi && p.taxi.max) || 3;
    var dc = mv.act === "drop_player" ? dropCheck(S, p) : null;
    if (dc && !dc.ok) return "";
    var cap = S.marketUi && S.marketUi.moveCapText ? S.marketUi.moveCapText(S, p, mv.act) : "";
    var what = dc ? (dc.penalty > 0 ? "Cut penalty " + F.money(dc.penalty) + " · " + dc.season + " cap." : "No cut penalty.") :
      mv.act === "deactivate_ir" ? "50% of his salary counts while on IR." :
      mv.act === "activate_ir" ? "His full salary counts again." :
      mv.act === "demote_taxi" ? "Off the cap while on taxi." :
      used == null ? "Call-ups used unknown." :
      used >= max ? "4th call-up: permanent." :
      "Call-up " + (used + 1) + " of " + max + ".";
    return '<div class="layer ctrl"><div class="scrim"></div><div class="rm wn" role="alertdialog" aria-modal="true" aria-labelledby="mv-t" tabindex="-1">' +
      '<h2 id="mv-t">' + esc(MOVE_LABEL[mv.act]) + "?</h2><p>" + esc(p.name) + "</p><p>" + esc(what) + "</p>" +
      // Item 3: this season's cap space before and after the move, and that a drop is final
      (cap ? "<p>" + esc(cap) + "</p>" : "") + (dc ? "<p>Can’t be undone.</p>" : "") +
      '<button class="rmok" data-act="moveconfirm">' + esc(MOVE_LABEL[mv.act]) + '</button><button class="btn blk" data-act="movecancel">Cancel</button></div></div>';
  }
  function require_photo(p) { return P.chain(p.espnId, p.id); }

  // The profile header, colored by the player's NFL team. The color is a CSS class (tm-XXX) answered by the generated
  // team-colors.css, because the page's content policy forbids inline styles. An unknown, blank or free-agent code gets no class
  // and so the neutral palette; the class is only ever 2 or 3 capital letters, so nothing from the data can leave the attribute.
  function teamCls(code) {
    var c = String(code == null ? "" : code).trim().toUpperCase();
    return /^[A-Z]{2,3}$/.test(c) ? " tm-" + c : "";
  }
  // The header prints the common NFL abbreviation, as the prototype does (KC, GB, SF), not MFL's spelling (KCC, GBP, SFO).
  var commonCode = F.commonCode;
  function nameParts(n) {
    var s = String(n == null ? "" : n).trim(), i = s.indexOf(" ");
    return i < 0 ? ["", s] : [s.slice(0, i), s.slice(i + 1)];
  }
  // The demo's labeled placeholder where a team helmet would sit. No helmet art exists, and none is drawn or implied (Decision 3).
  function helmetPlaceholder() {
    return '<div class="hm ph" role="img" aria-label="Team helmet placeholder: verified team art is not available"><span>Helmet</span><span>TBD</span></div>';
  }
  function pill(text) { return '<span class="hp">' + esc(text) + "</span>"; }
  // R8: the readable Contract Type (Veteran / Rookie) from contract.describe, never the internal code ("Rookie-Draft", "Vet-FAA-FL")
  function heroType(p) { if (p.status === "fa") return "Free agent"; var d = null; try { d = C.describe(p); } catch (e) { d = null; } return d && d.type ? d.type : "Contract type not recorded"; }
  // The Test target (Keith 2026-11-29: "remove the helmet TBD over player head shots ... move that to the empty space on the right ... Team
  // logo"): no placeholder on the headshot, and his NFL team's logo (ESPN's team art) at the right. Preview 0 keeps its approved placeholder.
  var ESPN_LOGO = { WAS: "wsh" };
  function teamLogo(p) {
    var c = commonCode(p.nflTeam || ""); if (!/^[A-Z]{2,3}$/.test(c) || c === "FA") return "";
    var url = "https://a.espncdn.com/i/teamlogos/nfl/500/" + (ESPN_LOGO[c] || c.toLowerCase()) + ".png";
    return '<div class="hlogo"><img alt="' + esc(c) + ' logo" data-chain="' + esc(JSON.stringify([url])) + '" referrerpolicy="no-referrer" decoding="async"></div>';
  }
  function hero(p, pills, logo) {
    // the whole surname's length decides (so "Smith-Njigba" stays on one line where it can; a space or hyphen can still wrap):
    // 8-9 characters one step smaller, 10-11 two, 12+ three
    function nameSizeCls(last) { var k = String(last || "").trim().length; return k >= 12 ? " hnm-xl" : k >= 10 ? " hnm-l" : k >= 8 ? " hnm-m" : ""; }
    var np = nameParts(p.name), urls = require_photo(p);
    return '<div class="hero' + teamCls(p.nflTeam) + '"><div class="grab"></div>' +
      '<div class="top"><span class="hlb">Player profile</span><button class="hx" data-act="close" aria-label="Close player profile"><span>Close</span></button></div>' +
      '<div class="hrow"><div class="pfw"><div class="av2" aria-hidden="false"><span class="avpos">' + esc(posText(p.pos)) + '</span><img alt="' + esc(p.name) + ' headshot" data-chain="' + esc(JSON.stringify(urls)) + '" referrerpolicy="no-referrer" decoding="async"></div>' + (logo ? "" : helmetPlaceholder()) + "</div>" +
      // Keith 2026-12-03 (Parker Washington read "Washingto / n"): a long surname steps down a size instead of breaking mid-word
      '<div class="htx"><h3 class="hnm' + nameSizeCls(np[1]) + '">' + (np[0] ? '<span class="hfn">' + esc(np[0]) + "</span> " : "") + '<span class="hln">' + esc(np[1]) + "</span></h3>" +
      '<div class="hsub"><b>' + esc(commonCode(p.nflTeam) || "No NFL team") + "</b><span>" + esc(posText(p.pos)) + "</span><span>" + esc(heroType(p)) + "</span></div></div>" + (logo ? teamLogo(p) : "") + "</div>" +
      (pills ? '<div class="hpills">' + pills + "</div>" : "") + '<div class="hbar"></div></div>';
  }

  // ---------- sheets ----------
  function teamSheet(S) {
    return '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Choose a team" tabindex="-1"><div class="grab"></div><div class="top"><h3>Choose a team</h3><button class="btn" data-act="close">Close</button></div>' +
      (!S.beta && !S.submitMode ? '<div class="ex">Preview 0 shows any team’s public roster. Choosing a team does not sign you in and cannot change anything.</div>' : "") +   // site review A-02
      S.model.teams.map(function (t) {
        return '<button class="so" data-act="pickteam" data-fid="' + esc(t.id) + '" aria-pressed="' + (t.id === S.teamId) + '"><span class="tpi"><img alt="" data-chain="' + esc(JSON.stringify(t.icon ? [t.icon] : [])) + '" referrerpolicy="no-referrer"></span><span class="in"><b>' + esc(t.name) + (S.me && S.me.signedIn && S.me.fid === t.id ? " (you)" : "") + "</b><small>" + t.counts.active + " active · " + t.counts.taxi + " taxi · " + t.counts.ir + " IR</small>" + (function () { var d = PL.draftOf(S, t); return d.planned ? '<small class="plm">Lineup plan · ' + plural(d.changed.length, "change", "changes") + " · not submitted</small>" : ""; })() + "</span>" + (t.id === S.teamId ? '<span class="ok">✓</span>' : "") + "</button>";
      }).join("") + "</div></div>";
  }

  function chipRow(act, opts, cur, label) {
    return '<div class="lbl">' + esc(label) + '</div><div class="chs" role="group" aria-label="' + esc(label) + '">' + opts.map(function (o) {
      return '<button class="ch" data-act="' + act + '" data-v="' + esc(o[0]) + '" aria-pressed="' + (cur === o[0]) + '">' + esc(o[1]) + "</button>";
    }).join("") + "</div>";
  }

  // The ONE known-issues list of the recorded test build (R7b final): shown in About, reached from the marker's "Known issues" button. Screens say
  // "Not available" or "—" where a figure is missing and Rank details say why; they do not repeat these notes.
  var KNOWN_ISSUES = [
    "Test build: not reviewed or accepted yet. Figures are a recording and will not change.",
    "Many season stat ranks show — while some players’ figures are incomplete. The stat values still show; Rank details under the season stats say why. Two data problems cause most of these: blank defensive stat rows added by a second stats feed, and red-zone records the recorded answers could not prove complete. Fixes are drafted but not released, and this recording was made before them.",
    "Kicking distance bands: a kicker’s attempts from a distance are incomplete when he missed a kick, because missed-kick distances are not in the stats feed, so those band ranks show —.",
    "Team history is not in this recording, so the PPG rank counts each player against his current NFL club’s games (provisional). A few players whose records contradict that have no PPG rank; Help explains.",
    "Pass rate over expected, punter inside-20 distance bands, missed-kick distances, longest plays and yards after catch are not in this recording.",
    "The opponent matchup column (points the opponent allowed to this position before the game) is not shown yet: the recording does not have every player’s club for each week. The game log keeps the game result until it does.",
    "Traded salary entries show the amount without the other team and date: the recording has no trade records to link them to.",
    "xFP PPG and Over Expectations are Not Available everywhere.",
    "Minimum attempts, carries, targets or snaps for rate ranks are proposals, not approved yet.",
    "Game stats were recorded for 117 players (three full teams plus examples); other players show their fantasy log only.",
    "Projections cover Week 11 only and were recorded for 342 of 486 rostered players.",
    "Nine extensions show the extending team without a year, because a later restructure hid it.",
    "Not checked on a real iPhone in Safari, or signed in to MFL."
  ];
  function knownIssuesCard() { return '<div class="card" id="known-issues"><h2>Known issues in this test build</h2><ul class="pl">' + KNOWN_ISSUES.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>"; }

  // Keith 2026-11-29 ("unnecessary verbiage"): on the live targets About is just the data time, Reload and Display; the preview's build notes stay on Preview 0
  function accountCard(S) {
    var me = S.me || {}, t = me.signedIn && S.model ? S.model.teams.filter(function (x) { return x.id === me.fid; })[0] : null;
    if (S.writes === false) return '<div class="card"><h2>Account</h2><div class="ex"><b>View-only review copy.</b> Sign-in is off here and nothing can be sent.</div></div>';
    if (me.state === "loading") return '<div class="card"><h2>Account</h2><div class="ex">Checking your sign-in…</div></div>';
    if (me.signedIn) return '<div class="card"><h2>Account</h2><div class="ex">Signed in as <b>' + esc(t ? t.name : me.name || me.fid) + "</b>.</div>" + '<button class="btn blk" data-act="signout">Sign out</button><div class="ex back"><b>Getting back in</b></div>' + returnHelp() + "</div>";
    return '<div class="card sicard"><h2>Account</h2><div class="ex"><b>' + (me.had ? "Couldn’t confirm your sign-in. It may have expired." : "Not signed in.") + "</b></div>" +
      (me.had ? '<button class="btn blk" data-act="signcheck">Try again</button>' : "") + signInHelp(S) + "</div>";
  }
  function aboutLive(S) {
    return '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet full" role="dialog" aria-modal="true" aria-label="Settings" tabindex="-1"><div class="grab"></div><div class="top"><h3>Settings</h3><button class="btn" data-act="close">Close</button></div>' +
      // D2 (Keith 2026-11-30, "League rules in Settings with the links"): the league's rules are the first row, as ESPN and Sleeper put rules with settings
      (S.rulesUi ? '<div class="card rows"><button class="rbrow" data-act="rulesopen" data-v=""><span><b>League rules</b><span class="mu sm rbone">Common questions, contracts, cuts, trades and more</span></span><span class="go" aria-hidden="true">›</span></button></div>' : "") +
      accountCard(S) + '<div class="card"><h2>Data</h2><div class="ex">As of ' + esc(S.model ? F.etStamp(S.model.asOf) || "just now" : "just now") + '.</div><button class="btn blk" data-act="retry">Reload</button></div>' +
      '<div class="card"><h2>Display</h2>' + chipRow("skin", [["system", "Match my phone"], ["light", "Light"], ["dark", "Dark"], ["hc", "High contrast"]], S.skin, "Skin") + chipRow("vib", [["1", "Vibrant"], ["0", "Plain"]], S.vib, "Position colors") + "</div>" +
      '<div class="ex">Build ' + esc(S.build || "") + "</div></div></div>";
  }
  function aboutSheet(S) {
    if (S.submitMode && !sampleOn(S)) return aboutLive(S);
    var log = S.requestLog || [], sum = S.requestSummary || { requests: 0, ok: 0, failed: 0, refused: 0, nonGet: 0 };
    var rows = log.map(function (e) {
      var what = e.path + (e.type ? " · " + e.type : "");
      var res = e.refused ? "Refused" : e.status ? String(e.status) : "…";
      return '<div class="lg"><span class="lgw">' + esc(e.label || "") + "<small>" + esc(what) + '</small></span><span class="lgr">' + esc(e.method) + " " + esc(res) + (e.bytes != null ? "<small>" + Math.round(e.bytes / 1024) + " KB · " + (e.ms || 0) + " ms</small>" : "") + "</span></div>";
    }).join("");
    return '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet full" role="dialog" aria-modal="true" aria-label="About Preview 0" tabindex="-1"><div class="grab"></div><div class="top"><h3>About Preview 0</h3><button class="btn" data-act="close">Close</button></div>' +
      // R8: the marker no longer prints the capture times, so the Data card (both times) follows the known issues directly
      (S.recorded ? knownIssuesCard() : "") +
      '<div class="card"><h2>Data</h2><div class="ex">' + (S.recorded ? "This preview uses a recorded snapshot taken " + esc(S.recorded.label) + ", not the live league. The figures will not move." + (S.recorded.later ? " Game stats, season totals and projections were recorded later that day, " + esc(S.recorded.later) + "." : "") : "Read from the league when this page opened" + (S.model ? " (" + esc(F.etStamp(S.model.asOf) || "just now") + ")" : "") + ". Rosters can be up to ten minutes old while a newer copy is fetched; the line at the top of Home and Team shows their age. Your own moves show at once.") + "</div>" + (sampleOn(S) ? '<div class="ex">Reloading is paused while Sample mode is on.</div>' : '<button class="btn blk" data-act="retry">' + (S.recorded ? "Reload the recorded data" : "Reload the data") + "</button>") + "</div>" +
      '<div class="card"><h2>What this is</h2><div class="ex">A read-only preview of redesigned screens: Team (Roster with Lineup and Byes and a week selector, Contracts, Performance) and Player profile. It shows real, public league data. It cannot sign in, save, drop, trade or change anything on MFL. The current app is untouched.</div></div>' +
      '<div class="card"><h2>Display</h2>' + chipRow("skin", [["system", "Match my phone"], ["light", "Light"], ["dark", "Dark"], ["hc", "High contrast"]], S.skin, "Skin") + chipRow("vib", [["1", "Vibrant"], ["0", "Plain"]], S.vib, "Position colors") + "</div>" +
      '<div class="card"><h2>Sample mode</h2><div class="ex">For trying screens without league data. Labeled, local to this phone, never remembered, and it starts no new request (data or photos) while it is on.</div><button class="btn blk" data-act="sample" data-v="about">' + (sampleOn(S) ? "Turn Sample mode off" : "Turn Sample mode on") + "</button></div>" +
      '<div class="card"><h2>Requests this page made</h2><div class="ex"><b>' + sum.requests + "</b> data requests: <b>" + sum.ok + "</b> succeeded, <b>" + sum.failed + "</b> failed, <b>" + sum.refused + "</b> refused. Methods other than GET: <b>" + sum.nonGet + '</b>. No cookie, session or key is ever sent.' + (S.recorded ? " In recorded-data mode these reads are answered from the snapshot that ships with the page, so none of them leaves it." : "") + "</div>" + rows +
      '<div class="ex mt6">Player photos load straight from ESPN, then MFL, as the current app does. They are images, not data requests. Injury status, NFL games and weekly scores are read once and reused when you change views or weeks.</div></div>' +
      '<div class="card"><h2>Not in this preview</h2><ul class="pl"><li>Any action: lineup changes, drops, extensions, bids, trades</li><li>Cap space and Cap &amp; picks</li><li>Schedule, news, bio</li><li>Return dates for injured players: MFL lists one, but what it means is not verified, so none is shown</li><li>A real team helmet (a labeled placeholder is shown)</li><li>Sign-in: you are not signed in as anyone</li></ul></div>' +
      '<div class="ex">Build ' + esc(S.build || "") + "</div></div></div>";
  }

  // The marker at the top of every screen: "Preview: view only", or the Sample label while Sample mode is on.
  function sampleOn(S) { return !!(S.sample && S.sample.on); }
  // R8: in recorded mode the marker is one short line, "Test · Recorded data", with the "Known issues" button; the two capture times are in About.
  function sendOut(S) {
    var any = function (o) { return !!o && Object.keys(o).some(function (k) { return o[k]; }); };
    return !!((S.submit && S.submit.state === "sending") || (S.mk && S.mk.busy) || (S.tr && S.tr.busy) || (S.cx && S.cx.ext && S.cx.ext.busy) ||
      any(S.ox && S.ox.sending) || any(S.om && S.om.sending));
  }
  function envBar(S) {
    var on = sampleOn(S), rec = !on && !!S.recorded;
    // Keith 2026-12-03 ("Get rid of the real league nonsense up top"): the live Beta shows no bar, only the room the notch needs; the review copy,
    // the Test target and Sample mode keep theirs (they are NOT the real league's working copy)
    // Saved copy (Keith 2026-12-03, decision 3): while the phone's saved copy is on screen, one line says so and how old it is; offline adds Try again
    if (!on && S.copy) {
      var when = F.etStamp(new Date(S.copy.at).toISOString()) || "earlier";
      return '<div class="envbar copy' + (S.copy.state === "failed" ? " off" : "") + '" role="status"><span>' + (S.copy.state === "failed" ? "Offline · saved copy from " + esc(when) : "Saved copy from " + esc(when) + " · updating…") + "</span>" +
        (S.copy.state === "failed" ? ' <button class="link" data-act="retry">Try again</button>' : "") + "</div>";
    }
    // B2 (Keith 2026-12-06): a new version is ready; the owner chooses when to reload (a plain link to this page; nothing reloads by itself)
    if (!on && S.upd && S.upd.ready && !sendOut(S)) {   // not while something is on its way to MFL: a reload would lose the answer
      return '<div class="envbar upd" role="status"><span>New version of UPS 2.0 ready</span> <a class="link" data-act="updreload" href="' +
        esc(typeof location !== "undefined" && location.pathname ? location.pathname : "./") + '">Reload</a></div>';
    }
    if (!on && S.submitMode && S.beta && S.writes !== false) return '<div class="envbar bare" aria-hidden="true"></div>';
    var txt = !on && S.submitMode ? (S.writes === false ? "Review copy · real league · view only" : S.beta ? "BETA · real league · moves are real" : "Test league · moves are real") : SM.envText(on, rec);   // the Test target writes to league 25625; the Beta target to the real league
    return '<div class="envbar' + (on ? " sample" : rec ? " rec" : "") + '"><span>' + esc(txt) + "</span>" + (rec ? ' <button class="link" data-act="about">Known issues</button>' : "") + "</div>";
  }
  function sampleScreen() {
    return '<div id="scroll" class="scroll">' + header("Sample mode", "") + '<div id="screen"><div class="card hl"><h2>Sample mode</h2><div class="big2"><b>Nothing here is real, and nothing is sent.</b></div>' +
      '<div class="ex">Sample scenarios let a screen be tried without any league data. They live on this phone only, and this page starts no new request, for data or for photos, while Sample mode is on. A request already on its way when you turn it on is not recalled; its answer is thrown away. No scenario is installed yet: they arrive with the screens that use them.</div>' +
      '<button class="btn pri blk" data-act="sample" data-v="screen">Turn Sample mode off</button></div></div></div>';
  }

  function app(S) {
    var on = sampleOn(S);
    var FDUI = S.fdUi && S.fd ? S.fdUi : null;
    FIND_ON = !!FDUI && !on && !!S.model;
    var RBUI = FDUI && S.rulesUi ? S.rulesUi : null;   // Rules (R24): the second tab of 🔍
    FIND_LABEL = "Find a player";   // D2 (11-30): 🔍 is player search only; Rules opens from Settings and the links beside cuts, extensions and trades
    var TRUI = S.tradesUi && S.tr ? S.tradesUi : null;   // Trades v1: Test target only (lib/trades.js); Keith 2026-11-28: it lives in Team (Team › Trades), not League
    var MKUI = S.marketUi && S.mk ? S.marketUi : null;   // Market R14: Test target only (lib/market.js)
    // Scores R15 (Keith 2026-11-28): Home's Live scoring card, and League = Scores | Standings (Test target only, lib/scores.js; Standings is #1503's lib/standview.js)
    var SCUI = S.scoresUi && S.sc ? S.scoresUi : null;
    var CALUI = S.calUi || null;   // League calendar (R23): Home's League dates card
    var hh = { header: header, scroller: scroller, asOf: asOfLine, injuryChip: R.injuryChip, assignSlots: R.assignSlots, needs: homeTop, dates: CALUI ? function (S2) { return CALUI.card(S2, S2.intel && S2.intel.lcal, Date.now(), S2.intel && S2.intel.lcalNext, S2.model ? S2.model.season + 1 : ""); } : null };
    var SKUI = S.scheduleUi && S.sk ? S.scheduleUi : null;   // League › Schedule (Keith 2026-11-28 "League fantasy schedule"), Test target only
    var TXUI = S.txUi && S.tx ? S.txUi : null;   // League › Transactions (Keith 2026-11-28 "Transactions next"), Test target only
    var lgCur = S.lgSub === "standings" && SV ? "standings" : S.lgSub === "schedule" && SKUI ? "schedule" : S.lgSub === "transactions" && TXUI ? "transactions" : "scores";
    var lgTop = function (asof, help) {
      var lgTabs = [["scores", "Scores"]].concat(SV ? [["standings", "Standings"]] : [], SKUI ? [["schedule", "Schedule"]] : [], TXUI ? [["transactions", "Transactions"]] : []);
      return header("League", asof, help) + '<div class="tabs stk' + (lgTabs.length >= 4 ? " tabs4" : "") + '" role="tablist" aria-label="League">' + lgTabs.map(function (t) {   // four tabs: Team's compact tab bar
        return '<button role="tab" data-act="lgtab" data-v="' + t[0] + '" aria-selected="' + (lgCur === t[0]) + '">' + t[1] + "</button>";
      }).join("") + "</div>";
    };
    var lh = { header: function (title, asof) { return lgTop(asof, false); }, scroller: scroller, injuryChip: R.injuryChip, assignSlots: R.assignSlots };
    var league = !SCUI ? (SV ? leagueScreen(S) : null) : lgCur === "standings" ? leagueStandings(S, lgTop) : lgCur === "schedule" ? SKUI.screen(S, lh, SCUI) : lgCur === "transactions" ? TXUI.screen(S, lh, M, S.tradesUi) : SCUI.screen(S, lh);
    var screen = on ? sampleScreen() : S.tab === "team" ? teamScreen(S, TRUI) : S.tab === "home" && SCUI ? SCUI.home(S, hh) : S.tab === "league" && league ? league : S.tab === "market" && MKUI ? MKUI.screen(S, { header: header, scroller: scroller, injuryChip: R.injuryChip, irBadge: R.irBadge, more: S.rsUi && S.rs ? [["news", "News"], ["depth", "Depth"]] : [], moreBody: function (sub) { return sub === "news" ? S.rsUi.newsBody(S, M) : sub === "depth" ? S.rsUi.depthBody(S, M) : null; } }) : placeholderScreen(S.tab);
    if (!on && FDUI && S.fd.open && S.model) {   // Players (R22) | Rules (R24)
      var fdMode = RBUI && S.fd.mode === "rules" ? "rules" : "players", fdSeg = "";
      screen = fdMode === "rules" ? RBUI.screen(S, { header: header, scroller: scroller }, fdSeg) : FDUI.screen(S, { header: header, scroller: scroller }, fdSeg);
    }
    var layer = "";
    if (!on && S.sheet === "move" && S.model && S.move) layer = moveSheet(S);
    else if (!on && S.sheet === "result" && S.model && S.submit && S.submit.okTitle) layer = resultSheet(S);
    else if (!on && S.sheet === "cxext" && S.model && S.cxUi) layer = S.cxUi.extSheet(S);   // Contracts R17b: Extend
    else if (!on && S.sheet === "oxext" && S.model && S.oxUi) layer = S.oxUi.sheet(S);   // #1577: Extend through the worker
    else if (!on && S.sheet === "ommym" && S.model && S.omUi) layer = S.omUi.sheet(S);   // #1607: MYM through the worker
    else if (!on && TRUI && /^tr/.test(S.sheet || "") && S.model) layer = TRUI.layer(S);
    else if (!on && MKUI && /^mk/.test(S.sheet || "")) layer = MKUI.layer(S);
    else if (!on && SCUI && /^sc/.test(S.sheet || "")) layer = SCUI.layer(S, hh);
    else if (!on && SKUI && /^sk/.test(S.sheet || "")) layer = SKUI.layer(S);   // League › Schedule's week sheet   // Scores R15: a player's stat lines
    else if (S.sheet === "about") layer = aboutSheet(S);
    else if (!on && CALUI && S.sheet === "cal" && S.model) layer = CALUI.sheet(S, S.intel && S.intel.lcal, Date.now(), S.model.season, S.intel && S.intel.lcalNext, S.model.season + 1);
    else if (!on && S.profile && S.model) layer = profile(S);
    else if (!on && S.tab === "league" && SV && S.sheet === "lteam") layer = SV.teamSheet(S);
    else if (!on && S.tab === "league" && SV && S.sheet === "lbrk") layer = SV.brkSheet(S);
    else if (!on && S.tab === "league" && SV && S.sheet === "ltape") layer = SV.tapeSheet(S);
    else if (!on && S.tab === "league" && SV && S.sheet === "help") layer = SV.helpSheet(S);
    else if (!on && S.sheet === "teams" && S.model) layer = teamSheet(S);
    else if (!on && S.sheet === "sscmp" && S.model && S.pf && S.pf.cmp) layer = TV.compareSheet(S);   // Team › Performance's league comparisons
    else if (!on && S.sheet === "capall" && S.model) layer = TV.capAllSheet(S);   // Cap & picks (Keith 2026-11-29 "1")
    else if (!on && S.sheet === "weeks" && S.model) layer = weekSheet(S);
    else if (!on && S.sheet === "help" && S.model) layer = helpSheet(S);
    else if (!on && S.sheet === "plan" && S.model) layer = planSheet(S);
    else if (!on && S.sheet === "planfor" && S.model) layer = planForSheet(S);
    else if (!on && S.sheet === "leave" && S.model) layer = leaveSheet(S);
    else if (!on && S.sheet === "result" && S.model && S.submit) layer = resultSheet(S);
    var dock = !on && !(FDUI && S.fd.open) ? lineupDock(S) : "";
    return envBar(S) + screen + dock + nav(S) + layer;
  }

  return { app: app, dropCheck: dropCheck, teamScreen: teamScreen, profile: profile, contractTab: contractTab, aboutSheet: aboutSheet, KNOWN_ISSUES: KNOWN_ISSUES, teamSheet: teamSheet, weekSheet: weekSheet, rosterBody: rosterBody, isOpen: isOpen, NAVS: NAVS, planSheet: planSheet, planForSheet: planForSheet, lineupLiveFor: lineupLiveFor, rowProj: rowProj, leaveSheet: leaveSheet, submitBar: submitBar, submitDock: submitDock, resultSheet: resultSheet, movesFor: movesFor, moveSheet: moveSheet, PLAN_LABEL: PLAN_LABEL };
});
