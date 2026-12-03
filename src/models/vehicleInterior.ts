import type {Vec3} from './physics';
export interface SeatPart {row:'front'|'rear';size:Vec3;position:Vec3;tilt:number;radius:number;inset?:boolean;}
// Explicit interior dimensions, independent of the adjustable receiver gap.
// Rear backrests and head restraints sit below the falling rear glazing.
export const SEAT_PARTS:SeatPart[]=[];
for(const row of ['front','rear'] as const)for(const side of [-1,1]){
 const rear=row==='rear',x=rear?-.59:.31,y=.49,z=side*.36;
 const add=(size:Vec3,p:Vec3,tilt=0,radius=.025,inset=false)=>SEAT_PARTS.push({row,size,position:[x+p[0],y+p[1],z+p[2]],tilt,radius,inset});
 add([.45,.10,.42],[0,.07,0],0,.035);
 add([.34,.013,.27],[.025,.126,0],0,.005,true);
 add([.095,rear?.34:.43,.40],[-.15,rear?.25:.295,0],.16,.03);
 add([.018,rear?.24:.32,.25],[-.087,rear?.25:.295,0],.16,.007,true);
 add([.023,.09,.012],[-.19,rear?.46:.55,-.065],0,.004);
 add([.023,.09,.012],[-.19,rear?.46:.55,.065],0,.004);
 add([.10,.11,.23],[-.20,rear?.51:.60,0],.08,.025);
}
