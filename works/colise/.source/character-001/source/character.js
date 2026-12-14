import * as THREE from 'three';
import { characterSource } from './model-data.js';

function unpack(encoded, Type) {
  const raw = atob(encoded), bytes = new Uint8Array(raw.length);
  for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
  return new Type(bytes.buffer);
}
function accessor(index) {
  const a=characterSource.gltf.accessors[index];
  return { a, data: unpack(a.data, globalThis[a.jsType]) };
}
function sourceTexture(index, cache, colorSpace=THREE.SRGBColorSpace, inkWash=false) {
  const key=`${index}:${colorSpace}:${inkWash}`;if (cache.has(key)) return cache.get(key);
  const doc=characterSource.gltf, entry=doc.textures[index], image=(inkWash?characterSource.inkWashImages:characterSource.images)[entry.source];
  const t=new THREE.TextureLoader().load(`data:${image.mimeType};base64,${image.data}`);
  t.flipY=false; t.colorSpace=colorSpace;
  const sampler=entry.sampler===undefined?{}:doc.samplers[entry.sampler];
  if (sampler) {
    t.wrapS=sampler.wrapS===33071?THREE.ClampToEdgeWrapping:sampler.wrapS===33648?THREE.MirroredRepeatWrapping:THREE.RepeatWrapping;
    t.wrapT=sampler.wrapT===33071?THREE.ClampToEdgeWrapping:sampler.wrapT===33648?THREE.MirroredRepeatWrapping:THREE.RepeatWrapping;
    if(sampler.magFilter)t.magFilter=sampler.magFilter===9728?THREE.NearestFilter:THREE.LinearFilter;
    if(sampler.minFilter)t.minFilter=({9728:THREE.NearestFilter,9729:THREE.LinearFilter,9984:THREE.NearestMipmapNearestFilter,9985:THREE.LinearMipmapNearestFilter,9986:THREE.NearestMipmapLinearFilter,9987:THREE.LinearMipmapLinearFilter})[sampler.minFilter]||THREE.LinearMipmapLinearFilter;
  }
  cache.set(key,t); return t;
}
function material(index, textures, loadTextures=true) {
  const d=characterSource.gltf.materials[index]||{}, p=d.pbrMetallicRoughness||{}, color=p.baseColorFactor||[1,1,1,1];
  const opts={name:d.name||`Source material ${index}`,color:new THREE.Color(color[0],color[1],color[2]),opacity:color[3]??1,roughness:p.roughnessFactor??1,metalness:p.metallicFactor??1,side:d.doubleSided?THREE.DoubleSide:THREE.FrontSide,transparent:d.alphaMode==='BLEND',alphaTest:d.alphaMode==='MASK'?(d.alphaCutoff??.5):0,depthWrite:d.alphaMode!=='BLEND'};
  if(loadTextures&&p.baseColorTexture)opts.map=sourceTexture(p.baseColorTexture.index,textures,THREE.SRGBColorSpace);
  if(loadTextures&&d.normalTexture){opts.normalMap=sourceTexture(d.normalTexture.index,textures,THREE.NoColorSpace);if(d.normalTexture.scale!==undefined)opts.normalScale=new THREE.Vector2(d.normalTexture.scale,d.normalTexture.scale)}
  if(d.emissiveFactor)opts.emissive=new THREE.Color(...d.emissiveFactor);
  if(loadTextures&&d.emissiveTexture)opts.emissiveMap=sourceTexture(d.emissiveTexture.index,textures,THREE.SRGBColorSpace);
  const ext=d.extensions||{}, spec=ext.KHR_materials_specular, trans=ext.KHR_materials_transmission;
  if(spec||trans){
    opts.specularIntensity=spec?.specularFactor??1;
    opts.specularColor=new THREE.Color(...(spec?.specularColorFactor||[1,1,1]));
    opts.transmission=trans?.transmissionFactor??0;
    const physical=new THREE.MeshPhysicalMaterial(opts);
    if(loadTextures&&spec?.specularTexture)physical.specularIntensityMap=sourceTexture(spec.specularTexture.index,textures,THREE.NoColorSpace);
    if(loadTextures&&spec?.specularColorTexture)physical.specularColorMap=sourceTexture(spec.specularColorTexture.index,textures,THREE.SRGBColorSpace);
    if(loadTextures&&trans?.transmissionTexture)physical.transmissionMap=sourceTexture(trans.transmissionTexture.index,textures,THREE.NoColorSpace);
    return physical;
  }
  if(loadTextures&&p.metallicRoughnessTexture)opts.metalnessMap=sourceTexture(p.metallicRoughnessTexture.index,textures,THREE.NoColorSpace);
  if(loadTextures&&p.metallicRoughnessTexture)opts.roughnessMap=opts.metalnessMap;
  return new THREE.MeshStandardMaterial(opts);
}
function geometryFor(meshIndex) {
  const mesh=characterSource.gltf.meshes[meshIndex], primitive=mesh.primitives[0], g=new THREE.BufferGeometry();
  const map={POSITION:['position',3],NORMAL:['normal',3],TEXCOORD_0:['uv',2],TEXCOORD_1:['uv1',2],JOINTS_0:['skinIndex',4],WEIGHTS_0:['skinWeight',4],COLOR_0:['color',3],TANGENT:['tangent',4]};
  for(const [semantic, ai] of Object.entries(primitive.attributes)){
    const spec=map[semantic]; if(!spec)continue;
    const {a,data}=accessor(ai);const attr=new THREE.BufferAttribute(data,spec[1]||a.components,a.normalized);
    g.setAttribute(spec[0],attr);
  }
  if(primitive.indices!==undefined)g.setIndex(new THREE.BufferAttribute(accessor(primitive.indices).data,1));
  g.computeBoundingBox();g.computeBoundingSphere();return {geometry:g,materialIndex:primitive.material};
}
function inkStrokeGeometry(source,width=.0011){
  const pos=source.attributes.position, idx=source.index?.array;
  if(!pos||!idx)return null;
  const edges=new Map(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),ab=new THREE.Vector3(),ac=new THREE.Vector3(),normal=new THREE.Vector3();
  const key=(i)=>`${Math.round(pos.getX(i)*1e5)},${Math.round(pos.getY(i)*1e5)},${Math.round(pos.getZ(i)*1e5)}`;
  for(let f=0;f<idx.length;f+=3){const ids=[idx[f],idx[f+1],idx[f+2]];a.fromBufferAttribute(pos,ids[0]);b.fromBufferAttribute(pos,ids[1]);c.fromBufferAttribute(pos,ids[2]);normal.subVectors(b,a);ab.subVectors(c,a);normal.cross(ab);if(normal.lengthSq()<1e-14)continue;normal.normalize();for(let e=0;e<3;e++){const i=ids[e],j=ids[(e+1)%3],ki=key(i),kj=key(j),edgeKey=ki<kj?`${ki}|${kj}`:`${kj}|${ki}`;let edge=edges.get(edgeKey);if(!edge){edge={i,j,normals:[]};edges.set(edgeKey,edge)}edge.normals.push(normal.clone())}}
  const outPos=[],outJoint=[],outWeight=[],outColor=[],outIndex=[];const skinIndex=source.attributes.skinIndex,skinWeight=source.attributes.skinWeight;let vertex=0,strokeId=0;
  for(const edge of edges.values()){
    if(edge.normals.length!==1&&!(edge.normals.length===2&&edge.normals[0].dot(edge.normals[1])<.70))continue;
    const i=edge.i,j=edge.j;a.fromBufferAttribute(pos,i);b.fromBufferAttribute(pos,j);ab.subVectors(b,a);const len=ab.length();if(len<1e-5)continue;ab.divideScalar(len);normal.copy(edge.normals[0]);if(edge.normals.length===2)normal.add(edge.normals[1]).normalize();const side=new THREE.Vector3().crossVectors(ab,normal);if(side.lengthSq()<1e-10)continue;side.normalize();
    const seed=((i+1)*1664525+(j+7)*1013904223)>>>0,variation=.72+((seed>>>8)%1000)/1000*.5,half=width*variation*.5,offset=normal.clone().multiplyScalar(width*.55);side.multiplyScalar(half);
    const points=[a.clone().add(offset).add(side),a.clone().add(offset).sub(side),b.clone().add(offset).add(side),b.clone().add(offset).sub(side)];
    for(const p of points)outPos.push(p.x,p.y,p.z);
    const shade=.72+((seed>>>18)%1000)/1000*.28;for(let v=0;v<4;v++)outColor.push(.055*shade,.10*shade,.43*shade);
    for(const sourceIndex of [i,i,j,j]){for(let k=0;k<4;k++){outJoint.push(skinIndex?skinIndex.getComponent(sourceIndex,k):0);outWeight.push(skinWeight?skinWeight.getComponent(sourceIndex,k):1)} }
    outIndex.push(vertex,vertex+1,vertex+2,vertex+2,vertex+1,vertex+3);vertex+=4;strokeId++;
  }
  if(!vertex)return null;
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(outPos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(outColor,3));g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(outJoint,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(outWeight,4));g.setIndex(outIndex);g.computeBoundingSphere();g.userData.strokeCount=strokeId;return g;
}
function setTransform(object,node){
  if(node.matrix){object.matrix.fromArray(node.matrix);object.matrix.decompose(object.position,object.quaternion,object.scale);}
  else {if(node.translation)object.position.fromArray(node.translation);if(node.rotation)object.quaternion.fromArray(node.rotation);if(node.scale)object.scale.fromArray(node.scale);}
  object.updateMatrix();
}
export async function buildCharacter({ink=false,loadTextures=true}={}){
  const doc=characterSource.gltf, sceneRoot=new THREE.Group(), nodes=doc.nodes.map((n,i)=>{
    const isJoint=doc.skins.some(s=>s.joints.includes(i));
    const o=isJoint?new THREE.Bone():new THREE.Group();o.name=n.name||`node_${i}`;setTransform(o,n);return o;
  });
  const mats=[],textureCache=new Map();
  for(let i=0;i<doc.materials.length;i++)mats.push(material(i,textureCache,loadTextures));
  const inkLineMaterial=new THREE.MeshBasicMaterial({name:'Hand-pulled blue pen strokes',vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.52,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false});
  const skinned=[];let inkStrokeTotal=0;
  for(let i=0;i<doc.nodes.length;i++){
    const node=doc.nodes[i], object=nodes[i];
    if(node.mesh!==undefined){
      const {geometry,materialIndex}=geometryFor(node.mesh), m=mats[materialIndex]||new THREE.MeshStandardMaterial({color:'white'});
      const sourceDef=doc.materials[materialIndex]||{},baseTex=sourceDef.pbrMetallicRoughness?.baseColorTexture;
      const washMap=loadTextures&&baseTex?sourceTexture(baseTex.index,textureCache,THREE.SRGBColorSpace,true):null;
      const inkWash=new THREE.MeshBasicMaterial({name:`Paper wash · ${m.name}`,map:washMap,color:m.color.clone(),opacity:m.opacity,transparent:m.transparent,alphaTest:m.alphaTest,side:m.side,vertexColors:m.vertexColors,depthWrite:m.depthWrite});
      const mesh=node.skin!==undefined?new THREE.SkinnedMesh(geometry,inkWash):new THREE.Mesh(geometry,inkWash);
      mesh.name=node.name||`mesh_node_${i}`;mesh.userData.sourceNodeIndex=i;mesh.userData.sourceMeshIndex=node.mesh;mesh.userData.sourceMaterialIndex=materialIndex;mesh.userData.originalMaterial=m;mesh.userData.inkWashMaterial=inkWash;mesh.castShadow=true;mesh.receiveShadow=true;object.add(mesh);
      const materialName=(m.name||'').toLowerCase();
      if(!materialName.includes('fur_hair')&&!materialName.includes('fur_stubble')){
        const strokes=inkStrokeGeometry(geometry,(materialName.includes('head')||materialName.includes('body')) ? 0.0012 : 0.0015);
        if(strokes){const lineMesh=new THREE.SkinnedMesh(strokes,inkLineMaterial);lineMesh.name=`Pen seams · ${m.name}`;lineMesh.userData.inkStroke=true;lineMesh.userData.strokeCount=strokes.userData.strokeCount;lineMesh.frustumCulled=false;object.add(lineMesh);inkStrokeTotal+=strokes.userData.strokeCount;if(node.skin!==undefined)skinned.push({mesh:lineMesh,skinIndex:node.skin})}
      }
      if(node.skin!==undefined)skinned.push({mesh,skinIndex:node.skin});
    }
    for(const child of node.children||[])object.add(nodes[child]);
  }
  for(const index of doc.scenes[doc.scene??0].nodes)sceneRoot.add(nodes[index]);
  sceneRoot.updateMatrixWorld(true);
  for(const {mesh,skinIndex} of skinned){
    const skin=doc.skins[skinIndex];
    const bones=skin.joints.map(i=>nodes[i]);
    const inverse=skin.inverseBindMatrices===undefined?bones.map(()=>new THREE.Matrix4()):(()=>{const {data}=accessor(skin.inverseBindMatrices);return bones.map((_,i)=>new THREE.Matrix4().fromArray(data.subarray(i*16,i*16+16)))})();
    const skeleton=new THREE.Skeleton(bones,inverse);
    mesh.bind(skeleton,new THREE.Matrix4());
  }
  sceneRoot.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(sceneRoot);
  sceneRoot.userData.sourceSha256=characterSource.sha256;
  sceneRoot.userData.sourceMeshes=doc.meshes.length;
  sceneRoot.userData.inkLineSegments=inkStrokeTotal;
  sceneRoot.userData.skeletons=skinned.map(({mesh})=>mesh.skeleton);
  sceneRoot.userData.textureCache=textureCache;
  sceneRoot.userData.materials=mats;
  return {root:sceneRoot,bounds:box,materials:mats,textures:textureCache,source:characterSource};
}
