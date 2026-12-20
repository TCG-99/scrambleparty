const U = require(require('path').join(__dirname, '..', 'sim.js'));
const { Sim, PIECES } = U;
let fails = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!c) fails++; };
let id = 1;
const mk = (type, gx, gy, r = 0, extra = {}) => Object.assign({ id: id++, type, gx, gy, r, owner: 9 }, extra);
function run(pieces, players, secs, inputsFn) {
  const s = new Sim(); s.setup(pieces, players);
  for (let i = 0; i < secs * 60; i++) s.step(1 / 60, inputsFn ? inputsFn(s, i) : {});
  return s;
}
const P = [{ id: 1 }];
// 1. falls straight down and lands on the start platform
let a = mk('anvil', 3, 5);
let s = run([a], P, 3);
let b = s.bodyOf[a.id];
ck('anvil is a free body', !!b);
ck('falls and rests on the ground (top at row 19)', Math.abs(b.y + b.h - 19 * 32) < 1.5 && b.onGround, 'y=' + b.y.toFixed(1));
// 2. kills a player under it
id = 1; a = mk('anvil', 3, 3);
s = new Sim(); s.setup([a], P);
s.players[0].x = 3 * 32 + 6; s.players[0].y = 19 * 32 - 28;
let died = false; for (let i = 0; i < 180 && !died; i++) { s.step(1 / 60, {}); died = !s.players[0].alive; }
ck('falling anvil kills player below', died && s.players[0].cause.type === 'anvil' && s.players[0].cause.owner === 9);
// 3. resting anvil is a solid you can stand on and is not deadly
id = 1; a = mk('anvil', 3, 18);
s = run([a], P, 1.0, () => ({}));
s.players[0].x = 3 * 32 + 6; s.players[0].y = 18 * 32 - 40;
for (let i = 0; i < 90; i++) s.step(1 / 60, {});
ck('player stands on resting anvil, alive', s.players[0].alive && s.players[0].onGround && Math.abs(s.players[0].y + 28 - s.bodyOf[a.id].y) < 1.5);
// 4. glued by slime to the ground platform: stays put (solid), does not fall
id = 1; const pl = mk('plank3', 10, 10), an = mk('anvil', 10, 11), sl = mk('slime', 10, 11);
s = run([pl, an, sl], P, 2);
ck('slimed anvil is not a free body', !s.bodyOf[an.id] && s.heavies.length === 1);
// 5. anvil glued to a spinner is deadly while swinging
id = 1; const sp = mk('spinner3', 10, 8), an2 = mk('anvil', 13, 9), sl2 = mk('slime', 12, 9);
s = new Sim(); s.setup([sp, an2, sl2], P);
ck('anvil glued to spinner', s.heavies.length === 1 && !s.heavies[0].g.isStatic);
// 6. slides on ice, carried by conveyor
id = 1; const cv = mk('conveyor', 8, 14), an3 = mk('anvil', 9, 12);
s = run([cv, an3], P, 2);
ck('conveyor carries the anvil', s.bodyOf[an3.id].x > 9 * 32 + 20, 'x=' + s.bodyOf[an3.id].x.toFixed(1));
// 7. dash panel flings it sideways
id = 1; const ds = mk('dash', 6, 15, 2), an4 = mk('anvil', 6, 12);
s = new Sim(); s.setup([ds, an4], P); let maxvx = 0; for (let i = 0; i < 90; i++) { s.step(1 / 60, {}); maxvx = Math.max(maxvx, s.bodyOf[an4.id].vx); }
ck('dash panel launches the anvil along its arrow', maxvx > 300, 'vx=' + maxvx.toFixed(0));
// 8. bounce pad
id = 1; const bp = mk('bounce', 6, 15, 0), an5 = mk('anvil', 6, 10);
s = new Sim(); s.setup([bp, an5], P); let minvy = 0; for (let i = 0; i < 120; i++) { s.step(1 / 60, {}); minvy = Math.min(minvy, s.bodyOf[an5.id].vy); }
ck('spring bounces the anvil up', minvy < -300, 'vy=' + minvy.toFixed(0));
// 9. cannon
id = 1; const cn = mk('cannon', 6, 14, 2), an6 = mk('anvil', 6, 10);
s = new Sim(); s.setup([cn, an6], P); let capt = false; for (let i = 0; i < 200; i++) { s.step(1 / 60, {}); if (s.events.some(e => e.type === 'cannon')) capt = true; s.events = []; }
ck('cannon fires the anvil', capt);
// 10. black hole swallows
id = 1; const bh = mk('blackhole', 5, 14), an7 = mk('anvil', 6, 10);
s = run([bh, an7], P, 4);
ck('black hole eats the anvil', !s.bodyOf[an7.id].alive);
// 11. falls off the world
id = 1; const an8 = mk('anvil', 20, 5); s = run([an8], P, 3);
ck('anvil over the gap falls out of the world quietly', !s.bodyOf[an8.id].alive);
// 12. frozen slime: slime on an ice platform is not sticky and is slippery
id = 1; const ic = mk('ice', 12, 17), sl3 = mk('slime', 13, 17);
s = new Sim(); s.setup([ic, sl3], P);
ck('slime on ice is frozen', s.zones.some(z => z.coat === 'slime' && z.frozen));
// 13. slime on plain block is not frozen; ice coat on slime freezes it
id = 1; const pk = mk('plank3', 12, 17), sl4 = mk('slime', 13, 17);
s = new Sim(); s.setup([pk, sl4], P);
ck('slime on plank is sticky', s.zones.some(z => z.coat === 'slime' && !z.frozen));
id = 1; const pk2 = mk('plank3', 12, 17), sl5 = mk('slime', 13, 17), ic5 = mk('icecoat', 13, 17);
ck('ice coat can go on slime', U.canPlaceCoat([pk2, sl5], 'icecoat', 13, 17, 0));
ck('slime on slime makes super slime (once)', U.canPlaceCoat([pk2, sl5], 'slime', 13, 17, 0));
s = new Sim(); s.setup([pk2, sl5, ic5], P);
ck('ice coat freezes slime beneath', s.zones.some(z => z.coat === 'slime' && z.frozen));
ck('slime can go on ice coat', U.canPlaceCoat([pk2, ic5], 'slime', 13, 17, 0));
ck('spike cannot stack on a coat', !U.canPlaceCoat([pk2, ic5], 'spikecoat', 13, 17, 0));
// frozen slime does not stick the player
id = 1; const pk3 = mk('plank3', 12, 17), ic6 = mk('icecoat', 13, 17), sl6 = mk('slime', 13, 17);
s = new Sim(); s.setup([pk3, ic6, sl6], P);
s.players[0].x = 13 * 32 + 6; s.players[0].y = 17 * 32 - 30; for (let i = 0; i < 30; i++) s.step(1 / 60, {});
ck('standing on frozen slime does not stick', !s.players[0].slimed);
id = 1; const pk4 = mk('plank3', 12, 17), sl7 = mk('slime', 13, 17);
s = new Sim(); s.setup([pk4, sl7], P);
s.players[0].x = 13 * 32 + 6; s.players[0].y = 17 * 32 - 30; for (let i = 0; i < 30; i++) s.step(1 / 60, {});
ck('standing on plain slime sticks', s.players[0].slimed);
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
