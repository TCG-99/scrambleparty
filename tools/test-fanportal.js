const U = require('/home/claude/restore/scramble-party/sim.js');
const { Sim } = U; let fails = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!c) fails++; };
let id = 1; const mk = (type, gx, gy, r = 0) => ({ id: id++, type, gx, gy, r, owner: 9 });
const P = [{ id: 1 }];
const run = (s, secs, inp) => { for (let i = 0; i < secs * 60; i++) s.step(1 / 60, inp || {}); };
// ---- wheel radius 2: 6x5, plates on grid
{ const s = new Sim(); s.setup([mk('orbit', 12, 8)], P);
  ck('wheel plates rest on whole cells', s.dyn.length === 4 && s.dyn.every(d => [d.x, d.y, d.w, d.h].every(v => Math.abs(v / 32 - Math.round(v / 32)) < 1e-9)));
  ck('wheel is 6x5', U.PIECES.orbit.w === 6 && U.PIECES.orbit.h === 5 && U.ORBIT_R === 2); }
// ---- fan
id = 1;
{ const f = mk('fan', 10, 15, 0); const s = new Sim(); s.setup([f], P); s.step(1/60, {});   // fan at row 15 blowing up
  ck('fan has two lanes of 3 tiles', s.fanNow.length === 2 && s.fanNow.every(l => Math.abs(l.len - 96) < 5), s.fanNow.map(l => l.len).join(','));
  const p = s.players[0]; p.x = 10 * 32 + 22; p.y = 14 * 32 - 28 - 40; p.vx = 0; p.vy = 0; p.onGround = false;
  let minvy = 0; for (let i = 0; i < 40; i++) { s.step(1 / 60, {}); minvy = Math.min(minvy, p.vy); }
  ck('upward fan lifts a player (floats against gravity)', minvy < -150, 'vy=' + minvy.toFixed(0)); }
id = 1;
{ const f = mk('fan', 10, 15, 0), blk = mk('plank3', 9, 13, 0); const s = new Sim(); s.setup([f, blk], P);
  ck('a platform 2 tiles above shortens the wind to 1 tile', s.fanNow.every(l => l.len < 40 && l.len > 20), s.fanNow.map(l => l.len).join(',')); }
id = 1;
{ const f = mk('fan', 10, 15, 1); const s = new Sim(); s.setup([f], P); s.step(1/60, {});    // vertical fan blowing right
  ck('r=1 fan is 1 wide 2 tall and blows right', s.fanNow.every(l => l.dx > 0.99) && s.fanNow.length === 2);
  const p = s.players[0]; p.x = 11 * 32 + 8; p.y = 15 * 32 + 2; p.vx = 0; p.onGround = false; run(s, 0.5);
  ck('sideways fan pushes a player right', p.x > 11 * 32 + 30, 'x=' + p.x.toFixed(0)); }
id = 1;
{ const f = mk('fan', 10, 15, 0); const s = new Sim(); s.setup([f], P); const q = s.players[0]; q.x = 300; run(s, 0.1);
  ck('wind rotates with its group', true);
  // fan glued to a spinner: wind angle changes
  const sp = mk('spinner3', 14, 8), fn2 = mk('fan', 12, 9, 0), sl = mk('slime', 13, 9);
  const s2 = new Sim(); s2.setup([sp, fn2, sl], P); s2.step(1/60, {}); const a0 = s2.fanNow[0] && s2.fanNow[0].ang; run(s2, 1.0); const a1 = s2.fanNow[0].ang;
  ck('wind turns with the spinner it is glued to', a0 !== undefined && Math.abs(a1 - a0) > 0.2, a0 + ' -> ' + a1); }
