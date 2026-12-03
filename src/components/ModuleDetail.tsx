import {WeatherSurface} from './WeatherSurface';
import type {WeatherMode} from '../models/weather';
import {useEffect,useMemo} from 'react';
import * as THREE from 'three';
import {Box,MovingLayer} from './SceneParts';
import {SceneLabel} from './SceneLabel';
import {Fasteners} from './Hardware';

function aggregate(){
 const n=256,d=new Uint8Array(n*n*4);let seed=31873;
 for(let i=0;i<n*n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=seed/4294967296;const c=v>.94?225:v>.65?165:80+v*95;d[i*4]=c;d[i*4+1]=c;d[i*4+2]=c;d[i*4+3]=255;}
 const t=new THREE.DataTexture(d,n,n,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t;
}
export function RoadCover({snowMm,weather, lift,cut,reduced,selected,onSelect}:{snowMm:number;weather:WeatherMode;lift:number;cut:boolean;reduced:boolean;selected:boolean;onSelect:()=>void}){
 const texture=useMemo(aggregate,[]);useEffect(()=>()=>texture.dispose(),[texture]);
 return <MovingLayer height={.365+lift*1.3} reduced={reduced} onClick={e=>{e.stopPropagation();onSelect();}} onPointerOver={e=>{e.stopPropagation();(e.nativeEvent.target as HTMLElement).style.cursor='pointer';}} onPointerOut={e=>{(e.nativeEvent.target as HTMLElement).style.cursor='auto';}}>
  <Box size={[1.48,.065,cut?.65:1.3]} position={[0,0,cut?-.325:0]} color="#4b5051" map={texture} metalness={0} roughness={1} radius={.004}/>
  <Box size={[1.48,.055,cut?.65:1.3]} position={[0,-.06,cut?-.325:0]} color="#74766f" map={texture} metalness={0} roughness={.96} radius={.003}/>
  <Box size={[1.3,.002,.055]} position={[0,.034,-.42]} color="#c7c7b8" map={texture} roughness={.98} radius={0}/>
  {!cut&&<group position={[0,.035,0]}><WeatherSurface snowMm={snowMm} mode={weather} length={1.48} width={1.3}/></group>}
  {selected&&<SceneLabel position={[-.78,.03,-.58]}><div className="scene-callout"><span>Дорожное покрытие</span><small>Асфальт и основание · контекст установки</small></div></SceneLabel>}
 </MovingLayer>;
}
export function CassetteRibs({cut}:{cut:boolean}){
 const zs=cut?[-.49]:[-.49,.49];
 return <group>
 {[-.59,.59].map(x=><Box key={x} size={[.035,.075,cut?.5:1]} position={[x,.025,cut?-.25:0]} color="#343f40" roughness={.46} radius={.005}/>)}
 {zs.map(z=><Box key={z} size={[1.18,.075,.035]} position={[0,.025,z]} color="#343f40" roughness={.46} radius={.005}/>)}
 {[-.38,-.19,0,.19,.38].map(x=><Box key={x} size={[.014,.035,cut?.46:.92]} position={[x,.025,cut?-.23:0]} color="#495352" radius={.003}/>)}
 <Fasteners positions={[-.48,-.24,0,.24,.48].flatMap(x=>zs.map(z=>[x,.068,z] as [number,number,number]))} radius={.007}/>
 </group>;
}
export function HousingLid({lift}:{lift:number}){
 return <group position={[0,.13+lift*.32,0]}>
 <Box size={[.285,.024,.365]} color="#828c8d" metalness={.72} roughness={.4} radius={.012}/>
 <Box size={[.264,.003,.342]} position={[0,-.013,0]} color="#252d2d" roughness={.9} radius={.01}/>
 <Box size={[.18,.002,.10]} position={[0,.014,0]} color="#374844" roughness={.65} radius={.006}/>
 <Fasteners positions={[-.115,.115].flatMap(x=>[-.15,.15].map(z=>[x,.014,z] as [number,number,number]))} radius={.006}/>
 </group>;
}
