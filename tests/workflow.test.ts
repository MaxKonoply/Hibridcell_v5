import test from 'node:test';
import assert from 'node:assert/strict';
import {activation} from '../src/models/activation.ts';
import {DEFAULT_PHYSICS,makeLink,routeEnergy,electricalAt,MODULES} from '../src/models/physics.ts';
import {parseScenario} from '../src/models/scenarios.ts';
test('Permission delay respects zone, speed, and prohibition',()=>{
 assert.equal(activation(-.63,0,36,50).state,'outside');
 assert.equal(activation(-.52,0,36,50).state,'checking');
 assert.equal(activation(0,0,36,50).state,'ready');
 assert.equal(activation(0,0,36,50,true).state,'blocked');
});
test('Delay reduces route energy monotonically and agrees with position integration',()=>{
 const base={...DEFAULT_PHYSICS,speed:40},link=makeLink(base);
 const totals=[0,5,50,100,200].map(activationDelayMs=>routeEnergy({...base,activationDelayMs},-1,link).batteryWh);
 for(let i=1;i<totals.length;i++)assert.ok(totals[i]<=totals[i-1]+1e-8);
 const s={...base,activationDelayMs:50};let integrated=0;const step=.001;
 for(let x=-5.9+step/2;x<5.9;x+=step)integrated+=electricalAt(x,s,link).battery*step/(s.speed/3.6)/3.6;
 assert.ok(Math.abs(integrated-totals[2])/totals[2]<.01);
 assert.equal(electricalAt(MODULES[3]-.60,s,link).battery,0);
});
test('Scenario import accepts old exports and validates every physical input',()=>{
 const legacy={schemaVersion:2,product:'HybridCell',physics:DEFAULT_PHYSICS,diagnostics:{state:{blocked:true},targetModule:4}};
 assert.equal(parseScenario(JSON.stringify(legacy)).blocked,3);
 assert.equal(parseScenario(JSON.stringify(legacy)).settings.activationDelayMs,0);
 for(const physics of [{...DEFAULT_PHYSICS,speed:0},{...DEFAULT_PHYSICS,turns:6.5},{...DEFAULT_PHYSICS,gap:'180'},{...DEFAULT_PHYSICS,activationDelayMs:201}])assert.throws(()=>parseScenario(JSON.stringify({...legacy,physics})));
 assert.throws(()=>parseScenario(JSON.stringify({...legacy,schemaVersion:99})));
 assert.throws(()=>parseScenario(JSON.stringify({...legacy,schemaVersion:3,inhibitedModule:8})));
});
