// The whole physical compound biro must fit in the circle, not merely its centre.
// The radius is large enough to contain a 1.28-unit biro even when rotated.
export const HEADMASTER_ZONE={x:0,z:0,radius:.90,duration:8};
function rotate(q,x,y,z){const ix=q.w*x+q.y*z-q.z*y,iy=q.w*y+q.z*x-q.x*z,iz=q.w*z+q.x*y-q.y*x,iw=-q.x*x-q.y*y-q.z*z;return {x:ix*q.w-iw*q.x-iy*q.z+iz*q.y,y:iy*q.w-iw*q.y-iz*q.x+ix*q.z,z:iz*q.w-iw*q.z-ix*q.y+iy*q.x}}
export function entirelyInside(body,zone=HEADMASTER_ZONE){
 if(!body.shapes?.length||body.position.y<-.05||body.position.y>.24)return false;
 const margin=.012,limit=Math.max(0,zone.radius-margin),limit2=limit*limit;
 const d=Math.hypot(body.position.x-zone.x,body.position.z-zone.z),r=body.boundingRadius;if(Number.isFinite(r)){if(d-r>limit)return false;if(d+r<=limit)return true;}
 for(let i=0;i<body.shapes.length;i++){let h=body.shapes[i].halfExtents;if(!h)return false;let offset=body.shapeOffsets[i],q=body.shapeOrientations[i];for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){let local=rotate(q,sx*h.x,sy*h.y,sz*h.z),v=rotate(body.quaternion,local.x+offset.x,local.y+offset.y,local.z+offset.z),dx=body.position.x+v.x-zone.x,dz=body.position.z+v.z-zone.z;if(dx*dx+dz*dz>limit2)return false}}
 return true;
}
export class Hypnose{
 constructor(zone=HEADMASTER_ZONE){this.zone=zone;this.reset()}
 reset(){this.inside=[false,false];this.remaining=[0,0]}
 // Observation never activates the zone: crossings and brief pauses do not count.
 update(pens,dt,decisionOwner=null){for(let i=0;i<2;i++){if(!entirelyInside(pens[i],this.zone))this.inside[i]=false;if(i===decisionOwner)this.remaining[i]=Math.max(0,this.remaining[i]-Math.max(0,dt))}return []}
 // Called only once the whole shot has genuinely settled, never at the hard timeout.
 registerLanded(pens){const activated=[];for(let i=0;i<2;i++){let b=pens[i];if(!this.inside[i]&&entirelyInside(b,this.zone)&&b.velocity.length()<.09&&b.angularVelocity.length()<.20){this.inside[i]=true;this.remaining[i]=this.zone.duration;activated.push(i)}}return activated}
 active(i){return this.remaining[i]>0}
 angle(i,desired){return desired+(this.active(i)?Math.PI:0)}
}
