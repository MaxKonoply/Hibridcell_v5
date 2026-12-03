import * as THREE from 'three';
import {useEffect,useMemo} from 'react';

// Linear height data, not colour: fine moulded grain and woven reinforcement.
// Small mipmapped maps avoid procedural shaders and shimmer at distance.
function surfaceTexture(woven:boolean){
 const size=128,data=new Uint8Array(size*size*4);let seed=15483;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const fiber=woven?(Math.floor(x/8)+Math.floor(y/8))%2?Math.sin(x*Math.PI/4):Math.sin(y*Math.PI/4):0;
  const value=Math.round(150+fiber*24+(seed/4294967296-.5)*(woven?15:55));
  const i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
 }
 const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
 t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(5,5);t.generateMipmaps=true;
 t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=4;t.needsUpdate=true;return t;
}
export function useSurfaceTextures(){
 const maps=useMemo(()=>({composite:surfaceTexture(true),polymer:surfaceTexture(false)}),[]);
 useEffect(()=>()=>Object.values(maps).forEach(map=>map.dispose()),[maps]);return maps;
}
// Deterministic, locally generated grain. It carries no external image assets.
export function asphaltTexture(repeatX=1,repeatY=1){
 const size=128,data=new Uint8Array(size*size*4);let seed=67342;
 for(let i=0;i<size*size;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=seed/4294967296;const c=Math.round(220+30*n+(n>.985?4:0));data[i*4]=c;data[i*4+1]=c;data[i*4+2]=c;data[i*4+3]=255;}
 const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(repeatX,repeatY);texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;return texture;
}
