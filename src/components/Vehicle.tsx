import {Component,Suspense,useEffect,useMemo,useRef,type ReactNode,type RefObject} from 'react';
import {useFrame,useLoader} from '@react-three/fiber';
import {RoundedBox} from '@react-three/drei';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {PORSCHE_URL,preparePorsche,receiverHeight,rollWheels} from '../models/porsche';
import {Coil} from './SceneParts';
import {SceneLabel} from './SceneLabel';
import {ProceduralVehicle} from './ProceduralVehicle';
import {FirstSceneFrame} from './FirstSceneFrame';

type VehicleProps={position:number;gap:number;offset:number;section:boolean;detail?:boolean;turns:number;positionRef?:RefObject<{position:number}>;onReady:()=>void};
const configureLoader=(loader:GLTFLoader)=>loader.setMeshoptDecoder(MeshoptDecoder);
export const preloadVehicle=()=>useLoader.preload(GLTFLoader,PORSCHE_URL,configureLoader);
type CachedVehicle={model:ReturnType<typeof preparePorsche>;users:number;timer?:ReturnType<typeof setTimeout>};
const preparedCache=new WeakMap<THREE.Group,CachedVehicle>();
function retainPrepared(source:THREE.Group){
 let entry=preparedCache.get(source);
 // Share only an unmounted model: two simultaneous canvases need separate transforms.
 if(!entry||entry.users){entry={model:preparePorsche(source),users:0};preparedCache.set(source,entry);}
 if(entry.timer)clearTimeout(entry.timer);
 return entry;
}
class VehicleBoundary extends Component<{children:ReactNode;fallback:ReactNode},{failed:boolean}>{
 state={failed:false};static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed?this.props.fallback:this.props.children;}
}
function Porsche({position,gap,offset,section,positionRef,turns,detail=false,onReady}:VehicleProps){
 const gltf=useLoader(GLTFLoader,PORSCHE_URL,configureLoader);
 const entry=useMemo(()=>retainPrepared(gltf.scene),[gltf.scene]),model=entry.model;
 const vehicle=useRef<THREE.Group>(null),ride=useRef<THREE.Group>(null);
 const ghost=useMemo(()=>new THREE.MeshStandardMaterial({color:'#90a5a4',transparent:true,opacity:.10,depthWrite:false,roughness:.6}),[]);
 useEffect(()=>{entry.users++;return()=>{entry.users--;entry.timer=setTimeout(()=>{if(entry.users===0){entry.model.dispose();if(preparedCache.get(gltf.scene)===entry)preparedCache.delete(gltf.scene);}},30_000);};},[entry,gltf.scene]);
 useEffect(()=>()=>{ghost.dispose();},[ghost]);
 useEffect(()=>{
  model.body.traverse(o=>{if(o instanceof THREE.Mesh){if(!o.userData.solidMaterial)o.userData.solidMaterial=o.material;o.material=section?ghost:o.userData.solidMaterial;o.castShadow=!section&&!o.userData.solidMaterial.transparent;}});
 },[section,model,ghost]);
 useFrame(({invalidate},dt)=>{
  const distance=positionRef?.current.position??position;
  if(vehicle.current){vehicle.current.position.x=distance;vehicle.current.position.z=offset/1000;}
  if(ride.current){const target=gap/1000-.18;ride.current.position.y=Math.abs(ride.current.position.y-target)<.0001?target:THREE.MathUtils.damp(ride.current.position.y,target,18,Math.min(dt,.05));if(ride.current.position.y!==target)invalidate();}
  rollWheels(model.wheels,distance);
 });
 return <group ref={vehicle} position={[position,0,offset/1000]}>
  <group visible={!detail}>
   <group ref={ride} position={[0,gap/1000-.18,0]}><primitive object={model.body} dispose={null}/></group>
   <primitive object={model.runningGear} dispose={null}/>
  </group>
  {/* Separate from eased body suspension: the receiver always matches the physical gap. */}
  <group position={[0,receiverHeight(gap),0]}>
   <RoundedBox args={[1.02,.028,.86]} radius={.014} position={[0,.022,0]}><meshStandardMaterial key={section?'technical':'body'} color="#4e6960" metalness={.25} roughness={.5} transparent={section} opacity={section?.14:1} depthWrite={!section}/></RoundedBox>
   <Coil turns={turns} color="#c49b68"/>
  </group>
  <FirstSceneFrame onReady={onReady}/>
 </group>;
}
export function Vehicle({fallback,...props}:VehicleProps&{fallback:boolean}){
 const reserve=<><ProceduralVehicle {...props}/><FirstSceneFrame onReady={props.onReady}/><SceneLabel position={[props.position,1.6,props.offset/1000]} center><span className="road-label">Резервная модель</span></SceneLabel></>;
 if(fallback)return reserve;
 return <VehicleBoundary fallback={reserve}>
  <Suspense fallback={null}><Porsche {...props}/></Suspense>
 </VehicleBoundary>;
}
