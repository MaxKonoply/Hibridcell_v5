import {activation} from './activation';
export type Vec3 = [number, number, number];
export type Segment = { p: Vec3; d: Vec3; length: number };
export const MU = 1e-7; // μ0 / 4π, H/m
export const SPACING = 1.35;
export const MODULES = Array.from({ length: 8 }, (_, i) => (i - 3.5) * SPACING);
export const ROUTE = 11.8;
export interface PhysicalSettings { activationDelayMs?: number; speed: number; gap: number; offset: number; frequency: number; targetPower: number; turns: number; ambient: number; }
export const DEFAULT_PHYSICS: PhysicalSettings = { speed: 40, gap: 180, offset: 0, frequency: 85, targetPower: 22, turns: 8, ambient: 20 };

// Concentric rectangular filament turns; dimensions in metres. Lead crossovers omitted.
export function coilSegments(turns = 8, divisions = 8): Segment[] {
  const segments: Segment[] = [];
  for (let n = 0; n < turns; n++) {
    const a = .43 - n * .013, b = .36 - n * .013;
    const points: Vec3[] = [[-a,0,-b],[-a,0,b],[a,0,b],[a,0,-b],[-a,0,-b]];
    for(let k=0;k<4;k++) for(let j=0;j<divisions;j++) {
      const d = points[k].map((v,i)=>(points[k+1][i]-v)/divisions) as Vec3;
      const p = points[k].map((v,i)=>v+d[i]*(j+.5)) as Vec3;
      segments.push({p,d,length:Math.hypot(...d)});
    }
  }
  return segments;
}
export function mutualInductance(segments: Segment[], shift: Vec3): number {
  let sum=0;
  for(const a of segments) for(const b of segments) {
    const dot=a.d[0]*b.d[0]+a.d[2]*b.d[2];
    if(dot===0) continue;
    const r=Math.hypot(a.p[0]-b.p[0]-shift[0],shift[1],a.p[2]-b.p[2]-shift[2]);
    sum+=dot/r;
  }
  return MU*sum;
}
// Regularized Neumann self integral; exact diagonal integral for a straight segment.
// GMD radius = e^(-1/4) * physical radius, low-frequency uniform-current approximation.
export function selfInductance(segments: Segment[], wireRadius=.0025): number {
  const a=wireRadius*Math.exp(-.25); let sum=0;
  for(let i=0;i<segments.length;i++) for(let j=0;j<segments.length;j++) {
    const u=segments[i],v=segments[j];
    if(i===j) { const l=u.length; sum+=2*(l*Math.asinh(l/a)-Math.sqrt(l*l+a*a)+a); }
    else sum+=(u.d[0]*v.d[0]+u.d[2]*v.d[2])/Math.sqrt((u.p[0]-v.p[0])**2+(u.p[2]-v.p[2])**2+a*a);
  }
  return MU*sum;
}
export function fieldAt([x,y,z]: Vec3, segments: Segment[]): Vec3 {
  let bx=0, by=0, bz=0;
  const minimumDistanceSquared=.008**2;
  for(const {p,d} of segments) {
    const rx=x-p[0], ry=y-p[1], rz=z-p[2];
    const r2=Math.max(minimumDistanceSquared,rx*rx+ry*ry+rz*rz);
    const scale=1/(r2*Math.sqrt(r2));
    bx-=d[2]*ry*scale;
    by+=(d[2]*rx-d[0]*rz)*scale;
    bz+=d[0]*ry*scale;
  }
  return [bx*MU,by*MU,bz*MU];
}
export interface ElectricalResult { battery:number; grid:number; efficiency:number; i1:number; i2:number; phase1:number; phase2:number; voltage:number; m:number; k:number; l:number; c:number; loss:number; copperLoss:number; txCopper:number; rxCopper:number; inverterLoss:number; rectifierLoss:number; availablePower:number; limited:string; }
// Prescribed winding temperature, not a calculated ambient or transient temperature.
export function windingResistance(temperature:number):number {
  return .18*(1+.00393*(temperature-20));
}
export function circuit(m:number,l:number,s:PhysicalSettings,enabled=true):ElectricalResult {
  const w=2*Math.PI*s.frequency*1000, w0=2*Math.PI*85000;
  const c=1/(w0*w0*l), x=w*l-1/(w*c);
  const r1=windingResistance(s.ambient),r2=r1,rl=8;
  const z2sq=(r2+rl)**2+x*x;
  const zr=r1+(w*m)**2*(r2+rl)/z2sq;
  const zi=x-(w*m)**2*x/z2sq;
  const rawI1=400/Math.hypot(zr,zi), rawI2=Math.abs(w*m)*rawI1/Math.sqrt(z2sq);
  const rawBattery=rawI2*rawI2*rl*.96/1000;
  const factors=[1,100/rawI1,100/Math.max(rawI2,1e-12),Math.sqrt(s.targetPower/Math.max(rawBattery,1e-12))];
  const f=enabled?Math.min(...factors):0;
  const i1=rawI1*f,i2=rawI2*f,voltage=400*f;
  const battery=i2*i2*rl*.96/1000;
  const grid=(i1*i1*r1+i2*i2*(r2+rl))/.96/1000;
  const phase1=-Math.atan2(zi,zr),phase2=phase1-(m>=0?1:-1)*Math.PI/2-Math.atan2(x,r2+rl);
  const txCopper=i1*i1*r1/1000,rxCopper=i2*i2*r2/1000,load=i2*i2*rl/1000;
  const availablePower=enabled?rawBattery*Math.min(...factors.slice(0,3))**2:0;
  return {battery,grid,efficiency:grid>1e-8?battery/grid*100:0,i1,i2,phase1,phase2,voltage,m,k:m/l,l,c,loss:grid-battery,copperLoss:txCopper+rxCopper,txCopper,rxCopper,inverterLoss:(txCopper+rxCopper+load)*(1/.96-1),rectifierLoss:load*.04,availablePower,limited:!enabled?'Секция выключена':['Предел напряжения','Предел тока передатчика','Предел тока приёмника','Задание достигнуто'][factors.indexOf(Math.min(...factors))]};
}
export interface LinkData {segments:Segment[];l:number;values:number[];}
export function makeLinkData(s:PhysicalSettings):LinkData {
  const segments=coilSegments(s.turns),l=selfInductance(segments);
  const count=64,span=SPACING/2;
  const values=Array.from({length:count+1},(_,i)=>mutualInductance(segments,[-span+2*span*i/count,s.gap/1000,s.offset/1000]));
  return {segments,l,values};
}
export function linkFromData(data:LinkData) {
  const count=data.values.length-1,span=SPACING/2,values=data.values;
  return {...data,at:(x:number)=>{
    const v=Math.min(count,Math.max(0,(x+span)/(2*span)*count));const i=Math.min(count-1,Math.floor(v));
    return values[i]+(values[i+1]-values[i])*(v-i);
  }};
}
export function makeLink(s:PhysicalSettings){return linkFromData(makeLinkData(s));}
// Vector RMS magnitude of the superposed complex fields. Currents are RMS.
export function combinedFieldRms(p:Vec3,segments:Segment[],receiverShift:Vec3,e:Pick<ElectricalResult,'i1'|'i2'|'phase1'|'phase2'>):number {
  const tx=fieldAt(p,segments),rx=fieldAt(p.map((v,i)=>v-receiverShift[i]) as Vec3,segments);
  let square=0;
  for(let j=0;j<3;j++){const re=tx[j]*e.i1*Math.cos(e.phase1)+rx[j]*e.i2*Math.cos(e.phase2);const im=tx[j]*e.i1*Math.sin(e.phase1)+rx[j]*e.i2*Math.sin(e.phase2);square+=re*re+im*im;}
  return Math.sqrt(square);
}
export function nearestModule(position:number) { return MODULES.reduce((best,x,i)=>Math.abs(x-position)<Math.abs(MODULES[best]-position)?i:best,0); }
export function electricalAt(position:number,s:PhysicalSettings,link:ReturnType<typeof makeLink>,blocked=-1) {
  const index=nearestModule(position),dx=position-MODULES[index];
  const gate=activation(position,MODULES[index],s.speed,s.activationDelayMs??0,index===blocked);
  const result=circuit(link.at(dx),link.l,s,gate.state==='ready');
  return {...result,index,gate,limited:gate.state==='checking'?'Ожидание разрешения':gate.state==='blocked'?'Запрет включения':gate.state==='outside'?'Между активными зонами':result.limited};
}
export function routeEnergy(s:PhysicalSettings,blocked=-1,preparedLink?:ReturnType<typeof makeLink>) {
  if(s.speed<=0) return {batteryWh:0,gridWh:0,duration:Infinity};
  const link=preparedLink??makeLink(s);let eb=0,eg=0;
  // Integrate only enabled intervals; exact gate boundaries avoid quantising short delays.
  for(let i=0;i<MODULES.length;i++){
    if(i===blocked)continue;
    const left=Math.max(-ROUTE/2,MODULES[i]-.62+(s.activationDelayMs??0)/1000*s.speed/3.6);
    const right=Math.min(ROUTE/2,MODULES[i]+.62);if(left>=right)continue;
    const count=Math.ceil((right-left)/.025),dx=(right-left)/count;
    for(let j=0;j<count;j++){const p=circuit(link.at(left+(j+.5)*dx-MODULES[i]),link.l,s);eb+=p.battery*dx/(s.speed/3.6)/3.6;eg+=p.grid*dx/(s.speed/3.6)/3.6;}
  }
  return {batteryWh:eb,gridWh:eg,duration:ROUTE/(s.speed/3.6)};
}
