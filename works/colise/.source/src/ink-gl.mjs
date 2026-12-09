import { SITE, TIER_RISE } from './site.mjs';
import { visibility } from './batches.mjs';

// Like Doodle Shooter: a cheap geometry/data pass, then one pen pass over the sheet.
// RGBA8 + depth24 are core WebGL2. No float-render extension or external images.
const geometryVS = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 props;
layout(location=3) in mat4 model;
uniform mat4 vp;
out vec3 nrm; out vec2 attr; out float heightM;
void main(){ vec4 world=model*vec4(pos,1.); gl_Position=vp*world; heightM=world.y; nrm=mat3(model)*normal; attr=props; }`;
const geometryFS = `#version 300 es
precision highp float;
in vec3 nrm; in vec2 attr; in float heightM; out vec4 pixel;
float stripeIntegral(float t,float duty){return floor(t)*duty+min(fract(t),duty);}
vec2 encode(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);if(n.z<0.)n.xy=(1.-abs(n.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),n.xy));return n.xy*.5+.5;}
void main(){
 vec3 n=normalize(nrm)*(gl_FrontFacing?1.:-1.);
 float light=.5+.5*dot(n,normalize(vec3(.38,.82,.42)));
 float tone=clamp(light-attr.x*.55,.27,1.), lip=0.;
 // Filter each seating lip while the true surface derivatives are available.
 // A four-bit coverage channel prevents forty distant outlines turning into moire.
 if(attr.y==4.){
   float row=(heightM-${SITE.podium})/${TIER_RISE.toFixed(8)}+.06;
   float fw=max(fwidth(row),.001), duty=clamp(fw*.93,.11,.42);row+=duty*.5;
   lip=clamp((stripeIntegral(row+.5*fw,duty)-stripeIntegral(row-.5*fw,duty))/fw,0.,1.);
 }
 pixel=vec4(encode(n),tone,(16.*(attr.y+1.)+floor(15.*lip+.5))/255.);
}`;
const sheetVS = `#version 300 es
out vec2 uv;
void main(){vec2 xy=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=xy;gl_Position=vec4(xy*2.-1.,0.,1.);}`;
const sheetFS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 pixel;
uniform sampler2D faces, depths;
uniform vec2 size, invClip;
uniform mat4 invP, eyeToWorld;
const vec3 blue=vec3(.10,.19,.76), red=vec3(.86,.12,.20), ochre=vec3(.92,.55,.08);
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
vec3 decode(vec2 rg){vec2 f=rg*2.-1.;vec3 n=vec3(f,1.-abs(f.x)-abs(f.y));float k=max(-n.z,0.);n.xy-=sign(n.xy)*k;return normalize(n);}
float hatchLine(float u, float width){float t=abs(fract(u)-.5);float a=clamp(fwidth(u)*.48,.025,.20);return 1.-smoothstep(width-a,width+a,t);}
float reciprocalDepth(vec2 q){return mix(invClip.x,invClip.y,texture(depths,q).x);}
float kind(vec4 data){return floor((data.a*255.+.5)/16.)-1.;}
bool tier(float k){return k==4.||k==5.;}
vec3 ink(float k){return k==6.?red:k==7.?ochre:blue;}
void main(){
 vec2 px=gl_FragCoord.xy, p=1./size; float sc=size.y/900.;
 vec2 wob=vec2(noise(uv*size/size.y*6.+11.3),noise(uv*size/size.y*6.+37.))-.5;
 vec2 q=uv+wob*2.*sc*p;
 vec2 dx=vec2(max(.83,1.15*sc)*p.x,0.),dy=vec2(0.,max(.83,1.15*sc)*p.y);
 vec4 mid=texture(faces,q), l=texture(faces,q-dx),r=texture(faces,q+dx),t=texture(faces,q+dy),b=texture(faces,q-dy);
 float z=texture(depths,q).x, iw=mix(invClip.x,invClip.y,z),d=1./iw;
 float wl=reciprocalDepth(q-dx),wr=reciprocalDepth(q+dx),wt=reciprocalDepth(q+dy),wb=reciprocalDepth(q-dy);
 float lap=(abs(wl+wr-2.*iw)+abs(wt+wb-2.*iw))/max(iw,.001);
 float edge=smoothstep(.065,.27,lap);
 edge=max(edge,smoothstep(.43,.9,length(decode(l.rg)-decode(r.rg))+length(decode(t.rg)-decode(b.rg))));
 float k=kind(mid), front=k, best=iw;
 // Keep the bowl silhouette, but let the area-filtered lips describe its
 // distant rows rather than outlining every change of normal at subpixel size.
 if(tier(k)&&tier(kind(l))&&tier(kind(r))&&tier(kind(t))&&tier(kind(b)))edge*=mix(1.,.22,smoothstep(18.,85.,d));
 if(wl>best){best=wl;front=kind(l);} if(wr>best){best=wr;front=kind(r);} if(wt>best){best=wt;front=kind(t);} if(wb>best){best=wb;front=kind(b);}
 // Only the notebook rules define empty space. Don't ink the edge of the ground disk.
 if((k<0.||k==2.) && (kind(l)<0.||kind(l)==2.) && (kind(r)<0.||kind(r)==2.) && (kind(t)<0.||kind(t)==2.) && (kind(b)<0.||kind(b)==2.))edge=0.;
 float marks=0.;
 if(k>=0. && z<1.){
  vec4 v=invP*vec4(q*2.-1.,z*2.-1.,1.);vec3 point=(eyeToWorld*vec4(v.xyz/v.w,1.)).xyz;
  vec3 a=abs(decode(mid.rg));vec2 st=a.y>max(a.x,a.z)?point.xz:(a.x>a.z?point.zy:point.xy);
  float spacing=max(.08,.16*exp2(floor(log2(max(.03125,.0165*d/.16)))));
  vec2 h=st/spacing;h+=.40*(noise(h*2.5)-.5);
  float h1=hatchLine(dot(h,vec2(-.7071,.7071)),.085),h2=hatchLine(dot(h,vec2(-.7071,-.7071))/1.15,.085),h3=hatchLine(dot(h,vec2(-.9659,.2588))/.70,.085);
  float shade=mid.b;
  marks=max(h1*(1.-smoothstep(.50,.64,shade)),h2*(1.-smoothstep(.32,.42,shade)));
  marks=max(marks,h3*(1.-smoothstep(.14,.24,shade)));
  marks=max(marks,.9*(1.-smoothstep(.00,.12,shade)));
  marks*=.72*mix(1.,.34,smoothstep(14.,120.,d));
  if(k==1.){ // Light pen joints, only visible up close to the actual stone.
   vec2 brick=vec2(st.x/1.75+mod(floor(st.y/.74),2.)*.5,st.y/.74);
   marks=max(marks,.125*max(hatchLine(brick.x+.5,.005),hatchLine(brick.y+.5,.006))*(1.-smoothstep(12.,42.,d)));
  }
  if(k==3.){vec2 grain=st*4.;float g=hash(floor(grain));marks=.11*(1.-smoothstep(.04,.13,length(fract(grain)-vec2(g,.41))))*(1.-smoothstep(18.,66.,d));}
  if(k==4.) marks=max(marks,.85*mod(floor(mid.a*255.+.5),16.)/15.);
  if(k>=6.) marks=k==9.?.51:k==8.?.58:.95;
 }
 float grain=noise(px*.8)*.6+noise(px*.17)*.4;
 vec3 page=vec3(.965,.955,.905)*(.95+.06*grain);
 float ls=size.y/13.5, ruled=abs(mod(px.y+.5*ls,ls)-.5*ls);
 page=mix(page,vec3(.58,.70,.92),.50*(1.-smoothstep(max(.32,.50*sc),max(.85,1.7*sc),ruled)));
 page=mix(page,vec3(.92,.48,.55),.55*(1.-smoothstep(max(.40,.90*sc),max(1.,2.3*sc),abs(px.x-.07*size.x))));
 vec3 color=mix(page,ink(k),marks);
 float distanceInk=mix(1.,.48,smoothstep(30.,220.,1./best));
 color=mix(color,ink(front)*.92,min(1.,edge*(.75+.35*noise(px*.35)))*distanceInk);
 pixel=vec4(color,1.);
}`;

