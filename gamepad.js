/* Scramble Party - gamepad input for the host (Gamepad API: PS4 DualShock / DualSense, Xbox, most Bluetooth pads).
 * Pair the pad with the device that runs the host (phone or PC); the browser exposes it after the first button press.
 * Uses the "standard" layout: 0 Cross/A, 1 Circle/B, 2 Square/X, 3 Triangle/Y, 4 L1, 5 R1, 9 Options/Start, 12-15 D-pad, axes 0/1 left stick.
 * poll(dt) returns one entry per connected pad; edge flags (ok, rot, start, nav) are true for one poll only. */
(function () {
  'use strict';
  var UCH = window.UCH = window.UCH || {};
  var DZ = 0.35, REPEAT_FIRST = 0.35, REPEAT = 0.12, state = {};

  function down(g, i) { var b = g.buttons[i]; return !!b && (typeof b === 'object' ? b.pressed : b === 1); }
  function list() { try { return navigator.getGamepads ? Array.prototype.slice.call(navigator.getGamepads()) : []; } catch (e) { return []; } }

  // direction with key-repeat: fires on press, then again while held
  function repeat(st, k, v, dt) {
    var s = st.rep[k] || (st.rep[k] = { v: 0, t: 0 });
    if (v !== s.v) { s.v = v; s.t = REPEAT_FIRST; return v; }
    if (!v) return 0;
    s.t -= dt; if (s.t <= 0) { s.t += REPEAT; return v; }
    return 0;
  }

  function poll(dt) {
    var out = [];
    list().forEach(function (g) {
      if (!g || !g.connected) return;
      var st = state[g.index] || (state[g.index] = { prev: {}, rep: {} });
      var lx = g.axes[0] || 0, ly = g.axes[1] || 0;
      var dx = (down(g, 15) ? 1 : 0) - (down(g, 14) ? 1 : 0), dy = (down(g, 13) ? 1 : 0) - (down(g, 12) ? 1 : 0);
      var sx = dx || (Math.abs(lx) > DZ ? lx : 0), sy = dy || (Math.abs(ly) > DZ ? ly : 0);
      var any = false, edge = function (i) { var d = down(g, i), e = d && !st.prev[i]; st.prev[i] = d; if (e) any = true; return e; };
      var ok = edge(0), back = edge(1), rotA = edge(2), rotB = edge(5), rotC = edge(4), start = edge(9);
      [3, 6, 7, 8, 10, 11, 16].forEach(function (i) { edge(i); });
      var nx = repeat(st, 'x', sx > DZ ? 1 : sx < -DZ ? -1 : 0, dt), ny = repeat(st, 'y', sy > DZ ? 1 : sy < -DZ ? -1 : 0, dt);
      if (nx || ny) any = true;
      out.push({
        index: g.index, id: g.id, sx: sx, sy: sy, ax: sx > DZ ? 1 : sx < -DZ ? -1 : 0,
        jump: down(g, 0) || down(g, 12), give: down(g, 3),
        ok: ok, back: back, rot: rotA || rotB || rotC, start: start, nav: { x: nx, y: ny }, any: any,
        rumble: function (strong, weak, ms) {
          try { var a = g.vibrationActuator; if (a && a.playEffect) a.playEffect('dual-rumble', { startDelay: 0, duration: ms || 120, strongMagnitude: strong, weakMagnitude: weak }); } catch (e) { /* not supported */ }
        }
      });
    });
    return out;
  }
  UCH.pad = { supported: !!navigator.getGamepads, poll: poll };
})();
