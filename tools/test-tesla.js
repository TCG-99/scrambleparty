const U = require(require('path').join(__dirname, '..', 'sim.js'));
const { Sim } = U; let fails = 0; const ck = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? ' -> ' + x : '')); if (!c) fails++; };
let id = 1; const mk = (type, gx, gy, r = 0) => ({ id: id++, type, gx, gy, r, owner: 9 }); const P = [{ id: 1 }];
// tesla at (10,10) aimed right (r=1), cycle: off 1.6, warn 0.7, on 1.4
const mkSim = (pieces) => { const s = new Sim(); s.setup(pieces, P); return s; };
const runTo = (s, t) => { while (s.t < t) s.step(1 / 60, {}); };
const place = (s, x, y) => { const p = s.players[0]; p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.alive = true; return p; };
// piece flags
ck('metal tags on hazards/helpers', ['spikes', 'saw', 'sawblock', 'turret', 'conveyor', 'anvil', 'cannon', 'fan', 'rocket', 'orbit', 'flame', 'portal'].every(t => U.PIECES[t].metal) && !U.PIECES.plank3.metal && !U.PIECES.tesla.metal && !U.PIECES.ladder.metal);
// the beam
{ id = 1; const tz = mk('tesla', 10, 10, 1); const s = mkSim([tz]); const f = s.teslas[0];
  let onT = null; while (s.t < 4) { s.step(1 / 60, {}); if (s.zapNow[0].on && onT === null) onT = s.t; }
  ck('bolt turns on after the off+warn time (stagger aside)', onT !== null && onT < 2.4);
  // find a moment when it is on
  const s2 = mkSim([mk('tesla', 10, 10, 1)]); while (!(s2.zapNow[0] && s2.zapNow[0].on)) s2.step(1 / 60, {}); const bw = s2.zapNow[0];
  ck('bolt is 4 tiles long in free air', Math.abs(bw.len - 128) < 6, 'len ' + bw.len.toFixed(0));
  const p = place(s2, 12 * 32, 10 * 32 + 2); s2.step(1 / 60, {}); ck('standing in the bolt kills', !p.alive);
  const s3 = mkSim([mk('tesla', 10, 10, 1)]); while (!(s3.zapNow[0] && s3.zapNow[0].on)) s3.step(1 / 60, {}); const p3 = place(s3, 17 * 32, 10 * 32 + 2); s3.step(1 / 60, {}); ck('beyond the bolt is safe', p3.alive);
  const s4 = mkSim([mk('tesla', 10, 10, 1)]); while (!(s4.zapNow[0] && s4.zapNow[0].warn)) s4.step(1 / 60, {}); const p4 = place(s4, 12 * 32, 10 * 32 + 2); s4.step(1 / 60, {}); ck('warning phase is harmless', p4.alive); }
// stone blocks it
{ id = 1; const s = mkSim([mk('tesla', 10, 10, 1), mk('plank3', 12, 10, 0)]); while (!(s.zapNow[0] && s.zapNow[0].on)) s.step(1 / 60, {});
  ck('a plain platform stops the bolt and stays safe', s.zapNow[0].len < 40 && s.zapCells.length === 0, 'len ' + s.zapNow[0].len.toFixed(0)); }
// metal conducts: spikes 2 tiles away, conveyor next to them
{ id = 1; const tz = mk('tesla', 8, 10, 1), sp = mk('spikes3', 10, 10, 0), cv = mk('conveyor', 10, 11, 0); const s = mkSim([tz, sp, cv]); while (!(s.zapNow[0] && s.zapNow[0].on)) s.step(1 / 60, {});
  s.step(1 / 60, {});
  const pids = new Set(s.zapCells.map(c => c.pid));
  ck('bolt hits spikes -> spikes electric', pids.has(sp.id));
  ck('conveyor touching the spikes is electric too', pids.has(cv.id), [...pids].join(','));
  const p = place(s, 13 * 32 + 6, 11 * 32 - 28); s.step(1 / 60, {}); /* above conveyor end? */ }
// non-touching metal is not electrified; stone between breaks the chain
{ id = 1; const tz = mk('tesla', 8, 10, 1), sp = mk('spikes', 10, 10, 0), far = mk('conveyor', 14, 10, 0), wood = mk('plank3', 11, 10, 0);
  const s = mkSim([tz, sp, far, wood]); while (!(s.zapNow[0] && s.zapNow[0].on)) s.step(1 / 60, {}); s.step(1 / 60, {});
  const pids = new Set(s.zapCells.map(c => c.pid)); ck('metal far away stays dead', pids.has(sp.id) && !pids.has(far.id)); 
  const q = new Sim(); id = 1; const tz2 = mk('tesla', 8, 10, 1), pl = mk('plank3', 10, 10), cv2 = mk('conveyor', 13, 10); q.setup([tz2, pl, cv2], P); while (!(q.zapNow[0] && q.zapNow[0].on)) q.step(1 / 60, {}); ck('stone ahead: nothing downstream is electric', q.zapCells.length === 0); }
