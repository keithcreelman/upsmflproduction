/* UPS 2027 League calendar (R23, Keith 2026-11-30 "go"). Home's League dates card (the next date and a Calendar button) and the Calendar sheet (every
   league date this season, coming up first, then passed).
   Source: the worker's /api/league-events answer, the one Team › Contracts already reads (the league's own dates, the trade deadline as MFL's calendar
   sets it, and the preseason MYM / extension deadlines at their NFL kickoffs). Nothing is guessed: a date the answer doesn't give isn't listed, and a
   date that can't be read is left out. Pure: no network, no storage, no DOM. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format);
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.calendar = api; }
})(typeof self !== "undefined" ? self : this, function (F) {
  "use strict";
  var esc = F.esc;
  // short owner names for the league's event keys; an unknown key uses the worker's own description, else nothing is shown for it
  var LABEL = {
    ups_rookie_draft: "Rookie draft",
    ups_expired_rookie_auction_start: "Expired rookie auction opens",
    ups_rookieextension_deadline: "Rookie extension deadline",
    ups_tag_deadline: "Franchise tag deadline",
    ups_last_day_for_cuts: "Last day for cuts before the auction",
    ups_fa_auction_start: "Free agent auction opens",
    ups_faa_nom_deadline: "Last day to nominate in the auction",
    ups_contract_deadline: "Contract deadline (extensions, MYAC)",
    nfl_kickoff: "NFL season kicks off",
    preseason_mymdeadline: "MYM deadline for preseason pickups",
    preseason_extensiondeadline: "Extension deadline for preseason pickups",
    ups_trade_deadline: "Trade deadline"
  };
  // Keith 2026-12-06 "link events to their matching screen where useful and add countdowns for verified deadlines". A countdown only on a date
  // that is a deadline (openings and the draft get none), counted in calendar days because most dates carry no time. A link only where 2.0 has the
  // screen: the auctions and the rookie draft have none yet.
  var DEADLINE = { ups_rookieextension_deadline: 1, ups_tag_deadline: 1, ups_last_day_for_cuts: 1, ups_faa_nom_deadline: 1, ups_contract_deadline: 1,
    preseason_mymdeadline: 1, preseason_extensiondeadline: 1, ups_trade_deadline: 1 };
  var GOES = { ups_rookieextension_deadline: "contracts", ups_tag_deadline: "contracts", ups_contract_deadline: "contracts", preseason_mymdeadline: "contracts",
    preseason_extensiondeadline: "contracts", ups_last_day_for_cuts: "roster", ups_trade_deadline: "trades" };
  var WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function ymdOk(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "")); if (!m) return null; var t = Date.UTC(+m[1], +m[2] - 1, +m[3]); var x = new Date(t); return x.getUTCMonth() === +m[2] - 1 ? x : null; }
  function dayText(d) { var x = ymdOk(d); return x ? WD[x.getUTCDay()] + ", " + MO[x.getUTCMonth()] + " " + x.getUTCDate() : ""; }
  // today's date in the league's time zone, YYYY-MM-DD
  function todayEt(nowMs) {
    try {
      var p = {}; new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(nowMs)).forEach(function (x) { p[x.type] = x.value; });
      return p.year + "-" + p.month + "-" + p.day;
    } catch (e) { return new Date(nowMs).toISOString().slice(0, 10); }
  }

  // the answer -> [{ key, date, label, time, at, past }] sorted by date. `at` (Unix seconds) when the answer gives the exact moment.
  function rows(data, nowMs) {
    var out = [], today = todayEt(nowMs), ladder = (data && data.preseason_ladder) || {}, tl = data && data.trade_lock;
    (data && Array.isArray(data.events) ? data.events : []).forEach(function (e) {
      if (!e || !ymdOk(e.date)) return;
      var key = String(e.event || ""), label = LABEL[key] || String(e.description || "").split(" — ")[0].trim();
      if (!label) return;
      var at = null, time = "";
      if (key === "ups_trade_deadline" && tl && tl.start_unix && tl.date_et === e.date) { at = Number(tl.start_unix); time = String(tl.time_et || "") ? F.etKickoff(at).replace(/^\w+ /, "") + " ET" : ""; }
      else {
        var ko = ladder[key] && ladder[key].kickoff_unix && ladder[key].date === e.date ? ladder[key].kickoff_unix : e.kickoff_unix;   // the ladder, or the row itself
        if (ko && Number(ko) > 0) { at = Number(ko); time = F.etKickoff(at).replace(/^\w+ /, "") + " ET (kickoff)"; }
      }
      var past = at ? at * 1000 <= nowMs : e.date < today;
      var away = Math.round((ymdOk(e.date) - ymdOk(today)) / 864e5);
      var left = !past && DEADLINE[key] && away > 0 ? (away === 1 ? "Tomorrow" : "in " + away + " days") : "";
      out.push({ key: key, date: e.date, label: label, time: time, at: at, past: past, today: e.date === today, left: left, go: past ? "" : GOES[key] || "" });
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || 0) - (b.at || 0); });
    return out;
  }
  function line(r) {
    var inner = '<span class="cald">' + esc(dayText(r.date)) + (r.today ? " <b>Today</b>" : "") + (r.left ? "<small>" + esc(r.left) + "</small>" : "") + '</span><span class="call"><b>' + esc(r.label) + "</b>" +
      (r.time ? '<span class="mu sm"> · ' + esc(r.time) + "</span>" : "") + "</span>";
    return r.go ? '<button class="calr calgo" data-act="hgo" data-v="' + r.go + '">' + inner + '<span class="lgchev" aria-hidden="true"></span></button>'
      : '<div class="calr' + (r.past ? " past" : "") + '">' + inner + "</div>";
  }
  // Keith 2026-12-04 (off-season Home, site review A-08): once this season has no dates left, the card shows next season's (the stored 2027 dates), so
  // it is never empty from the final until the draft. `nx` is next season's read (null while not asked); `nxSeason` its year.
  function upcoming(rec, nowMs) { return rec && rec.state === "ok" ? rows(rec.data, nowMs).filter(function (r) { return !r.past; }) : []; }
  function nextUp(rec, nx, nowMs) { var a = upcoming(rec, nowMs); return a.length ? a[0] : upcoming(nx, nowMs)[0] || null; }
  // Home: the next date (two when they share a day), or that none is left; one button to the whole calendar
  function card(S, rec, nowMs, nx, nxSeason) {
    if (!rec || rec.state === "loading") return "";
    if (rec.state !== "ok") return '<div class="card calc"><div class="calh"><b>League dates</b><button class="btn" data-act="calretry">Try again</button></div><div class="mu sm">Couldn’t read the league’s dates.</div></div>';
    var next = upcoming(rec, nowMs), label = "Next";
    if (!next.length && nx && nx.state === "ok") { next = upcoming(nx, nowMs); label = "Next · " + nxSeason + " season"; }
    // Codex MAT-1: next season's read still out: the card stays (no pop-in), saying so
    if (!next.length && nx && nx.state === "loading") return '<div class="card calc"><div class="calh"><b>League dates</b><button class="btn" data-act="calopen">Calendar</button></div><div class="mu sm">Loading next season’s dates…</div></div>';
    var show = next.length ? next.filter(function (r) { return r.date === next[0].date; }) : [];
    return '<div class="card calc"><div class="calh"><b>League dates</b><button class="btn" data-act="calopen">Calendar</button></div>' +
      (show.length ? '<div class="lps">' + esc(label) + "</div>" + show.map(line).join("") : '<div class="mu sm">No more league dates this season.</div>') + "</div>";
  }
  function sheet(S, rec, nowMs, season, nx, nxSeason) {
    var body;
    if (!rec || rec.state === "loading") body = '<div class="mu ctr sm">Loading…</div>';
    else if (rec.state !== "ok") body = '<div class="mu sm">Couldn’t read the league’s dates.</div><button class="btn blk" data-act="calretry">Try again</button>';
    else {
      var all = rows(rec.data, nowMs), up = all.filter(function (r) { return !r.past; }), back = all.filter(function (r) { return r.past; }).reverse();
      var nup = upcoming(nx, nowMs);
      body = (up.length ? '<div class="lps">Coming up</div>' + up.map(line).join("") : '<div class="mu sm">No more league dates this season.</div>') +
        (nup.length ? '<div class="lps">' + esc(nxSeason + " season") + "</div>" + nup.map(line).join("") : "") +
        (back.length ? '<div class="lps">Passed</div>' + back.map(line).join("") : "");
    }
    return '<div class="layer"><div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="League calendar" tabindex="-1"><div class="grab"></div>' +
      '<div class="top"><h3>Calendar' + (season ? " · " + esc(String(season)) : "") + '</h3><button class="btn" data-act="close">Close</button></div><div class="calb">' + body + "</div></div></div>";
  }
  return { rows: rows, card: card, sheet: sheet, LABEL: LABEL, dayText: dayText, todayEt: todayEt, nextUp: nextUp };
});
