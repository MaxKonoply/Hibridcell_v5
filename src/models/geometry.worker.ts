import {makeLinkData,mutualInductance,type PhysicalSettings} from './physics';
self.onmessage=(event:MessageEvent<{id:number;settings:PhysicalSettings}>)=>{
 const {id,settings}=event.data;
 try{
  const data=makeLinkData(settings);
  const lateral=Array.from({length:21},(_,i)=>({offset:i*20,m:mutualInductance(data.segments,[0,settings.gap/1000,i*.02])}));
  self.postMessage({id,data,lateral});
 }catch(error){self.postMessage({id,error:String(error)});}
};
