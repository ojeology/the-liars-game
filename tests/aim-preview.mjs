import assert from 'node:assert/strict';
import {clampAimPoint,segmentDistance} from '../src/aiming.js?v=11';
assert.deepEqual(clampAimPoint({x:100,z:-100},4,2),{x:4,z:-2});
assert.equal(clampAimPoint(null,4,2),null);assert.equal(clampAimPoint({x:NaN,z:1},4,2),null);
assert.equal(segmentDistance({x:0,z:0},{x:1,z:0},{x:.5,z:-1},{x:.5,z:1}),0);
assert.equal(segmentDistance({x:0,z:0},{x:1,z:0},{x:0,z:.2},{x:1,z:.2}),.2);
console.log('aim clamping, invalid-ray handling and near-miss geometry passed');
const {simplifyPath}=await import('../src/aiming.js?v=11');let path=[{x:0,z:0},{x:1,z:.004},{x:2,z:0},{x:2,z:1},{x:2,z:2}],simple=simplifyPath(path);assert.deepEqual(simple,[path[0],path[2],path[4]],'simplification must retain a rebound but remove small wiggles');console.log('forecast path simplification preserves rail turn');
