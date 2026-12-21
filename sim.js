/* Scramble Party - game simulation (shared by host; also runs headless in Node for tests)
 *
 * Big ideas
 *  - Pieces live on a grid. Slime is a "coating" piece placed ON existing pieces.
 *  - buildLayout() unions every piece that touches a slimed cell into one rigid GROUP.
 *  - A group is driven by at most one motor (moving platform or spinner). Everything glued to the
 *    motor is carried along (translation) and swung around (rotation).  Glued to the ground = locked.
 *  - Moving geometry is collided as oriented boxes (SAT); static geometry stays on the fast AABB path.
 */
(function (root) {
  'use strict';

  var TILE = 32, COLS = 40, ROWS = 22, W = COLS * TILE, H = ROWS * TILE;
  var G = 2200, FALL_G = 1650, RUN = 240, JUMP = 670, MAXFALL = 620, PW = 20, PH = 28, CONV = 110;
  var SLIME_RUN = 0.45, SLIME_JUMP = 0.62, SLIME_PAD = 4, CLIMB = 90;
  // Momentum tuning (px/s^2). "turn" = pushing against your current motion, "drag" = no input.
  var GROUND_ACC = 1500, GROUND_TURN = 3300, GROUND_DRAG = 1700;     // run-up ~0.16s, snappy reversal, short skid when you let go
  var AIR_ACC = 1050, AIR_TURN = 1500, AIR_DRAG = 260;               // you mostly keep your speed in the air
  var ICE_ACC = 450, ICE_TURN = 650, ICE_DRAG = 140;
  var WALL_HUG_JUMP = 0.8, WALL_HUG_KICK = 70, WALL_HUG_LOCK = 0.05;      // wall jump while holding toward the wall = climbing hop
  var CLIMB_UP = 150, CLIMB_DOWN = 230, CLIMB_SLIDE = 70;           // ladders: hold JUMP to climb, let go to slide down slowly
  var PUSH_REACH = 20, PUSH_V = 330, PUSH_POP = 170, PUSH_CD = 0.9, PUSH_STUN = 0.3;   // shove: close range, in front, short cooldown (a miss costs the same)
  var SPIKE_PAD = 5;                                   // spike coat reaches a little past the surface
  var HOLE_R = 160, HOLE_PULL = 300, HOLE_KILL = 18;   // black hole: pull radius, max pull speed, kill radius
  var CANNON_HOLD = 0.55, CANNON_SPEED = 900, DASH_SPEED = 700, DASH_LOCK = 0.17, DASH_CD = 0.4, DASH_BLEED = 550, DASH_BLEED_T = 1.5;   // the dash's speed fades out faster than a cannon's
  var FAN_LEN = 3 * TILE, FAN_ACC = 2800, FAN_VMAX = 360;                 // fan: wind reach, push strength, speed it stops adding at
  var PORTAL_T = 6.0, PORTAL_WARN = 0.8, PORTAL_CD = 0.45, PORTAL_MINV = 150;   // portals: how long a pair stays open, closing flicker, re-entry delay, minimum exit speed
  var ROCKET_DELAY = 1.6, ROCKET_ACC = 260, ROCKET_V = 300, ROCKET_R = 78, ROCKET_L = 32, ROCKET_A = 26;   // rocket: launch delay, ramp-up, cruise speed, blast radius, body length/width
  var GOO_SINK = 46, SUP_RUN = 0.55, SUP_JUMP = 0.7, SUPICE_TURN = 0.45, SUPICE_DRAG = 0.35;                                       // slime block: sink speed (px/s) and run speed factor
  var ANVIL_G = 2100, ANVIL_MAX = 900, ANVIL_KILL = 230, ANVIL_SIZE = 30, ANVIL_FRIC = 2600;   // anvil: heavy fall, kills above this speed
  var CRUMBLE_SHAKE = 0.55, CRUMBLE_GONE = 3.5;
  var GEM_BONUS = 5;                                                                       // points per gem, paid only if the collector reaches the goal
  var OVER_K = 1.8, OVER_HOT = 1.0;                                                       // electrified machines run 1.8x for as long as the current flows + 1 s
  var ZAP_CYCLE = 3.7, ZAP_OFF = 1.6, ZAP_WARN = 0.7, ZAP_LEN = 4 * 32;                   // tesla coil: its own period (bolt on for 1.4 s)
  var FLAME_CYCLE = 3.0, FLAME_OFF = 1.3, FLAME_WARN = 0.5, FLAME_LEN = 3.5 * TILE;

  // rots = allowed rotation steps (default all four)
  var PIECES = {
    plank3:   { name: 'Plank',           cat: 'platform', kind: 'solid',    w: 3, h: 1 },
    plank5:   { name: 'Long Plank',      cat: 'platform', kind: 'solid',    w: 5, h: 1 },
    block2:   { name: 'Block',           cat: 'platform', kind: 'solid',    w: 2, h: 2 },
    // multi-cell platforms: `cells` lists the occupied squares inside the w x h box (rotation turns the cells, not just the box).
    // They live in their own sub-pool (`group: 'shape'`): the pool offers ONE "shaped platform" slot that resolves to a random one of these.
    bar4:     { name: 'Bar',             cat: 'platform', kind: 'solid',    w: 4, h: 1, group: 'shape', cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
    tee:      { name: 'Tee Platform',    cat: 'platform', kind: 'solid',    w: 3, h: 2, group: 'shape', cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
    zig:      { name: 'Zig Platform',    cat: 'platform', kind: 'solid',    w: 3, h: 2, group: 'shape', cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    zag:      { name: 'Zag Platform',    cat: 'platform', kind: 'solid',    w: 3, h: 2, group: 'shape', cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
    hook:     { name: 'Hook Platform',   cat: 'platform', kind: 'solid',    w: 3, h: 2, group: 'shape', cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
    hookr:    { name: 'Reverse Hook',    cat: 'platform', kind: 'solid',    w: 3, h: 2, group: 'shape', cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
    oneway:   { name: 'Jump-Through',    cat: 'platform', kind: 'oneway',   w: 3, h: 1 },
    mover:    { name: 'Moving Platform', metal: true, cat: 'platform', kind: 'mover',    w: 6, h: 1, period: 4.76, reserve: 'rest', tip: 'Slides back and forth along its track. Pieces placed in the way stop it' },
    spinner3: { name: 'Spinner', metal: true,         cat: 'platform', kind: 'spinner',  w: 3, h: 3, len: 3, period: 3.92,
                tip: 'Rotating bar (3x3 area)' },
    spinner5: { name: 'Big Spinner', metal: true,     cat: 'platform', kind: 'spinner',  w: 5, h: 5, len: 5, period: 6.34,
                tip: 'Rotating bar (5x5 area)' },
    spikes:   { name: 'Spikes', metal: true,          cat: 'hazard',   kind: 'spikes',   w: 1, h: 1 },
    spikes3:  { name: 'Spike Strip', metal: true,     cat: 'hazard',   kind: 'spikes',   w: 3, h: 1 },
    saw:      { name: 'Big Saw', metal: true,         cat: 'hazard',   kind: 'saw',      w: 2, h: 2, rots: [0] },
    sawblock: { name: 'Saw Block', metal: true,      cat: 'hazard',   kind: 'sawblock', w: 1, h: 1, rots: [0, 1, 2, 3],
                tip: 'Solid block with a saw orbiting it on an arm you can slip through. Stand on the block or beside it and time it' },
    railsaw:  { name: 'Rail Saw',        cat: 'hazard',   kind: 'railsaw',  w: 5, h: 1, rots: [0, 1], period: 2.82, reserve: 'rest', tip: 'A saw on a rail that cuts straight through anything in its way' },
    turret:   { name: 'Crossbow', metal: true,        cat: 'hazard',   kind: 'turret',   w: 1, h: 1 },
    bounce:   { name: 'Bounce Pad',      cat: 'helper',   kind: 'bounce',   w: 1, h: 1 },
    ice:      { name: 'Ice',             cat: 'helper',   kind: 'ice',      w: 4, h: 1, rots: [0] },
    slimeblock: { name: 'Slime Block',     cat: 'helper',   kind: 'goo',      w: 2, h: 2, rots: [0],
                 tip: 'A 2x2 lump of slime you sink through. Gloopy to move in, and it glues whatever touches it' },
    conveyor: { name: 'Conveyor', metal: true,        cat: 'helper',   kind: 'conveyor', w: 4, h: 1, rots: [0, 1, 2, 3], tip: 'Pushes you along. Stood on its end, each side pushes you its own way' },
    ladder:   { name: 'Ladder',          cat: 'helper',   kind: 'ladder',   w: 1, h: 3, rots: [0], tip: 'Hold JUMP to climb, let go to slide down' },
    slime:    { name: 'Slime Blob',      cat: 'helper',   kind: 'coat', coat: 'slime', w: 1, h: 1,
                tip: 'Drop ON a piece: sticky + glue' },
    slime3:   { name: 'Slime Strip',     cat: 'helper',   single: 'slime', kind: 'coat', coat: 'slime', w: 3, h: 1,
                tip: 'Drop ON a piece: sticky + glue' },
    icecoat:  { name: 'Ice Coat',        cat: 'helper',   kind: 'coat', coat: 'ice',   w: 1, h: 1,
                tip: 'Drop ON a piece: makes it slippery' },
    icecoat3: { name: 'Ice Coat Strip',  cat: 'helper',   single: 'icecoat', kind: 'coat', coat: 'ice',   w: 3, h: 1,
                tip: 'Drop ON a piece: makes it slippery' },
    spikecoat:  { name: 'Spike Coat',       cat: 'hazard', kind: 'coat', coat: 'spike', w: 1, h: 1,
                  tip: 'Drop ON a piece: it becomes spiky' },
    spikecoat3: { name: 'Spike Coat Strip', cat: 'hazard', single: 'spikecoat', kind: 'coat', coat: 'spike', w: 3, h: 1,
                  tip: 'Drop ON a piece: it becomes spiky' },
    // ---- more motors (anything glued to them rides along) ----
    // a rod (no hitbox) holding a heavy slab ("bob"). Only the slab is solid. The sweep area is reserved (slab corners dip ~0.3 tile below it).
    pendulum3: { name: 'Pendulum', metal: true,         cat: 'platform', kind: 'pendulum', w: 7, h: 4, bob: 3, amp: 0.75, period: 2.69, rots: [0],
                 tip: 'Swinging slab you can ride (7x4 area)' },
    pendulum5: { name: 'Big Pendulum', metal: true,     cat: 'platform', kind: 'pendulum', w: 9, h: 5, bob: 5, amp: 0.55, period: 3.35, rots: [0],
                 tip: 'Wide slow swinging slab (9x5 area)' },
    piston:    { name: 'Piston', metal: true,           cat: 'platform', kind: 'piston',   w: 1, h: 5, period: 3.46, reserve: 'rest',
                 tip: 'Punches out up to 3 tiles. Pieces placed in the way stop it' },
    orbit:     { name: 'Ferris Wheel', metal: true,     cat: 'platform', kind: 'orbit',    w: 6, h: 5, rots: [0, 2], period: 8.26,
                 tip: 'Four platforms circling a 6x5 area. Rotate to change the spin' },
    crumble3:  { name: 'Crumbling Plank',  cat: 'platform', kind: 'crumble',  w: 3, h: 1,
                 tip: 'Falls away after you land' },
    crumble2:  { name: 'Crumbling Block',  cat: 'platform', kind: 'crumble',  w: 2, h: 2,
                 tip: 'Falls away after you land' },
    // ---- more hazards / helpers ----
    flame:     { name: 'Flame Jet', metal: true,        cat: 'hazard',   kind: 'flame',    w: 1, h: 1,
                 tip: 'Pulses fire, 3.5 tiles long' },
    gem:       { name: 'Gem',              cat: 'helper',   kind: 'gem',      w: 1, h: 1, rots: [0],
                 tip: 'Grab it and reach the goal for bonus points, whoever placed it. Die with it and it is gone for the round' },
    beachball: { name: 'Beach Ball',       cat: 'helper',   kind: 'beachball', w: 2, h: 2, rots: [0],
                 tip: 'A big bouncy ball to shove around. Anything sharp or burning pops it. Hit by it hard enough and you get knocked back' },
    tesla:     { name: 'Tesla Coil',       cat: 'hazard',   kind: 'tesla',    w: 1, h: 1,
                 tip: 'Fires a bolt 4 tiles long. Metal it touches (saws, spikes, conveyors, anvils, fans...) turns electric too, and so does anything metal touching that' },
    blackhole: { name: 'Black Hole',       cat: 'hazard',   kind: 'blackhole', w: 2, h: 2, rots: [0],
                 tip: 'Pulls you in. Don\'t get close' },
    dash:      { name: 'Dash Panel',      cat: 'helper',   kind: 'dash',     w: 1, h: 1, rots: [0, 1, 2, 3, 4, 5, 6, 7],
                 tip: 'Floating booster: shoves you along its arrow (8 directions)' },
    cannon:    { name: 'Cannon', metal: true,           cat: 'helper',   kind: 'cannon',   w: 2, h: 2, rots: [0, 1, 2, 3, 4, 5, 6, 7],
                 tip: 'Run in to be fired along its aim (8 directions)' },
    anvil:     { name: 'Anvil', metal: true,            cat: 'hazard',   kind: 'anvil',    w: 1, h: 1, rots: [0],
                 tip: 'Drops when the round starts and crushes whoever is under it. Slime it to something and it hangs on' },
    fan:       { name: 'Fan', metal: true,              cat: 'helper',   kind: 'fan',      w: 2, h: 1, rots: [0, 1, 2, 3],
                 tip: 'Blows a steady wind up to 3 tiles. Platforms in the way block it. Rotate to aim it' },
    portal:    { name: 'Portal', metal: true,           cat: 'helper',   kind: 'portal',   w: 1, h: 2, rots: [0, 1, 2, 3],
                 tip: 'A door frame. The game links two portals at random and swaps the pair every few seconds. A lone portal does nothing' },
    rocket:    { name: 'Rocket Launcher', metal: true,  cat: 'hazard',   kind: 'rocket',   w: 1, h: 2, rots: [0, 1, 2, 3],
                 tip: 'A rocket on a scaffold. It lifts off after a moment and flies straight. Explodes when its tip hits something or a hazard hits it. You can ride it' },
    // ---- chaos: removes pieces when the building phase ends ----
    bomb1:     { name: 'Small Bomb',       cat: 'chaos',    kind: 'bomb',     w: 1, h: 1, radius: 2.0, rots: [0],
                 tip: 'Destroys pieces within 2 tiles' },
    bomb2:     { name: 'Bomb',             cat: 'chaos',    kind: 'bomb',     w: 2, h: 2, radius: 3.5, rots: [0],
                 tip: 'Destroys pieces within 3.5 tiles' },
    bomb3:     { name: 'Mega Bomb',        cat: 'chaos',    kind: 'bomb',     w: 3, h: 3, radius: 5.5, rots: [0],
                 tip: 'Destroys pieces within 5.5 tiles' }
  };
  function isCoat(type) { return PIECES[type].kind === 'coat'; }
  function isBomb(type) { return PIECES[type].kind === 'bomb'; }
  var MOTORS = { mover: 1, spinner: 1, pendulum: 1, piston: 1, orbit: 1 };
  function isMotorKind(k) { return !!MOTORS[k]; }

  // Fixed level geometry (grid cells, inclusive)
  var FIXED_SOLID = [
    { c0: 0,  r0: 19, c1: 6,  r1: 21 },   // start platform
    { c0: 33, r0: 19, c1: 39, r1: 21 }    // goal platform
  ];
  var FIXED_RESERVED = [
    { c0: 1,  r0: 15, c1: 4,  r1: 18 },   // spawn area (keep clear): 4x4, just enough room to stand and jump off
    { c0: 35, r0: 15, c1: 38, r1: 18 }    // goal area (keep clear): the flag zone plus one tile of approach
  ];
  var FINISH = { x: 36 * TILE, y: 15 * TILE, w: 3 * TILE, h: 4 * TILE };
  var WORLD = { id: 0, type: '__world' };

  // pieces that never show up in the pool (still placeable by tests / debug tools). Add a piece id here to retire it for now.
  var HIDDEN_FROM_POOL = ['pendulum3', 'pendulum5'];
  var SHAPE_GROUP = 'shape';

  // occupied cells of a piece inside its (rotated) bounding box. Rectangles are just "every cell".
  // moving platform / piston / rail saw only reserve the cells they occupy at rest; the area they sweep stays free to build in
  function restReserve(def, r) {
    var pc = { type: def.kind === 'mover' ? 'mover' : def.kind === 'piston' ? 'piston' : 'railsaw', gx: 0, gy: 0, r: r, id: 0 }, out;
    if (def.kind === 'piston') { var pg = pistonGeom(pc); out = rectCells(pg.housing).concat(rectCells(pg.head)); }
    else if (def.kind === 'mover') out = rectCells(dynamicPos(pc, 0));
    else { var a = dynamicPos(pc, 0); out = [[Math.floor(a.cx / TILE), Math.floor(a.cy / TILE)]]; }
    return out;
  }
  function shapeCells(def, r) {
    var w = def.w, h = def.h, cells = def.cells;
    if (def.reserve === 'rest') return restReserve(def, r);
    if (!cells) { var all = []; for (var y0 = 0; y0 < ((r % 2) ? w : h); y0++) for (var x0 = 0; x0 < ((r % 2) ? h : w); x0++) all.push([x0, y0]); return all; }
    for (var k = 0; k < (r % 4 + 4) % 4; k++) {                 // quarter turn clockwise: (x, y) -> (h - 1 - y, x), box becomes h x w
      cells = cells.map(function (c) { return [h - 1 - c[1], c[0]]; });
      var t = w; w = h; h = t;
    }
    return cells;
  }
  // the same cells as a few solid rectangles (row runs merged downwards) so players slide over flat tops without seams
  function shapeRects(pc) {
    var def = PIECES[pc.type], cs = shapeCells(def, pc.r), rows = {}, out = [], open = {};
    cs.forEach(function (c) { (rows[c[1]] = rows[c[1]] || []).push(c[0]); });
    Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }).forEach(function (y) {
      var xs = rows[y].sort(function (a, b) { return a - b; }), runs = [];
      xs.forEach(function (x) { var l = runs[runs.length - 1]; if (l && l.x + l.w === x) l.w++; else runs.push({ x: x, w: 1 }); });
      var next = {};
      runs.forEach(function (rn) {
        var key = rn.x + ':' + rn.w, o = open[key];
        if (o) { o.h++; next[key] = o; } else { o = { x: rn.x, y: y, w: rn.w, h: 1 }; out.push(o); next[key] = o; }
      });
      open = next;
    });
    return out.map(function (o) { return { x: (pc.gx + o.x) * TILE, y: (pc.gy + o.y) * TILE, w: o.w * TILE, h: o.h * TILE }; });
  }
  // a cell given in the piece's unrotated box, moved to where it ends up after r quarter turns
  function rotCell(def, c, r) {
    var w = def.w, h = def.h;
    for (var k = 0; k < (r % 4 + 4) % 4; k++) { c = [h - 1 - c[1], c[0]]; var t = w; w = h; h = t; }
    return c;
  }
  // platforms sometimes arrive with one slimed block: which cell (unrotated), or null
  function randomSlimeCell(type) {
    var def = PIECES[type]; if (def.kind !== 'solid' || def.cat !== 'platform') return null;
    var cells = shapeCells(def, 0); return cells[(Math.random() * cells.length) | 0];
  }
  function dims(def, r) { return (r % 2) ? { w: def.h, h: def.w } : { w: def.w, h: def.h }; }
  function cycleRot(type, r) {
    var rots = PIECES[type].rots || [0, 1, 2, 3];
    var i = rots.indexOf(r);
    return rots[(i + 1) % rots.length];
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  // every kind of moving thing has its own loop time (none a simple multiple of another), so they start together but drift out of step. Copies of the same piece share it.
  function per(pc, base) { return base; }
  function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function circleHit(cx, cy, r, rc) {
    var nx = Math.max(rc.x, Math.min(cx, rc.x + rc.w)), ny = Math.max(rc.y, Math.min(cy, rc.y + rc.h));
    var dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }
  function approach(v, t, d) { return v < t ? Math.min(v + d, t) : Math.max(v - d, t); }
  function cellKey(c, r) { return c + ',' + r; }

  /* ---------- oriented boxes (moving geometry) ---------- */
  function makeObb(r, pose) {
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2, th = 0;
    if (pose) { var q = applyPose(pose, cx, cy); cx = q.x; cy = q.y; th = pose.th; }
    return { cx: cx, cy: cy, hw: r.w / 2, hh: r.h / 2, c: Math.cos(th), s: Math.sin(th) };
  }
  // Minimum translation to push AABB `a` out of oriented box `o`; null when apart.
  function obbMtv(o, a) {
    var dx = a.x + a.w / 2 - o.cx, dy = a.y + a.h / 2 - o.cy, hx = a.w / 2, hy = a.h / 2;
    var axes = [1, 0, 0, 1, o.c, o.s, -o.s, o.c], bd = Infinity, bx = 0, by = 0;
    for (var i = 0; i < 8; i += 2) {
      var nx = axes[i], ny = axes[i + 1];
      var ro = o.hw * Math.abs(o.c * nx + o.s * ny) + o.hh * Math.abs(-o.s * nx + o.c * ny);
      var ra = hx * Math.abs(nx) + hy * Math.abs(ny);
      var dist = dx * nx + dy * ny, ov = ro + ra - Math.abs(dist);
      if (ov <= 0) return null;
      if (ov < bd) { bd = ov; bx = dist >= 0 ? nx : -nx; by = dist >= 0 ? ny : -ny; }
    }
    return { nx: bx, ny: by, d: bd };
  }
  function circleObb(cx, cy, r, o) {
    var dx = cx - o.cx, dy = cy - o.cy;
    var lx = dx * o.c + dy * o.s, ly = -dx * o.s + dy * o.c;
    var nx = Math.max(-o.hw, Math.min(lx, o.hw)), ny = Math.max(-o.hh, Math.min(ly, o.hh));
    var ex = lx - nx, ey = ly - ny;
    return ex * ex + ey * ey < r * r;
  }

  /* ---------- placement grid ---------- */
  function fillRect(occ, b) {
    for (var r = b.r0; r <= b.r1; r++) for (var c = b.c0; c <= b.c1; c++) occ[r][c] = 1;
  }
  function makeOcc(pieces) {
    var occ = [];
    for (var r = 0; r < ROWS; r++) { var row = []; for (var c = 0; c < COLS; c++) row.push(0); occ.push(row); }
    FIXED_SOLID.forEach(function (b) { fillRect(occ, b); });
    FIXED_RESERVED.forEach(function (b) { fillRect(occ, b); });
    (pieces || []).forEach(function (pc) { stamp(occ, pc); });
    return occ;
  }
  function stamp(occ, pc) {
    if (isCoat(pc.type)) return;                         // coats sit ON pieces: they never block other pieces
    shapeCells(PIECES[pc.type], pc.r).forEach(function (c) { occ[pc.gy + c[1]][pc.gx + c[0]] = 1; });
  }
  function canPlace(occ, type, gx, gy, r) {
    var d = dims(PIECES[type], r);
    if (gx < 0 || gy < 0 || gx + d.w > COLS || gy + d.h > ROWS) return false;
    return shapeCells(PIECES[type], r).every(function (c) { return !occ[gy + c[1]][gx + c[0]]; });
  }
  function snap(type, r, cx, cy) {
    var d = dims(PIECES[type], r);
    return {
      gx: clamp(Math.round(cx / TILE - d.w / 2), 0, COLS - d.w),
      gy: clamp(Math.round(cy / TILE - d.h / 2), 0, ROWS - d.h)
    };
  }

  /* ---------- animated pieces ---------- */
  function dynamicPos(pc, t) {
    var def = PIECES[pc.type], d = dims(def, pc.r);
    var x = pc.gx * TILE, y = pc.gy * TILE;
    var horiz = pc.r % 2 === 0;
    var phase = pc.r >= 2 ? Math.PI : 0;
    if (def.kind === 'mover') {
      var nominal = (horiz ? d.w : d.h) * TILE - 2 * TILE, lim = pc.lim == null ? nominal : Math.min(nominal, pc.lim * TILE);     // blocked tracks shorten the swing
      var off = (pc.r >= 2 ? nominal - lim : 0) + lim * (0.5 - 0.5 * Math.cos(2 * Math.PI * t / per(pc, def.period) + phase));
      return horiz ? { x: x + off, y: y, w: 2 * TILE, h: TILE } : { x: x, y: y + off, w: TILE, h: 2 * TILE };
    }
    if (def.kind === 'railsaw') {
      var tr = (horiz ? d.w : d.h) * TILE - TILE;
      var o = tr * (0.5 - 0.5 * Math.cos(2 * Math.PI * t / per(pc, def.period) + phase));
      return horiz ? { cx: x + TILE / 2 + o, cy: y + TILE / 2, r: 13 } : { cx: x + TILE / 2, cy: y + TILE / 2 + o, r: 13 };
    }
    return null;
  }

  /* ---------- rest-pose geometry & the glue layout ---------- */
  function footprintCells(pc) {
    return shapeCells(PIECES[pc.type], pc.r).map(function (c) { return [pc.gx + c[0], pc.gy + c[1]]; });
  }
  function spinnerBar(pc) {
    var def = PIECES[pc.type], d = dims(def, pc.r), L = def.len * TILE;
    var px = (pc.gx + d.w / 2) * TILE, py = (pc.gy + d.h / 2) * TILE;
    return pc.r % 2 === 0 ? { x: px - L / 2, y: py - TILE / 2, w: L, h: TILE } : { x: px - TILE / 2, y: py - L / 2, w: TILE, h: L };
  }
  function rectCells(rc) {
    var out = [], c0 = Math.round(rc.x / TILE), r0 = Math.round(rc.y / TILE);
    var c1 = Math.round((rc.x + rc.w) / TILE), r1 = Math.round((rc.y + rc.h) / TILE);
    for (var r = r0; r < r1; r++) for (var c = c0; c < c1; c++) out.push([c, r]);
    return out;
  }
  // pendulum: the pivot sits at the top-centre, the solid slab hangs in the bottom row of the area (rest pose)
  function pendulumBob(pc) {
    var def = PIECES[pc.type], d = dims(def, 0), bw = def.bob * TILE;
    return { x: (pc.gx + d.w / 2) * TILE - bw / 2, y: (pc.gy + d.h - 1) * TILE, w: bw, h: TILE };
  }
  function pendulumPivot(pc) {
    var d = dims(PIECES[pc.type], 0);
    return { x: (pc.gx + d.w / 2) * TILE, y: (pc.gy + 0.5) * TILE };
  }
  var PDIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];          // r = 0 up, 1 right, 2 down, 3 left
  // piston: housing is a fixed block, the head slides along `dir` (3 tiles of travel)
  function pistonGeom(pc) {
    var d = dims(PIECES[pc.type], pc.r), v = PDIR[pc.r], hc, hr, ec, er;
    if (pc.r === 0) { hc = pc.gx; hr = pc.gy + 4; }
    else if (pc.r === 1) { hc = pc.gx; hr = pc.gy; }
    else if (pc.r === 2) { hc = pc.gx; hr = pc.gy; }
    else { hc = pc.gx + 4; hr = pc.gy; }
    ec = hc + v[0]; er = hr + v[1];
    return { housing: { x: hc * TILE, y: hr * TILE, w: TILE, h: TILE }, head: { x: ec * TILE, y: er * TILE, w: TILE, h: TILE }, v: v };
  }
  function pistonOffset(pc, t) {
    var cyc = per(pc, PIECES.piston.period), tt = (t % cyc) / cyc * 3.2, f;
    if (tt < 1.2) f = 0; else if (tt < 1.5) f = (tt - 1.2) / 0.3; else if (tt < 2.4) f = 1; else f = 1 - (tt - 2.4) / 0.8;
    return f * (pc.lim == null ? 3 : Math.min(3, pc.lim)) * TILE;
  }
  // orbit ("Ferris wheel"): four 2x1 plates riding a circle of radius 2 tiles inside a 6x5 area, never tilting. Only the plates have hitboxes.
  // The radius is a whole number of tiles and the hub sits half a tile off-centre vertically, so all four plates rest exactly on grid cells.
  var ORBIT_R = 2;
  function orbitCentre(pc) { return { x: (pc.gx + 3) * TILE, y: (pc.gy + 2.5) * TILE }; }
  function orbitPlate(pc, k) {                                  // rest position of plate k (0 = bottom, then clockwise)
    var a = Math.PI / 2 + (k || 0) * Math.PI / 2, c = orbitCentre(pc), cx = c.x + ORBIT_R * TILE * Math.cos(a), cy = c.y + ORBIT_R * TILE * Math.sin(a);
    return { x: cx - TILE, y: cy - TILE / 2, w: 2 * TILE, h: TILE };
  }
  var SAWBLOCK_R = 48, SAWBLOCK_SAW_R = 16, SAWBLOCK_T = 2.44;

  // every cell of the four plates at rest, each tagged with its plate number
  function orbitCells(pc) {
    var out = [];
    for (var k = 0; k < 4; k++) rectCells(orbitPlate(pc, k)).forEach(function (c) { out.push({ c: c, k: k }); });
    return out;
  }
  // a rocket launcher is two tiles: the scaffold at the back and the rocket in front of it. Returns [col,row] for each (r: 0 up, 1 right, 2 down, 3 left)
  function rocketCells(pc) {
    var gx = pc.gx, gy = pc.gy;
    switch (pc.r & 3) {
      case 0: return { rear: [gx, gy + 1], front: [gx, gy] };
      case 1: return { rear: [gx, gy], front: [gx + 1, gy] };
      case 2: return { rear: [gx, gy], front: [gx, gy + 1] };
      default: return { rear: [gx + 1, gy], front: [gx, gy] };
    }
  }
  // cells the piece's solid body occupies at t = 0 (the "rest pose"); coats can only be put on these
  function restCells(pc) {
    var k = PIECES[pc.type].kind;
    if (k === 'coat' || k === 'bomb') return [];
    if (k === 'mover') return rectCells(dynamicPos(pc, 0));
    if (k === 'spinner') return rectCells(spinnerBar(pc));
    if (k === 'pendulum') return rectCells(pendulumBob(pc));
    if (k === 'piston') return rectCells(pistonGeom(pc).head);
    if (k === 'orbit') return orbitCells(pc).map(function (q) { return q.c; });
    if (k === 'rocket') return [rocketCells(pc).rear];                      // the rocket itself flies off, so only the scaffold can be coated
    return footprintCells(pc);
  }

  var memo = { pieces: null, n: -1, map: null };
  function hostMap(pieces) {
    if (memo.pieces === pieces && memo.n === pieces.length) return memo.map;
    var owner = {}, slimed = {}, plate = {};
    FIXED_SOLID.forEach(function (b) {
      for (var r = b.r0; r <= b.r1; r++) for (var c = b.c0; c <= b.c1; c++) owner[cellKey(c, r)] = WORLD;
    });
    pieces.forEach(function (pc) {
      if (isCoat(pc.type)) footprintCells(pc).forEach(function (cl) { var ck = cellKey(cl[0], cl[1]); var sk = (slimed[ck] = slimed[ck] || {}), cn = PIECES[pc.type].coat; sk[cn] = (sk[cn] || 0) + 1; });
      else if (PIECES[pc.type].kind === 'orbit') orbitCells(pc).forEach(function (q) { var ck = cellKey(q.c[0], q.c[1]); owner[ck] = pc; plate[ck] = q.k; });
      else restCells(pc).forEach(function (cl) { owner[cellKey(cl[0], cl[1])] = pc; });
    });
    memo = { pieces: pieces, n: pieces.length, map: { owner: owner, slimed: slimed, plate: plate } };
    return memo.map;
  }

  // a coat must lie entirely on cells of existing pieces (or the start/goal ground) and not on another coat.
  // Spike coat is not allowed on the start/goal ground (it would kill everyone at the spawn).
  // the cells of a coat that really sit on a piece. Strips are forgiving: bad cells are just ignored when it lands.
  // a coat on a host that is already the same stuff counts one level up: ice on an ice platform, slime on a slime block (two levels is the cap)
  function coatBase(m, k, coat) { var h = m.owner[k]; if (!h || h === WORLD) return 0; var kd = PIECES[h.type].kind; return (coat === 'ice' && kd === 'ice') || (coat === 'slime' && kd === 'goo') ? 1 : 0; }
  function coatLvl(m, k, coat) { var on = m.slimed[k]; return Math.min(2, ((on && on[coat]) || 0) + coatBase(m, k, coat)); }
  function coatValidCells(pieces, type, gx, gy, r) {
    var d = dims(PIECES[type], r), spike = PIECES[type].coat === 'spike', out = [];
    if (gx < 0 || gy < 0 || gx + d.w > COLS || gy + d.h > ROWS) return out;
    var m = hostMap(pieces);
    for (var y = gy; y < gy + d.h; y++) for (var x = gx; x < gx + d.w; x++) {
      var k = cellKey(x, y);
      var on = m.slimed[k], coat = PIECES[type].coat;
      if (!m.owner[k] || (on && ((on[coat] || 0) + coatBase(m, k, coat) >= 2 || on.spike || spike)) || (!on && coatBase(m, k, coat) >= 2)) continue;     // slime/ice stack once into the "super" version; spikes want a bare block          // slime and ice can share a cell (that freezes the slime); spikes want a bare block
      if (spike && m.owner[k] === WORLD) continue;
      out.push([x, y]);
    }
    return out;
  }
  // slime is frozen where it sits on ice (an ice platform, or a cell that also carries an ice coat): still glues, but no longer sticky and slippery to stand on
  function isFrozenCell(m, k) { var h = m.owner[k], on = m.slimed[k]; return !!((h && h !== WORLD && PIECES[h.type].kind === 'ice') || (on && on.ice)); }
  function frozenMapFor(pieces, type, gx, gy, r) {
    var m = hostMap(pieces), out = {};
    footprintCells({ type: type, gx: gx, gy: gy, r: r }).forEach(function (cl) { var k = cellKey(cl[0], cl[1]); if (isFrozenCell(m, k)) out[k] = true; });
    return out;
  }
  function canPlaceCoat(pieces, type, gx, gy, r) { return coatValidCells(pieces, type, gx, gy, r).length > 0; }
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // which neighbouring pieces would a slime at this spot glue on? (for the placement preview)
  function previewLinks(pieces, type, gx, gy, r) {
    var m = hostMap(pieces), out = [], d = dims(PIECES[type], r);
    for (var y = gy; y < gy + d.h; y++) for (var x = gx; x < gx + d.w; x++) {
      var h = m.owner[cellKey(x, y)];
      if (!h) continue;
      DIRS.forEach(function (dv) {
        var nb = m.owner[cellKey(x + dv[0], y + dv[1])];
        if (nb && nb !== h) out.push({ c: x, r: y, nc: x + dv[0], nr: y + dv[1] });
      });
    }
    return out;
  }

  /*
   * Union-find over pieces: slime glues its host piece(s) to every piece on a neighbouring cell.
   * Each resulting group gets at most one motor; extra motors "jam"; glued to the ground = locked.
   */
  function buildLayout(pieces) {
    var m = hostMap(pieces), parent = { 0: 0 };
    function find(a) { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; }
    function uni(a, b) { a = find(a); b = find(b); if (a !== b) parent[b] = a; }
    var real = pieces.filter(function (pc) { return !isCoat(pc.type) && !isBomb(pc.type); });
    // a Ferris wheel is four separate things to glue: plate 0 keeps the piece id, the others get "id#k"
    function plateNode(pc, k) { return k ? pc.id + '#' + k : pc.id; }
    function nodeAt(key) { var h = m.owner[key]; if (!h) return null; return PIECES[h.type] && PIECES[h.type].kind === 'orbit' ? plateNode(h, m.plate[key]) : h.id; }
    real.forEach(function (pc) {
      parent[pc.id] = pc.id;
      if (PIECES[pc.type].kind === 'orbit') for (var k = 1; k < 4; k++) parent[plateNode(pc, k)] = plateNode(pc, k);
    });

    var slimes = [], links = [], coats = [];
    pieces.forEach(function (pc) {
      if (!isCoat(pc.type)) return;
      var kind = PIECES[pc.type].coat, glue = kind === 'slime';
      var cells = footprintCells(pc), hostIds = [];
      cells.forEach(function (cl) {
        var hn = nodeAt(cellKey(cl[0], cl[1]));
        if (hn === null) return;
        hostIds.push(hn);
        if (!glue) return;                                   // only slime glues; ice / spikes just coat their host
        DIRS.forEach(function (dv) {
          var nn = nodeAt(cellKey(cl[0] + dv[0], cl[1] + dv[1]));
          if (nn !== null && nn !== hn) {
            uni(hn, nn);
            links.push({ c: cl[0], r: cl[1], nc: cl[0] + dv[0], nr: cl[1] + dv[1], hostId: hn });
          }
        });
      });
      if (glue) for (var i = 1; i < hostIds.length; i++) uni(hostIds[0], hostIds[i]);
      var cs = { pc: pc, coat: kind, cells: cells, hostId: hostIds.length ? hostIds[0] : 0, frozen: {} };
      if (glue) cells.forEach(function (cl) { var ck = cellKey(cl[0], cl[1]); if (isFrozenCell(m, ck)) cs.frozen[ck] = true; });
      coats.push(cs);
      if (glue) slimes.push(cs);
    });

    var byRoot = {}, groups = [];
    function grp(id) {
      var r = find(id);
      if (!byRoot[r]) {
        byRoot[r] = { id: groups.length, pieces: [], hasWorld: false, motor: null, jammed: [], isStatic: true, pivot: null, rest: null, pose: null, prev: null };
        groups.push(byRoot[r]);
      }
      return byRoot[r];
    }
    var world = grp(0); world.hasWorld = true;
    var groupOf = {}, jammedSet = {};
    real.forEach(function (pc) {                              // a slime block glues to everything it touches, like slime does
      if (PIECES[pc.type].kind !== 'goo') return;
      footprintCells(pc).forEach(function (cl) {
        DIRS.forEach(function (dv) { var nn = nodeAt(cellKey(cl[0] + dv[0], cl[1] + dv[1])); if (nn !== null && nn !== pc.id) uni(pc.id, nn); });
      });
    });
    var plateGroups = {};
    real.forEach(function (pc) {
      var g = grp(pc.id); g.pieces.push(pc); groupOf[pc.id] = g;
      if (PIECES[pc.type].kind === 'orbit') {                // each plate lives in its own group unless something glued it to something else
        plateGroups[pc.id] = [];
        for (var k = 0; k < 4; k++) {
          var gk = grp(plateNode(pc, k));
          if (gk.pieces.indexOf(pc) < 0) gk.pieces.push(pc);
          (gk.plates = gk.plates || []).push({ pc: pc, k: k });
          plateGroups[pc.id].push(gk);
        }
      }
    });
    groups.forEach(function (g) {
      var motors = g.pieces.filter(function (pc) { return isMotorKind(PIECES[pc.type].kind); })
        .sort(function (a, b) { return a.id - b.id; });
      if (g.hasWorld) { g.jammed = motors.map(function (pc) { return pc.id; }); return; }
      if (!motors.length) return;
      var mo = motors[0], def = PIECES[mo.type], d = dims(def, mo.r);
      g.motor = mo; g.isStatic = false;
      g.jammed = motors.slice(1).map(function (pc) { return pc.id; });
      if (def.kind === 'mover') g.rest = dynamicPos(mo, 0);
      else if (def.kind === 'pendulum') g.pivot = pendulumPivot(mo);
      else if (def.kind === 'orbit') g.orbitK = (g.plates.filter(function (q) { return q.pc === mo; })[0] || { k: 0 }).k;   // the wheel's phase follows the plate that is in this group
      else if (def.kind === 'spinner') g.pivot = { x: (mo.gx + d.w / 2) * TILE, y: (mo.gy + d.h / 2) * TILE };
    });
    groups.forEach(function (g) { g.jammed.forEach(function (id) { jammedSet[id] = true; }); });
    groups.forEach(function (g) { if (g.motor && !g.isStatic) limitTrack(g, real); });
    coats.forEach(function (s) { s.g = grp(s.hostId); groupOf[s.pc.id] = s.g; });
    links.forEach(function (l) { l.g = grp(l.hostId); });
    var lvl = { slime: {}, ice: {} }, gooInfo = {}, gooSet = {};                    // per-cell strength of slime and ice, and which slime-block cells are frozen
    coats.forEach(function (cs) { if (cs.coat !== 'spike') cs.cells.forEach(function (cl) { var ck = cellKey(cl[0], cl[1]); lvl[cs.coat][ck] = coatLvl(m, ck, cs.coat); }); });
    real.forEach(function (pc) {
      if (PIECES[pc.type].kind !== 'goo') return;
      footprintCells(pc).forEach(function (cl) { gooSet[cellKey(cl[0], cl[1])] = true; });
      gooInfo[pc.id] = footprintCells(pc).map(function (cl) { var ck = cellKey(cl[0], cl[1]), on = m.slimed[ck]; return { c: cl[0], r: cl[1], frozen: !!(on && on.ice), lvl: on && on.slime ? 2 : 1 }; });
    });
    return { groups: groups, groupOf: groupOf, plateGroups: plateGroups, slimes: slimes, coats: coats, links: links, world: world, jammedSet: jammedSet, lvl: lvl, gooInfo: gooInfo, gooCellSet: gooSet };
  }

  // moving platforms and pistons stop at whatever is in their way: how many tiles of their track are really free?
  function limitTrack(g, real) {
    var mo = g.motor, kind = PIECES[mo.type].kind;
    if (kind !== 'mover' && kind !== 'piston') return;
    var d = dims(PIECES[mo.type], mo.r), nominal, v;
    if (kind === 'mover') { nominal = (mo.r % 2 ? d.h : d.w) - 2; v = mo.r % 2 ? [0, mo.r === 1 ? 1 : -1] : [mo.r === 0 ? 1 : -1, 0]; }
    else { nominal = 3; v = PDIR[mo.r]; }
    var inGroup = {}, ext = {}, mine = [];
    g.pieces.forEach(function (pc) { inGroup[pc.id] = true; });
    real.forEach(function (pc) {
      var cells = inGroup[pc.id] ? (pc.id === mo.id || isMotorKind(PIECES[pc.type].kind) ? shapeCells(PIECES[pc.type], pc.r) : footprintCells({ type: pc.type, gx: 0, gy: 0, r: pc.r })) : shapeCells(PIECES[pc.type], pc.r);
      cells.forEach(function (c) { var k = cellKey(pc.gx + c[0], pc.gy + c[1]); if (inGroup[pc.id]) mine.push([pc.gx + c[0], pc.gy + c[1]]); else ext[k] = 1; });
    });
    FIXED_SOLID.concat(FIXED_RESERVED).forEach(function (b) { for (var r = b.r0; r <= b.r1; r++) for (var c = b.c0; c <= b.c1; c++) ext[cellKey(c, r)] = 1; });
    var lim = 0;
    for (var k = 1; k <= nominal; k++) {
      var ok = mine.every(function (c) { var x = c[0] + v[0] * k, y = c[1] + v[1] * k; return x >= 0 && y >= 0 && x < COLS && y < ROWS && !ext[cellKey(x, y)]; });
      if (!ok) break; lim = k;
    }
    mo.lim = lim;
  }

  // Pose of a group at time t: rotate by th about (px,py), then translate by (tx,ty). null = not moving.
  function poseOf(g, t) {
    if (!g || g.isStatic || !g.motor) return null;
    t += g.tAdd || 0;                                                   // overclocked machines run ahead of the clock
    var mo = g.motor, def = PIECES[mo.type];
    if (def.kind === 'mover') {
      var a = dynamicPos(mo, t);
      return { tx: a.x - g.rest.x, ty: a.y - g.rest.y, th: 0, px: 0, py: 0 };
    }
    if (def.kind === 'pendulum') {
      return { tx: 0, ty: 0, th: def.amp * Math.sin(2 * Math.PI * t / per(mo, def.period)), px: g.pivot.x, py: g.pivot.y };
    }
    if (def.kind === 'piston') {
      var v = PDIR[mo.r], off = pistonOffset(mo, t);
      return { tx: v[0] * off, ty: v[1] * off, th: 0, px: 0, py: 0 };
    }
    if (def.kind === 'orbit') {
      var k0 = (g.orbitK || 0) * Math.PI / 2, ph = Math.PI / 2 + k0 + (mo.r >= 2 ? -1 : 1) * 2 * Math.PI * t / per(mo, def.period), R2 = ORBIT_R * TILE;
      return { tx: R2 * (Math.cos(ph) - Math.cos(Math.PI / 2 + k0)), ty: R2 * (Math.sin(ph) - Math.sin(Math.PI / 2 + k0)), th: 0, px: 0, py: 0 };
    }
    var dir = mo.r >= 2 ? -1 : 1;
    return { tx: 0, ty: 0, th: dir * 2 * Math.PI * t / per(mo, def.period), px: g.pivot.x, py: g.pivot.y };
  }
  function applyPose(pose, x, y) {
    if (!pose) return { x: x, y: y };
    var dx = x - pose.px, dy = y - pose.py, c = Math.cos(pose.th), s = Math.sin(pose.th);
    return { x: pose.px + dx * c - dy * s + pose.tx, y: pose.py + dx * s + dy * c + pose.ty };
  }
  function unapplyPose(pose, x, y) {
    if (!pose) return { x: x, y: y };
    var dx = x - pose.tx - pose.px, dy = y - pose.ty - pose.py, c = Math.cos(-pose.th), s = Math.sin(-pose.th);
    return { x: pose.px + dx * c - dy * s, y: pose.py + dx * s + dy * c };
  }

  /*
   * Bombs: when building ends every bomb explodes at once. Any piece with a footprint cell whose centre lies inside
   * a blast circle is destroyed; coats left without a host fall off too. The start/goal ground is never touched.
   */
  function detonate(pieces) {
    var blasts = [], keep = [], destroyed = [];
    pieces.forEach(function (pc) {
      if (!isBomb(pc.type)) return;
      var def = PIECES[pc.type], d = dims(def, pc.r);
      blasts.push({ id: pc.id, type: pc.type, owner: pc.owner, cx: (pc.gx + d.w / 2) * TILE, cy: (pc.gy + d.h / 2) * TILE, r: def.radius * TILE });
    });
    pieces.forEach(function (pc) {
      if (isBomb(pc.type)) return;
      var hit = footprintCells(pc).some(function (cl) {
        var x = (cl[0] + 0.5) * TILE, y = (cl[1] + 0.5) * TILE;
        return blasts.some(function (b) { return Math.hypot(x - b.cx, y - b.cy) <= b.r; });
      });
      (hit ? destroyed : keep).push(pc);
    });
    var m = hostMap(keep), kept2 = [];
    keep.forEach(function (pc) {
      if (isCoat(pc.type) && !footprintCells(pc).every(function (cl) { return m.owner[cellKey(cl[0], cl[1])]; })) destroyed.push(pc);
      else kept2.push(pc);
    });
    return { pieces: kept2, destroyed: destroyed, blasts: blasts };
  }

  /* ---------- simulation ---------- */
  function Sim() { this.players = []; this.events = []; this.t = 0; this.arrows = []; this.finishCount = 0; this.solids = []; this.all = []; this.dyn = []; this.crumbles = []; this.crumbleOf = {}; this.flames = []; this.flameNow = []; this.teslas = []; this.gems = []; this.zapNow = []; this.zapCells = []; this.conds = []; this.boostOf = {}; this.pieces = []; this.cannons = []; this.holes = []; this.dashes = []; this.bodies = []; this.bodyOf = {}; this.heavies = []; this.fans = []; this.fanNow = []; this.portals = []; this.portalOf = {}; this.portalPair = null; this.portalLast = null; this.portalNext = 0; this.seed = 1; }

  Sim.prototype.setup = function (pieces, plist) {
    var layout = buildLayout(pieces);
    this.layout = layout; this.pieces = pieces; this.boostOf = {};
    this.t = 0; this.events = []; this.arrows = []; this.finishCount = 0;
    var solids = [], dyn = [], spikes = [], saws = [], rails = [], turrets = [], pads = [], zones = [], ladders = [];
    var crumbles = [], crumbleOf = {}, flames = [], teslas = [], conds = [], gems = [], cannons = [], holes = [], dashes = [], bodies = [], bodyOf = {}, heavies = [], fans = [], portals = [], portalOf = {};

    solids.push({ kind: 'solid', x: -TILE * 2, y: -TILE * 40, w: TILE * 2, h: H + TILE * 80 });   // left wall
    solids.push({ kind: 'solid', x: W, y: -TILE * 40, w: TILE * 2, h: H + TILE * 80 });           // right wall
    solids.push({ kind: 'solid', x: 0, y: -TILE, w: W, h: TILE });                                // ceiling
    FIXED_SOLID.forEach(function (b) {
      solids.push({ kind: 'solid', x: b.c0 * TILE, y: b.r0 * TILE, w: (b.c1 - b.c0 + 1) * TILE, h: (b.r1 - b.r0 + 1) * TILE });
    });

    pieces.forEach(function (pc) {
      var def = PIECES[pc.type];
      if (def.kind === 'coat' || def.kind === 'bomb') return;
      var d = dims(def, pc.r), g = layout.groupOf[pc.id], moving = !g.isStatic;
      var x = pc.gx * TILE, y = pc.gy * TILE, w = d.w * TILE, h = d.h * TILE, rect = { x: x, y: y, w: w, h: h };
      function body(kind, rc, extra) {
        var b = { kind: kind, x: rc.x, y: rc.y, w: rc.w, h: rc.h, owner: pc.owner, g: g, oneway: kind === 'oneway', pid: pc.id };
        if (extra) for (var k in extra) b[k] = extra[k];
        if (moving) dyn.push(b); else solids.push(b);
        return b;
      }
      if (def.metal) {                                                  // metal conducts: remember its cells (an anvil is tracked through its body)
        var parts = [];                                                   // [group, rest cells]: a wheel is four plates, each its own group
        if (def.kind === 'orbit') { var oc = orbitCells(pc), pg = layout.plateGroups[pc.id] || []; for (var ok = 0; ok < 4; ok++) parts.push([pg[ok] || g, oc.filter(function (q) { return q.k === ok; }).map(function (q) { return q.c; })]); }
        else parts.push([g, def.kind === 'rocket' ? [rocketCells(pc).rear] : def.kind === 'anvil' ? [] : restCells(pc)]);
        parts.forEach(function (pt) {
          var cOn = [], cIns = [];
          pt[1].forEach(function (cl) {                                   // a slime or ice coat on a cell insulates it: bolts stop there and it carries nothing
            var ctr = [cl[0] * TILE + TILE / 2, cl[1] * TILE + TILE / 2], ck = cellKey(cl[0], cl[1]);
            (layout.lvl.slime[ck] || layout.lvl.ice[ck] ? cIns : cOn).push(ctr);
          });
          conds.push({ pid: pc.id, g: pt[0], owner: pc.owner, cells: cOn, insCells: cIns, isBody: def.kind === 'anvil', motor: !!MOTORS[def.kind], w: [], wi: [], en: false, src: null, hot: 0 });
        });
      }
      switch (def.kind) {
        case 'solid': case 'ice': case 'oneway':
          if (def.cells) shapeRects(pc).forEach(function (rc) { body(def.kind, rc); }); else body(def.kind, rect);
          break;
        case 'conveyor':
          if (pc.r % 2) body('conveyor', rect, { dir: pc.r === 1 ? 1 : -1, vert: true, vleft: pc.r === 1 ? -1 : 1 });   // standing up: a loop. Left/right faces run up/down, the top end pushes along `dir`, the bottom end the other way
          else body('conveyor', rect, { dir: pc.r === 2 ? -1 : 1 });
          break;
        case 'ladder': ladders.push({ x: x + 4, y: y, w: w - 8, h: h, g: g }); break;
        case 'mover': body('solid', dynamicPos(pc, 0)); break;
        case 'spinner': body('solid', spinnerBar(pc)); break;
        case 'spikes':
          var n = Math.max(d.w, d.h);
          for (var i = 0; i < n; i++) {
            var cx = d.w > d.h ? x + i * TILE : x, cy = d.w > d.h ? y : y + i * TILE;
            spikes.push({ x: cx + 5, y: cy + 5, w: TILE - 10, h: TILE - 10, owner: pc.owner, g: g });
          }
          break;
        case 'saw': saws.push({ x: x + w / 2, y: y + h / 2, r: 26, owner: pc.owner, g: g }); break;
        case 'sawblock':
          body('solid', rect);
          saws.push({ pid: pc.id, tAdd: 0, x: x + w / 2, y: y + h / 2, r: SAWBLOCK_SAW_R, owner: pc.owner, g: g,
            orb: { R: SAWBLOCK_R, T: per(pc, SAWBLOCK_T), p0: (pc.r % 2 ? 1 : -1) * Math.PI / 2, dir: pc.r >= 2 ? -1 : 1 } });
          break;
        case 'railsaw': rails.push({ pc: pc, owner: pc.owner, g: g }); break;
        case 'turret':
          body('solid', rect);
          turrets.push({ pid: pc.id, x: x + TILE / 2, y: y + TILE / 2, dir: pc.r, cd: 1.3 + ((pc.id || 0) % 5) * 0.35, per: per(pc, 2.16), owner: pc.owner, g: g });
          break;
        case 'bounce': pads.push({ x: x, y: y, w: w, h: h, dir: pc.r, g: g }); break;
        case 'pendulum': body('solid', pendulumBob(pc)); break;      // the rod has no hitbox
        case 'piston':
          var pg = pistonGeom(pc);
          solids.push({ kind: 'solid', x: pg.housing.x, y: pg.housing.y, w: TILE, h: TILE, owner: pc.owner, g: layout.world });   // housing is bolted down
          body('solid', pg.head);
          break;
        case 'orbit':
          for (var ok = 0; ok < 4; ok++) {                                       // every plate has its own group (and so its own phase, or whatever it was glued to)
            var og = layout.plateGroups[pc.id][ok], orc = orbitPlate(pc, ok);
            var ob = { kind: 'solid', x: orc.x, y: orc.y, w: orc.w, h: orc.h, owner: pc.owner, g: og, oneway: false };
            if (!og.isStatic) dyn.push(ob); else solids.push(ob);
          }
          break;
        case 'crumble':
          var cb = body('solid', rect, { crumble: true, st: 0, tm: 0, off: false, pid: pc.id });
          crumbles.push(cb); crumbleOf[pc.id] = cb;
          break;
        case 'tesla':
          var tz = body('solid', rect);
          teslas.push({ body: tz, x: x + TILE / 2, y: y + TILE / 2, dir: pc.r, stagger: ((pc.id || 0) * 0.61) % ZAP_OFF, owner: pc.owner, g: g, pid: pc.id });
          break;
        case 'flame':
          var nz = body('solid', rect);
          flames.push({ tAdd: 0, body: nz, x: x + TILE / 2, y: y + TILE / 2, dir: pc.r, stagger: ((pc.id || 0) * 0.53) % FLAME_OFF, owner: pc.owner, g: g, pid: pc.id });
          break;
        case 'cannon': cannons.push({ x: x + w / 2, y: y + h / 2, dir: pc.r, cd: 0, hold: 0, held: null, owner: pc.owner, g: g, pid: pc.id }); break;
        case 'dash': dashes.push({ x: x, y: y, w: w, h: h, dir: pc.r, g: g }); break;
        case 'anvil':
          if (g.hasWorld || g.pieces.length > 1) {              // slimed to something: it hangs on as a solid block that kills whatever it swings into
            var ab = body('solid', rect, { anvil: true });
            heavies.push({ b: ab, g: g, owner: pc.owner, pid: pc.id, cx: null, cy: null });
          } else {                                              // on its own it is a free body: falls when the round starts
            var fb = makeBody('anvil', pc, x, y); fb.g = g;
            bodies.push(fb); bodyOf[pc.id] = fb;
          }
          break;
        case 'gem': gems.push({ x: x + TILE / 2, y: y + TILE / 2, pid: pc.id, g: g, got: false }); break;
        case 'beachball':                                     // always a free body, centred in its 2x2 spot
          var bb = makeBody('beachball', pc, x + TILE / 2, y + TILE / 2); bb.g = g; bb.ang = 0;
          bodies.push(bb); bodyOf[pc.id] = bb;
          break;
        case 'blackhole': holes.push({ x: x + w / 2, y: y + h / 2, owner: pc.owner, g: g }); break;
        case 'goo':                                                         // no hitbox: a zone you sink through (it still glues, see buildLayout)
          layout.gooInfo[pc.id].forEach(function (gc) {                  // frozen cells turn into hard ice; the rest is goo (extra slime on a cell makes it super goo)
            if (gc.frozen) body('solid', { x: gc.c * TILE, y: gc.r * TILE, w: TILE, h: TILE });
            else zones.push({ x: gc.c * TILE, y: gc.r * TILE, w: TILE, h: TILE, g: g, owner: pc.owner, coat: 'goo', frozen: false, lvl: gc.lvl, pid: pc.id });
          });
          break;
        case 'rocket':
          var rc2 = rocketCells(pc), rear = { x: rc2.rear[0] * TILE, y: rc2.rear[1] * TILE, w: TILE, h: TILE };
          body('solid', rear);                                                // the scaffold stays
          var rk = { isBody: true, kin: true, type: 'rocket', id: 'b' + pc.id, pid: pc.id, owner: pc.owner, alive: true, state: 'wait', t: 0, t0: 0, sp: 0, r: pc.r, di: pc.r & 3,
                     cx0: rc2.front[0] * TILE + TILE / 2, cy0: rc2.front[1] * TILE + TILE / 2, g: g, vx: 0, vy: 0, dx: 0, dy: 0, onGround: false, groundObj: null, boom: false,
                     x: 0, y: 0, w: 0, h: 0, off0: 0 };
          setRocketRect(rk, rk.cx0, rk.cy0);
          bodies.push(rk); bodyOf[pc.id] = rk;
          break;
        case 'fan':
          fans.push({ body: body('solid', rect), x: x + w / 2, y: y + h / 2, dir: pc.r, owner: pc.owner, g: g, pid: pc.id });
          break;
        case 'portal':                                                  // a walk-through frame: no hitbox, just a door
          var por = { x: x, y: y, w: w, h: h, r: pc.r, g: g, owner: pc.owner, pid: pc.id, role: null, closing: false };
          portals.push(por); portalOf[pc.id] = por;
          break;
      }
    });

    layout.coats.forEach(function (sl) {
      sl.cells.forEach(function (cl) {
        if (sl.coat === 'spike') {
          conds.push({ pid: sl.pc.id, g: sl.g, owner: sl.pc.owner, cells: [[cl[0] * TILE + TILE / 2, cl[1] * TILE + TILE / 2]], insCells: [], isBody: false, motor: false, w: [], wi: [], en: false, src: null, hot: 0 });   // spikes are metal too                           // a spike coat is just a thin layer of spikes around its host cell
          spikes.push({ x: cl[0] * TILE - SPIKE_PAD, y: cl[1] * TILE - SPIKE_PAD, w: TILE + 2 * SPIKE_PAD, h: TILE + 2 * SPIKE_PAD, owner: sl.pc.owner, g: sl.g });
        } else {
          var zk = cellKey(cl[0], cl[1]);
          if (sl.coat === 'slime' && layout.gooCellSet[zk]) return;      // slime on a slime block is part of the block (super goo), not a second sticky layer
          zones.push({ lvl: layout.lvl[sl.coat][zk], x: cl[0] * TILE - SLIME_PAD, y: cl[1] * TILE - SLIME_PAD, w: TILE + 2 * SLIME_PAD, h: TILE + 2 * SLIME_PAD, g: sl.g, owner: sl.pc.owner, coat: sl.coat, frozen: !!sl.frozen[cellKey(cl[0], cl[1])] });
        }
      });
    });

    this.solids = solids; this.all = solids; this.dyn = dyn; this.spikes = spikes; this.saws = saws;
    this.crumbles = crumbles; this.crumbleOf = crumbleOf; this.flames = flames; this.flameNow = []; this.teslas = teslas; this.gems = gems; this.conds = conds; this.zapNow = []; this.zapCells = []; this.cannons = cannons; this.holes = holes; this.dashes = dashes;
    this.bodies = bodies; this.bodyOf = bodyOf; this.heavies = heavies;
    this.fans = fans; this.fanNow = []; this.portals = portals; this.portalOf = portalOf; this.portalPair = null; this.portalLast = null; this.portalNext = 0;
    this.seed = (pieces.reduce(function (a, q) { return a * 31 + (q.id || 0) * 7 + q.gx * 3 + q.gy; }, 17) >>> 0) || 1;      // portal pairs are random, but the same pieces give the same sequence (so tests repeat)
    this.ladders = ladders; this.rails = rails; this.railNow = []; this.turrets = turrets; this.pads = pads; this.zones = zones;
    layout.groups.forEach(function (g) { g.pose = poseOf(g, 0); g.prev = g.pose; });
    this._refresh(true);

    this.players = plist.map(function (pl, i) { return makePlayer(pl.id, i); });
  };

  function makePlayer(id, i) {
    return {
      id: id, x: (1.1 + (i % 6) * 0.7) * TILE, y: 19 * TILE - PH, w: PW, h: PH,
      vx: 0, vy: 0, onGround: true, groundObj: null, carrier: null, coyote: 0, jumpBuf: 0, prevJump: false, jumping: false,
      wall: 0, wallDir: 0, wallT: 0, lockT: 0, padCd: 0, stickCd: 0, clingN: null, clingT: 0, slimed: false,
      alive: true, finished: false, finishOrder: 0, finishTime: 0, cause: null, face: 1, cannon: null, cannonCd: 0, noGravT: 0, dashCd: 0, gems: 0
    };
  }
  // the lobby is a sandbox: people come and go, and everyone respawns
  /*
   * Bodies: loose physical objects (the anvil, and whatever else wants to be one later). They follow the same rules as players:
   * gravity, solids, riding the group they stand on (so a spinner carries them and tips them off), conveyors, ice, slime,
   * bounce pads, dash panels, cannons and black holes. They are not controlled, and they are solid for players.
   * Add a new kind by giving makeBody a size/mass entry and a case in the piece setup.
   */
  var BALL_SIZE = 44, BALL_PUSH_V = 190, BALL_KB = 170, BALL_KB_PUSHING = 300;                // beach ball: light, bouncy, soft (rubber)
  var BODY_KINDS = { beachball: { size: BALL_SIZE, g: 760, maxFall: 420, killV: 1e9, fric: 28, bounce: 0.66, windK: 2.4, soft: true }, anvil: { size: ANVIL_SIZE, g: ANVIL_G, maxFall: ANVIL_MAX, killV: ANVIL_KILL, fric: ANVIL_FRIC, bounce: 0.0, windK: 0.5 } };
  function makeBody(kind, pc, x, y) {
    var k = BODY_KINDS[kind], off = (TILE - k.size) / 2;
    return { isBody: true, type: kind, id: 'b' + pc.id, pid: pc.id, owner: pc.owner, alive: true, x: x + off, y: y + off, w: k.size, h: k.size, vx: 0, vy: 0,
             onGround: false, groundObj: null, carrier: null, stuck: false, padCd: 0, dashCd: 0, cannonCd: 0, cannon: null, dx: 0, dy: 0, prevVy: 0, g: null, off0: off };
  }
  function inObb(o, x, y) { var dx = x - o.cx, dy = y - o.cy, lx = dx * o.c + dy * o.s, ly = -dx * o.s + dy * o.c; return Math.abs(lx) <= o.hw && Math.abs(ly) <= o.hh; }
  var DIRV = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  function setRocketRect(b, cx, cy) {                                      // axis-aligned box around the rocket's centre, long side along its flight direction
    var vert = b.di % 2 === 0; b.w = vert ? ROCKET_A : ROCKET_L; b.h = vert ? ROCKET_L : ROCKET_A; b.x = cx - b.w / 2; b.y = cy - b.h / 2;
  }
  Sim.prototype._explode = function (b) {
    if (!b.alive) return;
    b.alive = false;
    var dv = DIRV[b.di], ex = b.x + b.w / 2 + dv[0] * ROCKET_L / 2, ey = b.y + b.h / 2 + dv[1] * ROCKET_L / 2;
    this.events.push({ type: 'boom', body: true, bid: b.id, kind: 'rocket', x: ex, y: ey, r: ROCKET_R });
    for (var i = 0; i < this.players.length; i++) {
      var p = this.players[i];
      if (!p.alive || p.finished) continue;
      var nx = Math.max(p.x, Math.min(ex, p.x + p.w)), ny = Math.max(p.y, Math.min(ey, p.y + p.h));
      if (Math.hypot(nx - ex, ny - ey) <= ROCKET_R) this.kill(p, 'rocket', b.owner);
    }
    for (i = 0; i < this.bodies.length; i++) {                              // a blast sets off a neighbouring rocket
      var o = this.bodies[i];
      if (o !== b && o.alive && o.type === 'rocket' && Math.hypot(o.x + o.w / 2 - ex, o.y + o.h / 2 - ey) <= ROCKET_R + 16) o.boom = true;
      if (o.alive && o.type === 'beachball' && Math.hypot(o.x + o.w / 2 - ex, o.y + o.h / 2 - ey) <= ROCKET_R + 22) this._pop(o);
    }
  };
  var ROCKET_EXH_L = 22, ROCKET_EXH_W = 12;                                // the exhaust flame: a small (generous) hitbox behind a flying rocket
  Sim.prototype.stepRocket = function (b, dt) {
    var i, k, ox = b.x, oy = b.y, th = b.g.pose ? b.g.pose.th : 0;
    b.t += dt;
    if (b.state === 'wait') {                                               // sits on its scaffold (and goes where the scaffold's group goes)
      b.di = (b.r + Math.round(th / (Math.PI / 2)) % 4 + 4) & 3;
      var q = applyPose(b.g.pose, b.cx0, b.cy0); setRocketRect(b, q.x, q.y);
      if (b.t >= ROCKET_DELAY) { b.state = 'fly'; b.t0 = b.t; this.bev('launch', b, { di: b.di }); }
    } else {
      b.sp = Math.min(ROCKET_V, ROCKET_ACC * (b.t - b.t0) + 40);
      var dv = DIRV[b.di]; b.x += dv[0] * b.sp * dt; b.y += dv[1] * b.sp * dt;
    }
    b.dx = b.x - ox; b.dy = b.y - oy;
    b.portalCd = Math.max(0, (b.portalCd || 0) - dt);
    this._portalRocket(b);
    var rc = { x: b.x, y: b.y, w: b.w, h: b.h }, dv2 = DIRV[b.di];
    b.exh = null;
    if (b.state === 'fly') {                                                // exhaust: burns players, pops soft things, sets off a rocket behind it
      var exv = b.di % 2 === 0;
      b.exh = exv ? { x: b.x + b.w / 2 - ROCKET_EXH_W / 2, y: dv2[1] > 0 ? b.y - ROCKET_EXH_L : b.y + b.h, w: ROCKET_EXH_W, h: ROCKET_EXH_L }
                  : { x: dv2[0] > 0 ? b.x - ROCKET_EXH_L : b.x + b.w, y: b.y + b.h / 2 - ROCKET_EXH_W / 2, w: ROCKET_EXH_L, h: ROCKET_EXH_W };
      for (i = 0; i < this.players.length; i++) { var ep = this.players[i]; if (ep.alive && !ep.finished && overlap(ep, b.exh)) this.kill(ep, 'flame', b.owner); }
      for (i = 0; i < this.bodies.length; i++) { var er = this.bodies[i]; if (er !== b && er.alive && er.kin && overlap(er, b.exh)) er.boom = true; }
    }
    if (b.boom) return this._explode(b);
    // the tip: a thin strip across the nose
    var vert = b.di % 2 === 0, cxr = b.x + b.w / 2, cyr = b.y + b.h / 2;
    var tip = vert ? { x: cxr - ROCKET_A / 2 + 2, y: cyr + dv2[1] * (ROCKET_L / 2 + 1) - 1.5, w: ROCKET_A - 4, h: 3 } : { x: cxr + dv2[0] * (ROCKET_L / 2 + 1) - 1.5, y: cyr - ROCKET_A / 2 + 2, w: 3, h: ROCKET_A - 4 };
    if (b.state === 'fly') {
      for (k = 0; k < this.solids.length; k++) { var so = this.solids[k]; if (!so.oneway && !so.off && overlap(tip, so)) return this._explode(b); }
      for (k = 0; k < this.dyn.length; k++) { var dn = this.dyn[k]; if (!dn.oneway && !dn.off && obbMtv(dn.o, tip)) return this._explode(b); }
      for (k = 0; k < this.bodies.length; k++) { var ob = this.bodies[k]; if (ob !== b && ob.alive && !(BODY_KINDS[ob.type] && BODY_KINDS[ob.type].soft) && overlap(tip, ob)) return this._explode(b); }
    }
    // anything dangerous touching it, anywhere on its body
    for (i = 0; i < this.arrows.length; i++) { var a = this.arrows[i]; if (circleHit(a.hx, a.hy, 4, rc)) { a.dead = true; return this._explode(b); } }
    for (i = 0; i < this.saws.length; i++) { var s = this.saws[i]; if (circleHit(s.cx, s.cy, s.r - 3, rc)) return this._explode(b); }
    for (i = 0; i < this.railNow.length; i++) { var rs = this.railNow[i]; if (circleHit(rs.cx, rs.cy, rs.r, rc)) return this._explode(b); }
    for (i = 0; i < this.spikes.length; i++) if (obbMtv(this.spikes[i].o, rc)) return this._explode(b);
    for (i = 0; i < this.flameNow.length; i++) { var fn = this.flameNow[i]; if (fn.on && obbMtv(fn.o, rc)) return this._explode(b); }
    for (i = 0; i < this.zapNow.length; i++) if (this.zapNow[i].on && obbMtv(this.zapNow[i].o, rc)) return this._explode(b);
    for (i = 0; i < this.zapCells.length; i++) if (this.zapCells[i].pid !== b.pid && obbMtv(this.zapCells[i].o, rc)) return this._explode(b);
    for (i = 0; i < this.bodies.length; i++) { var an = this.bodies[i]; if (an !== b && an.alive && an.type === 'anvil' && Math.hypot(an.vx, an.vy) >= ANVIL_KILL && overlap(rc, an)) return this._explode(b); }
    for (i = 0; i < this.holes.length; i++) if (Math.hypot(this.holes[i].cx - (b.x + b.w / 2), this.holes[i].cy - (b.y + b.h / 2)) < HOLE_KILL) { b.alive = false; this.bev('swallowed', b); return; }
    if (b.x < -120 || b.x > W + 120 || b.y < -140 || b.y > H + 120) b.alive = false;
  };
  Sim.prototype.stepBody = function (b, dt) {
    if (!b.alive) return;
    if (b.kin) return this.stepRocket(b, dt);
    var K = BODY_KINDS[b.type], i, m, ox = b.x, oy = b.y, all = this.solids;
    for (i = 0; i < this.bodies.length; i++) if (this.bodies[i] !== b && this.bodies[i].alive && !(K.soft && this.bodies[i].kin)) { if (all === this.solids) all = this.solids.slice(); all.push(this.bodies[i]); }
    b.portalCd = Math.max(0, (b.portalCd || 0) - dt); b.padCd = Math.max(0, b.padCd - dt); b.dashCd = Math.max(0, b.dashCd - dt); b.cannonCd = Math.max(0, b.cannonCd - dt);

    if (b.cannon) {                                                    // inside a cannon barrel: fired along its current aim
      var cn = b.cannon;
      b.x = cn.cx - b.w / 2; b.y = cn.cy - b.h / 2; b.vx = 0; b.vy = 0; b.onGround = false; b.carrier = null;
      cn.hold -= dt;
      if (cn.hold <= 0) {
        var ca = (cn.dir * 45 - 90) * Math.PI / 180 + cn.th, cdx = Math.cos(ca), cdy = Math.sin(ca);
        b.x += cdx * 22; b.y += cdy * 22; b.vx = cdx * CANNON_SPEED * 0.8; b.vy = cdy * CANNON_SPEED * 0.8;
        b.cannonCd = 0.6; b.noGravT = 0.3; cn.cd = 1.2; cn.held = null; b.cannon = null;
        this.bev('cannon', b, { ang: ca });
      }
      b.dx = b.x - ox; b.dy = b.y - oy; return;
    }
    b.noGravT = Math.max(0, (b.noGravT || 0) - dt);

    var cg = b.carrier;                                                // ride the moving group we stood on / were stuck to
    if (cg && !cg.isStatic) {
      var cx0 = b.x + b.w / 2, cy0 = b.y + b.h / 2, loc = unapplyPose(cg.prev, cx0, cy0), nw = applyPose(cg.pose, loc.x, loc.y);
      b.x += nw.x - cx0; b.y += nw.y - cy0; this._pushStatic(b);
    }

    var stuck = false, stuckG = null, iceZ = false, inGoo = false, sup = false;      // slime holds it where it hits (not its own slime, not frozen slime); ice makes it slide; goo lets it sink
    for (i = 0; i < this.zones.length; i++) {
      var z = this.zones[i];
      if (z.coat === 'goo') { if (z.g !== b.g && inObb(z.o, b.x + b.w / 2, b.y + b.h * 0.6)) { inGoo = true; stuckG = z.g; if (z.lvl >= 2) sup = true; } continue; }
      if (z.coat === 'ice' || z.frozen) { m = obbMtv(z.o, b); if (m && m.ny < -0.5) iceZ = true; continue; }
      if (z.g === b.g) continue;
      if (obbMtv(z.o, b)) { stuck = true; stuckG = z.g; }
    }
    b.stuck = stuck;

    var gobj = b.onGround ? b.groundObj : null;
    if (gobj && gobj.kind === 'conveyor') this._mx(b, gobj.dir * CONV * dt * (gobj.o ? gobj.o.c : 1) * (this.boostOf[gobj.pid] || 1), all);
    var ice = !!(gobj && gobj.kind === 'ice') || (iceZ && b.onGround);
    if (stuck) { b.vx = 0; b.vy = 0; }
    else {
      if (b.onGround) b.vx = approach(b.vx, 0, (ice ? Math.min(120, K.fric * 0.3) : K.fric) * dt);
      if (b.noGravT <= 0) b.vy = Math.min(K.maxFall, b.vy + K.g * dt);
    }
    var pdx = 0, pdy = 0;
    for (i = 0; i < this.holes.length; i++) {                           // black holes drag it in and swallow it
      var ho = this.holes[i], hx = ho.cx - (b.x + b.w / 2), hy = ho.cy - (b.y + b.h / 2), hd = Math.hypot(hx, hy);
      if (hd < HOLE_KILL) { b.alive = false; this.bev('swallowed', b); return; }
      if (hd < HOLE_R) { var pf = HOLE_PULL * (1 - hd / HOLE_R) * dt; pdx += hx / hd * pf; pdy += hy / hd * pf; }
    }
    if (inGoo) { b.vy = Math.min(b.vy, GOO_SINK * 1.3 * (sup ? 0.5 : 1)); b.vx *= Math.max(0, 1 - 6 * dt); b.onGround = false; if (stuckG && !stuckG.isStatic) b.carrier = stuckG; }
    this._wind(b, dt, K.windK || 1);
    var sv = Math.hypot(b.vx, b.vy), pvy = b.vy, pvx = b.vx;
    b.onGround = false; b.groundObj = null; b.carrier = null;
    this._mx(b, b.vx * dt + pdx, all);
    if (K.bounce && Math.abs(pvx) > 70 && Math.abs(b.vx) < 1 && !stuck) b.vx = -pvx * K.bounce;            // bounces off walls
    this._my(b, b.vy * dt + pdy, all);
    if (K.bounce && !stuck) {
      if (b.onGround && pvy > 110) { b.vy = -pvy * K.bounce; b.onGround = false; b.groundObj = null; this.bev('ballbounce', b, { v: Math.min(pvy, 420) }); }       // bounces off the floor
      else if (!b.onGround && pvy < -90 && Math.abs(b.vy) < 1) b.vy = -pvy * K.bounce;                                                        // ... and the ceiling
    }
    this._dyn(b);
    if (!b.alive) return;
    if (b.onGround && b.groundObj && b.groundObj.crumble && b.groundObj.st === 0) { b.groundObj.st = 1; b.groundObj.tm = CRUMBLE_SHAKE; }
    if (stuck && stuckG && !stuckG.isStatic && !b.carrier) b.carrier = stuckG;

    for (i = 0; i < this.pads.length; i++) {                           // bounce pads and dash panels fling it like they fling players
      var pad = this.pads[i];
      if (b.padCd <= 0 && obbMtv(pad.o, b)) {
        var ang = (pad.dir * 90 - 90) * Math.PI / 180 + (pad.g.pose ? pad.g.pose.th : 0), ddx = Math.cos(ang), ddy = Math.sin(ang);
        b.padCd = 0.4; b.onGround = false; b.vy = ddy * 640 - 260 * (1 - Math.abs(ddy));
        if (Math.abs(ddx) > 0.2) b.vx = ddx * 520;
        this.bev('bounce', b);
      }
    }
    for (i = 0; i < this.dashes.length; i++) {
      var dp = this.dashes[i];
      if (b.dashCd <= 0 && obbMtv(dp.o, b)) {
        var da = (dp.dir * 45 - 90) * Math.PI / 180 + (dp.g.pose ? dp.g.pose.th : 0);
        b.vx = Math.cos(da) * DASH_SPEED * 0.8; b.vy = Math.sin(da) * DASH_SPEED * 0.8; b.noGravT = DASH_LOCK; b.dashCd = DASH_CD; b.onGround = false;
        this.bev('dash', b, { ang: da });
      }
    }
    if (b.cannonCd <= 0) {
      var bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
      for (i = 0; i < this.cannons.length; i++) {
        var cnn = this.cannons[i];
        if (cnn.cd <= 0 && !cnn.held && Math.hypot(cnn.cx - bcx, cnn.cy - bcy) < 22) { cnn.held = b; cnn.hold = CANNON_HOLD; b.cannon = cnn; b.vx = 0; b.vy = 0; this.bev('cannon-in', b); break; }
      }
    }
    if (this._portalTry(b)) { ox = b.x; oy = b.y; }
    if (pvy > 250 && b.onGround) this.bev('thud', b, { v: pvy });       // landed hard
    b.prevVy = pvy;
    if (b.y > H + 80) { b.alive = false; return; }
    b.dx = b.x - ox; b.dy = b.y - oy;

    if (K.soft) { this._ballFx(b, dt); if (!b.alive) return; }
    // fast and heavy: whoever it overlaps dies
    var spd = Math.max(sv, Math.hypot(b.dx, b.dy) / dt);
    if (spd >= K.killV) this._crushPlayers({ x: b.x, y: b.y, w: b.w, h: b.h }, b.owner, spd);
  };
  Sim.prototype._pop = function (b) { if (!b.alive) return; b.alive = false; this.bev('pop', b); };
  // the beach ball: sharp or hot things pop it, rockets carry it, walking into it pushes it and a hard hit knocks you back
  Sim.prototype._ballFx = function (b, dt) {
    var i, rc = { x: b.x, y: b.y, w: b.w, h: b.h }, bcx = b.x + b.w / 2;
    b.ang = (b.ang || 0) + (b.vx / (b.w / 2)) * dt;
    for (i = 0; i < this.saws.length; i++) { var sw = this.saws[i]; if (circleHit(sw.cx, sw.cy, sw.r - 3, rc)) return this._pop(b); }
    for (i = 0; i < this.railNow.length; i++) { var rs = this.railNow[i]; if (circleHit(rs.cx, rs.cy, rs.r, rc)) return this._pop(b); }
    for (i = 0; i < this.spikes.length; i++) if (obbMtv(this.spikes[i].o, rc)) return this._pop(b);
    for (i = 0; i < this.flameNow.length; i++) { var fn = this.flameNow[i]; if (fn.on && obbMtv(fn.o, rc)) return this._pop(b); }
    for (i = 0; i < this.bodies.length; i++) { var rx = this.bodies[i]; if (rx.alive && rx.exh && overlap(rc, rx.exh)) return this._pop(b); }
    for (i = 0; i < this.bodies.length; i++) {
      var o = this.bodies[i]; if (o === b || !o.alive) continue;
      if (o.type === 'anvil' && Math.hypot(o.vx, o.vy) >= ANVIL_KILL && overlap(rc, o)) return this._pop(b);
      if (o.kin && o.state === 'fly' && overlap(rc, o)) {                      // a flying rocket shoves it: the nose pushes it along ahead, a flank just brushes it aside (nothing explodes)
        var dv = DIRV[o.di], sp = o.sp || ROCKET_V, ocx = o.x + o.w / 2, ocy = o.y + o.h / 2, bcy = b.y + b.h / 2;
        var along = (bcx - ocx) * dv[0] + (bcy - ocy) * dv[1], half = (dv[0] ? o.w : o.h) / 2;
        var pov = dv[0] ? Math.min(b.y + b.h, o.y + o.h) - Math.max(b.y, o.y) : Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x);     // how squarely they overlap
        if (pov < 10) { /* just a graze: the rocket slips past */ }
        else if (along > half - 6) {                                                // in front of the nose: sit just ahead of it and travel with it
          if (dv[0]) b.x = dv[0] > 0 ? o.x + o.w : o.x - b.w; else b.y = dv[1] > 0 ? o.y + o.h : o.y - b.h;
          if (dv[0]) { if (b.vx * dv[0] < sp) b.vx = dv[0] * sp; } else if (b.vy * dv[1] < sp) b.vy = dv[1] * sp;
          b.onGround = false; b.groundObj = null;
        } else {                                                               // alongside: get pushed out sideways
          var sx = dv[0] ? 0 : (bcx > ocx ? 1 : -1), sy = dv[0] ? (bcy > ocy ? 1 : -1) : 0;
          if (sx) b.x = sx > 0 ? o.x + o.w : o.x - b.w; else b.y = sy > 0 ? o.y + o.h : o.y - b.h;
          b.vx += sx * 140; b.vy += sy * 140; b.onGround = false; b.groundObj = null;
        }
      }
    }
    for (i = 0; i < this.players.length; i++) {
      var p = this.players[i];
      if (!p.alive || p.finished || p.cannon) continue;
      if (!(p.x + p.w >= b.x - 2.5 && p.x <= b.x + b.w + 2.5 && p.y + p.h > b.y + 8 && p.y < b.y + b.h - 6)) continue;
      var pcx = p.x + p.w / 2, d = bcx > pcx ? 1 : -1, pushing = (p.inAx || 0) * d > 0.3, closing = (p.vx - b.vx) * d;
      var toward = -d * b.vx;                                                 // how fast the ball is travelling at the player
      if (toward > 120 && closing > (pushing ? BALL_KB_PUSHING : BALL_KB) && this.t - (p.ballT || -9) > 0.45) {
        p.ballT = this.t;                                                     // hit hard and not shoving it away: knocked back
        p.vx = -d * Math.min(460, 180 + (closing - BALL_KB) * 0.8); p.vy = Math.min(p.vy, -PUSH_POP); p.onGround = false; p.groundObj = null; p.climbing = false; p.jumping = false;
        p.lockT = Math.max(p.lockT || 0, PUSH_STUN); p.pushedT = PUSH_STUN; p.face = d;
        b.vx = -b.vx * 0.35;
        this.ev('push', p, { to: p.id, dir: -d, tx: pcx, ty: p.y + p.h / 2 });
      } else if (pushing && closing > -40) {                                  // walking into it rolls it away
        b.vx = approach(b.vx, d * BALL_PUSH_V, 1500 * dt);
      }
    }
  };
  // anything heavy and fast kills players it overlaps (a small inset so standing on it is safe)
  Sim.prototype._crushPlayers = function (rc, owner, spd) {
    for (var i = 0; i < this.players.length; i++) {
      var p = this.players[i];
      if (!p.alive || p.finished) continue;
      if (overlap({ x: p.x + 3, y: p.y + 3, w: p.w - 6, h: p.h - 6 }, rc)) this.kill(p, 'anvil', owner);
    }
  };
  // a body event (no player involved): the host turns these into dust, sparks and shakes
  Sim.prototype.bev = function (type, b, extra) {
    var e = { type: type, body: true, bid: b.id, kind: b.type, x: b.x + b.w / 2, y: b.y + b.h / 2 };
    if (extra) for (var k in extra) e[k] = extra[k];
    this.events.push(e);
  };
  // anvils hanging off a slimed group: deadly while they are moving fast enough
  Sim.prototype._heavies = function (dt) {
    for (var i = 0; i < this.heavies.length; i++) {
      var h = this.heavies[i], b = h.b, cx = b.o ? b.o.cx : b.x + b.w / 2, cy = b.o ? b.o.cy : b.y + b.h / 2;
      if (h.cx != null && dt > 0 && Math.hypot(cx - h.cx, cy - h.cy) / dt >= ANVIL_KILL) {
        for (var k = 0; k < this.players.length; k++) {
          var p = this.players[k];
          if (!p.alive || p.finished) continue;
          var pr = { x: p.x + 3, y: p.y + 3, w: p.w - 6, h: p.h - 6 };
          if (b.o ? obbMtv(b.o, pr) : overlap(pr, b)) this.kill(p, 'anvil', h.owner);
        }
      }
      h.cx = cx; h.cy = cy;
    }
  };
  Sim.prototype.addPlayer = function (id) { var p = makePlayer(id, this.players.length); this.players.push(p); return p; };
  Sim.prototype.removePlayer = function (id) { this.players = this.players.filter(function (p) { return p.id !== id; }); };
  Sim.prototype.respawn = function (p) {
    var i = Math.max(0, this.players.indexOf(p)), fresh = makePlayer(p.id, i);
    Object.keys(p).forEach(function (k) { if (!(k in fresh)) delete p[k]; });
    Object.keys(fresh).forEach(function (k) { p[k] = fresh[k]; });
  };

  // recompute every moving thing for the current time t
  Sim.prototype._refresh = function (init) {
    var t = this.t, gs = this.layout.groups, i;
    if (!init) for (i = 0; i < gs.length; i++) { if (!gs[i].isStatic) { gs[i].prev = gs[i].pose; gs[i].pose = poseOf(gs[i], t); } }
    function upd(list) {
      for (var k = 0; k < list.length; k++) { var it = list[k]; if (it.g.isStatic && it.o) continue; it.o = makeObb(it, it.g.pose); }
    }
    upd(this.portals); upd(this.dyn); upd(this.spikes); upd(this.zones); upd(this.pads); upd(this.dashes); upd(this.ladders);
    for (i = 0; i < this.saws.length; i++) { var s = this.saws[i], lx = s.x, ly = s.y;
      if (s.orb) { var ph = s.orb.p0 + s.orb.dir * 2 * Math.PI * (t + (s.tAdd || 0)) / s.orb.T; lx += s.orb.R * Math.cos(ph); ly += s.orb.R * Math.sin(ph); }
      var q = applyPose(s.g.pose, lx, ly); s.cx = q.x; s.cy = q.y; }
    for (i = 0; i < this.turrets.length; i++) {
      var tu = this.turrets[i], q2 = applyPose(tu.g.pose, tu.x, tu.y);
      tu.cx = q2.x; tu.cy = q2.y; tu.th = tu.g.pose ? tu.g.pose.th : 0;
    }
    for (i = 0; i < this.cannons.length; i++) {
      var cn = this.cannons[i], q3 = applyPose(cn.g.pose, cn.x, cn.y);
      cn.cx = q3.x; cn.cy = q3.y; cn.th = cn.g.pose ? cn.g.pose.th : 0;
    }
    for (i = 0; i < this.holes.length; i++) {
      var ho = this.holes[i], q4 = applyPose(ho.g.pose, ho.x, ho.y);
      ho.cx = q4.x; ho.cy = q4.y;
    }
    for (i = 0; i < this.flames.length; i++) {
      var fl = this.flames[i], q5 = applyPose(fl.g.pose, fl.x, fl.y);
      fl.cx = q5.x; fl.cy = q5.y; fl.th = fl.g.pose ? fl.g.pose.th : 0;
    }
    for (i = 0; i < this.portals.length; i++) { var po = this.portals[i]; po.ang = po.r * Math.PI / 2 + (po.g.pose ? po.g.pose.th : 0); }
    this.railNow = this.rails.map(function (r) {
      var a = dynamicPos(r.pc, t), w = applyPose(r.g.pose, a.cx, a.cy);
      return { cx: w.x, cy: w.y, r: a.r, owner: r.owner };
    });
  };

  Sim.prototype.ev = function (type, p, extra) {
    var e = { type: type, id: p.id, x: p.x + p.w / 2, y: p.y + p.h / 2 };
    if (extra) for (var k in extra) e[k] = extra[k];
    this.events.push(e);
  };

  Sim.prototype.kill = function (p, type, owner) {
    if (!p.alive) return;
    if (p.isBody) { p.alive = false; this.bev('crushed', p); return; }
    p.alive = false; p.cause = { type: type, owner: owner || 0 };
    this.ev('death', p, { cause: type, owner: owner || 0 });
  };

  Sim.prototype.step = function (dt, inputs) {
    this.dtLast = dt;
    this.t += dt;
    this._refresh(false);
    this._portalTick();
    var i;

    this._world(dt);

    // turrets fire along their CURRENT angle, so one glued to a spinner sweeps every direction
    for (i = 0; i < this.turrets.length; i++) {
      var tu = this.turrets[i];
      tu.cd -= dt * (this.boostOf[tu.pid] || 1);
      if (tu.cd <= 0) {
        tu.cd = tu.per;
        var ang = (tu.dir * 90 - 90) * Math.PI / 180 + tu.th, dx = Math.cos(ang), dy = Math.sin(ang), sp = 380;
        this.arrows.push({
          x: tu.cx + dx * (TILE / 2 + 8), y: tu.cy + dy * (TILE / 2 + 8),
          vx: dx * sp, vy: dy * sp, ang: ang, owner: tu.owner, hx: 0, hy: 0
        });
      }
    }
    for (i = this.arrows.length - 1; i >= 0; i--) {
      var a = this.arrows[i];
      a.x += a.vx * dt; a.y += a.vy * dt; if (a.pcd) a.pcd = Math.max(0, a.pcd - dt);
      a.hx = a.x + Math.cos(a.ang) * 7; a.hy = a.y + Math.sin(a.ang) * 7;
      this._portalArrow(a);
      var dead = a.dead, k;
      for (k = 0; k < this.solids.length && !dead; k++) {
        var so = this.solids[k];
        if (!so.oneway && !so.off && circleHit(a.hx, a.hy, 3, so)) dead = true;
      }
      for (k = 0; k < this.bodies.length && !dead; k++) if (this.bodies[k].alive && circleHit(a.hx, a.hy, 3, this.bodies[k])) { dead = true; if (this.bodies[k].type === 'rocket') this.bodies[k].boom = true; else if (this.bodies[k].type === 'beachball') this._pop(this.bodies[k]); }
      for (k = 0; k < this.dyn.length && !dead; k++) if (!this.dyn[k].oneway && !this.dyn[k].off && circleObb(a.hx, a.hy, 3, this.dyn[k].o)) dead = true;
      if (a.x < -80 || a.x > W + 80 || a.y < -80 || a.y > H + 80) dead = true;
      if (dead) this.arrows.splice(i, 1);
    }

    for (i = 0; i < this.bodies.length; i++) this.stepBody(this.bodies[i], dt);
    this._heavies(dt);
    this.all = this.bodies.length ? this.solids.concat(this.bodies.filter(function (b) { return b.alive; })) : this.solids;   // bodies are solid for players too
    for (i = 0; i < this.players.length; i++) {
      var p = this.players[i];
      if (!p.alive || p.finished) continue;
      this.stepPlayer(p, (inputs && inputs[p.id]) || {}, dt);
    }
  };

  // crumbling platforms, flame jets, cannon cooldowns
  Sim.prototype._world = function (dt) {
    var i, k, b, p;
    for (i = 0; i < this.crumbles.length; i++) {
      b = this.crumbles[i];
      if (b.st === 1) { b.tm -= dt; if (b.tm <= 0) { b.st = 2; b.off = true; b.tm = CRUMBLE_GONE; } }
      else if (b.st === 2) {
        b.tm -= dt;
        if (b.tm <= 0) {                                   // comes back once nobody is standing in its space
          var blocked = false;
          for (k = 0; k < this.players.length && !blocked; k++) {
            p = this.players[k];
            if (p.alive && !p.finished && (b.o ? obbMtv(b.o, p) : overlap(p, b))) blocked = true;
          }
          if (!blocked) { b.st = 0; b.off = false; }
        }
      }
    }
    for (i = 0; i < this.cannons.length; i++) this.cannons[i].cd = Math.max(0, this.cannons[i].cd - dt);

    var t = this.t, now = [];
    for (i = 0; i < this.flames.length; i++) {
      var f = this.flames[i], tt = (t + f.tAdd + f.stagger) % FLAME_CYCLE;
      var on = tt >= FLAME_OFF + FLAME_WARN, warn = tt >= FLAME_OFF && !on;
      var ang = (f.dir * 90 - 90) * Math.PI / 180 + f.th, dx = Math.cos(ang), dy = Math.sin(ang);
      var len = FLAME_LEN;
      for (var d = TILE / 2; d <= TILE / 2 + FLAME_LEN; d += 4) {                     // flames stop at the first solid they meet
        var qx = f.cx + dx * d, qy = f.cy + dy * d, hit = false, probe = { x: qx - 2, y: qy - 2, w: 4, h: 4 };
        for (k = 0; k < this.solids.length && !hit; k++) { b = this.solids[k]; if (b !== f.body && !b.oneway && !b.off && overlap(probe, b)) hit = true; }
        for (k = 0; k < this.dyn.length && !hit; k++) { b = this.dyn[k]; if (b !== f.body && !b.oneway && !b.off && obbMtv(b.o, probe)) hit = true; }
        if (hit) { len = d - TILE / 2; break; }
      }
      var st = { x: f.cx, y: f.cy, ang: ang, len: len, on: on, warn: warn, owner: f.owner, pid: f.pid };
      st.o = { cx: f.cx + dx * (TILE / 2 + len / 2), cy: f.cy + dy * (TILE / 2 + len / 2), hw: len / 2, hh: 11, c: dx, s: dy };
      now.push(st);
    }
    this.flameNow = now;
    this._electric();
    this._fans();
  };
  // tesla coils: a bolt (stopped by the first solid, like a flame). If it reaches metal, that metal is electric, and so is any metal touching it.
  Sim.prototype._electric = function () {
    var t = this.t, i, j, k, b, c, conds = this.conds, now = [], hits = [];
    for (i = 0; i < conds.length; i++) {
      c = conds[i]; c.w = []; c.wi = []; c.en = false; c.src = null;
      if (c.isBody) { var bd = this.bodyOf[c.pid]; if (bd && bd.alive) c.w.push({ cx: bd.x + bd.w / 2, cy: bd.y + bd.h / 2, hw: 16, hh: 16, c: 1, s: 0 }); continue; }
      var th = c.g.pose ? c.g.pose.th : 0, cs = Math.cos(th), sn = Math.sin(th);
      for (j = 0; j < c.cells.length; j++) { var q = applyPose(c.g.pose, c.cells[j][0], c.cells[j][1]); c.w.push({ cx: q.x, cy: q.y, hw: 17, hh: 17, c: cs, s: sn }); }
      for (j = 0; j < c.insCells.length; j++) { var qi = applyPose(c.g.pose, c.insCells[j][0], c.insCells[j][1]); c.wi.push({ cx: qi.x, cy: qi.y, hw: 17, hh: 17, c: cs, s: sn }); }
    }
    for (i = 0; i < this.teslas.length; i++) {
      var f = this.teslas[i], q5 = applyPose(f.g.pose, f.x, f.y), th5 = f.g.pose ? f.g.pose.th : 0;
      var tt = (t + f.stagger) % ZAP_CYCLE, on = tt >= ZAP_OFF + ZAP_WARN, warn = tt >= ZAP_OFF && !on;
      var ang = (f.dir * 90 - 90) * Math.PI / 180 + th5, dx = Math.cos(ang), dy = Math.sin(ang), len = ZAP_LEN, hitC = null;
      if (on || warn) {
        for (var d = TILE / 2; d <= TILE / 2 + ZAP_LEN && !hitC; d += 4) {
          var qx = q5.x + dx * d, qy = q5.y + dy * d, hit = false, probe = { x: qx - 2, y: qy - 2, w: 4, h: 4 };
          for (j = 0; j < conds.length && !hitC; j++) for (k = 0; k < conds[j].w.length; k++) if (inObb(conds[j].w[k], qx, qy)) { hitC = conds[j]; break; }
          if (hitC) { len = d - TILE / 2 + 4; break; }
          for (j = 0; j < conds.length && !hit; j++) for (k = 0; k < conds[j].wi.length; k++) if (inObb(conds[j].wi[k], qx, qy)) { hit = true; break; }     // insulated: the bolt just stops
          for (k = 0; k < this.solids.length && !hit; k++) { b = this.solids[k]; if (b !== f.body && !b.oneway && !b.off && overlap(probe, b)) hit = true; }
          for (k = 0; k < this.dyn.length && !hit; k++) { b = this.dyn[k]; if (b !== f.body && !b.oneway && !b.off && obbMtv(b.o, probe)) hit = true; }
          if (hit) { len = d - TILE / 2; break; }
        }
      }
      var st = { x: q5.x, y: q5.y, ang: ang, len: len, on: on, warn: warn, owner: f.owner, pid: f.pid, hitC: !!hitC };
      st.o = { cx: q5.x + dx * (TILE / 2 + len / 2), cy: q5.y + dy * (TILE / 2 + len / 2), hw: len / 2, hh: 9, c: dx, s: dy };
      now.push(st);
      if (on && hitC) { hitC.en = true; hitC.src = f.owner; hits.push(hitC); }
    }
    this.zapNow = now;
    var queue = [], out = [];                                           // spread: a piece conducts as one unit, metal conducts to metal it touches, and an open portal passes it to its other end
    function mark(o2, src) { if (o2.en) return; o2.en = true; o2.src = src; queue.push(o2); }
    var pp = this.portalPair, pA = pp ? this.portals[pp[0]] : null, pB = pp ? this.portals[pp[1]] : null;
    hits.forEach(function (h) { var sr = h.src; h.en = false; mark(h, sr); });
    while (queue.length) {
      var cu = queue.pop();
      for (j = 0; j < conds.length; j++) {
        var ot = conds[j]; if (ot.en) continue;
        var touch = ot.pid === cu.pid || (pA && ((cu.pid === pA.pid && ot.pid === pB.pid) || (cu.pid === pB.pid && ot.pid === pA.pid)));
        for (k = 0; k < cu.w.length && !touch; k++) for (var m2 = 0; m2 < ot.w.length; m2++) {
          var ax = Math.abs(cu.w[k].cx - ot.w[m2].cx), ay = Math.abs(cu.w[k].cy - ot.w[m2].cy);
          if (ax < 35 && ay < 35 && Math.min(ax, ay) < 20) { touch = true; break; }
        }
        if (touch) mark(ot, cu.src);
      }
    }
    for (i = 0; i < conds.length; i++) if (conds[i].en) for (j = 0; j < conds[i].w.length; j++) out.push({ o: conds[i].w[j], pid: conds[i].pid, owner: conds[i].src });
    this.zapCells = out;
    var dt = this.dtLast || 1 / 60, seenG = {};                          // overclock: energised machines run faster for a moment after the current stops
    for (i = 0; i < conds.length; i++) {
      c = conds[i]; c.hot = c.en ? OVER_HOT : Math.max(0, c.hot - dt);
      var cur = this.boostOf[c.pid] || 1; cur += ((c.hot > 0 ? OVER_K : 1) - cur) * Math.min(1, dt * 6); if (cur < 1.001) cur = 1;
      this.boostOf[c.pid] = cur;
      if (c.motor && cur > 1 && !seenG[c.g.id]) { seenG[c.g.id] = 1; c.g.tAdd = (c.g.tAdd || 0) + dt * (cur - 1); }
    }
    for (i = 0; i < this.flames.length; i++) { var fq = this.flames[i]; fq.tAdd += dt * ((this.boostOf[fq.pid] || 1) - 1); }
    for (i = 0; i < this.saws.length; i++) { var sw = this.saws[i]; if (sw.pid) sw.tAdd = (sw.tAdd || 0) + dt * ((this.boostOf[sw.pid] || 1) - 1); }
  };
  // fans: two 1-tile lanes of wind, each stopped by the first solid it meets (like flames), up to 3 tiles
  Sim.prototype._fans = function () {
    var out = [], i, k, j, b;
    for (i = 0; i < this.fans.length; i++) {
      var f = this.fans[i], th = f.g.pose ? f.g.pose.th : 0, q = applyPose(f.g.pose, f.x, f.y), ang = (f.dir * 90 - 90) * Math.PI / 180 + th;
      var dx = Math.cos(ang), dy = Math.sin(ang), tx = -dy, ty = dx;
      for (var lane = -1; lane <= 1; lane += 2) {
        var ox = q.x + dx * TILE / 2 + tx * lane * TILE / 2, oy = q.y + dy * TILE / 2 + ty * lane * TILE / 2, len = FAN_LEN;
        for (var d = 2; d <= FAN_LEN; d += 4) {
          var px = ox + dx * d, py = oy + dy * d, hit = false, probe = { x: px - 2, y: py - 2, w: 4, h: 4 };
          for (k = 0; k < this.solids.length && !hit; k++) { b = this.solids[k]; if (b !== f.body && !b.oneway && !b.off && overlap(probe, b)) hit = true; }
          for (k = 0; k < this.dyn.length && !hit; k++) { b = this.dyn[k]; if (b !== f.body && !b.oneway && !b.off && obbMtv(b.o, probe)) hit = true; }
          if (hit) { len = Math.max(0, d - 2); break; }
        }
        out.push({ x: ox, y: oy, ang: ang, dx: dx, dy: dy, len: len, pid: f.pid, lane: lane, o: { cx: ox + dx * len / 2, cy: oy + dy * len / 2, hw: len / 2, hh: TILE / 2, c: dx, s: dy } });
      }
    }
    this.fanNow = out;
  };
  // wind accelerates whatever is inside a lane along it, up to FAN_VMAX (k scales it for heavy things)
  Sim.prototype._wind = function (e, dt, k) {
    for (var i = 0; i < this.fanNow.length; i++) {
      var l = this.fanNow[i];
      if (l.len < 4 || !obbMtv(l.o, e)) continue;
      var va = e.vx * l.dx + e.vy * l.dy;
      var bk = this.boostOf[l.pid] || 1;
      if (va < FAN_VMAX * k * bk) { var dv = Math.min(FAN_ACC * k * bk * dt, FAN_VMAX * k * bk - va); e.vx += l.dx * dv; e.vy += l.dy * dv; if (l.dy < -0.3) e.windUp = 0.1; }
    }
  };
  Sim.prototype.rand = function () {                                   // small seeded generator (mulberry32)
    var a = (this.seed = (this.seed + 0x6D2B79F5) >>> 0), t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // portals: with two or more on the table the game links two at random, and swaps to a different pair every PORTAL_T seconds
  Sim.prototype._portalTick = function () {
    var n = this.portals.length, i;
    if (n < 2) { this.portalPair = null; for (i = 0; i < n; i++) { this.portals[i].role = null; this.portals[i].closing = false; } return; }
    if (!this.portalPair || this.t >= this.portalNext) {
      var pairs = [], last = this.portalLast, j;
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) pairs.push([i, j]);
      var cand = pairs.filter(function (q) { return !last || q[0] !== last[0] || q[1] !== last[1]; });
      if (!cand.length) cand = pairs;                                   // only one pair exists: it stays
      var ch = cand[(this.rand() * cand.length) | 0];
      this.portalPair = ch; this.portalLast = ch; this.portalNext = this.t + PORTAL_T;
      this.events.push({ type: 'portal-open', body: true, a: ch[0], b: ch[1] });
    }
    for (i = 0; i < n; i++) { var po = this.portals[i]; po.role = i === this.portalPair[0] ? 'a' : i === this.portalPair[1] ? 'b' : null; po.closing = !!po.role && this.portalNext - this.t < PORTAL_WARN; }
  };
  // how fast a point of a (moving or spinning) door is going, from how its group moved in the last step
  Sim.prototype._doorVel = function (D, x, y) {
    var g = D.g;
    if (g.isStatic || !g.prev || !(this.dtLast > 0)) return { x: 0, y: 0 };
    var q = unapplyPose(g.pose, x, y), was = applyPose(g.prev, q.x, q.y);
    return { x: (x - was.x) / this.dtLast, y: (y - was.y) / this.dtLast };
  };
  /*
   * The portal maths, for anything with a position and a velocity (players, loose bodies, arrows, rockets).
   * Works at any door angle, including doors that are turning right now:
   *  - velocity is taken relative to the entry door (so a door spinning into you adds its own speed),
   *  - split into "through the door" and "along the door", and rebuilt on the exit door's axes (any angle),
   *  - the exit door's own motion is added back on.
   * `half(dx, dy)` is how far the thing reaches along a direction, so it comes out clear of the frame.
   * Returns the new centre and velocity, or null if the point is not inside an open door.
   */
  Sim.prototype._portalCross = function (cx, cy, vx, vy, half) {
    var pr = this.portalPair;
    if (!pr) return null;
    for (var k = 0; k < 2; k++) {
      var A = this.portals[pr[k]], B = this.portals[pr[1 - k]], o = A.o;
      var dx = cx - o.cx, dy = cy - o.cy, lx = dx * o.c + dy * o.s, ly = -dx * o.s + dy * o.c;
      if (Math.abs(lx) > o.hw || Math.abs(ly) > o.hh) continue;
      var va = this._doorVel(A, cx, cy), rx = vx - va.x, ry = vy - va.y;
      var ax = Math.cos(A.ang), ay = Math.sin(A.ang), atx = -ay, aty = ax, bx = Math.cos(B.ang), by = Math.sin(B.ang), btx = -by, bty = bx;
      var vn = rx * ax + ry * ay, vt = rx * atx + ry * aty, off = dx * ax + dy * ay;
      var sgn = Math.abs(vn) > 20 ? (vn > 0 ? 1 : -1) : (off > 0 ? -1 : 1);
      var out = sgn * Math.max(Math.abs(vn), PORTAL_MINV), lat = clamp(dx * atx + dy * aty, -(TILE - 8), TILE - 8);
      var dist = TILE / 2 + half(bx, by) + 2, nx = B.o.cx + bx * sgn * dist + btx * lat, ny = B.o.cy + by * sgn * dist + bty * lat;
      var vb = this._doorVel(B, nx, ny);
      return { x: nx, y: ny, vx: bx * out + btx * vt + vb.x, vy: by * out + bty * vt + vb.y, inX: cx, inY: cy, inAng: A.ang, outAng: B.ang };
    }
    return null;
  };
  // players and loose bodies step through; they come out of the other door travelling the same way through it
  Sim.prototype._portalTry = function (e) {
    if (!this.portalPair || (e.portalCd || 0) > 0) return false;
    var cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    var res = this._portalCross(cx, cy, e.vx, e.vy, function (bx, by) { return Math.abs(bx) * e.w / 2 + Math.abs(by) * e.h / 2; });
    if (!res) return false;
    this.pev('portal-in', e, { x: res.inX, y: res.inY, ang: res.inAng });
    e.x = res.x - e.w / 2; e.y = res.y - e.h / 2; e.vx = res.vx; e.vy = res.vy;
    e.onGround = false; e.groundObj = null; e.carrier = null; e.portalCd = PORTAL_CD; e.climbing = false; e.jumping = false; e.coyote = 0; e.stickCd = 0.3;
    if (e.noGravT !== undefined && !e.isBody) e.noGravT = 0;
    if (!e.isBody && Math.abs(e.vx) > 1) e.face = e.vx > 0 ? 1 : -1;
    this._pushStatic(e);
    this.pev('portal-out', e, { ang: res.outAng });
    return true;
  };
  // an arrow in flight (its head is the point that counts); it keeps its speed and comes out pointing along the exit door
  Sim.prototype._portalArrow = function (a) {
    if (!this.portalPair || (a.pcd || 0) > 0) return;
    var res = this._portalCross(a.hx, a.hy, a.vx, a.vy, function () { return 8; });
    if (!res) return;
    var sp = Math.hypot(a.vx, a.vy), nsp = Math.hypot(res.vx, res.vy) || 1;
    a.vx = res.vx / nsp * sp; a.vy = res.vy / nsp * sp; a.ang = Math.atan2(a.vy, a.vx);
    a.hx = res.x; a.hy = res.y; a.x = a.hx - Math.cos(a.ang) * 7; a.y = a.hy - Math.sin(a.ang) * 7; a.pcd = PORTAL_CD;
    this.events.push({ type: 'portal-in', body: true, x: res.inX, y: res.inY }); this.events.push({ type: 'portal-out', body: true, x: res.x, y: res.y });
  };
  // a rocket flies straight, so it leaves the exit door along the nearest of its four directions
  Sim.prototype._portalRocket = function (b) {
    if (!this.portalPair || (b.portalCd || 0) > 0 || b.state !== 'fly') return false;
    var dv = DIRV[b.di], cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    var res = this._portalCross(cx, cy, dv[0] * b.sp, dv[1] * b.sp, function () { return ROCKET_L / 2; });
    if (!res) return false;
    var ang = Math.atan2(res.vy, res.vx);
    b.di = ((Math.round(ang / (Math.PI / 2)) + 1) % 4 + 4) % 4;
    b.sp = clamp(Math.hypot(res.vx, res.vy), 120, ROCKET_V);
    var nd = DIRV[b.di]; setRocketRect(b, res.x + nd[0] * 4, res.y + nd[1] * 4);
    b.portalCd = PORTAL_CD; b.dx = 0; b.dy = 0;
    this.bev('portal-in', b, { x: res.inX, y: res.inY }); this.bev('portal-out', b);
    return true;
  };
  Sim.prototype.pev = function (type, e, extra) { if (e.isBody) this.bev(type, e, extra); else this.ev(type, e, extra); };

  // push the player out of static solids along the shallowest axis
  Sim.prototype._pushStatic = function (p) {
    var pushed = false;
    for (var i = 0; i < this.solids.length; i++) {
      var s = this.solids[i];
      if (s.oneway || s.off || !overlap(p, s)) continue;
      var l = p.x + p.w - s.x, r = s.x + s.w - p.x, u = p.y + p.h - s.y, d = s.y + s.h - p.y, mn = Math.min(l, r, u, d);
      if (mn === u) { p.y = s.y - p.h; if (p.vy > 0) p.vy = 0; p.onGround = true; p.groundObj = s; }
      else if (mn === d) { p.y = s.y + s.h; if (p.vy < 0) p.vy = 0; }
      else if (mn === l) { p.x = s.x - p.w; p.vx = 0; }
      else { p.x = s.x + s.w; p.vx = 0; }
      pushed = true;
    }
    return pushed;
  };

  // resolve against moving (oriented) bodies; squeezed between a body and a wall = crushed
  Sim.prototype._dyn = function (p) {
    var dyn = this.dyn, i, it, b, m, moved;
    if (!dyn.length) return;
    for (it = 0; it < 3; it++) {
      moved = false;
      for (i = 0; i < dyn.length; i++) {
        b = dyn[i]; if (b.off) continue;
        m = obbMtv(b.o, p);
        if (!m) continue;
        if (b.oneway && (!(m.ny < -0.5) || m.d > 12 || p.vy < -60)) continue;
        if (m.ny < -0.55) {                                   // floor-like: lift straight up so slopes don't slide us
          p.y -= m.d / -m.ny;
          if (p.vy > 0) p.vy = 0;
          p.onGround = true; p.groundObj = b;
          if (!b.g.isStatic) p.carrier = b.g;
        } else {
          p.x += m.nx * m.d; p.y += m.ny * m.d;
          var vn = p.vx * m.nx + p.vy * m.ny;
          if (vn < 0) { p.vx -= vn * m.nx; p.vy -= vn * m.ny; }
        }
        moved = true;
      }
      if (this._pushStatic(p)) moved = true;
      if (!moved) break;
    }
    for (i = 0; i < dyn.length; i++) {
      b = dyn[i];
      if (b.oneway || b.off) continue;
      m = obbMtv(b.o, p);
      if (m && m.d > 5) { this.kill(p, 'crush', b.owner); return; }
    }
  };

  Sim.prototype._mx = function (p, dx, all) {
    if (!dx) return;
    p.x += dx;
    for (var i = 0; i < all.length; i++) {
      var s = all[i];
      if (s.oneway || s.off) continue;
      if (overlap(p, s)) { p.x = dx > 0 ? s.x - p.w : s.x + s.w; p.vx = 0; }
    }
  };
  Sim.prototype._my = function (p, dy, all) {
    var prevBottom = p.y + p.h;
    p.y += dy;
    for (var i = 0; i < all.length; i++) {
      var s = all[i];
      if (s.off || !overlap(p, s)) continue;
      if (s.oneway) {
        if (dy > 0 && prevBottom <= s.y + 0.5) { p.y = s.y - p.h; p.vy = 0; p.onGround = true; p.groundObj = s; }
        continue;
      }
      if (dy > 0) { p.y = s.y - p.h; p.vy = 0; p.onGround = true; p.groundObj = s; }
      else if (dy < 0) { p.y = s.y + s.h; p.vy = 0; }
    }
  };
  Sim.prototype._probe = function (p, side) {
    var rc = { x: side < 0 ? p.x - 2 : p.x + p.w, y: p.y + 3, w: 2, h: p.h - 6 }, i;
    for (i = 0; i < this.solids.length; i++) if (!this.solids[i].oneway && !this.solids[i].off && overlap(rc, this.solids[i])) return this.solids[i];
    for (i = 0; i < this.dyn.length; i++) if (!this.dyn[i].oneway && !this.dyn[i].off && obbMtv(this.dyn[i].o, rc)) return this.dyn[i];
    for (i = 0; i < this.bodies.length; i++) if (this.bodies[i].alive && overlap(rc, this.bodies[i])) return this.bodies[i];     // loose bodies (and rockets) can be hugged too
    return null;
  };

  // loose bodies shove players out of themselves along the shortest way (a rocket flying into you carries you along; land on one and you stand on it)
  Sim.prototype._pushBodies = function (p) {
    for (var i = 0; i < this.bodies.length; i++) {
      var b = this.bodies[i];
      if (!b.alive || !overlap(p, b)) continue;
      var ox = Math.min(p.x + p.w - b.x, b.x + b.w - p.x), oy = Math.min(p.y + p.h - b.y, b.y + b.h - p.y);
      if (ox < oy) { p.x += p.x + p.w / 2 < b.x + b.w / 2 ? -ox : ox; p.vx = 0; }
      else if (p.y + p.h / 2 < b.y + b.h / 2) { p.y -= oy; if (p.vy > 0) p.vy = 0; p.onGround = true; p.groundObj = b; }
      else { p.y += oy; if (p.vy < 0) p.vy = 0; }
    }
    this._pushStatic(p);
  };

  // is the player's head against the underside of a horizontal conveyor?
  Sim.prototype._probeUp = function (p) {
    var rc = { x: p.x + 2, y: p.y - 2, w: p.w - 4, h: 2 }, i;
    for (i = 0; i < this.solids.length; i++) { var b = this.solids[i]; if (b.kind === 'conveyor' && b.dir && !b.off && overlap(rc, b)) return b; }
    for (i = 0; i < this.dyn.length; i++) { var d = this.dyn[i]; if (d.kind === 'conveyor' && d.dir && !d.off && obbMtv(d.o, rc)) return d; }
    return null;
  };

  // shove whoever is right in front of you (close overlap) in the direction you face
  Sim.prototype._doPush = function (p) {
    var f = p.face || 1;
    p.pushCd = PUSH_CD; p.pushAnim = 0.28;
    var rc = { x: f > 0 ? p.x + p.w * 0.5 : p.x - PUSH_REACH, y: p.y - 4, w: p.w * 0.5 + PUSH_REACH, h: p.h + 8 }, hit = false;
    for (var i = 0; i < this.players.length; i++) {
      var q = this.players[i];
      if (q === p || !q.alive || q.finished || q.cannon) continue;
      if (!overlap(rc, { x: q.x, y: q.y, w: q.w, h: q.h })) continue;
      if (((q.x + q.w / 2) - (p.x + p.w / 2)) * f < 0) continue;                // behind you does not count
      q.vx = f * PUSH_V; q.vy = Math.min(q.vy, -PUSH_POP); q.onGround = false; q.groundObj = null; q.climbing = false; q.jumping = false;
      q.lockT = Math.max(q.lockT, PUSH_STUN); q.pushedT = PUSH_STUN; q.face = -f;
      this.ev('push', p, { to: q.id, dir: f, tx: q.x + q.w / 2, ty: q.y + q.h / 2 }); hit = true;
    }
    for (var bi = 0; bi < this.bodies.length; bi++) {                              // a shove punts a beach ball
      var bl = this.bodies[bi]; if (!bl.alive || bl.type !== 'beachball' || !overlap(rc, bl)) continue;
      bl.vx = f * PUSH_V * 1.15; bl.vy = Math.min(bl.vy, -220); bl.onGround = false; bl.groundObj = null; hit = true;
      this.bev('ballbounce', bl, { v: 300 });
    }
    if (!hit) this.ev('whiff', p, { dir: f });
    p.vx = f * 130; p.lockT = Math.max(p.lockT, 0.1);                           // a little lunge: shoving commits you
  };

  Sim.prototype.stepPlayer = function (p, inp, dt) {
    var all = this.all, i, m;
    var ax = inp.ax || 0, jump = !!inp.jump; p.inAx = ax;
    if (!this.ladders) this.ladders = [];
    if (jump && !p.prevJump) p.jumpBuf = 0.12;
    p.prevJump = jump;
    p.jumpBuf = Math.max(0, p.jumpBuf - dt);
    p.padCd = Math.max(0, p.padCd - dt);
    p.portalCd = Math.max(0, (p.portalCd || 0) - dt);
    p.lockT = Math.max(0, p.lockT - dt);
    p.stickCd = Math.max(0, p.stickCd - dt);
    p.cannonCd = Math.max(0, p.cannonCd - dt);
    p.dashCd = Math.max(0, p.dashCd - dt); p.dashBleed = Math.max(0, (p.dashBleed || 0) - dt);
    p.noGravT = Math.max(0, p.noGravT - dt);

    // inside a cannon barrel: pinned to it until it fires us along its current aim
    if (p.cannon) {
      var cn = p.cannon;
      p.x = cn.cx - p.w / 2; p.y = cn.cy - p.h / 2; p.vx = 0; p.vy = 0; p.onGround = false; p.carrier = null;
      cn.hold -= dt;
      if (cn.hold <= 0) {
        var ca = (cn.dir * 45 - 90) * Math.PI / 180 + cn.th, cdx = Math.cos(ca), cdy = Math.sin(ca);
        p.x += cdx * 22; p.y += cdy * 22;
        p.vx = cdx * CANNON_SPEED; p.vy = cdy * CANNON_SPEED;
        p.lockT = 0.35; p.noGravT = 0.3; p.cannonCd = 0.6; p.jumping = false; p.coyote = 0; p.stickCd = 0.3;
        cn.cd = 1.2; cn.held = null; p.cannon = null;
        this.ev('cannon', p, { ang: ca });
      }
      return;
    }

    // ride the moving group we stood on / clung to last frame (rigid motion: slides AND swings us round)
    var cg = p.carrier;
    if (cg && !cg.isStatic) {
      var ox = p.x + p.w / 2, oy = p.y + p.h / 2;
      var loc = unapplyPose(cg.prev, ox, oy), nw = applyPose(cg.pose, loc.x, loc.y);
      p.x += nw.x - ox; p.y += nw.y - oy;
      this._pushStatic(p);
    }

    var rgo = (p.onGround && p.groundObj) || (p.wall && p.wallBody);   // standing on or hugging a loose body (an anvil, a rocket): it carries you
    if (rgo && rgo.isBody && rgo.alive) { p.x += rgo.dx; p.y += rgo.dy; }
    if (p.wall && p.wallBody && p.wallBody.kin && p.wallBody.alive && ax === p.wall) { if (p.vy > 0) p.vy = 0; p.noGravT = Math.max(p.noGravT || 0, 0.03); }   // pressed against a rocket's flank you hang on and ride (jump to hop off)

    // slime contact
    var stuck = false, floorStuck = false, stickN = null, stickG = null, iceZ = false, inGoo = false, sup = false, iceSup = false;
    for (i = 0; i < this.zones.length; i++) {
      var z = this.zones[i];
      if (z.coat === 'goo') {                                           // sinking in a slime block: slow, gloopy, weak hops, rides the block
        if (inObb(z.o, p.x + p.w / 2, p.y + p.h * 0.6)) { inGoo = true; stuck = true; floorStuck = true; stickG = z.g; if (z.lvl >= 2) sup = true; }
        continue;
      }
      if (z.coat === 'ice' || z.frozen) {                              // ice coat (or slime frozen by ice): slippery when you stand on it, never sticky
        m = obbMtv(z.o, p);
        if (m && m.ny < -0.5) { iceZ = true; if (z.lvl >= 2) iceSup = true; }
        continue;
      }
      if (p.stickCd <= 0) {
        m = obbMtv(z.o, p);
        if (!m) continue;
        stuck = true; if (z.lvl >= 2) sup = true;
        if (m.ny < -0.5) { floorStuck = true; stickG = z.g; }
        else if (!floorStuck && !stickN) { stickN = { x: m.nx, y: m.ny }; stickG = z.g; }
      }
    }
    if (floorStuck) stickN = null;                                  // standing on slime beats clinging to it
    p.slimed = stuck;
    if (stickN) { p.clingN = stickN; p.clingT = 0.12; } else p.clingT = Math.max(0, p.clingT - dt);

    // ladders: grab with JUMP (or the down key) while overlapping one; JUMP climbs, letting go slides down, left/right steps off
    var lad = null, ay = inp.ay || 0;
    p.ladderCd = Math.max(0, (p.ladderCd || 0) - dt);
    for (i = 0; i < this.ladders.length; i++) if (obbMtv(this.ladders[i].o, { x: p.x + 5, y: p.y, w: p.w - 10, h: p.h })) { lad = this.ladders[i]; break; }
    if (!lad && p.climbing) {                                           // ran out of ladder: off the top is a small hop onto whatever is there, off the bottom is a fall
      p.climbing = false; p.ladderCd = 0.3;
      if (p.vy < 0) { p.vy = -330; p.jumping = false; }
    } else if (lad && !p.climbing && p.ladderCd <= 0 && p.lockT <= 0 && (jump || ay !== 0) && !p.cannon && !p.slimed) {
      p.climbing = true; p.jumpBuf = 0; p.jumping = false; p.vx = 0; p.vy = 0;
    }
    var climbing = false;
    if (p.climbing && lad) {
      climbing = true;
      p.jumpBuf = 0; p.jumping = false; p.coyote = 0;
      var lcx = lad.o.cx !== undefined ? lad.o.cx : lad.x + lad.w / 2;
      p.x += (lcx - (p.x + p.w / 2)) * Math.min(1, 14 * dt);
      if (ax !== 0 && jump) { p.climbing = false; p.ladderCd = 0.35; p.vx = ax * RUN; p.vy = -JUMP * 0.75; p.jumping = true; p.cutV = -230; climbing = false; this.ev('jump', p); }
      else if (ax !== 0) { p.climbing = false; p.ladderCd = 0.25; p.vx = ax * RUN * 0.7; climbing = false; }
      else if (p.onGround && !jump && ay <= 0 && p.vy >= 0 && p.climbT > 0.15) { p.climbing = false; p.ladderCd = 0.2; climbing = false; }
      else { p.climbT = (p.climbT || 0) + dt; p.vy = (jump || ay < 0) ? -CLIMB_UP : ay > 0 ? CLIMB_DOWN : CLIMB_SLIDE; p.vx = 0; }
    } else { p.climbT = 0; }

    p.pushCd = Math.max(0, (p.pushCd || 0) - dt); p.pushAnim = Math.max(0, (p.pushAnim || 0) - dt); p.pushedT = Math.max(0, (p.pushedT || 0) - dt);
    if (inp.push && p.pushCd <= 0 && !climbing && !p.cannon && p.lockT <= 0.05) this._doPush(p);

    var gobj = p.onGround ? p.groundObj : null;
    if (gobj && gobj.kind === 'conveyor') this._mx(p, gobj.dir * CONV * dt * (gobj.o ? gobj.o.c : 1) * (this.boostOf[gobj.pid] || 1), all);
    else if (!p.onGround) { var ub = this._probeUp(p); if (ub) this._mx(p, -ub.dir * CONV * dt * (ub.o ? ub.o.c : 1) * (this.boostOf[ub.pid] || 1), all); }   // the underside of a belt runs the other way
    var ice = !!(gobj && gobj.kind === 'ice') || (iceZ && p.onGround);

    if (p.onGround) p.coyote = 0.1; else p.coyote = Math.max(0, p.coyote - dt);
    if (inGoo) p.coyote = Math.max(p.coyote, 0.1);                    // you can always kick off from inside it
    if (p.wall !== 0 && !p.onGround) { p.wallT = 0.1; p.wallDir = p.wall; } else p.wallT = Math.max(0, p.wallT - dt);

    if (p.lockT <= 0 && !climbing) {
      if (stuck) p.vx = approach(p.vx, ax * RUN * SLIME_RUN * (sup ? SUP_RUN : 1), 5000 * dt);          // gloopy
      else if (ax !== 0) {
        var turning = p.vx * ax < -20, over = Math.abs(p.vx) > RUN && p.vx * ax > 0;     // dashes / cannon speed bleed off gently
        var acc = p.onGround ? (ice ? (turning ? ICE_TURN * (iceSup ? SUPICE_TURN : 1) : ICE_ACC) : (turning ? GROUND_TURN : GROUND_ACC))
                             : (turning ? AIR_TURN : AIR_ACC);
        p.vx = approach(p.vx, ax * RUN, (over ? (p.dashBleed > 0 ? DASH_BLEED : AIR_DRAG) : acc) * dt);
      }
      else p.vx = approach(p.vx, 0, (p.onGround ? (ice ? ICE_DRAG * (iceSup ? SUPICE_DRAG : 1) : GROUND_DRAG) : (p.dashBleed > 0 && Math.abs(p.vx) > RUN ? DASH_BLEED : AIR_DRAG)) * dt);
    }
    if (ax !== 0) p.face = ax;

    var left = climbing;
    if (p.jumpBuf > 0) {
      if (p.onGround || p.coyote > 0) {
        p.vy = -JUMP * (floorStuck ? SLIME_JUMP * (sup ? SUP_JUMP : 1) : 1); p.jumpBuf = 0; p.coyote = 0; p.jumping = true; left = true; p.cutV = -230;
        if (stuck) p.stickCd = 0.18;
        this.ev('jump', p);
      } else if (p.clingT > 0 && p.clingN) {
        p.vy = -JUMP * 0.85; p.vx = p.clingN.x * 250; p.face = p.clingN.x >= 0 ? 1 : -1; p.lockT = 0.16;
        p.jumpBuf = 0; p.clingT = 0; p.jumping = true; p.stickCd = 0.2; left = true; p.cutV = -230;
        this.ev('jump', p);
      } else if (p.wallT > 0) {
        if (ax === p.wallDir) {                                     // hugging the wall: a small hop that keeps you against it, so you can climb
          p.vy = -JUMP * WALL_HUG_JUMP; p.vx = -p.wallDir * WALL_HUG_KICK; p.face = p.wallDir; p.lockT = WALL_HUG_LOCK; p.cutV = -400;   // even a quick tap makes a real hop
        } else {                                                    // otherwise the classic leap away from the wall
          p.vy = -JUMP * 0.92; p.vx = -p.wallDir * 230; p.face = -p.wallDir; p.lockT = 0.16; p.cutV = -230;
        }
        p.jumpBuf = 0; p.wallT = 0; p.jumping = true; left = true; this.ev('jump', p);
      }
    }
    if (p.jumping) { var cut = p.cutV || -230; if (!jump && p.vy < cut) p.vy = cut; if (p.vy > 0) p.jumping = false; }

    if (p.noGravT <= 0 && !climbing) p.vy = Math.min(MAXFALL, p.vy + (p.vy > 0 ? FALL_G : G) * dt);   // lighter on the way down: more time to react
    if (stickN && !left) {                                          // cling: no sliding, walk "into" the wall to climb
      var into = ax !== 0 && Math.abs(stickN.x) > 0.5 && ax * stickN.x < 0;
      p.vy = into ? -CLIMB * (sup ? SUP_RUN : 1) : 0; p.jumping = false;
    } else if (p.wall !== 0 && !p.onGround && p.vy > 0 && ax === p.wall) p.vy = Math.min(p.vy, 80);

    // the side of a standing conveyor drags you along its own direction (in the air, or on the ground when you lean into it)
    if (p.belt && !left && !climbing && p.vy >= -JUMP * 0.5 && (!p.onGround || ax === p.belt.side)) { p.vy = p.belt.v * CONV; p.jumping = false; }

    // black holes drag everything nearby toward their centre (stronger the closer you are)
    var pdx = 0, pdy = 0;
    for (i = 0; i < this.holes.length; i++) {
      var ho = this.holes[i], hx = ho.cx - (p.x + p.w / 2), hy = ho.cy - (p.y + p.h / 2), hd = Math.hypot(hx, hy);
      if (hd < HOLE_R && hd > 0.01) { var pf = HOLE_PULL * (1 - hd / HOLE_R) * dt; pdx += hx / hd * pf; pdy += hy / hd * pf; }
    }

    if (inGoo) { var gs = GOO_SINK * (sup ? 0.5 : 1); if (p.vy > gs) p.vy = gs; }
    this._wind(p, dt, 1);
    p.onGround = false; p.groundObj = null; p.carrier = null;
    this._mx(p, p.vx * dt + pdx, all);
    this._my(p, p.vy * dt + pdy, all);
    this._dyn(p);
    if (!p.alive) return;
    this._pushBodies(p);
    if (p.onGround && p.groundObj && p.groundObj.crumble && p.groundObj.st === 0) { p.groundObj.st = 1; p.groundObj.tm = CRUMBLE_SHAKE; }
    if (stuck && stickG && !stickG.isStatic && !p.carrier) p.carrier = stickG;

    p.wall = 0; p.belt = null;
    var wl = this._probe(p, -1), wr = this._probe(p, 1);
    if (!p.onGround) { if (wl) p.wall = -1; else if (wr) p.wall = 1; }
    p.wallBody = p.wall ? ((p.wall < 0 ? wl : wr).isBody ? (p.wall < 0 ? wl : wr) : null) : null;
    // a belt is a loop: top runs `dir`, the right end/face runs down for dir>0, the underside runs back, the left end/face runs up
    if (wl && wl.kind === 'conveyor') p.belt = { v: wl.vert ? -wl.vleft : wl.dir, side: -1 };   // we touch its right face / end
    else if (wr && wr.kind === 'conveyor') p.belt = { v: wr.vert ? wr.vleft : -wr.dir, side: 1 };  // we touch its left face / end

    // bounce pads fire along their current direction (so they spin / ride with their group)
    for (i = 0; i < this.pads.length; i++) {
      var pad = this.pads[i];
      if (p.padCd <= 0 && obbMtv(pad.o, p)) {
        var ang = (pad.dir * 90 - 90) * Math.PI / 180 + (pad.g.pose ? pad.g.pose.th : 0), ddx = Math.cos(ang), ddy = Math.sin(ang);
        p.padCd = 0.25; p.jumping = false; p.coyote = 0; p.onGround = false;
        p.vy = ddy * 780 - 330 * (1 - Math.abs(ddy));
        if (Math.abs(ddx) > 0.2) { p.vx = ddx * 600; p.lockT = 0.12; }
        this.ev('bounce', p);
      }
    }

    // dash panels: a floating booster. 8 directions (45deg steps) + whatever rotation its group has
    for (i = 0; i < this.dashes.length; i++) {
      var dp = this.dashes[i];
      if (p.dashCd <= 0 && obbMtv(dp.o, p)) {
        var da = (dp.dir * 45 - 90) * Math.PI / 180 + (dp.g.pose ? dp.g.pose.th : 0);
        p.vx = Math.cos(da) * DASH_SPEED; p.vy = Math.sin(da) * DASH_SPEED;
        p.lockT = DASH_LOCK; p.noGravT = DASH_LOCK; p.dashCd = DASH_CD; p.dashBleed = DASH_BLEED_T; p.jumping = false; p.coyote = 0; p.onGround = false; p.stickCd = 0.25;
        if (Math.abs(p.vx) > 1) p.face = p.vx > 0 ? 1 : -1;
        this.ev('dash', p, { ang: da });
      }
    }

    if (p.alive) this._portalTry(p);
    this._checks(p);
  };

  Sim.prototype._checks = function (p) {
    if (!p.alive) return;
    var pr = { x: p.x + 2, y: p.y + 3, w: p.w - 4, h: p.h - 5 }, i;
    if (p.y > H + 80) return this.kill(p, 'fall', 0);
    for (i = 0; i < this.spikes.length; i++) if (obbMtv(this.spikes[i].o, pr)) return this.kill(p, 'spikes', this.spikes[i].owner);
    for (i = 0; i < this.saws.length; i++) { var s = this.saws[i]; if (circleHit(s.cx, s.cy, s.r - 3, pr)) return this.kill(p, 'saw', s.owner); }
    for (i = 0; i < this.railNow.length; i++) { var rs = this.railNow[i]; if (circleHit(rs.cx, rs.cy, rs.r, pr)) return this.kill(p, 'saw', rs.owner); }
    for (i = 0; i < this.arrows.length; i++) {
      var a = this.arrows[i];
      if (circleHit(a.hx, a.hy, 4, pr)) { a.dead = true; return this.kill(p, 'arrow', a.owner); }
    }
    for (i = 0; i < this.flameNow.length; i++) {
      var fn = this.flameNow[i];
      if (fn.on && obbMtv(fn.o, pr)) return this.kill(p, 'flame', fn.owner);
    }
    for (i = 0; i < this.zapNow.length; i++) { var zn = this.zapNow[i]; if (zn.on && obbMtv(zn.o, pr)) return this.kill(p, 'zap', zn.owner); }
    for (i = 0; i < this.zapCells.length; i++) if (obbMtv(this.zapCells[i].o, pr)) return this.kill(p, 'zap', this.zapCells[i].owner);
    var pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    for (i = 0; i < this.holes.length; i++) {
      if (Math.hypot(this.holes[i].cx - pcx, this.holes[i].cy - pcy) < HOLE_KILL) return this.kill(p, 'blackhole', this.holes[i].owner);
    }
    if (p.cannonCd <= 0) {
      for (i = 0; i < this.cannons.length; i++) {
        var cn = this.cannons[i];
        if (cn.cd <= 0 && !cn.held && Math.hypot(cn.cx - pcx, cn.cy - pcy) < 22) {
          cn.held = p; cn.hold = CANNON_HOLD; p.cannon = cn; p.vx = 0; p.vy = 0;
          this.ev('cannon-in', p);
          return;
        }
      }
    }
    for (i = 0; i < this.gems.length; i++) {                                // gems: picked up by touch, gone for the round
      var gm = this.gems[i]; if (gm.got) continue;
      var gq = applyPose(gm.g.pose, gm.x, gm.y);
      if (Math.hypot(gq.x - pcx, gq.y - pcy) < 22) { gm.got = true; p.gems++; this.ev('gem', p, { x: gq.x, y: gq.y, n: p.gems }); }
    }
    if (overlap(p, FINISH)) {
      p.finished = true; p.finishOrder = ++this.finishCount; p.finishTime = this.t;
      this.ev('finish', p, { order: p.finishOrder });
    }
  };

  Sim.prototype.activeCount = function () {
    var n = 0; for (var i = 0; i < this.players.length; i++) if (this.players[i].alive && !this.players[i].finished) n++;
    return n;
  };

  /* ---------- scoring (Ultimate Chicken Horse style) ---------- */
  function scoreRound(players) {
    var n = players.length, res = {};
    var fin = players.filter(function (p) { return p.finished; }).sort(function (a, b) { return a.finishOrder - b.finishOrder; });
    // gems only count for whoever carries them to the goal
    players.forEach(function (p) { res[p.id] = { finish: 0, speed: 0, solo: 0, trap: 0, gem: p.finished ? (p.gems || 0) * GEM_BONUS : 0, total: 0, finished: p.finished }; });
    // reaching the goal only pays when somebody actually died (fell, got hit, gave up or dropped out); a clean sweep scores nothing. One-player tests always score.
    var someoneDied = players.some(function (p) { return !p.alive && !p.finished; });
    var everyone = n > 1 && !someoneDied;
    if (!everyone) {
      fin.forEach(function (p, i) { res[p.id].finish = 10; res[p.id].speed = [5, 3, 1][i] || 0; });
      if (n > 1 && fin.length === 1) res[fin[0].id].solo = 10;
    }
    players.forEach(function (p) {
      var o = p.cause && p.cause.owner;
      if (!p.alive && o && o !== p.id && res[o]) res[o].trap += 2;
    });
    Object.keys(res).forEach(function (k) { var r = res[k]; r.total = r.finish + r.speed + r.solo + r.trap + r.gem; });
    return { res: res, everyone: everyone };
  }

  var API = {
    GEM_BONUS: GEM_BONUS, TILE: TILE, COLS: COLS, ROWS: ROWS, W: W, H: H, PW: PW, PH: PH, PIECES: PIECES, FINISH: FINISH,
    FALL_G: FALL_G, ANVIL_KILL: ANVIL_KILL, ANVIL_SIZE: ANVIL_SIZE, frozenMapFor: frozenMapFor, GOO_SINK: GOO_SINK, coatLvl: coatLvl, hostMap: hostMap, ROCKET_R: ROCKET_R, ROCKET_DELAY: ROCKET_DELAY, ROCKET_V: ROCKET_V, rocketCells: rocketCells, FAN_LEN: FAN_LEN, FAN_VMAX: FAN_VMAX, PORTAL_T: PORTAL_T, cellKey: cellKey, MAXFALL: MAXFALL, G: G,
    GROUND_ACC: GROUND_ACC, GROUND_TURN: GROUND_TURN, GROUND_DRAG: GROUND_DRAG, AIR_ACC: AIR_ACC, AIR_TURN: AIR_TURN, AIR_DRAG: AIR_DRAG,
    FIXED_SOLID: FIXED_SOLID, FIXED_RESERVED: FIXED_RESERVED, SLIME_PAD: SLIME_PAD,
    dims: dims, cycleRot: cycleRot, makeOcc: makeOcc, stamp: stamp, canPlace: canPlace, snap: snap,
    SAWBLOCK_R: SAWBLOCK_R, SAWBLOCK_T: SAWBLOCK_T, dynamicPos: dynamicPos, spinnerBar: spinnerBar, restCells: restCells, footprintCells: footprintCells, shapeCells: shapeCells, shapeRects: shapeRects, HIDDEN_FROM_POOL: HIDDEN_FROM_POOL, SHAPE_GROUP: SHAPE_GROUP,
    canPlaceSlime: canPlaceCoat, canPlaceCoat: canPlaceCoat, coatValidCells: coatValidCells, previewLinks: previewLinks, buildLayout: buildLayout,
    isCoat: isCoat, isBomb: isBomb, isMotorKind: isMotorKind, detonate: detonate,
    pendulumBob: pendulumBob, pendulumPivot: pendulumPivot, pistonGeom: pistonGeom, pistonOffset: pistonOffset,
    orbitPlate: orbitPlate, orbitCentre: orbitCentre, PDIR: PDIR, HOLE_R: HOLE_R, FLAME_LEN: FLAME_LEN, OVER_K: OVER_K, ZAP_CYCLE: ZAP_CYCLE, ZAP_OFF: ZAP_OFF, ZAP_WARN: ZAP_WARN, ZAP_LEN: ZAP_LEN,
    CRUMBLE_SHAKE: CRUMBLE_SHAKE, DASH_SPEED: DASH_SPEED, DASH_LOCK: DASH_LOCK, DASH_CD: DASH_CD, DASH_BLEED: DASH_BLEED, FLAME_CYCLE: FLAME_CYCLE, FLAME_OFF: FLAME_OFF, FLAME_WARN: FLAME_WARN,
    makePlayer: makePlayer, PUSH_V: PUSH_V, PUSH_CD: PUSH_CD, PUSH_REACH: PUSH_REACH, rotCell: rotCell, randomSlimeCell: randomSlimeCell, per: per, ORBIT_R: ORBIT_R, poseOf: poseOf, applyPose: applyPose, unapplyPose: unapplyPose, obbMtv: obbMtv,
    Sim: Sim, scoreRound: scoreRound, clamp: clamp
  };
  root.UCH = root.UCH || {};
  Object.keys(API).forEach(function (k) { root.UCH[k] = API[k]; });
  if (typeof module !== 'undefined') module.exports = root.UCH;
})(typeof window !== 'undefined' ? window : globalThis);
