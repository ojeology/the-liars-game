import * as T from '../vendor/three.js';
import {CFG,COLORS} from './config.js?v=5';
export function createScene(canvas){
 const scene=new T.Scene();scene.background=new T.Color(0x162a27);scene.fog=new T.Fog(0x162a27,16,40);
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;
 const camera=new T.PerspectiveCamera(42,1,.1,100);camera.position.set(0,9,8);camera.lookAt(0,0,0);
 scene.add(new T.HemisphereLight(0xc5e7d4,0x334227,2));const sun=new T.DirectionalLight(0xffe6bb,2.3);sun.position.set(-4,9,5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-7;sun.shadow.camera.right=7;sun.shadow.camera.top=6;sun.shadow.camera.bottom=-6;sun.shadow.bias=-.0003;scene.add(sun);
 const material=(c,rough=.7,metal=0)=>new T.MeshStandardMaterial({color:c,roughness:rough,metalness:metal});const felt=material(0x24664f,.95),wood=material(0x593321),edge=material(0xc09558,.5,.2),dark=material(0x0d2421);
 function box(w,h,d,x,y,z,m){const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);mesh.receiveShadow=true;mesh.castShadow=true;scene.add(mesh);return mesh;}
 box(9.15,.45,5.35,0,-.43,0,wood);box(8.8,.035,5,0,-.018,0,felt);
 // Rail mesh dimensions match the collision boxes and their six exit gaps.
 for(const sign of [-1,1])for(const side of [-1,1]){let lo=CFG.railGap,hi=CFG.halfX-.65;let x=sign*(lo+hi)/2;box(hi-lo,.30,.16,x,.15,side*CFG.halfZ,wood);box(hi-lo,.025,.18,x,.31,side*CFG.halfZ,edge);let end=CFG.halfZ-.55,z=sign*(CFG.railGap+end)/2;box(.16,.30,end-CFG.railGap,side*CFG.halfX,.15,z,wood);box(.18,.025,end-CFG.railGap,side*CFG.halfX,.31,z,edge);}
 // Metal feet and soft ground plane.
 for(const x of [-3.7,3.7])for(const z of [-1.9,1.9])box(.32,1.15,.32,x,-1.05,z,wood);
 box(45,.2,45,0,-1.75,0,dark);
 const stripe=material(0xd4a95e);for(const x of [-3,3]){let m=new T.Mesh(new T.RingGeometry(.04,.075,14),stripe);m.rotation.x=-Math.PI/2;m.position.set(x,.008,0);scene.add(m)}
 const pens=COLORS.map(color=>{
  let g=new T.Group(), barrel=material(color,.27,.12), cap=material(color===COLORS[0]?0x123a86:0x8f2723,.35),metal=material(0xd5d7cd,.25,.8);
  function cyl(r1,r2,len,x,m){let o=new T.Mesh(new T.CylinderGeometry(r1,r2,len,16),m);o.rotation.z=-Math.PI/2;o.position.x=x;o.castShadow=true;g.add(o)}
  cyl(.062,.062,.84,0,barrel);cyl(.067,.067,.22,-.53,cap);cyl(.006,.055,.22,.53,metal);cyl(.035,.035,.012,-.638,metal);
  let clip=new T.Mesh(new T.BoxGeometry(.22,.015,.015),metal);clip.position.set(-.38,.067,0);g.add(clip);scene.add(g);return g;
 });
 const targetMarker=new T.Mesh(new T.RingGeometry(.085,.12,24),new T.MeshBasicMaterial({color:0x7fffe2,transparent:true,opacity:.9,side:T.DoubleSide,depthWrite:false}));targetMarker.rotation.x=-Math.PI/2;targetMarker.position.y=.14;targetMarker.visible=false;scene.add(targetMarker);function setTarget(p){targetMarker.visible=!!p;if(p)targetMarker.position.set(p.x,.14,p.z)}
 // Original illustrated hand, chroma-keyed into a transparent plane on the table.
 const texture=new T.TextureLoader().load('./assets/hand.png');texture.colorSpace=T.SRGBColorSpace;
 const hand=new T.Mesh(new T.PlaneGeometry(2.1,1.15),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,side:T.DoubleSide}));hand.rotation.x=-Math.PI/2;hand.renderOrder=3;scene.add(hand);
 const impact=new T.Mesh(new T.RingGeometry(.12,.21,24),new T.MeshBasicMaterial({color:0xffe3a0,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false}));impact.rotation.x=-Math.PI/2;impact.position.y=.12;scene.add(impact);let impactAt=0;function flash(x,z){impact.position.set(x,.12,z);impactAt=performance.now()}
 // Thin solid geometry rather than noisy or animated sampled lines.
 let guide=new T.Group();scene.add(guide);function setPrediction(trace){while(guide.children.length){let obj=guide.children[0];guide.remove(obj);obj.geometry.dispose();obj.material.dispose()}if(!trace||!trace.points)return;let points=trace.points;for(let i=0;i<points.length-1;i++){let a=points[i],b=points[i+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.04)continue;let strip=new T.Mesh(new T.PlaneGeometry(len,.035),new T.MeshBasicMaterial({color:i?0xffd16c:0xfff4c8,transparent:true,opacity:i?.7:.94,depthWrite:false,side:T.DoubleSide}));strip.rotation.set(-Math.PI/2,0,-Math.atan2(dz,dx));strip.position.set((a.x+b.x)/2,.035,(a.z+b.z)/2);guide.add(strip)}for(const hit of trace.impacts){let circle=new T.Mesh(new T.RingGeometry(.07,.115,20),new T.MeshBasicMaterial({color:hit.kind==='rail'?0xffbd5d:0xffffff,transparent:true,opacity:.9,side:T.DoubleSide,depthWrite:false}));circle.rotation.x=-Math.PI/2;circle.position.set(hit.x,.05,hit.z);guide.add(circle)}}
 function updateHand(body,angle,pull,flick,entry){hand.visible=true;hand.material.opacity=entry;let offset=1.05+pull*.28-flick*.25+(1-entry)*.8;hand.position.set(body.position.x-Math.cos(angle)*offset,.16,body.position.z-Math.sin(angle)*offset);hand.rotation.set(-Math.PI/2,0,-angle);}
 // Explicit view mode: the camera orbits the fixed table; world aim is untouched.
 const defaultView={azimuth:0,elevation:Math.atan2(9,8),radius:Math.hypot(9,8)};let orbitState={...defaultView};
 function orbit(dx,dy){orbitState.azimuth-=dx*.006;orbitState.elevation=Math.max(.55,Math.min(1.24,orbitState.elevation+dy*.004))}
 function zoom(factor){orbitState.radius=Math.max(9,Math.min(17,orbitState.radius*factor))}
 function resetView(){orbitState={...defaultView}}
 function getView(){return {...orbitState}}
 let baseZoom=1;function resize(){let w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?53:42;baseZoom=w<h?1:Math.min(1.6,1.6*camera.aspect/2.15);camera.zoom=baseZoom;camera.updateProjectionMatrix();}window.addEventListener('resize',resize);resize();
 const plane=new T.Plane(new T.Vector3(0,1,0),0),raycaster=new T.Raycaster(),v=new T.Vector2(),hit=new T.Vector3();
 function point(e){const r=canvas.getBoundingClientRect();v.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);raycaster.setFromCamera(v,camera);return raycaster.ray.intersectPlane(plane,hit)?hit.clone():null;}
 let handAnchor=new T.Vector3();function render(bodies,phase,striker,angle,pull,flick,entry=1){for(let i=0;i<2;i++){pens[i].position.copy(bodies[i].position);pens[i].quaternion.copy(bodies[i].quaternion)}hand.visible=phase==='flick'||(phase==='moving'&&flick>0);if(phase==='flick')handAnchor.copy(bodies[striker].position);if(hand.visible)updateHand({position:handAnchor},angle,pull,flick,entry);const h=orbitState.radius*Math.sin(orbitState.elevation),r=orbitState.radius*Math.cos(orbitState.elevation);const target=new T.Vector3(Math.sin(orbitState.azimuth)*r,h,Math.cos(orbitState.azimuth)*r);camera.position.lerp(target,.12);camera.lookAt(0,0,0);let az=Math.atan2(camera.position.x,camera.position.z),fit=baseZoom*(1-.44*Math.abs(Math.sin(az)));if(Math.abs(camera.zoom-fit)>.002){camera.zoom=fit;camera.updateProjectionMatrix()}let age=(performance.now()-impactAt)/240;impact.visible=impactAt>0&&age<1;impact.material.opacity=Math.max(0,1-age);impact.scale.setScalar(1+age*1.5);renderer.render(scene,camera)}
 function project(x,z){camera.updateMatrixWorld();let v=new T.Vector3(x,0,z).project(camera),r=canvas.getBoundingClientRect();return {x:r.left+(v.x+1)*r.width/2,y:r.top+(1-v.y)*r.height/2}}
 return {renderer,scene,camera,point,render,setPrediction,flash,setTarget,orbit,zoom,resetView,getView,project};
}
