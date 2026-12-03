import {WeatherSurface} from './WeatherSurface';
import {snowLift,type WeatherSettings} from '../models/weather';
import {Component,Suspense,memo,useEffect,useMemo,useRef,useState,type ReactNode,type RefObject} from 'react';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {OrbitControls,Line,Environment,Lightformer} from '@react-three/drei';
import * as THREE from 'three';
import {Vehicle} from './Vehicle';
import {SceneLabel} from './SceneLabel';
import {asphaltTexture,useSurfaceTextures} from './materials';
import {RoadCabinet} from './RoadEquipment';
import {Box,Coil,Outline,Tube} from './SceneParts';
import {ModuleAssembly} from './ModuleAssembly';
import {RenderQuality} from './RenderQuality';
import {FirstSceneFrame} from './FirstSceneFrame';
import {coilSegments,fieldAt,MODULES,type ElectricalResult,type PhysicalSettings,type Vec3} from '../models/physics';
import type {ComponentId} from '../data';
import type {DiagnosticState,Scenario} from '../models/diagnostics';
export type CameraView='iso'|'top'|'section'|'coupling';
class SceneBoundary extends Component<{children:ReactNode;onUnavailable:()=>void},{failed:boolean}>{
 state={failed:false};static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(){this.props.onUnavailable();}
 componentDidUpdate(previous:Readonly<{onUnavailable:()=>void}>){
  if(this.state.failed&&previous.onUnavailable!==this.props.onUnavailable)this.props.onUnavailable();
 }
 render(){return this.state.failed?<div className="scene-failure">3D недоступно. Расчётные разделы продолжают работать.</div>:this.props.children;}
}
function useReducedMotion(){const [value,set]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);useEffect(()=>{const q=window.matchMedia('(prefers-reduced-motion: reduce)'),change=()=>set(q.matches);q.addEventListener('change',change);return()=>q.removeEventListener('change',change);},[]);return value;}
function CameraRig({view,module,reset,focus,follow,positionRef,reduced,expanded,panelWidth}:{view:CameraView;module:boolean;reset:number;focus?:number;follow:boolean;positionRef:RefObject<{position:number}>;reduced:boolean;expanded:boolean;panelWidth:number}){
 const controls=useRef<any>(null),{camera,size,invalidate}=useThree();
 const inset=useRef(0),projectionSize=useRef('');
 const transition=useRef<{from:THREE.Vector3;to:THREE.Vector3;fromTarget:THREE.Vector3;target:THREE.Vector3;time:number}|null>(null);
 const previous=useRef(positionRef.current.position),initialView=useRef(true);
 useEffect(()=>{
  const portrait=size.width/size.height<.9;
  const portraitTarget=positionRef.current.position*.82+.038;
  const target=new THREE.Vector3(module?.30:view==='coupling'?positionRef.current.position:focus!==undefined?MODULES[focus]:view==='iso'?(portrait?portraitTarget:.25):0,module?(expanded?.58:-.08):0,0);
  const pos=module?(view==='top'?[0,2.8,.001]:view==='section'?[1.1,.65,2.3]:expanded?[2.15,1.6,2.7]:[1.65,1.2,2.1]):view==='top'?[0,13,.001]:view==='section'?[.4,2.1,9.5]:view==='coupling'?[.85,.75,1.75]:portrait?[9,6.8,7.5]:[5.8,6.8,12.9];
  const widthRatio=module?1.35:view==='iso'?(portrait?1.03:2.1):1.45;
  const fit=Math.max(1,Math.min(4.5,widthRatio/(size.width/size.height)));
  transition.current={from:camera.position.clone(),to:new THREE.Vector3(pos[0]*fit+target.x,pos[1]*fit+target.y,pos[2]*fit),fromTarget:controls.current?.target.clone()??new THREE.Vector3(),target,time:reduced||initialView.current?1:0};
  initialView.current=false;
  previous.current=positionRef.current.position;
  invalidate();
 },[view,module,reset,focus,camera,positionRef,reduced,expanded,size.width,size.height]);
 useFrame((_,dt)=>{
  if(!controls.current)return;
  const desired=size.width>1000?Math.min(panelWidth,size.width*.24)/2:0;
  const dimensions=size.width+'/'+size.height;
  if(camera instanceof THREE.PerspectiveCamera&&(inset.current!==desired||projectionSize.current!==dimensions)){projectionSize.current=dimensions;inset.current=reduced||Math.abs(inset.current-desired)<.1?desired:THREE.MathUtils.damp(inset.current,desired,12,Math.min(dt,.05));if(inset.current===0)camera.clearViewOffset();else camera.setViewOffset(size.width,size.height,inset.current,0,size.width,size.height);invalidate();}
  const t=transition.current;
  if(t){t.time=Math.min(1,t.time+Math.min(dt,.05)/.45);const a=t.time*t.time*(3-2*t.time);camera.position.lerpVectors(t.from,t.to,a);controls.current.target.lerpVectors(t.fromTarget,t.target,a);controls.current.update();if(t.time===1)transition.current=null;else invalidate();}
  const delta=positionRef.current.position-previous.current;previous.current=positionRef.current.position;
  // Vehicle views stay anchored during scrubbing/reset as well as playback.
  // Carry an in-progress camera transition along with the same position change.
  const portraitOverview=view==='iso'&&focus===undefined&&size.width/size.height<.9;
  const travel=follow||view==='coupling'?delta:portraitOverview?delta*.82:0;
  if(!module&&travel!==0){
   camera.position.x+=travel;controls.current.target.x+=travel;
   if(transition.current){transition.current.from.x+=travel;transition.current.to.x+=travel;transition.current.fromTarget.x+=travel;transition.current.target.x+=travel;}
   controls.current.update();
  }
 });
 return <OrbitControls ref={controls} makeDefault enableDamping={!reduced} dampingFactor={.14} onStart={()=>{transition.current=null;}} minDistance={module?1.15:1.5} maxDistance={module?14:60} maxPolarAngle={Math.PI/2-.025} minPolarAngle={.015} panSpeed={.5}/>;
}
function FieldLines({x,turns,current,visible}:{x:number;turns:number;current:number;visible:boolean}){
 const lines=useMemo(()=>{const segments=coilSegments(turns,5),result:Vec3[][]=[];for(const z of [-.25,0,.25])for(const x0 of [-.2,0,.2]){let p:Vec3=[x0,.012,z];const points:Vec3[]=[p];for(let k=0;k<160;k++){const b=fieldAt(p,segments),norm=Math.hypot(...b);if(norm<1e-10)break;p=p.map((v,i)=>v+b[i]/norm*.014) as Vec3;points.push(p);if(p[1]<.002||Math.hypot(p[0],p[2])>1.35||p[1]>1.1)break;}if(points.length>5)result.push(points);}return result;},[turns]);
 const a=Math.sqrt(Math.max(0,Math.min(1,current/100)));
 return <group visible={visible} position={[x,-.042,0]}>{lines.map((p,i)=><Line key={i} points={p} color="#3e9691" lineWidth={.65+1.7*a} transparent opacity={.15+.73*a}/>)}</group>;
}
function EnergyFlow({section,positionRef,gap,offset,current,reduced}:{section:number;positionRef:RefObject<{position:number}>;gap:number;offset:number;current:number;reduced:boolean}){
 const ref=useRef<THREE.Group>(null);
 useFrame(({clock})=>{if(!ref.current)return;ref.current.children.forEach((p,i)=>{const t=reduced?(i+.5)/5:(clock.elapsedTime*.4+i/5)%1;p.position.set(THREE.MathUtils.lerp(MODULES[section],positionRef.current.position,t),-.042+t*gap/1000,offset/1000*t);});});
 return <group ref={ref}>{Array.from({length:5},(_,i)=><mesh key={i}><sphereGeometry args={[.008+.012*Math.sqrt(current/100),10,8]}/><meshBasicMaterial color="#d2d7b3"/></mesh>)}</group>;
}
const RoadSection=memo(function RoadSection({index,texture,open,turns,bad,chosen,active,transmitting,onSelect}:{index:number;texture:THREE.Texture;open:boolean;turns:number;bad:boolean;chosen:boolean;active:boolean;transmitting:boolean;onSelect:(index:number)=>void}){
 const [hovered,setHovered]=useState(false);
 return <group position={[MODULES[index],0,0]} onClick={e=>{e.stopPropagation();onSelect(index);}} onPointerOver={e=>{e.stopPropagation();setHovered(true);(e.nativeEvent.target as HTMLElement).style.cursor='pointer';}} onPointerOut={e=>{setHovered(false);(e.nativeEvent.target as HTMLElement).style.cursor='auto';}}>
  <Box size={[1.33,.14,1.30]} position={[0,-.073,0]} map={texture} color={index%2?'#454c50':'#4a5154'} opacity={open?.07:1} roughness={.93} radius={.004}/>
  <Box size={[1.08,.11,.96]} position={[0,-.115,0]} color="#4d5c54" radius={.018}/>
  <Box size={[.96,.018,.82]} position={[0,-.055,0]} color="#253d35"/>
  {open&&<Coil y={-.042} turns={turns} color={bad?'#936a54':'#bc925c'}/>}
  <group position={[0,.004,0]}><Outline width={1.12} depth={1.00} color={chosen?'#deca99':hovered?'#e6e9eb':'#7e8585'}/></group>
  <Box size={[.48,.003,.035]} position={[0,.007,.55]} color={bad?'#ce8a71':transmitting?'#8bc5ac':'#737d79'} radius={.001}/>
  {bad?<Line points={[[-.08,.009,.49],[.08,.009,.61],[-.08,.009,.61],[.08,.009,.49]]} color="#e1a287" lineWidth={2}/>:active&&<Line points={[[-.09,.009,.52],[0,.009,.59],[.09,.009,.52]]} color={transmitting?'#b5e1c8':'#c7c9ae'} lineWidth={2}/>}
  {chosen&&<SceneLabel position={[.49,.03,.73]} center><span className="road-label">HC–{String(index+1).padStart(2,'0')}</span></SceneLabel>}
  {open&&<Line points={[[.43,-.09,.39],[.49,-.12,.65],[.49,-.12,1.16]]} color="#a38b60" lineWidth={2}/>}
 </group>;
});
function Road({weather,settings,position,selected,setSelected,view,active,blocked,field,flow,running,electrical,positionRef,technical,reduced,fallbackVehicle,onReady}:{weather:WeatherSettings;settings:PhysicalSettings;position:number;selected:number;setSelected:(i:number)=>void;view:CameraView;active:number;blocked:number;field:boolean;flow:boolean;running:boolean;electrical:ElectricalResult;positionRef:RefObject<{position:number}>;technical:boolean;reduced:boolean;fallbackVehicle:boolean;onReady:()=>void}){
 const open=technical||view==='section'||view==='coupling';
 const textures=useMemo(()=>[asphaltTexture(9,1),asphaltTexture()],[]);
 const surfaces=useSurfaceTextures();
 useEffect(()=>()=>textures.forEach(t=>t.dispose()),[textures]);
 return <>
  {/* Passive approaches support the full car before/after the 11.8 m study route. */}
  <Box size={[18.2,.25,3.65]} position={[0,-.4,0]} color="#777770" bumpMap={surfaces.polymer} bumpScale={.003} roughness={.98} radius={.012}/>
  <Box size={[18.2,.13,3.65]} position={[0,-.21,0]} color="#5c615c" bumpMap={surfaces.polymer} bumpScale={.002} roughness={.96} radius={.005}/>
  {[-1,1].map(side=><group key={side}>
   <Box size={[18.2,.145,1.17]} position={[0,-.0725,side*1.24]} color="#41494d" map={textures[0]} roughness={.98} radius={.003}/>
   <Box size={[18.0,.002,.055]} position={[0,.002,side*1.52]} color="#b6b9a6" roughness={.95} radius={0}/>
   <Box size={[18.2,.05,.10]} position={[0,-.03,side*1.83]} color="#8b8d84" bumpMap={surfaces.polymer} bumpScale={.001} roughness={.96} radius={.004}/>
  </group>)}
  {MODULES.map((_,i)=><RoadSection key={i} index={i} texture={textures[1]} open={open} turns={settings.turns} bad={i===blocked} chosen={i===selected} active={i===active} transmitting={i===active&&running} onSelect={setSelected}/>)}
  {[-5.78,5.78].map(x=><Box key={x} size={[.94,.14,1.3]} position={[x,-.073,0]} map={textures[1]} color="#41494d" roughness={.98} radius={.004}/>)}
  {[-7.675,7.675].map(x=><Box key={x} size={[2.85,.14,1.3]} position={[x,-.073,0]} color="#41494d" map={textures[0]} roughness={.98} radius={.003}/>)}
  {open&&<Tube points={[[-5.7,-.12,1.17],[5.7,-.12,1.17],[5.7,.10,2.05]]} color="#333b3d" metalness={0} roughness={.8} radius={.012}/>}
  <WeatherSurface mode={weather.mode} snowMm={snowLift(weather)} open={open}/>
  <RoadCabinet/>
  <group position={[0,snowLift(weather)/1000,0]}><Vehicle turns={settings.turns} position={position} gap={settings.gap-snowLift(weather)} offset={settings.offset} section={view==='section'||view==='coupling'} detail={view==='coupling'} positionRef={positionRef} fallback={fallbackVehicle} onReady={onReady}/></group>
  {weather.mode==='heat'&&view==='coupling'&&<SceneLabel position={[position,.06,-.55]}><div className="scene-callout thermal-label"><span>Обмотки</span><strong>{settings.ambient} °C</strong></div></SceneLabel>}
  {field&&<FieldLines visible={active>=0} x={MODULES[Math.max(0,active)]} turns={settings.turns} current={electrical.i1}/>}
  {flow&&active>=0&&running&&<EnergyFlow section={active} positionRef={positionRef} gap={settings.gap} offset={settings.offset} current={electrical.i1} reduced={reduced}/>}
  {view==='coupling'&&<group position={[position,0,settings.offset/1000+.48]}>
   <Line points={[[.035,-.042,0],[-.035,-.042,0],[0,-.042,0],[0,settings.gap/1000-.042,0],[-.035,settings.gap/1000-.042,0],[.035,settings.gap/1000-.042,0]]} color="#c9bd94" lineWidth={1}/>
   <SceneLabel position={[.07,settings.gap/2000-.042,0]}><span className="gap-label">{settings.gap} мм</span></SceneLabel>
  </group>}
 </>;
}
function FrameActivity({active}:{active:boolean}){
 const invalidate=useThree(s=>s.invalidate);
 useEffect(()=>{const resume=()=>invalidate();document.addEventListener('visibilitychange',resume);invalidate();return()=>document.removeEventListener('visibilitychange',resume);},[active,invalidate]);
 return null;
}
// A simulation update must not recapture the six environment faces. In Drei,
// changing Environment children triggers that capture even with frames={1}.
const StudioLighting=memo(function StudioLighting(){return <>
  {/* Capture after the portal's light cards are mounted, then keep it fixed. */}
  <Environment resolution={512} frames={2} environmentIntensity={.45}>
   <Lightformer form="rect" intensity={3} color="#fffaf5" scale={[13,3,1]} position={[-2,6,1]} rotation={[Math.PI/2,0,.16]}/>
   <Lightformer form="rect" intensity={1.8} color="#e8efff" scale={[14,1.35,1]} position={[0,2.5,-5.5]}/>
   <Lightformer form="rect" intensity={1.35} color="#f3f6ff" scale={[8,1.4,1]} position={[0,1.7,5]} rotation={[0,Math.PI,0]}/>
   <Lightformer form="rect" intensity={.9} color="#fff2e6" scale={[4,5,1]} position={[7,3,1]} rotation={[0,-Math.PI/2,0]}/>
  </Environment>
  <ambientLight intensity={.22}/><hemisphereLight args={['#f5f7ff','#5d6269',.72]}/>
  <directionalLight position={[5,4,-5]} intensity={1.25} color="#e7efff"/>
 </>;});
