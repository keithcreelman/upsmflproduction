/* UPS 2027 Rules (R24, Keith 2026-11-30 "go ... make sure it is user friendly"). The owner rulebook, under 🔍 › Rules:
     - the common questions first ("What's the cut penalty?"), then the four groups of topics, each with its one-line answer;
     - a search over every topic's words (what owners call things: "cut penalty", "taxi", "tag"), each hit with the sentence that matched;
     - a topic page: the one-line answer, the key numbers, the rule today, the table or timeline, worked examples, and what to watch out for.
   The words are the classic phone app's rulebook (generated from canon by scripts/build_rulebook_data.py), taken by the build as a pinned derived
   copy (shared/rules_topics.pure.js, UPS2027.rulesData): plain text only, no commissioner notes, no canon section text. This file only draws.
   Pure: no network, no storage, no DOM. */
(function (root, factory) {
  var req = typeof require === "function";
  var api = factory(req ? require("./format.js") : root.UPS2027.format, function () { return (root.UPS2027 && root.UPS2027.rulesData) || null; });
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.UPS2027 = root.UPS2027 || {}; root.UPS2027.rules = api; }
})(typeof self !== "undefined" ? self : this, function (F, dataOf) {
  "use strict";
  var esc = F.esc;
  var MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function norm(s) { return String(s || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9$%]+/g, " ").trim(); }
  function words(q) { return norm(q).split(" ").filter(function (w) { return w.length >= 2 || /\d/.test(w); }); }
  // every line of a topic that search reads, with where it came from
  function linesOf(t) {
    var out = [{ f: "one", s: t.one_liner }];
    (t.today || []).forEach(function (s) { out.push({ f: "today", s: s }); });
    (t.numbers || []).forEach(function (n) { out.push({ f: "num", s: n.label + ": " + n.value }); });
    (t.gotchas || []).forEach(function (s) { out.push({ f: "watch", s: s }); });
    (t.examples || []).forEach(function (e) { out.push({ f: "ex", s: e.title }); (e.lines || []).forEach(function (s) { out.push({ f: "ex", s: s }); }); });
    (t.timeline || []).forEach(function (e) { out.push({ f: "time", s: e.when + ": " + e.what + (e.detail ? ". " + e.detail : "") }); });
    if (t.table) (t.table.rows || []).forEach(function (r) { out.push({ f: "table", s: r.join(" · ") }); });
    return out;
  }
  // topics matching every typed word (in the title or any line), best first: title hits, then how many lines hit; each with its best line
  function search(D, q) {
    var ws = words(q); if (!ws.length) return [];
    var res = [];
    (D.topics || []).forEach(function (t) {
      var all = norm(t.title + " " + linesOf(t).map(function (l) { return l.s; }).join(" "));
      if (!ws.every(function (w) { return all.indexOf(w) >= 0; })) return;
      var title = norm(t.title), tHits = ws.filter(function (w) { return title.indexOf(w) >= 0; }).length;
      var best = null, bestN = 0, hits = 0;
      linesOf(t).forEach(function (l) {
        var n = norm(l.s), k = ws.filter(function (w) { return n.indexOf(w) >= 0; }).length;
        if (k) hits++;
        if (k > bestN) { bestN = k; best = l; }
      });
      res.push({ t: t, score: tHits * 100 + bestN * 10 + hits, line: best ? best.s : t.one_liner });
    });
    res.sort(function (a, b) { return b.score - a.score || a.t.title.localeCompare(b.t.title); });
    return res;
  }
  // the text with the typed words marked (escaped piece by piece, so a mark never lands inside an entity)
  function hl(text, ws) {
    var s = String(text || ""); if (!ws || !ws.length) return esc(s);
    var re = new RegExp("(" + ws.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")", "gi");
    return s.split(re).map(function (part, i) { return i % 2 ? "<mark>" + esc(part) + "</mark>" : esc(part); }).join("");
  }
  function updated(D) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(D.updated || "");
    return m ? "Updated " + MO[+m[2] - 1] + " " + (+m[3]) + ", " + m[1] : "";
  }
  function topicOf(D, key) { return (D.topics || []).filter(function (t) { return t.key === key; })[0] || null; }

  function indexBody(D) {
    var h = "";
    if ((D.quick || []).length) h += '<div class="lps">Common questions</div><div class="card rows rbq">' + D.quick.map(function (q) {
      return '<button class="rbrow" data-act="rbtopic" data-v="' + esc(q.topic) + '"><span>' + esc(q.q) + '</span><span class="go" aria-hidden="true">›</span></button>';
    }).join("") + "</div>";
    (D.groups || []).forEach(function (g) {
      var ts = (D.topics || []).filter(function (t) { return t.group === g.key; }); if (!ts.length) return;
      h += '<div class="lps">' + esc(g.title) + '</div><div class="card rows">' + ts.map(function (t) {
        return '<button class="rbrow" data-act="rbtopic" data-v="' + esc(t.key) + '"><span><b>' + esc(t.title) + '</b><span class="mu sm rbone">' + esc(t.one_liner) + '</span></span><span class="go" aria-hidden="true">›</span></button>';
      }).join("") + "</div>";
    });
    return h;
  }
  function resultsBody(D, q) {
    var ws = words(q), res = search(D, q);
    if (!res.length) return '<div class="mu ctr sm">Nothing in the rules matches “' + esc(q) + "”. Try a shorter word, like “cut” or “taxi”.</div>";
    return '<div class="mu sm fdnote">' + res.length + (res.length === 1 ? " topic" : " topics") + '</div><div class="card rows">' + res.map(function (r) {
      return '<button class="rbrow" data-act="rbtopic" data-v="' + esc(r.t.key) + '"><span><b>' + hl(r.t.title, ws) + '</b><span class="mu sm rbone">' + hl(r.line, ws) + '</span></span><span class="go" aria-hidden="true">›</span></button>';
    }).join("") + "</div>";
  }
  function topicBody(D, t, q) {
    var ws = words(q), h = '<button class="link rbback" data-act="rbtopic" data-v="">‹ ' + (q ? "Results" : "All rules") + "</button>";
    h += '<div class="card rbt"><h2>' + esc(t.title) + '</h2><p class="rblead">' + hl(t.one_liner, ws) + "</p>";
    if ((t.numbers || []).length) h += '<div class="rbnums">' + t.numbers.map(function (n) { return '<span class="rbnum"><b>' + esc(n.value) + "</b> " + esc(n.label) + "</span>"; }).join("") + "</div>";
    if ((t.today || []).length) h += '<div class="lps">The rule</div><ul class="rbl">' + t.today.map(function (s) { return "<li>" + hl(s, ws) + "</li>"; }).join("") + "</ul>";
    if (t.table && (t.table.rows || []).length) h += '<div class="lps">' + esc(t.table.caption || "At a glance") + '</div><div class="rbtw"><table class="rbtab"><thead><tr>' + (t.table.head || []).map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + t.table.rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + hl(c, ws) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
    if ((t.timeline || []).length) h += '<div class="lps">When</div>' + t.timeline.map(function (e) {
      return '<div class="calr"><span class="cald">' + esc(e.when) + '</span><span class="call"><b>' + hl(e.what, ws) + "</b>" + (e.detail ? '<span class="mu sm rbone">' + hl(e.detail, ws) + "</span>" : "") + "</span></div>";
    }).join("");
    if ((t.examples || []).length) h += '<div class="lps">Examples</div>' + t.examples.map(function (e) {
      return '<div class="rbex"><b>' + hl(e.title, ws) + '</b><ul class="rbl">' + (e.lines || []).map(function (s) { return "<li>" + hl(s, ws) + "</li>"; }).join("") + "</ul></div>";
    }).join("");
    if ((t.gotchas || []).length) h += '<div class="lps">Watch out</div><ul class="rbl">' + t.gotchas.map(function (s) { return "<li>" + hl(s, ws) + "</li>"; }).join("") + "</ul>";
    return h + "</div>";
  }
  // the screen: `seg` is the Players | Rules switch; `h` the app's heading and scroller
  function screen(S, h, seg) {
    var D = dataOf(), f = S.fd, q = String(f.rq || "").trim();
    var ctl = seg + '<div class="fdtop"><input id="fdrq" type="search" placeholder="Search the rules" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(f.rq || "") +
      '" aria-label="Search the rules"><button class="btn" data-act="fdclose">Done</button></div>';
    if (!D || !(D.topics || []).length) return h.scroller(h.header("Rules", "", false), ctl + '<div class="mu ctr sm">The rulebook isn’t available in this build.</div>');
    var t = f.topic ? topicOf(D, f.topic) : null;
    var body = t ? topicBody(D, t, q) : q ? resultsBody(D, q) : indexBody(D);
    return h.scroller(h.header("Rules", "", false), ctl + body + '<div class="mu ctr sm rbfoot">' + esc(updated(D)) + "</div>");
  }
  return { screen: screen, search: search, words: words, hl: hl, topicOf: topicOf };
});
