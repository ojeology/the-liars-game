/* Skinned 3D athlete and authored animation clips: Quaternius, CC0.
   The athlete is rendered on a transparent canvas over the existing 2D game.
   No Playman code or assets are used. */
(function () {
 'use strict';
 window.createAthleteRig=function(){
  if(!window.THREE || !THREE.GLTFLoader)return null;
  try{
   const T=THREE,renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});
   renderer.setSize(240,320,false);renderer.setClearColor(0,0);renderer.outputEncoding=T.sRGBEncoding;
   const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.2,1.2,1.6,-1.6,.1,50);
   camera.position.set(0,1,8);camera.lookAt(0,1,0);
   scene.add(new T.HemisphereLight(0xffffff,0x55667a,1.15));const light=new T.DirectionalLight(0xffffff,.9);light.position.set(3,5,5);scene.add(light);
   let mixer=null,actions={},current='',previousTime=null,loaded=false,model=null,hasSkin=false;
   const status={canvas:renderer.domElement,ready:false,error:null, clips:[], hasSkin:false, render};
   const loader=new T.GLTFLoader();
   loader.load('assets/athlete-animated.glb?v=1',g=>{
     model=g.scene;model.traverse(o=>{if(o.isSkinnedMesh)hasSkin=true;if(o.isMesh&&o.material){const n=(o.material.name||'').toLowerCase();if(n==='shirt')o.material.color.set('#ee9c32');if(n==='pants')o.material.color.set('#263e70');}});
     const bounds=new T.Box3().setFromObject(model), size=new T.Vector3(),center=new T.Vector3();bounds.getSize(size);bounds.getCenter(center);
     // Normalize to a two-unit height, place at track level, face right in side view.
     const factor=1.85/size.y;model.scale.setScalar(factor);model.position.set(-center.x*factor,-bounds.min.y*factor,-center.z*factor);
     const pivot=new T.Group();pivot.add(model);pivot.rotation.y=Math.PI/2;scene.add(pivot);
     mixer=new T.AnimationMixer(model);for(const clip of g.animations){actions[clip.name]=mixer.clipAction(clip);}
     if(!actions.Idle||!actions.Run||!actions.Jump||!hasSkin){status.error='Missing skinned mesh or required animations';return;}
     status.clips=g.animations.map(x=>x.name);status.hasSkin=hasSkin;loaded=true;status.ready=true;
   },undefined,err=>{status.error=String(err);console.warn('Athlete model could not load:',err)});
   function render(game){
     if(!loaded)return false;
     const name=game.mode==='air'?'Jump':game.mode==='run'&&game.speed>4?'Run':'Idle';
     if(name!==current){const next=actions[name];next.reset();next.enabled=true;next.setEffectiveTimeScale(1);next.setEffectiveWeight(1);
       if(current)actions[current].crossFadeTo(next,.10,false);next.play();current=name;}
     const delta=previousTime===null?0:Math.max(0,Math.min(.05,game.time-previousTime));previousTime=game.time;
     if(name==='Run')actions.Run.setEffectiveTimeScale(.65+game.speed/220*.9);
     if(name==='Jump') {const duration=actions.Jump.getClip().duration;actions.Jump.setLoop(T.LoopOnce,1);actions.Jump.clampWhenFinished=true;actions.Jump.time=Math.min(duration*.95,game.air/.95*duration);}
     mixer.update(delta);renderer.render(scene,camera);return true;
   }
   return status;
  }catch(e){console.warn('WebGL athlete unavailable, using original 2D fallback.',e);return null;}
 };
})();
