import * as C from '../vendor/cannon.js';import {CFG} from './config.js';
export function createPhysics(){
 const world=new C.World({gravity:new C.Vec3(0,-9.82,0)});world.allowSleep=true;world.solver.iterations=16;world.defaultContactMaterial.friction=CFG.pen.friction;world.defaultContactMaterial.restitution=CFG.pen.restitution;
 const solid=(x,y,z,hx,hy,hz,kind)=>{const b=new C.Body({mass:0,shape:new C.Box(new C.Vec3(hx,hy,hz)),position:new C.Vec3(x,y,z)});b.gameKind=kind;world.addBody(b);return b};
 solid(0,-.16,0,CFG.halfX,.16,CFG.halfZ,'table');
 for(const sign of [-1,1])for(const side of [-1,1]){let lo=CFG.railGap,hi=CFG.halfX-.52;solid(sign*(lo+hi)/2,.15,side*CFG.halfZ,(hi-lo)/2,.15,CFG.railThickness/2,'rail');let end=CFG.halfZ-.42;solid(side*CFG.halfX,.15,sign*(CFG.railGap+end)/2,CFG.railThickness/2,.15,(end-CFG.railGap)/2,'rail');}
 const pens=[0,1].map((id)=>{let b=new C.Body({mass:CFG.pen.mass,shape:new C.Box(new C.Vec3(CFG.pen.length/2,CFG.pen.radius,CFG.pen.radius)),linearDamping:CFG.pen.linearDamping,angularDamping:CFG.pen.angularDamping,allowSleep:true,sleepSpeedLimit:.06,sleepTimeLimit:.5});b.playerId=id;b.gameKind='pen';world.addBody(b);return b});return {world,pens};
}
export function place(body,x,z,angle=0){body.position.set(x,CFG.pen.radius+.008,z);body.quaternion.setFromEuler(0,angle,0);body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.force.set(0,0,0);body.torque.set(0,0,0);body.wakeUp();}
export function launch(body,angle,power){const p=CFG.impulseMin+(CFG.impulseMax-CFG.impulseMin)*Math.max(0,Math.min(1,power));body.wakeUp();body.applyImpulse(new C.Vec3(Math.cos(angle)*p,0,Math.sin(angle)*p),new C.Vec3(0,0,0));}
// Eliminate only when the whole rotated collision box is off a table edge, or has fallen below it.
export function eliminated(body){body.updateAABB();let a=body.aabb;return a.lowerBound.x>CFG.halfX||a.upperBound.x< -CFG.halfX||a.lowerBound.z>CFG.halfZ||a.upperBound.z< -CFG.halfZ||body.position.y<-.35;}
export function settled(pens){return pens.every(b=>b.velocity.length()<CFG.stillSpeed&&b.angularVelocity.length()<.20);}
export function cloneState(source, target){for(let i=0;i<2;i++){let a=source[i],b=target[i];b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.velocity.copy(a.velocity);b.angularVelocity.copy(a.angularVelocity);b.wakeUp()}}
// Predicts centre of striker, using the same rigid bodies. Not a guarantee.
export function predict(pens,striker,angle,power){const sim=createPhysics();cloneState(pens,sim.pens);launch(sim.pens[striker],angle,power);const points=[];for(let i=0;i<360;i++){sim.world.step(CFG.step);if(i%10===0)points.push({x:sim.pens[striker].position.x,z:sim.pens[striker].position.z});if(eliminated(sim.pens[striker]))break;if(i>40&&settled(sim.pens))break;}return points;}
