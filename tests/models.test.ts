import test from 'node:test';
import assert from 'node:assert/strict';
import {circuit,coilSegments,DEFAULT_PHYSICS,fieldAt,makeLink,mutualInductance,routeEnergy,selfInductance} from '../src/models/physics.ts';
import {DEFAULT_DIAGNOSTIC,initialDiagnostic,stepDiagnostic,type Scenario,type DiagnosticSettings} from '../src/models/diagnostics.ts';
import {DEFAULT_ECONOMICS,economics} from '../src/models/economics.ts';
const close=(a:number,b:number,rel=1e-6)=>assert.ok(Math.abs(a-b)<=Math.max(1e-12,Math.abs(b)*rel),`${a} != ${b}`);
function runDiagnostic(scenario:Scenario,settings:DiagnosticSettings=DEFAULT_DIAGNOSTIC,seconds=40){let s=initialDiagnostic();for(let i=0;i<seconds*20;i++)s=stepDiagnostic(s,.05,scenario,settings);return s;}

test('Mutual inductance: SI units, reciprocity, offset symmetry and geometric decay',()=>{
 const seg=coilSegments(8);const a=mutualInductance(seg,[0,.18,0]),b=mutualInductance(seg,[0,.3,0]);
 assert.ok(a>1e-6&&a<1e-3);assert.ok(b<a);
 close(mutualInductance(seg,[.2,.18,.15]),mutualInductance(seg,[-.2,-.18,-.15]));
 assert.ok(mutualInductance(seg,[0,.18,.35])<a);
});
test('Neumann mesh convergence at working gap: 8 vs 16 subdivisions < 3%',()=>{
 const m8=mutualInductance(coilSegments(8,8),[.23,.1,.13]);
 const m16=mutualInductance(coilSegments(8,16),[.23,.1,.13]);close(m8,m16,.03);
});
test('Inductance matrix remains passive over supported geometry',()=>{
 for(const turns of [6,8,10]){const seg=coilSegments(turns),l=selfInductance(seg);assert.ok(l>0);for(const gap of [.1,.18,.35])assert.ok(Math.abs(mutualInductance(seg,[0,gap,0]))<l);}
});
test('Biot–Savart agrees with analytic rectangular single-loop field at centre',()=>{
 const a=.43,b=.36;const analytic=4e-7*Math.sqrt(a*a+b*b)/(a*b);
 const field=fieldAt([0,0,0],coilSegments(1,32));close(Math.abs(field[1]),analytic,.002);assert.ok(Math.abs(field[0])<1e-12&&Math.abs(field[2])<1e-12);
});
test('Circuit conserves real power; regulator respects limits across range',()=>{
 for(const frequency of [79,85,90])for(const gap of [100,350])for(const offset of [0,400]){
 const s={...DEFAULT_PHYSICS,frequency,gap,offset};const link=makeLink(s);for(const x of [-.6,0,.6]){const p=circuit(link.at(x),link.l,s);assert.ok(p.battery>=0&&p.battery<=p.grid);assert.ok(p.battery<=s.targetPower+1e-7);assert.ok(p.i1<=100+1e-6&&p.i2<=100+1e-6&&p.voltage<=400+1e-6);assert.ok(p.efficiency<=100);close(p.loss,p.grid-p.battery);}}
});
test('Zero coupling and disabled section deliver zero energy',()=>{
 const link=makeLink(DEFAULT_PHYSICS);assert.equal(circuit(0,link.l,DEFAULT_PHYSICS).battery,0);const off=circuit(link.at(0),link.l,DEFAULT_PHYSICS,false);assert.equal(off.grid,0);assert.equal(off.battery,0);
});
test('At SS resonance, positive mutual coupling gives a quadrature current phase',()=>{const l=makeLink(DEFAULT_PHYSICS);const p=circuit(l.at(0),l.l,DEFAULT_PHYSICS);close(p.phase2-p.phase1,-Math.PI/2);});
test('Twice speed yields half energy and duration, with no change in circuit power',()=>{
 const a=routeEnergy(DEFAULT_PHYSICS),b=routeEnergy({...DEFAULT_PHYSICS,speed:80});close(b.batteryWh,a.batteryWh/2);close(b.gridWh,a.gridWh/2);close(b.duration,a.duration/2);assert.ok(a.batteryWh>0&&a.batteryWh<a.gridWh);
});
test('One inhibited module reduces route energy by approximately one eighth',()=>{
 const a=routeEnergy(DEFAULT_PHYSICS),b=routeEnergy(DEFAULT_PHYSICS,3);close(b.batteryWh/a.batteryWh,7/8,.012);
});
test('Dry and exterior rain remain normal',()=>{for(const scenario of ['normal','rain'] as Scenario[]){const d=runDiagnostic(scenario);assert.equal(d.wet,0);assert.equal(d.status,'normal');assert.equal(d.blocked,false);close(d.resistance,50);}});
test('Conductive ingress triggers sustained-signal interlock before assumed power failure',()=>{const d=runDiagnostic('leak');assert.ok(d.wet>.8&&d.g>DEFAULT_DIAGNOSTIC.threshold);assert.equal(d.status,'blocked');assert.ok(d.capacitance>60);});
test('Low-conductivity water can escape detection: limitation is preserved',()=>{const d=runDiagnostic('leak',{...DEFAULT_DIAGNOSTIC,conductivity:1});assert.ok(d.wet>.8);assert.equal(d.blocked,false);});
test('Short noise is rejected at 2 seconds, but can trip at 0.5 seconds',()=>{assert.equal(runDiagnostic('noise').blocked,false);assert.equal(runDiagnostic('noise',{...DEFAULT_DIAGNOSTIC,delay:.5}).blocked,true);});
test('Independent insulation fault trips despite nonconductive diagnostic layer',()=>{const d=runDiagnostic('danger',{...DEFAULT_DIAGNOSTIC,conductivity:1});assert.equal(d.status,'danger');assert.equal(d.blocked,true);});
test('Trip is latched after signal is removed',()=>{const d=runDiagnostic('leak');const clear=stepDiagnostic(d,1,'normal',DEFAULT_DIAGNOSTIC);assert.equal(clear.blocked,true);});
test('Warmer assumed liquid has greater conductance',()=>{assert.ok(runDiagnostic('leak',{...DEFAULT_DIAGNOSTIC,temperature:40}).g>runDiagnostic('leak',{...DEFAULT_DIAGNOSTIC,temperature:10}).g);});
test('Economic break-even is the zero of NPV',()=>{const r=economics(DEFAULT_ECONOMICS);const z=economics({...DEFAULT_ECONOMICS,failureRate:r.threshold});assert.ok(Math.abs(z.npv)<1e-6);});
test('Zero failure rate cannot produce an economic benefit',()=>{assert.ok(economics({...DEFAULT_ECONOMICS,failureRate:0}).npv<0);});
test('Zero detection means no avoided losses and no finite break-even',()=>{const r=economics({...DEFAULT_ECONOMICS,detectable:0});assert.equal(r.annualGross,0);assert.equal(r.threshold,Infinity);assert.ok(r.npv<0);});
test('Costs reconcile to incremental NPV; detection and avoidability are multiplied',()=>{
 const s=DEFAULT_ECONOMICS,r=economics(s);close(r.standardTotal-r.hybridTotal,r.npv);close(r.annualGross,s.count*s.failureRate/100*s.detectable/100*s.avoidable/100*(s.emergency+s.downtime-s.planned));
 assert.ok(economics({...s,avoidable:30}).npv<r.npv);
});
test('Undiscounted model handles zero discount without division by zero',()=>{const r=economics({...DEFAULT_ECONOMICS,discount:0});close(r.npv,-r.capex+r.annualNet*DEFAULT_ECONOMICS.years);});
