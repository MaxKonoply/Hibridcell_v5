import {useEffect,useMemo,useRef,type RefObject} from 'react';
import {useFrame} from '@react-three/fiber';
import {Line,RoundedBox} from '@react-three/drei';
import * as THREE from 'three';
import {bodyAt,cabinAt} from '../models/vehicleShape';
import {SEAT_PARTS} from '../models/vehicleInterior';
import {Coil,Tube} from './SceneParts';
import type {Vec3} from '../models/physics';

// Original vehicle, in metres. +X is forward, Y is up. Receiver and road
// winding reference planes remain exactly gap/1000 apart.
type Surface=(u:number,v:number)=>Vec3;
function patch(fn:Surface,nu=64,nv=16){
 const p:number[]=[],index:number[]=[];
 for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++)p.push(...fn(i/nu,j/nv));
 for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=i*(nv+1)+j,b=a+nv+1;index.push(a,a+1,b,a+1,b+1,b);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(index);g.computeVertexNormals();return g;
}
function endShape(x:number,zRatio:number,vertical=1){
 const front=THREE.MathUtils.smoothstep(x,1.98,2.43),rear=1-THREE.MathUtils.smoothstep(x,-2.43,-2.03);
 return x-front*(.18*Math.abs(zRatio)**4+.055*(1-vertical)**3)+rear*.12*Math.abs(zRatio)**4;
}
function deckPoint(x:number,z:number,lift=0):Vec3{const [w,h]=bodyAt(x),r=z/w;return [endShape(x,r),h-.035+.045*(1-r*r)+lift,z];}
function endPoint(x:number,y:number,z:number,lift=0):Vec3{
 const [w,h]=bodyAt(x),r=z/w,v=(y-.23)/(h-.265+.045*(1-r*r));
 return [endShape(x,r,v)+Math.sign(x)*lift,y,z];
}
function sidePoint(x:number,t:number,side:number):Vec3{
 const [w,h]=bodyAt(x);let bottom=.23;
 for(const axle of [-1.47,1.47]){const dx=x-axle;if(Math.abs(dx)<.395)bottom=Math.max(bottom,.344+Math.sqrt(.395**2-dx**2));}
 return [endShape(x,1,t),THREE.MathUtils.lerp(bottom,h-.035,t),side*(w-.045*Math.pow(1-t,2)+.013*Math.sin(t*Math.PI))];
}
function cabinSide(x:number,t:number,side:number,lift=0):Vec3{
 const [height,width]=cabinAt(x),base=deckPoint(x,.80)[1];
 return [x,THREE.MathUtils.lerp(base,height,t),side*(THREE.MathUtils.lerp(.80,width,t)+.012*Math.sin(t*Math.PI)+lift)];
}
function cabinTop(x:number,t:number,lift=0):Vec3{const [h,w]=cabinAt(x);return [x,h+.035*Math.sin(t*Math.PI)+lift,(t*2-1)*w];}
function Paint({section=false}:{section?:boolean}){return <meshPhysicalMaterial key={section?'ghost':'solid'} color="#82979d" metalness={.78} roughness={.24} clearcoat={1} clearcoatRoughness={.14} envMapIntensity={1.05} side={THREE.DoubleSide} transparent={section} opacity={section?.12:1} depthWrite={!section}/>;}
function Glass({section=false}:{section?:boolean}){return <meshPhysicalMaterial key={section?'ghost':'solid'} color="#172a30" metalness={.05} roughness={.08} clearcoat={.8} envMapIntensity={.85} side={THREE.DoubleSide} transparent opacity={section?.06:.66} depthWrite={false}/>;}
function Wheel({x,z,positionRef}:{x:number;z:number;positionRef?:RefObject<{position:number}>}){
 const spinning=useRef<THREE.Group>(null),side=Math.sign(z);
 useFrame(()=>{if(spinning.current&&positionRef)spinning.current.rotation.z=-positionRef.current.position/.344;});
 return <group position={[x,.344,z]}>
  <group ref={spinning}>
   <mesh castShadow rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.329,.329,.235,64,1,true]}/><meshStandardMaterial color="#101516" roughness={.94}/></mesh>
   {[-1,1].map(s=><mesh key={s} castShadow receiveShadow position={[0,0,s*.09]}><torusGeometry args={[.303,.041,16,80]}/><meshStandardMaterial color="#171d1e" roughness={.86}/></mesh>)}
   {[-.072,0,.072].map(d=><mesh key={d} position={[0,0,d]}><torusGeometry args={[.329,.0018,4,64]}/><meshStandardMaterial color="#0c1214" roughness={1}/></mesh>)}
   <mesh position={[0,0,side*.126]}><torusGeometry args={[.255,.013,10,64]}/><meshStandardMaterial color="#bfc7c4" metalness={.92} roughness={.24}/></mesh>
   <mesh position={[0,0,side*.127]}><torusGeometry args={[.278,.002,6,64]}/><meshStandardMaterial color="#464f4f" roughness={.8}/></mesh>
   {Array.from({length:5},(_,i)=><group key={i} rotation={[0,0,i*2*Math.PI/5]} position={[0,0,side*.131]}>
    {[-1,1].map(s=><RoundedBox key={s} args={[.027,.213,.025]} radius={.006} position={[s*.037,.145,0]} rotation={[0,0,-s*.17]}><meshStandardMaterial color="#aab7b6" metalness={.88} roughness={.27}/></RoundedBox>)}
    <mesh position={[.023,.048,side*.017]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.008,.008,.008,6]}/><meshStandardMaterial color="#727d7b" metalness={.8} roughness={.3}/></mesh>
   </group>)}
   <mesh position={[0,0,side*.15]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.049,.049,.024,32]}/><meshStandardMaterial color="#4f6060" metalness={.8} roughness={.3}/></mesh>
   <mesh position={[0,0,side*.07]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.227,.227,.014,64]}/><meshStandardMaterial color="#737c79" metalness={.8} roughness={.45}/></mesh>
   {Array.from({length:18},(_,i)=>{const a=i*Math.PI/9;return <mesh key={i} position={[Math.cos(a)*.195,Math.sin(a)*.195,side*.079]}><circleGeometry args={[.006,6]}/><meshBasicMaterial color="#283133" side={THREE.DoubleSide}/></mesh>;})}
  </group>
  <RoundedBox args={[.065,.14,.06]} radius={.016} position={[.166,.065,side*.10]}><meshStandardMaterial color="#b29e74" metalness={.5} roughness={.35}/></RoundedBox>
 </group>;
}
export function ProceduralVehicle({position,gap,offset,section,positionRef,turns,detail=false}:{position:number;gap:number;offset:number;section:boolean;detail?:boolean;turns:number;positionRef?:RefObject<{position:number}>}){
 const vehicle=useRef<THREE.Group>(null),ride=useRef<THREE.Group>(null);
 const shapes=useMemo(()=>{
  const sides=[-1,1].map(s=>patch((u,v)=>sidePoint(-2.43+u*4.86,v,s),192,20));
  const deck=[...([[-2.43,-1.48],[1.18,2.43]] as number[][]).map(([a,b])=>patch((u,v)=>{const x=a+u*(b-a),[w]=bodyAt(x);return deckPoint(x,(v*2-1)*w);},64,32))];
  for(const side of [-1,1])deck.push(patch((u,v)=>{const x=-1.48+u*2.66,[w]=bodyAt(x);return deckPoint(x,side*(.80+(w-.80)*v));},96,12));
  const ends=[-2.43,2.43].map(x=>patch((u,v)=>{const [w,h]=bodyAt(x);const ratio=u*2-1;return [endShape(x,ratio,v),.23+v*(h-.265+.045*(1-ratio*ratio)),w*ratio];},40,16));
  // Painted cabin panels end at glazing apertures: there is no solid body beneath glass.
  const cabin=[...([[-1.48,-1.39],[-.72,.43],[1.11,1.18]] as number[][]).map(([a,b])=>patch((u,v)=>cabinTop(a+(b-a)*u,v),32,24))];
  // Close the cowl and rear deck junction; the curved roof edge sits above the deck.
  for(const x of [-1.48,1.18])cabin.push(patch((u,v)=>{
   const lower=deckPoint(x,(u*2-1)*.80),upper=cabinTop(x,u);
   return [x,THREE.MathUtils.lerp(lower[1],upper[1],v),THREE.MathUtils.lerp(lower[2],upper[2],v)];
  },32,6));
  for(const [a,b] of [[-1.39,-.72],[.43,1.11]])for(const [low,high] of [[0,.055],[.945,1]])cabin.push(patch((u,v)=>cabinTop(a+(b-a)*u,low+(high-low)*v),32,8));
  for(const side of [-1,1]){
   for(const [low,high] of [[0,.13],[.86,1]])cabin.push(patch((u,v)=>cabinSide(-1.48+u*2.66,low+(high-low)*v,side),96,8));
   for(const [a,b] of [[-1.48,-1.20],[-.31,-.245],[1.02,1.18]])cabin.push(patch((u,v)=>cabinSide(a+(b-a)*u,.13+v*.73,side),20,12));
  }
  const windows=[-1,1].flatMap(s=>[[-1.20,-.31],[-.245,1.02]].map(([a,b])=>patch((u,v)=>cabinSide(a+(b-a)*u,.13+.73*v,s,.004),48,10)));
  const screens=[[-1.39,-.72],[.43,1.11]].map(([a,b])=>patch((u,v)=>cabinTop(a+(b-a)*u,.055+v*.89,.005),40,24));
  const arches=[-1,1].flatMap(s=>[-1.47,1.47].map(axle=>patch((u,v)=>{const a=-.1+u*(Math.PI+.2),r=.395,x=axle+Math.cos(a)*r,[w]=bodyAt(x);return [x,.344+Math.sin(a)*r,s*(w-.05-v*.21)];},64,6)));
  const lamps=[-1,1].map(side=>patch((u,v)=>{const x=2.08+u*.25,z=side*(.675-u*.13+(v-.5)*.135);return deckPoint(x,z,.003);},28,12));
  const tailLamps=[-1,1].map(side=>patch((u,v)=>endPoint(-2.43,.558+v*.029,side*(.13+u*.43),.004),32,4));
  const grille=[patch((u,v)=>endPoint(2.43,.30+v*.075,(u*2-1)*.43,.003),40,8)];
  return {sides,deck,ends,cabin,windows,screens,arches,lamps,tailLamps,grille};
 },[]);
 useEffect(()=>()=>{Object.values(shapes).flat().forEach(g=>g.dispose());},[shapes]);
 useFrame(({invalidate},dt)=>{const settle=(from:number,to:number)=>Math.abs(from-to)<.0001?to:THREE.MathUtils.damp(from,to,18,Math.min(dt,.05));if(vehicle.current){vehicle.current.position.x=positionRef?.current.position??position;vehicle.current.position.z=settle(vehicle.current.position.z,offset/1000);if(vehicle.current.position.z!==offset/1000)invalidate();}if(ride.current){const target=gap/1000-.18;ride.current.position.y=settle(ride.current.position.y,target);if(ride.current.position.y!==target)invalidate();}});
 return <group ref={vehicle} position={[position,0,offset/1000]}>
  <group ref={ride} visible={!detail} position={[0,gap/1000-.18,0]}>
   {[...shapes.sides,...shapes.deck,...shapes.ends,...shapes.cabin].map((g,i)=><mesh key={i} geometry={g} castShadow={!section} receiveShadow><Paint section={section}/></mesh>)}
   {[...shapes.windows,...shapes.screens].map((g,i)=><mesh key={i} geometry={g}><Glass section={section}/></mesh>)}
   {!section&&<group>
    <RoundedBox args={[2.1,.10,1.36]} radius={.04} position={[-.05,.43,0]}><meshStandardMaterial color="#1b2729" roughness={.88}/></RoundedBox>
    <RoundedBox args={[.36,.035,1.22]} radius={.012} position={[-1.03,.78,0]}><meshStandardMaterial color="#1b2729" roughness={.92}/></RoundedBox>
    {SEAT_PARTS.map((part,i)=><RoundedBox key={i} args={part.size} radius={part.radius} position={part.position} rotation={[0,0,part.tilt]} castShadow receiveShadow><meshStandardMaterial color={part.inset?'#323f40':'#263538'} roughness={.84}/></RoundedBox>)}
    <RoundedBox args={[.34,.14,1.32]} radius={.045} position={[.88,.80,0]}><meshStandardMaterial color="#263738" roughness={.75}/></RoundedBox>
    <RoundedBox args={[.45,.16,.20]} radius={.025} position={[.18,.66,0]}><meshStandardMaterial color="#263738" roughness={.55}/></RoundedBox>
    <mesh position={[.64,.88,.38]} rotation={[0,Math.PI/2,.2]}><torusGeometry args={[.115,.012,12,48]}/><meshStandardMaterial color="#192a2b" roughness={.68}/></mesh>
    <RoundedBox args={[.035,.055,.10]} radius={.014} position={[.64,.88,.38]}><meshStandardMaterial color="#263738" roughness={.7}/></RoundedBox>
    <Tube points={[[.64,.88,.275],[.64,.88,.485]]} radius={.008} color="#485956"/>
    <Tube points={[[.64,.88,.38],[.64,.78,.38]]} radius={.010} color="#263738"/>
    <RoundedBox args={[.018,.105,.20]} radius={.008} position={[.79,.91,0]}><meshStandardMaterial color="#121f23" roughness={.22}/></RoundedBox>
   </group>}
   {!section&&shapes.lamps.map((g,i)=><mesh key={i} geometry={g}><meshPhysicalMaterial color="#14292d" roughness={.15} metalness={.3} clearcoat={1} side={THREE.DoubleSide}/></mesh>)}
   {!section&&shapes.arches.map((g,i)=><mesh key={i} geometry={g}><meshStandardMaterial color="#151e1e" roughness={.96} side={THREE.DoubleSide}/></mesh>)}
   {!section&&shapes.tailLamps.map((g,i)=><mesh key={i} geometry={g}><meshPhysicalMaterial color="#8d2826" emissive="#9b211c" emissiveIntensity={.45} roughness={.19} clearcoat={1} side={THREE.DoubleSide}/></mesh>)}
   {!section&&shapes.grille.map((g,i)=><mesh key={i} geometry={g}><meshStandardMaterial color="#142326" roughness={.85} side={THREE.DoubleSide}/></mesh>)}
   {[-1,1].map(side=><group key={side} visible={!section}>
    {[[-1.20,-.31],[-.245,1.02]].map(([a,b])=><Tube key={a} radius={.003} color="#192a2e" points={[
     ...Array.from({length:30},(_,i)=>cabinSide(a+(b-a)*i/29,.13,side,.006)),
     ...Array.from({length:16},(_,i)=>cabinSide(b,.13+.73*i/15,side,.006)),
     ...Array.from({length:30},(_,i)=>cabinSide(b-(b-a)*i/29,.86,side,.006)),
     ...Array.from({length:16},(_,i)=>cabinSide(a,.86-.73*i/15,side,.006))]}/>)}
    <Line points={Array.from({length:40},(_,i)=>deckPoint(1.21+i/39*.77,side*(.56+i/39*.035),.002))} color="#3d5359" lineWidth={.65}/>

    {[-1.47,1.47].map(axle=><Tube key={axle} radius={.009} color="#7c908e" points={Array.from({length:48},(_,i)=>{const t=i/47*Math.PI,x=axle+Math.cos(t)*.405;return [x,.344+Math.sin(t)*.405,side*(bodyAt(x)[0]+.002)] as Vec3;})}/>)}
    {[-.30,.99].map(x=><Line key={x} points={Array.from({length:18},(_,i)=>{const p=sidePoint(x,.08+i/17*.9,side);p[2]+=side*.003;return p;})} color="#4c6262" lineWidth={.65}/>)}
    <Line points={Array.from({length:60},(_,i)=>cabinSide(-1.28+i/59*2.34,.11,side,.009))} color="#b8c4c0" lineWidth={.9}/>
    <Tube points={[[-1.02,.255,side*.92],[0,.25,side*.94],[1.03,.255,side*.92]]} color="#354745" radius={.021}/>
    {[-.58,.72].map(x=><RoundedBox key={x} args={[.15,.018,.012]} radius={.005} position={[x,.729,side*.955]}><meshStandardMaterial color="#596e6b" metalness={.85} roughness={.25}/></RoundedBox>)}
    <Tube points={[[.87,.85,side*.77],[.87,.84,side*.99]]} radius={.018} color="#243638"/>
    <RoundedBox args={[.21,.075,.13]} radius={.03} position={[.91,.86,side*1.035]}><Paint/></RoundedBox>
    <RoundedBox args={[.14,.048,.006]} radius={.015} position={[.895,.86,side*1.104]}><meshStandardMaterial color="#829a9b" metalness={.96} roughness={.12}/></RoundedBox>
    <Tube points={Array.from({length:18},(_,i)=>{const x=2.10+i/17*.21,z=side*(.68-i/17*.115);return deckPoint(x,z,.009);})} radius={.006} color="#dcebe3"/>
    <RoundedBox args={[.025,.10,.15]} radius={.012} position={[2.38,.36,side*.48]}><meshStandardMaterial color="#122323" roughness={.7}/></RoundedBox>
   </group>)}
   {!section&&<>
    {/* Glazing seals and parked wipers follow the same curved windscreen surface. */}
    {[[-1.39,-.72],[.43,1.11]].map(([a,b])=><Tube key={a} radius={.0035} color="#172527" points={[
     ...Array.from({length:24},(_,i)=>cabinTop(a+(b-a)*i/23,.055,.008)),
     ...Array.from({length:24},(_,i)=>cabinTop(b,.055+.89*i/23,.008)),
     ...Array.from({length:24},(_,i)=>cabinTop(b-(b-a)*i/23,.945,.008)),
     ...Array.from({length:24},(_,i)=>cabinTop(a,.945-.89*i/23,.008))]}/>)}
    {[.22,.64].map(t=><Tube key={t} radius={.006} color="#182628" points={Array.from({length:18},(_,i)=>cabinTop(1.065-.025*Math.sin(i/17*Math.PI),t+i/17*.22,.014))}/>)}
    <RoundedBox args={[.012,.065,.31]} radius={.008} position={[2.443,.452,0]}><meshStandardMaterial color="#354a4c" metalness={.3} roughness={.5}/></RoundedBox>
    {[.322,.35].map(y=><Tube key={y} points={Array.from({length:30},(_,i)=>endPoint(2.43,y,-.405+i/29*.81,.007))} radius={.004} color="#3a4848"/>)}
    <RoundedBox args={[.038,.095,1.14]} radius={.02} position={[-2.435,.30,0]}><meshStandardMaterial color="#253637" roughness={.66}/></RoundedBox>
    {[-.4,-.2,0,.2,.4].map(z=><RoundedBox key={z} args={[.12,.06,.012]} radius={.004} position={[-2.38,.26,z]}><meshStandardMaterial color="#152426" roughness={.6}/></RoundedBox>)}
    <Line points={Array.from({length:36},(_,i)=>deckPoint(-2.12,-.62+i/35*1.24,.002))} color="#374d4e" lineWidth={.8}/>
   </>}
   <RoundedBox args={[2.25,.07,1.22]} radius={.035} position={[0,.245,0]}><meshStandardMaterial key={section?'ghost':'solid'} color="#334442" metalness={.5} roughness={.5} transparent={section} opacity={section?.4:1}/></RoundedBox>
  </group>
  {/* The receiver follows the physical gap directly; body suspension easing is visual only. */}
  <group position={[0,gap/1000-.042,0]}>
   <RoundedBox args={[1.02,.028,.86]} radius={.014} position={[0,.022,0]}><meshStandardMaterial key={section?'technical':'body'} color="#4e6960" metalness={.25} roughness={.5} transparent={section} opacity={section?.14:1} depthWrite={!section}/></RoundedBox>
   <Coil turns={turns} color="#c49b68"/>
  </group>
  {!detail&&[-1.47,1.47].flatMap(x=>[-.90,.90].map(z=><Wheel key={x+'/'+z} x={x} z={z} positionRef={positionRef}/>))}
 </group>;
}

