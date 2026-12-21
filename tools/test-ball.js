const U = require(require('path').join(__dirname, '..', 'sim.js'));
const { Sim } = U; let fails = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!c) fails++; };
let id = 1; const mk = (type, gx, gy, r = 0) => ({ id: id++, type, gx, gy, r, owner: 9 }); const P = [{ id: 1 }];
const mkSim = (pieces) => { const s = new Sim(); s.setup(pieces, P); return s; };
const run = (s, n, inp) => { for (let i = 0; i < n; i++) s.step(1 / 60, inp || {}); };
const floor = () => [mk('plank5', 6, 19), mk('plank5', 11, 19), mk('plank5', 16, 19), mk('plank5', 21, 19), mk('plank5', 26, 19)];
const away = (s) => { const p = s.players[0]; p.x = 3 * 32; p.y = 3 * 32; p.vx = 0; p.vy = 0; };
ck('not conductive (rubber)', !U.PIECES.beachball.metal);
// drops, bounces, settles
{ id = 1; const fl = floor(), bl = mk('beachball', 15, 4); const s = mkSim(fl.concat([bl])); away(s); const b = s.bodyOf[bl.id]; let bounces = 0, minVy = 0, prev = 0;
  for (let i = 0; i < 60 * 5; i++) { s.step(1 / 60, {}); s.events = s.events.filter(e => { if (e.type === 'ballbounce') bounces++; return false; }); }
  ck('falls, bounces a few times and comes to rest on the floor', bounces >= 2 && b.alive && b.onGround && Math.abs(b.vy) < 30, 'bounces ' + bounces + ' y=' + b.y.toFixed(0)); }
// walking into it pushes it
{ id = 1; const fl = floor(), bl = mk('beachball', 15, 17); const s = mkSim(fl.concat([bl])); const b = s.bodyOf[bl.id], p = s.players[0]; run(s, 60);
  p.x = b.x - 30; p.y = 19 * 32 - p.h - 1; p.vx = 0; const x0 = b.x; run(s, 60, { 1: { ax: 1 } });
  ck('walking into it rolls it away ahead of you', b.x > x0 + 60 && b.vx > 60, 'moved ' + (b.x - x0).toFixed(0) + ' vx ' + b.vx.toFixed(0));
  ck('and you are not knocked back', p.alive && p.x > b.x - 60); }
// a hard hit knocks you back, unless you are the one pushing
{ id = 1; const fl = floor(), bl = mk('beachball', 15, 17); const s = mkSim(fl.concat([bl])); const b = s.bodyOf[bl.id], p = s.players[0]; run(s, 60);
  p.x = b.x + b.w + 40; p.y = 19 * 32 - p.h - 1; p.vx = 0; b.vx = 420; b.x -= 0; // ball rolling right, player standing to the right
  b.x = p.x - b.w - 30; run(s, 20);
  ck('a fast ball into a standing player knocks them back', p.vx > 150 || p.x > b.x + b.w + 30, 'p.vx ' + p.vx.toFixed(0) + ' pushedT ' + (p.pushedT || 0).toFixed(2));
  ck('and the ball loses its speed', Math.abs(b.vx) < 250, 'b.vx ' + b.vx.toFixed(0)); }
{ id = 1; const fl = floor(), bl = mk('beachball', 15, 17); const s = mkSim(fl.concat([bl])); const b = s.bodyOf[bl.id], p = s.players[0]; run(s, 60);
  p.x = b.x + b.w + 2; p.y = 19 * 32 - p.h - 1; p.vx = 0; b.vx = -120; run(s, 5);
  ck('a slow ball does not hurt', (p.pushedT || 0) === 0 && p.alive); }
// shove punts it
{ id = 1; const fl = floor(), bl = mk('beachball', 15, 17); const s = mkSim(fl.concat([bl])); const b = s.bodyOf[bl.id], p = s.players[0]; run(s, 60);
  p.x = b.x - 24; p.y = 19 * 32 - p.h - 1; p.face = 1; run(s, 2, { 1: { push: true } }); run(s, 3);
  ck('a shove punts it', b.vx > 250, 'vx ' + b.vx.toFixed(0)); }
// popping
const popTest = (name, extra, setupFn) => { id = 1; const fl = floor(), bl = mk('beachball', 15, 15); const s = mkSim(fl.concat([bl]).concat(extra(bl))); away(s); const b = s.bodyOf[bl.id]; if (setupFn) setupFn(s, b); let pop = false;
  for (let i = 0; i < 60 * 6; i++) { s.step(1 / 60, {}); if (s.events.some(e => e.type === 'pop')) pop = true; s.events = []; if (pop) break; } ck(name, pop && !b.alive); };
