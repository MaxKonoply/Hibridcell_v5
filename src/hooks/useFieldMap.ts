import {useEffect,useRef,useState} from 'react';
import type {FieldMapInput,FieldMapResult} from '../models/fieldMap';
// At most one job in flight. Intermediate positions are coalesced, not queued.
export function useFieldMap(input:FieldMapInput,active:boolean){
 const latest=useRef(input);latest.current=input;
 const request=useRef<(()=>void)|null>(null);
 const [result,setResult]=useState<FieldMapResult|null>(null),[error,setError]=useState(false);
 useEffect(()=>{
  const worker=new Worker(new URL('../models/field.worker.ts',import.meta.url),{type:'module'});
  let busy=false,failed=false,last:FieldMapInput|null=null;
  request.current=()=>{
   if(busy||failed||last===latest.current)return;
   busy=true;
   last=latest.current;
   worker.postMessage(last);
  };
  worker.onmessage=(event:MessageEvent<{value?:FieldMapResult;error?:string}>)=>{
   busy=false;if(event.data.value)setResult(event.data.value);if(event.data.error){failed=true;setError(true);}
  };
  worker.onerror=()=>{busy=false;failed=true;setError(true);};
  return()=>{request.current=null;worker.terminate();};
 },[]);
 useEffect(()=>{
  if(!active)return;
  const send=()=>request.current?.();
  send();
  const timer=setInterval(send,200);
  return()=>clearInterval(timer);
 },[active]);
 return {result,error};
}
