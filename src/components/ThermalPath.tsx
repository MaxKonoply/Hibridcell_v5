import {Line} from '@react-three/drei';
import {SceneLabel} from './SceneLabel';
import {MovingLayer} from './SceneParts';
import {format} from './Controls';

// An anchored electrical-loss readout, not a simulated temperature field or cooling path.
export function ThermalPath({lift,temperature,loss,reduced}:{lift:number;temperature:number;loss:number;reduced:boolean}){
 return <MovingLayer height={.075+lift*.22} reduced={reduced}>
  <Line points={[[.34,.02,.0],[.58,.08,.12],[.72,.08,.12]]} color="#987252" lineWidth={1}/>
  <SceneLabel position={[.74,.08,.12]}><div className="scene-callout thermal-label"><span>Обмотка передатчика</span><strong>{format(temperature,0)} °C</strong><small>Тепловые потери {format(loss*1000,0)} Вт</small></div></SceneLabel>
 </MovingLayer>;
}
