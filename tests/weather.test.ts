import test from 'node:test';
import assert from 'node:assert/strict';
import {circuit,DEFAULT_PHYSICS,makeLink,windingResistance} from '../src/models/physics.ts';
import {effectiveGap,snowLift,type WeatherMode} from '../src/models/weather.ts';

const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<=Math.max(1e-12,Math.abs(expected)*1e-9),`${actual} != ${expected}`);

test('Only snow under the wheels adds to the geometric gap',()=>{
  for(const mode of ['clear','rain','reagents','heat'] as WeatherMode[]){
    assert.equal(snowLift({mode,snowMm:35}),0);
    assert.equal(effectiveGap(180,{mode,snowMm:35}),180);
  }
  assert.equal(effectiveGap(180,{mode:'snow',snowMm:35}),215);
  assert.equal(effectiveGap(180,{mode:'snow',snowMm:0}),180);
});

test('Prescribed copper winding temperature sets resistance relative to 20°C',()=>{
  close(windingResistance(20),.18);
  close(windingResistance(60),.208296);
  close(windingResistance(80),.222444);
  close(windingResistance(60)/windingResistance(20),1.1572);
  assert.ok(windingResistance(-20)>0);
  assert.ok(windingResistance(-20)<windingResistance(20));
});

test('Both winding copper losses use the prescribed resistance and reconcile with input',()=>{
  const link=makeLink(DEFAULT_PHYSICS);
  for(const ambient of [-20,20,60,80])for(const frequency of [79,85,90]){
    const settings={...DEFAULT_PHYSICS,ambient,frequency};
    for(const offset of [0,.4,.6]){
      const result=circuit(link.at(offset),link.l,settings),r=windingResistance(ambient);
      close(result.txCopper,result.i1**2*r/1000);
      close(result.rxCopper,result.i2**2*r/1000);
      close(result.copperLoss,result.txCopper+result.rxCopper);
      close(result.grid,result.battery+result.copperLoss+result.inverterLoss+result.rectifierLoss);
    }
    const off=circuit(link.at(0),link.l,settings,false);
    assert.equal(off.copperLoss,0);
    assert.equal(off.grid,0);
  }
});

test('At an attainable setpoint hotter windings maintain output using more input',()=>{
  const link=makeLink(DEFAULT_PHYSICS),settings={...DEFAULT_PHYSICS,targetPower:1};
  const reference=circuit(link.at(0),link.l,{...settings,ambient:20});
  const hot=circuit(link.at(0),link.l,{...settings,ambient:60});
  close(reference.battery,1);
  close(hot.battery,reference.battery);
  assert.ok(hot.grid>reference.grid);
  assert.ok(hot.copperLoss>reference.copperLoss);
  assert.ok(hot.efficiency<reference.efficiency);
});
