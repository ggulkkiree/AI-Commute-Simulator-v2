# 길에 다니는 3D 자동차 (Blender 5.x, 창 없이 실행)
#   & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --factory-startup --python scripts/blender/build_cars3d.py -- public/models/cars.glb [--fast]
#   python scripts/blender/pack_glb.py public/models/cars.glb
# - 모양은 car_shapes.py, 칠은 paint_cars.py. 앞 = 블렌더 -X = three.js -X, 바퀴는 wheel 하나를 게임에서 네 번 씀
# - 이름: hatch, sedan, van, truck, wheel, taxi(지붕 표시등) → src/scenes/street3d/cars.js 와 맞춤
import bpy
import bmesh
import math
import os
import sys
import numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from car_shapes import KINDS, Shape  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, FAST = os.path.abspath(ARGS[0]), '--fast' in ARGS
SPLIT = .625
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
MATS = {}
for n in ('skin', 'rubber', 'rim', 'dark', 'plate', 'box', 'sign', 'part'):
    MATS[n] = bpy.data.materials.new(n)


class Part:
    def __init__(self, name):
        self.name, self.v, self.f, self.m, self.uv, self.n, self.mats = name, [], [], [], [], 0, []

    def add(self, verts, faces, m, uv=None):
        verts = np.asarray(verts, float).reshape(-1, 3)
        if m not in self.mats:
            self.mats.append(m)
        self.v.append(verts)
        self.uv.append(np.zeros((len(verts), 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2))
        for f in faces:
            self.f.append(tuple(int(i) + self.n for i in f))
            self.m.append(self.mats.index(m))
        self.n += len(verts)

    def sheet(self, pts, m, uv=None, flip=False):
        a, b = pts.shape[:2]
        q = [(i * b + k, i * b + k + 1, (i + 1) * b + k + 1, (i + 1) * b + k) for i in range(a - 1) for k in range(b - 1)]
        self.add(pts, [f[::-1] for f in q] if flip else q, m, uv)

    def bm(self, bm, m, at=None):
        if at is not None:
            bm.transform(at)
        bm.verts.index_update()
        self.add([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], m)
        bm.free()

    def box(self, size, at, m, r=.03, seg=3):
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        bmesh.ops.scale(b, verts=b.verts, vec=size)
        if r:
            bmesh.ops.bevel(b, geom=list(b.edges), offset=min(r, min(size) * .48), segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        self.bm(b, m, Matrix.Translation(at))

    def ball(self, at, scale, m, seg=16):
        b = bmesh.new()
        bmesh.ops.create_uvsphere(b, u_segments=seg, v_segments=seg // 2 + 2, radius=1)
        self.bm(b, m, Matrix.Translation(at) @ Matrix.Diagonal((*scale, 1)))

    def lathe(self, profile, m, y0=0., seg=40, flip=False):
        """(반지름, y) 옆모습을 y축 둘레로 돌림"""
        pts = np.array([[(r * math.cos(a), y0 + h, r * math.sin(a)) for r, h in profile] for a in (math.tau * k / seg for k in range(seg + 1))])
        self.sheet(pts, m, None, flip)

    def build(self, sharp=40):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(np.concatenate(self.v).tolist(), [], self.f)
        for m in self.mats:
            me.materials.append(MATS[m])
        for p, k in zip(me.polygons, self.m):
            p.material_index, p.use_smooth = k, True
        idx = np.empty(len(me.loops), int)
        me.loops.foreach_get('vertex_index', idx)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.concatenate(self.uv)[idx].ravel())
        me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.ones(len(me.vertices) * 4))
        me.validate()
        b = bmesh.new()                                    # 면이 모두 바깥을 보게 (안팎이 뒤집히면 반대편 속이 보임)
        b.from_mesh(me)
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        b.to_mesh(me)
        b.free()
        me.set_sharp_from_angle(angle=math.radians(sharp))
        o = bpy.data.objects.new(self.name, me)
        bpy.context.collection.objects.link(o)
        return o


def car(kind):
    S, p = Shape(kind), Part(kind)
    k = S.k
    U = np.unique(np.concatenate([np.linspace(0, 1, 40), np.linspace(0, .06, 8), np.linspace(.94, 1, 8)]))
    V = np.linspace(0, 1, 65)
    g = np.array([np.stack(np.broadcast_arrays(*S.body(u, V)), -1) for u in U])
    uv = np.stack([np.repeat(U[:, None], 65, 1), 1 - np.repeat(V[None], len(U), 0) * SPLIT], -1)
    p.sheet(g, 'skin', uv, True)
    for i, fl in ((0, False), (-1, True)):                 # 앞뒤 끝 막기
        c = g[i].mean(0)
        n = len(V)
        f = [(n, j, j + 1) for j in range(n - 1)]
        p.add(np.concatenate([g[i], c[None]]), [q[::-1] for q in f] if fl else f, 'skin', np.concatenate([uv[i], uv[i][32:33]]))
    U = np.concatenate([np.linspace(0, .72, 9), np.linspace(.76, 1, 8)])
    V = np.linspace(0, 1, 73)
    g = np.array([np.stack(np.broadcast_arrays(*S.glass(u, V)), -1) for u in U])
    uv = np.stack([np.repeat(V[None], len(U), 0), (1 - SPLIT) * (1 - np.repeat(U[:, None], 73, 1))], -1)
    p.sheet(g, 'skin', uv, False)
    for w in k['wheels']:                                  # 바퀴 집 (안쪽 어두운 곳)
        for s in (-1, 1):
            y = s * float(S.half(w) if S.x0 < w < S.x1 else .84)
            p.lathe([(k['r'] + .07, y - s * .002), (k['r'] + .07, y - s * .30), (.0, y - s * .30)], 'dark', 0, 28, s < 0)
            m = p.v[-1]
            m[:, 0] += w
            m[:, 2] = np.maximum(m[:, 2] + k['r'], .22)
    for x in k['handles']:
        for s in (-1, 1):
            z = float(S.top(x)) - .115
            p.box((.17, .03, .028), (x, s * (float(S.half(x)) + .006), z), 'part', .012)
    x = float(S.front(S.zg + .10)) + .30                   # 옆거울
    for s in (-1, 1):
        w = float(S.side(S.zg + .12))
        if kind == 'truck':
            p.box((.10, .16, .30), (S.x0 + .20, s * (w + .19), 1.42), 'dark', .04)
            p.box((.04, .14, .04), (S.x0 + .24, s * (w + .06), 1.50), 'dark', .015)
        else:
            p.ball((x, s * (w + .13), S.zg + .165), (.085, .095, .068), 'part')
            p.box((.05, .10, .03), (x + .02, s * (w + .03), S.zg + .125), 'dark', .012)
    p.box((.012, .44, .10), (S.x0 - .004, 0, .50 if kind != 'truck' else .46), 'plate', .004)
    if kind == 'truck':
        p.box((3.02, 1.72, 1.62), (.92, 0, 1.52), 'box', .035)
        p.box((3.06, 1.76, .10), (.92, 0, .70), 'dark', .02)
        p.box((3.0, .60, .16), (.80, 0, .58), 'dark', .02)
        p.box((.05, 1.5, .10), (2.46, 0, .56), 'dark', .02)
        for s in (-1, 1):
            p.box((1.5, .03, .24), (.10, s * .80, .52), 'dark', .01)
            p.box((.03, .20, .10), (2.45, s * .70, .60), 'sign', .01)
    else:
        p.box((.012, .44, .10), (S.x1 + .002, 0, .62), 'plate', .004)
    return p


parts = [car(k) for k in KINDS]
w = Part('wheel')                                          # 반지름 1, 너비 .62, 바깥 = -y
t = [(.70, .26), (.78, .30), (.93, .30), (.985, .24), (1, .16)]
for q in (-.09, .09):
    pass
t += [(1, .07), (.975, .06), (.975, .02), (1, .01), (1, -.01), (.975, -.02), (.975, -.06), (1, -.07), (1, -.16), (.985, -.24), (.93, -.30), (.78, -.30), (.70, -.26)]
w.lathe(t, 'rubber', 0, 44, False)
w.lathe([(.72, -.255), (.70, -.27), (.66, -.262), (.645, -.20), (.63, -.12)], 'rim', 0, 44, True)
w.lathe([(.72, .20), (.0, .20)], 'dark', 0, 24, False)
w.lathe([(.64, -.10), (.0, -.10)], 'dark', 0, 24, True)
for i in range(5):                                         # 살 다섯 개
    a = math.tau * i / 5
    for d in (-.13, .13):
        c, s = math.cos(a + d), math.sin(a + d)
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        bmesh.ops.scale(b, verts=b.verts, vec=(.60, .10, .125))
        bmesh.ops.bevel(b, geom=list(b.edges), offset=.03, segments=2, affect='EDGES')
        w.bm(b, 'rim', Matrix.Rotation(-(a + d), 4, 'Y') @ Matrix.Translation((.37, -.20, 0)))
w.lathe([(.20, -.10), (.20, -.23), (.16, -.262), (.0, -.268)], 'rim', 0, 24, True)
parts.append(w)
t = Part('taxi')
t.box((.24, .62, .15), (0, 0, .075), 'sign', .05, 4)
parts.append(t)
objs = {p.name: p.build() for p in parts}


def shade(names):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 32
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.light_settings.distance = .8
    for o in objs.values():
        o.hide_render = True
    bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0))
    ground = bpy.context.object
    for n in names:
        o = objs[n]
        o.hide_render = False
        me = o.data
        ao = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = ao
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        a = np.empty(len(me.vertices) * 4)
        me.color_attributes['AO'].data.foreach_get('color', a)
        a = a.reshape(-1, 4)
        c = np.ones_like(a)
        c[:, :3] = .28 + .72 * np.clip(a[:, :1], 0, 1) ** .9
        me.color_attributes['Color'].data.foreach_set('color', c.ravel())
        me.color_attributes.remove(me.color_attributes['AO'])
        me.color_attributes.active_color_index = 0
        me.color_attributes.render_color_index = 0
        o.hide_render = True
    bpy.data.objects.remove(ground, do_unlink=True)
    for o in objs.values():
        o.hide_render = False


if not FAST:
    shade(KINDS)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                          export_materials='EXPORT', export_image_format='NONE', export_animations=False, export_cameras=False, export_lights=False)
print('TRIS', {n: sum(len(p.vertices) - 2 for p in o.data.polygons) for n, o in objs.items()})
print('SAVED', OUT, round(os.path.getsize(OUT) / 1024), 'KB')