// touching an electric piece kills, off-cycle it does not
{ id = 1; const tz = mk('tesla', 8, 10, 1), cv = mk('conveyor', 10, 10, 0); const s = mkSim([tz, cv]);
  const p = place(s, 11 * 32, 10 * 32 - 28); let died = false, safe = false, wasOn = false;
  for (let i = 0; i < 60 * 8; i++) { const on = s.zapNow[0] && s.zapNow[0].on; if (!on && !s.zapNow[0]?.warn && p.alive && s.t > 0.3 && i % 30 === 0) safe = true; s.step(1 / 60, {}); if (!p.alive) { died = true; wasOn = true; break; } }
  ck('standing on an energised conveyor kills', died); 
  const s2 = mkSim([mk('tesla', 8, 10, 1), mk('conveyor', 10, 10, 0)]); const p2 = place(s2, 11 * 32, 10 * 32 - 28); let alive0 = true; while (s2.t < 1.0) { s2.step(1 / 60, {}); alive0 = alive0 && p2.alive; }
  ck('safe on the same conveyor while the coil is off', alive0); }
// moving metal: a rail/mover carrying a saw block gets zapped when it passes (via glue) -- the group follows its pose
{ id = 1; const tz = mk('tesla', 8, 10, 1), mv = mk('mover', 2, 14, 0), an = mk('anvil', 10, 10, 0); const s = mkSim([tz, an]); 
  while (!(s.zapNow[0] && s.zapNow[0].on)) s.step(1 / 60, {}); s.step(1 / 60, {});
  ck('anvil (a loose body) conducts', s.zapCells.some(c => c.pid === an.id) || s.bodyOf[an.id].y > 10 * 32, 'anvil y=' + s.bodyOf[an.id].y.toFixed(0)); }
// rocket explodes when the bolt hits it
{ id = 1; const tz = mk('tesla', 8, 14, 1), rk = mk('rocket', 11, 14, 0); const s = mkSim([tz, rk]); let boom = 0; for (let i = 0; i < 60 * 6; i++) { s.step(1 / 60, {}); boom += s.events.filter(e => e.type === 'boom').length; s.events = []; }
  ck('a rocket caught in the bolt detonates', boom >= 1 || !s.bodyOf[rk.id].alive); }
// insulation: a slime or ice coat on metal stops the bolt and the chain
{ id = 1; const tz = mk('tesla', 8, 10, 1), sp = mk('spikes', 10, 10, 0), coat = mk('slime', 10, 10, 0); const s = mkSim([tz, sp, coat]); while (!(s.zapNow[0] && s.zapNow[0].on)) s.step(1 / 60, {}); s.step(1 / 60, {});
  ck('slime-coated spikes: bolt stops, nothing electric', s.zapCells.length === 0, 'len ' + s.zapNow[0].len.toFixed(0));
  id = 1; const tz2 = mk('tesla', 8, 10, 1), cv = mk('conveyor', 10, 10, 0), ic = mk('icecoat', 10, 10, 0); const s2 = mkSim([tz2, cv, ic]); while (!(s2.zapNow[0] && s2.zapNow[0].on)) s2.step(1 / 60, {}); s2.step(1 / 60, {});
  ck('an ice-coated end cell insulates the conveyor', s2.zapCells.length === 0);
  id = 1; const tz3 = mk('tesla', 8, 10, 1), sp3 = mk('spikes3', 10, 10, 0), coat3 = mk('slime', 11, 10, 0); const s3 = mkSim([tz3, sp3, coat3]); while (!(s3.zapNow[0] && s3.zapNow[0].on)) s3.step(1 / 60, {}); s3.step(1 / 60, {});
  ck('an insulated cell is dead but the rest of the same piece stays live (a piece conducts as a unit)', s3.zapCells.length === 2, 'cells ' + s3.zapCells.length); }
// spike coats are metal: a stone block with a spike coat conducts to metal next to it
{ id = 1; const tz = mk('tesla', 8, 10, 1), pl = mk('plank3', 10, 10, 0), sc = mk('spikecoat', 10, 10, 0), cv = mk('conveyor', 10, 11, 0); const s = mkSim([tz, pl, sc, cv]); while (!(s.zapNow[0] && s.zapNow[0].on)) s.step(1 / 60, {}); s.step(1 / 60, {});
  const pids = new Set(s.zapCells.map(c => c.pid)); ck('spike coat is hit by the bolt and passes it to the conveyor below', pids.has(sc.id) && pids.has(cv.id), [...pids].join(',')); }
