import {chooseShot} from './ai.js?v=23';
import {createPhysics,cloneState} from './physics.js?v=23';
// Planning is isolated from animation, input and the visible turn timer.
self.onmessage=e=>{const {id,pens,error}=e.data;try{const sim=createPhysics();cloneState(pens,sim.pens);const plan=chooseShot(sim.pens,1,Math.random,error);self.postMessage({id,plan})}catch(err){self.postMessage({id,error:String(err)})}};
