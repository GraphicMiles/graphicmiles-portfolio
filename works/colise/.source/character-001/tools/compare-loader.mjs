import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildCharacter } from '../source/character.js';

globalThis.ProgressEvent=class{constructor(type,init={}){this.type=type;Object.assign(this,init)}};
const glbPath=new URL('../../../assets/grand_theft_auto_vi_-_jason_duval_model_rip.glb',import.meta.url);
const bytes=fs.readFileSync(glbPath),jsonLength=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+jsonLength).toString());
// Suppress images only for the reference parse. Keep original mesh, skin, nodes and material definitions.
for(const m of doc.materials||[]){if(m.pbrMetallicRoughness)delete m.pbrMetallicRoughness.baseColorTexture;delete m.normalTexture;delete m.emissiveTexture;for(const e of Object.values(m.extensions||{}))for(const k of Object.keys(e))if(k.endsWith('Texture'))delete e[k]}
delete doc.images;delete doc.textures;delete doc.samplers;delete doc.extensionsUsed;delete doc.extensionsRequired;
const json=Buffer.from(JSON.stringify(doc)),padding=Buffer.alloc((4-json.length%4)%4,0x20),bin=bytes.subarray(20+jsonLength+8),file=Buffer.alloc(28+json.length+padding.length+bin.length);
file.write('glTF',0);file.writeUInt32LE(2,4);file.writeUInt32LE(file.length,8);file.writeUInt32LE(json.length+padding.length,12);file.write('JSON',16);json.copy(file,20);padding.copy(file,20+json.length);const chunk=20+json.length+padding.length;file.writeUInt32LE(bin.length,chunk);file.write('BIN\0',chunk+4);bin.copy(file,chunk+8);
const reference=await new Promise((resolve,reject)=>new GLTFLoader().parse(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'',resolve,reject));
const rebuilt=await buildCharacter({loadTextures:false});reference.scene.updateMatrixWorld(true);rebuilt.root.updateMatrixWorld(true);
const refMeshes=new Map();reference.scene.traverse(o=>{if(o.isSkinnedMesh)refMeshes.set(o.name,o)});
const newMeshes=[];rebuilt.root.traverse(o=>{if(o.isSkinnedMesh&&!o.userData.inkStroke)newMeshes.push(o)});
if(refMeshes.size!==29||newMeshes.length!==29)throw new Error(`Mesh count mismatch ${refMeshes.size}/${newMeshes.length}`);
let attributeMax=0,deformMax=0,worldMatrixMax=0,matched=0;const a=new THREE.Vector3(),b=new THREE.Vector3();
for(const next of newMeshes){const ref=refMeshes.get(next.name);if(!ref)throw new Error(`Reference mesh absent: ${next.name}`);matched++;
  for(const key of ['position','normal','uv','skinIndex','skinWeight']){const x=ref.geometry.attributes[key],y=next.geometry.attributes[key];if(!x&&!y)continue;if(!x||!y||x.count!==y.count||x.itemSize!==y.itemSize)throw new Error(`Attribute mismatch ${next.name}/${key}`);for(let i=0;i<x.array.length;i++)attributeMax=Math.max(attributeMax,Math.abs(x.array[i]-y.array[i]))}
  for(let i=0;i<16;i++)worldMatrixMax=Math.max(worldMatrixMax,Math.abs(ref.matrixWorld.elements[i]-next.matrixWorld.elements[i]));
  const x=ref.geometry.attributes.position,y=next.geometry.attributes.position;
  for(let i=0;i<x.count;i++){a.fromBufferAttribute(x,i);b.fromBufferAttribute(y,i);ref.applyBoneTransform(i,a);next.applyBoneTransform(i,b);deformMax=Math.max(deformMax,a.distanceTo(b))}
}
const refBox=new THREE.Box3().setFromObject(reference.scene);const strokeVisibility=[];rebuilt.root.traverse(o=>{if(o.userData.inkStroke){strokeVisibility.push([o,o.visible]);o.visible=false}});const newBox=new THREE.Box3().setFromObject(rebuilt.root);for(const [o,visible] of strokeVisibility)o.visible=visible;let boxMax=0;for(const axis of ['min','max'])for(const c of ['x','y','z'])boxMax=Math.max(boxMax,Math.abs(refBox[axis][c]-newBox[axis][c]));
const jointSpecs=[
 ['shoulder','ValveBiped.Bip01_L_UpperArm_26',[0,0,1],.32],
 ['elbow','ValveBiped.Bip01_L_Forearm_25',[0,1,0],.55],
 ['wrist','ValveBiped.Bip01_L_Hand_24',[1,0,0],.35],
 ['hip','ValveBiped.Bip01_L_Thigh_3',[0,0,1],.22],
 ['knee','ValveBiped.Bip01_L_Calf_2',[0,1,0],.45],
 ['index proximal','ValveBiped.Bip01_L_Finger1_14',[0,0,1],.48],
 ['index middle','ValveBiped.Bip01_L_Finger11_13',[0,0,1],.50],
 ['thumb','ValveBiped.Bip01_L_Finger0_11',[0,1,0],.38],
];
const poseResults=[];let jointPoseMax=0;const refSkeleton=[...refMeshes.values()][0].skeleton,newSkeleton=rebuilt.root.userData.skeletons[0];
function snapshots(meshes){return meshes.map(mesh=>{const attr=mesh.geometry.attributes.position,out=new Float32Array(attr.count*3),v=new THREE.Vector3();for(let i=0;i<attr.count;i++){v.fromBufferAttribute(attr,i);mesh.applyBoneTransform(i,v);mesh.localToWorld(v);out.set(v.toArray(),i*3)}return out})}
function poseStats(current,base){let parity=0,movedMax=0,movedCount=0;for(let m=0;m<current.length;m++)for(let i=0;i<current[m].length;i+=3){const dx=current[m][i]-base[m][i],dy=current[m][i+1]-base[m][i+1],dz=current[m][i+2]-base[m][i+2],d=Math.hypot(dx,dy,dz);movedMax=Math.max(movedMax,d);if(d>1e-7)movedCount++}return {movedMax,movedCount}}
for(const [label,name,axis,angle] of jointSpecs){const nodeIndex=doc.nodes.findIndex(n=>n.name===name),boneIndex=doc.skins[0].joints.indexOf(nodeIndex);if(boneIndex<0)throw new Error(`Test joint not found in skin: ${name}`);const rb=refSkeleton.bones[boneIndex],nb=newSkeleton.bones[boneIndex],r0=rb.quaternion.clone(),n0=nb.quaternion.clone(),delta=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis),angle);reference.scene.updateMatrixWorld(true);rebuilt.root.updateMatrixWorld(true);const baseline=snapshots(newMeshes);rb.quaternion.multiply(delta);nb.quaternion.multiply(delta);reference.scene.updateMatrixWorld(true);rebuilt.root.updateMatrixWorld(true);refSkeleton.update();newSkeleton.update();const currentRef=snapshots([...refMeshes.values()]),currentNew=snapshots(newMeshes);let parity=0;for(let m=0;m<currentRef.length;m++)for(let i=0;i<currentRef[m].length;i++)parity=Math.max(parity,Math.abs(currentRef[m][i]-currentNew[m][i]));const displacement=poseStats(currentRef,baseline);jointPoseMax=Math.max(jointPoseMax,parity);poseResults.push({joint:label,bone:name,maxSourceParityDifference:parity,...displacement});rb.quaternion.copy(r0);nb.quaternion.copy(n0);reference.scene.updateMatrixWorld(true);rebuilt.root.updateMatrixWorld(true);
}
const result={matchedSkinnedMeshes:matched,attributesMaxAbsDifference:attributeMax,meshMatrixMaxAbsDifference:worldMatrixMax,bindPoseDeformedVertexMaxDifference:deformMax,staticWorldBoundsMaxDifference:boxMax,jointPoseParityMaxDifference:jointPoseMax,jointTests:poseResults,referenceBounds:{min:refBox.min.toArray(),max:refBox.max.toArray()},rebuiltBounds:{min:newBox.min.toArray(),max:newBox.max.toArray()}};
console.log(JSON.stringify(result,null,2));
if(attributeMax>1e-6||worldMatrixMax>1e-8||deformMax>1e-4||jointPoseMax>1e-4||poseResults.some(x=>x.movedCount===0))throw new Error('Reconstructed mesh differs from reference loader beyond tolerance');
