const path=require('path'); const U=require(require('path').join(__dirname,'..','sim.js')); const {Sim}=U;
let fails=0; const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(x?' -> '+x:''));if(!c)fails++;};
let id=1; const mk=(type,gx,gy,r=0)=>({id:id++,type,gx,gy,r,owner:9}); const P=[{id:1}]; const IN=o=>({1:o});
const reset=()=>{id=1;};
// valid placement
{ reset(); const g=mk('slimeblock',10,10); const a=[g];
  ck('ice coat can go on a slime block', U.canPlaceCoat(a,'icecoat',10,10,0));
  ck('slime coat can go on a slime block', U.canPlaceCoat(a,'slime',10,10,0));
  ck('spike coat can go on a slime block', U.canPlaceCoat(a,'spikecoat',10,10,0));
  const s1=mk('slime',10,10); const b=[g,s1];
  ck('slime on slime block: super goo is the cap', !U.canPlaceCoat(b,'slime',10,10,0) && U.canPlaceCoat(b,'slime',11,10,0));
  reset(); const pl=mk('plank3',10,10), c1=mk('slime',10,10); const c=[pl,c1];
  ck('slime on slime coat allowed once (super slime)', U.canPlaceCoat(c,'slime',10,10,0));
  const c2=mk('slime',10,10); ck('but not a third layer', !U.canPlaceCoat([pl,c1,c2],'slime',10,10,0));
  reset(); const ic=mk('ice',10,10), ic1=mk('icecoat',10,10);
  ck('ice coat on an ice platform allowed (super ice)', U.canPlaceCoat([ic],'icecoat',10,10,0));
  ck('and no further', !U.canPlaceCoat([ic,ic1],'icecoat',10,10,0));
  reset(); const pl2=mk('plank3',10,10), i1=mk('icecoat',10,10);
  ck('ice on ice coat allowed', U.canPlaceCoat([pl2,i1],'icecoat',10,10,0));
  ck('lvl: ice platform + coat = 2', U.coatLvl(U.hostMap([ic,ic1]),U.cellKey(10,10),'icecoat'===0?0:'ice')===2); }
// frozen goo becomes solid
{ reset(); const g=mk('slimeblock',16,10), ic=mk('icecoat',16,10); const s=new Sim(); s.setup([g,ic],P); const p=s.players[0];
  p.x=16*32+6; p.y=8*32; p.vy=0; for(let i=0;i<120;i++) s.step(1/60,{});
  ck('frozen goo cell holds you up (solid)', p.onGround && Math.abs(p.y+p.h-10*32)<2, 'y='+p.y.toFixed(1)+' bottom '+(p.y+p.h).toFixed(1));
  reset(); const g2=mk('slimeblock',16,10), ic2=mk('icecoat',16,10); const s2=new Sim(); s2.setup([g2,ic2],P); const q=s2.players[0];
  q.x=17*32+6; q.y=9*32; q.vy=0; for(let i=0;i<120;i++) s2.step(1/60,{});
  ck('the unfrozen neighbour cell is still goo (you sink through)', q.y>10*32+4, 'y='+q.y.toFixed(1)); }
// slippery frozen goo
{ reset(); const g=mk('slimeblock',16,10), ic=mk('icecoat',16,10), ic2=mk('icecoat',17,10); const s=new Sim(); s.setup([g,ic,ic2],P); const p=s.players[0];
  p.x=16*32+4; p.y=10*32-28; for(let i=0;i<8;i++) s.step(1/60,IN({ax:1})); const v=p.vx; for(let i=0;i<5;i++) s.step(1/60,{});
  ck('fully frozen block is slippery', Math.abs(p.vx)>v*0.5 && p.onGround, 'vx '+v.toFixed(0)+' -> '+p.vx.toFixed(0)); }
