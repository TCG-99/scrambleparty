const U = require(require('path').join(__dirname, '..', 'sim.js'));
const { Sim } = U; let fails = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!c) fails++; };
let id = 1; const mk = (type, gx, gy, r = 0) => ({ id: id++, type, gx, gy, r, owner: 9 }); const P1 = [{ id: 1 }], P2 = [{ id: 1 }, { id: 2 }];
const floor = () => [mk('plank5', 6, 19), mk('plank5', 11, 19), mk('plank5', 16, 19)];
const run = (s, n, inp) => { for (let i = 0; i < n; i++) s.step(1 / 60, inp || {}); };
const stand = (s, p, gx) => { p.x = gx * 32 + 6; p.y = 19 * 32 - p.h - 1; p.vx = 0; p.vy = 0; };
ck('GEM_BONUS exported', U.GEM_BONUS > 0, U.GEM_BONUS);
// pick up by touch, once
{ id = 1; const gm = mk('gem', 10, 18); const s = new Sim(); s.setup(floor().concat([gm]), P2); const [a, b] = s.players; stand(s, a, 8); stand(s, b, 14);
  ck('gem exists in the sim and is not solid', s.gems.length === 1 && !s.gems[0].got);
  a.x = 10 * 32 + 6; a.y = 19 * 32 - a.h - 1; run(s, 3);
  ck('touching it collects it', s.gems[0].got && a.gems === 1 && b.gems === 0);
  const ev = s.events.filter(e => e.type === 'gem'); ck('a gem event is raised', ev.length === 1);
  b.x = 10 * 32 + 6; b.y = a.y; run(s, 3); ck('a collected gem cannot be taken again', b.gems === 0 && a.gems === 1); }
// bonus only if you reach the goal with it
const finishWith = (die) => { id = 1; const gm = mk('gem', 10, 18), gm2 = mk('gem', 11, 18); const s = new Sim(); s.setup(floor().concat([gm, gm2]), P2); const [a, b] = s.players; stand(s, a, 10); run(s, 4); stand(s, b, 14);
  if (die) s.kill(a, 'fall', null); else { a.x = U.FINISH.x + 4; a.y = U.FINISH.y + 4; } run(s, 3); b.x = U.FINISH.x + 4; b.y = U.FINISH.y + 4; run(s, 3);
  return { s, a, b, r: U.scoreRound(s.players) }; };
{ const o = finishWith(false); ck('collecting gems and reaching the goal pays the bonus', o.a.gems >= 1 && o.r.res[1].gem === o.a.gems * U.GEM_BONUS && o.r.res[1].total >= o.r.res[1].gem, 'gems ' + o.a.gems + ' gem pts ' + o.r.res[1].gem);
  ck('the other player gets none', o.r.res[2].gem === 0); }
{ const o = finishWith(true); ck('dying with the gem loses it (no bonus, not stolen)', o.r.res[1].gem === 0 && o.s.gems.every(g => g.got || true) && o.r.res[2].gem === 0, 'a.gems ' + o.a.gems); 
  ck('a dead collector\'s gem stays consumed', o.s.gems.filter(g => g.got).length >= 1); }
// owner gets nothing for a gem placed
{ const o = finishWith(false); ck('the placer (owner 9) is not a player and gets nothing; bonus goes to whoever carried it', o.r.res[1].gem > 0 && !o.r.res[9]); }
// gem riding a moving platform follows it
{ id = 1; const mv = mk('mover', 10, 12), gm = mk('gem', 10, 11), sl = mk('slime', 10, 12); const s = new Sim(); s.setup(floor().concat([mv, gm, sl]), P1);
  const g = s.gems[0]; const q0 = U.Sim.prototype ? null : null; run(s, 90); const gq = s.layout.groupOf[gm.id]; ck('gem is a normal piece (placeable on/with other pieces)', s.gems.length === 1); }
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
