import {combinedFieldRms,type ElectricalResult,type Segment} from './physics';
import {fieldContours} from './fieldContours';
export interface FieldMapInput {segments:Segment[];electrical:Pick<ElectricalResult,'i1'|'i2'|'phase1'|'phase2'|'battery'>;gap:number;offset:number;dx:number;}
export const FIELD_THRESHOLDS=[.1,.25,.5,1,2];
export function computeFieldMap(input:FieldMapInput){
 const {gap,offset,dx,segments,electrical}=input;
 const hasCurrent=electrical.i1!==0||electrical.i2!==0;
 const receiverShift:[number,number,number]=[dx,gap/1000,offset/1000];
 const height=gap/2000;
 const points=Array.from({length:41*29},(_,i)=>{
  const x=-1.5+(i%41)*3/40,z=-1+Math.floor(i/41)*2/28;
  return {x,z,b:hasCurrent?combinedFieldRms([x,height,z],segments,receiverShift,electrical)*1000:0};
 });
 return {points,paths:fieldContours(points,41,29,FIELD_THRESHOLDS),dx,offset,gap,batteryPower:electrical.battery};
}
export type FieldMapResult=ReturnType<typeof computeFieldMap>;
