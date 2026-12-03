import {useEffect,useRef,type ReactNode} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {useFrame,useThree} from '@react-three/fiber';
import * as THREE from 'three';
import type {Vec3} from '../models/physics';

// Labels have their own DOM host. Deferred root cleanup avoids nested React
// renderer unmount races when switching between the road and assembly scenes.
export function SceneLabel({position,children,center=false}:{position:Vec3;children:ReactNode;center?:boolean}){
 const group=useRef<THREE.Group>(null),host=useRef<HTMLDivElement|null>(null),root=useRef<Root|null>(null);
 const {gl,camera,size,invalidate}=useThree(),point=useRef(new THREE.Vector3()),dimensions=useRef({width:0,height:0});
 const railBounds=useRef<{left:number;top:number;right:number;bottom:number}|null>(null);
 useEffect(()=>{
  const rail=document.querySelector('.tool-rail');if(!rail)return;
  // Cache overlay bounds on layout changes, never read DOM layout per 3D frame.
  const measure=()=>{const r=rail.getBoundingClientRect(),c=gl.domElement.getBoundingClientRect();railBounds.current={left:r.left-c.left,top:r.top-c.top,right:r.right-c.left,bottom:r.bottom-c.top};invalidate();};
  const observer=new ResizeObserver(measure);observer.observe(rail);observer.observe(gl.domElement);measure();
  return()=>observer.disconnect();
 },[gl,invalidate,size.width,size.height]);
 useEffect(()=>{
  const parent=gl.domElement.parentElement;if(!parent)return;
  const el=document.createElement('div');el.className='scene-label-host';
  Object.assign(el.style,{position:'absolute',top:'0',left:'0',pointerEvents:'none',visibility:'hidden'});
  parent.appendChild(el);host.current=el;const renderer=createRoot(el);root.current=renderer;
  const observer=new ResizeObserver(entries=>{const {width,height}=entries[0].contentRect;dimensions.current={width,height};invalidate();});observer.observe(el);
  return()=>{observer.disconnect();host.current=null;root.current=null;el.remove();queueMicrotask(()=>renderer.unmount());};
 },[gl]);
 useEffect(()=>{root.current?.render(children);},[children]);
 useFrame(()=>{
  if(!group.current||!host.current)return;
  const el=host.current;group.current.getWorldPosition(point.current);point.current.project(camera);
  if(point.current.z>1||point.current.z< -1){el.style.visibility='hidden';return;}
  const {width,height}=dimensions.current;
  let x=(point.current.x*.5+.5)*size.width,y=(-point.current.y*.5+.5)*size.height;
  if(center){x-=width/2;y-=height/2;}
  x=Math.max(6,Math.min(size.width-width-6,x));y=Math.max(6,Math.min(size.height-height-24,y));
  const rail=railBounds.current;
  if(rail&&x+width>rail.left-10&&x<rail.right&&y+height>rail.top&&y<rail.bottom)x=Math.max(6,rail.left-width-10);
  el.style.visibility='visible';el.style.transform=`translate3d(${x}px,${y}px,0)`;
 });
 return <group ref={group} position={position}/>;
}
