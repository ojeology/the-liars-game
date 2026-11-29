import * as C from '../vendor/cannon.js';import {CFG} from './config.js?v=5';
export function createPhysics(){
 const world=new C.World({gravity:new C.Vec3(0,-9.82,0)});world.allowSleep=true;world.solver.iterations=16;world.defaultContactMaterial.friction=CFG.pen.friction;world.defaultContactMaterial.restitution=CFG.pen.restitution;const tableMat=new C.Material('table'),penMat=new C.Material('pen');world.addContactMaterial(new C.ContactMaterial(tableMat,penMat,{friction:0,restitution:0}));
 const solid=(x,y,z,hx,hy,hz,kind)=>{const b=new C.Body({mass:0,shape:new C.Box(new C.Vec3(hx,hy,hz)),position:new C.Vec3(x,y,z)});b.gameKind=kind;if(kind==='rail')b.railSide=Math.abs(x)>CFG.halfX-.01?(x>0?'right':'left'):(z>0?'far':'near');if(kind==='table')b.material=tableMat;world.addBody(b);return b};
 solid(0,-.16,0,CFG.halfX,.16,CFG.halfZ,'table');
 for(const sign of [-1,1])for(const side of [-1,1]){let lo=CFG.railGap,hi=CFG.halfX-.65;solid(sign*(lo+hi)/2,.15,side*CFG.halfZ,(hi-lo)/2,.15,CFG.railThickness/2,'rail');let end=CFG.halfZ-.55;solid(side*CFG.halfX,.15,sign*(CFG.railGap+end)/2,CFG.railThickness/2,.15,(end-CFG.railGap)/2,'rail');}
 const pens=[0,1].map((id)=>{let b=new C.Body({mass:CFG.pen.mass,material:penMat,linearDamping:CFG.pen.linearDamping,angularDamping:CFG.pen.angularDamping,allowSleep:true,sleepSpeedLimit:.06,sleepTimeLimit:.5});b.addShape(new C.Box(new C.Vec3(.42,CFG.pen.radius,CFG.pen.radius)),new C.Vec3(0,0,0));b.addShape(new C.Box(new C.Vec3(.11,CFG.pen.radius,CFG.pen.radius)),new C.Vec3(-.53,0,0));b.addShape(new C.Box(new C.Vec3(.11,CFG.pen.radius*.72,CFG.pen.radius*.72)),new C.Vec3(.53,0,0));b.playerId=id;b.gameKind='pen';world.addBody(b);return b});world.addEventListener('preStep',()=>{for(const b of pens){if(b.position.y>.24||b.position.y<-.05)continue;const v=Math.hypot(b.velocity.x,b.velocity.z);if(v>.015){let force=CFG.pen.mass*CFG.pen.tableDrag*Math.min(1,v/(CFG.pen.tableDrag*CFG.step));b.force.x-=force*b.velocity.x/v;b.force.z-=force*b.velocity.z/v;}}});return {world,pens};
}
export function place(body,x,z,angle=0){body.position.set(x,CFG.pen.radius+.008,z);body.quaternion.setFromEuler(0,angle,0);body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.force.set(0,0,0);body.torque.set(0,0,0);body.wakeUp();}
export function impulseForPower(power){const n=Math.max(0,Math.min(1,power));return CFG.impulseMin+(CFG.impulseMax-CFG.impulseMin)*(.35*n+.65*n*n)}
export function launch(body,angle,power){const p=impulseForPower(power);body.wakeUp();body.applyImpulse(new C.Vec3(Math.cos(angle)*p,0,Math.sin(angle)*p),new C.Vec3(0,0,0));}
// Eliminate only when the whole rotated collision box is off a table edge, or has fallen below it.
export function eliminated(body){body.updateAABB();let a=body.aabb;return a.lowerBound.x>CFG.halfX||a.upperBound.x< -CFG.halfX||a.lowerBound.z>CFG.halfZ||a.upperBound.z< -CFG.halfZ||body.position.y<-.35;}
export function settled(pens){return pens.every(b=>b.velocity.length()<CFG.stillSpeed&&b.angularVelocity.length()<.20);}
export function cloneState(source, target){for(let i=0;i<2;i++){let a=source[i],b=target[i];b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.velocity.copy(a.velocity);b.angularVelocity.copy(a.angularVelocity);b.angularDamping=a.angularDamping;b.wakeUp()}}
// Forecast at the stated power with the same shapes, drag, rail geometry and substep.
// Draw a centre-path polyline through actual simulated contacts, not noisy samples.
export function predictTrace(pens,striker,angle,power){
 const sim=createPhysics();cloneState(pens,sim.pens);const b=sim.pens[striker],points=[{x:b.position.x,z:b.position.z}],raw=[{...points[0]}],impacts=[];let hit=null,lastContactStep=-100;
 b.addEventListener('collide',e=>{if(e.body.gameKind!=='rail'&&e.body.gameKind!=='pen')return;if(hit)return;const c=e.contact,offset=c.bi===b?c.ri:c.rj;hit={kind:e.body.gameKind,x:b.position.x+offset.x,z:b.position.z+offset.z}});
 launch(b,angle,power);let railCount=0;
 for(let i=0;i<1200;i++){sim.world.step(CFG.step);if(i%10===0)raw.push({x:b.position.x,z:b.position.z});if(hit&&(hit.kind==='pen'||i-lastContactStep>48)){points.push({x:b.position.x,z:b.position.z});impacts.push(hit);lastContactStep=i;if(hit.kind==='pen')break;if(++railCount>=2)break;}hit=null;if(eliminated(b)||i>80&&settled(sim.pens))break;}
 const end={x:b.position.x,z:b.position.z};if(Math.hypot(end.x-points.at(-1).x,end.z-points.at(-1).z)>.03)points.push(end);
 return {points,impacts,raw,power};
}
export function predict(pens,striker,angle,power){return predictTrace(pens,striker,angle,power).raw;}

// Express contact in the struck biro's own longitudinal coordinates.
export function contactLocalX(body,contact){const offset=contact.bi===body?contact.ri:contact.rj;return body.quaternion.conjugate().vmult(offset).x;}
