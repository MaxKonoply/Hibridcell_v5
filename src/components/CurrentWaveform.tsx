import {useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {format} from './Controls';
import {Chart} from './Chart';
import type {ElectricalResult} from '../models/physics';
export function CurrentWaveform({electrical,frequency}:{electrical:ElectricalResult;frequency:number}) {
 const [open,setOpen]=useState(false);
 const period=1000/frequency;
 const wave=(current:number,phase:number)=>Array.from({length:121},(_,i)=>({x:i/60*period,y:Math.SQRT2*current*Math.cos(i/60*2*Math.PI+phase)}));
 return <details className="formula-details" onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary>Осциллограмма<ChevronDown size={14} aria-hidden="true"/></summary>
  {open&&<><p className="hint">{format(frequency,frequency%1===0?0:1)} кГц, 2 периода</p>
  <Chart series={[{name:'Передатчик',color:'var(--chart-alt)',data:wave(electrical.i1,electrical.phase1)},{name:'Приёмник',color:'var(--chart-main)',data:wave(electrical.i2,electrical.phase2)}]} xLabel="Время, мкс" yLabel="Мгновенный ток, А" height={160}/></>}
 </details>;
}
