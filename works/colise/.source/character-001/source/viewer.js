import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCharacter } from './character.js';
import { createCharacterAnimator } from './animation.js';

const host=document.querySelector('#stage'),status=document.querySelector('#status');
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;host.appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color('#f5f1e4');
const camera=new THREE.PerspectiveCamera(34,1,.005,1000);camera.position.set(0,1,5);
scene.add(new THREE.HemisphereLight(0xfff8e8,0x454360,1.9));const key=new THREE.DirectionalLight(0xfff6e4,2.4);key.position.set(-3,6,5);scene.add(key);const fill=new THREE.DirectionalLight(0x9aa9e8,.7);fill.position.set(4,2,-4);scene.add(fill);
const orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;orbit.dampingFactor=.07;orbit.enablePan=false;orbit.minPolarAngle=.13;orbit.maxPolarAngle=Math.PI-.13;
const colorTarget=new THREE.WebGLRenderTarget(1,1,{format:THREE.RGBAFormat,type:THREE.UnsignedByteType,depthBuffer:true,stencilBuffer:false});colorTarget.texture.colorSpace=THREE.SRGBColorSpace;
const normalTarget=new THREE.WebGLRenderTarget(1,1,{format:THREE.RGBAFormat,type:THREE.UnsignedByteType,depthBuffer:true,stencilBuffer:false});normalTarget.texture.colorSpace=THREE.NoColorSpace;normalTarget.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);normalTarget.depthTexture.format=THREE.DepthFormat;
const normalMaterial=new THREE.MeshNormalMaterial();
const quadScene=new THREE.Scene(),quadCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const inkMaterial=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{colorTex:{value:colorTarget.texture},normalTex:{value:normalTarget.texture},depthTex:{value:normalTarget.depthTexture},resolution:{value:new THREE.Vector2(1,1)},invProjection:{value:new THREE.Matrix4()},cameraWorld:{value:new THREE.Matrix4()},inkEnabled:{value:1}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`
precision highp float;
varying vec2 vUv;
uniform sampler2D colorTex,normalTex,depthTex;
uniform vec2 resolution;
uniform mat4 invProjection,cameraWorld;
uniform float inkEnabled;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float nib(float u,float footprint,float oddFade,float weight){float w=clamp(footprint,.0001,.88),hw=min(.105,w*weight),q=fract(u+.5)-.5;float covered=max(0.,min(q+.5*w,hw)-max(q-.5*w,-hw))/w;return covered*(1.-oddFade*mod(floor(u+.5),2.))*(1.-smoothstep(.45,1.4,footprint));}
void main(){
 vec2 px=1./resolution;
 // Stable, subtle registration wobble: keep contours like hand-pulled pen strokes.
 vec2 wob=vec2(noise(vUv*resolution/resolution.y*6.+11.3),noise(vUv*resolution/resolution.y*6.+37.))-.5;
 vec2 q=clamp(vUv+wob*2.0*px,px*.5,1.-px*.5);
 float z=texture(depthTex,q).x;
 vec3 paper=vec3(.965,.955,.905);float grain=noise(gl_FragCoord.xy*.8)*.6+noise(gl_FragCoord.xy*.17)*.4;paper*=.95+.06*grain;
 float ruleSpace=resolution.y/13.5;float rule=1.-smoothstep(max(.32,.50*resolution.y/900.),max(.85,1.7*resolution.y/900.),abs(mod(gl_FragCoord.y+.5*ruleSpace,ruleSpace)-.5*ruleSpace));
 paper=mix(paper,vec3(.58,.70,.92),.50*rule);
 float margin=1.-smoothstep(max(.4,.9*resolution.y/900.),max(1.,2.3*resolution.y/900.),abs(gl_FragCoord.x-.07*resolution.x));paper=mix(paper,vec3(.92,.48,.55),.55*margin);
 if(z>=.99999){gl_FragColor=vec4(paper,1.);return;}
 vec3 source=texture(colorTex,q).rgb;
 vec3 nView=normalize(texture(normalTex,q).xyz*2.-1.);vec3 n=normalize(mat3(cameraWorld)*nView);
 float diffuse=.5+.5*max(dot(n,normalize(vec3(.38,.82,.42))),0.);vec3 lit=source*diffuse;float luma=dot(lit,vec3(.299,.587,.114));float tone=clamp(diffuse-.24*(1.-luma),.27,1.);
 vec3 blue=vec3(.10,.19,.76),deepBlue=vec3(.055,.082,.34),warmPaper=vec3(.965,.925,.82);
 vec3 muted=mix(vec3(tone),lit,.55);vec3 wash=mix(warmPaper,muted,.39);
 vec4 viewPos=invProjection*vec4(q*2.-1.,z*2.-1.,1.);vec3 world=(cameraWorld*vec4(viewPos.xyz/viewPos.w,1.)).xyz;
 vec3 a=abs(n);vec2 st=a.y>max(a.x,a.z)?world.xz:(a.x>a.z?world.zy:world.xy);
 float d=length(world-cameraWorld[3].xyz),lod=max(0.,log2(max(1.,d*.125))),spacing=.104*exp2(floor(lod)),fade=smoothstep(.08,.97,fract(lod));
 float field=noise(st*1.03+vec2(5.1,7.3)),bend=.015*(field-.5),run=dot(st,vec2(.7071,.7071));
 float u=dot(st,vec2(-.7071,.7071))+bend,v=(dot(st,vec2(.88,.475))-bend)*.65;
 float h1=nib(u/spacing,fwidth(u)/spacing,fade,.68),h2=nib(v/spacing,fwidth(v)/spacing,fade,.56);
 float nearPen=1.-smoothstep(4.,13.,d),pool=smoothstep(.19,.70,field),lane=floor(u/.104+.5),endDist=abs(fract(run*.92+.23*sin(lane*1.81)+.24*field)-.5);
 h1*=mix(1.,(.055+.945*pool)*(1.-smoothstep(.22,.50,endDist)),nearPen);
 h2*=mix(.75,(.05+.95*smoothstep(.24,.77,-n.y))*smoothstep(.49,.77,field),nearPen);
 float shade=1.-smoothstep(.44,.56,tone),crossShade=1.-smoothstep(.28,.42,tone);
 float hatch=max((.025+.018*pool)*shade,max(.68*h1*shade,.50*h2*crossShade));
 wash=mix(wash,blue,clamp(hatch*.95,0.,.42));
 vec2 dx=vec2(1.15*px.x,0.),dy=vec2(0.,1.15*px.y);
 vec3 nl=normalize(texture(normalTex,q-dx).xyz*2.-1.),nr=normalize(texture(normalTex,q+dx).xyz*2.-1.),nt=normalize(texture(normalTex,q+dy).xyz*2.-1.),nb=normalize(texture(normalTex,q-dy).xyz*2.-1.);
 float zl=texture(depthTex,q-dx).x,zr=texture(depthTex,q+dx).x,zt=texture(depthTex,q+dy).x,zb=texture(depthTex,q-dy).x;
 float depthEdge=max(max(abs(z-zl),abs(z-zr)),max(abs(z-zt),abs(z-zb)));
 float normalEdge=max(length(nView-nl),max(length(nView-nr),max(length(nView-nt),length(nView-nb))));
 float edge=max(smoothstep(.0015,.012,depthEdge),smoothstep(.26,.72,normalEdge));
 float waviness=.84+.16*noise(gl_FragCoord.xy*.33);wash=mix(wash,deepBlue,edge*waviness*.84);
 vec3 result=mix(wash,source,1.-inkEnabled);gl_FragColor=vec4(result,1.);
}`,toneMapped:false});
quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),inkMaterial));
let character=null,animator=null,actor=new THREE.Group();scene.add(actor);let baseY=0,baseDistance=4.5,turntable=false,last=performance.now();
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,Math.max(0,(now-last)/1000));if(turntable)actor.rotation.y+=dt*.115;animator?.update(dt);last=now;orbit.update();renderer.outputColorSpace=THREE.LinearSRGBColorSpace;renderer.setRenderTarget(normalTarget);renderer.clear();scene.overrideMaterial=normalMaterial;renderer.render(scene,camera);scene.overrideMaterial=null;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setRenderTarget(colorTarget);renderer.clear();renderer.render(scene,camera);renderer.setRenderTarget(null);inkMaterial.uniforms.invProjection.value.copy(camera.projectionMatrixInverse);inkMaterial.uniforms.cameraWorld.value.copy(camera.matrixWorld);renderer.render(quadScene,quadCamera)}requestAnimationFrame(frame);
function resize(){const r=host.getBoundingClientRect();if(!r.width||!r.height)return;const w=Math.max(1,Math.round(r.width*Math.min(devicePixelRatio||1,1.6))),h=Math.max(1,Math.round(r.height*Math.min(devicePixelRatio||1,1.6)));renderer.setSize(r.width,r.height,false);colorTarget.setSize(w,h);normalTarget.setSize(w,h);normalTarget.depthTexture.image.width=w;normalTarget.depthTexture.image.height=h;camera.aspect=r.width/r.height;camera.updateProjectionMatrix();inkMaterial.uniforms.resolution.value.set(w,h);}
new ResizeObserver(resize).observe(host);window.addEventListener('resize',resize);resize();
function frameView(angle){if(!character)return;actor.rotation.y=angle;turntable=false;document.querySelector('#spin').setAttribute('aria-pressed','false');document.querySelector('#spin').textContent='Start turntable';document.querySelectorAll('[data-view]').forEach(x=>x.setAttribute('aria-pressed',String(Number(x.dataset.view)===angle)));}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>frameView(Number(b.dataset.view))));document.querySelector('#spin').addEventListener('click',e=>{turntable=!turntable;e.currentTarget.setAttribute('aria-pressed',String(turntable));e.currentTarget.textContent=turntable?'Pause turntable':'Start turntable'});document.querySelector('#reset').addEventListener('click',()=>{frameView(.62);if(character)fitCharacter()});document.querySelector('#source').addEventListener('change',e=>{const sourceMode=e.target.checked;inkMaterial.uniforms.inkEnabled.value=sourceMode?0:1;character?.root.traverse(o=>{if(o.userData.inkStroke)o.visible=!sourceMode;else if(o.isMesh&&o.userData.originalMaterial)o.material=sourceMode?o.userData.originalMaterial:o.userData.inkWashMaterial})});
function fitCharacter(){if(!character)return;character.root.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(character.root),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());character.root.position.copy(center).negate();actor.position.set(0,0,0);const scale=3.9/Math.max(size.y,.01);actor.scale.setScalar(scale);baseY=0;const h=host.clientHeight,w=host.clientWidth, v=THREE.MathUtils.degToRad(camera.fov/2),hh=Math.atan(Math.tan(v)*w/h);baseDistance=(size.y*scale*.53)/Math.sin(Math.min(v,hh))*1.13;camera.position.set(0,0.10,baseDistance);camera.lookAt(0,0,0);orbit.target.set(0,0,0);orbit.minDistance=baseDistance*.64;orbit.maxDistance=baseDistance*2.7;orbit.update()}
(async()=>{try{status.textContent='REBUILDING FROM EDITABLE MESH DATA…';character=await buildCharacter();animator=createCharacterAnimator(character);actor.add(character.root);fitCharacter();status.textContent=`${character.source.gltf.meshes.length} SOURCE MESHES · ${character.root.userData.skeletons[0].bones.length} BONES · ${character.root.userData.inkLineSegments.toLocaleString()} GEOMETRIC PEN STROKES`;document.querySelectorAll('[data-view]').forEach(b=>b.disabled=false);document.querySelector('#spin').disabled=false;document.querySelector('#reset').disabled=false;document.querySelector('#source').disabled=false;}catch(error){console.error(error);status.textContent=`RECONSTRUCTION ERROR · ${error.message}`}})();
window.character001={get root(){return character?.root},get bones(){return character?.root.userData.skeletons[0].bones||[]},get camera(){return camera},get orbit(){return orbit},get actor(){return actor},setBone(name,quaternion){const bone=this.bones.find(b=>b.name===name);if(bone)bone.quaternion.set(...quaternion)},playAnimation(name='walk',speed=1){animator?.play(name,speed)},stopAnimation(){animator?.stop()},get animation(){return animator?.mode||'loading'},reset(){if(character)fitCharacter()}};
