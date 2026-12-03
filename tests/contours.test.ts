import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldContours} from '../src/models/fieldContours.ts';
const grid=(fn:(x:number,z:number)=>number)=>[-1,1].flatMap(z=>[-1.5,1.5].map(x=>({x,z,b:fn(x,z)})));
const area=(path:string)=>path.split('M').slice(1).reduce((sum,p)=>{
 const points=p.replace('Z','').split('L').map(p=>p.split(',').map(Number));
 return sum+Math.abs(points.reduce((s,a,i)=>{const b=points[(i+1)%points.length];return s+a[0]*b[1]-b[0]*a[1];},0))/2;
},0);
test('Contour bands partition the complete physical rectangle without gaps',()=>{
 const {bands}=fieldContours(grid((x,z)=>x+z+3),2,2,[1,2,3,4,5]);
 assert.ok(Math.abs(bands.reduce((sum,p)=>sum+area(p),0)-540*360)<1);
});
test('Contours of a linear field are located at their physical coordinates',()=>{
 const {lines}=fieldContours(grid(x=>x+1.5),2,2,[1.5]);
 const xy=lines[0].split(/[ML]/).filter(Boolean).map(p=>p.split(',').map(Number));
 assert.equal(xy.length,4);assert.ok(xy.every(p=>p[0]===312));
 assert.equal(Math.min(...xy.map(p=>p[1])),16);assert.equal(Math.max(...xy.map(p=>p[1])),376);
});
test('Zero-current field has one uniform band and no spurious contours',()=>{
 const {bands,lines}=fieldContours(grid(()=>0),2,2,[.1,.25,.5,1,2]);
 assert.equal(area(bands[0]),540*360);assert.ok(bands.slice(1).every(p=>p===''));assert.ok(lines.every(p=>p===''));
});
test('A field exactly on a threshold remains finite and conserves plot area',()=>{
 const {bands,lines}=fieldContours(grid(x=>x+1.5),2,2,[0,1.5,3]);
 assert.ok(![...bands,...lines].join('').match(/NaN|Infinity/));
 assert.ok(Math.abs(bands.reduce((sum,p)=>sum+area(p),0)-540*360)<1);
});
import {computeFieldMap} from '../src/models/fieldMap.ts';
import {coilSegments,combinedFieldRms} from '../src/models/physics.ts';
test('Field-map grid preserves metres, millitesla and the phasor field at its probe',()=>{
 const segments=coilSegments(6,2),electrical={i1:12,i2:17,phase1:.2,phase2:-.8,battery:2.22};
 const map=computeFieldMap({segments,electrical,gap:180,offset:100,dx:.2});
 assert.equal(map.points.length,41*29);
 const centre=map.points[14*41+20];assert.equal(centre.x,0);assert.equal(centre.z,0);
 const expected=combinedFieldRms([0,.09,0],segments,[.2,.18,.1],electrical)*1000;
 assert.ok(Math.abs(centre.b-expected)<1e-12);assert.equal(map.dx,.2);assert.equal(map.offset,100);
 assert.equal(map.batteryPower,2.22);
});
test('Disabled transmitter and receiver produce a uniform zero field map',()=>{
 const map=computeFieldMap({segments:coilSegments(6,2),electrical:{i1:0,i2:0,phase1:0,phase2:0,battery:0},gap:350,offset:-400,dx:.1});
 assert.ok(map.points.every(p=>p.b===0));assert.ok(map.paths.lines.every(p=>p===''));
});
