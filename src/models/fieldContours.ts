export type ScalarPoint={x:number;z:number;b:number};
export const FIELD_PLOT={x:42,y:16,width:540,height:360};
export const fieldPlotX=(x:number)=>FIELD_PLOT.x+(x+1.5)*FIELD_PLOT.width/3;
export const fieldPlotZ=(z:number)=>FIELD_PLOT.y+(z+1)*FIELD_PLOT.height/2;
function clip(poly:ScalarPoint[],threshold:number,above:boolean):ScalarPoint[]{
 const out:ScalarPoint[]=[];
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],insideA=above?a.b>=threshold:a.b<=threshold,insideB=above?b.b>=threshold:b.b<=threshold;
  if(insideA)out.push(a);
  if(insideA!==insideB){const t=(threshold-a.b)/(b.b-a.b);out.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,b:threshold});}
 }return out;
}
// Piecewise linear interpolation on a fixed triangular grid; no change of colour scale.
export function fieldContours(points:ScalarPoint[],nx:number,nz:number,thresholds:number[]){
 const bands=Array.from({length:thresholds.length+1},()=>''),lines=thresholds.map(()=>'');
 const xy=(p:ScalarPoint)=>fieldPlotX(p.x).toFixed(2)+','+fieldPlotZ(p.z).toFixed(2);
 const rect=(a:ScalarPoint,b:ScalarPoint)=>{
  const x1=fieldPlotX(a.x).toFixed(2),x2=fieldPlotX(b.x).toFixed(2);
  const y1=fieldPlotZ(a.z).toFixed(2),y2=fieldPlotZ(b.z).toFixed(2);
  return `M${x1},${y1}L${x2},${y1}L${x2},${y2}L${x1},${y2}Z`;
 };
 const bandIndex=points.map(point=>{
  const index=thresholds.findIndex(threshold=>point.b<threshold);
  return index<0?thresholds.length:index;
 });
 if(bandIndex.every(index=>index===bandIndex[0])){
  bands[bandIndex[0]]=rect(points[0],points[points.length-1]);
  return {bands,lines};
 }
 const appendTriangle=(tri:ScalarPoint[],lower:number,upper:number)=>{
  for(let k=lower;k<=upper;k++){
   let polygon=tri;
   if(k>lower)polygon=clip(polygon,thresholds[k-1],true);
   if(k<upper)polygon=clip(polygon,thresholds[k],false);
   if(polygon.length>2)bands[k]+='M'+polygon.map(xy).join('L')+'Z';
  }
  for(let k=lower;k<upper;k++){
   const threshold=thresholds[k],hits:ScalarPoint[]=[];
   for(let edge=0;edge<3;edge++){
    const a=tri[edge],b=tri[(edge+1)%3];
    if((a.b<threshold)===(b.b<threshold))continue;
    const t=(threshold-a.b)/(b.b-a.b);
    hits.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,b:threshold});
   }
   if(hits.length===2)lines[k]+='M'+xy(hits[0])+'L'+xy(hits[1]);
  }
 };
 for(let j=0;j<nz-1;j++){
  const top=j*nx,bottom=top+nx;
  for(let i=0;i<nx-1;i++){
   const a=top+i,b=a+1,c=bottom+i+1,d=c-1;
   const ba=bandIndex[a],bb=bandIndex[b],bc=bandIndex[c],bd=bandIndex[d];
   if(ba===bb&&ba===bc&&ba===bd){
    const start=i;
    while(i<nx-2&&bandIndex[top+i+2]===ba&&bandIndex[bottom+i+2]===ba)i++;
    bands[ba]+=rect(points[top+start],points[bottom+i+1]);
    continue;
   }
   appendTriangle([points[a],points[b],points[c]],Math.min(ba,bb,bc),Math.max(ba,bb,bc));
   appendTriangle([points[a],points[c],points[d]],Math.min(ba,bc,bd),Math.max(ba,bc,bd));
  }
 }
 return {bands,lines};
}

