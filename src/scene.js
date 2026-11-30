import * as T from '../vendor/three.js';import {simplifyPath} from './aiming.js?v=13';
import {CFG,COLORS} from './config.js?v=13';import {HEADMASTER_ZONE as HZ} from './hypnose.js?v=13';
export function createScene(canvas){
 const scene=new T.Scene();scene.background=new T.Color(0x162a27);scene.fog=new T.Fog(0x162a27,16,40);
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;
 const camera=new T.PerspectiveCamera(42,1,.1,100);camera.position.set(0,9,8);camera.lookAt(0,0,0);
 scene.add(new T.HemisphereLight(0xd9f1dc,0x425943,2.15));const sun=new T.DirectionalLight(0xffe6bb,2.3);sun.position.set(-4,9,5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-7;sun.shadow.camera.right=7;sun.shadow.camera.top=6;sun.shadow.camera.bottom=-6;sun.shadow.bias=-.0003;scene.add(sun);
 const material=(c,rough=.7,metal=0)=>new T.MeshStandardMaterial({color:c,roughness:rough,metalness:metal});const felt=material(0x2b795b,.9),wood=material(0x593321),edge=material(0xc09558,.5,.2),dark=material(0x0d2421);
 function box(w,h,d,x,y,z,m){const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);mesh.receiveShadow=true;mesh.castShadow=true;scene.add(mesh);return mesh;}
 box(9.15,.45,5.35,0,-.43,0,wood);box(8.8,.035,5,0,-.018,0,felt);
 // Rail mesh dimensions match the collision boxes and their six exit gaps.
 for(const sign of [-1,1])for(const side of [-1,1]){let lo=CFG.railGap,hi=CFG.halfX-.65;let x=sign*(lo+hi)/2;box(hi-lo,.30,.16,x,.15,side*CFG.halfZ,wood);box(hi-lo,.025,.18,x,.31,side*CFG.halfZ,edge);let end=CFG.halfZ-.55,z=sign*(CFG.railGap+end)/2;box(.16,.30,end-CFG.railGap,side*CFG.halfX,.15,z,wood);box(.18,.025,end-CFG.railGap,side*CFG.halfX,.31,z,edge);}
 // Exit markings are visual only; openings still use the physical rail geometry.
 const exitMat=new T.MeshBasicMaterial({color:0xe9b66c,transparent:true,opacity:.5,side:T.DoubleSide});
 for(const sign of [-1,1]){for(const axis of [0,1]){const m=new T.Mesh(new T.PlaneGeometry(CFG.railGap*1.8,.035),exitMat);m.rotation.x=-Math.PI/2;if(axis===0)m.position.set(0,.025,sign*(CFG.halfZ-.12));else{m.rotation.z=Math.PI/2;m.position.set(sign*(CFG.halfX-.12),.025,0)}scene.add(m)}}
 // Headmaster's chalk seal: a physical danger area, not a pocket or collider.
 const zoneRing=new T.Mesh(new T.RingGeometry(HZ.radius-.045,HZ.radius,48),new T.MeshBasicMaterial({color:0xd6a3ef,transparent:true,opacity:.72,side:T.DoubleSide,depthWrite:false}));zoneRing.rotation.x=-Math.PI/2;zoneRing.position.set(HZ.x,.025,HZ.z);scene.add(zoneRing);
 const zoneInner=new T.Mesh(new T.RingGeometry(HZ.radius*.54,HZ.radius*.56,40),new T.MeshBasicMaterial({color:0xd6a3ef,transparent:true,opacity:.35,side:T.DoubleSide,depthWrite:false}));zoneInner.rotation.x=-Math.PI/2;zoneInner.position.set(HZ.x,.026,HZ.z);scene.add(zoneInner);
 const sealCanvas=document.createElement('canvas');sealCanvas.width=256;sealCanvas.height=128;const sc=sealCanvas.getContext('2d');sc.fillStyle='#e8c9f7';sc.font='bold 50px sans-serif';sc.textAlign='center';sc.fillText('HM',128,62);sc.font='bold 18px sans-serif';sc.fillText('HYPNOSE',128,92);const sealTexture=new T.CanvasTexture(sealCanvas);sealTexture.colorSpace=T.SRGBColorSpace;const seal=new T.Mesh(new T.PlaneGeometry(.7,.35),new T.MeshBasicMaterial({map:sealTexture,transparent:true,opacity:.72,depthWrite:false,side:T.DoubleSide}));seal.rotation.x=-Math.PI/2;seal.position.set(HZ.x,.03,HZ.z);scene.add(seal);
 // Pencil-like exercise-book rules on the wooden apron, away from the play field.
 for(let i=0;i<6;i++)box(.42,.008,.012,-3.9+i*.095,-.185,2.59,edge);
 // Metal feet and soft ground plane.
 for(const x of [-3.7,3.7])for(const z of [-1.9,1.9])box(.32,1.15,.32,x,-1.05,z,wood);
 box(45,.2,45,0,-1.75,0,dark);
 const stripe=material(0xd4a95e);for(const x of [-3,3]){let m=new T.Mesh(new T.RingGeometry(.04,.075,14),stripe);m.rotation.x=-Math.PI/2;m.position.set(x,.008,0);scene.add(m)}
 const pens=COLORS.map(color=>{
  const g=new T.Group(),blue=color===COLORS[0];
  const plastic=new T.MeshStandardMaterial({color:blue?0x2d75d5:0xe94740,roughness:.25,metalness:.08});
  const cap=material(blue?0x174899:0xa42328,.27,.05),metal=material(0xc7cdd0,.18,.8),ink=material(blue?0x193254:0x742727,.52),shine=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55,depthWrite:false});
  function cyl(r1,r2,len,x,m,n=20){let o=new T.Mesh(new T.CylinderGeometry(r1,r2,len,n),m);o.rotation.z=-Math.PI/2;o.position.x=x;o.castShadow=true;g.add(o);return o}
  // Long transparent-looking barrel with a darker ink core and glossy highlight.
  cyl(.059,.059,.79,-.005,plastic);cyl(.065,.065,.23,-.52,cap);cyl(.071,.071,.018,-.404,metal);
  cyl(.012,.055,.20,.50,metal);cyl(.006,.014,.035,.618,ink);cyl(.055,.055,.018,.398,cap);
  let inkLine=new T.Mesh(new T.BoxGeometry(.63,.009,.009),ink);inkLine.position.set(.02,.058,0);g.add(inkLine);
  let highlight=new T.Mesh(new T.BoxGeometry(.61,.006,.01),shine);highlight.position.set(.02,.060,.021);g.add(highlight);
  let clip=new T.Mesh(new T.BoxGeometry(.23,.014,.018),metal);clip.position.set(-.50,.071,0);g.add(clip);let capEnd=new T.Mesh(new T.BoxGeometry(.018,.018,.052),metal);capEnd.position.set(-.628,.023,0);g.add(capEnd);
  scene.add(g);return g;
 });
 const targetMarker=new T.Mesh(new T.RingGeometry(.13,.17,32),new T.MeshBasicMaterial({color:0x7fffe2,transparent:true,opacity:.9,side:T.DoubleSide,depthWrite:false}));targetMarker.rotation.x=-Math.PI/2;targetMarker.position.y=.14;targetMarker.visible=false;targetMarker.renderOrder=5;targetMarker.material.depthTest=false;scene.add(targetMarker);const focusRing=new T.Mesh(new T.RingGeometry(.17,.19,32),new T.MeshBasicMaterial({color:0xfad778,transparent:true,opacity:.7,side:T.DoubleSide,depthTest:false,depthWrite:false}));focusRing.rotation.x=-Math.PI/2;focusRing.visible=false;focusRing.renderOrder=4;scene.add(focusRing);function setTarget(p){targetMarker.visible=!!p;if(p){targetMarker.position.set(p.x,.14,p.z);focusRing.position.set(p.x,.14,p.z)}else focusRing.visible=false}function setFocus(active){focusRing.visible=!!active&&targetMarker.visible}
 // Original illustrated hand, chroma-keyed into a transparent plane on the table.
 const texture=new T.TextureLoader().load('./assets/hand.png');texture.colorSpace=T.SRGBColorSpace;
 const hand=new T.Mesh(new T.PlaneGeometry(2.1,1.15),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,side:T.DoubleSide}));hand.rotation.x=-Math.PI/2;hand.renderOrder=3;scene.add(hand);
 const impact=new T.Mesh(new T.RingGeometry(.12,.21,24),new T.MeshBasicMaterial({color:0xffe3a0,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false}));impact.rotation.x=-Math.PI/2;impact.position.y=.12;scene.add(impact);let impactAt=0;const sparksGeo=new T.BufferGeometry();sparksGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(18),3));const sparks=new T.Points(sparksGeo,new T.PointsMaterial({color:0xffe3a5,size:.10,transparent:true,opacity:0,depthWrite:false}));scene.add(sparks);function flash(x,z){impact.position.set(x,.12,z);sparks.position.set(x,.15,z);impactAt=performance.now()}
 // Thin solid geometry rather than noisy or animated sampled lines.
 let guide=new T.Group();scene.add(guide);
 function setPrediction(trace){guide.userData.whiteLine=false;guide.userData.redLine=false;guide.userData.opponentEnd=null;guide.userData.opponentPrevious=false;while(guide.children.length){let obj=guide.children[0];guide.remove(obj);obj.geometry.dispose();obj.material.dispose()}if(!trace)return;
  const paths=trace.paths||[trace.points],striker=trace.striker??0;
  function ribbon(points,color,width,fade){points=simplifyPath(points,.07);if(!points||points.length<2)return;let vertices=[];for(let i=0;i<points.length-1;i++){let a=points[i],b=points[i+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.015)continue;let nx=-dz/len*width,nz=dx/len*width,y=.042;vertices.push(a.x+nx,y,a.z+nz,a.x-nx,y,a.z-nz,b.x+nx,y,b.z+nz, b.x+nx,y,b.z+nz,a.x-nx,y,a.z-nz,b.x-nx,y,b.z-nz)}if(!vertices.length)return;let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));let mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:fade,depthWrite:false}));guide.add(mesh)}
  const hit=(trace.impacts||[]).find(h=>h.kind==='pen');let white=paths[striker]||paths[0],red=paths[1-striker];
  // A pool-style approach guide ends at the first real simulated contact; avoid
  // the distracting long squiggle after impact. Preserve any prior rail banks.
  if(hit&&Number.isFinite(hit.time)&&Number.isFinite(hit.centerX)){let count=Math.max(1,Math.floor(hit.time/(CFG.step*12))+1);white=white.slice(0,count);white.push({x:hit.x,z:hit.z})}
  ribbon(white,0xffffff,.036,1);guide.userData.whiteLine=(white?.length||0)>1;
  // Stop a predicted exit path at the table edge, not on the floor beyond it.
  function clipExit(points){let out=[points[0]];for(let i=1;i<points.length;i++){let p=points[i],q=out.at(-1);if(Math.abs(p.x)>CFG.halfX||Math.abs(p.z)>CFG.halfZ){let dx=p.x-q.x,dz=p.z-q.z,t=1;if(dx>0)t=Math.min(t,(CFG.halfX-q.x)/dx);if(dx<0)t=Math.min(t,(-CFG.halfX-q.x)/dx);if(dz>0)t=Math.min(t,(CFG.halfZ-q.z)/dz);if(dz<0)t=Math.min(t,(-CFG.halfZ-q.z)/dz);t=Math.max(0,Math.min(1,t));out.push({x:q.x+dx*t,z:q.z+dz*t});break}out.push(p)}return out}
  if(trace.out?.[1-striker]&&red?.length)red=clipExit(red);
  let redPreview=[];if(trace.paths&&trace.hit&&red?.length){let start=red[0];redPreview.push(start);for(let i=1;i<red.length;i++){let v=red[i],prev=redPreview.at(-1);if(Math.hypot(v.x-prev.x,v.z-prev.z)>=.025)redPreview.push(v)}if(redPreview.length>1){ribbon(redPreview,0xff5149,.045,trace.previous?.40:1);guide.userData.redLine=true}}
  // Direction arrows sit on actual sampled path segments; no extra trajectory is invented.
  function arrow(points,color,opacity=1){if(!points||points.length<2)return;let clean=simplifyPath(points,.07),lengths=[],total=0;for(let i=1;i<clean.length;i++){let len=Math.hypot(clean[i].x-clean[i-1].x,clean[i].z-clean[i-1].z);lengths.push(len);total+=len}if(total<.35)return;let target=total*.60,walk=0;for(let i=0;i<lengths.length;i++){let len=lengths[i];if(walk+len<target){walk+=len;continue}if(len<.001)return;let a=clean[i],b=clean[i+1],t=(target-walk)/len,dx=(b.x-a.x)/len,dz=(b.z-a.z)/len,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,side=.085,back=.16,y=.075,verts=[x+dx*.09,y,z+dz*.09,x-dx*back-dz*side,y,z-dz*back+dx*side,x-dx*back+dz*side,y,z-dz*back-dx*side];let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));guide.add(new T.Mesh(geo,new T.MeshBasicMaterial({color,transparent:true,opacity,side:T.DoubleSide,depthWrite:false})));break}}
  arrow(white,0xffffff,.9);if(redPreview.length>1)arrow(redPreview,0xff7069,trace.previous?.4:1);
  // A short red dash means stationary / pending, never an invented path.
  if(!guide.userData.redLine&&red?.length){const p=red[0];ribbon([{x:p.x-.32,z:p.z+.18},{x:p.x+.32,z:p.z+.18}],0xff5149,.045,.8);guide.userData.redLine=true}
  function ring(p,color,r=.14,opacity=.95){if(!p)return;let x=Math.max(-CFG.halfX,Math.min(CFG.halfX,p.x)),z=Math.max(-CFG.halfZ,Math.min(CFG.halfZ,p.z));let circle=new T.Mesh(new T.RingGeometry(r*.73,r,32),new T.MeshBasicMaterial({color,transparent:true,opacity,side:T.DoubleSide,depthWrite:false}));circle.rotation.x=-Math.PI/2;circle.position.set(x,.065,z);guide.add(circle)}
  if(hit)ring(hit,0xffffff,.14);for(const h of trace.impacts||[])if(h.kind==='rail'&&h.player===striker&&(!hit||h.time<hit.time))ring(h,0xffd78a,.10);
  if(trace.paths&&trace.hit&&!trace.provisional&&trace.finished!==false&&redPreview.length>1){let end=red.at(-1),isExit=trace.out?.[1-striker],opacity=trace.previous?.45:1;ring(end,isExit?0xffca75:0xff5149,.14,opacity);ring(end,0xffffff,.055,opacity);let q=trace.orientations?.[1-striker];if(q&&!isExit){let dx=1-2*(q.y*q.y+q.z*q.z),dz=2*(q.x*q.z-q.y*q.w),len=Math.hypot(dx,dz)||1;dx/=len;dz/=len;let nx=-dz*.10,nz=dx*.10,h=.64,a={x:end.x-dx*h,z:end.z-dz*h},b={x:end.x+dx*h,z:end.z+dz*h};ribbon([{x:a.x+nx,z:a.z+nz},{x:b.x+nx,z:b.z+nz},{x:b.x-nx,z:b.z-nz},{x:a.x-nx,z:a.z-nz},{x:a.x+nx,z:a.z+nz}],0xffb9b2,.012,.72)}guide.userData.opponentEnd={x:end.x,z:end.z,exit:!!isExit};guide.userData.opponentPrevious=!!trace.previous}
  if(trace.paths&&!hit&&!trace.provisional&&trace.finished!==false)ring(paths[striker]?.at(-1),trace.out[striker]?0xff805f:0x89e7ca,.10);
 }
 function updateHand(body,angle,pull,flick,entry){hand.visible=true;hand.material.opacity=entry;let offset=1.05+pull*.28-flick*.25+(1-entry)*.8;hand.position.set(body.position.x-Math.cos(angle)*offset,.16,body.position.z-Math.sin(angle)*offset);hand.rotation.set(-Math.PI/2,0,-angle);}
 // Explicit view mode: the camera orbits the fixed table; world aim is untouched.
 const defaultView={azimuth:0,elevation:Math.atan2(9,8),radius:Math.hypot(9,8)};let orbitState={...defaultView};
 function orbit(dx,dy){orbitState.azimuth-=dx*.006;orbitState.elevation=Math.max(.55,Math.min(1.24,orbitState.elevation+dy*.004))}
 function zoom(factor){orbitState.radius=Math.max(9,Math.min(17,orbitState.radius*factor))}
 function resetView(){orbitState={...defaultView}}
 function getView(){return {...orbitState}}
 function settleView(){const h=orbitState.radius*Math.sin(orbitState.elevation),r=orbitState.radius*Math.cos(orbitState.elevation);camera.position.set(Math.sin(orbitState.azimuth)*r,h,Math.cos(orbitState.azimuth)*r);camera.lookAt(0,0,0);camera.zoom=baseZoom*(1-.56*Math.abs(Math.sin(orbitState.azimuth)));camera.updateProjectionMatrix();camera.updateMatrixWorld();}
 let baseZoom=1;function resize(){let w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;let portrait=window.innerHeight>window.innerWidth;camera.fov=portrait?48:42;baseZoom=portrait?Math.min(1,camera.aspect/1.16):Math.min(1.66,1.66*camera.aspect/2.15);camera.zoom=baseZoom;camera.updateProjectionMatrix();}window.addEventListener('resize',resize);resize();
 const plane=new T.Plane(new T.Vector3(0,1,0),0),raycaster=new T.Raycaster(),v=new T.Vector2(),hit=new T.Vector3();
 function point(e){camera.updateMatrixWorld();const r=canvas.getBoundingClientRect();v.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);raycaster.setFromCamera(v,camera);return raycaster.ray.intersectPlane(plane,hit)?hit.clone():null;}
 let handAnchor=new T.Vector3();function render(bodies,phase,striker,angle,pull,flick,entry=1){for(let i=0;i<2;i++){pens[i].position.copy(bodies[i].position);pens[i].quaternion.copy(bodies[i].quaternion)}hand.visible=phase==='flick'||(phase==='moving'&&flick>0);if(phase==='flick')handAnchor.copy(bodies[striker].position);if(hand.visible)updateHand({position:handAnchor},angle,pull,flick,entry);const h=orbitState.radius*Math.sin(orbitState.elevation),r=orbitState.radius*Math.cos(orbitState.elevation);const target=new T.Vector3(Math.sin(orbitState.azimuth)*r,h,Math.cos(orbitState.azimuth)*r);camera.position.lerp(target,.12);camera.lookAt(0,0,0);let az=Math.atan2(camera.position.x,camera.position.z),fit=baseZoom*(1-.56*Math.abs(Math.sin(az)));if(Math.abs(camera.zoom-fit)>.002){camera.zoom=fit;camera.updateProjectionMatrix()}let age=(performance.now()-impactAt)/240;impact.visible=impactAt>0&&age<1;impact.material.opacity=Math.max(0,1-age);impact.scale.setScalar(1+age*1.5);sparks.visible=impact.visible;sparks.material.opacity=Math.max(0,1-age);if(sparks.visible){let arr=sparksGeo.attributes.position.array;for(let i=0;i<6;i++){let a=i*Math.PI/3;arr[i*3]=Math.cos(a)*age*.3;arr[i*3+1]=age*.08;arr[i*3+2]=Math.sin(a)*age*.3}sparksGeo.attributes.position.needsUpdate=true}renderer.render(scene,camera)}
 function project(x,z){camera.updateMatrixWorld();let v=new T.Vector3(x,0,z).project(camera),r=canvas.getBoundingClientRect();return {x:r.left+(v.x+1)*r.width/2,y:r.top+(1-v.y)*r.height/2}}
 function guideState(){return {reticleVisible:targetMarker.visible,focusVisible:focusRing.visible,guideObjects:guide.children.length,whiteLine:!!guide.userData.whiteLine,redLine:!!guide.userData.redLine,opponentEnd:guide.userData.opponentEnd,opponentPrevious:guide.userData.opponentPrevious}}
 return {renderer,scene,camera,point,render,setPrediction,flash,setTarget,setFocus,orbit,zoom,resetView,getView,settleView,project,guideState};
}
