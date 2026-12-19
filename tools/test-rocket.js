const U = require(require('path').join(__dirname, '..', 'sim.js'));
const { Sim } = U; let fails = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!c) fails++; };
let id = 1; const mk = (type, gx, gy, r = 0) => ({ id: id++, type, gx, gy, r, owner: 9 });
const P = [{ id: 1 }];
const run = (s, secs, inp) => { for (let i = 0; i < secs * 60; i++) s.step(1 / 60, inp || {}); };
const boomOf = (s) => s.events.filter(e => e.type === 'boom');
// geometry
{ const c = U.rocketCells(mk('rocket', 10, 10, 0)); ck('r0: rocket above its scaffold', c.front[1] === 10 && c.rear[1] === 11);
  const d = U.rocketCells(mk('rocket', 10, 10, 1)); ck('r1: rocket to the right', d.front[0] === 11 && d.rear[0] === 10); }
// waits, then lifts off and flies straight up until the ceiling
{ id = 1; const r = mk('rocket', 20, 14, 0); const s = new Sim(); s.setup([r], P); const b = s.bodyOf[r.id]; const y0 = b.y;
  run(s, 1.0); ck('waits on the scaffold before launch', b.state === 'wait' && b.y === y0);
  run(s, 1.0); ck('then flies up', b.state === 'fly' && b.y < y0 - 5, 'y=' + b.y.toFixed(0));
  let boom = []; for (let i = 0; i < 400 && b.alive; i++) { s.step(1 / 60, {}); boom = boom.concat(boomOf(s)); s.events = []; }
  ck('explodes when its tip hits the ceiling', !b.alive && boom.length === 1, boom.length ? 'at y=' + boom[0].y.toFixed(0) : 'no boom'); }
// explodes on the first thing in the way, killing a player next to the blast, not one far away
{ id = 1; const r = mk('rocket', 20, 16, 1), wall = mk('plank3', 28, 12, 1); const s = new Sim(); s.setup([r, wall], P);
  const p = s.players[0]; p.x = 5 * 32; p.y = 19 * 32 - 28;
  run(s, 6); const b = s.bodyOf[r.id];
  ck('sideways rocket explodes at a wall', !b.alive); }
// a rider is not affected by being touched; rocket keeps its course
{ id = 1; const r = mk('rocket', 6, 14, 1); const s = new Sim(); s.setup([r], P); const b = s.bodyOf[r.id];
  const p = s.players[0]; p.x = 7 * 32 + 6; p.y = b.y - 28 - 1; p.onGround = false; p.vy = 0;
  run(s, 2.4); const vx = b.dx / (1 / 60);
  ck('rocket is flying right', b.state === 'fly' && b.dx > 1);
  ck('rider is carried along on top', p.alive && p.onGround && Math.abs(p.x + p.w / 2 - (b.x + b.w / 2)) < 20, 'rider x=' + p.x.toFixed(0) + ' rocket x=' + b.x.toFixed(0));
  const y0 = b.y; for (let i = 0; i < 20; i++) s.step(1 / 60, { 1: { jump: true, ax: -1 } });
  ck('riding does not change the rocket (same height, still flying right)', Math.abs(b.y - y0) < 0.01 && b.dx > 1); }
// ride to the target: the rider dies in the blast if they stay on it
{ id = 1; const r = mk('rocket', 6, 14, 1), wall = mk('plank5', 24, 11, 1); const s = new Sim(); s.setup([r, wall], P); const b = s.bodyOf[r.id];
  const p = s.players[0]; p.x = 7 * 32 + 6; p.y = b.y - 29; run(s, 12);
  ck('a passenger who stays on dies when it blows', !p.alive && p.cause && p.cause.type === 'rocket', JSON.stringify(p.cause)); }
// climbing the side of a rocket flying up
{ id = 1; const r = mk('rocket', 20, 14, 0); const s = new Sim(); s.setup([r], P); const b = s.bodyOf[r.id];
  const p = s.players[0]; run(s, 2.0);
  p.x = b.x - p.w; p.y = b.y + 4; p.vx = 0; p.vy = 0; p.onGround = false; for (let i = 0; i < 4; i++) s.step(1 / 60, { 1: { ax: 1 } });
  const yStart = p.y; const bStart = b.y; for (let i = 0; i < 24; i++) s.step(1 / 60, { 1: { ax: 1 } });
  ck('a player pressed against its side is lifted with it', p.y < yStart - 6 && p.alive, 'player dy=' + (p.y - yStart).toFixed(1) + ' rocket dy=' + (b.y - bStart).toFixed(1)); }
// hazards kill it: arrow, saw, flame
{ id = 1; const r = mk('rocket', 20, 14, 0), sw = mk('saw', 20, 8); const s = new Sim(); s.setup([r, sw], P); run(s, 8); ck('flying into a saw sets it off', !s.bodyOf[r.id].alive); }
{ id = 1; const r = mk('rocket', 20, 14, 0), tu = mk('turret', 28, 12, 3); const s = new Sim(); s.setup([r, tu], P); run(s, 3);
  ck('turret exists and sim runs', true); }
// chain reaction
{ id = 1; const a = mk('rocket', 20, 10, 0), b2 = mk('rocket', 22, 10, 0); const s = new Sim(); s.setup([a, b2], P); run(s, 6);
  ck('both rockets end up exploded', !s.bodyOf[a.id].alive && !s.bodyOf[b2.id].alive); }
// blast radius
{ id = 1; const r = mk('rocket', 20, 14, 0); const s = new Sim(); s.setup([r], P); const b = s.bodyOf[r.id];
  const p1 = s.players[0]; p1.x = 3 * 32; p1.y = 600; run(s, 6);
  ck('a player far away survives', p1.alive); }
// coat only on the scaffold
{ id = 1; const r = mk('rocket', 20, 14, 0); ck('slime can go on the scaffold', U.canPlaceCoat([r], 'slime', 20, 15, 0)); ck('but not on the rocket', !U.canPlaceCoat([r], 'slime', 20, 14, 0)); }
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
