import {createForecaster} from './physics.js?v=11';
import {Stability} from './stability.js?v=11';
const forecast=createForecaster();
self.onmessage=e=>{const {id,pens,striker,angle,power,stability}=e.data;try{let s=new Stability();s.values=stability.values;s.rest=stability.rest;s.lastHit=stability.lastHit;const result=forecast.run(pens,striker,angle,power,s);self.postMessage({id,result,angle})}catch(error){self.postMessage({id,error:String(error)})}};
