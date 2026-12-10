// Accepted rifle extracted unchanged from static-05; no body, hands or sling surface.
import * as T from './vendor/three.module.js';
import {toCreasedNormals} from './vendor/BufferGeometryUtils.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const steel=new T.MeshStandardMaterial({name:'Rifle / dark coated steel',color:0x45494e,roughness:.66,metalness:.23});
const recess=new T.MeshStandardMaterial({name:'Rifle / dark recess',color:0x181a1d,roughness:.88,metalness:.05});
const edgeSteel=new T.MeshStandardMaterial({name:'Rifle / edge hardware',color:0x61666b,roughness:.58,metalness:.28});
function mesh(name,g,m,parent){g.computeBoundingSphere();const o=new T.Mesh(g,m);o.name=name;o.castShadow=true;o.receiveShadow=true;if(parent)parent.add(o);return o;}
function sweepTube(name,points,radius,mat,parent,segments=64){const c=new T.CatmullRomCurve3(points.map(p=>Array.isArray(p)?V(...p):p));return mesh(name,new T.TubeGeometry(c,segments,radius,12,false),mat,parent);}
function lathe(name,profile,mat,parent){const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),96);return mesh(name,g,mat,parent);}
function beveledPrism(name,outline,depth,mat,parent,bevel=.003){const shape=new T.Shape();shape.moveTo(...outline[0]);for(const p of outline.slice(1))shape.lineTo(...p);shape.closePath();const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:8,steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:24});g.translate(0,0,-depth/2);const smooth=toCreasedNormals(g,.7);g.dispose();return mesh(name,smooth,mat,parent);}
function rifleAsset(){
 const gun=new T.Group();gun.name='Rifle / separate mechanical asset';
 gun.userData.reference='Visible upper tube, barrel, front sight and receiver matched; hidden magazine, grip and stock are conservative inferred geometry.';
 const lower=beveledPrism('Receiver / chamfered machined outline',[[-.045,.37],[-.052,.66],[-.035,.735],[.04,.735],[.052,.66],[.044,.365]],.074,steel,gun,.005);
 const cover=beveledPrism('Upper receiver cover',[[-.032,.41],[-.034,.70],[.029,.70],[.029,.41]],.022,edgeSteel,gun,.004);cover.position.z=.049;
 const port=beveledPrism('Recessed ejection port',[[-.018,.565],[-.018,.635],[.026,.635],[.026,.565]],.003,recess,gun,.001);port.position.z=.063;
 const bolt=lathe('Charging handle',[[0,0],[.010,0],[.010,.043],[.014,.045],[.014,.052],[0,.052]],steel,gun);bolt.rotation.z=-Math.PI/2;bolt.position.set(.040,.55,.01);
 lathe('Barrel / stepped taper and muzzle bore',[[.024,.68],[.024,.78],[.019,.80],[.017,1.16],[.019,1.16],[.019,1.19],[.013,1.20],[.013,1.405],[.018,1.408],[.018,1.463],[.008,1.463],[.008,1.425],[0,1.425]],steel,gun);
 const gas=lathe('Parallel upper gas tube',[[0,.69],[.014,.69],[.014,.80],[.012,1.15],[.009,1.19],[0,1.19]],edgeSteel,gun);gas.position.x=-.040;
 const shell=new T.Shape();shell.moveTo(-.050,.70);for(const p of [[-.045,.92],[-.031,.94],[.029,.94],[.041,.91],[.047,.70]])shell.lineTo(...p);shell.closePath();
 for(let i=0;i<5;i++){const y=.75+i*.031,h=new T.Path();h.moveTo(-.026,y);h.lineTo(-.026,y+.012);h.quadraticCurveTo(-.023,y+.016,-.019,y+.016);h.lineTo(.019,y+.016);h.quadraticCurveTo(.023,y+.016,.026,y+.012);h.lineTo(.026,y);h.closePath();shell.holes.push(h);}
 const shroud=new T.ExtrudeGeometry(shell,{depth:.068,bevelEnabled:true,bevelSize:.0018,bevelThickness:.0018,bevelSegments:5,curveSegments:10});shroud.translate(0,0,-.034);mesh('Handguard / bevelled through-cut vent shell',toCreasedNormals(shroud,.7),steel,gun);
 for(const z of [-.038,.038])for(const x of [-.035,.035])sweepTube('Handguard / longitudinal supporting rail',[[x,.715,z],[x,.78,z],[x*.93,.875,z],[x*.87,.915,z]],.0025,edgeSteel,gun,40);
 const rear=beveledPrism('Rear iron sight block',[[-.054,.69],[-.06,.725],[.048,.725],[.048,.69]],.085,recess,gun,.002);rear.position.z=-.005;
 const sightShape=new T.Shape();sightShape.moveTo(-.075,1.145);sightShape.lineTo(-.082,1.205);sightShape.lineTo(-.052,1.215);sightShape.lineTo(-.014,1.155);sightShape.closePath();const sightHole=new T.Path();sightHole.moveTo(-.066,1.164);sightHole.lineTo(-.043,1.164);sightHole.lineTo(-.062,1.194);sightHole.closePath();sightShape.holes.push(sightHole);const sg=new T.ExtrudeGeometry(sightShape,{depth:.032,bevelEnabled:true,bevelSize:.0015,bevelThickness:.0015,bevelSegments:5});sg.translate(0,0,-.016);mesh('Front sight / hollow triangular protective bracket',toCreasedNormals(sg,.7),steel,gun);
 const ring=new T.TorusGeometry(.019,.004,10,40);const sight=mesh('Front sight / open protective ring',ring,edgeSteel,gun);sight.position.set(-.049,1.183,.033);
 const pin=lathe('Front sight / central post',[[0,0],[.003,0],[.003,.025],[0,.025]],steel,gun);pin.position.set(-.049,1.164,.033);
 for(let i=0;i<3;i++)lathe('Muzzle collar '+i,[[.013,1.365+i*.023],[.022,1.365+i*.023],[.022,1.375+i*.023],[.013,1.375+i*.023]],edgeSteel,gun);
 const stock=beveledPrism('Inferred compact shoulder stock',[[-.036,.37],[-.035,.24],[-.065,.08],[.055,.08],[.033,.25],[.035,.37]],.067,recess,gun,.009);
 const butt=beveledPrism('Stock / rounded butt plate',[[-.067,.072],[-.068,.101],[.058,.101],[.058,.072]],.072,steel,gun,.005);
 const grip=beveledPrism('Inferred pistol grip',[[.028,.41],[.078,.35],[.095,.23],[.049,.22],[.021,.34]],.052,recess,gun,.006);
 const mag=beveledPrism('Inferred curved detachable magazine',[[-.029,.40],[-.07,.31],[-.10,.20],[-.071,.16],[-.029,.21],[.008,.35]],.051,steel,gun,.004);
 for(let i=0;i<3;i++){const rib=sweepTube('Magazine pressed rib '+i,[[-.018-i*.013,.35,.029],[-.045-i*.013,.28,.029],[-.057-i*.013,.21,.029]],.0016,edgeSteel,gun,24);}
 sweepTube('Trigger guard / swept closed bridge',[[.025,.39,.009],[.077,.401,.009],[.087,.35,.009],[.052,.33,.009],[.026,.35,.009]],.005,steel,gun,40);
 for(const [x,y] of [[-.030,.44],[.029,.67],[-.032,.70]]){const screw=lathe('Receiver hardware / recessed pin',[[0,0],[.0045,0],[.0045,.003],[0,.003]],edgeSteel,gun);screw.rotation.x=Math.PI/2;screw.position.set(x,y,.041);}
 // Physical surface detailing stays restrained and reference-compatible.
 for(const z of [-.043,.043]){
  const safety=beveledPrism('Receiver / selector lever',[[.018,.470],[.030,.472],[.040,.547],[.030,.550]],.0035,edgeSteel,gun,.001);safety.position.z=z;
  sweepTube('Receiver / pressed cover seam',[[-.038,.415,z],[-.041,.550,z],[-.034,.688,z]],.0014,recess,gun,48);
  for(const [x,y]of [[-.027,.455],[.025,.663],[-.027,.682],[.021,.494]]){
   const pin=mesh('Receiver / dished fastener',new T.SphereGeometry(.0048,24,12),edgeSteel,gun);pin.scale.set(1,1,.35);pin.position.set(x,y,z);
   const slot=beveledPrism('Receiver / fastener slot',[[-.0025,-.0005],[-.0025,.0005],[.0025,.0005],[.0025,-.0005]],.0004,recess,gun,.00015);slot.position.set(x,y,z+Math.sign(z)*.0018);
  }
 }
 for(let j=0;j<9;j++){const y=.245+j*.011;for(const z of [-.029,.029]){const cut=sweepTube('Grip / recessed transverse flute',[[.052,y,z],[.068,y+.002,z],[.086,y+.005,z]],.0012,steel,gun,12);}}
 for(const y of [.396,.680]){const swivel=mesh('Sling / closed steel swivel',new T.TorusGeometry(.012,.0027,12,48),steel,gun);swivel.position.set(-.042,y,-.041);}
 gun.position.set(-.110,1.28,-.275);gun.quaternion.setFromUnitVectors(V(0,1,0),V(.681,.732,0).normalize());return gun;
}
export {rifleAsset as createRifle};
