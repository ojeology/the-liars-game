import { TRACK_LAYOUTS, TRACK_SAMPLE_COUNT } from '../../src/game/track/trackLayout';
import { buildTrackData } from '../../src/game/track/trackData';
import { measureCircuit } from '../../src/game/track/layoutPlanner';
function segInt(a:{x:number;z:number},b:{x:number;z:number},c:{x:number;z:number},d:{x:number;z:number}){
  const r=(b.x-a.x)*(d.z-c.z)-(b.z-a.z)*(d.x-c.x); if(Math.abs(r)<1e-9) return false;
  const t=((c.x-a.x)*(d.z-c.z)-(c.z-a.z)*(d.x-c.x))/r, u=((c.x-a.x)*(b.z-a.z)-(c.z-a.z)*(b.x-a.x))/r;
  return t>0.02&&t<0.98&&u>0.02&&u<0.98;
}
for (const id of Object.keys(TRACK_LAYOUTS) as any[]) {
  const t = buildTrackData(id);
  const m = measureCircuit(TRACK_LAYOUTS[id].controlPoints);
  // self intersection using coarse samples
  let cross=0;
  const pts = t.points;
  const step=10;
  for(let i=0;i<900;i+=step) for(let j=i+step*3;j<900;j+=step){
    if (Math.abs(i-j)<step*3 || Math.abs(i-j)>900-step*3) continue;
    if(segInt(pts[i],pts[(i+step)%900],pts[j],pts[(j+step)%900])) cross++;
  }
  // min radius
  let maxBend=0, at=0;
  for(let i=0;i<m.count;i++) if(m.bend[i]>maxBend){maxBend=m.bend[i];at=i;}
  const radius = t.spacing/Math.max(1e-6,maxBend);
  // ramp straightness check
  let badRamp=0;
  for(const r of TRACK_LAYOUTS[id].ramps){ for(let k=0;k<r.length;k++){ const s=(r.startSample+k)%900; if(m.bend[s]>0.02) badRamp++; } }
  const obs = TRACK_LAYOUTS[id].obstacles;
  let minObs = 9999; for(let i=0;i<obs.length;i++) for(let j=i+1;j<obs.length;j++) minObs=Math.min(minObs,Math.abs(obs[i].sample-obs[j].sample));
  console.log(id.padEnd(14), 'len', t.length.toFixed(0), 'minR', radius.toFixed(1), 'selfX', cross, 'ramps', TRACK_LAYOUTS[id].ramps.length, 'badRamp', badRamp, 'obs', obs.length, 'minGap', minObs===9999?'-':minObs, 'cuts', TRACK_LAYOUTS[id].apexCuts.length, 'strips', TRACK_LAYOUTS[id].driftStrips.length, 'nitro', TRACK_LAYOUTS[id].nitroPickups.join('/'), 'y', Math.min(...pts.map(p=>p.y)).toFixed(1), Math.max(...pts.map(p=>p.y)).toFixed(1));
}
