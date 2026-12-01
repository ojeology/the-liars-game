import * as C from '../vendor/cannon.js';import {CFG} from './config.js?v=22';
export function createPhysics(){
 const world=new C.World({gravity:new C.Vec3(0,-9.82,0)});world.allowSleep=true;world.solver.iterations=16;world.defaultContactMaterial.friction=CFG.pen.friction;world.defaultContactMaterial.restitution=CFG.pen.restitution;const tableMat=new C.Material('table'),penMat=new C.Material('pen');world.addContactMaterial(new C.ContactMaterial(tableMat,penMat,{friction:0,restitution:0}));
 const solid=(x,y,z,hx,hy,hz,kind)=>{const b=new C.Body({mass:0,shape:new C.Box(new C.Vec3(hx,hy,hz)),position:new C.Vec3(x,y,z)});b.gameKind=kind;if(kind==='rail')b.railSide=Math.abs(x)>CFG.halfX-.01?(x>0?'right':'left'):(z>0?'far':'near');if(kind==='table')b.material=tableMat;world.addBody(b);return b};
 solid(0,-.16,0,CFG.halfX,.16,CFG.halfZ,'table');
 for(const sign of [-1,1])for(const side of [-1,1]){let lo=CFG.railGap,hi=CFG.halfX-.65;solid(sign*(lo+hi)/2,.15,side*CFG.halfZ,(hi-lo)/2,.15,CFG.railThickness/2,'rail');let end=CFG.halfZ-.55;solid(side*CFG.halfX,.15,sign*(CFG.railGap+end)/2,CFG.railThickness/2,.15,(end-CFG.railGap)/2,'rail');}
 const pens=[0,1].map((id)=>{let b=new C.Body({mass:CFG.pen.mass,material:penMat,linearDamping:CFG.pen.linearDamping,angularDamping:CFG.pen.angularDamping,allowSleep:true,sleepSpeedLimit:.06,sleepTimeLimit:.5});b.addShape(new C.Box(new C.Vec3(.42,CFG.pen.radius,CFG.pen.radius)),new C.Vec3(0,0,0));b.addShape(new C.Box(new C.Vec3(.11,CFG.pen.radius,CFG.pen.radius)),new C.Vec3(-.53,0,0));b.addShape(new C.Box(new C.Vec3(.11,CFG.pen.radius*.72,CFG.pen.radius*.72)),new C.Vec3(.53,0,0));b.playerId=id;b.gameKind='pen';world.addBody(b);return b});world.addEventListener('preStep',()=>{for(const b of pens){if(b.position.y>.24||b.position.y<-.05)continue;const v=Math.hypot(b.velocity.x,b.velocity.z);if(v>.015){let force=CFG.pen.mass*CFG.pen.tableDrag*Math.min(1,v/(CFG.pen.tableDrag*CFG.step));b.force.x-=force*b.velocity.x/v;b.force.z-=force*b.velocity.z/v;}}});return {world,pens};
}
// A bend is a single rigid V-shaped compound body, not an elastic hinge.
// Shape angles and offsets are copied into every forecast world.
export function setBend(body,bend=0){
 bend=Math.max(-Math.PI/6,Math.min(Math.PI/6,Number(bend)||0));if(body.bend===bend)return;
 while(body.shapes.length)body.removeShape(body.shapes[body.shapes.length-1]);const r=CFG.pen.radius;
 const add=(half,x,a,rad)=>{let q=new C.Quaternion();q.setFromEuler(0,a,0);body.addShape(new C.Box(new C.Vec3(half,rad,rad)),new C.Vec3(x*Math.cos(a),0,-x*Math.sin(a)),q)};
 if(Math.abs(bend)<1e-8){add(.42,0,0,r);add(.11,-.53,0,r);add(.11,.53,0,r*.72)}else{for(const side of [-1,1]){let a=side*bend/2;add(.21,side*.21,a,r);add(.11,side*.53,a,side<0?r:r*.72)}}
 body.bend=bend;body.updateMassProperties();body.updateBoundingRadius();body.aabbNeedsUpdate=true;body.wakeUp();
}
export function place(body,x,z,angle=0){body.position.set(x,CFG.pen.radius+.008,z);body.quaternion.setFromEuler(0,angle,0);body.velocity.set(0,0,0);body.angularVelocity.set(0,0,0);body.force.set(0,0,0);body.torque.set(0,0,0);body.wakeUp();}
// Clamp the *rotated physical AABB*, not the centre, to the inner rail faces.
// A tiny clearance avoids starting overlapped with a rail or off the table.
export function placeInside(body,x,z,angle,other=null,keepContact=false){
 const limitX=CFG.halfX-CFG.railThickness/2-.004,limitZ=CFG.halfZ-CFG.railThickness/2-.004;
 body.updateAABB();const old=body.aabb,contact=keepContact?{left:Math.abs(old.lowerBound.x+limitX)<.012,right:Math.abs(old.upperBound.x-limitX)<.012,near:Math.abs(old.lowerBound.z+limitZ)<.012,far:Math.abs(old.upperBound.z-limitZ)<.012}:{};
 const oldPosition=body.position.clone(),oldQuaternion=body.quaternion.clone();place(body,x,z,angle);body.updateAABB();const a=body.aabb;
 let dx=contact.left?-limitX-a.lowerBound.x:contact.right?limitX-a.upperBound.x:0,dz=contact.near?-limitZ-a.lowerBound.z:contact.far?limitZ-a.upperBound.z:0;if(a.lowerBound.x+dx< -limitX)dx=-limitX-a.lowerBound.x;if(a.upperBound.x+dx>limitX)dx+=limitX-(a.upperBound.x+dx);if(a.lowerBound.z+dz< -limitZ)dz=-limitZ-a.lowerBound.z;if(a.upperBound.z+dz>limitZ)dz+=limitZ-(a.upperBound.z+dz);
 body.position.x+=dx;body.position.z+=dz;body.aabbNeedsUpdate=true;
 if(other&&Math.hypot(body.position.x-other.position.x,body.position.z-other.position.z)<1.6){body.position.copy(oldPosition);body.quaternion.copy(oldQuaternion);body.aabbNeedsUpdate=true;return false}return true;
}
export function impulseForPower(power){const n=Math.max(0,Math.min(1,power));return CFG.impulseMin+(CFG.impulseMax-CFG.impulseMin)*(.35*n+.65*n*n)+1.9*Math.pow(Math.max(0,(n-.75)/.25),2)}
export function launch(body,angle,power,multiplier=1){const p=impulseForPower(power)*multiplier;body.wakeUp();body.applyImpulse(new C.Vec3(Math.cos(angle)*p,0,Math.sin(angle)*p),new C.Vec3(0,0,0));}
// Eliminate only when the whole rotated collision box is off a table edge, or has fallen below it.
export function eliminated(body){body.updateAABB();let a=body.aabb;return a.lowerBound.x>CFG.halfX||a.upperBound.x< -CFG.halfX||a.lowerBound.z>CFG.halfZ||a.upperBound.z< -CFG.halfZ||body.position.y<-.35;}
export function settled(pens){return pens.every(b=>b.velocity.length()<CFG.stillSpeed&&b.angularVelocity.length()<.20);}
export function cloneState(source, target){for(let i=0;i<2;i++){let a=source[i],b=target[i];setBend(b,a.bend||0);b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.velocity.copy(a.velocity);b.angularVelocity.copy(a.angularVelocity);b.angularDamping=a.angularDamping;b.wakeUp()}}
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

