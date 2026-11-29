import * as T from '../vendor/three.js';
import {CFG,COLORS} from './config.js';
export function createScene(canvas){
 const scene=new T.Scene();scene.background=new T.Color(0x162a27);scene.fog=new T.Fog(0x162a27,16,40);
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;
 const camera=new T.PerspectiveCamera(42,1,.1,100);camera.position.set(0,10,11);camera.lookAt(0,0,0);
 scene.add(new T.HemisphereLight(0xc5e7d4,0x334227,2));const sun=new T.DirectionalLight(0xffe6bb,2.3);sun.position.set(-4,9,5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-7;sun.shadow.camera.right=7;sun.shadow.camera.top=6;sun.shadow.camera.bottom=-6;sun.shadow.bias=-.0003;scene.add(sun);
 const material=(c,rough=.7,metal=0)=>new T.MeshStandardMaterial({color:c,roughness:rough,metalness:metal});const felt=material(0x24664f,.95),wood=material(0x593321),edge=material(0xc09558,.5,.2),dark=material(0x0d2421);
 function box(w,h,d,x,y,z,m){const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);mesh.receiveShadow=true;mesh.castShadow=true;scene.add(mesh);return mesh;}
 box(9.15,.45,5.35,0,-.43,0,wood);box(8.8,.035,5,0,-.018,0,felt);
 // Rail mesh dimensions match the collision boxes and their six exit gaps.
 for(const sign of [-1,1])for(const side of [-1,1]){let lo=CFG.railGap,hi=CFG.halfX-.52;let x=sign*(lo+hi)/2;box(hi-lo,.30,.16,x,.15,side*CFG.halfZ,wood);box(hi-lo,.025,.18,x,.31,side*CFG.halfZ,edge);let end=CFG.halfZ-.42,z=sign*(CFG.railGap+end)/2;box(.16,.30,end-CFG.railGap,side*CFG.halfX,.15,z,wood);box(.18,.025,end-CFG.railGap,side*CFG.halfX,.31,z,edge);}
 // Metal feet and soft ground plane.
 for(const x of [-3.7,3.7])for(const z of [-1.9,1.9])box(.32,1.15,.32,x,-1.05,z,wood);
 box(45,.2,45,0,-1.75,0,dark);
 const stripe=material(0xd4a95e);for(const x of [-3,3]){let m=new T.Mesh(new T.RingGeometry(.04,.075,14),stripe);m.rotation.x=-Math.PI/2;m.position.set(x,.008,0);scene.add(m)}
 const pens=COLORS.map(color=>{
  let g=new T.Group(), barrel=material(color,.27,.12), cap=material(color===COLORS[0]?0x123a86:0x8f2723,.35),metal=material(0xd5d7cd,.25,.8);
  function cyl(r1,r2,len,x,m){let o=new T.Mesh(new T.CylinderGeometry(r1,r2,len,16),m);o.rotation.z=-Math.PI/2;o.position.x=x;o.castShadow=true;g.add(o)}
  cyl(.075,.075,.85,0,barrel);cyl(.085,.085,.20,-.51,cap);cyl(.075,.007,.17,.51,metal);cyl(.038,.038,.018,-.625,metal);
  let clip=new T.Mesh(new T.BoxGeometry(.22,.026,.026),metal);clip.position.set(-.38,.083,0);g.add(clip);scene.add(g);return g;
 });
 // Stylised 3D hand placeholder: palm, thumb, curved fingers and index-flick joint.
 const hand=new T.Group(),skin=material(0xa76540,.9),fingerSkin=material(0xb9764f,.85);
 const palm=new T.Mesh(new T.SphereGeometry(.20,16,12),skin);palm.scale.set(1.15,.45,1.1);palm.position.set(-.35,.31,0);palm.castShadow=true;hand.add(palm);
 function finger(z,y=.28){const f=new T.Group();f.position.set(-.23,y,z);const segment=new T.Mesh(new T.CapsuleGeometry(.045,.25,4,8),fingerSkin);segment.rotation.z=-Math.PI/2;segment.position.x=.14;f.add(segment);hand.add(f);return f;}
 const index=finger(-.08,.31);finger(0,.29);finger(.09,.27);const thumb=finger(-.19,.25);thumb.rotation.y=-.6;scene.add(hand);
 let line=null;function setPrediction(points){if(line){scene.remove(line);line.geometry.dispose();line.material.dispose();line=null}if(points.length<2)return;const vertices=points.map(p=>new T.Vector3(p.x,.035,p.z));let geo=new T.BufferGeometry().setFromPoints(vertices);line=new T.Line(geo,new T.LineDashedMaterial({color:0xffe6a0,dashSize:.14,gapSize:.08,transparent:true,opacity:.9}));line.computeLineDistances();scene.add(line)}
 function updateHand(body,angle,pull,flick){hand.visible=true;hand.position.set(body.position.x,0,body.position.z);hand.rotation.y=-angle;index.rotation.z=pull*.75-flick*1.1;hand.position.x-=Math.cos(angle)*(.38+pull*.15-flick*.14);hand.position.z-=Math.sin(angle)*(.38+pull*.15-flick*.14);}
 function resize(){let w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?53:42;camera.updateProjectionMatrix();}window.addEventListener('resize',resize);resize();
 const plane=new T.Plane(new T.Vector3(0,1,0),0),raycaster=new T.Raycaster(),v=new T.Vector2(),hit=new T.Vector3();
 function point(e){const r=canvas.getBoundingClientRect();v.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);raycaster.setFromCamera(v,camera);return raycaster.ray.intersectPlane(plane,hit)?hit.clone():null;}
 function render(bodies,phase,striker,angle,pull,flick){for(let i=0;i<2;i++){pens[i].position.copy(bodies[i].position);pens[i].quaternion.copy(bodies[i].quaternion)}hand.visible=phase==='aim'||phase==='flick'||(phase==='moving'&&flick>0);if(hand.visible)updateHand(bodies[striker],angle,pull,flick);const target=new T.Vector3(0,10,11);if(phase==='aim'||phase==='flick'){target.set(-Math.cos(angle)*1.0,8.8,10-Math.sin(angle)*.6);}camera.position.lerp(target,.035);camera.lookAt(0,0,0);renderer.render(scene,camera)}
 return {renderer,scene,camera,point,render,setPrediction};
}
