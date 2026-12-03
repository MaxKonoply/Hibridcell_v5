import type {PhysicalSettings} from './physics';
const bounds:Record<keyof PhysicalSettings,[number,number]>={speed:[10,100],gap:[100,350],offset:[-400,400],targetPower:[.5,40],frequency:[79,90],turns:[6,10],ambient:[-20,80],activationDelayMs:[0,200]};
export function validatePhysics(value:unknown):PhysicalSettings{
 if(!value||typeof value!=='object')throw new Error('В файле нет параметров передачи.');
 const input=value as Record<string,unknown>,result:Record<string,number>={};
 for(const [key,[min,max]] of Object.entries(bounds)){
  const v=key==='activationDelayMs'&&input[key]===undefined?0:input[key];
  if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw new Error('Недопустимый параметр: '+key);
  if(key==='turns'&&!Number.isInteger(v))throw new Error('Число витков должно быть целым.');
  result[key]=v;
 }
 return result as unknown as PhysicalSettings;
}
export function parseScenario(text:string){
 if(text.length>2_000_000)throw new Error('Файл слишком большой. Максимум 2 МБ.');
 let input:any;try{input=JSON.parse(text);}catch{throw new Error('Файл не содержит корректный JSON.');}
 if(input?.product!=='HybridCell'||![2,3].includes(input.schemaVersion))throw new Error('Нужен экспорт HybridCell версии 2 или 3.');
 const settings=validatePhysics(input.physics);
 let blocked=-1;
 if(input.schemaVersion===3)blocked=input.inhibitedModule;
 else if(input.diagnostics?.state?.blocked===true)blocked=input.diagnostics.targetModule-1;
 if(!Number.isInteger(blocked)||blocked< -1||blocked>7)throw new Error('Некорректный номер отключённой секции.');
 return {settings,blocked};
}
