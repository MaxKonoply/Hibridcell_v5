import assert from 'node:assert/strict';
import test from 'node:test';
import {captureTransmission,readComparisons,restoreTransmission} from '../src/models/comparison';
import {DEFAULT_PHYSICS} from '../src/models/physics';
import {effectiveGap} from '../src/models/weather';

test('saved snow restores the visible layer and applies the saved lift exactly once',()=>{
 const settings={...DEFAULT_PHYSICS,gap:210};
 const saved=captureTransmission(settings,{mode:'snow',snowMm:30},180,20);
 const [record]=readComparisons(JSON.stringify([{...saved,id:1,name:'Зима',energy:3,grid:4,blocked:3,kind:'forecast'}]));
 const restored=restoreTransmission(record);
 assert.equal(record.blocked,3);
 assert.deepEqual(restored.weather,{mode:'snow',snowMm:30});
 assert.equal(restored.settings.gap,180);
 assert.equal(effectiveGap(restored.settings.gap,restored.weather),210);
});

test('legacy or inconsistent weather data preserves the known electrical gap',()=>{
 const settings={...DEFAULT_PHYSICS,gap:210};
 const legacy=restoreTransmission({settings});
 const inconsistent=restoreTransmission(captureTransmission(settings,{mode:'snow',snowMm:45},180,20));
 for(const restored of [legacy,inconsistent]){
  assert.equal(restored.weatherKnown,false);
  assert.equal(effectiveGap(restored.settings.gap,restored.weather),210);
 }
});

test('restoring a warm rainy scenario preserves air and winding temperatures independently',()=>{
 const saved=captureTransmission({...DEFAULT_PHYSICS,ambient:45},{mode:'rain',snowMm:0,airTemperatureC:30},180);
 const restored=restoreTransmission(saved);
 assert.equal(restored.weather.mode,'rain');
 assert.equal(restored.weather.airTemperatureC,30);
 assert.equal(restored.settings.ambient,45);
});
