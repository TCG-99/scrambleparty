/* Stops phones from zooming into the page by accident (iOS Safari ignores user-scalable=no): pinch, double-tap, and tries to undo a zoom that already happened. */
(function () {
  'use strict';
  function stop(e) { e.preventDefault(); }
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) { document.addEventListener(n, stop, { passive: false }); });
  document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  var last = 0;
  document.addEventListener('touchend', function (e) {                         // double-tap zoom: swallow the second tap's default, but never on controls
    var now = Date.now(), t = e.target;
    if (now - last < 320 && !(t && t.closest && t.closest('button, input, a, label, canvas, .card, [data-keep]'))) e.preventDefault();
    last = now;
  }, { passive: false });

  // already zoomed in? ask the browser to snap back to 1x (best effort: iOS only honours this sometimes)
  var meta = document.querySelector('meta[name=viewport]'), base = meta && meta.getAttribute('content'), busy = false;
  function reset() {
    if (!meta || busy) return; busy = true;
    meta.setAttribute('content', 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    setTimeout(function () { meta.setAttribute('content', base); busy = false; window.scrollTo(0, 0); }, 120);
  }
  var vv = window.visualViewport;
  if (vv) {
    var check = function () { if (vv.scale > 1.02) reset(); };
    vv.addEventListener('resize', check); vv.addEventListener('scroll', check);
  }
  window.addEventListener('orientationchange', function () { setTimeout(function () { if (vv && vv.scale > 1.02) reset(); }, 300); });
  window.UCH = window.UCH || {}; window.UCH.resetZoom = reset;
})();
