import {useEffect,useMemo,useRef,useState} from 'react';
import {linkFromData,type LinkData,type PhysicalSettings} from '../models/physics';
import initialData from '../models/defaultLink.json';
export function useLink(settings:PhysicalSettings,enabled=true){
 const [result,setResult]=useState<{key:string;data:LinkData;lateral:{offset:number;m:number}[]}>(()=>initialData as unknown as {key:string;data:LinkData;lateral:{offset:number;m:number}[]});
 const [error,setError]=useState(''),worker=useRef<Worker|null>(null),request=useRef(0);
 const key=[settings.turns,settings.gap,settings.offset].join('/');
 useEffect(()=>{if(!enabled)return;const w=new Worker(new URL('../models/geometry.worker.ts',import.meta.url),{type:'module'});worker.current=w;w.onerror=()=>setError('Не удалось рассчитать геометрию. Перезагрузите страницу.');return()=>{w.terminate();worker.current=null;};},[enabled]);
 useEffect(()=>{
  const id=++request.current,w=worker.current;if(!enabled||!w)return;
  setError('');
  if(result.key===key)return;
  w.onmessage=(event:MessageEvent)=>{if(event.data.id!==request.current)return;if(event.data.error)setError(event.data.error);else setResult({key,data:event.data.data,lateral:event.data.lateral});};
  const timer=setTimeout(()=>w.postMessage({id,settings}),80);
  return()=>clearTimeout(timer);
 },[key,enabled]);
 const link=useMemo(()=>linkFromData(result.data),[result.data]);
 return {link,lateral:result.lateral,pending:enabled&&result.key!==key,error};
}
