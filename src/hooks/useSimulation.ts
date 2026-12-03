import {useEffect,useRef,useState} from 'react';
import {electricalAt,ROUTE,type PhysicalSettings,type makeLink} from '../models/physics';
export interface Sample {time:number;power:number;energy:number;grid:number;}
export function useSimulation(settings:PhysicalSettings,blocked:number,link:ReturnType<typeof makeLink>,pending=false) {
 const [running,setRunning]=useState(false),[position,setPosition]=useState(-ROUTE/2);
 const [snapshot,setSnapshot]=useState({start:-ROUTE/2,time:0,energy:0,gridEnergy:0,history:[] as Sample[]});
 const state=useRef({start:-ROUTE/2,position:-ROUTE/2,time:0,energy:0,gridEnergy:0,history:[] as Sample[],lastSample:-1});
 const latest=useRef({settings,blocked,link});latest.current={settings,blocked,link};
 useEffect(()=>{if(pending)setRunning(false);},[pending]);
 useEffect(()=>{
  if(!running)return;let frame=0,last=0,lastUi=0;
  const tick=(now:number)=>{
   if(!last)last=now;const realDt=Math.min((now-last)/1000,.1);last=now;
   if(!document.hidden){let remaining=realDt*.15;const st=state.current;const {settings:s,blocked:b,link:l}=latest.current;
    while(remaining>1e-8&&st.position<ROUTE/2){const dt=Math.min(.004,remaining);remaining-=dt;
     const actual=Math.min(dt,(ROUTE/2-st.position)/(s.speed/3.6));
     const p=electricalAt(st.position+s.speed/3.6*actual/2,s,l,b);st.position+=s.speed/3.6*actual;st.time+=actual;st.energy+=p.battery*actual/3.6;st.gridEnergy+=p.grid*actual/3.6;
     if(st.time-st.lastSample>=.035){st.history.push({time:st.time,power:p.battery,grid:p.grid,energy:st.energy});st.lastSample=st.time;}
    }
    if(st.position>=ROUTE/2&&st.history.at(-1)?.time!==st.time){const final=electricalAt(st.position,s,l,b);st.history.push({time:st.time,power:final.battery,grid:final.grid,energy:st.energy});}
    if(now-lastUi>50||st.position>=ROUTE/2){lastUi=now;setPosition(st.position);setSnapshot({start:st.start,time:st.time,energy:st.energy,gridEnergy:st.gridEnergy,history:[...st.history]});}
    if(st.position>=ROUTE/2){setRunning(false);return;}
   }frame=requestAnimationFrame(tick);
  };frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[running]);
 const seek=(x:number)=>{setRunning(false);state.current={start:x,position:x,time:0,energy:0,gridEnergy:0,history:[],lastSample:-1};setPosition(x);setSnapshot({start:x,time:0,energy:0,gridEnergy:0,history:[]});};
 const reset=()=>seek(-ROUTE/2);
 const toggle=()=>{if(pending)return;if(state.current.position>=ROUTE/2)reset();setRunning(v=>!v);};
 return {running,toggle,reset,seek,pause:()=>setRunning(false),position,positionRef:state,...snapshot,link,electrical:electricalAt(position,settings,link,blocked)};
}
