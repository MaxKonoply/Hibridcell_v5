import test from 'node:test';
import assert from 'node:assert/strict';
import {SEAT_PARTS} from '../src/models/vehicleInterior.ts';
import {cabinAt} from '../src/models/vehicleShape.ts';
test('Every seat part remains inside the cabin with clearance from sloping glazing',()=>{
 for(const part of SEAT_PARTS)for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){
  const lx=sx*part.size[0]/2,ly=sy*part.size[1]/2;
  const x=part.position[0]+lx*Math.cos(part.tilt)-ly*Math.sin(part.tilt);
  const y=part.position[1]+lx*Math.sin(part.tilt)+ly*Math.cos(part.tilt);
  const z=part.position[2]+sz*part.size[2]/2;
  const [roof,roofWidth]=cabinAt(x);
  // Side glass is wider below the roof, so the roof width is a conservative bound.
  assert.ok(y<roof-.06,`${part.row} seat penetrates roof/rear screen: ${x}, ${y}`);
  assert.ok(Math.abs(z)<roofWidth-.025,`${part.row} seat penetrates side glass`);
 }
});
