/* site/m/offseason_requests.js
 *
 * An owner's offseason contract requests (worker/src/offseason_requests.js). Shown on My Team → Contracts, and only when the
 * worker says there is something to show. With every type switched off, or an older worker, it draws nothing.
 *
 * DRAFT COPY: every sentence an owner reads here waits for the league's approval.
 *
 * This page decides nothing. The worker works out the team from the MFL sign-in, sets the season and the time, and says
 * whether a request was saved. "Saved" and "Submitted" are shown only from the worker's answer, and never as accepted.
 *
 * One submission ID per filled-in form: a double tap or a retry sends the same ID, so the worker keeps one request. The ID
 * is dropped once the worker has answered for it, or when the form's contents change.
 *
 * The worker judges every opening and closing. The page follows the worker's clock only to keep what it SAYS true: when a
 * type closes, its form goes away and no advice about messaging the commissioner stays up, even if the page can't reload.
 *
 * mount(el, { workerBase, leagueId, token(), players: [{ id, name, position }], fetch?, newId? }) → { load }
 */
(function () {
  "use strict";

  var KINDS = [
    { kind: "tag", type: "tag", label: "Tag a player" },
    { kind: "untag", type: "tag", label: "Remove a tag" },
    { kind: "extension", type: "extension", label: "Extend a player" },
    { kind: "restructure", type: "restructure", label: "Restructure a contract" },
    { kind: "rookie_option", type: "rookie_option", label: "Use a rookie option" }
  ];
  var SHORT = { tag: "Tag", untag: "Remove tag", extension: "Extension", restructure: "Restructure", rookie_option: "Rookie option" };
  var ASK_COMMISSIONER = "Send it to the commissioner by Discord or text with the player, action and terms.";
  var STYLE = ".osr h4{margin:14px 0 6px;font-size:14px;color:var(--fg)}.osr p{margin:0 0 8px;font-size:13px;line-height:1.45;color:var(--fg-muted);overflow-wrap:anywhere}" +
    ".osr p.when{margin:0 0 4px}.osr p.when b{color:var(--fg)}.osr label{display:block;margin:10px 0 4px;font-size:13px;color:var(--fg)}" +
    ".osr select,.osr input{width:100%;box-sizing:border-box;min-height:44px;padding:8px 10px;font-size:16px;color:var(--fg);background:var(--bg-elev2);border:1px solid var(--line-soft);border-radius:8px}" +
    ".osr button{min-height:44px;padding:10px 14px;font-size:15px;font-weight:700;border-radius:8px;border:1px solid var(--line-soft);background:var(--bg-elev2);color:var(--fg);cursor:pointer}" +
    ".osr button.go{width:100%;margin-top:14px;background:var(--accent);border-color:var(--accent);color:#0e1320}.osr button:disabled{opacity:.55;cursor:wait}" +
    ".osr .say{margin-top:12px;padding:10px 12px;border-radius:8px;border-left:4px solid var(--line-soft);background:var(--bg-elev2);font-size:14px;line-height:1.45;color:var(--fg);overflow-wrap:anywhere}" +
    ".osr .say.ok{border-color:var(--teal)}.osr .say.no{border-color:var(--danger)}.osr .say b{display:block}" +
    ".osr .req{padding:12px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}.osr .req b{font-size:15px;color:var(--fg)}.osr .req p{margin:3px 0 0}" +
    ".osr .st{display:inline-block;margin-top:4px;padding:3px 8px;border-radius:6px;border:1px solid var(--line-soft);font-size:12px;font-weight:700;color:var(--fg)}.osr .out .st{color:var(--fg-muted)}" +
    ".osr .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}";

  function s(v) { return v == null ? "" : String(v).trim(); }
  function esc(v) { return s(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function randomId() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    var a = new Uint8Array(16); window.crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
  }
  /** What was asked, in words. Shared with the preview; the commissioner's page has its own list. */
  function asked(r) {
    var t = r.terms || {}, out = [];
    if (t.years) out.push(t.years + (String(t.years) === "1" ? " year" : " years"));
    if (t.year_salaries) out.push("Salaries: " + t.year_salaries);
    if (t.note) out.push("Note: " + t.note);
    return out.join(" · ");
  }

  function mount(el, o) {
    var call = o.fetch || function (u, i) { return window.fetch(u, i); };
    var newId = o.newId || randomId;
    var S = { data: null, form: { kind: "", player: "", name: "", years: "", year_salaries: "", note: "" }, id: "", sig: "", busy: false, say: null, confirm: "", writing: false, unsure: false, loose: [], at: 0 };
    var timer = null;

    function url(path) {
      var tok = s(o.token && o.token());
      return s(o.workerBase).replace(/\/+$/, "") + path + "?L=" + encodeURIComponent(o.leagueId) + (tok ? "&MFL_USER_ID=" + encodeURIComponent(tok) : "");
    }
    // → the worker's own answer, or null when none arrived
    function ask(path, body) {
      var init = { method: body ? "POST" : "GET", mode: "cors", credentials: "omit", cache: "no-store" };
      if (body) { init.headers = { "Content-Type": "application/json" }; init.body = JSON.stringify(body); }
      return Promise.resolve().then(function () { return call(url(path), init); })
        .then(function (r) { return r.json(); }).then(function (j) { return j && typeof j === "object" ? j : null; })
        .catch(function () { return null; });
    }

    // The worker's clock now, as far as this page can tell.
    function clock() { return S.data ? Date.parse(S.data.now_utc) + (Date.now() - S.at) : 0; }
    function types() { return (S.data && S.data.types) || []; }
    function phase(x) { var n = clock(); return n < Date.parse(x.opens_at_utc) ? "not_open_yet" : n <= Date.parse(x.closes_at_utc) ? "open" : "past_closing"; }
    function typeOf(kind) {
      var k = KINDS.filter(function (x) { return x.kind === kind; })[0];
      return (k && types().filter(function (x) { return x.type === k.type; })[0]) || null;
    }
    function shut(x) { return !!x && phase(x) === "past_closing"; }

    /** Reload when the next opening or closing passes. A phone pauses timers in the background, so also on coming back. */
    function arm() {
      if (timer) { clearTimeout(timer); timer = null; }
      var n = clock(), next = [];
      types().forEach(function (x) { next.push(Date.parse(x.opens_at_utc), Date.parse(x.closes_at_utc)); });
      next = next.filter(function (ms) { return ms >= n; }).sort(function (a, b) { return a - b; })[0];
      if (next === undefined) return;
      timer = setTimeout(function () { timer = null; if (el.isConnected) return clock() > next ? load() : arm(); }, Math.min(next - n + 500, 21600000));
    }
    function load() {
      return ask("/api/offseason-requests").then(function (j) {
        // no answer keeps what is on screen; an older worker has no `visible`
        if (j) { S.data = j.visible === true ? j : null; S.at = Date.now(); }
        if (S.data && Array.isArray(S.data.requests)) S.loose = S.loose.filter(function (id) { return !S.data.requests.some(function (r) { return r.submission_id === id; }); });
        arm(); draw();
      });
    }

    function openKinds() {
      var open = {};
      types().forEach(function (x) { if (phase(x) === "open") open[x.type] = true; });
      return KINDS.filter(function (k) { return open[k.type]; });
    }
    function request() {
      var f = S.form, listed = (o.players || []).filter(function (p) { return String(p.id) === f.player; })[0], terms = {};
      if (f.kind === "extension") terms.years = f.years;
      if (f.kind === "restructure") terms.year_salaries = s(f.year_salaries);
      if (s(f.note)) terms.note = s(f.note);
      return { kind: f.kind, player_id: listed ? String(listed.id) : "", player_name: listed ? s(listed.name) : s(f.name), terms: terms };
    }

    /** A form that is changed or closed after an unanswered tap: that tap's request may still be on file. Remembered until the list shows it. */
    function setAside() { if (S.unsure && S.id) S.loose.push(S.id); S.unsure = false; S.id = ""; }
    function submit() {
      if (S.busy) return Promise.resolve();
      var r = request(), sig = JSON.stringify(r);
      if (!S.id || S.sig !== sig) { setAside(); S.id = newId(); S.sig = sig; }
      S.busy = true; S.say = null; draw();
      return ask("/api/offseason-requests/submit", { submission_id: S.id, season: S.data.target_season, kind: r.kind, player_id: r.player_id, player_name: r.player_name, terms: r.terms })
        .then(function (j) {
          S.busy = false;
          if (j && j.ok === true && j.saved === true && j.status === "submitted") {
            S.say = { ok: true, title: "Submitted. Not accepted.", text: s(j.message).replace(/^Submitted\. Not accepted\.\s*/, "") };
            S.id = ""; S.writing = false; S.form = { kind: "", player: "", name: "", years: "", year_salaries: "", note: "" };
            return load();
          }
          // `while`: advice that holds only while this kind of request is open. closing() takes it down.
          if (!j) { S.unsure = true; S.say = { "while": r.kind, title: "We don't know if this was saved.", text: "No answer came back. Tap Submit again: it won't count twice. If it keeps failing: " + ASK_COMMISSIONER }; }
          else {
            var was = S.unsure;                                       // an earlier tap of this form is still unanswered
            if (j.code === "not_saved" || j.code === "not_confirmed") S.unsure = true;   // it may still have landed; the same ID finds out
            if (j.code === "submission_id_used" || j.code === "already_withdrawn") S.id = "";
            S.say = { "while": r.kind, title: j.code === "not_confirmed" ? "We don't know if this was saved." : j.earlier_unknown && (was || /^(past_closing|type_off|moved)$/.test(j.code)) ? "This tap wasn't saved." : "Not saved.", text: s(j.message) || "Something went wrong. Tap Submit again.", link: j.moved_to };
            if (j.code === "past_closing" && !j.earlier_unknown) { S.id = ""; S.unsure = false; S.writing = false; S.say["while"] = ""; return load(); }
          }
          draw();
        });
    }
    function withdraw(receipt) {
      if (S.busy) return Promise.resolve();
      S.busy = true; S.say = null; draw();
      return ask("/api/offseason-requests/withdraw", { receipt: receipt }).then(function (j) {
        S.busy = false; S.confirm = "";
        S.say = j && j.ok === true && j.status === "withdrawn" ? { ok: true, title: "Withdrawn.", text: s(j.message), link: j.moved_to }
          : { title: !j || j.code === "not_confirmed" ? "We don't know if this was withdrawn." : "Not withdrawn.", text: j ? s(j.message) : "No answer came back. Check the list below, then try again." };
        return load();
      });
    }

    /** Before every draw: once the kind being asked for has closed, nothing on screen may still say it can be sent. */
    function closing() {
      if (S.busy) return;
      var x = S.writing ? typeOf(S.form.kind) : null, told = S.say && S.say["while"] ? typeOf(S.say["while"]) : null;
      if (S.say && S.say["while"] && !(told && phase(told) === "open")) S.say = null;
      if (!shut(x)) return;
      if (S.unsure && S.id && S.sig === JSON.stringify(request())) {
        S.say = { title: "We don't know if this was saved.", text: x.label + " requests closed " + x.closes_at_et + ". Tap Check again to see if yours arrived in time." };
      } else {
        setAside(); S.writing = false;
        S.say = S.loose.length ? { title: "This form is closed.", text: x.label + " requests closed " + x.closes_at_et + "." } : { title: "Not sent.", text: x.label + " requests closed " + x.closes_at_et + ". Nothing was saved." };
      }
    }

    function options(list, value, first) {
      return '<option value="">' + esc(first) + "</option>" + list.map(function (x) {
        return '<option value="' + esc(x[0]) + '"' + (x[0] === value ? " selected" : "") + ">" + esc(x[1]) + "</option>";
      }).join("");
    }
    function formHtml(kinds) {
      var f = S.form;
      var players = (o.players || []).map(function (p) { return [String(p.id), s(p.name) + (p.position ? " (" + s(p.position) + ")" : "")]; });
      players.push(["other", players.length ? "Not in this list" : "Type the player's name"]);
      return "<h4>New request</h4>" +
        '<label for="osr-kind">What do you want to do?</label><select id="osr-kind" data-f="kind">' + options(kinds.map(function (k) { return [k.kind, k.label]; }), f.kind, "Choose") + "</select>" +
        '<label for="osr-player">Player</label><select id="osr-player" data-f="player">' + options(players, f.player, "Choose") + "</select>" +
        (f.player === "other" ? '<label for="osr-name">Player\'s name</label><input id="osr-name" data-f="name" maxlength="80" autocomplete="off" value="' + esc(f.name) + '">' : "") +
        (f.kind === "extension" ? '<label for="osr-years">Years to add</label><select id="osr-years" data-f="years">' + options([["1", "1 year"], ["2", "2 years"]], f.years, "Choose") + "</select>" : "") +
        (f.kind === "restructure" ? '<label for="osr-sal">New salary for each year left</label><input id="osr-sal" data-f="year_salaries" maxlength="200" autocomplete="off" placeholder="Example: $20K, $40K" value="' + esc(f.year_salaries) + '">' : "") +
        '<label for="osr-note">Anything else (optional)</label><input id="osr-note" data-f="note" maxlength="500" autocomplete="off" value="' + esc(f.note) + '">' +
        '<button type="button" class="go" data-a="submit"' + (S.busy ? " disabled" : "") + ">" + (S.busy ? "Sending…" : "Submit request") + "</button>";
    }
    function requestHtml(r) {
      var gone = r.status === "withdrawn", what = asked(r);
      return '<div class="req' + (gone ? " out" : "") + '"><b>' + esc(SHORT[r.kind] || r.kind) + " · " + esc(r.player_name || "Player " + r.player_id) + "</b><br>" +
        '<span class="st">' + (gone ? "Withdrawn" : "Submitted. Not accepted.") + "</span>" +
        (what ? "<p>" + esc(what) + "</p>" : "") +
        "<p>Received " + esc(r.submitted_at_et) + (gone ? "<br>Withdrawn " + esc(r.withdrawn_at_et) : "") + "<br>Receipt " + esc(r.receipt) + "</p>" +
        (gone || r.roster_check === "on_roster" ? "" : "<p>" + (r.roster_check === "not_on_roster" ? "MFL didn't show this player on your team. The commissioner will need to look." : "We couldn't check your roster on MFL. The commissioner will check it.") + "</p>") +
        (gone ? "" : S.confirm === r.receipt
          ? '<p>Withdraw this request? If you ask again, it gets a new time.</p><div class="row"><button type="button" data-a="withdraw" data-r="' + esc(r.receipt) + '"' + (S.busy ? " disabled" : "") + '>Yes, withdraw</button><button type="button" data-a="keep">Keep it</button></div>'
          : '<div class="row"><button type="button" data-a="confirm" data-r="' + esc(r.receipt) + '">Withdraw</button></div>') + "</div>";
    }
    function linkHtml(to) {
      return /^https:\/\//.test(s(to)) ? '<a href="' + esc(to) + '">Open the new page</a>' : esc(to);
    }

    function draw() {
      var d = S.data;
      if (!d) { el.innerHTML = ""; return; }
      closing();
      var focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : "";
      var html = "<style>" + STYLE + '</style><section class="ups-m-card osr" aria-label="Contract requests">' +
        '<div class="ups-m-card-title">' + esc(d.target_season || "") + " contract requests</div>";
      if (d.ok !== true) html += "<p>" + esc(d.message) + "</p>" + (d.while_open && clock() <= Date.parse(d.while_open_until_utc) ? "<p>" + esc(d.while_open) + "</p>" : "");
      else {
        var kinds = openKinds(), checking = S.writing && shut(typeOf(S.form.kind));
        if (d.moved_to) html += "<p>Requests have moved. " + linkHtml(d.moved_to) + "</p>";
        else if (types().length && types().every(shut)) html += "<p>These requests have closed. One you submitted isn't accepted, and no contract changes, until the commissioner decides. You can still withdraw it.</p>";
        else html += "<p>Send the commissioner a contract request. We save what you asked and when. It isn't accepted, and no contract changes, until the commissioner decides.</p>";
        types().forEach(function (x) {
          var p = phase(x);
          html += '<p class="when">' + esc(x.label) + ": " + (p === "not_open_yet" ? "opens " + esc(x.opens_at_et) + ", closes " + esc(x.closes_at_et) : p === "open" ? "<b>closes " + esc(x.closes_at_et) + "</b>" : "closed " + esc(x.closes_at_et)) + "</p>";
        });
        if (checking) html += '<button type="button" class="go" data-a="submit"' + (S.busy ? " disabled" : "") + ">" + (S.busy ? "Checking…" : "Check again") + "</button>";
        else if (kinds.length) html += S.writing ? formHtml(kinds) : '<button type="button" class="go" data-a="new">New request</button>';
        if (S.say) html += '<div class="say ' + (S.say.ok ? "ok" : "no") + '" role="status"><b>' + esc(S.say.title) + "</b>" + esc(S.say.text) + (/^https:/.test(s(S.say.link)) ? " " + linkHtml(S.say.link) : "") + "</div>";
        if (S.loose.length) html += '<div class="say no" role="status"><b>We don\'t know if an earlier tap arrived.</b>If it did, it will be in your list below.</div>';
        html += "<h4>Your requests</h4>" + (Array.isArray(d.requests)
          ? (d.requests.length ? d.requests.map(requestHtml).join("") : "<p>None yet.</p>")
          : "<p>" + esc(d.requests_error) + "</p>");
      }
      el.innerHTML = html + "</section>";
      if (focus && document.getElementById(focus)) document.getElementById(focus).focus();
    }

    // one listener each on the container, so a redraw never leaves a dead button
    el.addEventListener("input", function (e) { var f = e.target.getAttribute("data-f"); if (f) S.form[f] = e.target.value; });
    el.addEventListener("change", function (e) { var f = e.target.getAttribute("data-f"); if (f) { S.form[f] = e.target.value; if (f === "kind" || f === "player") draw(); } });
    el.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-a]") : null, a = b && b.getAttribute("data-a");
      if (a === "new") { S.writing = true; S.say = null; draw(); }
      if (a === "submit") submit();
      if (a === "confirm") { S.confirm = b.getAttribute("data-r"); draw(); }
      if (a === "keep") { S.confirm = ""; draw(); }
      if (a === "withdraw") withdraw(b.getAttribute("data-r"));
    });
    document.addEventListener("visibilitychange", function back() {
      if (!el.isConnected) return document.removeEventListener("visibilitychange", back);
      if (document.visibilityState === "visible" && types().some(function (x) { return phase(x) !== x.state; })) load();
    });
    return { load: load };
  }

  window.UPS_OFFSEASON_REQUESTS = { mount: mount };
})();
