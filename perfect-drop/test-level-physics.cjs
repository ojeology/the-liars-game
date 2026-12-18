'use strict';
const assert = require('node:assert/strict');
const P = require('./level-physics.js');
const base = {width:450,height:800,dropX:225,dropY:175,gravity:1000,radius:18,stones:1,
  birds:[{x:225,y:375,speed:0},{x:225,y:485,speed:0}]};
function run(config, wait=0) {
  const s=P.create(config); P.advance(config,s,wait); assert.equal(P.drop(config,s),true);
  P.advance(config,s,1000); return s;
}
const first=run(base), second=run(base);
assert.deepEqual(first,second); assert.equal(first.status,'won');
assert.equal(first.events.filter(x=>x.type==='hit').length,2);
assert.equal(run({...base,birds:[{x:225,y:375,protected:true},{x:225,y:485}]}).status,'failed');
const miss=run({...base,birds:[{x:20,y:375}]});
assert.equal(miss.status,'failed'); assert.equal(miss.events.at(-1).type,'out-of-stones');
const duck=run({...base,birds:[{x:225,y:375,dive:{period:20,duration:10}}]});
assert.equal(duck.status,'failed');
const wind=run({...base,wind:{base:150},birds:[{x:225,y:375}]});
assert.notDeepEqual(wind.events,first.events);
const bounce=run({...base,planks:[{x1:180,y1:300,x2:270,y2:360,restitution:.8}],birds:[{x:5,y:500}]});
assert(bounce.events.some(e=>e.type==='bounce'));
const path={x:0,y:300,path:{kind:'pingpong',min:20,max:200,period:4}};
assert.deepEqual(P.birdAt(path,120,450),P.birdAt(path,120+4*P.HZ,450));
console.log('Physics: deterministic replay, hit, protected bird, no stones, dive, wind, bounce and periodic path passed.');
const solver=require('./level-solver.cjs');
const plan=solver.solve(base,{horizon:240,step:12});
assert.equal(plan.minimumStones,1);
assert(solver.window(base,plan.ticks,0,12).width>=.2);
const impossible=solver.solve({...base,birds:[{x:225,y:375,protected:true},{x:225,y:485}]},{horizon:240,step:12});
assert.equal(impossible,null);
console.log('Solver: simple win, window and protected-bird no-solution fixtures passed.');
const multi={...base,stones:2,birds:[
  {x:225,y:375,dive:{period:20,duration:19,phase:19}},
  {x:225,y:485,dive:{period:20,duration:2,phase:0}}
]};
const sequence=solver.solve(multi,{horizon:3*P.HZ,step:24});
assert(sequence); assert.equal(sequence.minimumStones,2); assert.equal(sequence.final.status,'won');
assert.equal(sequence.ticks.length,2);
console.log('Solver: two-stone sequence fixture passed.');
const lateDove=run({...base,birds:[{x:225,y:300},{x:225,y:485,protected:true}]});
assert.equal(lateDove.status,'failed');
assert(lateDove.events.some(e=>e.type==='protected'));
console.log('A dove below the final target can still fail the drop.');
