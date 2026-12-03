import {useFieldMap} from '../hooks/useFieldMap';
import {useMemo,useState,useId,type PointerEvent} from 'react';
import {MousePointer2} from 'lucide-react';
import {FIELD_THRESHOLDS} from '../models/fieldMap';
import {FIELD_PLOT as plot,fieldPlotX as axisX,fieldPlotZ as axisZ} from '../models/fieldContours';
import {type ElectricalResult,type PhysicalSettings,type Segment} from '../models/physics';
import {format} from './Controls';
export function PowerBudget({value}:{value:ElectricalResult}){
 const parts=[{label:'В батарею',value:value.battery,color:'#8db6a6'},{label:'Инвертор',value:value.inverterLoss,color:'#c6ad80'},{label:'Передатчик',value:value.txCopper,color:'#a38d71'},{label:'Приёмник',value:value.rxCopper,color:'#80999d'},{label:'Выпрямитель',value:value.rectifierLoss,color:'#797e8d'}];
 return <div className="power-budget"><div className="budget-head"><span>Из сети <b>{format(value.grid,2)} кВт</b></span><span>Потери <b>{format(value.loss,2)} кВт</b></span></div><div className="budget-track" role="img" aria-label={'Из сети '+format(value.grid,2)+' кВт; в батарею '+format(value.battery,2)+' кВт; потери '+format(value.loss,2)+' кВт'}>{parts.map(p=><i key={p.label} style={{width:(value.grid?p.value/value.grid*100:0)+'%',background:p.color}}/>)}</div><div className="budget-legend">{parts.map(p=><span key={p.label}><i style={{background:p.color}}/>{p.label}<b>{format(p.value,2)}</b><small>кВт</small></span>)}</div></div>;
}
const fieldColors=['#eef4fb','#c9ddf0','#9dbfde','#6a99c6','#3c6ea6','#1e467b'];
const columns=41,rows=29;
const thresholdLabel=(value:number)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(value);
const limits=FIELD_THRESHOLDS.map((value,i)=>i===0?'< '+thresholdLabel(value):thresholdLabel(FIELD_THRESHOLDS[i-1])+'–'+thresholdLabel(value));
limits.push('≥ '+thresholdLabel(FIELD_THRESHOLDS[FIELD_THRESHOLDS.length-1]));
const movement:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};

