# 3D 모형 파일을 가볍게: 방향·색·그림 자리를 작은 수로 바꿈 (보이는 모습은 그대로, 크기는 절반쯤)
#   python scripts/blender/pack_glb.py public/models/bus.glb [더 있으면 이어서]
# three.js의 GLTFLoader가 그대로 읽음 (KHR_mesh_quantization)
import json
import os
import struct
import sys
import numpy as np

KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read(path):
    raw = open(path, 'rb').read()
    n = struct.unpack_from('<I', raw, 12)[0]
    return json.loads(raw[20:20 + n]), raw[20 + n + 8:]


def array(g, data, i):
    a = g['accessors'][i]
    v = g['bufferViews'][a['bufferView']]
    t, w = KIND[a['componentType']], WIDE[a['type']]
    at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    step = v.get('byteStride', 0) or np.dtype(t).itemsize * w
    if step == np.dtype(t).itemsize * w:
        return np.frombuffer(data, t, a['count'] * w, at).reshape(-1, w)
    return np.stack([np.frombuffer(data, t, w, at + k * step) for k in range(a['count'])])


def pack(path):
    g, data = read(path)
    before = os.path.getsize(path)
    out, views, accessors, seen = bytearray(), [], [], {}

    def put(arr, comp, kind, norm, target, more=None):
        while len(out) % 4:
            out.append(0)
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': arr.nbytes, **({'byteStride': arr.strides[0]} if target == 34962 else {}), 'target': target})
        out.extend(arr.tobytes())
        accessors.append({'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr), 'type': kind, **({'normalized': True} if norm else {}), **(more or {})})
        return len(accessors) - 1

    for mesh in g['meshes']:
        for p in mesh['primitives']:
            new = {}
            for k, i in p['attributes'].items():
                if (k, i) not in seen:
                    a = array(g, data, i)
                    if k == 'POSITION':
                        a = a.astype(np.float32)
                        r = put(a, 5126, 'VEC3', False, 34962, {'min': a.min(0).tolist(), 'max': a.max(0).tolist()})
                    elif k == 'NORMAL':
                        q = np.zeros((len(a), 4), np.int8)
                        q[:, :3] = np.round(np.clip(a, -1, 1) * 127)
                        r = put(q, 5120, 'VEC3', True, 34962)
                    elif k.startswith('COLOR'):
                        t = g['accessors'][i]['componentType']
                        f = a.astype(float) / {5126: 1, 5123: 65535, 5121: 255}[t]
                        q = np.full((len(a), 4), 255, np.uint8)
                        q[:, :3] = np.round(np.clip(f[:, :3], 0, 1) * 255)
                        r = put(q, 5121, 'VEC4', True, 34962)
                    elif k.startswith('TEXCOORD'):
                        r = put(np.round(np.clip(a, 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', True, 34962)
                    else:
                        continue
                    seen[(k, i)] = r
                new[k] = seen[(k, i)]
            p['attributes'] = new
            i = p['indices']
            if ('index', i) not in seen:
                a = array(g, data, i).ravel()
                small = a.max() < 65535
                seen[('index', i)] = put(a.astype(np.uint16 if small else np.uint32), 5123 if small else 5125, 'SCALAR', False, 34963)
            p['indices'] = seen[('index', i)]
    while len(out) % 4:
        out.append(0)
    g['accessors'], g['bufferViews'], g['buffers'] = accessors, views, [{'byteLength': len(out)}]
    for k in ('extensionsUsed', 'extensionsRequired'):
        g[k] = sorted({*g.get(k, []), 'KHR_mesh_quantization'})
    js = json.dumps(g, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(out)))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
    print(os.path.basename(path), round(before / 1024), '→', round(os.path.getsize(path) / 1024), 'KB')


for f in sys.argv[1:]:
    pack(f)
