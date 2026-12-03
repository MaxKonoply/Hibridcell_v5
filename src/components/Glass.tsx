import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Pin,PinOff,X} from 'lucide-react';

export function GlassPanel({open,title,onClose,children,wide=false,id,placement='rail'}:{open:boolean;title:string;onClose:()=>void;children:ReactNode;wide?:boolean;id:string;placement?:'rail'|'edge'}){
 const ref=useRef<HTMLElement>(null);
 const [pinned,setPinned]=useState(true);
 const [retained,setRetained]=useState(open);
 useEffect(()=>{if(open){setRetained(true);return;}const timer=setTimeout(()=>setRetained(false),200);return()=>clearTimeout(timer);},[open]);
 useLayoutEffect(()=>{
  if(!open||!ref.current||wide||placement==='edge')return;
  const node=ref.current;
  const place=()=>{
   const y=document.querySelector('.tool-rail button.selected')?.getBoundingClientRect().top??122;
   node.style.top=innerWidth<=650?'113px':Math.max(120,Math.min(y-14,innerHeight-node.offsetHeight-112))+'px';
  };
  place();
  const observer=new ResizeObserver(place);
  observer.observe(node);
  window.addEventListener('resize',place);
  return()=>{observer.disconnect();window.removeEventListener('resize',place);};
 },[open,title,wide,placement]);
 const close=useRef(onClose);
 close.current=onClose;
 const returnFocus=useRef<HTMLElement|null>(null);
 const dismiss=()=>{
  close.current();
  const trigger=returnFocus.current??document.querySelector<HTMLElement>('.tool-rail button.selected');
  requestAnimationFrame(()=>{if(trigger?.isConnected)trigger.focus({preventScroll:true});});
 };
 useEffect(()=>{
  if(!open)return;
  returnFocus.current=document.activeElement instanceof HTMLElement&&document.activeElement!==document.body?document.activeElement:null;
  ref.current?.focus({preventScroll:true});
 },[open]);
 useEffect(()=>{
  if(!open)return;
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!document.querySelector('dialog[open]')){event.stopPropagation();dismiss();}};
  const outside=(event:PointerEvent)=>{
   const target=event.target as Element;
   if(!pinned&&!ref.current?.contains(target)&&!target.closest('.tool-rail,.transport,.project-menu,dialog'))close.current();
  };
  document.addEventListener('keydown',key);
  document.addEventListener('pointerdown',outside);
  return()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside);};
 },[open,pinned]);
 return <section ref={ref} id={id} tabIndex={-1} aria-label={title} aria-hidden={!open} inert={!open} data-pinned={pinned} className={'glass floating-panel '+(open?'is-open ':'')+(wide?'wide ':'')+(placement==='edge'?'edge-panel':'')}><div className="floating-title"><h2>{title}</h2><div className="panel-actions"><button className="icon-button pin-button" aria-label="Закрепить панель" aria-pressed={pinned} title={pinned?'Панель закреплена — нажатия вне окна её не закроют':'Закрепить панель для работы со сценой'} onClick={()=>setPinned(v=>!v)}>{pinned?<Pin size={17}/>:<PinOff size={17}/>}</button><button className="icon-button" aria-label={'Закрыть: '+title} onClick={dismiss}><X size={19}/></button></div></div><div className="floating-content" onScroll={e=>{ref.current?.toggleAttribute('data-scrolled',e.currentTarget.scrollTop>8);}}>{open||retained?children:null}</div></section>;
}

// A smooth lens-normal map bends the live backdrop at the surface perimeter.
// No decorative gradients, duplicated canvas, or sampled screenshots are used.
export function GlassOptics(){
 const image=useRef<SVGFEImageElement>(null);
 useEffect(()=>{const n=128,c=document.createElement('canvas');c.width=c.height=n;const ctx=c.getContext('2d');if(!ctx)return;const p=ctx.createImageData(n,n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const dx=(x-63.5)/63.5,dy=(y-63.5)/63.5;const edge=Math.pow(Math.max(Math.abs(dx),Math.abs(dy)),12);const i=(y*n+x)*4;p.data[i]=128+dx*edge*100;p.data[i+1]=128+dy*edge*100;p.data[i+2]=128;p.data[i+3]=255;}ctx.putImageData(p,0,0);image.current?.setAttribute('href',c.toDataURL());},[]);
 return <svg className="glass-optics" aria-hidden="true"><defs><filter id="glass-lens" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB"><feImage ref={image} x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="lens"/><feDisplacementMap in="SourceGraphic" in2="lens" scale="10" xChannelSelector="R" yChannelSelector="G"/></filter></defs></svg>;
}
