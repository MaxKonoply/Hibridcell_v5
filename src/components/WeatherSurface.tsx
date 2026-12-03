import {memo,useEffect,useMemo} from 'react';
import * as THREE from 'three';
import type {WeatherMode} from '../models/weather';
const ignoreRay=()=>{};
function grainTexture(){
 const size=256,data=new Uint8Array(size*size*4);let seed=8427;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const n=seed/4294967296;
  const tread=(Math.sin(y*.7+x*.08)>.48?18:0);
  const value=Math.round(218+n*30-tread);
  const i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
 }
 const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
 t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(18,3);t.generateMipmaps=true;
 t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=4;t.needsUpdate=true;return t;
}
function banksGeometry(length:number,width:number){
 const geometry=new THREE.PlaneGeometry(length,Math.min(.35,width*.23),Math.max(16,Math.ceil(length*8)),8);
 geometry.rotateX(-Math.PI/2);
 const pos=geometry.attributes.position,half=Math.min(.175,width*.115);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i);
  const edge=Math.max(0,1-(z/half)**2);
  const end=Math.min(1,(length/2-Math.abs(x))/.18);
  pos.setY(i,.003+Math.max(0,end)*edge*(.055+.018*Math.sin(x*2.1)+.009*Math.cos(x*8.3)));
  pos.setZ(i,z+width/2-half+.015*Math.sin(x*5));
 }
 geometry.computeVertexNormals();return geometry;
}
function puddleGeometry(){
 const s=new THREE.Shape();
 for(let i=0;i<=32;i++){
  const a=i/32*Math.PI*2,r=1+.12*Math.sin(a*3)+.08*Math.cos(a*7);
  const x=Math.cos(a)*r,y=Math.sin(a)*r;if(!i)s.moveTo(x,y);else s.lineTo(x,y);
 }
 return new THREE.ShapeGeometry(s);
}
export const WeatherSurface=memo(function WeatherSurface({mode,...props}:{mode:WeatherMode;snowMm?:number;length?:number;width?:number;open?:boolean}){
 // No textures or meshes are allocated in ordinary/heat conditions.
 return mode==='clear'||mode==='heat'?null:<Surface mode={mode} {...props}/>;
});
function Surface({mode,snowMm=0,length=18.2,width=3.65,open=false}:{mode:WeatherMode;snowMm?:number;length?:number;width?:number;open?:boolean}){
 const banks=useMemo(()=>banksGeometry(length,width),[length,width]);
 const grain=useMemo(grainTexture,[]);
 const puddle=useMemo(puddleGeometry,[]);
 useEffect(()=>()=>{banks.dispose();},[banks]);
 useEffect(()=>()=>{grain.dispose();puddle.dispose();},[grain,puddle]);
 if(mode==='snow')return <group>
  {[-1,1].map(side=><mesh raycast={ignoreRay} key={side} geometry={banks} scale={[1,1,side]} receiveShadow><meshStandardMaterial color="#edf0f0" roughness={.95} bumpMap={grain} bumpScale={.004}/></mesh>)}
  {snowMm>0&&!open&&<mesh raycast={ignoreRay} receiveShadow position={[0,snowMm/2000,0]}><boxGeometry args={[length,snowMm/1000,width-.35]}/><meshStandardMaterial color="#dbe1e2" roughness={.91} map={grain} bumpMap={grain} bumpScale={.0015}/></mesh>}
  {snowMm>0&&open&&[-1,1].map(side=><mesh raycast={ignoreRay} key={side} receiveShadow position={[0,snowMm/2000,side*(width/2-.58)]}><boxGeometry args={[length,snowMm/1000,.7]}/><meshStandardMaterial color="#dbe1e2" roughness={.91} map={grain} bumpMap={grain} bumpScale={.0015}/></mesh>)}
  {snowMm>0&&width>2&&[-1,1].map(side=><mesh raycast={ignoreRay} key={side} rotation={[-Math.PI/2,0,0]} position={[0,snowMm/1000+.0005,side*.88]}><planeGeometry args={[length,.23]}/><meshStandardMaterial color="#9fa9ad" transparent opacity={.24} map={grain} roughness={.8} depthWrite={false}/></mesh>)}
 </group>;
 return <group>
  {!open&&<mesh raycast={ignoreRay} receiveShadow rotation={[-Math.PI/2,0,0]} position={[0,.0015,0]}><planeGeometry args={[length,width-.12]}/><meshPhysicalMaterial color={mode==='reagents'?'#727b79':'#52606a'} transparent opacity={.26} roughness={.23} roughnessMap={grain} clearcoat={1} clearcoatRoughness={.16} depthWrite={false} polygonOffset polygonOffsetFactor={-1}/></mesh>}
  {Array.from({length:Math.max(3,Math.ceil(length/2))},(_,i)=><mesh raycast={ignoreRay} key={i} geometry={puddle} rotation={[-Math.PI/2,0,i*.7]} position={[(i/(Math.max(3,Math.ceil(length/2))-1)-.5)*(length-.45),.003,(i%2?1:-1)*(width/2-.24)]} scale={[.13+(i%3)*.07,.045+(i%2)*.035,1]}><meshPhysicalMaterial color="#7c8b91" transparent opacity={.35} roughness={.08} clearcoat={1} depthWrite={false}/></mesh>)}
  {mode==='reagents'&&[-1,1].map(side=><mesh raycast={ignoreRay} key={side} geometry={banks} scale={[1,.025,side]}><meshStandardMaterial color="#c4c6bb" transparent opacity={.38} roughness={.96} map={grain} depthWrite={false}/></mesh>)}
 </group>;
}
