import assert from 'node:assert/strict';
import {clampAimPoint,segmentDistance} from '../src/aiming.js?v=7';
assert.deepEqual(clampAimPoint({x:100,z:-100},4,2),{x:4,z:-2});
assert.equal(clampAimPoint(null,4,2),null);assert.equal(clampAimPoint({x:NaN,z:1},4,2),null);
assert.equal(segmentDistance({x:0,z:0},{x:1,z:0},{x:.5,z:-1},{x:.5,z:1}),0);
assert.equal(segmentDistance({x:0,z:0},{x:1,z:0},{x:0,z:.2},{x:1,z:.2}),.2);
console.log('aim clamping, invalid-ray handling and near-miss geometry passed');
