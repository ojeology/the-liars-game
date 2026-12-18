'use strict';
// Tests level configurations against the shared game engine.
const assert = require('node:assert/strict');
const P = require('./level-physics.js');
const {window: timingWindow} = require('./level-solver.cjs');
const levels = require('./level-config.js');
assert.deepEqual(levels.map(l=>l.id),[2,3,4,5,6,7,8,9,10]);
for (const level of levels) {
  const plan=(level.id===2?[2.1,4.85]:level.id===3?[3]:level.stones===1?[2]:[2,4]).map(t=>t*P.HZ);
  const windows=plan.map((_,i)=>timingWindow(level,plan,i,6));
  assert(windows.every(w=>w && w.width>=0.2), `Level ${level.id}: plan or window failed`);
  console.log(`Level ${level.id}: drops ${plan.map(t=>t/P.HZ).join(', ')} s; per-drop windows ${windows.map(w=>w.width.toFixed(3)).join(', ')} s (25 ms sampling)`);
}
const bankLevel=levels.find(l=>l.id===7);
const bankBird=bankLevel.birds.find(b=>b.type==='bank');
assert(bankBird && bankBird.speed===0 && Math.abs(bankBird.x-bankLevel.dropX)>bankLevel.radius+(bankBird.halfW||13),'bank-only bird lies outside straight-drop collision width');
const trick=levels.find(l=>l.id===9), tr=P.create(trick);
for(const sec of [2,4]){P.advance(trick,tr,Math.round(sec*P.HZ-tr.tick));assert(P.drop(trick,tr));while(tr.status==='falling')P.step(trick,tr)}
assert.equal(tr.status,'won');assert(tr.events.some(e=>e.type==='bounce'));const secondDrop=tr.events.filter(e=>e.type==='drop')[1].tick;assert(tr.events.filter(e=>e.type==='hit'&&e.tick<secondDrop).length>=2,'trick-shot plan has a double hit');
assert(levels.find(l=>l.id===10).birds.some(b=>b.path));
console.log('Bank-only target, trick-shot double plus bounce, and boss erratic path passed.');
