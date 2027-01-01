/* Classic (non-module) script, loaded first and blocking, so the saved theme is applied before the first paint (no flash).
   It reads one localStorage key and sets classes on <html>. It makes no request. The same rules live in core/prefs.js (applyPrefs). */
(function () {
  var root = document.documentElement;
  try {
    var raw = window.localStorage.getItem('ups2.f0.prefs');
    var p = raw ? JSON.parse(raw) : {};
    if (['dark', 'light', 'hc'].indexOf(p.theme) >= 0) root.classList.add('ups-theme-' + p.theme);
    root.dataset.upsPos = p.pos === 'plain' ? 'plain' : 'vibrant';
    if (p.density === 'compact') root.dataset.upsDensity = 'compact';
    if (p.motion === 'reduced') root.dataset.upsMotion = 'reduced';
    if (p.text === 'larger') root.dataset.upsText = 'larger';
  } catch (e) { root.dataset.upsPos = 'vibrant'; }
})();