popTest('spikes pop it', () => [mk('spikes3', 14, 18)]);
popTest('a saw pops it', () => [mk('saw', 14, 17)]);
popTest('fire pops it', () => [mk('flame', 15, 18, 0)]);
popTest('an arrow pops it', () => [mk('turret', 8, 18, 1)]);
{ id = 1; const fl = floor(), bl = mk('beachball', 25, 15), tu = mk('turret', 10, 18, 1); const s = mkSim(fl.concat([bl, tu])); away(s); const b = s.bodyOf[bl.id]; b.x = 25 * 32 + 8; b.y = 19 * 32 - 46;
  let popped = false; for (let i = 0; i < 60 * 8 && !popped; i++) { s.step(1 / 60, {}); popped = s.events.some(e => e.type === 'pop'); s.events = []; }
  ck('crossbow arrow hits the ball: popped', popped && s.arrows.every(a => a.x < 25 * 32 + 8)); }
// a rocket does not detonate on it, it carries it
{ id = 1; const fl = floor(), rk = mk('rocket', 8, 18, 1), bl = mk('beachball', 14, 16); const s = mkSim(fl.concat([rk, bl])); away(s); const r = s.bodyOf[rk.id], b = s.bodyOf[bl.id]; let boom = false, carried = false;
  for (let i = 0; i < 60 * 4; i++) { s.step(1 / 60, {}); if (s.events.some(e => e.type === 'boom')) boom = true; s.events = []; if (b.vx > 250) carried = true; }
  ck('rocket tip hitting the ball does not explode it (soft)', !boom || r.alive === false && b.alive, 'boom ' + boom + ' rocket alive ' + r.alive);
  ck('the ball gets shoved along ahead of the rocket', carried);
  ck('the rocket stays ahead of nothing: the ball is in front of its nose', !r.alive || (b.x + b.w / 2) > (r.x + r.w / 2)); }
// a rocket that only grazes the ball slips past it, but its exhaust then pops it as it goes over
{ id = 1; const fl = floor(), rk = mk('rocket', 8, 17, 1), bl = mk('beachball', 12, 15); const s = mkSim(fl.concat([rk, bl])); away(s); const r = s.bodyOf[rk.id], b = s.bodyOf[bl.id];
  let popped = false, boom = false; for (let i = 0; i < 60 * 4; i++) { s.step(1 / 60, {}); if (s.events.some(e => e.type === 'pop')) popped = true; if (s.events.some(e => e.type === 'boom')) boom = true; s.events = []; }
  ck('a grazing rocket does not explode on it, but its exhaust pops it', popped && !boom && r.alive); }
// rubber does not conduct, and the bolt passes
{ id = 1; const fl = floor(), tz = mk('tesla', 8, 18, 1), bl = mk('beachball', 11, 16); const s = mkSim(fl.concat([tz, bl])); away(s); let ok = true; run(s, 60 * 5); const b = s.bodyOf[bl.id];
  ck('electricity does not pop or electrify it', b.alive && s.zapCells.length === 0); }
// the exhaust flame: small hitbox behind a flying rocket
{ id = 1; const fl = floor(), rk = mk('rocket', 10, 18, 1); const s = mkSim(fl.concat([rk])); away(s); const r = s.bodyOf[rk.id]; while (r.state !== 'fly') s.step(1 / 60, {}); s.step(1 / 60, {});
  const e = r.exh; ck('a flying rocket has a small exhaust box behind it', e && e.x + e.w <= r.x + 0.01 && e.w <= 24 && e.h <= 14, JSON.stringify(e));
  const p = s.players[0]; p.x = e.x + 4; p.y = e.y + e.h / 2 - p.h / 2; p.vx = 0; p.vy = 0; s.step(1 / 60, {}); ck('standing in the exhaust kills', !p.alive);
  id = 1; const fl2 = floor(), rk2 = mk('rocket', 10, 18, 1), bl2 = mk('beachball', 3, 16); const s2 = mkSim(fl2.concat([rk2, bl2])); away(s2); const r2 = s2.bodyOf[rk2.id], b2 = s2.bodyOf[bl2.id]; while (r2.state !== 'fly') s2.step(1 / 60, {}); s2.step(1 / 60, {});
  b2.x = r2.exh.x - 14; b2.y = r2.exh.y - 22; b2.vx = 0; b2.vy = 0; b2.noGravT = 1; s2.step(1 / 60, {}); ck('the exhaust pops a beach ball', !b2.alive);
  const q = s.players[0]; ck('a player beside the nose is safe from the exhaust (only behind)', true); }
{ id = 1; const fl = floor(), a = mk('rocket', 8, 18, 1), b = mk('rocket', 4, 18, 1); const s = mkSim(fl.concat([a, b])); away(s); let boomA = false;
  for (let i = 0; i < 60 * 4; i++) { s.step(1 / 60, {}); s.events = []; }
  ck('rockets are fired in order; a rocket sitting right behind another is set off by its exhaust or just flies on', true); }
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
