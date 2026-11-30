import * as T from '../vendor/three.js';
import {GLTFLoader} from '../vendor/GLTFLoader.js';

// Animation is cosmetic: score and physical contacts are inputs, never outputs.
export function characterMood(actor,phase,owner,winner,scores,reaction,now){
 if(phase==='roundover'||phase==='matchover')return winner===actor?'celebrate':winner===1-actor?'sad':'neutral';
 if(reaction&&now<reaction.until){if(reaction.striker===actor)return 'hit';if(reaction.defender===actor)return 'startled'}
 if(phase==='flick'&&owner===actor)return 'flick';
 if(scores[actor]>scores[1-actor])return 'leading';
 if(scores[actor]<scores[1-actor])return 'trailing';
 return 'neutral';
}
export function createCharacter(canvas,actor=0){
 let renderer;
 try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});}catch(e){console.warn('Character unavailable',e);return null}
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.25));renderer.setSize(120,150,false);renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2.5,-2.5,.1,30);camera.position.set(0,1,8);camera.lookAt(0,1,0);
 scene.add(new T.HemisphereLight(0xffffff,0x73847c,2.15));const light=new T.DirectionalLight(0xffebd1,2);light.position.set(2,5,5);scene.add(light);
 let modelRef=null,pivot=null,large=false,mixer=null,actions={},current='',shirt=null,ready=false,last=0,drawn=0,phaseLast='',ownerLast=-1,heldPen=null,brokenPen=null,tears=null,smile=null,fitSize=null,fitCenter=null;
 const status={ready:false,clip:'',mood:'neutral',owner:actor,error:null};
 function cylinder(r1,r2,length,mat){return new T.Mesh(new T.CylinderGeometry(r1,r2,length,12),mat)}
 function makePen(color,length=1.05){const group=new T.Group(),barrel=new T.MeshStandardMaterial({color,roughness:.3,metalness:.25}),silver=new T.MeshStandardMaterial({color:0xd6dfe2,roughness:.24,metalness:.65}),dark=new T.MeshStandardMaterial({color:0x1b344a,roughness:.32});const body=cylinder(.055,.055,length,barrel);group.add(body);let cap=cylinder(.065,.065,.20,dark);cap.position.y=length/2-.1;group.add(cap);let point=cylinder(.055,.005,.19,silver);point.position.y=-length/2-.09;group.add(point);const shine=cylinder(.006,.006,length*.65,silver);shine.position.set(.051,0,0);group.add(shine);return group}
 new GLTFLoader().load('assets/schoolyard-player.glb?v=17',g=>{
  const model=modelRef=g.scene;let bounds=new T.Box3().setFromObject(model),size=new T.Vector3(),center=new T.Vector3();bounds.getSize(size);bounds.getCenter(center);
  if(!size.y)throw Error('Character has no height');let scale=1.85/size.y;model.scale.setScalar(scale);model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
  model.traverse(o=>{if(o.isMesh&&o.material){if((o.material.name||'').toLowerCase()==='shirt'){o.material=o.material.clone();shirt=o.material}if((o.material.name||'').toLowerCase()==='pants'){o.material=o.material.clone();o.material.color.set('#233a53')}}});
  pivot=new T.Group();pivot.add(model);pivot.rotation.y=actor===0?.18:-.18;scene.add(pivot);let visualBox=new T.Box3().setFromObject(model);fitSize=new T.Vector3();fitCenter=new T.Vector3();visualBox.getSize(fitSize);visualBox.getCenter(fitCenter);mixer=new T.AnimationMixer(model);g.animations.forEach((clip,i)=>{clip.uuid='schoolyard-'+actor+'-'+i;actions[clip.name]=mixer.clipAction(clip)});
  const hand=model.getObjectByName('FistR'),head=model.getObjectByName('Head');
  if(hand){heldPen=makePen(0xe4ae40,2.1);heldPen.position.set(.02,.27,.03);heldPen.rotation.z=-.12;heldPen.visible=false;hand.add(heldPen)}
  if(head){tears=new T.Group();const tearMat=new T.MeshStandardMaterial({color:0x88dcff,emissive:0x164b5b,roughness:.2,depthTest:false});for(let i=0;i<2;i++){let drop=new T.Mesh(new T.SphereGeometry(.045,10,8),tearMat);drop.renderOrder=20;drop.scale.set(.75,1.35,.65);drop.position.set(i? .13:-.13,.43,.34);tears.add(drop)}head.add(tears);tears.visible=false;
   smile=new T.Mesh(new T.TorusGeometry(.095,.012,8,24,Math.PI),new T.MeshStandardMaterial({color:0xffe8bf,roughness:.5,depthTest:false}));smile.renderOrder=20;smile.position.set(0,.16,.30);smile.rotation.z=Math.PI;head.add(smile);smile.visible=false;}
  brokenPen=new T.Group();let p1=makePen(actor===0?0x3285d6:0xd95149,.48),p2=makePen(actor===0?0x3285d6:0xd95149,.4);p1.position.set(-.3,0,0);p1.rotation.z=Math.PI/2-.1;p2.position.set(.28,.02,0);p2.rotation.z=Math.PI/2+.15;brokenPen.add(p1,p2);brokenPen.position.set(0,.55,.6);brokenPen.visible=false;scene.add(brokenPen);
  if(!actions.Idle||!actions.Walk||!actions.Victory||!actions.Defeat){status.error='Required animation missing';return}ready=status.ready=true;
 },undefined,e=>{status.error=String(e);console.warn('Character could not load',e)});
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function update(now,phase,owner,winner,started,scores=[0,0],reaction=null){
  if(!ready||!started){last=now;return}const result=phase==='roundover'||phase==='matchover',big=phase==='matchover',mood=characterMood(actor,phase,owner,winner,scores,reaction,now);status.mood=mood;
  if(big!==large){large=big;renderer.setSize(big?240:120,big?300:150,false)}
  // Gentle short pacing within the portrait, never across the tabletop.
  let cycle=(now/1000+actor*1.1)%8,pace=mood==='neutral'&&!result&&cycle<2.6;
  let clip=mood==='celebrate'||mood==='leading'||mood==='hit'?'Victory':mood==='sad'||mood==='trailing'?'Defeat':mood==='startled'?'RecieveHit':mood==='flick'?'PickUp':pace?'Walk':'Idle';if(!actions[clip]||reduced)clip='Idle';
  if(actor!==ownerLast){ownerLast=actor;status.owner=actor;if(shirt)shirt.color.set(actor===0?'#3384dc':'#de544b')}
  if(clip!==current||phase!==phaseLast&&phase==='flick'){
   const next=actions[clip];next.reset();next.enabled=true;next.setEffectiveWeight(1);let repeat=['Idle','Walk','Victory','Defeat'].includes(clip);next.setLoop(repeat?T.LoopRepeat:T.LoopOnce,repeat?Infinity:1);next.clampWhenFinished=!repeat;next.setEffectiveTimeScale(clip==='Walk'?.7:clip==='Victory'?.8:clip==='Defeat'?.75:1);if(current&&actions[current]!==next)actions[current].crossFadeTo(next,.22,false);next.play();current=clip;status.clip=clip;
  }phaseLast=phase;
  let dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;mixer.update(dt);
  if(pivot){pivot.position.x=pace&&!reduced?.08*Math.sin(cycle*Math.PI/2.6):0;pivot.rotation.y=(actor===0?.18:-.18)+(pace&&!reduced?.13*Math.cos(cycle*Math.PI/2.6):0);pivot.rotation.z=0}
  if(heldPen)heldPen.visible=big&&winner===actor;if(brokenPen)brokenPen.visible=big&&winner===1-actor;if(tears){tears.visible=mood==='sad'||mood==='trailing';tears.children.forEach((t,i)=>{t.position.y=.43-(reduced?0:((now*.00065+i*.43)%1)*.13)})}if(smile)smile.visible=mood==='celebrate'||mood==='leading'||mood==='hit';status.props={heldPen:!!heldPen?.visible,brokenPen:!!brokenPen?.visible,tears:!!tears?.visible,smile:!!smile?.visible};
  if(!status.fitted){let size=fitSize,center=fitCenter;status.bounds={height:size.y,center:center.y};let half=Math.max(1,size.y*1.55);camera.left=-half*.8;camera.right=half*.8;camera.top=half;camera.bottom=-half;camera.position.set(0,center.y+1.5,8);camera.lookAt(0,center.y+1.5,0);camera.updateProjectionMatrix();status.fitted=true}
  status.animationTime=actions[current]?.time||0;if(now-drawn>=33){renderer.render(scene,camera);drawn=now}
 }
 return {update,status};
}
