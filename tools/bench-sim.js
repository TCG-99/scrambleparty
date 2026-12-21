const U=require(require('path').join(__dirname,'..','sim.js'));let id=1;const mk=(type,gx,gy,r=0)=>({id:id++,type,gx,gy,r,owner:9});
function bench(label,pieces,steps){const s=new U.Sim();s.setup(pieces,[{id:1}]);s.players[0].x=96;s.players[0].y=96;
 for(let i=0;i<120;i++)s.step(1/60,{});const t0=process.hrtime.bigint();let on=0;for(let i=0;i<steps;i++){s.step(1/60,{});if(s.zapCells.length)on++;}
 const ms=Number(process.hrtime.bigint()-t0)/1e6;console.log(label.padEnd(34),(ms/steps*1000).toFixed(0)+' us/step','zapFrames',on,'cells',s.zapCells.length);}
const floor=()=>[mk('plank5',6,19),mk('plank5',11,19),mk('plank5',16,19)];
id=1;bench('empty',floor(),600);
id=1;bench('spinner no tesla',floor().concat([mk('spinner3',14,12)]),600);
id=1;bench('spinner + tesla (electrified)',floor().concat([mk('tesla',9,12,1),mk('spinner3',14,12)]),1200);
id=1;bench('big spinner + tesla',floor().concat([mk('tesla',9,12,1),mk('spinner5',14,12)]),1200);
id=1;bench('wheel + tesla',floor().concat([mk('tesla',9,10,1),mk('orbit',12,8)]),1200);
for (const [tx,ty,r] of [[10,12,1],[11,13,1],[10,13,1],[12,12,1]]) { id=1; bench('spinner3 hit? tesla@'+tx+','+ty,floor().concat([mk('tesla',tx,ty,r),mk('spinner3',14,12)]),1200); }