const KeyLight=memo(function KeyLight({module}:{module:boolean}){const width=module?3:11,height=module?3:7;return <directionalLight castShadow shadow-mapSize={[2048,2048]} shadow-camera-left={-width} shadow-camera-right={width} shadow-camera-top={height} shadow-camera-bottom={-height} shadow-camera-near={.5} shadow-camera-far={30} shadow-normalBias={.0015} shadow-bias={-.0001} shadow-radius={3} position={[-4,9,5]} intensity={2.5} color="#fff7ef"/>;});
export function Scene(props:{thermalLoss:number;weather:WeatherSettings;mode:'system'|'module';coverSelected:boolean;setCoverSelected:(selected:boolean)=>void;roadContext:boolean;view:CameraView;reset:number;focus?:number;settings:PhysicalSettings;position:number;electrical:ElectricalResult;positionRef:RefObject<{position:number}>;selectedModule:number;setSelectedModule:(i:number)=>void;active:number;blocked:number;field:boolean;flow:boolean;running:boolean;explode:number;transparent:boolean;cut:boolean;isolate:boolean;component:ComponentId;setComponent:(id:ComponentId)=>void;diag:DiagnosticState;scenario:Scenario;follow:boolean;technical:boolean;panelWidth:number;fallbackVehicle:boolean;onReady:()=>void}){
 const reduced=useReducedMotion();
 return <SceneBoundary onUnavailable={props.onReady}><Canvas frameloop={props.running?'always':'demand'} shadows="percentage" dpr={[1,1.5]} camera={{position:[7.2,4.7,8.6],fov:36,near:.025,far:100}} gl={{antialias:true,alpha:false,powerPreference:'high-performance'}} onCreated={({gl})=>{gl.setClearColor('#f5f5f7',1);gl.domElement.setAttribute('role','img');gl.domElement.setAttribute('aria-label','Интерактивная 3D-сцена. Выбор элементов и ракурсов доступен кнопками рядом.');}}>
  <StudioLighting/>{props.weather.mode==='heat'&&<directionalLight position={[-4,8,2]} intensity={.3} color="#ffe4c1"/>}<KeyLight module={props.mode==='module'}/><FrameActivity active={props.running}/><RenderQuality/>
  <mesh receiveShadow rotation={[-Math.PI/2,0,0]} position={[0,props.mode==='module'?-.32:-.55,0]}><planeGeometry args={[60,60]}/><shadowMaterial transparent opacity={.13}/></mesh>
  <Suspense fallback={null}>{props.mode==='system'?<Road weather={props.weather} settings={props.settings} position={props.position} selected={props.selectedModule} setSelected={props.setSelectedModule} view={props.view} active={props.active} blocked={props.blocked} field={props.field} flow={props.flow} running={props.running} electrical={props.electrical} positionRef={props.positionRef} technical={props.technical} reduced={reduced} fallbackVehicle={props.fallbackVehicle} onReady={props.onReady}/>:<><ModuleAssembly snowMm={snowLift(props.weather)} temperature={props.settings.ambient} thermalLoss={props.thermalLoss} weather={props.weather.mode} coverSelected={props.coverSelected} setCoverSelected={props.setCoverSelected} roadContext={props.roadContext} explode={props.explode} transparent={props.transparent} cut={props.cut} isolate={props.isolate} selected={props.component} setSelected={props.setComponent} turns={props.settings.turns} diag={props.diag} scenario={props.scenario} reduced={reduced}/><FirstSceneFrame onReady={props.onReady}/></>}</Suspense>
  <CameraRig key={props.mode} view={props.view} module={props.mode==='module'} reset={props.reset} focus={props.focus} follow={props.follow} positionRef={props.positionRef} reduced={reduced} expanded={!props.cut&&props.explode>0} panelWidth={props.panelWidth}/>
 </Canvas></SceneBoundary>;
}

