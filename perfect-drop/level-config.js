'use strict';
// Data-driven level configurations for the deterministic engine.
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./level-physics.js'));
  else root.PerfectDropLevelConfigs = factory(root.PerfectDropPhysics);
})(typeof globalThis !== 'undefined' ? globalThis : this, function(P) {
  const common={width:450,height:800,dropX:225,dropY:175,gravity:1000,radius:18};
  const wrap=x=>((x%450)+450)%450;
  const plank={x1:170,y1:304.5,x2:280,y2:315.5,restitution:.8};
  // Determine the centre-line trajectory from the same simulation used for collision.
  function intercept(config, dropSeconds, y) {
    const probe={...config,birds:[{x:0,y:0,speed:0}]};
    const s=P.create(probe); P.advance(probe,s,Math.round(dropSeconds*P.HZ)); P.drop(probe,s);
    while(s.status==='falling' && s.stone.y<y) P.step(probe,s);
    if(!s.stone) throw Error('Draft trajectory leaves field before lane '+y);
    return {x:s.stone.x,t:s.tick/P.HZ};
  }
  function target(config, type, y, speed, dropSeconds, extra={}) {
    if ([5,6,7,8,9,10].includes(config.id) && type!=='dove' && type!=='bank') speed=80;
    if(type==='bank') speed=0;
    const p=intercept(config,dropSeconds,y);
    const path=extra.path;
    const offset=path && path.kind==='sine' ? (path.xAmplitude||0)*Math.sin(2*Math.PI*p.t/path.period+(path.phase||0)) : 0;
    return {type,y,speed,x:wrap(p.x-speed*p.t-offset),...extra};
  }
  const drafts=[];
  function add(id,name,stones,opts,specs) {
    const config={...common,id,name,stones,...opts,birds:[]};
    config.birds=specs.map(s=>target(config,...s)); drafts.push(config);
  }
  add(2,"Three's a crowd",2,{},[
    ['bird',350,180,2],['bird',450,180,2.18],['bird',550,180,2.36]]);
  add(3,'Reflex',1,{},[
    ['bird',375,90,3],['bird',485,-260,3]]);
  add(4,"Don't hit the dove",1,{},[
    ['bird',350,80,2],['dove',430,22,2,{protected:true,x:40}],['bird',520,-100,2]]);
  add(5,'Windy day',2,{wind:{base:0,amplitude:35,period:6}},[
    ['bird',350,80,2],['bird',450,-80,2],['bird',550,90,4]]);
  add(6,'Swimmers',2,{},[
    ['bird',350,80,2],['bird',440,-80,2],['duck',590,70,4,{dive:{period:6,duration:1,phase:0}}]]);
  add(7,'Bank shot',2,{planks:[plank]},[
    ['bank',350,70,2],['bird',450,-70,2],['bird',550,80,4]]);
  add(8,'Crazy birds',2,{},[
    ['bird',340,75,2,{path:{kind:'sine',period:4,xAmplitude:95,phase:0}}],
    ['bird',405,-85,2,{path:{kind:'sine',period:4,xAmplitude:95,phase:0}}],
    ['bird',485,85,4,{path:{kind:'sine',period:4,xAmplitude:95,phase:0}}],
    ['bird',565,-75,4,{path:{kind:'sine',period:4,xAmplitude:95,phase:0}}]]);
  add(9,'Trick shot',2,{planks:[plank],wind:{amplitude:12,period:6}},[
    ['bank',340,70,2],['bird',405,-70,2],['dove',450,22,2,{protected:true,x:40}],['bird',510,80,4]]);
  add(10,'Crazy Rooster',3,{planks:[plank,{x1:20,y1:640,x2:110,y2:630,restitution:.8}],wind:{amplitude:12,period:6}},[
    ['rooster',325,45,2,{halfW:23,halfH:16,path:{kind:'sine',period:3,xAmplitude:60,phase:1}}],['bank',375,-70,2],['bird',425,75,2],['dove',465,22,2,{protected:true,x:40}],['bird',510,-70,4,{path:{kind:'sine',period:3,xAmplitude:60,phase:2}}],['bird',550,80,4],['duck',610,-70,4,{dive:{period:6,duration:1,phase:0}}]]);
  return drafts;
});
