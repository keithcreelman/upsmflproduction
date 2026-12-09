/* PREVIEW GUARD (review copies only; never part of a release build). Loaded before every other script on the page.
   Refuses every request that is not a GET or HEAD, whatever way the page makes it: fetch, XMLHttpRequest, sendBeacon. A refusal is counted in
   window.__pvBlocked (a review can read it). Together with preview_fixture.js, which answers every cross-origin address itself from recorded data,
   nothing a person taps on the review page can reach MFL or the UPS worker. */
(function () {
  "use strict";
  var blocked = window.__pvBlocked = [];
  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  function method(a, o) { return String((o && o.method) || (a && typeof a === "object" && a.method) || "GET").toUpperCase(); }
  function note(kind, m, u) { blocked.push(kind + " " + m + " " + String(u && u.url ? u.url : u).slice(0, 120)); }
  window.fetch = function (url, o) {
    var m = method(url, o);
    if (m !== "GET" && m !== "HEAD") { note("fetch", m, url); return Promise.reject(new TypeError("Preview: nothing can be sent")); }
    return realFetch ? realFetch(url, o) : Promise.reject(new TypeError("Preview: no network"));
  };
  if (window.XMLHttpRequest) {
    var open = window.XMLHttpRequest.prototype.open;
    window.XMLHttpRequest.prototype.open = function (m, u) {
      var mm = String(m || "GET").toUpperCase();
      if (mm !== "GET" && mm !== "HEAD") { note("xhr", mm, u); throw new Error("Preview: nothing can be sent"); }
      return open.apply(this, arguments);
    };
  }
  if (navigator && "sendBeacon" in navigator) navigator.sendBeacon = function (u) { note("beacon", "POST", u); return false; };
})();