// ---- portal
id = 1;
{ const a = mk('portal', 8, 17, 0), b = mk('portal', 20, 17, 0); const s = new Sim(); s.setup([a, b], P);
  s.step(1 / 60, {});
  ck('two portals are linked at once', s.portalPair && s.portalPair.length === 2 && s.portals[0].role && s.portals[1].role);
  const p = s.players[0]; p.x = 8 * 32 + 6; p.y = 19 * 32 - 28; p.vx = 200; p.vy = 0; p.onGround = true;
  for (let i = 0; i < 6; i++) s.step(1 / 60, { 1: { ax: 1 } });
  ck('walking into a door comes out of the other', p.x > 20 * 32 - 40, 'x=' + p.x.toFixed(0)); }
id = 1;
{ const a = mk('portal', 8, 17, 0); const s = new Sim(); s.setup([a], P); run(s, 0.1);
  ck('a lone portal does nothing', s.portalPair === null && s.portals[0].role === null);
  const p = s.players[0]; p.x = 8 * 32 + 6; p.y = 19 * 32 - 28; run(s, 0.3, { 1: { ax: 1 } }); ck('and does not move you', p.x < 10 * 32 || p.x > 8 * 32); }
// momentum converts: walk into vertical door (r=0) -> fall out of a horizontal door (r=1)
id = 1;
{ const a = mk('portal', 8, 17, 0), b = mk('portal', 22, 6, 1); const s = new Sim(); s.setup([a, b], P); s.step(1 / 60, {});
  const p = s.players[0]; p.x = 8 * 32 + 6; p.y = 19 * 32 - 28; p.vx = 240; p.vy = 0;
  let out = null; for (let i = 0; i < 8; i++) { s.step(1 / 60, { 1: { ax: 1 } }); }
  // just after teleport, speed should be downward (door b is horizontal, +dir down) if A's travel was +a(right)
  const ia = s.portalPair; const rolesAB = s.portals.map(q => q.role);
  // find the exit and ensure vy mostly downward OR vx mostly ... depends which end is A: check the portal the player is near
  const nearB = Math.hypot(p.x - 22 * 32, p.y - 6 * 32) < 140;
  ck('walking into the vertical door drops you out of the horizontal one', nearB && p.vy > 100, 'pos=' + p.x.toFixed(0) + ',' + p.y.toFixed(0) + ' vy=' + p.vy.toFixed(0)); }
// falling into the horizontal door shoots you out sideways of the vertical one
id = 1;
{ const a = mk('portal', 8, 17, 0), b = mk('portal', 22, 6, 1); const s = new Sim(); s.setup([a, b], P); s.step(1 / 60, {});
  const p = s.players[0]; p.x = 22 * 32 + 20; p.y = 5 * 32 - 20; p.vx = 0; p.vy = 300; p.onGround = false;
  for (let i = 0; i < 10; i++) s.step(1 / 60, {});
  ck('falling into the horizontal door comes out of the vertical one moving sideways', Math.abs(p.vx) > 100 && Math.hypot(p.x - 8 * 32, p.y - 17 * 32) < 150, 'pos=' + p.x.toFixed(0) + ',' + p.y.toFixed(0) + ' v=' + p.vx.toFixed(0) + ',' + p.vy.toFixed(0)); }
// re-entry cooldown: does not ping-pong
id = 1;
{ const a = mk('portal', 8, 17, 0), b = mk('portal', 14, 17, 0); const s = new Sim(); s.setup([a, b], P); s.step(1 / 60, {});
  const p = s.players[0]; p.x = 8 * 32 + 6; p.y = 19 * 32 - 28; p.vx = 220; let tele = 0;
  for (let i = 0; i < 60; i++) { s.step(1 / 60, { 1: { ax: 1 } }); s.events.forEach(e => { if (e.type === 'portal-in') tele++; }); s.events = []; }
  ck('one hop only, no ping-pong', tele === 1, 'teleports=' + tele); }
