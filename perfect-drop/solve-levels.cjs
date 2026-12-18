'use strict';
// Reproducible report for levels 2–10, using the exact engine used by the game.
// Single-stone attempts are scanned at 25 ms steps over a repeat period where a second stone is needed.
// Multi-stone search is exhaustive on a 25 ms grid through 5.2 seconds.
// The best *robust* plan is selected from a 100 ms grid in a local design range.
const P=require('./level-physics.js');
const {solve,bestPlan}=require('./level-solver.cjs');
const levels=require('./level-config.js');
const periods={2:2.5,3:5,4:5,5:90,6:90,7:5.625,8:180,9:450,10:450};
for(const l of levels){
 let single=null;
 for(let tick=0;tick<Math.round(periods[l.id]*P.HZ);tick+=6){
   const s=P.create(l);P.advance(l,s,tick);P.drop(l,s);
   while(s.status==='falling')P.step(l,s);
   if(s.status==='won'){single=tick;break}
 }
 const first=solve(l,{horizon:Math.ceil(5.2*P.HZ),step:6});
 if(!first)throw Error('No plan found on the 5-second grid for level '+l.id);
 const min=single===null?first.minimumStones:1;
 let candidates=[];
 if(min===1){for(let t=0;t<=5*P.HZ;t+=24)candidates.push([t]);}
 else if(l.id===2){for(let a=1.9;a<=2.401;a+=.1)for(let b=4.5;b<=5.101;b+=.1)candidates.push([Math.round(a*P.HZ),Math.round(b*P.HZ)]);}
 else {for(let a=1.6;a<=2.401;a+=.1)for(let b=3.6;b<=4.401;b+=.1)candidates.push([Math.round(a*P.HZ),Math.round(b*P.HZ)]);}
 const robust=bestPlan(l,candidates,6);
 if(!robust || robust.score<.2)throw Error('No candidate plan with a 0.2-second sampled window on level '+l.id);
 console.log(JSON.stringify({level:l.id,minimumStones:min,singleScanSeconds:periods[l.id],gridSeconds:.025,dropTimes:robust.ticks.map(t=>t/P.HZ),windows:robust.windows.map(w=>w.width),candidateGridSeconds:.1}));
}
