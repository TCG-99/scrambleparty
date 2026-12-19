const U = require(require('path').join(__dirname, '..', 'sim.js'));
const { Sim } = U; let fails = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!c) fails++; };
let id = 1; const mk = (type, gx, gy, r = 0) => ({ id: id++, type, gx, gy, r, owner: 9 });
const P = [{ id: 1 }];
const IN = (o) => ({ 1: o });
// 1. you sink slowly and fall out of the bottom (no floor under the block)
{ const g = mk('slimeblock', 16, 8); const s = new Sim(); s.setup([g], P); const p = s.players[0];
  p.x = 16 * 32 + 22; p.y = 7 * 32; p.vy = 0; p.onGround = false;
  let maxVy = 0, inside = 0, t = 0; for (let i = 0; i < 60 * 6 && p.y < 10 * 32; i++) { s.step(1 / 60, {}); t += 1 / 60; if (p.y + p.h * 0.6 > 8 * 32 && p.y + p.h * 0.6 < 10 * 32) { inside++; if (inside > 3) maxVy = Math.max(maxVy, p.vy); } }
  ck('sinks at the slow sink speed, not at full fall speed', maxVy <= U.GOO_SINK + 1 && inside > 60, 'max vy ' + maxVy.toFixed(0) + ' frames inside ' + inside);
  for (let i = 0; i < 60 * 3; i++) s.step(1 / 60, {});
  ck('then drops out of the bottom and keeps falling', p.y > 10 * 32 || p.onGround); }
// 2. it is not solid: you can walk into it from the side, and run on to the other side slowly
{ id = 1; const g = mk('slimeblock', 16, 17); const s = new Sim(); s.setup([g], P); const p = s.players[0];
  p.x = 14 * 32; p.y = 19 * 32 - 28; for (let i = 0; i < 20; i++) s.step(1 / 60, IN({ ax: 1 }));
  ck('walking into the side goes in (it has no wall)', p.x + p.w > 16 * 32 + 6, 'x=' + p.x.toFixed(0)); }
// 3. gloopy: slower than running on the open floor
{ id = 1; const g = mk('slimeblock', 10, 17); const s = new Sim(); s.setup([g], P); const p = s.players[0];
  p.x = 10 * 32 + 12; p.y = 18 * 32; p.vy = 0; let vmax = 0; for (let i = 0; i < 30; i++) { s.step(1 / 60, IN({ ax: 1 })); if (p.x + 10 < 12 * 32 - 2) vmax = Math.max(vmax, p.vx); }
  ck('movement inside is slowed like slime', vmax > 0 && vmax < 240 * 0.6, 'vx ' + vmax.toFixed(0)); }
// 4. you can hop out of it
{ id = 1; const g = mk('slimeblock', 16, 12); const s = new Sim(); s.setup([g], P); const p = s.players[0];
  p.x = 16 * 32 + 22; p.y = 12 * 32 + 20; p.vy = 0; p.onGround = false; for (let i = 0; i < 10; i++) s.step(1 / 60, {});
  const y0 = p.y; let minY = y0; for (let i = 0; i < 30; i++) { s.step(1 / 60, IN({ jump: i < 12 })); minY = Math.min(minY, p.y); }
  ck('jumping inside it lifts you', minY < y0 - 12, 'rose ' + (y0 - minY).toFixed(0) + 'px'); }
// 5. glues to what touches it: a plank beside it follows the block when the block rides a mover
{ id = 1; const g = mk('slimeblock', 10, 10), pl = mk('plank3', 12, 10), mv = mk('mover', 5, 8); const s = new Sim(); s.setup([g, pl], P);
  ck('block and plank beside it are one group', s.layout.groupOf[g.id] === s.layout.groupOf[pl.id], 'groups ' + s.layout.groups.length); }
{ id = 1; const g = mk('slimeblock', 10, 17); const s = new Sim(); s.setup([g], P);
  ck('a block touching the ground platform is glued to the world (static)', s.layout.groupOf[g.id].isStatic); }
// 6. no coats on it
{ id = 1; const g = mk('slimeblock', 10, 10); ck('coats cannot go on a slime block', !U.canPlaceCoat([g], 'slime', 10, 10, 0) && !U.canPlaceCoat([g], 'icecoat', 10, 10, 0) && !U.canPlaceCoat([g], 'spikecoat', 10, 10, 0)); }
// 7. loose bodies sink too (an anvil dropped in)
{ id = 1; const g = mk('slimeblock', 16, 12), an = mk('anvil', 16, 6); const s = new Sim(); s.setup([g, an], P); const b = s.bodyOf[an.id];
  let maxvy = 0, inb = 0; for (let i = 0; i < 60 * 4; i++) { s.step(1 / 60, {}); if (b.alive && b.y + b.h * 0.6 > 12 * 32 + 6 && b.y + b.h * 0.6 < 14 * 32) { if (++inb > 3) maxvy = Math.max(maxvy, b.vy); } }
  ck('an anvil slows right down inside the block', maxvy < U.GOO_SINK * 1.3 + 2 && maxvy > 0, 'max vy ' + maxvy.toFixed(0)); }
// 8. a block on top of solid ground: you do not fall through the floor, you stand on the ground inside it
{ id = 1; const g = mk('slimeblock', 4, 17); const s = new Sim(); s.setup([g], P); const p = s.players[0];
  p.x = 4 * 32 + 22; p.y = 17 * 32; for (let i = 0; i < 120; i++) s.step(1 / 60, {}); ck('ground under it still holds you', p.alive && p.y + p.h <= 19 * 32 + 1 && p.onGround, 'y=' + p.y.toFixed(0)); }
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
