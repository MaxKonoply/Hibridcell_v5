import {useEffect,useState} from 'react';

export function StartupScreen({system,onFallback}:{system:boolean;onFallback:()=>void}){
 const [slow,setSlow]=useState(false);
 useEffect(()=>{
  if(!system)return;
  const timer=window.setTimeout(()=>setSlow(true),10_000);
  return()=>window.clearTimeout(timer);
 },[system]);

 return <div className="startup-screen">
  <div className="startup-content" role="status">
   <p className="startup-brand">HybridCell</p>
   <div className="startup-indicator" aria-hidden="true"/>
   <p className="startup-label">{slow?'Модель автомобиля ещё загружается':'Подготовка 3D-сцены'}</p>
  </div>
  {system&&slow&&<button className="startup-fallback" onClick={()=>{setSlow(false);onFallback();}}>Открыть с резервной моделью</button>}
 </div>;
}
