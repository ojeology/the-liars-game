import {CFG} from './config.js?v=14';
export function gaugePosition(seconds){const p=((seconds/CFG.gauge.cycleSeconds)%1+1)%1;return p<.5?p*2:(1-p)*2;}
export function humanGaugePower(position){return position>=.90?1:Math.round(Math.max(0,Math.min(1,position))*20)/20;}
export function gaugePower(position){return position>=CFG.gauge.perfect?1:Math.max(0,Math.min(1,position));}

// Near-maximum non-perfect timing introduces a tiny deterministic directional bias.
// A perfect stop has no bias; the locked forecast uses this exact final direction.
export function precisionOffset(power,seconds){if(power>=1||power<=CFG.precision.riskStart)return 0;let ratio=(power-CFG.precision.riskStart)/(CFG.gauge.perfect-CFG.precision.riskStart);let ascending=(seconds/CFG.gauge.cycleSeconds)%1<.5;return (ascending?1:-1)*CFG.precision.maxDeviation*Math.max(0,Math.min(1,ratio));}
