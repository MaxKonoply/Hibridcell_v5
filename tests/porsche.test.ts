import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {createServer} from 'vite';

// Use Vite's normal transform to supply import.meta.env for the asset URL in Node.
const vite = await createServer({configFile:false,base:'./',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,ws:false,watch:null}});
const {PORSCHE_LENGTH,preparePorsche,receiverHeight,RECEIVER_ROAD_Y,rollWheels} = await (async () => {
 try {
  return await vite.ssrLoadModule('/src/models/porsche.ts') as typeof import('../src/models/porsche.ts');
 } finally {
  await vite.close();
 }
})();
// Geometry tests need no GPU. Embedded textures are replaced with inert bitmaps.
Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1,close(){}}),ProgressEvent:class {constructor(_type:string,values:object){Object.assign(this,values);}}});

test('Selected Porsche GLB has four independent wheels that roll without orbiting or losing ground contact',async()=>{
 const bytes=await readFile(new URL('../public/car-options/porsche-911-carrera.glb',import.meta.url));
 const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const before=new THREE.Box3().setFromObject(gltf.scene),model=preparePorsche(gltf.scene);
 try{
  assert.equal(model.wheels.length,4);
  const assembly=new THREE.Group();assembly.add(model.body,model.runningGear);assembly.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(assembly),size=bounds.getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.x-PORSCHE_LENGTH)<1e-5);
  assert.ok(size.y>1.2&&size.y<1.5);assert.ok(size.z>1.9&&size.z<2.2);
  assert.ok(Math.abs(bounds.min.y)<.002);
  assert.ok(!model.body.getObjectByName('Plane_0'));
  assert.ok(new THREE.Box3().setFromObject(gltf.scene).equals(before),'cached GLB source was mutated');
  for(const wheel of model.wheels){
   assert.ok(Math.abs(wheel.rotor.position.z)>.6,'wheel pivot must be on its own side');
   assert.ok(wheel.radius>.30&&wheel.radius<.40);
   assert.ok(wheel.axis.z>.95,'axle should be transverse with source steering retained: '+JSON.stringify(wheel.axis.toArray()));
   const tyre=wheel.rotor.children.find(o=>o instanceof THREE.Mesh&&(o.material as THREE.Material).name==='rubber')!;
   const centers:THREE.Vector3[]=[];
   for(const distance of [0,.35,1.1,3.7]){
    rollWheels(model.wheels,distance);assembly.updateMatrixWorld(true);
    const tyreBounds=new THREE.Box3().setFromObject(tyre,true);centers.push(tyreBounds.getCenter(new THREE.Vector3()));
    assert.ok(Math.abs(tyreBounds.min.y)<.012,'rolling tyre must remain at road level: '+JSON.stringify({wheel:wheel.rotor.name,distance,min:tyreBounds.min.y,axis:wheel.axis.toArray(),origin:wheel.rotor.position.toArray()}));
   }
   for(const center of centers)assert.ok(center.distanceTo(centers[0])<.012,'wheel orbits instead of spinning');
  }
  model.body.traverse(o=>{if(o instanceof THREE.Mesh){const p=o.geometry.getAttribute('position');for(let i=0;i<p.count;i++)assert.ok(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)));}});
 }finally{model.dispose();}
});
test('Receiver reference stays exactly one specified gap above the road winding',()=>{
 for(const gap of [100,180,350])assert.ok(Math.abs(receiverHeight(gap)-RECEIVER_ROAD_Y-gap/1000)<1e-12);
});



