import {useEffect,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
export function RenderQuality(){
 // Observe performance without changing image resolution mid-journey.
 // Canvas caps pixel density once, consistently for resting and moving views.
 const {gl}=useThree();const stats=useRef({elapsed:0,frames:0,total:0,last:0});
 useEffect(()=>{const timer=setInterval(()=>{const s=stats.current;gl.domElement.dataset.renderFrames=String(s.total);if(performance.now()-s.last>500){gl.domElement.dataset.renderState='idle';gl.domElement.dataset.renderFps='idle';}},1000);return()=>clearInterval(timer);},[gl]);
 useFrame((_,dt)=>{
  const s=stats.current;s.last=performance.now();s.total++;
  if(document.hidden||dt>.25){s.elapsed=0;s.frames=0;return;}
  s.elapsed+=dt;s.frames++;if(s.elapsed<2)return;
  const fps=s.frames/s.elapsed,dpr=gl.getPixelRatio();
  Object.assign(gl.domElement.dataset,{renderState:'active',renderFps:fps.toFixed(1),renderDpr:dpr.toFixed(2),renderCalls:String(gl.info.render.calls),renderTriangles:String(gl.info.render.triangles),renderFrames:String(s.total)});
  s.elapsed=0;s.frames=0;
 });
 return null;
}
