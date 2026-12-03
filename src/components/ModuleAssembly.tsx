import type {WeatherMode} from '../models/weather';
import {ThermalPath} from './ThermalPath';
import {useState} from 'react';
import {SceneLabel} from './SceneLabel';
import {Line} from '@react-three/drei';
import {Box,Coil,MovingLayer,Outline,Tube} from './SceneParts';
import {components,type ComponentId} from '../data';
import {RoadCover,CassetteRibs,HousingLid} from './ModuleDetail';
import {CableGland,CircuitDetails,Fasteners} from './Hardware';
import {useSurfaceTextures} from './materials';
import type {DiagnosticState,Scenario} from '../models/diagnostics';

export function ModuleAssembly({snowMm,temperature,thermalLoss,weather,coverSelected,setCoverSelected,explode,roadContext,transparent,cut,isolate,selected,setSelected,turns,diag,scenario,reduced}:{snowMm:number;temperature:number;thermalLoss:number;weather:WeatherMode;coverSelected:boolean;setCoverSelected:(selected:boolean)=>void;explode:number;roadContext:boolean;transparent:boolean;cut:boolean;isolate:boolean;selected:ComponentId;setSelected:(id:ComponentId)=>void;turns:number;diag:DiagnosticState;scenario:Scenario;reduced:boolean}){
 const [hover,setHover]=useState<ComponentId|null>(null);
 const surfaces=useSurfaceTextures();
 const lift=cut?0:explode/100;
 const heights={base:0,coil:.075+lift*.22,inner:.125+lift*.45,diagnostic:.18+lift*.70,outer:.235+lift*.98,controller:.04};
 const show=(id:ComponentId)=>!isolate||selected===id;
 const props=(id:ComponentId)=>({height:heights[id],reduced,onClick:(e:any)=>{e.stopPropagation();setCoverSelected(false);setSelected(id);},onPointerOver:(e:any)=>{e.stopPropagation();setHover(id);e.nativeEvent.target.style.cursor='pointer';},onPointerOut:(e:any)=>{setHover(null);e.nativeEvent.target.style.cursor='auto';}});
 const selectedLayer=(id:ComponentId)=>selected===id||hover===id;
 const statusColor=diag.blocked?'#cd886c':diag.status==='warning'?'#c9b276':'#81ad99';
 const comp=components.find(c=>c.id===selected)!;
 return <group position={[0,-.26,0]}>
  {!isolate&&diag.time>0&&['leak','danger'].includes(scenario)&&<group>
   <Line points={[[-.51,heights.outer+.04,-.2],[-.51,heights.outer-.04,-.2],[-.44,heights.diagnostic+.02,-.2],[-.35,heights.diagnostic+.02,-.2]]} color="#a4bdba" lineWidth={2} dashed dashSize={.025} gapSize={.015}/>
   <SceneLabel position={[-.57,heights.diagnostic+.02,-.2]}><div className="scene-callout"><span>{diag.wet>0?'Смачивание '+Math.round(diag.wet*100)+' %':'Повреждение оболочки'}</span><small>{diag.blocked?'Включение запрещено':diag.timer>0?'Выдержка перед запретом':'До срабатывания порога'}</small></div></SceneLabel>
  </group>}
  {roadContext&&!isolate&&<RoadCover snowMm={snowMm} weather={weather} lift={lift} cut={cut} reduced={reduced} selected={coverSelected} onSelect={()=>setCoverSelected(!coverSelected)}/>}
  {show('base')&&<MovingLayer {...props('base')}>
   <Box size={[1.28,.025,cut?.56:1.12]} position={[0,-.025,cut?-.28:0]} color="#414b4b" bumpMap={surfaces.composite} bumpScale={.0008} roughness={.66} selected={selectedLayer('base')} radius={.008}/>
   <Box size={[1.08,.012,cut?.46:.92]} position={[0,-.005,cut?-.23:0]} color="#303b3c" bumpMap={surfaces.composite} bumpScale={.0006} roughness={.64} radius={.005}/>
   <CassetteRibs cut={cut}/>
   <Fasteners positions={[-.57,.57].flatMap(x=>(cut?[-.48]:[-.48,.48]).map(z=>[x,.057,z] as [number,number,number]))} radius={.014}/>
   <Tube points={[[-.54,.064,cut?0:.46],[-.54,.064,-.46],[.54,.064,-.46],[.54,.064,cut?0:.46],...(!cut?[[-.54,.064,.46] as [number,number,number]]:[])]} radius={.008} color="#252c2c" metalness={0} roughness={.86}/>
   {selectedLayer('base')&&<Outline width={1.30} depth={1.14} y={.052} cut={cut}/>}
  </MovingLayer>}
  {weather==='heat'&&selected==='coil'&&<ThermalPath lift={lift} temperature={temperature} loss={thermalLoss} reduced={reduced}/>}
  {show('coil')&&<MovingLayer {...props('coil')}>
   <Box size={[.94,.025,cut?.40:.80]} position={[0,0,cut?-.2:0]} color="#394341" bumpMap={surfaces.polymer} bumpScale={.0004} roughness={.73} selected={selectedLayer('coil')}/>
   <Coil turns={turns} y={.016} cut={cut}/>
   <Tube points={[[.39,.016,-.25],[.53,.016,-.25],[.64,.0,-.25],[.75,-.035,-.25]]}/>
   <Tube points={[[.30,.016,-.29],[.53,.016,-.29],[.64,.0,-.29],[.75,-.035,-.29]]} color="#9b744c"/>
   {selectedLayer('coil')&&<Outline width={.96} depth={.82} y={.022} cut={cut}/>}
  </MovingLayer>}
  {show('inner')&&<MovingLayer {...props('inner')}>
   <Box size={[1.05,.055,cut?.45:.90]} position={[0,0,cut?-.225:0]} color="#788782" bumpMap={surfaces.polymer} bumpScale={.00035} roughness={.52} opacity={transparent?.22:1} selected={selectedLayer('inner')} radius={.008}/>
   {cut&&<Box size={[1.05,.055,.002]} position={[0,0,.001]} color="#9daf9d" radius={0}/>}
   {diag.tripReason==='insulation'&&<Line points={[[.15,.03,cut?0:.45],[.19,.031,.12],[.13,.032,.03],[.19,.033,-.05]]} color="#d18d69" lineWidth={2}/>}
   {selectedLayer('inner')&&<Outline width={1.07} depth={.92} y={.03} cut={cut}/>}
  </MovingLayer>}
  {show('diagnostic')&&<MovingLayer {...props('diagnostic')}>
   <Box size={[1.13,.014,cut?.49:.98]} position={[0,0,cut?-.245:0]} color="#405c50" bumpMap={surfaces.polymer} bumpScale={.00015} roughness={.46} opacity={transparent?.35:1} selected={selectedLayer('diagnostic')}/>
   {[-.012,.012].map((d,i)=><Tube key={i} points={[[-.51+d,.01,cut?0:.43-d],[-.51+d,.01,-.43+d],[.51-d,.01,-.43+d],[.51-d,.01,cut?0:.43-d],...(!cut?[[-.51+d,.01,.43-d] as [number,number,number]]:[])]} radius={.003} color={i?'#b8c8a8':'#779d87'}/>)}
   {Array.from({length:12},(_,i)=>{const x=-.44+i*.08;return <Tube key={i} points={[[x,.009,i%2?-.41:(cut?0:.41)],[x,.009,i%2?(cut?-.03:.30):-.30]]} radius={.0018} color={i%2?'#9cb9a2':'#668d7c'}/>;})}
   {diag.wet>0&&<Box size={[Math.max(.006,.87*diag.wet),.006,cut?.40:.80]} position={[-.435+.435*diag.wet,.018,cut?-.20:0]} color="#6eaaa5" opacity={.64} radius={.001}/>}
   {selectedLayer('diagnostic')&&<Outline width={1.15} depth={1} y={.022} cut={cut}/>}
   <Tube points={[[.52,.01,-.2],[.66,.01,-.2],[.75,-.025,-.2]]} color="#9eb59c" radius={.004}/>
  </MovingLayer>}
  {show('outer')&&<MovingLayer {...props('outer')}>
   <Box size={[1.21,.067,cut?.535:1.07]} position={[0,0,cut?-.2675:0]} color="#a4aaa0" bumpMap={surfaces.composite} bumpScale={.0006} roughness={.57} opacity={transparent?.18:1} selected={selectedLayer('outer')} radius={.014}/>
   <Outline width={1.13} depth={.99} y={.035} color="#576c61" cut={cut}/>
   {cut&&<Box size={[1.21,.067,.003]} position={[0,0,.002]} color="#bec1aa" radius={0}/>}
   <Fasteners positions={[-.55,.55].flatMap(x=>(cut?[-.47]:[-.47,.47]).map(z=>[x,.035,z] as [number,number,number]))} radius={.009}/>
   {['leak','danger'].includes(scenario)&&diag.time>0&&<Line points={[[-.59,.039,-.25],[-.51,.04,-.22],[-.53,.04,-.12],[-.43,.04,-.09]]} color="#c98968" lineWidth={2}/>}
   {scenario==='rain'&&diag.time>0&&[-.4,-.15,.15,.37].map((x,i)=><mesh key={x} position={[x,.045,-.35+i*.1]} scale={[1,.35,1]}><sphereGeometry args={[.035,12,8]}/><meshPhysicalMaterial color="#87aaa5" roughness={.15} clearcoat={1}/></mesh>)}
   {selectedLayer('outer')&&<Outline width={1.23} depth={1.09} y={.04} cut={cut}/>}
  </MovingLayer>}
  {show('controller')&&<MovingLayer {...props('controller')}>
   <group position={[.84,0,-.2]}>
    {!cut&&<HousingLid lift={lift}/>}
    <Box size={[.30,.16,.38]} color="#788487" metalness={.64} roughness={.43} bumpMap={surfaces.polymer} bumpScale={.00025} selected={selectedLayer('controller')} radius={.016}/>
    <Box size={[.268,.006,.348]} position={[0,.082,0]} color="#202a2a" roughness={.9} radius={.01}/>
    <Box size={[.24,.01,.30]} position={[0,.086,0]} color="#254c3d" roughness={.5} radius={.005}/>
    <CircuitDetails/>
    <Box size={[.073,.012,.085]} position={[-.034,.102,-.037]} color="#192b2a" radius={.003}/>
    {[-.025,.025].flatMap(z=>[-.075,.008].map(x=><Box key={x+'/'+z} size={[.018,.004,.004]} position={[x,.104,z-.037]} color="#a2b19b" radius={.001}/>))}
    {[.025,.065].map(z=><Box key={z} size={[.033,.013,.018]} position={[.042,.102,z]} color="#af9b72" radius={.003}/>)}
    <Tube points={[[.038,.096,-.10],[.038,.096,-.04],[.077,.096,-.04],[.077,.096,.09]]} radius={.002} color="#b6a16d"/>
    {[-.11,.11].map(z=><Box key={z} size={[.19,.012,.009]} position={[0,.099,z]} color="#657d6d" radius={.002}/>)}
    <mesh position={[.09,.105,-.10]}><sphereGeometry args={[.013,12,8]}/><meshBasicMaterial color={statusColor}/></mesh>
    <CableGland position={[.153,0,.05]}/>
    <Tube points={[[.15,0,.05],[.23,0,.05],[.23,-.05,.35],[.40,-.05,.35]]} color="#303739" metalness={0} roughness={.78} radius={.009}/>
   </group>
  </MovingLayer>}
  {!coverSelected&&!(weather==='heat'&&selected==='coil')&&<MovingLayer height={heights[selected]} reduced={reduced}>
   <Line points={[[selected==='controller'?.98:.58,.015,-.35],[1.16,.12,-.35]]} color="#bcb99e" lineWidth={1}/>
   <SceneLabel position={[1.17,.12,-.35]}><div className="scene-callout selected-layer-label"><span>{comp.name}</span><small>{cut?'Сечение':'Выбранный элемент'}</small></div></SceneLabel>
  </MovingLayer>}
 </group>;
}

