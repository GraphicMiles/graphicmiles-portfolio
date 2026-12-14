import * as THREE from 'three';

const AXIS={x:new THREE.Vector3(1,0,0),y:new THREE.Vector3(0,1,0),z:new THREE.Vector3(0,0,1)};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=t=>t*t*(3-2*t);

// Additive procedural clips on the source 57-bone rig. This is intentionally
// separate from extracted model data so the untouched source rig remains the
// baseline and clips can be retuned without rewriting skin weights.
export function createCharacterAnimator(character){
 const bones=character.root.userData.skeletons[0].bones;
 const byName=new Map(bones.map(b=>[b.name,b]));
 const rest=new Map(bones.map(b=>[b.name,b.quaternion.clone()]));
 let time=0,mode='idle',speed=0,phase=0,blend=1;
 const qx=new THREE.Quaternion(),qy=new THREE.Quaternion(),qz=new THREE.Quaternion(),tmp=new THREE.Quaternion();
 function apply(name,axis,angle,weight=1){const bone=byName.get(name),base=rest.get(name);if(!bone||!base)return;tmp.setFromAxisAngle(AXIS[axis],angle*weight);bone.quaternion.copy(base).multiply(tmp)}
 function reset(){for(const [name,q] of rest){const b=byName.get(name);if(b)b.quaternion.copy(q)}}
 function update(dt,nextMode=mode,nextSpeed=speed){dt=clamp(dt,0,.05);mode=nextMode;speed=Math.max(0,nextSpeed);const active=mode==='walk'||mode==='run';const target=active?1:0;blend+= (target-blend)*(1-Math.exp(-dt*8));if(active)phase=(phase+dt*(mode==='run'?10:6.2))%(Math.PI*2);time+=dt;reset();
  if(blend<.001){blend=0;return}
  const stride=(mode==='run'?.48:.30)*blend, s=Math.sin(phase),leftLift=Math.max(0,-s),rightLift=Math.max(0,s);
  // Axis/sign choices come from rendered local-axis probes on this exact rig.
  apply('ValveBiped.Bip01_L_Thigh_3','y',stride*s);
  apply('ValveBiped.Bip01_R_Thigh_7','y',-stride*s);
  apply('ValveBiped.Bip01_L_Calf_2','z',-.72*leftLift*blend);
  apply('ValveBiped.Bip01_R_Calf_6','z',.72*rightLift*blend);
  // Arm swing is kept modest until its local hinge axes are independently
  // calibrated; this adds counter-rotation without a large pose jump.
  const arm=.13*Math.sin(phase+Math.PI)*blend;
  apply('ValveBiped.Bip01_L_UpperArm_26','y',arm);
  apply('ValveBiped.Bip01_R_UpperArm_49','y',-arm);
  const elbow=Math.max(0,Math.sin(phase+Math.PI/2))*.18*blend;
  apply('ValveBiped.Bip01_L_Forearm_25','x',elbow);
  apply('ValveBiped.Bip01_R_Forearm_48','x',-elbow);
  const bob=(mode==='run'?.018:.008)*Math.abs(s)*blend;
  apply('ValveBiped.Bip01_Spine_54','x',bob);
  character.root.updateMatrixWorld(true);for(const skeleton of character.root.userData.skeletons)skeleton.update();
 }
 function play(next='walk',rate=1){mode=next==='run'?'run':next==='idle'?'idle':'walk';speed=rate;}
 function stop(){mode='idle';speed=0;}
 function setPhase(value){phase=((value%(Math.PI*2))+Math.PI*2)%(Math.PI*2);}
 return {update,play,stop,setPhase,get mode(){return mode},get phase(){return phase},get speed(){return speed},reset};
}
