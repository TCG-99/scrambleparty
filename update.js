/* Scramble Party - "new version available" check.
 * Polls version.json (never cached) and compares it with the version this page was loaded with (version.js).
 * UCH.update.available turns true when they differ; UCH.update.onChange(fn) lets the host/controller show a notice. */
(function () {
  'use strict';
  var UCH = window.UCH = window.UCH || {}, listeners = [], INTERVAL = 60000;
  var up = UCH.update = { available: false, latest: null, onChange: function (fn) { listeners.push(fn); }, reload: function () { location.reload(); } };

  function check() {
    if (up.available || !UCH.VERSION) return;
    try {
      fetch('version.json?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !j.version || j.version === UCH.VERSION || up.available) return;
        up.available = true; up.latest = j.version;
        listeners.forEach(function (fn) { try { fn(up); } catch (e) { /* ignore */ } });
      }).catch(function () { /* offline or no version file: stay quiet */ });
    } catch (e) { /* old browser without fetch */ }
  }
  setTimeout(check, 3000);
  setInterval(check, INTERVAL);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
  window.addEventListener('online', check);
  up.check = check;
})();