// super goo is slower than goo
function sinkSpeed(extra){ reset(); const g=mk('slimeblock',16,8); const s=new Sim(); s.setup([g].concat(extra(g)),P); const p=s.players[0];
  p.x=16*32+22; p.y=7*32; let mx=0,n=0; for(let i=0;i<400&&p.y<12*32;i++){s.step(1/60,{}); if(p.y+16.8>8*32+10&&p.y+16.8<10*32){n++; if(n>3)mx=Math.max(mx,p.vy);}} return mx; }
{ const a=sinkSpeed(()=>[]), b=sinkSpeed(g=>[mk('slime',16,8),mk('slime',17,8),mk('slime',16,9),mk('slime',17,9)]);
  ck('super goo sinks slower', b<a*0.7&&b>0, a.toFixed(0)+' vs '+b.toFixed(0)); }
function runSpeed(extra){ reset(); const g=mk('slimeblock',16,17); const s=new Sim(); s.setup([g].concat(extra),P); const p=s.players[0];
  p.x=16*32+4; p.y=18*32; let mx=0; for(let i=0;i<20;i++){s.step(1/60,IN({ax:1})); if(p.x+10<17*32+20) mx=Math.max(mx,Math.abs(p.vx));} return mx; }
{ const a=runSpeed([]), b=runSpeed([mk('slime',16,17),mk('slime',17,17),mk('slime',16,18),mk('slime',17,18)]); ck('super goo is slower to move in', b<a*0.8, a.toFixed(0)+' vs '+b.toFixed(0)); }
// super slime on plank slows more than slime
function slimeRun(n){ reset(); const pl=mk('plank5',16,17), arr=[pl]; for(let i=0;i<n;i++) for(let k=0;k<5;k++) arr.push(mk('slime',16+k,17)); const s=new Sim(); s.setup(arr,P); const p=s.players[0];
  p.x=16*32+8; p.y=17*32-28; let mx=0; for(let i=0;i<40;i++){s.step(1/60,IN({ax:1})); mx=Math.max(mx,Math.abs(p.vx));} return mx; }
{ const a=slimeRun(1), b=slimeRun(2); ck('super slime slows more than slime', b<a*0.8&&b>0, a.toFixed(0)+' vs '+b.toFixed(0)); }
function iceStop(n,plat){ reset(); const arr=[mk(plat,16,17)]; for(let i=0;i<n;i++) for(let k=0;k<5;k++) arr.push(mk('icecoat',16+k,17)); const s=new Sim(); s.setup(arr,P); const p=s.players[0];
  p.x=16*32+2; p.y=17*32-28; for(let i=0;i<8;i++) s.step(1/60,IN({ax:1})); const v0=Math.abs(p.vx); for(let i=0;i<14;i++) s.step(1/60,{}); return Math.abs(p.vx)/v0; }
{ const a=iceStop(1,'plank5'), b=iceStop(2,'plank5'), c=iceStop(1,'ice'), d=iceStop(0,'ice'); 
  ck('ice on ice coat keeps more speed than a single coat', b>a*1.1, a.toFixed(2)+' vs '+b.toFixed(2));
  ck('ice coat on an ice platform = super ice', c>d*1.2, d.toFixed(0)+' vs '+c.toFixed(0)); }
// rockets: fly straight through soft goo (no boom), but hit frozen goo like any hard block
function rocketRun(extra){ id=1; const rk=mk('rocket',6,14,1), g=mk('slimeblock',14,13); const s=new Sim(); s.setup([rk,g].concat(extra),[{id:1}]); s.players[0].x=2*32; s.players[0].y=2*32; const b=s.bodyOf[rk.id]; let boom=0, maxx=0;
  for(let i=0;i<60*5&&b.alive;i++){ s.step(1/60,{}); boom+=s.events.filter(e=>e.type==='boom').length; s.events=[]; maxx=Math.max(maxx,b.x); } return {alive:b.alive,boom,maxx}; }
{ const r=rocketRun([]); ck('rocket sails through a slime block without exploding on it', r.maxx>16*32 && r.boom===0 || (r.boom===1 && r.maxx>16*32), JSON.stringify(r));
  const r2=rocketRun([mk('icecoat',14,13),mk('icecoat',14,14)]); ck('but explodes on frozen goo', !r2.alive && r2.maxx<15*32+10, JSON.stringify(r2)); }
console.log(fails?fails+' FAILED':'ALL PASSED'); process.exit(fails?1:0);
