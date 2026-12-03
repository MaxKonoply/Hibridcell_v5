import {memo,useLayoutEffect,useMemo,useRef} from 'react';
import * as THREE from 'three';
import type {Vec3} from '../models/physics';
import {Box} from './SceneParts';

// Three draws for a whole set of washers, heads and recessed slots.
export const Fasteners=memo(function Fasteners({positions,radius=.009}:{positions:Vec3[];radius?:number}){
 const washers=useRef<THREE.InstancedMesh>(null),heads=useRef<THREE.InstancedMesh>(null),slots=useRef<THREE.InstancedMesh>(null);
 const points=useMemo(()=>positions,[JSON.stringify(positions)]);
 useLayoutEffect(()=>{
  const m=new THREE.Matrix4();
  for(const [i,p] of points.entries()){
   washers.current!.setMatrixAt(i,m.makeTranslation(p[0],p[1],p[2]));
   heads.current!.setMatrixAt(i,m.makeTranslation(p[0],p[1]+radius*.38,p[2]));
   slots.current!.setMatrixAt(i,m.makeTranslation(p[0],p[1]+radius*.75,p[2]));
  }
  for(const ref of [washers,heads,slots]){ref.current!.instanceMatrix.needsUpdate=true;ref.current!.computeBoundingSphere();}
 },[points,radius]);
 return <group>
  <instancedMesh ref={washers} args={[undefined,undefined,points.length]} castShadow receiveShadow><cylinderGeometry args={[radius*1.35,radius*1.35,radius*.22,16]}/><meshStandardMaterial color="#9da5a8" metalness={.86} roughness={.4}/></instancedMesh>
  <instancedMesh ref={heads} args={[undefined,undefined,points.length]} castShadow receiveShadow><cylinderGeometry args={[radius,radius,radius*.72,12]}/><meshStandardMaterial color="#bcc1c4" metalness={.88} roughness={.28}/></instancedMesh>
  <instancedMesh ref={slots} args={[undefined,undefined,points.length]}><boxGeometry args={[radius*1.22,radius*.06,radius*.21]}/><meshStandardMaterial color="#252b2e" roughness={.75}/></instancedMesh>
 </group>;
});

export function CableGland({position,scale=1}:{position:Vec3;scale?:number}){
 return <group position={position} scale={scale} rotation={[0,0,Math.PI/2]}>
  <mesh castShadow><cylinderGeometry args={[.019,.019,.016,6]}/><meshStandardMaterial color="#a7acae" metalness={.82} roughness={.36}/></mesh>
  <mesh position={[0,-.016,0]} castShadow><cylinderGeometry args={[.015,.018,.02,16]}/><meshStandardMaterial color="#626a6d" metalness={.68} roughness={.4}/></mesh>
  <mesh position={[0,-.03,0]}><cylinderGeometry args={[.011,.011,.012,16]}/><meshStandardMaterial color="#202729" roughness={.85}/></mesh>
 </group>;
}

export function CircuitDetails(){return <group>
 {[-.095,.095].flatMap(x=>[-.125,.125].map(z=><mesh key={x+'/'+z} position={[x,.094,z]}><cylinderGeometry args={[.006,.006,.012,12]}/><meshStandardMaterial color="#af9b66" metalness={.8} roughness={.4}/></mesh>))}
 {[-.057,-.045,-.033,-.021,-.009].flatMap(x=>[-.084,.01].map(z=><Box key={x+'/'+z} size={[.005,.004,.012]} position={[x,.103,z]} color="#a6adaf" metalness={.82} roughness={.3} radius={0}/>))}
 {[.032,.067].map(x=><group key={x} position={[x,.101,-.058]}>
  <mesh castShadow><cylinderGeometry args={[.012,.012,.028,16]}/><meshStandardMaterial color="#343c40" roughness={.5} metalness={.2}/></mesh>
  <mesh position={[0,.0145,0]}><cylinderGeometry args={[.0105,.0105,.001,16]}/><meshStandardMaterial color="#b9bfc0" metalness={.8} roughness={.4}/></mesh>
 </group>)}
 <Box size={[.06,.019,.028]} position={[-.064,.102,.067]} color="#b6bdac" roughness={.55} radius={.003}/>
 <Fasteners positions={[[-.079,.113,.067],[-.049,.113,.067]]} radius={.004}/>
 {[-.092,-.06,-.027].map(x=><Box key={x} size={[.014,.004,.007]} position={[x,.096,.031]} color="#bdab87" roughness={.55} radius={.001}/>)}
 </group>;}
