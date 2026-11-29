// The Headmaster's table zone affects either biro symmetrically. Eight seconds of
// that biro's own decision time, paused during movement and the other turn.
export const HEADMASTER_ZONE={x:0,z:0,radius:.62,duration:8};
export class Hypnose{
 constructor(zone=HEADMASTER_ZONE){this.zone=zone;this.reset()}
 reset(){this.inside=[false,false];this.remaining=[0,0]}
 update(pens,dt,decisionOwner=null){let entered=[];for(let i=0;i<2;i++){const p=pens[i].position,inside=Math.hypot(p.x-this.zone.x,p.z-this.zone.z)<=this.zone.radius;if(inside&&!this.inside[i]){this.remaining[i]=this.zone.duration;entered.push(i)}this.inside[i]=inside;if(i===decisionOwner&&!entered.includes(i))this.remaining[i]=Math.max(0,this.remaining[i]-Math.max(0,dt))}return entered}
 active(i){return this.remaining[i]>0}
 angle(i,desired){return desired+(this.active(i)?Math.PI:0)}
}
