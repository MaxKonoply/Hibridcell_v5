import {memo} from 'react';
import {Box} from './SceneParts';
import {Fasteners} from './Hardware';
import {useSurfaceTextures} from './materials';

export const RoadCabinet=memo(function RoadCabinet(){
 const surface=useSurfaceTextures();
 return <group position={[5.7,0,2.05]}>
  <Box size={[.66,.12,.56]} position={[0,-.15,0]} color="#939590" bumpMap={surface.polymer} bumpScale={.0015} roughness={.95} radius={.008}/>
  <Box size={[.52,.10,.42]} position={[0,-.05,0]} color="#505b5c" metalness={.55} roughness={.55} radius={.008}/>
  <Box size={[.52,.86,.42]} position={[0,.42,0]} color="#87918d" bumpMap={surface.polymer} bumpScale={.00025} roughness={.54} metalness={.15} radius={.015}/>
  <Box size={[.55,.028,.45]} position={[0,.862,0]} color="#9aa29d" metalness={.3} roughness={.48} radius={.009}/>
  <Box size={[.472,.78,.012]} position={[0,.42,.214]} color="#343e3d" roughness={.8} radius={.012}/>
  <Box size={[.458,.765,.015]} position={[0,.42,.223]} color="#89948e" bumpMap={surface.polymer} bumpScale={.0002} roughness={.5} radius={.01}/>
  <Box size={[.018,.14,.024]} position={[.17,.40,.242]} color="#40494a" metalness={.65} roughness={.36} radius={.005}/>
  {[.19,.65].map(y=><Box key={y} size={[.019,.055,.027]} position={[-.235,y,.225]} color="#a7adac" metalness={.78} roughness={.4} radius={.004}/>)}
  {Array.from({length:6},(_,i)=><group key={i}>
   <Box size={[.28,.012,.006]} position={[-.015,.12+i*.027,.233]} color="#36413f" roughness={.85} radius={.002}/>
   <Box size={[.29,.004,.014]} position={[-.015,.127+i*.027,.239]} color="#9ba59f" metalness={.25} roughness={.45} radius={.001}/>
  </group>)}
  <Box size={[.17,.09,.008]} position={[-.045,.62,.238]} color="#273434" roughness={.3} radius={.006}/>
  <Box size={[.125,.003,.003]} position={[-.045,.635,.244]} color="#a5b5b0" radius={0}/>
  <Box size={[.07,.003,.003]} position={[-.072,.615,.244]} color="#a5b5b0" radius={0}/>
  <Box size={[.092,.041,.004]} position={[.095,.62,.237]} color="#c1b589" roughness={.75} radius={.002}/>
  <Fasteners positions={[[-.27,-.082,-.22],[.27,-.082,-.22],[-.27,-.082,.22],[.27,-.082,.22]]} radius={.011}/>
 </group>;
});
