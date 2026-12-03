import {useEffect,useId,useRef,useState,type CSSProperties,type ReactNode} from 'react';
function NumericField({value,onChange,min,max,step,label,snap=false}:{value:number|null;onChange:(v:number)=>void;min:number;max:number;step:number;label:string;snap?:boolean}){
 const [draft,setDraft]=useState(value===null?'':String(value)),editing=useRef(false),cancelled=useRef(false);
 useEffect(()=>{if(!editing.current)setDraft(value===null?'':String(value));},[value]);
 const normalise=(n:number)=>Math.min(max,Math.max(min,snap?Number((min+Math.round((n-min)/step)*step).toFixed(6)):n));
 const commit=()=>{
  editing.current=false;
  if(cancelled.current){cancelled.current=false;setDraft(value===null?'':String(value));return;}
  const n=draft.trim()===''?value:Number(draft);
  const next=n!==null&&Number.isFinite(n)?normalise(n):value;
  setDraft(next===null?'':String(next));
  if(next!==null&&next!==value)onChange(next);
 };
 return <input type="number" aria-label={label} placeholder={value===null?'—':undefined} min={min} max={max} step={step} value={draft} onFocus={()=>{editing.current=true;}} onChange={e=>{const text=e.target.value;setDraft(text);const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=min&&n<=max)onChange(normalise(n));}} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.stopPropagation();cancelled.current=true;e.currentTarget.blur();}}}/>;
}
export const format=(v:number,digits=1)=>Number.isFinite(v)?v.toLocaleString('ru-RU',{maximumFractionDigits:digits,minimumFractionDigits:digits}):'—';
export function RangeControl({id,label,value,onChange,min,max,step,valueText}:{
 id?:string;label?:string;value:number;onChange:(v:number)=>void;min:number;max:number;step:number;valueText?:string;
}){
 const fill=max>min?100*(value-min)/(max-min):0;
 return <div className="range-shell" style={{'--fill':fill+'%'} as CSSProperties}>
  <div className="range-track" aria-hidden="true"><i/></div>
  <input id={id} aria-label={label} type="range" disabled={max<=min} min={min} max={max} step={step}
   value={value} aria-valuetext={valueText} onChange={e=>onChange(Number(e.target.value))}/>
 </div>;
}
export function Slider({label,value,onChange,min,max,step=1,unit='',hint}:{label:string;value:number|null;onChange:(v:number)=>void;min:number;max:number;step?:number;unit?:string;hint?:string}){
 const id=useId();
 const digits=(String(step).split('.')[1]??'').length;
 const maxCharacters=Math.max(String(min.toFixed(digits)).length,String(max.toFixed(digits)).length);
 return <div className="control">
  <div className="control-label">
   <label htmlFor={id}>{label}</label>
   <span className="precise-value" style={{'--number-width':Math.max(3,maxCharacters)+'ch'} as CSSProperties}>
    <NumericField label={label+' — точное значение'+(unit?', '+unit:'')} value={value} onChange={onChange} min={min} max={max} step={step} snap/>
    {unit&&<span aria-hidden="true">{unit}</span>}
   </span>
  </div>
  <RangeControl id={id} value={value??min} min={min} max={max} step={step} onChange={onChange}
   valueText={value===null?'Не задано':[format(value,digits),unit].filter(Boolean).join(' ')}/>
  {hint&&<p className="hint">{hint}</p>}
 </div>;
}
export function Toggle({children,checked,onChange}:{children:ReactNode;checked:boolean;onChange:(v:boolean)=>void}){return <button className="toggle-row" onClick={()=>onChange(!checked)} role="switch" aria-checked={checked}><span>{children}</span><span className={'switch '+(checked?'on':'')}><i/></span></button>;}
export function Metric({label,value,unit,accent=false,sub}:{label:string;value:string;unit?:string;accent?:boolean;sub?:string}){return <div className={'metric '+(accent?'accent':'')}><span>{label}</span><div>{value}<small>{unit}</small></div>{sub&&<p>{sub}</p>}</div>;}
export function NumberInput({label,value,onChange,min=0,max=1e7,step=1,unit}:{label:string;value:number;onChange:(v:number)=>void;min?:number;max?:number;step?:number;unit?:string}){
 return <label className="number-control"><span>{label}</span><span className="number-wrap"><NumericField label={[label,unit].filter(Boolean).join(', ')} value={value} onChange={onChange} min={min} max={max} step={step}/>{unit&&<small aria-hidden="true">{unit}</small>}</span></label>;
}

