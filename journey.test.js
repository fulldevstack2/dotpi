import {test} from 'node:test';
import assert from 'node:assert/strict';
import {journeyAt,poseAt,damp,loopGate,smoothstep} from './journey.js';
const stops=[0,1000,2300,3900,5300];
test('scroll directly owns progress, including intermediate positions',()=>{
  assert.deepEqual(journeyAt(1650,stops),{index:1,local:.5,phase:1.5});
  assert.deepEqual(journeyAt(1650,stops),journeyAt(1650,stops));
  assert.ok(journeyAt(1500,stops).phase<journeyAt(1650,stops).phase);
});
test('all chapter boundaries are continuous and clamped',()=>{
  stops.forEach((stop,i)=>assert.equal(journeyAt(stop,stops).phase,i));
  assert.equal(journeyAt(-10,stops).phase,0);assert.equal(journeyAt(9000,stops).phase,4);
  for(let x=1;x<5300;x+=17)assert.ok(journeyAt(x,stops).phase>=journeyAt(x-1,stops).phase);
});
test('camera path joins without position jumps',()=>{
  const poses=[[0,1,12],[3,4,0],[8,3,-12],[6,5,-22],[1,6,-20]];
  for(let i=0;i<poses.length-1;i++){
    assert.deepEqual(poseAt(poses,i,0),poses[i]);
    assert.deepEqual(poseAt(poses,i,1),poses[i+1]);
    for(let t=0;t<=1;t+=.05)assert.ok(poseAt(poses,i,t).every(Number.isFinite));
  }
});
test('smoothing settles on the same curve at any frame rate',()=>{
  const settle=step=>{let v=0;for(let t=0;t<.5-1e-9;t+=step)v=damp(v,100,8,step);return v;};
  const slow=settle(1/30),fast=settle(1/144);
  assert.ok(Math.abs(slow-fast)<.5,`frame rate changed the result: ${slow} vs ${fast}`);
  assert.ok(slow>90&&slow<100,'half a second of following gets most of the way there');
  assert.equal(damp(5,5,8,1/60),5);
  assert.ok(damp(0,-100,8,1/60)<0,'following works in both directions');
});
test('overscrolling past the end wraps the journey exactly once',()=>{
  let gate={fill:0,wrap:false};
  for(let i=0;i<4;i++){
    gate=loopGate(gate.fill,100,500);
    assert.equal(gate.wrap,false,'partial pushes only fill the gate');
    assert.ok(gate.fill>0&&gate.fill<1);
  }
  gate=loopGate(gate.fill,100,500);
  assert.equal(gate.wrap,true);
  assert.equal(gate.fill,0,'wrapping resets the gate for the next cycle');
  assert.deepEqual(loopGate(.5,-9999,500),{fill:0,wrap:false},'scrolling back up empties it');
  assert.throws(()=>loopGate(0,1,0));
});
test('smoothstep is clamped and monotonic',()=>{
  assert.equal(smoothstep(-1),0);assert.equal(smoothstep(2),1);assert.equal(smoothstep(.5),.5);
  for(let t=0;t<1;t+=.05)assert.ok(smoothstep(t+.05)>=smoothstep(t));
});
