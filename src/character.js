import * as T from '../vendor/three.js';
import {GLTFLoader} from '../vendor/GLTFLoader.js';

// The Summer Games skinned athlete is a cosmetic spectator, never a physics body.
export function createCharacter(canvas,actor=0){
 let renderer;
 try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});}catch(e){console.warn('Character unavailable',e);return null}
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.25));renderer.setSize(120,150,false);renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2.5,-2.5,.1,30);camera.position.set(0,1,8);camera.lookAt(0,1,0);
 scene.add(new T.HemisphereLight(0xffffff,0x6f7d6d,2));const light=new T.DirectionalLight(0xffebd1,2);light.position.set(2,5,5);scene.add(light);
 let modelRef=null,pivotRef=null,large=false,mixer=null,actions={},current='',shirt=null,ready=false,last=0,drawn=0,phaseLast='',ownerLast=-1;
 let status={ready:false,clip:'',owner:actor,error:null};
 new GLTFLoader().load('assets/schoolyard-player.glb?v=15',g=>{
  const model=modelRef=g.scene;let bounds=new T.Box3().setFromObject(model),size=new T.Vector3(),center=new T.Vector3();bounds.getSize(size);bounds.getCenter(center);
  if(!size.y)throw Error('Character has no height');let scale=1.85/size.y;model.scale.setScalar(scale);model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
  model.traverse(o=>{if(o.isMesh&&o.material){if((o.material.name||'').toLowerCase()==='shirt'){o.material=o.material.clone();shirt=o.material}if((o.material.name||'').toLowerCase()==='pants'){o.material=o.material.clone();o.material.color.set('#233a53')}}});
  let pivot=pivotRef=new T.Group();pivot.add(model);pivot.rotation.y=actor===0?.18:-.18;scene.add(pivot);mixer=new T.AnimationMixer(model);for(const clip of g.animations)actions[clip.name]=mixer.clipAction(clip);
  if(!actions.Idle||!actions.PickUp||!actions.Victory||!actions.Defeat){status.error='Required animation missing';return}ready=status.ready=true;
 },undefined,e=>{status.error=String(e);console.warn('Character could not load',e)});
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function update(now,phase,owner,winner,started){
  if(!ready||!started){last=now;return}let result=phase==='roundover'||phase==='matchover';let big=phase==='matchover';if(big!==large){large=big;renderer.setSize(big?240:120,big?300:150,false)}if(pivotRef)pivotRef.rotation.z=big&&winner===actor&&!reduced?Math.sin(now*.012)*.035:0;
  let clip=result?(winner===actor?'Victory':winner===1-actor?'Defeat':'Idle'):phase==='flick'&&owner===actor?'PickUp':'Idle';if(reduced)clip='Idle';
  if(actor!==ownerLast){ownerLast=actor;status.owner=actor;if(shirt)shirt.color.set(actor===0?'#3384dc':'#de544b')}
  if(clip!==current||phase!==phaseLast&&phase==='flick'){let next=actions[clip];next.reset();next.enabled=true;next.setEffectiveWeight(1);next.setLoop(clip==='Idle'?T.LoopRepeat:T.LoopOnce,clip==='Idle'?Infinity:1);next.clampWhenFinished=clip!=='Idle';if(current&&actions[current]!==next)actions[current].crossFadeTo(next,.18,false);next.play();current=clip;status.clip=clip}phaseLast=phase;
  let dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;mixer.update(dt);if(!status.fitted){let box=new T.Box3().setFromObject(modelRef),size=new T.Vector3(),center=new T.Vector3();box.getSize(size);box.getCenter(center);status.bounds={height:size.y,center:center.y};let half=Math.max(1,size.y*1.4);camera.left=-half*.8;camera.right=half*.8;camera.top=half;camera.bottom=-half;camera.position.set(0,center.y+1.5,8);camera.lookAt(0,center.y+1.5,0);camera.updateProjectionMatrix();status.fitted=true}if(now-drawn>=33){renderer.render(scene,camera);drawn=now}
 }
 return {update,status};
}
