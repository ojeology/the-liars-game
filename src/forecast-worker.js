import {createForecaster} from './physics.js?v=25';
import {Stability} from './stability.js?v=25';
const forecast=createForecaster();let generation=0;
// Yield between small batches so a new drag position can cancel an old prediction.
self.onmessage=e=>{const {id,pens,striker,angle,power,stability,multiplier}=e.data,token=++generation;try{let s=new Stability();s.values=stability.values;s.rest=stability.rest;s.lastHit=stability.lastHit;let job=forecast.begin(pens,striker,angle,power,s,{multiplier}),batch=0;function advance(){if(token!==generation)return;try{const result=job.step(120);if(result){self.postMessage({id,result,angle,done:true});return}if(++batch%2===0){let partial=job.snapshot();self.postMessage({id,result:partial,angle,done:false})}setTimeout(advance,0)}catch(error){self.postMessage({id,error:String(error),done:true})}}advance()}catch(error){self.postMessage({id,error:String(error),done:true})}};