export function FieldMap({active,segments,electrical,settings,dx}:{active:boolean;segments:Segment[];electrical:ElectricalResult;settings:PhysicalSettings;dx:number}){
 const id=useId(),[selected,setSelected]=useState(20+14*columns);
 const {i1,i2,phase1,phase2,battery}=electrical;
 const input=useMemo(()=>({segments,electrical:{i1,i2,phase1,phase2,battery},gap:settings.gap,offset:settings.offset,dx}),
  [segments,i1,i2,phase1,phase2,battery,settings.gap,settings.offset,dx]);
 const {result,error}=useFieldMap(input,active);
 const peak=useMemo(()=>result?.points.reduce((max,p)=>Math.max(max,p.b),0),[result]);
 if(!active)return null;
 if(error)return <p className="hint">Не удалось рассчитать карту. Откройте панель «Графики» заново.</p>;
 if(!result)return <p className="hint" role="status">Расчёт карты поля…</p>;
 const {points,paths}=result,probe=points[selected];
 const px=axisX(probe.x),pz=axisZ(probe.z);
 const sample=(event:PointerEvent<SVGSVGElement>)=>{
  const matrix=event.currentTarget.getScreenCTM();
  if(!matrix)return;
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
  const x=(point.x-plot.x)/plot.width,z=(point.y-plot.y)/plot.height;
  if(x>=0&&x<=1&&z>=0&&z<=1)setSelected(Math.round(z*(rows-1))*columns+Math.round(x*(columns-1)));
 };
 return <div className="field-map">
  <div className="field-visual">
  <svg viewBox="0 0 606 420" role="img" tabIndex={0} aria-label="Магнитное поле катушек. Выберите точку касанием, указателем или стрелками." aria-describedby={id+'-probe'} onPointerDown={sample} onPointerMove={event=>{if(event.pointerType==='mouse')sample(event);}} onKeyDown={event=>{
   const step=movement[event.key];
   if(!step)return;
   event.preventDefault();
   setSelected(index=>{
    const x=Math.max(0,Math.min(columns-1,index%columns+step[0]));
    const z=Math.max(0,Math.min(rows-1,Math.floor(index/columns)+step[1]));
    return z*columns+x;
   });
  }}>
   <defs><clipPath id={id+'-area'}><rect x={plot.x} y={plot.y} width={plot.width} height={plot.height} rx="9"/></clipPath></defs>
   <g clipPath={'url(#'+id+'-area)'}>
    <rect x={plot.x} y={plot.y} width={plot.width} height={plot.height} fill={fieldColors[0]}/>
    {paths.bands.map((d,i)=>i>0&&d&&<path key={i} d={d} fill={fieldColors[i]} stroke={fieldColors[i]} strokeWidth=".35"/>)}
    <path d={`M ${axisX(0)} ${plot.y} V ${plot.y+plot.height} M ${plot.x} ${axisZ(0)} H ${plot.x+plot.width}`} fill="none" stroke="#283d55" strokeOpacity=".3" strokeDasharray="4 6"/>
    {paths.lines.map((d,i)=><path key={i} d={d} fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth=".85"/>)}
    <rect x={axisX(-.43)} y={axisZ(-.36)} width={.86*180} height={.72*180} rx="2" fill="none" stroke="#fff" strokeWidth="4"/>
    <rect x={axisX(-.43)} y={axisZ(-.36)} width={.86*180} height={.72*180} rx="2" fill="none" stroke="#182739" strokeWidth="2.5"/>
    <rect x={axisX(result.dx-.43)} y={axisZ(result.offset/1000-.36)} width={.86*180} height={.72*180} rx="2" fill="none" stroke="#fff" strokeWidth="4" strokeDasharray="8 5"/>
    <rect x={axisX(result.dx-.43)} y={axisZ(result.offset/1000-.36)} width={.86*180} height={.72*180} rx="2" fill="none" stroke="#203d68" strokeWidth="2" strokeDasharray="8 5"/>
    <g pointerEvents="none"><path d={`M ${px-10} ${pz} h 20 M ${px} ${pz-10} v 20`} stroke="#fff" strokeWidth="4"/><circle cx={px} cy={pz} r="5" fill="#fff" stroke="#132943" strokeWidth="2"/></g>
   </g>
   <rect x={plot.x} y={plot.y} width={plot.width} height={plot.height} rx="9" fill="none" stroke="#ccd4df"/>
   {[-1.5,0,1.5].map(x=><text key={x} x={axisX(x)} y="399" textAnchor={x===-1.5?'start':x===1.5?'end':'middle'}>{x===0?'0':format(x,1)}{x===1.5?' м':''}</text>)}
   {[-1,0,1].map(z=><text key={z} x="34" y={axisZ(z)+(z===-1?9:z===1?-3:4)} textAnchor="end">{format(z,0)}</text>)}
   <text x="312" y="416" textAnchor="middle">Вдоль дороги · x</text>
   <text x="7" y="14">z, м</text>
  </svg>
  <div className="field-legends">
  <div className="field-header">
   <div><strong>Индукция в зазоре</strong><p className="hint">Срез на высоте {format(result.gap/2,1)} мм над передатчиком</p></div>
   {peak===0&&<span className="field-idle">Ток в катушках отсутствует</span>}
  </div>
  <div className="field-probe-strip">
   <div className="field-measure"><span>Поле в точке</span><strong>{format(probe.b,3)} <small>мТл RMS</small></strong></div>
   <div className="field-measure"><span>Мощность в батарею</span><strong>{format(result.batteryPower,2)} <small>кВт</small></strong></div>
   <div className="field-coordinates"><span>x {format(probe.x,2)} м</span><span>z {format(probe.z,2)} м</span></div>
  </div>

  <div className="field-key"><span><i className="field-transmitter"/>Передатчик</span><span><i className="field-receiver"/>Приёмник</span></div>
  <div className="field-scale" role="img" aria-label={'Фиксированная шкала поля, мТл RMS. Диапазоны: '+limits.join(', ')}>
   <span>Индукция B, мТл RMS</span>
   <div className="field-scale-band" aria-hidden="true">
    {limits.map((label,i)=><i key={label} title={label+' мТл RMS'} style={{background:fieldColors[i]}}/>)}
   </div>
   <div className="field-scale-labels" aria-hidden="true">
    {FIELD_THRESHOLDS.map((value,i)=><span key={value} style={{left:((i+1)/fieldColors.length*100)+'%'}}>{thresholdLabel(value)}</span>)}
   </div>
  </div>
  </div>
  </div>
  <p id={id+'-probe'} className="field-instructions hint"><MousePointer2 size={14} aria-hidden="true"/>Наведите указатель, коснитесь карты или выберите точку стрелками.</p>
 </div>;
}
