import * as THREE from 'three';
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PORSCHE_URL=`${import.meta.env.BASE_URL}car-options/porsche-911-carrera.glb`;
export const PORSCHE_LENGTH=4.52;
export const RECEIVER_ROAD_Y=-.042;
export const receiverHeight=(gap:number)=>RECEIVER_ROAD_Y+gap/1000;
export interface RollingWheel {rotor:THREE.Group;axis:THREE.Vector3;radius:number;}
export interface PreparedPorsche {body:THREE.Group;runningGear:THREE.Group;wheels:RollingWheel[];dispose:()=>void;}
// Author's baked shadow/logo plane and three detached editing remnants are not vehicle geometry.
const excluded=new Set(['Plane_0','Plane002_0','Plane003_0','Plane004_0']);

function smoothGeometry(source:THREE.BufferGeometry){
 const geometry=source.clone();
 // GLB uses normalized, interleaved, quantized attributes. Unpack before welding.
 for(const [name,attribute] of Object.entries(geometry.attributes)){
  const values=new Float32Array(attribute.count*attribute.itemSize);
  for(let i=0;i<attribute.count;i++)for(let j=0;j<attribute.itemSize;j++)values[i*attribute.itemSize+j]=attribute.getComponent(i,j);
  geometry.setAttribute(name,new THREE.BufferAttribute(values,attribute.itemSize));
 }
 geometry.deleteAttribute('normal');geometry.deleteAttribute('tangent');
 const result=mergeVertices(geometry,.0001);geometry.dispose();result.computeVertexNormals();return result;
}
function sideGeometry(geometry:THREE.BufferGeometry,side:number){
 const p=geometry.getAttribute('position'),index=geometry.index,triangles:number[]=[];
 const count=index?.count??p.count;
 for(let i=0;i<count;i+=3){const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;if(side*(p.getZ(a)+p.getZ(b)+p.getZ(c))>0)triangles.push(a,b,c);}
 const indexed=geometry.clone();indexed.setIndex(triangles);
 // Compact vertices too: unused opposite-wheel positions would corrupt bounds/pivots.
 const expanded=indexed.toNonIndexed(),result=mergeVertices(expanded,.0001);
 indexed.dispose();expanded.dispose();result.computeBoundingBox();return result;
}
// Recover the authored axle before aligning the steered source wheels with the
// straight road. Rotating around world Z without this step would cause wobble.
function tyreAxis(geometry:THREE.BufferGeometry){
 const p=geometry.getAttribute('position'),used=new Set(Array.from(geometry.index!.array)),mean=new THREE.Vector3();
 for(const i of used)mean.add(new THREE.Vector3().fromBufferAttribute(p,i));mean.divideScalar(used.size);
 const covariance=Array.from({length:3},()=>[0,0,0]),basis=[[1,0,0],[0,1,0],[0,0,1]];
 for(const i of used){const v=new THREE.Vector3().fromBufferAttribute(p,i).sub(mean).toArray();for(let a=0;a<3;a++)for(let b=0;b<3;b++)covariance[a][b]+=v[a]*v[b];}
 for(let step=0;step<24;step++){
  let a=0,b=1;for(const [i,j] of [[0,2],[1,2]])if(Math.abs(covariance[i][j])>Math.abs(covariance[a][b])){a=i;b=j;}
  if(Math.abs(covariance[a][b])<1e-10)break;
  const angle=.5*Math.atan2(2*covariance[a][b],covariance[b][b]-covariance[a][a]),c=Math.cos(angle),s=Math.sin(angle);
  const aa=covariance[a][a],bb=covariance[b][b],ab=covariance[a][b];
  for(let k=0;k<3;k++)if(k!==a&&k!==b){const ka=covariance[k][a],kb=covariance[k][b];covariance[k][a]=covariance[a][k]=c*ka-s*kb;covariance[k][b]=covariance[b][k]=s*ka+c*kb;}
  covariance[a][a]=c*c*aa-2*s*c*ab+s*s*bb;covariance[b][b]=s*s*aa+2*s*c*ab+c*c*bb;covariance[a][b]=covariance[b][a]=0;
  for(let k=0;k<3;k++){const ka=basis[k][a],kb=basis[k][b];basis[k][a]=c*ka-s*kb;basis[k][b]=s*ka+c*kb;}
 }
 const i=covariance[0][0]<covariance[1][1]?(covariance[0][0]<covariance[2][2]?0:2):(covariance[1][1]<covariance[2][2]?1:2);
 const axis=new THREE.Vector3(basis[0][i],basis[1][i],basis[2][i]).normalize();if(axis.z<0)axis.negate();return axis;
}
export function preparePorsche(source:THREE.Group):PreparedPorsche{
 const root=source.clone(true);root.rotation.y=Math.PI/2;root.updateMatrixWorld(true);
 const bounds=new THREE.Box3();root.traverse(o=>{if(o instanceof THREE.Mesh&&!excluded.has(o.name))bounds.union(new THREE.Box3().setFromObject(o));});
 const scale=PORSCHE_LENGTH/bounds.getSize(new THREE.Vector3()).x,center=bounds.getCenter(new THREE.Vector3());
 const normalize=new THREE.Matrix4().makeScale(scale,scale,scale).multiply(new THREE.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
 const body=new THREE.Group(),runningGear=new THREE.Group(),wheels:RollingWheel[]=[],geometries=new Set<THREE.BufferGeometry>(),materials=new Map<THREE.Material,THREE.Material>();
 body.name='Porsche 911 Carrera 4S';runningGear.name='Running gear';
 const materialFor=(original:THREE.Material)=>{
  let material=materials.get(original);if(material)return material;
  material=original instanceof THREE.MeshStandardMaterial&&original.name==='paint'
   ? new THREE.MeshPhysicalMaterial({
    name:original.name,color:'#6f8592',roughness:.29,metalness:.55,
    clearcoat:.6,clearcoatRoughness:.23,envMapIntensity:.85,
   })
   : original.clone();
  if(material instanceof THREE.MeshStandardMaterial){
   if(material.name==='rubber'){material.metalnessMap=null;material.metalness=.04;material.roughness=.76;}
   if(material.name==='window'){material.roughness=.28;material.metalness=.38;material.envMapIntensity=.8;}
   if(material.name==='coat'){material.opacity=.08;material.roughness=.25;material.metalness=0;material.depthWrite=false;}
  }
  materials.set(original,material);return material;
 };
 const wheelParts=new Map<string,{mesh:THREE.Mesh;caliper:boolean}[]>();
 root.traverse(o=>{
  if(!(o instanceof THREE.Mesh)||excluded.has(o.name))return;
  const geometry=smoothGeometry(o.geometry);geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(normalize,o.matrixWorld));
  const material=Array.isArray(o.material)?o.material.map(materialFor):materialFor(o.material);
  const axle=o.name.startsWith('Cylinder000_')?'rear':o.name.startsWith('Cylinder001_')?'front':null;
  if(axle){
   for(const side of [-1,1]){
    const part=sideGeometry(geometry,side);geometries.add(part);
    const mesh=new THREE.Mesh(part,material);mesh.name=o.name+'_'+side;mesh.castShadow=true;mesh.receiveShadow=true;
    const key=axle+side,parts=wheelParts.get(key)??[];parts.push({mesh,caliper:o.name.endsWith('_3')});wheelParts.set(key,parts);
   }
   geometry.dispose();
  }else{
   geometries.add(geometry);const mesh=new THREE.Mesh(geometry,material);mesh.name=o.name;mesh.castShadow=!(material instanceof THREE.Material&&material.transparent);mesh.receiveShadow=true;body.add(mesh);
  }
 });
 for(const [name,parts] of wheelParts){
  const tyre=parts.find(p=>(p.mesh.material as THREE.Material).name==='rubber')!.mesh;
  const box=tyre.geometry.boundingBox!,origin=box.getCenter(new THREE.Vector3()),radius=(box.max.y-box.min.y)/2;
  const rotor=new THREE.Group();rotor.name=name;rotor.position.copy(origin);
  const authoredAxis=tyreAxis(tyre.geometry),axis=new THREE.Vector3(0,0,1);
  const align=new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(authoredAxis,axis));
  for(const {mesh,caliper} of parts){
   mesh.geometry.translate(-origin.x,-origin.y,-origin.z).applyMatrix4(align);
   if(caliper){mesh.position.copy(origin);runningGear.add(mesh);}else rotor.add(mesh);
  }
  runningGear.add(rotor);wheels.push({rotor,axis,radius});
 }
 return {body,runningGear,wheels,dispose(){geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}};
}
export function rollWheels(wheels:RollingWheel[],distance:number){for(const wheel of wheels)wheel.rotor.quaternion.setFromAxisAngle(wheel.axis,-distance/wheel.radius);}
