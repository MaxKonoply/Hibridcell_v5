import {useEffect} from 'react';

// One selection surface travels within each control group. Measurements only
// run after a selection or a resize, never in the simulation animation loop.
export function InterfaceMotion(){
 useEffect(()=>{
  const selector='.parameter-tabs,.analysis-tabs';
  const groups=new Map<HTMLElement,()=>void>();
  let frame=0;
  const measure=()=>{
   document.querySelectorAll<HTMLElement>(selector).forEach(group=>{
    if(!groups.has(group)){const update=()=>schedule();const resize=new ResizeObserver(update);resize.observe(group);groups.set(group,()=>resize.disconnect());}
    const selected=group.querySelector<HTMLElement>('button.active,button[aria-pressed="true"]');
    if(!selected||!group.offsetWidth)return;
    group.style.setProperty('--selection-x',selected.offsetLeft+'px');
    group.style.setProperty('--selection-y',selected.offsetTop+'px');
    group.style.setProperty('--selection-w',selected.offsetWidth+'px');
    group.style.setProperty('--selection-h',selected.offsetHeight+'px');
    group.classList.add('selection-ready');
   });
   groups.forEach((dispose,group)=>{if(!group.isConnected){dispose();groups.delete(group);}});
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);};
  const observer=new MutationObserver(records=>{if(records.some(r=>r.type==='attributes'?(r.target instanceof HTMLButtonElement&&!!r.target.closest(selector)):Array.from(r.addedNodes).some(n=>n instanceof HTMLElement&&(n.matches(selector)||!!n.querySelector(selector)))))schedule();});
  observer.observe(document.getElementById('root')!,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-pressed','class']});
  schedule();
  return()=>{observer.disconnect();cancelAnimationFrame(frame);groups.forEach(dispose=>dispose());};
 },[]);
 return null;
}
