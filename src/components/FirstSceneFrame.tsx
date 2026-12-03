import {useLayoutEffect} from 'react';
import {addAfterEffect,useThree} from '@react-three/fiber';

export function FirstSceneFrame({onReady}:{onReady:()=>void}){
 const {gl,invalidate}=useThree();
 useLayoutEffect(()=>{
  const firstFrame=gl.info.render.frame;
  const unsubscribe=addAfterEffect(()=>{
   if(gl.info.render.frame===firstFrame)return;
   unsubscribe();
   onReady();
  });
  invalidate();
  return unsubscribe;
 },[gl,invalidate,onReady]);
 return null;
}
