import {CFG} from './config.js?v=12';
// Not health: lowers rotational damping only. Impacts/rotation drain; genuine rest recovers.
export class Stability{
 constructor(){this.reset()}
 reset(){this.values=[100,100];this.rest=[0,0];this.lastHit=[-10,-10]}
 impact(id,speed,time){if(speed<.5||time-this.lastHit[id]<.16)return;this.lastHit[id]=time;this.values[id]=Math.max(0,this.values[id]-Math.max(0,speed-.5)*CFG.stability.impactLoss);this.rest[id]=0}
 step(pens,dt){for(let i=0;i<2;i++){let b=pens[i],moving=b.velocity.length()>.09||b.angularVelocity.length()>.2;if(moving){this.rest[i]=0;this.values[i]=Math.max(0,this.values[i]-Math.max(0,Math.abs(b.angularVelocity.y)-.6)*CFG.stability.spinLoss*dt)}else{this.rest[i]+=dt;if(this.rest[i]>=CFG.stability.settleDelay)this.values[i]=Math.min(100,this.values[i]+CFG.stability.recoveryPerSecond*dt)}b.angularDamping=CFG.stability.minDamping+(CFG.stability.maxDamping-CFG.stability.minDamping)*this.values[i]/100}}
}
