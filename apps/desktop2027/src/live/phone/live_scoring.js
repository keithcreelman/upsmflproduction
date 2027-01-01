// COPY, do not edit: the released phone app's live_scoring.js at 6180ab9d, without its comments. Made by tests/live_phone_copy.check.mjs --write.
// source sha256 502401d658f97498b0660d7a19a79d9d14f04a7869cef7e417e31fd351dcc7e2
/* eslint-disable */
export default function install(self) {
const window = self, globalThis = self, module = undefined, require = undefined, UPS2027 = (self.UPS2027 = self.UPS2027 || {});
(function (root) {
  "use strict";
  function asArray(v) { return Array.isArray(v) ? v : (v ? [v] : []); }
  function pad4(v) {
    var d = String(v == null ? "" : v).replace(/\D/g, "");
    return d ? ("0000" + d).slice(-4) : "";
  }
  function num(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }
  function injuryFactor(status) {
    var st = injuryToken(status);
    if (!st) return 1;
    if (st.indexOf("OUT") >= 0 ||
        st.indexOf("IR") >= 0 ||
        st.indexOf("PUP") >= 0 ||
        st.indexOf("NFI") >= 0 ||
        st.indexOf("SUSP") >= 0 ||
        st.indexOf("RETIRED") >= 0 ||
        st === "NA") return 0;
    if (st.indexOf("DOUB") >= 0) return 0.40;
    if (st.indexOf("QUES") >= 0) return 0.75;
    return 1;
  }
  function injuryShort(status) {
    var st = injuryToken(status);
    if (!st) return "";
    if (st.indexOf("DOUB") >= 0) return "D";
    if (st.indexOf("QUES") >= 0) return "Q";
    if (st.indexOf("RETIRED") >= 0) return "RET";
    if (st.indexOf("IR") >= 0) return "IR";
    if (st.indexOf("PUP") >= 0) return "PUP";
    if (st.indexOf("SUSP") >= 0) return "SUS";
    if (st.indexOf("OUT") >= 0) return "OUT";
    return st.slice(0, 3);
  }
  function injuryToken(raw) {
    var st = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
    st = st.replace(/^[\s:;,.\-–—|"'`()\[\]]+|[\s:;,.\-–—|"'`()\[\]]+$/g, "");
    return st.toUpperCase();
  }
  function injuryDetail(raw) {
    var d = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
    return d.replace(/^[\s:;,.\-–—|"'`()\[\]]+|[\s:;,.\-–—|"'`()\[\]]+$/g, "");
  }
  function injuryLabel(status, description) {
    var st = injuryToken(status);
    if (!st) return "";
    var d = injuryDetail(description);
    return d ? st + ": " + d : st;
  }
  function parseInjuriesMeta(payload) {
    var node = payload && payload.injuries;
    var week = parseInt(node && node.week, 10), ts = parseInt(node && node.timestamp, 10);
    return { ok: !!node, week: week > 0 ? week : 0, timestamp: ts > 0 ? ts : 0 };
  }
  function parseInjuries(payload) {
    var map = {}, inj = payload && payload.injuries && payload.injuries.injury;
    asArray(inj).forEach(function (i) {
      if (!i || i.id == null) return;
      var tok = injuryToken(i.status);
      if (tok) map[String(i.id)] = tok;
    });
    return map;
  }
  function parseInjuryDetails(payload) {
    var map = {}, inj = payload && payload.injuries && payload.injuries.injury;
    asArray(inj).forEach(function (i) {
      if (!i || i.id == null || !injuryToken(i.status)) return;
      var d = injuryDetail(i.details);
      if (d) map[String(i.id)] = d;
    });
    return map;
  }
  function createInjuryStore() {
    var buckets = {};
    function key(season, week) {
      return String(parseInt(season, 10) || 0) + ":" + String(parseInt(week, 10) || 0);
    }
    var api = {
      put: function (payload, ctx) {
        var meta = parseInjuriesMeta(payload);
        if (!meta.ok) return { accepted: false, reason: "unreadable" };
        var season = ctx && ctx.season;
        if (!(parseInt(season, 10) > 0)) return { accepted: false, reason: "season_unknown" };
        if (!meta.week) return { accepted: false, reason: "week_unknown" };
        var k = key(season, meta.week), prev = buckets[k];
        if (prev && meta.timestamp && prev.ts && meta.timestamp < prev.ts) return { accepted: false, reason: "stale", week: meta.week };
        buckets[k] = { ts: meta.timestamp, byPid: parseInjuries(payload), detail: parseInjuryDetails(payload) };
        return { accepted: true, reason: "", week: meta.week };
      },
      known: function (season, week) { return !!buckets[key(season, week)]; },
      status: function (season, week, pid) {
        var b = buckets[key(season, week)];
        return (b && b.byPid[String(pid)]) || "";
      },
      detail: function (season, week, pid) {
        var b = buckets[key(season, week)];
        return (b && b.detail[String(pid)]) || "";
      },
      label: function (season, week, pid) { return injuryLabel(api.status(season, week, pid), api.detail(season, week, pid)); }
    };
    return api;
  }
  function overrideApplies(o, ctx) {
    if (!o || !injuryToken(o.status)) return false;
    var os = parseInt(o.season, 10), ow = parseInt(o.week, 10);
    var cs = parseInt(ctx && ctx.season, 10), cw = parseInt(ctx && ctx.week, 10);
    return os > 0 && ow > 0 && cs > 0 && cw > 0 && os === cs && ow === cw;
  }
  function withInjuryOverride(overrides, pid, mflStatus, ctx) {
    var o = overrides && overrides[String(pid)];
    return overrideApplies(o, ctx) ? injuryToken(o.status) : injuryToken(mflStatus);
  }
  function injuryStatusFor(opts, pid) {
    var o = opts || {};
    var mfl = o.store ? o.store.status(o.season, o.week, pid) : "";
    return withInjuryOverride(o.overrides, pid, mfl, { season: o.season, week: o.week });
  }
  function injuryLabelFor(opts, pid) {
    var o = opts || {};
    var st = injuryStatusFor(o, pid);
    var mfl = o.store ? o.store.status(o.season, o.week, pid) : "";
    return injuryLabel(st, (o.store && st === mfl) ? o.store.detail(o.season, o.week, pid) : "");
  }
  function countLiveFranchises(live) {
    var ls = live && live.liveScoring;
    if (!ls) return 0;
    var n = asArray(ls.franchise).filter(function (f) { return f && f.id; }).length;
    if (n) return n;
    asArray(ls.matchup).forEach(function (m) {
      n += asArray(m.franchise).filter(function (f) { return f && f.id; }).length;
    });
    return n;
  }
  function pickSource(live, weekly) {
    var hasMatchup = !!(weekly && weekly.weeklyResults && asArray(weekly.weeklyResults.matchup).length);
    var scored = hasMatchup && asArray(weekly.weeklyResults.matchup).some(function (m) {
      return asArray(m.franchise).some(function (f) { return Math.abs(num(f && f.score)) > 0.001; });
    });
    if (scored) return "weekly";
    return countLiveFranchises(live) ? "live" : (hasMatchup ? "weekly" : "live");
  }
  function franchiseRaw(source, live, weekly, fid) {
    fid = pad4(fid);
    if (!fid) return null;
    if (source === "weekly") {
      var wr = weekly && weekly.weeklyResults;
      if (!wr) return null;
      var found = null;
      asArray(wr.matchup).forEach(function (m) {
        asArray(m.franchise).forEach(function (f) { if (pad4(f.id) === fid && !found) found = f; });
      });
      if (!found) found = asArray(wr.franchise).filter(function (f) { return pad4(f.id) === fid; })[0] || null;
      return found;
    }
    var ls = live && live.liveScoring;
    if (!ls) return null;
    var direct = asArray(ls.franchise).filter(function (f) { return pad4(f.id) === fid; })[0];
    if (direct) return direct;
    var f2 = null;
    asArray(ls.matchup).forEach(function (m) {
      asArray(m.franchise).forEach(function (f) { if (pad4(f.id) === fid) f2 = f; });
    });
    return f2;
  }
  function starterRows(raw) {
    return asArray((raw && raw.players && raw.players.player) || (raw && raw.player) || []);
  }
  function computeTeam(fid, name, opts) {
    fid = pad4(fid);
    var raw = franchiseRaw(opts.source, opts.live, opts.weekly, fid);
    if (!raw) {
      return { fid: fid, name: name, live: 0, projFinal: 0, origProj: 0, remaining: 0,
               secRem: 0, slots: 0, starters: [], bench: [], hasData: false };
    }
    var isLive = opts.source === "live";
    var teamScore = num(raw.score), remaining = 0, secRem = 0, origTot = 0, starters = [], bench = [];
    starterRows(raw).forEach(function (p) {
      var isStarter = String(p.status) === "starter";
      var pid = String(p.id), pts = num(p.score);
      var gsr = isLive ? (parseInt(p.gameSecondsRemaining, 10) || 0) : 0;
      var status = isLive ? (opts.injuryOf ? opts.injuryOf(pid) : "") : "";
      var origProj = opts.projOf ? (opts.projOf(pid) || 0) : 0;
      var factor = injuryFactor(status);
      var rem = (!isLive || factor === 0) ? 0 : origProj * factor * (gsr / 3600);
      var meta = (opts.metaOf && opts.metaOf(pid)) || {};
      var row = {
        pid: pid, name: meta.name || pid, pos: meta.pos || "", nfl: meta.nfl || "",
        live: pts, gsr: gsr, status: status, origProj: origProj, projFinal: pts + rem,
        playing: isLive && gsr > 0 && gsr < 3600,
        done: !isLive || gsr <= 0,
        yet: isLive && gsr >= 3600
      };
      if (isStarter) {
        remaining += rem; secRem += gsr; origTot += origProj;
        starters.push(row);
      } else {
        bench.push(row);
      }
    });
    starters.sort(function (a, b) { return b.projFinal - a.projFinal; });
    bench.sort(function (a, b) { return b.projFinal - a.projFinal; });
    return { fid: fid, name: name, live: teamScore, remaining: remaining,
             projFinal: teamScore + remaining, origProj: origTot, secRem: secRem,
             slots: starters.length, starters: starters, bench: bench, hasData: true };
  }
  function normCdf(z) {
    var t = 1 / (1 + 0.2316419 * Math.abs(z));
    var d = 0.3989422804 * Math.exp(-z * z / 2);
    var p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  }
  function winProb(a, b, sigmaBase) {
    var diff = a.projFinal - b.projFinal;
    var slots = (a.slots + b.slots) || 1;
    var frac = Math.max(0, Math.min(1, (a.secRem + b.secRem) / (slots * 3600)));
    var sigma = (sigmaBase || 30) * Math.sqrt(frac);
    if (sigma < 0.5) return diff > 0 ? 1 : (diff < 0 ? 0 : 0.5);
    return normCdf(diff / sigma);
  }
  function matchupState(source, me, o) {
    if (source === "weekly") return "final";
    var ss = (me.starters || []).concat(o.starters || []);
    if (!ss.length) return "pre";
    if (!ss.some(function (x) { return x.done || x.playing; })) return "pre";
    return ss.every(function (x) { return x.done; }) ? "final" : "live";
  }
  function outcome(source, me, o) {
    var st = matchupState(source, me, o);
    if (st === "pre") return "";
    if (Math.abs(me.live - o.live) < 0.001) return "tied";
    var ahead = me.live > o.live;
    if (st === "final") return ahead ? "won" : "lost";
    return ahead ? "winning" : "losing";
  }
  function h2hRecord(source, me, opps) {
    var w = 0, l = 0, t = 0;
    (opps || []).forEach(function (o) {
      var r = outcome(source, me, o);
      if (!r) return;
      if (r === "tied") t += 1;
      else if (r === "won" || r === "winning") w += 1;
      else l += 1;
    });
    var str = w + "-" + l + (t ? "-" + t : "");
    return { w: w, l: l, t: t, str: str };
  }
  function projectionNote(p, subtotal, fmt) {
    var f = fmt || function (n) { return (Math.round((Number(n) || 0) * 10) / 10).toFixed(1); };
    var op = (p && p.origProj) || 0;
    var rem = Math.max(0, ((p && p.projFinal) || 0) - ((p && p.live) || 0));
    if (p && p.done) {
      if (!(op > 0)) return null;
      var diff = subtotal - op, above = diff >= 0;
      return { kind: "final", good: above,
               text: "vs proj " + f(op) + " · " + (above ? "+" : "") + f(diff) + " " +
                     (above ? "above" : "below") + " expectation" };
    }
    if (p && p.playing) {
      var nowProj = subtotal + rem, moved = nowProj - op, up = moved >= 0;
      return { kind: "live", good: up,
               text: "projected " + f(nowProj) + " · started at " + f(op) + " · " +
                     (up ? "+" : "") + f(moved) + " with " + Math.ceil(((p && p.gsr) || 0) / 60) + "' left" };
    }
    if (!(op > 0)) return null;
    return { kind: "pre", good: true, text: "projected " + f(op) + " · has not played yet" };
  }
  function posGroup(pos) {
    var p = String(pos == null ? "" : pos).trim().toUpperCase();
    if (p === "QB") return "QB";
    if (p === "RB" || p === "FB" || p === "HB") return "RB";
    if (p === "WR") return "WR";
    if (p === "TE") return "TE";
    if (p === "PK" || p === "K") return "PK";
    if (p === "PN" || p === "P") return "PN";
    if (p === "DT" || p === "DE" || p === "NT" || p === "DL") return "DL";
    if (p === "LB" || p === "OLB" || p === "ILB" || p === "MLB") return "LB";
    if (p === "CB" || p === "S" || p === "FS" || p === "SS" || p === "DB") return "DB";
    return "OTH";
  }
  var POS_ORDER = ["QB", "RB", "WR", "TE", "PK", "PN", "DL", "LB", "DB", "OTH"];
  var POS_LABEL = { PK: "K", PN: "P", OTH: "Other" };
  function groupStarters(starters) {
    var by = {};
    (starters || []).forEach(function (p) {
      var g = posGroup(p && p.pos);
      (by[g] = by[g] || []).push(p);
    });
    return POS_ORDER.filter(function (g) { return by[g]; }).map(function (g) {
      var live = 0;
      by[g].forEach(function (p) { live += num(p && p.live); });
      return { group: g, label: POS_LABEL[g] || g, rows: by[g], live: live };
    });
  }
  function parseKickoffs(json) {
    var out = {};
    try {
      asArray(json && json.nflSchedule && json.nflSchedule.matchup).forEach(function (m) {
        var k = parseInt(m && m.kickoff, 10);
        if (!(k > 0)) return;
        asArray(m.team).forEach(function (t) { if (t && t.id) out[String(t.id).toUpperCase()] = k; });
      });
    } catch (e) {}
    return out;
  }
  function parseByeTeams(json, week) {
    var out = {}, w = parseInt(week, 10) || 0;
    try {
      asArray(json && json.nflByeWeeks && json.nflByeWeeks.team).forEach(function (t) {
        var id = t && String(t.id || "").toUpperCase(), bw = parseInt(t && t.bye_week, 10) || 0;
        if (id && bw > 0 && (!w || bw === w)) out[id] = bw;
      });
    } catch (e) {}
    return out;
  }
  function kickoffLabel(unix) {
    if (!(unix > 0)) return "";
    try {
      return new Date(unix * 1000).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
    } catch (e) { return ""; }
  }
  function resolveViewFid(candidates, franchises) {
    var all = franchises || [];
    for (var i = 0; i < (candidates || []).length; i++) {
      var f = pad4(candidates[i]);
      if (f && all.some(function (x) { return pad4(x.id) === f; })) return f;
    }
    return all.length ? pad4(all[0].id) : "";
  }
  root.UPSLive = {
    asArray: asArray, pad4: pad4,
    injuryFactor: injuryFactor, injuryShort: injuryShort, parseInjuries: parseInjuries,
    injuryToken: injuryToken, injuryDetail: injuryDetail, injuryLabel: injuryLabel,
    parseInjuriesMeta: parseInjuriesMeta, parseInjuryDetails: parseInjuryDetails,
    createInjuryStore: createInjuryStore, overrideApplies: overrideApplies,
    injuryStatusFor: injuryStatusFor, injuryLabelFor: injuryLabelFor,
    withInjuryOverride: withInjuryOverride,
    countLiveFranchises: countLiveFranchises, pickSource: pickSource,
    franchiseRaw: franchiseRaw, starterRows: starterRows,
    computeTeam: computeTeam,
    normCdf: normCdf, winProb: winProb,
    matchupState: matchupState, outcome: outcome, h2hRecord: h2hRecord,
    projectionNote: projectionNote, resolveViewFid: resolveViewFid,
    posGroup: posGroup, groupStarters: groupStarters, POS_ORDER: POS_ORDER,
    parseKickoffs: parseKickoffs, kickoffLabel: kickoffLabel, parseByeTeams: parseByeTeams
  };
})(typeof window !== "undefined" ? window : this);
}