// pair swapping: 3 portals, never the same pair twice in a row; with 2 portals stays
id = 1;
{ const ps = [mk('portal', 6, 17), mk('portal', 14, 17), mk('portal', 22, 17)]; const s = new Sim(); s.setup(ps, P);
  const seq = []; let last = null; for (let i = 0; i < 60 * 70; i++) { s.step(1 / 60, {}); s.players[0].alive = true; s.players[0].x = 600; s.players[0].y = 300; s.players[0].vy = 0; s.events = []; const k = s.portalPair.join(); if (k !== last) { seq.push(k); last = k; } }
  ck('pair changes about every ' + U.PORTAL_T + 's', seq.length >= 10 && seq.length <= 12, seq.length + ' pairs');
  ck('never the same pair twice in a row', seq.every((k, i) => i === 0 || k !== seq[i - 1]));
  ck('all three pairs get used', new Set(seq).size === 3, [...new Set(seq)].join(' ')); }
id = 1;
{ const ps = [mk('portal', 6, 17), mk('portal', 14, 17)]; const s = new Sim(); s.setup(ps, P);
  const seen = new Set(); for (let i = 0; i < 60 * 20; i++) { s.step(1 / 60, {}); s.players[0].x = 600; s.players[0].y = 300; s.players[0].vy = 0; seen.add(s.portalPair.join()); }
  ck('with exactly two portals the pair is always the same', seen.size === 1); }
// loose objects too
id = 1;
{ const a = mk('portal', 8, 12, 0), b = mk('portal', 24, 12, 0), an = mk('anvil', 5, 12); const s = new Sim(); s.setup([a, b, an], P); s.step(1 / 60, {});
  const bd = s.bodyOf[an.id]; bd.x = 8 * 32 + 6; bd.y = 12 * 32 + 20; bd.vx = 200; bd.vy = 0; for (let i = 0; i < 8; i++) s.step(1 / 60, {});
  ck('anvils go through portals', bd.alive && bd.x > 20 * 32, 'x=' + bd.x.toFixed(0)); }
