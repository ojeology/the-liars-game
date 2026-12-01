import * as T from '../vendor/three.js';
// Two simple school uniforms, keeping each character's own animated skeleton.
export function applySchoolUniform(model,actor){
 model.traverse(o=>{if(!o.isMesh||!o.material)return;const n=(o.material.name||'').toLowerCase();if(n==='shirt'||n==='pants'||n==='skin'){o.material=o.material.clone();o.material.color.set(n==='shirt'?'#e7ede7':n==='pants'?'#253b57':actor===0?'#9c603f':'#a66d49')}});
 const torso=model.getObjectByName('Torso');if(!torso)return;
 const knot=new T.Group(),tieMat=new T.MeshStandardMaterial({color:actor===0?0x285d9a:0x9b3432,roughness:.7,side:T.DoubleSide,depthTest:false});
 const shape=new T.Shape();shape.moveTo(-.048,.15);shape.lineTo(.048,.15);shape.lineTo(.035,-.18);shape.lineTo(0,-.25);shape.lineTo(-.035,-.18);shape.closePath();let tie=new T.Mesh(new T.ShapeGeometry(shape),tieMat);tie.renderOrder=15;knot.add(tie);knot.position.set(0,.20,.32);torso.add(knot);
}
