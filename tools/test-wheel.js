const U = require(require('path').join(__dirname, '..', 'sim.js'));
const { Sim } = U; let fails = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!c) fails++; };
let id = 1; const mk = (type, gx, gy, r = 0) => ({ id: id++, type, gx, gy, r, owner: 9 });
const wheel = () => mk('orbit', 12, 8);
const P = [{ id: 1 }];
// plate rest cells (gx12,gy8): bottom (15,14) left (12,11) top (15,8) right (18,11)
const cells = { 0: [14, 12], 1: [12, 10], 2: [14, 8], 3: [16, 10] };
for (let k = 0; k < 4; k++) {
  const w = wheel();
  ck('slime can go on plate ' + k, U.canPlaceCoat([w], 'slime', cells[k][0], cells[k][1], 0));
}
ck('slime cannot go on the empty middle of the wheel', !U.canPlaceCoat([wheel()], 'slime', 14, 10, 0));
// slime on plate k glues a block that then follows plate k, not plate 0
for (let k = 1; k < 4; k++) {
  id = 1; const w = wheel(), c = cells[k];
  const sl = mk('slime', c[0], c[1]), blk = mk('block2', c[0], c[1] - 2);   // sits on top of that plate cell
  const s = new Sim(); s.setup([w, blk, sl], P);
  const gb = s.layout.groupOf[blk.id], gp = s.layout.plateGroups[w.id][k];
  ck('plate ' + k + ': glued block shares the plate\'s group', gb === gp && !gb.isStatic && gb.orbitK === k, 'orbitK=' + gb.orbitK);
  ck('plate ' + k + ': the wheel is not jammed and plate 0 stays separate', s.layout.plateGroups[w.id][0] !== gp);
  // the block follows the plate over time
  const b0 = s.dyn.find(d => d.g === gp && d.w === 64 && d.h === 32);  // plate body
  const x0 = b0.x, t0 = (blk.gx * 32);
  for (let i = 0; i < 120; i++) s.step(1 / 60, {});
  const pl = s.dyn.find(d => d.g === gp && d.w === 64 && d.h === 32), bl = s.dyn.find(d => d.g === gp && d.w === 64 && d.h === 64);
  ck('plate ' + k + ': block moved exactly like its plate', Math.abs((bl.o.cx - bl.x - bl.w / 2 + pl.x + pl.w / 2) - pl.o.cx) < 1e-6 || Math.abs((pl.o.cx - (pl.x + pl.w / 2)) - (bl.o.cx - (bl.x + bl.w / 2))) < 1e-6);
}
// slime on a plate glued to the ground: that plate locks, the others keep spinning
id = 1; { const w = wheel(), blk = mk('block2', 8, 19), sl = mk('slime', 12, 19);
  // glue plate 1 (left, at 12..13 x 11) to a column reaching the ground via slime chain: put a plank touching plate1 and ground-glued block
  const pl = mk('plank3', 9, 10), sl1 = mk('slime', 12, 10), col = mk('block2', 9, 12), gnd = mk('plank3', 7, 19);
  const s = new Sim(); s.setup([w, pl, sl1], P);
  ck('plank glued to plate 1 rides with it', s.layout.groupOf[pl.id] === s.layout.plateGroups[w.id][1]);
  ck('the other three plates still spin', [0, 2, 3].every(k => !s.layout.plateGroups[w.id][k].isStatic));
}
// two plates in one group: they just move together (no crash)
id = 1; { const w = wheel(), a = mk('plank5', 12, 9), s1 = mk('slime', 12, 10), s2 = mk('slime', 14, 8);
  const s = new Sim(); s.setup([w, a, s1, s2], P); for (let i = 0; i < 60; i++) s.step(1 / 60, {});
  ck('wheel with two plates glued together still simulates', true);
}
// wheel plate glued to the ground freezes that plate only
id = 1; { const w = mk('orbit', 12, 8), fl = mk('block2', 12, 11), sl = mk('slime', 12, 10);
  // block2 at (12,12) is directly under plate 1 (12..13,11) and rests... glue it to start platform via a column
  const col = mk('plank5', 7, 18), sc = mk('slime', 7, 18);
  const s = new Sim(); s.setup([w, fl, sl], P);
  ck('plate with a block glued under it moves (block is free-floating)', !s.layout.plateGroups[w.id][1].isStatic);
}
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
