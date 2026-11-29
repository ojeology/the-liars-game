// Keep the aim target on the playable table; a missed ray leaves the last target intact.
export function clampAimPoint(p,halfX,halfZ){if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))return null;return {x:Math.max(-halfX,Math.min(halfX,p.x)),z:Math.max(-halfZ,Math.min(halfZ,p.z))}}
export function segmentDistance(a,b,c,d){function dist(p,q,r){let x=r.x-q.x,z=r.z-q.z,t=Math.max(0,Math.min(1,((p.x-q.x)*x+(p.z-q.z)*z)/(x*x+z*z||1)));return Math.hypot(p.x-q.x-t*x,p.z-q.z-t*z)}function cross(p,q,r){return (q.x-p.x)*(r.z-p.z)-(q.z-p.z)*(r.x-p.x)}let ab1=cross(a,b,c),ab2=cross(a,b,d),cd1=cross(c,d,a),cd2=cross(c,d,b);if(ab1*ab2<0&&cd1*cd2<0)return 0;return Math.min(dist(a,c,d),dist(b,c,d),dist(c,a,b),dist(d,a,b))}

// Remove tiny numerical wiggles without moving points or erasing real rebounds.
export function simplifyPath(points,tolerance=.035){
 if(!points||points.length<3)return points||[];const keep=new Uint8Array(points.length);keep[0]=keep[points.length-1]=1;const stack=[[0,points.length-1]],limit=tolerance*tolerance;
 while(stack.length){let [a,b]=stack.pop(),p=points[a],q=points[b],dx=q.x-p.x,dz=q.z-p.z,len=dx*dx+dz*dz,best=limit,index=-1;for(let i=a+1;i<b;i++){let r=points[i],t=len?Math.max(0,Math.min(1,((r.x-p.x)*dx+(r.z-p.z)*dz)/len)):0,ex=r.x-p.x-t*dx,ez=r.z-p.z-t*dz,d=ex*ex+ez*ez;if(d>best){best=d;index=i}}if(index>=0){keep[index]=1;stack.push([a,index],[index,b])}}
 return points.filter((_,i)=>keep[i]);
}
