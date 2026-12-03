import * as THREE from 'three';
function interpolate(x:number,values:number[][]){
 let i=0;while(i<values.length-2&&x>values[i+1][0])i++;
 const a=values[i],b=values[i+1],dx=b[0]-a[0],t=THREE.MathUtils.clamp((x-a[0])/dx,0,1);
 // Monotone cubic Hermite sections avoid pinches and flat spots at stations.
 return a.slice(1).map((v,k)=>{
  const col=k+1,d=(b[col]-v)/dx;
  const before=i?(v-values[i-1][col])/(a[0]-values[i-1][0]):d;
  const after=i<values.length-2?(values[i+2][col]-b[col])/(values[i+2][0]-b[0]):d;
  const slope=(p:number,q:number)=>p*q<=0?0:2*p*q/(p+q);
  return (2*t**3-3*t*t+1)*v+(t**3-2*t*t+t)*dx*slope(before,d)+(-2*t**3+3*t*t)*b[col]+(t**3-t*t)*dx*slope(d,after);
 });
}
const bodyStations=[[-2.43,.62,.65],[-2.2,.79,.76],[-1.47,.975,.84],[-.7,.95,.80],[.55,.95,.80],[1.47,.96,.83],[2.08,.86,.73],[2.43,.66,.57]];
const cabinStations=[[-1.48,.84,.78],[-1.1,1.08,.70],[-.68,1.35,.615],[-.2,1.40,.605],[.36,1.37,.61],[.73,1.17,.68],[1.18,.84,.79]];
export const bodyAt=(x:number)=>interpolate(x,bodyStations);
export const cabinAt=(x:number)=>interpolate(x,cabinStations);