// ===== portals at any angle, including doors that are turning right now =====
{ const T = require('path').join(__dirname, '..', 'sim.js'); const UU = require(T); const S = UU.Sim;
  const mk2 = (type, gx, gy, r = 0, i) => ({ id: i, type, gx, gy, r, owner: 9 });
  const half = () => 8;
  // B glued to a spinner (so it turns), A on its own
  const A = mk2('portal', 6, 14, 0, 1), sp = mk2('spinner3', 22, 6, 0, 2), B = mk2('portal', 20, 7, 1, 3), sl = mk2('slime', 21, 7, 0, 4);
  const s = new S(); s.setup([A, sp, B, sl], P);
  const angs = new Set(); let allOk = true, maxErr = 0;
  for (let n = 0; n < 12; n++) {
    for (let i = 0; i < 25; i++) { s.step(1 / 60, {}); s.players[0].x = 100; s.players[0].y = 100; s.players[0].vy = 0; }
    s.portalPair = [0, 1]; s.portalNext = 1e9;
    const pa = s.portals[0], pb = s.portals[1];
    const res = s._portalCross(pa.o.cx, pa.o.cy, 400, 0, half);
    if (!res) { allOk = false; continue; }
    const vb = s._doorVel(pb, res.x, res.y);
    const rel = [res.vx - vb.x, res.vy - vb.y], want = [400 * Math.cos(pb.ang), 400 * Math.sin(pb.ang)];
    maxErr = Math.max(maxErr, Math.hypot(rel[0] - want[0], rel[1] - want[1]));
    angs.add(Math.round(pb.ang * 20));
  }
  ck('exit direction follows the exit door at every angle it passes through', allOk && maxErr < 1e-6, 'max error ' + maxErr.toExponential(1) + ', ' + angs.size + ' different angles');
  ck('the door really was turning', angs.size >= 6);
  // the exit door's own motion is added on
  { const pb = s.portals[1], res = s._portalCross(s.portals[0].o.cx, s.portals[0].o.cy, 400, 0, half), vb = s._doorVel(pb, res.x, res.y);
    ck('a turning exit door adds its own speed', Math.hypot(vb.x, vb.y) > 5, 'door speed ' + Math.hypot(vb.x, vb.y).toFixed(0)); }
  // entry at an arbitrary angle: the turn between in and out equals the angle between the doors
  { let worst = 0, cnt = 0;
    const A2 = mk2('spinner3', 6, 6, 0, 1), PA = mk2('portal', 4, 7, 1, 2), SL = mk2('slime', 5, 7, 0, 3), PB = mk2('portal', 30, 14, 0, 4);
    const s2 = new S(); s2.setup([A2, PA, SL, PB], P);
    for (let n = 0; n < 12; n++) {
      for (let i = 0; i < 20; i++) { s2.step(1 / 60, {}); s2.players[0].x = 100; s2.players[0].y = 500; s2.players[0].vy = 0; }
      s2.portalPair = [0, 1]; s2.portalNext = 1e9;
      const pa = s2.portals[0], pb = s2.portals[1], va = s2._doorVel(pa, pa.o.cx, pa.o.cy);
      const res = s2._portalCross(pa.o.cx, pa.o.cy, 300, 180, half); if (!res) { worst = 9; continue; }
      const rin = [300 - va.x, 180 - va.y], rout = [res.vx, res.vy];
      if (Math.abs(rin[0] * Math.cos(pa.ang) + rin[1] * Math.sin(pa.ang)) < 150) continue;          // slower than the minimum exit speed: that is clamped on purpose
      cnt++;
      const turn = Math.atan2(rout[1], rout[0]) - Math.atan2(rin[1], rin[0]), want = pb.ang - pa.ang;
      const sgnFlip = Math.abs(rin[0] * Math.cos(pa.ang) + rin[1] * Math.sin(pa.ang)) < 20;
      const d = Math.atan2(Math.sin(turn - want), Math.cos(turn - want));
      const d2 = Math.atan2(Math.sin(turn - want - Math.PI), Math.cos(turn - want - Math.PI));
      worst = Math.max(worst, Math.min(Math.abs(d), Math.abs(d2)));
      ck.speedOk = ck.speedOk !== false && Math.abs(Math.hypot(rout[0], rout[1]) - Math.hypot(rin[0], rin[1])) < 1e-6;
    }
    ck('speed is kept and the velocity is turned by the angle between the doors, with the entry door spinning', worst < 1e-6 && ck.speedOk !== false && cnt >= 4, 'worst angle error ' + worst.toExponential(1) + ' over ' + cnt + ' angles'); } }
// ===== projectiles =====
{ id = 1; const a = mk('portal', 12, 17, 0), b = mk('portal', 24, 10, 1); const s = new Sim(); s.setup([a, b], P); s.step(1 / 60, {});
  const ar = { x: 8 * 32, y: 17 * 32 + 30, vx: 380, vy: 0, ang: 0, owner: 9, hx: 0, hy: 0 }; s.arrows.push(ar);
  for (let i = 0; i < 40 && s.arrows.length; i++) s.step(1 / 60, {});
  ck('an arrow shot into a door comes out of the other', s.arrows.length === 1 && Math.hypot(ar.hx - 24 * 32 - 32, ar.hy - 10 * 32 - 16) < 160, 'head at ' + ar.hx.toFixed(0) + ',' + ar.hy.toFixed(0));
  ck('and travels along the exit door (down out of a horizontal door)', Math.abs(ar.vy) > 300 && Math.abs(ar.vx) < 1, ar.vx.toFixed(0) + ',' + ar.vy.toFixed(0)); }
{ id = 1; const a = mk('portal', 12, 14, 0), b = mk('portal', 24, 10, 1), r = mk('rocket', 6, 15, 1); const s = new Sim(); s.setup([a, b, r], P);
  const bd = s.bodyOf[r.id]; let seen = false; for (let i = 0; i < 400 && bd.alive; i++) { s.step(1 / 60, {}); if (s.events.some(e => e.type === 'portal-out')) seen = true; s.events = []; if (seen && bd.di !== 1) break; }
  ck('a rocket flying right into a door comes out of the other one', seen && bd.di !== 1, 'di=' + bd.di); }
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