function program(gl, vertex, fragment) {
  const shaders = [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ].map(([type, src]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(s) || 'Ink shader rejected');
    return s;
  });
  const prog = gl.createProgram();
  shaders.forEach((s) => gl.attachShader(prog, s));
  gl.linkProgram(prog);
  shaders.forEach((s) => gl.deleteShader(s));
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(prog) || 'Ink program rejected');
  return prog;
}
export function glInk(canvas, batches) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    stencil: false,
    antialias: false,
    powerPreference: 'high-performance',
  });
  if (!gl) throw new Error('WebGL 2 not available');
  const geo = program(gl, geometryVS, geometryFS),
    sheet = program(gl, sheetVS, sheetFS);
  const uVP = gl.getUniformLocation(geo, 'vp'),
    u = {};
  for (const k of ['faces', 'depths', 'size', 'invClip', 'invP', 'eyeToWorld'])
    u[k] = gl.getUniformLocation(sheet, k);
  const allocBuffer = (data) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  };
  const buffers = new Map();
  const draws = batches.map((batch) => {
    const { geom, instances } = batch,
      vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    let shared = buffers.get(geom);
    if (!shared) {
      shared = ['position', 'normal', 'paperProps'].map((k) => allocBuffer(geom.attributes[k].array));
      buffers.set(geom, shared);
    }
    shared.forEach((buffer, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0);
    });
    allocBuffer(instances);
    for (let k = 0; k < 4; k++) {
      gl.enableVertexAttribArray(3 + k);
      gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, 64, 16 * k);
      gl.vertexAttribDivisor(3 + k, 1);
    }
    return { ...batch, vao, vertices: geom.attributes.position.count };
  });
  const empty = gl.createVertexArray(),
    fbo = gl.createFramebuffer();
  function tex() {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  }
  const ink = tex(),
    depth = tex(),
    visible = visibility();
  let width = 0,
    height = 0,
    calls = 0,
    worldTriangles = 0;
  gl.useProgram(sheet);
  gl.uniform1i(u.faces, 0);
  gl.uniform1i(u.depths, 1);
  return {
    name: 'WebGL ink',
    resize(w, h, quality = 1) {
      const dpr = quality * Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1500000 / (w * h)));
      const x = Math.max(2, Math.round(w * dpr)),
        y = Math.max(2, Math.round(h * dpr));
      if (x === width && y === height) return;
      width = canvas.width = x;
      height = canvas.height = y;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, ink);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, x, y, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.DEPTH_COMPONENT24,
        x,
        y,
        0,
        gl.DEPTH_COMPONENT,
        gl.UNSIGNED_INT,
        null,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ink, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw new Error('Incomplete ink buffer');
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    draw(camera) {
      if (gl.isContextLost()) throw new Error('WebGL context lost');
      const { vp, frustum } = visible(camera);
      calls = worldTriangles = 0;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, width, height);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clearColor(0.5, 0.5, 1, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(geo);
      gl.uniformMatrix4fv(uVP, false, vp.elements);
      for (const b of draws) {
        if (!frustum.intersectsSphere(b.bounds)) continue;
        gl.bindVertexArray(b.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, b.vertices, b.count);
        calls++;
        worldTriangles += (b.vertices / 3) * b.count;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(sheet);
      gl.bindVertexArray(empty);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, ink);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.uniform2f(u.size, width, height);
      gl.uniform2f(u.invClip, 1 / camera.near, 1 / camera.far);
      gl.uniformMatrix4fv(u.invP, false, camera.projectionMatrixInverse.elements);
      gl.uniformMatrix4fv(u.eyeToWorld, false, camera.matrixWorld.elements);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      calls++;
    },
    stats: () => ({ width, height, calls, worldTriangles }),
  };
}