// Reusable, isolated outcome forecast. The live world is never stepped or modified.
// Supports target movement after a collision and the same 0.45 s exit resolution window.
export function createForecaster(){
 const sim=createPhysics();let capture=null;
 for(const body of sim.pens)body.addEventListener('collide',e=>{if(!capture||e.body.gameKind==='table')return;let other=e.body,speed=Math.abs(e.contact.getImpactVelocityAlongNormal());if(other.gameKind==='pen'){
  if(body.playerId!==0)return;capture.stability?.impact(0,speed,capture.time);capture.stability?.impact(1,speed,capture.time);
  if(capture.hit&&capture.time-capture.lastPen>.18)capture.recontacts++;capture.lastPen=capture.time;if(!capture.hit){let striker=sim.pens[capture.striker],c=e.contact,offset=c.bi===striker?c.ri:c.rj;capture.hit={kind:'pen',x:striker.position.x+offset.x,z:striker.position.z+offset.z,centerX:striker.position.x,centerZ:striker.position.z,time:capture.time};capture.impacts.push(capture.hit);capture.hitAt=capture.time;}
 }else if(other.gameKind==='rail'){capture.stability?.impact(body.playerId,speed*.5,capture.time);if(capture.time-capture.lastRail[body.playerId]>.2){let c=e.contact,offset=c.bi===body?c.ri:c.rj;capture.impacts.push({kind:'rail',player:body.playerId,time:capture.time,x:body.position.x+offset.x,z:body.position.z+offset.z});capture.lastRail[body.playerId]=capture.time;}}});
 function begin(source,striker,angle,power,stability=null,options={}){
  let w=sim.world;w.collisionMatrix.reset();w.collisionMatrixPrevious.reset();w.time=0;w.stepnumber=0;w.accumulator=0;w.broadphase.dirty=true;cloneState(source,sim.pens);for(const b of sim.pens){b.force.setZero();b.torque.setZero();b.aabbNeedsUpdate=true;}
  capture={striker,stability,time:0,hit:null,hitAt:null,impacts:[],lastRail:[-1,-1],lastPen:-1,recontacts:0};let paths=sim.pens.map(b=>[{x:b.position.x,z:b.position.z}]);let out=[false,false],firstExit=null,rest=0,finished=false,index=0,done=false,limit=options.limit??1440;launch(sim.pens[striker],angle,power,options.multiplier??1);
  function step(budget=72){if(done)return null;for(let n=0;n<budget&&index<limit;n++,index++){w.step(CFG.step);capture.time+=CFG.step;stability?.step(sim.pens,CFG.step);if(options.stopOnPen&&capture.hit){finished=true;break}if(index%12===0)for(let j=0;j<2;j++)paths[j].push({x:sim.pens[j].position.x,z:sim.pens[j].position.z});for(let j=0;j<2;j++)if(!out[j]&&eliminated(sim.pens[j])){out[j]=true;if(firstExit===null)firstExit=capture.time}if(firstExit!==null&&capture.time-firstExit>.45){finished=true;break}rest=settled(sim.pens)?rest+CFG.step:0;if(firstExit===null&&rest>CFG.stillDuration){finished=true;break}}
   if(!finished&&index<limit)return null;done=true;for(let j=0;j<2;j++){let b=sim.pens[j],p=paths[j].at(-1);if(Math.hypot(p.x-b.position.x,p.z-b.position.z)>.02)paths[j].push({x:b.position.x,z:b.position.z});}const result={paths,impacts:capture.impacts,hit:!!capture.hit,out,finished,power,striker,recontacts:capture.recontacts,bends:sim.pens.map(b=>b.bend||0),orientations:sim.pens.map(b=>({x:b.quaternion.x,y:b.quaternion.y,z:b.quaternion.z,w:b.quaternion.w}))};capture=null;return result;
  }function snapshot(){return {paths,impacts:capture?.impacts||[],hit:!!capture?.hit,out,striker,provisional:true,power}}return {step,snapshot};
 }
 function run(source,striker,angle,power,stability=null,options={}){return begin(source,striker,angle,power,stability,options).step(options.limit??1440)}

 return {run,begin};
}
