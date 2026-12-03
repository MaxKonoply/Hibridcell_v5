import {memo,useEffect,useMemo,useRef,type ReactNode} from 'react';
import {useFrame,type ThreeEvent} from '@react-three/fiber';
import {Line,RoundedBox} from '@react-three/drei';
import * as THREE from 'three';
import type {Vec3} from '../models/physics';

export function Box({size,position=[0,0,0],color='#59625e',opacity=1,radius=.015,metalness=.0,roughness=.55,selected=false,map,bumpMap,bumpScale=.002,...props}:{size:Vec3;position?:Vec3;color?:string;opacity?:number;radius?:number;metalness?:number;roughness?:number;selected?:boolean;map?:THREE.Texture;bumpMap?:THREE.Texture;bumpScale?:number;onClick?:(e:ThreeEvent<MouseEvent>)=>void}){
 const material=<meshStandardMaterial key={opacity<1?'translucent':'solid'} color={color} map={map} bumpMap={bumpMap??map} bumpScale={bumpScale} transparent={opacity<1} opacity={opacity} metalness={metalness} roughness={roughness} depthWrite={opacity>.5} emissive={selected?'#617d6e':'#000000'} emissiveIntensity={selected?.05:0}/>;
 if(radius===0)return <mesh castShadow receiveShadow position={position} {...props}><boxGeometry args={size}/>{material}</mesh>;
 return <RoundedBox castShadow receiveShadow args={size} radius={Math.min(radius,...size.map(v=>v/3))} smoothness={2} bevelSegments={2} position={position} {...props}>{material}</RoundedBox>;
}
export function Tube({points,color='#b98758',radius=.003,opacity=1,metalness=.72,roughness=.3}:{points:Vec3[];color?:string;radius?:number;opacity?:number;metalness?:number;roughness?:number}){
 const geo=useMemo(()=>{const c=new THREE.CurvePath<THREE.Vector3>();for(let i=1;i<points.length;i++)c.add(new THREE.LineCurve3(new THREE.Vector3(...points[i-1]),new THREE.Vector3(...points[i])));return new THREE.TubeGeometry(c,Math.max(32,points.length*6),radius,8,false);},[JSON.stringify(points),radius]);
 useEffect(()=>()=>geo.dispose(),[geo]);
 return <mesh geometry={geo} castShadow receiveShadow><meshStandardMaterial color={color} metalness={metalness} roughness={roughness} transparent={opacity<1} opacity={opacity}/></mesh>;
}
export const Coil=memo(function Coil({turns=8,y=0,color='#c38c57',cut=false}:{turns?:number;y?:number;color?:string;cut?:boolean}){
 const paths=useMemo(()=>Array.from({length:turns},(_,n)=>{
  const a=.43-n*.013,b=.36-n*.013;
  const r=.018,points:Vec3[]=[];
  if(cut)points.push([-a,y,0]);
  const corners=[[-a+r,-b+r,Math.PI],[a-r,-b+r,Math.PI*1.5],[a-r,b-r,0],[-a+r,b-r,Math.PI/2]];
  for(const [cx,cz,start] of corners.slice(0,cut?2:4))for(let i=0;i<=6;i++){const angle=start+i/6*Math.PI/2;points.push([cx+r*Math.cos(angle),y,cz+r*Math.sin(angle)]);}
  if(cut)points.push([a,y,0]);else points.push([...points[0]]);
  return points;
 }),[turns,y,cut]);
 return <group>{paths.map((points,i)=><group key={i}><Tube points={points} color={color} radius={.0025}/>{cut&&[points[0],points[points.length-1]].map((p,j)=><mesh key={j} position={p}><circleGeometry args={[.0025,12]}/><meshBasicMaterial color="#e4bd7f" side={THREE.DoubleSide}/></mesh>)}</group>)}</group>;
});
export function MovingLayer({height,reduced,children,...props}:{height:number;reduced:boolean;children:ReactNode;onClick?:(e:ThreeEvent<MouseEvent>)=>void;onPointerOver?:(e:ThreeEvent<PointerEvent>)=>void;onPointerOut?:(e:ThreeEvent<PointerEvent>)=>void}){
 const ref=useRef<THREE.Group>(null);
 useFrame(({invalidate},dt)=>{if(ref.current){const y=ref.current.position.y;ref.current.position.y=reduced||Math.abs(y-height)<.0001?height:THREE.MathUtils.damp(y,height,12,Math.min(dt,.05));if(ref.current.position.y!==height)invalidate();}});
 return <group ref={ref} {...props}>{children}</group>;
}
export const Outline=memo(function Outline({width,depth,y=0,color='#c8b896',cut=false}:{width:number;depth:number;y?:number;color?:string;cut?:boolean}){
 const z=cut?0:depth/2;
 return <Line points={[[-width/2,y,z],[-width/2,y,-depth/2],[width/2,y,-depth/2],[width/2,y,z],...(!cut?[[-width/2,y,z] as Vec3]:[])]} color={color} lineWidth={1.4}/>;
});

