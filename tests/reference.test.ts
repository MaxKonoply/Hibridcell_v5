import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEFAULT_PHYSICS,coilSegments,makeLinkData,mutualInductance} from '../src/models/physics.ts';

test('Bundled initial geometry remains identical to the current default calculation',()=>{
 const initial=JSON.parse(readFileSync(new URL('../src/models/defaultLink.json',import.meta.url),'utf8'));
 assert.equal(initial.key,[DEFAULT_PHYSICS.turns,DEFAULT_PHYSICS.gap,DEFAULT_PHYSICS.offset].join('/'));
 const actual=makeLinkData(DEFAULT_PHYSICS);
 assert.deepEqual(initial.data,actual);
 for(const p of initial.lateral)assert.equal(p.m,mutualInductance(actual.segments,[0,DEFAULT_PHYSICS.gap/1000,p.offset/1000]));
});

test('Supported corner geometries converge against a four-times denser integration',()=>{
 for(const turns of [6,10])for(const gap of [.1,.35])for(const offset of [0,.4])for(const x of [0,.23,.6]){
  const coarse=mutualInductance(coilSegments(turns,8),[x,gap,offset]);
  const dense=mutualInductance(coilSegments(turns,32),[x,gap,offset]);
  assert.ok(Math.abs(coarse-dense)/Math.max(Math.abs(dense),1e-9)<.04,JSON.stringify({turns,gap,offset,x,coarse,dense}));
 }
});
