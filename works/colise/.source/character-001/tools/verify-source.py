#!/usr/bin/env python3
"""Verify extracted accessor payloads exactly match the supplied GLB binary."""
import base64,hashlib,json,pathlib,struct
root=pathlib.Path(__file__).resolve().parents[1]
glb=root.parents[1]/'assets/grand_theft_auto_vi_-_jason_duval_model_rip.glb'
source=root/'source/model-data.js'
b=glb.read_bytes(); magic,version,total=struct.unpack_from('<4sII',b,0)
assert magic==b'glTF' and version==2 and total==len(b)
jlen,jtype=struct.unpack_from('<I4s',b,12); assert jtype==b'JSON'
doc=json.loads(b[20:20+jlen]); pos=20+jlen; blen,btype=struct.unpack_from('<I4s',b,pos); assert btype==b'BIN\0'; buf=b[pos+8:pos+8+blen]
payload=json.loads(source.read_text().split(' = ',1)[1].rstrip(' ;\n'))
assert payload['sha256']==hashlib.sha256(b).hexdigest()
assert len(payload['gltf']['accessors'])==len(doc['accessors'])
for i,(old,new) in enumerate(zip(doc['accessors'],payload['gltf']['accessors'])):
    view=doc['bufferViews'][old['bufferView']]; comp={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[old['componentType']]
    count={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[old['type']]
    stride=view.get('byteStride',comp*count); start=view.get('byteOffset',0)+old.get('byteOffset',0)
    exact=b''.join(buf[start+k*stride:start+k*stride+comp*count] for k in range(old['count']))
    assert base64.b64decode(new['data'])==exact, f'accessor {i} differs'
for i,im in enumerate(doc['images']):
    view=doc['bufferViews'][im['bufferView']]; exact=buf[view.get('byteOffset',0):view.get('byteOffset',0)+view['byteLength']]
    assert base64.b64decode(payload['images'][i]['data'])==exact, f'image {i} differs'
print('PASS: all',len(doc['accessors']),'accessors and',len(doc['images']),'embedded images byte-match the original GLB.')
print('PASS: original SHA-256',payload['sha256'])
print('PASS: meshes',len(doc['meshes']),'joints',len(doc['skins'][0]['joints']),'clips',len(doc.get('animations',[])))
