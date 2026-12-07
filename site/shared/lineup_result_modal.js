/* lineup_result_modal.js — the big "Lineup submitted" / "Lineup NOT submitted" pop-up (phone app and Game Day).
   Keith 2026-11-13: a lineup result must be impossible to miss, say why it failed, and need an OK.
   - Success (green check) or failure (red cross) with the reason in plain words and, for a failure, what to do.
   - One OK button; it is focused, so Enter or Space closes it. Escape closes it too. A tap on the dimmed background does NOT:
     the owner has to acknowledge it.
   - Phone app: a fixed overlay over the screen. Game Day (opts.anchor): the page lives in an iframe grown to full height, so a fixed
     overlay would sit off-screen; the dialog is placed beside the Submit button and scrolled into view instead.
   Self-contained: its CSS is added once, so no page edits its own stylesheet.
   show({ ok, title, body, reason, hint, anchor, link }) -> { close() }.  onClose runs after OK.
   Keith 2026-12-06 (item 2): a third state, "unsure" (amber ?), for a save that may have reached MFL but couldn't be confirmed. uncertain()
   builds it with the one wording every page uses, and a "Check on MFL" button (link = { href, label }) above OK. */
(function (global) {
  "use strict";
  var STYLE_ID = "ups-lineup-result-style";
  var CSS = [
    ".ups-lrm-back{position:fixed;inset:0;z-index:2147483000;background:rgba(5,9,18,.72);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}",
    ".ups-lrm-back.anchored{position:absolute;left:0;right:0;top:0;bottom:0;align-items:flex-start;z-index:2147483000}",
    ".ups-lrm{box-sizing:border-box;width:min(100%,480px);background:#101a2e;color:#eef3ff;border:2px solid #2f9e6f;border-radius:18px;padding:28px 24px 22px;text-align:center;box-shadow:0 18px 60px rgba(0,0,0,.6);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}",
    ".ups-lrm.err{border-color:#e5484d}",
    ".ups-lrm.anchored{position:absolute;left:50%;transform:translateX(-50%);margin:0}",
    ".ups-lrm-ic{width:76px;height:76px;margin:0 auto 12px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:46px;font-weight:800;line-height:1;background:#1f7a55;color:#fff}",
    ".ups-lrm.err .ups-lrm-ic{background:#c93a3f}",
    ".ups-lrm.unsure{border-color:#e0a63a}",
    ".ups-lrm.unsure .ups-lrm-ic{background:#b7791f}",
    ".ups-lrm.unsure .reason{background:rgba(224,166,58,.12);border-color:rgba(224,166,58,.5);font-weight:500;font-size:15px}",
    ".ups-lrm h2{margin:0 0 8px;font-size:26px;line-height:1.2;font-weight:800;color:#fff}",
    ".ups-lrm p{margin:0 0 10px;font-size:17px;line-height:1.45}",
    ".ups-lrm .reason{margin:6px 0 10px;padding:12px 14px;border-radius:10px;background:rgba(229,72,77,.14);border:1px solid rgba(229,72,77,.5);font-size:16px;font-weight:600;text-align:left;overflow-wrap:anywhere}",
    ".ups-lrm.ok .reason{background:rgba(47,158,111,.14);border-color:rgba(47,158,111,.5)}",
    ".ups-lrm .hint{margin:0 0 14px;font-size:15px;color:#b9c7e4}",
    ".ups-lrm button{display:block;width:100%;min-height:54px;margin-top:8px;border:0;border-radius:12px;background:#2f9e6f;color:#fff;font-size:20px;font-weight:800;cursor:pointer}",
    ".ups-lrm.err button{background:#e5484d}",
    ".ups-lrm a.ups-lrm-go{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;min-height:54px;margin-top:8px;border-radius:12px;background:#e0a63a;color:#1a1204;font-size:20px;font-weight:800;text-decoration:none}",
    ".ups-lrm a.ups-lrm-go:focus-visible{outline:3px solid #fff;outline-offset:2px}",
    ".ups-lrm.unsure button{background:transparent;border:2px solid #4a5a7a;color:#eef3ff;font-size:18px}",
    ".ups-lrm button:focus-visible{outline:3px solid #fff;outline-offset:2px}"
  ].join("\n");

  var open = null;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function close() {
    if (!open) return;
    var o = open; open = null;
    try { document.removeEventListener("keydown", o.onKey, true); } catch (e) {}
    try { if (o.back.parentNode) o.back.parentNode.removeChild(o.back); } catch (e) {}
    if (o.onClose) { try { o.onClose(); } catch (e) {} }
  }

  function show(opts) {
    opts = opts || {};
    close();
    if (!document.getElementById(STYLE_ID)) {
      var st = document.createElement("style"); st.id = STYLE_ID; st.textContent = CSS; (document.head || document.body).appendChild(st);
    }
    var ok = !!opts.ok, unsure = !ok && !!opts.unsure, anchor = opts.anchor || null;
    var link = opts.link && /^https:\/\/[a-z0-9.-]*myfantasyleague\.com\//i.test(String(opts.link.href || "")) ? opts.link : null;
    var back = document.createElement("div");
    back.className = "ups-lrm-back" + (anchor ? " anchored" : "");
    back.innerHTML =
      '<div class="ups-lrm ' + (ok ? "ok" : unsure ? "unsure" : "err") + (anchor ? " anchored" : "") + '" role="alertdialog" aria-modal="true" aria-labelledby="ups-lrm-title" aria-describedby="ups-lrm-body">' +
        '<div class="ups-lrm-ic" aria-hidden="true">' + (ok ? "✓" : unsure ? "?" : "✕") + '</div>' +
        '<h2 id="ups-lrm-title">' + esc(opts.title || (ok ? "Lineup submitted" : "Lineup NOT submitted")) + '</h2>' +
        '<p id="ups-lrm-body">' + esc(opts.body || "") + '</p>' +
        (opts.reason ? '<div class="reason"><span class="sr">' + (ok || unsure ? "" : "Why: ") + '</span>' + esc(opts.reason) + '</div>' : "") +
        (opts.hint ? '<div class="hint">' + esc(opts.hint) + '</div>' : "") +
        (link ? '<a class="ups-lrm-go" href="' + esc(link.href) + '" target="_blank" rel="noopener">' + esc(link.label || "Check on MFL") + '</a>' : "") +
        '<button type="button" class="ups-lrm-ok">OK</button>' +
      '</div>';
    document.body.appendChild(back);
    var dlg = back.querySelector(".ups-lrm");
    if (anchor) {
      var scrollY = global.scrollY || global.pageYOffset || 0;
      var top = anchor.getBoundingClientRect().top + scrollY;
      var above = Math.round(top - dlg.offsetHeight - 12);
      var y = above >= 8 ? above : Math.round(top + (anchor.offsetHeight || 0) + 12);
      dlg.style.top = Math.max(8, y) + "px";
    }
    var okBtn = back.querySelector(".ups-lrm-ok");
    function onKey(e) { if (e.key === "Escape" || e.key === "Esc") { e.preventDefault(); close(); } }
    open = { back: back, onKey: onKey, onClose: opts.onClose };
    okBtn.addEventListener("click", close);
    document.addEventListener("keydown", onKey, true);
    try { okBtn.focus(); } catch (e) {}
    if (anchor) { try { dlg.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { try { dlg.scrollIntoView(); } catch (e2) {} } }
    return { close: close };
  }

  // What the worker / MFL said, in plain words (the raw text is always kept as the reason).
  function explain(raw) {
    var t = String(raw == null ? "" : raw).trim();
    if (/bye week/i.test(t)) return { reason: t, hint: "Bench the player on a bye and submit again." };
    if (/HTTP 401|HTTP 403|not logged|log in|login|unauthor|forbidden|MFL_USER_ID/i.test(t)) return { reason: t, hint: "Sign in to MFL again, then submit." };
    if (/locked|kickoff|already started|substitut/i.test(t)) return { reason: t, hint: "A player whose game has started can't be moved. Change the others and submit again." };
    if (/must start|too many|too few|not enough|exactly|at least|at most|minimum|maximum|invalid lineup/i.test(t)) return { reason: t, hint: "Change your starters to fit that rule, then submit again." };
    return { reason: t || "MFL did not say why.", hint: "Your lineup on MFL is unchanged. Fix the issue and submit again." };
  }

  // Parity item 6 (Keith 2026-12-07, ruling A): the server's sign-in sentences are written for its logs ("MFL_USER_ID cookie
  // required"), so these say it in the owner's words. null = not a sign-in or team problem.
  function signInProblem(status, body, signInHint) {
    var err = String((body && body.error) || ""), code = String((body && (body.code || body.error_code)) || "");
    var later = "Try again in a few minutes.";
    var again = { reason: "Your MFL sign-in expired.", hint: signInHint || "Sign in to MFL again, then submit." };
    var unchecked = { reason: "Couldn't check your sign-in with MFL.", hint: later };
    if (code === "season_unresolved" || err === "season_unresolved") return { reason: "Couldn't read the season from MFL.", hint: later };
    if (code === "not_your_team" || /belongs to franchise|not a member of league/i.test(err)) return { reason: "That sign-in is for another team.", hint: "Sign in with your own team, then submit." };
    if (code === "identity_unavailable" || /could not resolve your franchise/i.test(err)) return unchecked;
    if (code === "unauthenticated" || code === "session_expired" || /MFL_USER_ID cookie required|HTTP 40[13]/i.test(err)) return again;
    return Number(status) === 401 ? unchecked : null;
  }

  // What a failed lineup save was: "notsent" (never reached MFL), "unsure" (nobody can say) or "refused" (keeps the words given).
  function failure(status, body, signInHint) {
    var err = String((body && body.error) || ""), code = String((body && (body.code || body.error_code)) || "");
    if (code === "mfl_rejected") return { kind: "refused" };
    var p = signInProblem(status, body, signInHint);
    if (p) return { kind: "notsent", reason: p.reason, hint: p.hint };
    if (/nothing was (sent|changed)/i.test(err)) return { kind: "notsent", reason: err, hint: "" };
    if (/^(franchiseId|starters\[\]) required$/.test(err)) return { kind: "notsent", reason: "The page sent an incomplete lineup.", hint: "Reload and try again." };
    // a crash or a gateway error may have happened after MFL took the lineup
    if (Number(status) >= 500 && !code) return { kind: "unsure" };
    return { kind: "refused" };
  }

  // The line under "Couldn't read your current lineup": only what an owner can act on.
  function readProblem(body) {
    var p = signInProblem(0, body, "Sign in to MFL again, then tap Try again.");
    return p ? p.reason + " " + p.hint.replace(/, then submit\.$/, ".") : "";
  }

  // A save that may have reached MFL but couldn't be confirmed (no answer, a timeout, MFL erroring part-way). Same words on every page.
  //   o.href      MFL's lineup page (the worker's native_link, or the page's own www48 lineup URL)
  //   o.reason    the short technical detail ("MFL didn't answer"), shown small
  //   o.alerted   the worker DM'd the commissioner
  function uncertain(o) {
    o = o || {};
    return show({ ok: false, unsure: true, title: "Couldn't confirm your lineup",
      body: "It may or may not have saved on MFL. Check on MFL before you try again.",
      reason: o.reason || "", hint: o.alerted ? "The commissioner has been told." : "",
      link: o.href ? { href: o.href, label: "Check on MFL" } : null, anchor: o.anchor, onClose: o.onClose });
  }

  var api = { show: show, close: close, explain: explain, failure: failure, readProblem: readProblem, uncertain: uncertain };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.UPS_LINEUP_RESULT_MODAL = api;
})(typeof window !== "undefined" ? window : this);
