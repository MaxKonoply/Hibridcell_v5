import {computeFieldMap,type FieldMapInput} from './fieldMap';
self.onmessage=(event:MessageEvent<FieldMapInput>)=>{
 try{self.postMessage({value:computeFieldMap(event.data)});}
 catch(error){self.postMessage({error:String(error)});}
};
