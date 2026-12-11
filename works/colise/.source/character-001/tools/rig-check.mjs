import * as THREE from 'three';
import { buildCharacter } from '../source/character.js';

const {root}=await buildCharacter({loadTextures:false});
const sourceMeshes=[],allSkinned=[],bones=root.userData.skeletons[0].bones;
root.traverse(o=>{if(o.isSkinnedMesh){allSkinned.push(o);if(!o.userData.inkStroke)sourceMeshes.push(o)}});
if(sourceMeshes.length!==29||bones.length!==57)throw new Error(`Unexpected source structure: meshes=${sourceMeshes.length}, bones=${bones.length}`);
root.updateMatrixWorld(true);for(const skeleton of root.userData.skeletons)skeleton.update();
let invalidWeightVertices=0,weightSumMaxError=0,invalidBoneIndices=0,vertexCount=0;
for(const mesh of sourceMeshes){const pos=mesh.geometry.attributes.position,ids=mesh.geometry.attributes.skinIndex,weights=mesh.geometry.attributes.skinWeight;if(!ids||!weights)throw new Error(`Missing skin data: ${mesh.name}`);for(let i=0;i<pos.count;i++){vertexCount++;let sum=0;for(let c=0;c<4;c++){const w=weights.getComponent(i,c),j=ids.getComponent(i,c);if(!Number.isFinite(w)||w<0||!Number.isFinite(j)||j<0||j>=mesh.skeleton.bones.length)invalidBoneIndices++;sum+=w;}weightSumMaxError=Math.max(weightSumMaxError,Math.abs(sum-1));if(Math.abs(sum-1)>1e-4)invalidWeightVertices++;}}
const poseSpecs=[
 ['left shoulder','ValveBiped.Bip01_L_UpperArm_26',[0,0,1],.32],['left elbow','ValveBiped.Bip01_L_Forearm_25',[0,1,0],.55],['left wrist','ValveBiped.Bip01_L_Hand_24',[1,0,0],.35],['left hip','ValveBiped.Bip01_L_Thigh_3',[0,0,1],.22],['left knee','ValveBiped.Bip01_L_Calf_2',[0,1,0],.45],['left index proximal','ValveBiped.Bip01_L_Finger1_14',[0,0,1],.48],['left index middle','ValveBiped.Bip01_L_Finger11_13',[0,0,1],.50],['left thumb','ValveBiped.Bip01_L_Finger0_11',[0,1,0],.38],
];
function snapshot(){root.updateMatrixWorld(true);for(const s of root.userData.skeletons)s.update();const out=[];for(const mesh of sourceMeshes){const attr=mesh.geometry.attributes.position,arr=new Float32Array(attr.count*3),v=new THREE.Vector3();for(let i=0;i<attr.count;i++){v.fromBufferAttribute(attr,i);mesh.applyBoneTransform(i,v);mesh.localToWorld(v);arr.set(v.toArray(),i*3)}out.push(arr)}return out}
let current=snapshot();const poseTests=[];
for(const [label,name,axis,angle] of poseSpecs){const bone=bones.find(b=>b.name===name);if(!bone)throw new Error(`Missing test joint ${name}`);const saved=bone.quaternion.clone();bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis),angle));const moved=snapshot();let max=0,count=0,bad=0;for(let m=0;m<moved.length;m++)for(let i=0;i<moved[m].length;i++){if(!Number.isFinite(moved[m][i]))bad++;const d=Math.abs(moved[m][i]-current[m][i]);max=Math.max(max,d);if(d>1e-7)count++;}poseTests.push({label,bone:name,maxComponentDisplacement:max,movedComponents:count,nonFiniteComponents:bad});bone.quaternion.copy(saved);current=snapshot();}
const result={sourceSkinnedMeshes:sourceMeshes.length,renderSkinnedMeshesIncludingInk:allSkinned.length,bones:bones.length,sourceVertices:vertexCount,invalidWeightVertices,weightSumMaxError,invalidBoneIndices,poseTests};
console.log(JSON.stringify(result,null,2));
if(invalidWeightVertices||invalidBoneIndices||poseTests.some(p=>p.movedComponents===0||p.nonFiniteComponents))throw new Error('Rig validation failed');
