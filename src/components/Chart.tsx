import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {format} from './Controls';
export interface ChartSeries {name:string;color:string;data:{x:number;y:number}[];dashed?:boolean;}
export function Chart({series,xLabel,yLabel,threshold,thresholdLabel,marker,height=220,compact=false,showNavigationHint=true,empty='Запустите проезд, чтобы построить график.',plotNote}:{series:ChartSeries[];xLabel:string;yLabel:string;threshold?:number;thresholdLabel?:string;marker?:{x:number;label:string};height?:number;compact?:boolean;showNavigationHint?:boolean;empty?:string;plotNote?:ReactNode}) {
 const ref=useRef<HTMLDivElement>(null),[width,setWidth]=useState(560),[hover,setHover]=useState<number|null>(null),[table,setTable]=useState(false);
 useEffect(()=>{if(!ref.current)return;const ob=new ResizeObserver(entries=>setWidth(Math.max(210,Math.round(entries[0].contentRect.width))));ob.observe(ref.current);return()=>ob.disconnect();},[]);
 const valid=useMemo(()=>series.map(s=>({...s,data:s.data.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))})).filter(s=>s.data.length),[series]);
 const data=valid.flatMap(s=>s.data);
 const minX=data.length?Math.min(...data.map(p=>p.x)):0,maxX=data.length?Math.max(...data.map(p=>p.x),minX+.001):1;
 const minY=Math.min(0,...data.map(p=>p.y),threshold??0),maxY=Math.max(...data.map(p=>p.y),threshold??0,1)*1.07;
 const left=width<300?46:57,right=14,top=25,bottom=28;
 const x=(v:number)=>left+(v-minX)/(maxX-minX)*(width-left-right),y=(v:number)=>height-bottom-(v-minY)/(maxY-minY)*(height-top-bottom);
 const tick=(v:number)=>format(v,Math.abs(v)<10&&v!==0?1:0),hx=hover===null?null:minX+hover*(maxX-minX);
 const xDigits=Math.max(0,Math.min(4,Math.ceil(-Math.log10((maxX-minX)/2))));
 const xTick=(value:number)=>format(value,xDigits);
 const labelWithValue=(value:number)=>xLabel+' · '+xTick(value);
 const nearest=(s:ChartSeries,v:number)=>s.data.reduce((a,b)=>Math.abs(b.x-v)<Math.abs(a.x-v)?b:a);
 return <div className="chart" ref={ref}>{!compact&&<div className="chart-legend">{series.map(s=><span key={s.name}><i style={{borderColor:s.color,borderTopStyle:s.dashed?'dashed':'solid'}}/>{s.name}</span>)}</div>}{!valid.some(s=>s.data.length>1)?<div className="chart-empty" style={{height}}>{empty}</div>:<><svg viewBox={'0 0 '+width+' '+height} role="img" tabIndex={0} aria-label={yLabel+' в зависимости от '+xLabel} aria-description="Выбор точки стрелками влево и вправо." onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();setHover(v=>Math.max(0,Math.min(1,(v??0)+(e.key==='ArrowRight'?.05:-.05))));}if(e.key==='Escape'&&hover!==null){e.stopPropagation();setHover(null);}}} onBlur={()=>setHover(null)} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setHover(Math.max(0,Math.min(1,((e.clientX-r.left)/r.width*width-left)/(width-left-right))));}} onPointerLeave={()=>setHover(null)}>
 {[0,.25,.5,.75,1].map(t=>{const v=minY+(maxY-minY)*t;return <g key={t}><line x1={left} x2={width-right} y1={y(v)} y2={y(v)} className="chart-grid"/><text x={left-10} y={y(v)+4} textAnchor="end">{tick(v)}</text></g>;})}
 {[0,.5,1].map(t=><text key={t} x={x(minX+(maxX-minX)*t)} y={height-10} textAnchor={t===0?'start':t===1?'end':'middle'}>{xTick(minX+(maxX-minX)*t)}</text>)}
 <text x={left} y={13}>{yLabel}</text>
 {threshold!==undefined&&<line x1={left} x2={width-right} y1={y(threshold)} y2={y(threshold)} stroke="var(--chart-threshold)" strokeDasharray="6 4"/>}
 {marker&&marker.x>=minX&&marker.x<=maxX&&<line x1={x(marker.x)} x2={x(marker.x)} y1={top} y2={height-bottom} stroke="var(--muted)" strokeOpacity=".65" strokeDasharray="3 4"/>}
 {valid.map(s=><path key={s.name} d={s.data.map((p,j)=>(j?'L':'M')+x(p.x)+','+y(p.y)).join(' ')} fill="none" stroke={s.color} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={s.dashed?'6 5':undefined}/>)}
 {hx!==null&&<g><line x1={x(hx)} x2={x(hx)} y1={top} y2={height-bottom} stroke="#899894"/>{valid.map(s=>{const p=nearest(s,hx);return <circle key={s.name} cx={x(p.x)} cy={y(p.y)} r="4" fill={s.color}/>;})}</g>}
 </svg><span className="chart-axis-caption">{xLabel}</span>{(hx!==null||!compact&&(showNavigationHint||marker||thresholdLabel))&&<div className="chart-readout">{hx!==null?labelWithValue(hx)+' — '+valid.map(s=>s.name+': '+format(nearest(s,hx).y,2)).join('; '):marker?marker.label+' · '+format(marker.x,1)+' ('+xLabel.toLowerCase()+')':showNavigationHint?'Точки доступны указателем и клавишами ← →':null}{threshold!==undefined&&thresholdLabel&&<span className="chart-threshold">{thresholdLabel}: {format(threshold,1)}</span>}</div>}
 {plotNote}
 <details className="chart-data" onToggle={e=>setTable(e.currentTarget.open)}><summary>Численные данные</summary>{table&&<div className="comparison-table-wrap"><table><thead><tr><th>{xLabel}</th><th>Ряд</th><th>{yLabel}</th></tr></thead><tbody>{valid.flatMap(s=>s.data.map((p,i)=><tr key={s.name+i}><td>{format(p.x,3)}</td><td>{s.name}</td><td>{format(p.y,3)}</td></tr>))}</tbody></table></div>}</details></>}</div>;
}
