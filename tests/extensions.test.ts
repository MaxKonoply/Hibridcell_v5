import test from 'node:test';
import assert from 'node:assert/strict';
import {combinedFieldRms,coilSegments,fieldAt,circuit,makeLink,DEFAULT_PHYSICS} from '../src/models/physics.ts';
import {acMeasurement,DEFAULT_DIAGNOSTIC,initialDiagnostic,stepDiagnostic} from '../src/models/diagnostics.ts';
import {economics,DEFAULT_ECONOMICS} from '../src/models/economics.ts';
const close=(a:number,b:number,rel=1e-8)=>assert.ok(Math.abs(a-b)<=Math.max(1e-12,Math.abs(b)*rel),a+' != '+b);
const segments=coilSegments(8),point:[number,number,number]=[.1,.2,.12],shift:[number,number,number]=[.2,.18,.1];

test('Complex field scales with current and vanishes when both currents are zero',()=>{
 const e={i1:13,i2:21,phase1:.2,phase2:-1.1},a=combinedFieldRms(point,segments,shift,e);
 close(combinedFieldRms(point,segments,shift,{...e,i1:26,i2:42}),a*2);
 assert.equal(combinedFieldRms(point,segments,shift,{...e,i1:0,i2:0}),0);
});
test('RMS field is invariant to a common phase rotation',()=>{
 const e={i1:13,i2:21,phase1:.2,phase2:-1.1};
 close(combinedFieldRms(point,segments,shift,e),combinedFieldRms(point,segments,shift,{...e,phase1:e.phase1+.91,phase2:e.phase2+.91}));
});
test('Phasor superposition respects cancellation, in-phase addition and quadrature',()=>{
 const basis=Math.hypot(...fieldAt(point,segments)),zero:[number,number,number]=[0,0,0];
 assert.ok(combinedFieldRms(point,segments,zero,{i1:10,i2:10,phase1:0,phase2:Math.PI})<1e-15);
 close(combinedFieldRms(point,segments,zero,{i1:3,i2:4,phase1:0,phase2:0}),basis*7);
 close(combinedFieldRms(point,segments,zero,{i1:3,i2:4,phase1:0,phase2:Math.PI/2}),basis*5);
});
test('Resolved losses reconcile with grid input over operating conditions',()=>{
 for(const frequency of [79,85,90])for(const ambient of [-20,20,80]){
  const s={...DEFAULT_PHYSICS,frequency,ambient},link=makeLink(s);
  for(const dx of [0,.4,.6]){const p=circuit(link.at(dx),link.l,s);const losses=[p.txCopper,p.rxCopper,p.inverterLoss,p.rectifierLoss];assert.ok(losses.every(v=>v>=0));close(p.grid,p.battery+losses.reduce((a,b)=>a+b,0));assert.ok(p.availablePower>=p.battery-1e-8);}
  const off=circuit(link.at(0),link.l,s,false);assert.equal(off.grid+off.loss+off.availablePower,0);
 }
});
test('Field follows actual current: square-root scaling below the limit, plateau above',()=>{
 const link=makeLink(DEFAULT_PHYSICS),m=link.at(0);
 const low=circuit(m,link.l,{...DEFAULT_PHYSICS,targetPower:1}),high=circuit(m,link.l,{...DEFAULT_PHYSICS,targetPower:4});
 close(high.battery/low.battery,4);close(high.i1/low.i1,2);
 const a=circuit(m,link.l,{...DEFAULT_PHYSICS,targetPower:22}),b=circuit(m,link.l,{...DEFAULT_PHYSICS,targetPower:40});
 close(a.i1,b.i1);close(a.battery,b.battery);assert.ok(a.battery<6);
});
test('AC measurement reproduces dry reference and recovers G and C from phase/current',()=>{
 const dry=acMeasurement(.02,60);close(dry.currentUa,.037752125,1e-6);close(dry.phaseDeg,86.963221,1e-6);
 for(const [g,c] of [[.02,60],[150.02,63.41],[35,62]]){const m=acMeasurement(g,c),phase=m.phaseDeg*Math.PI/180;close(m.currentUa/1e6/.1*Math.cos(phase)*1e6,g);close(m.currentUa/1e6/.1*Math.sin(phase)/(2*Math.PI*1000)*1e12,c);}
});
test('Channel self-test fault invalidates readings and latches independent prohibition',()=>{
 let state=initialDiagnostic();for(let i=0;i<80;i++)state=stepDiagnostic(state,.05,'channel',DEFAULT_DIAGNOSTIC);
 assert.equal(state.measurementValid,false);assert.equal(state.currentUa,null);assert.equal(state.phaseDeg,null);assert.equal(state.tripReason,'channel');assert.equal(state.blocked,true);
 const restoredSignal=stepDiagnostic(state,1,'normal',DEFAULT_DIAGNOSTIC);assert.equal(restoredSignal.measurementValid,true);assert.equal(restoredSignal.blocked,true);
 const insulation=stepDiagnostic(state,1,'danger',DEFAULT_DIAGNOSTIC);assert.equal(insulation.tripReason,'insulation');
});
test('Explicit false-call frequency preserves the former 2% scenario cost',()=>{
 const s=DEFAULT_ECONOMICS;assert.equal(s.falseCallsPerModuleYear,.02);close(economics(s).annualOpex,s.count*(s.maintenance+2/100*s.inspection));
});
test('Failure-rate threshold gives zero NPV and is unavailable without a benefit per failure',()=>{
 const threshold=economics(DEFAULT_ECONOMICS).threshold;
 assert.ok(Math.abs(economics({...DEFAULT_ECONOMICS,failureRate:threshold}).npv)<1e-8);
 assert.equal(economics({...DEFAULT_ECONOMICS,detectable:0}).threshold,Infinity);
 assert.equal(economics({...DEFAULT_ECONOMICS,planned:500000}).threshold,Infinity);
});
