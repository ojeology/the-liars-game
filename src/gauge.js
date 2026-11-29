import {CFG} from './config.js?v=3';
export function gaugePosition(seconds){const p=((seconds/CFG.gauge.cycleSeconds)%1+1)%1;return p<.5?p*2:(1-p)*2;}
export function gaugePower(position){return position>=CFG.gauge.perfect?1:Math.min(.95,Math.max(0,position));}
