#!/usr/bin/env python3
"""Extract GLB accessors and embedded images into editable Three.js source data."""
import base64, json, pathlib, struct, sys, io
from PIL import Image, ImageEnhance, ImageFilter
src=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else pathlib.Path(__file__).resolve().parents[3]/'assets/grand_theft_auto_vi_-_jason_duval_model_rip.glb'
out=pathlib.Path(sys.argv[2]) if len(sys.argv)>2 else pathlib.Path(__file__).resolve().parents[1]/'source/model-data.js'
b=src.read_bytes()
magic,version,total=struct.unpack_from('<4sII',b,0)
if magic!=b'glTF' or version!=2 or total!=len(b): raise SystemExit('Input is not a well-formed GLB 2.0 file')
jo, jt=struct.unpack_from('<I4s',b,12)
if jt!=b'JSON': raise SystemExit('GLB JSON chunk missing')
doc=json.loads(b[20:20+jo]); off=20+jo; blen,btype=struct.unpack_from('<I4s',b,off)
if btype!=b'BIN\x00': raise SystemExit('GLB BIN chunk missing')
binbuf=b[off+8:off+8+blen]
ctype={5120:('b',1,'Int8Array'),5121:('B',1,'Uint8Array'),5122:('h',2,'Int16Array'),5123:('H',2,'Uint16Array'),5125:('I',4,'Uint32Array'),5126:('f',4,'Float32Array')}
width={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT2':4,'MAT3':9,'MAT4':16}
if any(a.get('sparse') for a in doc.get('accessors',[])): raise SystemExit('Sparse accessors need explicit conversion before continuing')
accessors=[]
for a in doc.get('accessors',[]):
    fmt,bytesize,jsname=ctype[a['componentType']]; comps=width[a['type']]
    values=b''
    if 'bufferView' in a:
        view=doc['bufferViews'][a['bufferView']]; stride=view.get('byteStride',comps*bytesize)
        start=view.get('byteOffset',0)+a.get('byteOffset',0)
        parts=[]
        for i in range(a['count']):
            parts.append(binbuf[start+i*stride:start+i*stride+comps*bytesize])
        values=b''.join(parts)
    accessors.append({'type':a['type'],'componentType':a['componentType'],'jsType':jsname,'count':a['count'],'components':comps,'normalized':a.get('normalized',False),'min':a.get('min'),'max':a.get('max'),'data':base64.b64encode(values).decode('ascii')})
images=[]; ink_washes=[]
def make_ink_wash(raw):
    image=Image.open(io.BytesIO(raw)).convert('RGBA')
    image.thumbnail((256,256),Image.Resampling.LANCZOS)
    alpha=image.getchannel('A')
    rgb=image.convert('RGB')
    gray=ImageEnhance.Color(rgb).enhance(.55)
    # Preserve the source's local color blocks, but soften photographic microtexture into paper wash.
    paper=Image.new('RGB',gray.size,(238,229,204))
    wash=Image.blend(gray,paper,.20).filter(ImageFilter.GaussianBlur(.75))
    wash=ImageEnhance.Contrast(wash).enhance(.86)
    wash.putalpha(alpha)
    out=io.BytesIO();wash.save(out,format='PNG',optimize=True)
    return out.getvalue()
for im in doc.get('images',[]):
    if 'bufferView' not in im: raise SystemExit('External image URI is not expected in embedded GLB')
    v=doc['bufferViews'][im['bufferView']]; raw=binbuf[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
    images.append({'name':im.get('name',''),'mimeType':im['mimeType'],'data':base64.b64encode(raw).decode('ascii')})
    ink_washes.append({'name':im.get('name',''),'mimeType':'image/png','data':base64.b64encode(make_ink_wash(raw)).decode('ascii')})
# Avoid retaining original bufferViews/buffer byte layout: the representation is now per-accessor code data.
doc.pop('buffers',None); doc.pop('bufferViews',None)
doc['accessors']=accessors
payload={'source':str(src.name),'sha256':__import__('hashlib').sha256(b).hexdigest(),'gltf':doc,'images':images,'inkWashImages':ink_washes}
out.parent.mkdir(parents=True,exist_ok=True)
out.write_text('/* Generated from the supplied GLB. Editable source data; runtime does not parse/load a GLB. */\nexport const characterSource = '+json.dumps(payload,separators=(',',':'))+';\n')
print(f'{src.name}: {len(doc.get("nodes",[]))} nodes, {len(doc.get("meshes",[]))} meshes, {len(accessors)} accessors, {len(images)} embedded images')
print(f'Wrote {out} ({out.stat().st_size:,} bytes); source SHA-256 {payload["sha256"]}')
