'use strict';
// Search using the exact state transition used by Levels 2–10.
const P = require('./level-physics.js');
function copy(state) { return JSON.parse(JSON.stringify(state)); }
function fire(config, state, tick) {
  const s=copy(state);
  P.advance(config,s,tick-s.tick);
  if (!P.drop(config,s)) return s;
  while (s.status==='falling' && s.tick < tick + 10*P.HZ) P.step(config,s);
  return s;
}
// Exhaustive on the chosen tick grid and horizon, with no random sampling.
function solve(config, {horizon=12*P.HZ, step=6}={}) {
  if (!Number.isInteger(step) || step<1 || !Number.isInteger(horizon) || horizon<0) throw Error('Invalid solver grid');
  for (let limit=1;limit<=config.stones;limit++) {
    function visit(state, plan) {
      if (plan.length >= limit) return null;
      for (let tick=Math.ceil(state.tick/step)*step;tick<=horizon;tick+=step) {
        const next=fire(config,state,tick), sequence=plan.concat(tick);
        if (next.status==='won') return {ticks:sequence, final:next};
        if (next.status==='waiting') {
          const found=visit(next,sequence);
          if (found) return found;
        }
      }
      return null;
    }
    const found=visit(P.create(config),[]);
    if (found) return {...found,minimumStones:limit,step,horizon};
  }
  return null;
}
// Vary one drop while holding the other absolute drop ticks fixed.
function window(config, ticks, index, resolution=1) {
  if (!ticks.length || index<0 || index>=ticks.length || resolution<1) throw Error('Invalid plan or window index');
  function wins(at) {
    let s=P.create(config);
    for(let i=0;i<ticks.length;i++) {
      const tick=i===index?at:ticks[i];
      if(tick<s.tick || s.status!=='waiting') return false;
      s=fire(config,s,tick);
    }
    return s.status==='won';
  }
  if(!wins(ticks[index])) return null;
  let lo=ticks[index],hi=lo;
  while(lo>=resolution && wins(lo-resolution)) lo-=resolution;
  while(hi+resolution<=ticks[index]+30*P.HZ && wins(hi+resolution)) hi+=resolution;
  return {start:lo/P.HZ,end:hi/P.HZ,width:(hi-lo)/P.HZ,resolution:resolution/P.HZ};
}
// Compare a finite grid of candidate plans, maximizing the narrowest individual
// drop window. Other drop times are held fixed when each window is measured.
function bestPlan(config, candidates, resolution=6) {
  let best=null;
  for (const ticks of candidates) {
    const windows=ticks.map((_,i)=>window(config,ticks,i,resolution));
    if(windows.some(w=>!w)) continue;
    const score=Math.min(...windows.map(w=>w.width));
    if(!best || score>best.score) best={ticks,windows,score};
  }
  return best;
}
module.exports={solve,window,bestPlan};
