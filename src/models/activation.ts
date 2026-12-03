export type ActivationState='outside'|'blocked'|'checking'|'ready';
export function activation(position:number,center:number,speed:number,delayMs=0,blocked=false){
 const dx=position-center,inside=Math.abs(dx)<=.62;
 const elapsed=inside?(dx+.62)/(speed/3.6):0;
 const state:ActivationState=!inside?'outside':blocked?'blocked':elapsed<delayMs/1000?'checking':'ready';
 return {state,elapsed,remainingMs:state==='checking'?Math.max(0,delayMs-elapsed*1000):0};
}