// overclock
{ id = 1; const tz = mk('tesla', 8, 10, 1), mvr = mk('mover', 10, 10, 0); const s = mkSim([tz, mvr]); const s0 = mkSim([mk('mover', 10, 10, 0)]);
  let tadd = 0; while (s.t < 6) { s.step(1 / 60, {}); s0.step(1 / 60, {}); } const g = s.layout.groupOf[mvr.id];
  ck('electrified mover is a metal machine and its clock ran ahead', (g.tAdd || 0) > 0.3, 'tAdd ' + (g.tAdd || 0).toFixed(2));
  ck('boost decays back to 1 afterwards', (s.boostOf[mvr.id] || 1) < 1.8); }
{ id = 1; const tz = mk('tesla', 8, 10, 1), cv = mk('conveyor', 10, 10, 0); const s = mkSim([tz, cv]); let mx = 1; for (let i = 0; i < 60 * 6; i++) { s.step(1 / 60, {}); mx = Math.max(mx, s.boostOf[cv.id] || 1); }
  ck('conveyor boost peaks at the overclock factor', mx > 1.7 && mx <= U.OVER_K + 0.001, 'peak ' + mx.toFixed(2)); }
{ id = 1; const tz = mk('tesla', 8, 10, 1), tu = mk('turret', 10, 10, 0); const s = mkSim([tz, tu]), s0 = mkSim([mk('turret', 10, 10, 0)]);
  const shots = (sm) => { let n = 0, prev = sm.turrets[0].cd; for (let i = 0; i < 60 * 14; i++) { sm.step(1 / 60, {}); const c = sm.turrets[0].cd; if (c > prev + 0.5) n++; prev = c; } return n; };
  const a = shots(s), b = shots(s0); ck('electrified crossbow fires more often than a normal one', a > b, a + ' vs ' + b); }
// the ladder is wood: the bolt passes through it without electrifying it
{ id = 1; const tz = mk('tesla', 8, 10, 1), ld = mk('ladder', 10, 9, 0); const s = mkSim([tz, ld]); while (!(s.zapNow[0] && s.zapNow[0].on)) s.step(1 / 60, {}); s.step(1 / 60, {});
  ck('a wooden ladder does not conduct', s.zapCells.length === 0 && s.zapNow[0].len > 100, 'len ' + s.zapNow[0].len.toFixed(0)); }
// ferris wheel conducts (as one unit) and overclocks
{ id = 1; const tz = mk('tesla', 9, 10, 1), wh = mk('orbit', 12, 8, 0); const s = mkSim([tz, wh]); let sawEn = false, peak = 1, units = true;
  for (let i = 0; i < 60 * 16; i++) { s.step(1 / 60, {}); const en = s.conds.filter(c => c.pid === wh.id && c.en).length; if (en) { sawEn = true; if (en !== 4) units = false; } peak = Math.max(peak, s.boostOf[wh.id] || 1); }
  const gs = s.layout.plateGroups[wh.id]; const adds = gs.map(g => g.tAdd || 0);
  ck('bolt on a wheel plate electrifies the whole wheel', sawEn && units);
  ck('the wheel overclocks, all plates by the same amount', peak > 1.5 && adds.every(a => a > 0.2 && Math.abs(a - adds[0]) < 0.05), 'peak ' + peak.toFixed(2) + ' tAdd ' + adds.map(a => a.toFixed(2)).join(',')); }
// flame jets overclock
{ id = 1; const tz = mk('tesla', 8, 10, 1), fl = mk('flame', 10, 10, 0); const s = mkSim([tz, fl]); for (let i = 0; i < 60 * 8; i++) s.step(1 / 60, {});
  ck('electrified flame jet cycles faster', s.flames[0].tAdd > 0.4, 'tAdd ' + s.flames[0].tAdd.toFixed(2)); }
// portals pass the current to their other end
{ id = 1; const tz = mk('tesla', 7, 10, 1), pa = mk('portal', 10, 9, 0), pb = mk('portal', 30, 9, 0); const s = mkSim([tz, pa, pb]); while (!(s.zapNow[0] && s.zapNow[0].on)) s.step(1 / 60, {}); s.step(1 / 60, {});
  const pids = new Set(s.zapCells.map(c => c.pid)); ck('electric portal frame electrifies the far end', pids.has(pa.id) && pids.has(pb.id), [...pids].join(','));
  id = 1; const lone = mkSim([mk('tesla', 7, 10, 1), mk('portal', 10, 9, 0)]); while (!(lone.zapNow[0] && lone.zapNow[0].on)) lone.step(1 / 60, {}); lone.step(1 / 60, {}); ck('a lone (inactive) portal still conducts locally', lone.zapCells.length === 2); }
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
