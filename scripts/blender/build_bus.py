# 정류장으로 들어오는 3D 버스 (Blender 5.x, 창 없이 실행)
#   & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --factory-startup --python scripts/blender/build_bus.py -- public/models/bus.glb [--fast] [--look <그림 폴더>]
# - 모두 식으로 직접 만든 모형 (바깥 모형·상표 없음). 앞 = 블렌더 -Y = three.js +Z, 문이 있는 오른쪽 = -X
# - 차체 겉면은 (둘레 u, 높이 z) 두 수로 정한 면 하나. u = 앞 가운데가 0, 문 쪽이 +, 운전석 쪽이 - (m)
#   창·등·범퍼·전광판은 모두 그 면 위의 자리(u, z)로 붙임 → 둥근 모서리에서도 딱 맞음
# - 칠(노선 색, 줄무늬, 글자)은 그 면을 펼친 그림 bus-<노선 종류>.webp (scripts/blender/paint_bus.py)
# - 이름: body, wheel_*, door_*, wiper_*, 재질 led/ledside/blink_r/blink_l/head/brake → src/scenes/bus3d/busModel.js 와 맞춤
import bpy
import bmesh
import json
import math
import os
import sys
import numpy as np
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['bus.glb']
OUT = os.path.abspath(ARGS[0])
LOOK = os.path.abspath(ARGS[ARGS.index('--look') + 1]) if '--look' in ARGS else None
FAST = '--fast' in ARGS    # 그늘 굽기와 미리보기를 거칠게 (고치면서 볼 때)

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

# ── 크기 (m) ──
L, W = 10.6, 2.49
HALF = W / 2
RF, RR = .36, .22          # 앞·뒤 모서리 둥글기 (위에서 본)
BULGE = .13                # 앞면이 가운데로 볼록한 만큼
ZR, ZT = 2.86, 3.12        # 지붕이 둥글어지기 시작하는 높이, 지붕 높이
Y_FRONT, Y_REAR = -L / 2 + 2.62, -L / 2 + 2.62 + 5.3   # 앞바퀴·뒷바퀴
R_TIRE, R_ARCH = .475, .57
P1 = HALF - RF
P2 = P1 + RF * math.pi / 2
P3 = P2 + L - RF - RR
P4 = P3 + RR * math.pi / 2
P5 = P4 + HALF - RR


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def plan(u):
    s, a = np.where(np.asarray(u) < 0, -1., 1.), np.abs(u)
    x = np.where(a <= P1, a, 0.)
    y = np.full_like(a, -L / 2)
    m = (a > P1) & (a <= P2)
    t = (a - P1) / RF
    x = np.where(m, P1 + RF * np.sin(t), x)
    y = np.where(m, -L / 2 + RF * (1 - np.cos(t)), y)
    m = (a > P2) & (a <= P3)
    x = np.where(m, HALF, x)
    y = np.where(m, -L / 2 + RF + (a - P2), y)
    m = (a > P3) & (a <= P4)
    t = (a - P3) / RR
    x = np.where(m, HALF - RR * (1 - np.cos(t)), x)
    y = np.where(m, L / 2 - RR + RR * np.sin(t), y)
    m = a > P4
    x = np.where(m, HALF - RR - (a - P4), x)
    y = np.where(m, L / 2, y)
    y = y + BULGE * (x / HALF) ** 2 * (L / 2 - y) / L
    return -s * x, y


def u_at(y):
    """옆면에서 앞뒤 자리 y인 곳의 둘레 u (문 쪽 +)"""
    y0 = (y - BULGE / 2) / (1 - BULGE / L)
    return P2 + y0 + L / 2 - RF


def _place(u, z):
    x, y = plan(u)
    t = np.clip((z - ZR) / (ZT - ZR), 0, 1)
    d = .045 * smooth((z - 1.1) / 1.6) + (ZT - ZR) * 1.05 * (1 - np.sqrt(np.maximum(0, 1 - t * t)))
    x = x * (HALF - d) / HALF
    y = y * (L / 2 - d) / (L / 2)
    rake = .17 * smooth((z - .9) / 2.1)               # 앞 유리가 뒤로 눕는 만큼
    y = y + rake * smooth((-L / 2 + 1.9 - y) / 1.9)
    return np.stack([x, y, np.broadcast_to(z, np.shape(x))], -1).astype(float)


def S(u, z, off=0.):
    """겉면 위의 점 (off = 바깥으로 띄우는 거리)"""
    u, z = np.broadcast_arrays(np.asarray(u, float), np.asarray(z, float))
    p = _place(u, z)
    e = 1e-3
    du = _place(u + e, z) - _place(u - e, z)
    dz = _place(u, np.minimum(z + e, ZT - 1e-4)) - _place(u, np.minimum(z - e, ZT - 3e-3))
    n = np.cross(dz, du)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    return p + n * np.asarray(off, float)[..., None]


# ── 펼친 그림(칠)에서의 자리: 앞은 촘촘하게 ──
U_FRONT = 1.75
FRONT_SHARE = .30


def tex_u(u):
    """밖에서 보면 u가 커지는 쪽이 왼쪽 → 그림이 바로 보이게 가로를 뒤집음"""
    a = np.abs(u)
    v = np.where(a < U_FRONT, a / U_FRONT * FRONT_SHARE, FRONT_SHARE + (a - U_FRONT) / (P5 - U_FRONT) * (1 - FRONT_SHARE)) / 2
    return .5 - np.where(np.asarray(u) < 0, -v, v)


def tex_v(z):
    return (z - .28) / (ZT - .28)


# ── 재질 ──
def lin(h):
    h = h.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)
    return (*out, 1.)


MATS = {}


def mat(name, color='#ffffff', rough=.5, metal=0., coat=0., emit=0., alpha=1., vcol=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .06
    b.inputs['Alpha'].default_value = alpha
    if emit:
        b.inputs['Emission Color'].default_value = lin(color)
        b.inputs['Emission Strength'].default_value = emit
    MATS[name] = m
    return m


mat('paint', '#2b62d9', .38, 0, 1)
mat('black', '#14171b', .16, 0, .6)          # 반들거리는 검은 유리 테두리
mat('plastic', '#3a3f46', .55)               # 범퍼·고무 띠
mat('rubber', '#1b1d20', .9)
mat('steel', '#c3c8cd', .32, .75)
mat('dark', '#0c0d0f', .95)
mat('glass', '#0e1a20', .04, 0, 0, 0, .46)   # 안이 비치는 짙은 유리
mat('mirror', '#dfe8ee', .04, 1)
mat('lens', '#eef4f8', .05, .1, 1)
mat('head', '#fff3d2', .2, 0, 0, 1.6)
mat('blink_r', '#ff9a1f', .25, 0, .6, .35)
mat('blink_l', '#ff9a1f', .25, 0, .6, .35)
mat('brake', '#e4281f', .25, 0, .6, .3)
mat('marker', '#ffa733', .3, 0, .4, .5)
mat('drl', '#ffffff', .3, 0, 0, 1.)
mat('badge', '#ffc93c', .4)
mat('plate', '#f3c22e', .5)
mat('led', '#101215', .4, 0, 0, 0)
mat('ledside', '#101215', .4, 0, 0, 0)
mat('inside', '#ffffff', .85)                # 안쪽: 꼭짓점 색
mat('roofbox', '#e9ecef', .5)
mat('liner', '#d9dcd8', .9)


class Part:
    """꼭짓점과 면을 모아 물체 하나로"""

    def __init__(self, name, origin=(0, 0, 0)):
        self.name, self.origin = name, np.array(origin, float)
        self.v, self.f, self.m, self.uv, self.c, self.n = [], [], [], [], [], 0
        self.mats = []

    def add(self, verts, faces, m, uv=None, color=None):
        verts = np.asarray(verts, float).reshape(-1, 3)
        if m not in self.mats:
            self.mats.append(m)
        k = self.mats.index(m)
        self.v.append(verts)
        self.uv.append(np.zeros((len(verts), 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2))
        self.c.append(np.tile(np.array(lin(color or '#ffffff')), (len(verts), 1)))
        for f in faces:
            self.f.append(tuple(int(i) + self.n for i in f))
            self.m.append(k)
        self.n += len(verts)
        return self

    def grid(self, pts, m, uv=None, color=None, flip=False, skip=None, closed=False):
        """pts[i][k]: i = 둘레, k = 높이"""
        pts = np.asarray(pts, float)
        a, b = pts.shape[:2]
        faces = []
        for i in range(a if closed else a - 1):
            j = (i + 1) % a
            for k in range(b - 1):
                if skip is not None and skip(i, k):
                    continue
                q = (i * b + k, i * b + k + 1, j * b + k + 1, j * b + k)
                faces.append(q[::-1] if flip else q)
        return self.add(pts.reshape(-1, 3), faces, m, None if uv is None else np.asarray(uv).reshape(-1, 2), color)

    def solid(self, bm, m, color=None, at=None):
        """bmesh 도형 더하기"""
        if at is not None:
            bm.transform(at)
        bm.verts.ensure_lookup_table()
        bm.verts.index_update()
        self.add([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], m, None, color)
        bm.free()
        return self

    def box(self, size, at, m, r=.03, color=None, rot=None, seg=3):
        """가운데가 at인 둥근 상자"""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, verts=bm.verts, vec=size)
        r = min(r, min(size) * .48)
        if r > .001:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        t = Matrix.Translation(at)
        if rot:
            for ang, ax in zip(rot, 'XYZ'):
                t = t @ Matrix.Rotation(math.radians(ang), 4, ax)
        return self.solid(bm, m, color, t)

    def ball(self, r, at, m, scale=(1, 1, 1), color=None, seg=20):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 2, radius=r)
        return self.solid(bm, m, color, Matrix.Translation(at) @ Matrix.Diagonal((*scale, 1)))

    def tube(self, points, r, m, color=None, seg=10, caps=True):
        """점들을 잇는 둥근 막대"""
        P = [Vector(p) for p in points]
        rings, up = [], None
        for i, p in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            if up is None:
                up = Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))
            x = d.cross(up).normalized()
            up = x.cross(d).normalized()
            rings.append([p + (x * math.cos(a) + up * math.sin(a)) * r for a in (math.tau * k / seg for k in range(seg))])
        verts = [v[:] for ring in rings for v in ring]
        faces = [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for i in range(len(P) - 1) for k in range(seg)]
        if caps:
            faces += [tuple(range(seg))[::-1], tuple(range((len(P) - 1) * seg, len(P) * seg))]
        return self.add(verts, faces, m, None, color)

    def lathe(self, profile, m, at=(0, 0, 0), seg=48, color=None, axis='X', flip=False):
        """(반지름, 축 방향) 옆모습을 돌려 만든 것"""
        pts = []
        for k in range(seg):
            a = math.tau * k / seg
            row = []
            for r, h in profile:
                q = (h, r * math.cos(a), r * math.sin(a)) if axis == 'X' else (r * math.cos(a), r * math.sin(a), h)
                row.append(np.array(q) + at)
            pts.append(row)
        return self.grid(pts, m, None, color, flip, closed=True)

    def build(self, sharp=38):
        me = bpy.data.meshes.new(self.name)
        v = np.concatenate(self.v) - self.origin
        me.from_pydata(v.tolist(), [], self.f)
        for m in self.mats:
            me.materials.append(MATS[m])
        for p, k in zip(me.polygons, self.m):
            p.material_index = k
            p.use_smooth = True
        uv = np.concatenate(self.uv)
        idx = np.empty(len(me.loops), int)
        me.loops.foreach_get('vertex_index', idx)
        layer = me.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', uv[idx].ravel())
        col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        col.data.foreach_set('color', np.concatenate(self.c).ravel())
        me.validate()
        me.update()
        me.set_sharp_from_angle(angle=math.radians(sharp))
        o = bpy.data.objects.new(self.name, me)
        o.location = self.origin
        bpy.context.collection.objects.link(o)
        return o


body = Part('body')


# ── 겉면에 붙이는 조각들 ──
def sheet(part, u0, u1, z0, z1, off, m, nu=None, uv=False, edge=.012):
    """겉면 위의 네모 조각 (가장자리를 안으로 접어 두께가 있어 보이게)"""
    nu = nu or max(2, int(abs(u1 - u0) / .07) + 1)
    us = np.linspace(u0, u1, nu)
    nz = max(2, int(abs(z1 - z0) / .25) + 2)
    zs = np.linspace(z0, z1, nz)
    U, Z = np.meshgrid(us, zs, indexing='ij')
    q = np.stack([(U - u0) / (u1 - u0), (Z - z0) / (z1 - z0)], -1) if uv else np.stack([tex_u(U), tex_v(Z)], -1)
    if u1 < u0 or (uv and u0 > u1):
        pass
    part.grid(S(U, Z, np.full(U.shape, off)), m, q)
    if edge:
        lo = off - edge
        for zz, fl in ((z0, True), (z1, False)):
            part.grid(np.stack([S(us, zz, np.full(nu, off)), S(us, zz, np.full(nu, lo))], 1), m, None, None, fl)
        for uu, fl in ((u0, False), (u1, True)):
            part.grid(np.stack([S(uu, zs, np.full(nz, off)), S(uu, zs, np.full(nz, lo))], 1), m, None, None, fl)


def round_poly(points, r, n=7):
    """모서리를 둥글린 다각형 둘레 (points = [(u, z)], 시계 반대 방향)"""
    out = []
    P = [np.array(p, float) for p in points]
    for i, p in enumerate(P):
        a, b = P[i - 1] - p, P[(i + 1) % len(P)] - p
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        k = min(r, la * .48, lb * .48)
        s, e = p + a / la * k, p + b / lb * k
        for t in np.linspace(0, 1, n):
            out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e)
    return np.array(out)


def blob(part, ring, off, m, dome=0., loops=4, edge=.015, color=None):
    """겉면 위의 볼록한 조각 (둘레 = ring). dome = 가운데가 더 나온 만큼"""
    c = ring.mean(0)
    pts = []
    for q in ring:
        row = [c + (q - c) * t for t in np.linspace(0, 1, loops + 1)[1:]]
        h = [off + dome * (1 - t * t) for t in np.linspace(0, 1, loops + 1)[1:]]
        row.append(q)
        h.append(off - edge)
        row = np.array(row)
        pts.append(S(row[:, 0], row[:, 1], np.array(h)))
    pts = np.array(pts)
    n, k = pts.shape[:2]
    mid = S(c[0], c[1], off + dome).reshape(1, 3)
    far = np.abs(ring - c).max()                           # 둥근 등의 그림 자리 (가운데 = .5, .5)
    uv = [[.5 - (q[0] - c[0]) / far * t * .5, .5 + (q[1] - c[1]) / far * t * .5] for q in ring for t in [*np.linspace(0, 1, loops + 1)[1:], 1]] + [[.5, .5]]
    faces = [(n * k, i * k, ((i + 1) % n) * k) for i in range(n)]
    faces += [(i * k + j, i * k + j + 1, ((i + 1) % n) * k + j + 1, ((i + 1) % n) * k + j) for i in range(n) for j in range(k - 1)]
    # 둘레 방향에 따라 앞뒤가 바뀌지 않게
    area = 0.
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        area += a[0] * b[1] - a[1] * b[0]
    if area > 0:
        faces = [f[::-1] for f in faces]
    part.add(np.concatenate([pts.reshape(-1, 3), mid]), faces, m, uv, color)


def circle(u, z, r, n=28):
    return np.array([(u + r * math.cos(math.tau * k / n), z + r * math.sin(math.tau * k / n)) for k in range(n)])


# ── 차체 ──
DOOR_F = (P2 + .10, P2 + .10 + 1.24)                       # 앞문 자리 (둘레 u)
DOOR_M = (u_at(Y_FRONT + 1.55), u_at(Y_FRONT + 1.55) + 1.34)  # 가운데 문 자리
SILL = .36
FRONT_GLASS = 1.13                                         # 앞 유리 반 너비 (u)


def z_bottom(u):
    y = plan(np.array([abs(u)]))[1][0]
    if abs(u) > P2 and abs(u) < P3:
        for w in (Y_FRONT, Y_REAR):
            if abs(y - w) < R_ARCH:
                return max(.33, R_TIRE + math.sqrt(R_ARCH ** 2 - (y - w) ** 2))
    return .33


def levels(u):
    """[아래 끝, 창 아래, 창 위, 전광판 위(앞) , 지붕 시작]"""
    side = float(smooth((abs(u) - FRONT_GLASS) / .5))
    back = float(smooth((abs(u) - (P3 - .1)) / .3))
    g0 = 1.03 + .12 * side + .18 * back
    g1 = 2.45 - .10 * side - .06 * back
    return [z_bottom(u), g0, g1, 2.86 - .36 * side - .02, ZR]


us = set()
for a, b, st in ((0, P1, .1), (P1, P2, RF * math.pi / 2 / 9), (P2, P3, .3), (P3, P4, RR * math.pi / 2 / 7), (P4, P5, .2)):
    us.update(np.linspace(a, b, max(2, round((b - a) / st) + 1)).round(5))
for w in (Y_FRONT, Y_REAR):
    for a in np.linspace(-90, 90, 27):
        us.add(round(float(u_at(w + R_ARCH * math.sin(math.radians(a)) * .99999)), 5))
us.update((FRONT_GLASS, round(DOOR_F[0], 5), round(DOOR_F[1], 5), round(DOOR_M[0], 5), round(DOOR_M[1], 5)))
half_us = sorted(us)
clean = [half_us[0]]
must = {FRONT_GLASS, round(DOOR_F[0], 5), round(DOOR_F[1], 5), round(DOOR_M[0], 5), round(DOOR_M[1], 5), round(P5, 5)}
for u in half_us[1:]:
    if u - clean[-1] < .012:
        if u in must:
            clean[-1] = u
        continue
    clean.append(u)
US = np.array([-u for u in clean[:0:-1]] + clean)

ROWS = [('low', 0, 1, 7), ('glass', 1, 2, 7), ('sign', 2, 3, 3), ('top', 3, 4, 2)]
Zs, zone = [], []
for u in US:
    lv = levels(u)
    col = []
    for name, a, b, n in ROWS:
        for k in range(n):
            col.append(lv[a] + (lv[b] - lv[a]) * k / n)
    col.append(lv[4])
    for t in (.2, .4, .58, .74, .87, .96, .999):
        col.append(ZR + (ZT - ZR) * t)
    Zs.append(col)
for name, a, b, n in ROWS:
    zone += [name] * n
zone += ['roof'] * 7
Zs = np.array(Zs)
UU = np.repeat(US[:, None], Zs.shape[1], 1)
shell = S(UU, Zs)
uv = np.stack([tex_u(UU), tex_v(Zs)], -1)
mid = (US[:-1] + US[1:]) / 2


def in_door(i):
    return DOOR_F[0] - .001 < mid[i] < DOOR_F[1] + .001 or DOOR_M[0] - .001 < mid[i] < DOOR_M[1] + .001


def kind(i, k):
    """이 면은 무엇인가: 칠 / 유리 / 검은 테두리 / 없음(문)"""
    z, u = zone[k], mid[i]
    if in_door(i) and z in ('low', 'glass'):
        return None
    if z == 'glass':
        if abs(u) < FRONT_GLASS:
            return 'glass'
        if abs(u) < DOOR_F[0]:
            return 'black'
        return 'glass' if abs(u) < P3 - .05 else 'black' if abs(u) < P4 + .1 else 'glass'
    if z == 'sign' and abs(u) < FRONT_GLASS + .12:
        return 'black'
    return 'paint'


for m in ('paint', 'glass', 'black'):
    body.grid(shell, m, uv, skip=lambda i, k, m=m: kind(i, k) != m)

# 지붕 가운데
ring = shell[:, -1]
rows = []
for t in (1, .8, .55, .28, 0):
    q = ring.copy()
    q[:, 0] *= t
    q[:, 1] *= 1 - (1 - t) * HALF / (L / 2)
    q[:, 2] = ZT + .035 * (1 - t * t)
    rows.append(q)
cap = np.stack(rows, 1)
body.grid(cap, 'paint', np.stack([np.repeat(tex_u(US)[:, None], 5, 1), np.full((len(US), 5), .985)], -1))

# 안쪽 벽: 유리 너머로 반대편 벽 안쪽이 보이게 (바깥 면은 뒤에서 보면 안 그려짐)
liner = S(UU, Zs, -.035)
body.grid(liner, 'liner', None, '#d9dcd8', True, lambda i, k: kind(i, k) not in ('paint', 'black') or zone[k] == 'low')

# 바닥 (아래에서 새어 보이지 않게)
low = S(US, np.full(len(US), .34))
low[:, 2] = .36
IN = HALF - .60                                            # 바퀴 집의 안쪽 벽
for w in (Y_FRONT, Y_REAR):                                # 바퀴 자리에는 바닥이 없음
    at = (np.abs(US) > P2) & (np.abs(US) < P3) & (np.abs(low[:, 1] - w) < R_ARCH + .02)
    low[at, 0] = np.sign(low[at, 0]) * IN
flat = low.copy()
flat[:, 0] *= 0
flat[:, 1] *= 1 - HALF / (L / 2)
body.grid(np.stack([low, flat], 1), 'dark', flip=True)

# 바퀴 집
for w in (Y_FRONT, Y_REAR):
    for s in (-1, 1):
        rows = []
        for a in np.linspace(-8, 188, 22):
            y, z = w + math.cos(math.radians(a)) * (R_ARCH + .004), R_TIRE + math.sin(math.radians(a)) * (R_ARCH + .004)
            rows.append([(s * (HALF - .012), y, z), (s * IN, y, z)])
        body.grid(rows, 'dark', flip=s > 0)
        rows = []   # 안쪽 벽 (바퀴 틈으로 버스 안이 비치지 않게)
        for a in np.radians(np.linspace(0, 180, 20)):
            y = w + math.cos(a) * (R_ARCH + .004)
            rows.append([(s * IN, y, R_TIRE + math.sin(a) * (R_ARCH + .004)), (s * IN, y, .30)])
        body.grid(rows, 'dark', flip=s > 0)
        rows = []   # 바퀴 집 테두리 고무
        for a in np.linspace(4, 176, 26):
            c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
            rows.append([(s * (HALF + off), w + c * r, R_TIRE + q * r) for off, r in ((-.02, R_ARCH + .032), (.010, R_ARCH + .026), (.014, R_ARCH + .008), (.012, R_ARCH - .012), (-.05, R_ARCH - .014))])
        body.grid(rows, 'rubber', flip=s < 0)

# 아래 고무 띠와 옆 창틀 기둥
for s in (-1, 1):
    spans = [(DOOR_F[1] + .02, u_at(Y_FRONT - R_ARCH - .05)), (u_at(Y_FRONT + R_ARCH + .05), DOOR_M[0] - .03), (DOOR_M[1] + .03, u_at(Y_REAR - R_ARCH - .05)), (u_at(Y_REAR + R_ARCH + .05), P3)] if s > 0 else [
        (P2 + .1, u_at(Y_FRONT - R_ARCH - .05)), (u_at(Y_FRONT + R_ARCH + .05), u_at(Y_REAR - R_ARCH - .05)), (u_at(Y_REAR + R_ARCH + .05), P3)]
    for a, b in spans:
        if b - a > .1:
            sheet(body, *sorted((s * a, s * b)), .325, .40, .012, 'plastic', nu=max(2, int((b - a) / .5) + 2))
    pillars = [DOOR_F[1] + .05, u_at(Y_FRONT + .1), u_at(Y_FRONT + 1.44), DOOR_M[1] + .08, u_at(Y_REAR - 1.02), u_at(Y_REAR + .32), P3 - .08] if s > 0 else [
        P2 + .06, P2 + 1.36, u_at(Y_FRONT + .5), u_at(Y_FRONT + 1.9), u_at(Y_FRONT + 3.3), u_at(Y_REAR - .5), u_at(Y_REAR + .9), P3 - .08]
    for p in pillars:
        a, b = sorted((s * (p - .045), s * (p + .045)))
        lv = levels(p)
        sheet(body, a, b, lv[1] - .02, lv[2] + .02, .006, 'black', nu=3, edge=.01)
    for a, b in zip(pillars, pillars[1:]):   # 위쪽 여닫는 창의 가로 살
        if s > 0 and a < (DOOR_M[0] + DOOR_M[1]) / 2 < b:
            b = DOOR_M[0] - .05
        if b - a > .5:
            sheet(body, *sorted((s * a, s * b)), 1.985, 2.012, .006, 'black', nu=4, edge=.008)
    # 창 아래위 검은 고무
    seg = [(DOOR_F[1] + .02, DOOR_M[0] - .02), (DOOR_M[1] + .02, P3)] if s > 0 else [(P2, P3)]
    for a, b in seg:
        for k, d in ((1, -.022), (2, -.008)):
            n = max(4, int((b - a) / .3))
            uq = np.linspace(a, b, n)
            zq = np.array([levels(q)[k] for q in uq])
            g = np.stack([S(s * uq, zq + d + e, np.full(n, o)) for e, o in ((0, 0), (.004, .008), (.026, .008), (.030, 0))], 1)
            body.grid(g, 'black', flip=s < 0)

# ── 앞면 ──
G0, G1 = 1.03, 2.45
sheet(body, -FRONT_GLASS - .02, FRONT_GLASS + .02, G0 - .035, G0 + .05, .006, 'black')          # 앞 유리 아래 검은 띠
sheet(body, -FRONT_GLASS - .02, FRONT_GLASS + .02, G1 - .05, G1 + .03, .006, 'black')
for s in (-1, 1):
    a, b = sorted((s * (FRONT_GLASS - .055), s * (FRONT_GLASS + .03)))
    sheet(body, a, b, G0 - .03, G1 + .02, .006, 'black', nu=3)
sheet(body, -.012, .012, G0, G1, .005, 'black', nu=2)                                             # 앞 유리 가운데 살

led = Part('led')
sheet(body, -1.03, 1.03, 2.475, 2.835, .010, 'plastic', edge=.02)
q = np.linspace(-.985, .985, 24)
zq = np.linspace(2.50, 2.81, 4)
Uq, Zq = np.meshgrid(q, zq, indexing='ij')
# 앞에서 보면 문 쪽(+u)이 왼쪽 → 글자가 바로 보이게 가로를 뒤집음
led.grid(S(Uq, Zq, np.full(Uq.shape, .018)), 'led', np.stack([(.985 - Uq) / 1.97, (Zq - 2.50) / .31], -1))

# 전조등
for s in (-1, 1):
    ring = round_poly([(s * .60, .715), (s * 1.33, .735), (s * 1.37, .975), (s * .74, .955)], .07)
    blob(body, ring, .012, 'black', .004, 4, .02)
    blob(body, circle(s * .815, .850, .092, 36), .018, 'head', .014, 4, .012)      # 그릇·빛나는 알은 그림으로 (busModel.js)
    blob(body, circle(s * 1.02, .852, .074, 32), .018, 'lens', .012, 4, .012)
    ring = round_poly([(s * .655, .728), (s * 1.10, .742), (s * 1.10, .757), (s * .665, .745)], .006, 3)   # 낮에 켜는 가는 등
    blob(body, ring, .020, 'drl', .002, 2, .008)
    ring = round_poly([(s * 1.135, .765), (s * 1.315, .775), (s * 1.335, .935), (s * 1.135, .925)], .03)
    blob(body, ring, .019, 'blink_r' if s > 0 else 'blink_l', .012, 3, .012)
# 가운데 해 무늬 자리 (둥근 표)
blob(body, circle(0, .848, .108, 36), .008, 'steel', .002, 2, .010)
blob(body, circle(0, .848, .098, 36), .012, 'badge', .006, 3, .006)

# 범퍼
prof = [(.275, -.03), (.285, .030), (.315, .052), (.45, .060), (.585, .052), (.625, .038), (.640, .0)]
end_r, end_l = DOOR_F[0] - .05, u_at(Y_FRONT - R_ARCH - .10)
bu = np.concatenate([np.linspace(-end_l, -P2, 8)[:-1], np.linspace(-P2, -P1, 10)[:-1], np.linspace(-P1, P1, 21)[:-1], np.linspace(P1, end_r, 12)])
g = np.stack([S(bu, np.full(len(bu), z), np.full(len(bu), o)) for z, o in prof], 1)
for i in range(len(bu)):
    g[i, 0, 2] = .275
body.grid(g, 'plastic')
for i, fl in ((0, False), (-1, True)):
    ring = g[i]
    c = ring.mean(0)
    n = len(ring)
    f = [(n, j, j + 1) for j in range(n - 1)]
    body.add(np.concatenate([ring, c[None]]), [x[::-1] for x in f] if fl else f, 'plastic')
sheet(body, -.24, .24, .385, .525, .066, 'plate', edge=.01)
sheet(body, -.27, .27, .365, .545, .062, 'black', edge=.01)
for s in (-1, 1):
    blob(body, circle(s * .78, .455, .070), .064, 'black', .002, 2, .02)
    blob(body, circle(s * .78, .455, .054), .067, 'lens', .012, 3, .01)
# 앞 가운데 가는 숨구멍
for z in (.672, .694):
    sheet(body, -.42, .42, z, z + .010, .004, 'dark', edge=0)

# 지붕 앞 작은 등, 옆 등
for s in (-1, 1):
    blob(body, circle(s * .98, 2.905, .030, 14), .010, 'marker', .014, 2, .02)
    for y in (Y_FRONT + 1.2, Y_REAR - 1.0, Y_REAR + 1.4):
        blob(body, round_poly([(s * (u_at(y) - .05), .47), (s * (u_at(y) + .05), .47), (s * (u_at(y) + .05), .50), (s * (u_at(y) - .05), .50)][::s], .012, 3), .008, 'marker', .004, 2, .01)

# 뒤
sheet(body, P4 + .06, P5, 1.35, 2.25, .004, 'black', edge=0)
sheet(body, -P5, -P4 - .06, 1.35, 2.25, .004, 'black', edge=0)
for s in (-1, 1):
    for z, m in ((.86, 'brake'), (1.06, 'blink_r' if s > 0 else 'blink_l'), (.70, 'lens')):
        blob(body, circle(s * (P4 + .02), z, .075), .012, m, .018, 3, .02)
    for z in np.arange(.55, .98, .055):
        sheet(body, *sorted((s * (P4 + .22), s * P5)), z, z + .022, .004, 'dark', edge=0)
    sheet(body, *sorted((s * (P3 - .05), s * P5)), .30, .50, .035, 'plastic', nu=12, edge=.03)

# 거울
for s in (-1, 1):
    x = s * -1
    top = S(np.array(s * 1.16), np.array(2.70))
    P = [top + np.array(d) for d in ((0, .02, 0), (x * .05, -.14, .02), (x * .14, -.27, -.02), (x * .20, -.31, -.12), (x * .21, -.31, -.22))]
    body.tube(P, .017, 'plastic', seg=10)
    c = P[-1] + np.array((0, 0, -.20))
    body.box((.235, .12, .43), c, 'plastic', .055, seg=4)
    body.box((.19, .01, .36), c + np.array((0, .060, 0)), 'mirror', .004)
    if s > 0:   # 문 쪽 아래를 보는 둥근 거울
        body.ball(.075, c + np.array((0, -.005, -.30)), 'plastic', (1.1, .7, 1), seg=16)

# 지붕 위 (냉방기)
body.box((1.55, 2.35, .24), (0, -1.6, ZT + .11), 'roofbox', .09, seg=4)
body.box((1.35, 1.35, .17), (0, 2.6, ZT + .08), 'roofbox', .07, seg=4)
for k in range(5):
    body.box((1.05, .04, .012), (0, -2.2 + k * .30, ZT + .233), 'plastic', .004)

# ── 안쪽 (유리 너머로 보임) ──
ins = Part('inside')
FLOOR = '#7d8288'


def deck(ya, yb, z, t, r=0.):
    """안쪽 바닥 (바퀴 집이 있는 곳은 그 사이로만)"""
    cuts = sorted({ya, yb, *[q for w in (Y_FRONT, Y_REAR) for q in (w - R_ARCH - .04, w + R_ARCH + .04) if ya < q < yb]})
    for a, b in zip(cuts, cuts[1:]):
        c = (a + b) / 2
        ins.box((2.30 if all(abs(c - w) > R_ARCH for w in (Y_FRONT, Y_REAR)) else 2 * IN - .03, b - a, t), (0, c, z), 'inside', r, FLOOR)


deck(-5.05, 1.55, .37, .04)
deck(1.65, 5.05, .52, .32, .02)
for w in (Y_FRONT, Y_REAR):                                # 바퀴 집 덮개
    for s in (-1, 1):
        ins.box((.57, 2 * R_ARCH + .08, .04), (s * (HALF - .335), w, 1.075), 'inside', .015, '#8d9296')
        ins.box((.03, 2 * R_ARCH + .08, .70), (s * (IN - .02), w, .725), 'inside', 0, '#8d9296')
        for e in (-1, 1):
            ins.box((.57, .03, .70), (s * (HALF - .335), w + e * (R_ARCH + .03), .725), 'inside', 0, '#8d9296')
ins.box((2.2, 9.6, .03), (0, .1, 2.60), 'inside', 0, '#eef0ee')
for s in (-1, 1):
    ins.box((.16, 8.8, .05), (s * .62, .3, 2.575), 'inside', .02, '#fffbe9')


def wall(s, ya, yb):
    """창 아래 안쪽 벽 (바퀴 집이 있는 곳은 그 위로만)"""
    edges = [ya, yb]
    for w in (Y_FRONT, Y_REAR):
        edges += [q for q in (w - R_ARCH - .05, w + R_ARCH + .05) if ya < q < yb]
    edges.sort()
    for a, b in zip(edges, edges[1:]):
        c = (a + b) / 2
        z = 1.07 if any(abs(c - w) < R_ARCH for w in (Y_FRONT, Y_REAR)) else .47
        ins.box((.06, b - a, 1.14 - z), (s * 1.165, c, (1.14 + z) / 2), 'inside', 0, '#aeb3b1')


wall(1, -L / 2 + .55, L / 2 - .3)
wall(-1, plan(np.array([DOOR_F[1]]))[1][0] + .04, plan(np.array([DOOR_M[0]]))[1][0] - .04)
wall(-1, plan(np.array([DOOR_M[1]]))[1][0] + .04, L / 2 - .3)


def seat(x, y, z, two=False, color='#2f4f97'):
    w = .86 if two else .44
    ins.box((w, .43, .10), (x, y, z + .42), 'inside', .04, color)
    ins.box((w, .09, .56), (x, y + .23, z + .72), 'inside', .04, color, rot=(-9, 0, 0))
    for k in ((-.21, .21) if two else (0,)):
        ins.box((.34, .05, .06), (x + k, y + .262, z + 1.0), 'inside', .024, '#3a3f46', rot=(-9, 0, 0))   # 등받이 위 손잡이 (버스 안 그림과 같은 짙은 색)
    if all(abs(y - c) > R_ARCH + .1 for c in (Y_FRONT, Y_REAR)):               # 바퀴 집 위의 자리는 덮개가 받침
        ins.box((w * .7, .30, .36), (x, y, z + .2), 'inside', .03, '#8d9296')


for i in range(4):
    seat(.88, -2.35 + i * .84, .38 if i else .70)          # 맨 앞은 바퀴 집 위
for y in (-1.85, -1.05):
    seat(-.88, y, .38)
for i in range(4):
    y = 2.1 + i * .82
    seat(.70, y, .68, True)
    seat(-.70, y, .68, True)
YEL = '#f4b52e'
for x, y in ((-.62, -2.9), (.60, -2.75), (-.62, -.62), (.60, -1.0), (-.62, .95), (.60, .75), (.25, 1.80), (-.25, 1.80)):   # 마지막 둘 = 뒷자리로 오르는 턱, 통로 쪽 의자 모서리
    ins.tube([(x, y, .38), (x, y, 2.58)], .017, 'inside', YEL, 8, False)
for s in (-1, 1):
    ins.tube([(s * .60, -3.3, 2.36), (s * .60, 4.3, 2.36)], .016, 'inside', YEL, 8, False)
    for k in range(15):
        y = -3.0 + k * .44
        ins.tube([(s * .60, y, 2.35), (s * .60, y, 2.19)], .008, 'inside', '#5a5f66', 5, False)
        ins.lathe([(.040, -.008), (.050, -.008), (.050, .008), (.040, .008), (.040, -.008)], 'inside', (s * .60, y, 2.145), 12, '#f6f3ea', 'X')

# 운전석: 계기판, 운전대, 기사님
FY = -L / 2
ins.box((2.10, .52, .30), (0, FY + .46, .90), 'inside', .10, '#4b5057')
ins.box((.80, .30, .14), (.62, FY + .52, 1.10), 'inside', .06, '#33373d')
ins.box((.06, 1.25, .66), (.14, FY + 1.35, .71), 'inside', .03, '#a9adb0')              # 낮은 칸막이 → 앞문에서 기사님이 보임
ins.tube([(-.02, FY + 1.72, .38), (-.02, FY + 1.72, 1.14)], .022, 'inside', '#5a5f66', 10)  # 카드 단말기 (앞문 쪽을 봄)
ins.box((.06, .24, .36), (-.03, FY + 1.72, 1.29), 'inside', .025, '#3a3f46')
ins.box((.012, .18, .22), (-.063, FY + 1.72, 1.31), 'inside', .004, '#12171b')
ins.box((1.05, .05, 1.35), (.66, FY + 1.98, 1.05), 'inside', .02, '#a9adb0')
bm = bmesh.new()
steer = Matrix.Translation((.66, FY + .80, 1.22)) @ Matrix.Rotation(math.radians(62), 4, 'X')
rows = []
for k in range(32):
    a = math.tau * k / 32
    row = []
    for j in range(8):
        b = math.tau * j / 8
        r = .225 + .017 * math.cos(b)
        row.append((steer @ Vector((r * math.cos(a), r * math.sin(a), .017 * math.sin(b))))[:])
    rows.append(row + [row[0]])
ins.grid(rows, 'inside', None, '#1d1f22', closed=True)
bm.free()
ins.tube([(steer @ Vector((-.21, 0, 0)))[:], (steer @ Vector((.21, 0, 0)))[:]], .016, 'inside', '#1d1f22', 6)
ins.tube([(steer @ Vector((0, 0, 0)))[:], (steer @ Vector((0, 0, .32)))[:]], .035, 'inside', '#1d1f22', 8)
DX, DY = .66, FY + 1.34
ins.box((.50, .50, .12), (DX, DY, .92), 'inside', .05, '#2c4f86')
ins.box((.48, .12, .74), (DX, DY + .27, 1.28), 'inside', .055, '#2c4f86', rot=(-8, 0, 0))
SKIN, SHIRT, HAIR = '#eebd95', '#9fc3e8', '#2a2321'                # 버스에 타면 보이는 기사님(bus-front.webp)과 같은 하늘색 반팔 셔츠, 짧은 검은 머리
ins.ball(.2, (DX, DY + .03, 1.20), 'inside', (1.02, .72, 1.42), SHIRT)
for s in (-1, 1):                                          # 깃
    ins.box((.075, .02, .05), (DX + s * .045, DY - .118, 1.455), 'inside', .008, '#b9d6f2', rot=(0, s * 24, 0))
ins.tube([(DX, DY, 1.42), (DX, DY - .01, 1.54)], .055, 'inside', SKIN, 10)
ins.ball(.125, (DX, DY - .02, 1.645), 'inside', (.92, .96, 1.10), SKIN, 24)
ins.ball(.131, (DX, DY + .022, 1.688), 'inside', (.98, .96, 1.04), HAIR, 24)
ins.ball(.10, (DX - .012, DY - .055, 1.752), 'inside', (1.12, .80, .52), HAIR, 20)
for s in (-1, 1):
    ins.ball(.0125, (DX + s * .043, DY - .136, 1.655), 'inside', (1, .6, 1.25), '#241a16', 10)
    ins.ball(.022, (DX + s * .062, DY - .122, 1.607), 'inside', (1, .35, .7), '#eea38a', 10)
    ins.tube([(DX + s * .19, DY + .02, 1.36), (DX + s * .235, DY - .06, 1.27)], .058, 'inside', SHIRT, 12)
    ins.tube([(DX + s * .235, DY - .06, 1.27), (DX + s * .26, DY - .14, 1.21), (DX + s * .19, DY - .40, 1.27)], .040, 'inside', SKIN, 10)
    ins.ball(.048, (DX + s * .185, DY - .435, 1.285), 'inside', (1, 1, 1), SKIN, 12)
ins.tube([(DX - .035, DY - .140, 1.598), (DX - .012, DY - .146, 1.590), (DX + .012, DY - .146, 1.590), (DX + .035, DY - .140, 1.598)], .006, 'inside', '#8c3b32', 6)

# ── 문 ──
doors = []


def door(name, u0, u1, top, hinge):
    """문짝 하나. hinge = 여닫는 축이 있는 끝 (u)"""
    o = S(np.array(hinge), np.array(.4), -.02)
    d = Part(name, (o[0], o[1], 0))
    zs = (SILL + .02, top)
    a, b = u0 + .012, u1 - .012
    x = lambda u, z, off: S(np.array(u), np.array(z), np.array(off))
    t = .05
    for (p, q, z0, z1) in ((a, a + t, *zs), (b - t, b, *zs), (a, b, zs[0], zs[0] + .10), (a, b, zs[1] - .06, zs[1]), (a, b, 1.10, 1.135)):
        sheet(d, p, q, z0, z1, -.004, 'black', nu=2, edge=.035)
    sheet(d, a, b, zs[0], zs[1], -.022, 'glass', nu=3, edge=0)
    y0 = x((u0 + u1) / 2 + (.17 if hinge == u0 else -.17), .95, .02)
    y1 = x((u0 + u1) / 2 + (.17 if hinge == u0 else -.17), 1.55, .02)
    d.tube([y0, y1], .013, 'plate', seg=8)
    doors.append(d)


mf, mm = (DOOR_F[0] + DOOR_F[1]) / 2, (DOOR_M[0] + DOOR_M[1]) / 2
door('door_fa', DOOR_F[0], mf, 2.34, DOOR_F[0])
door('door_fb', mf, DOOR_F[1], 2.34, DOOR_F[1])
door('door_ma', DOOR_M[0], mm, 2.32, DOOR_M[0])
door('door_mb', mm, DOOR_M[1], 2.32, DOOR_M[1])
for a, b in (DOOR_F, DOOR_M):   # 문틀
    for p, q in ((a - .035, a + .008), (b - .008, b + .035)):
        sheet(body, p, q, SILL - .02, 2.38, .008, 'black', nu=2, edge=.09)
    sheet(body, a - .03, b + .03, 2.33, 2.40, .010, 'black', edge=.09)
    sheet(body, a - .03, b + .03, SILL - .03, SILL + .015, .010, 'steel', edge=.06)

# 옆 전광판 (앞문 바로 뒤 창)
side = Part('ledside')
a, b = DOOR_F[1] + .14, DOOR_F[1] + .92
sheet(body, a - .03, b + .03, 2.03, 2.32, .010, 'black', nu=4, edge=.01)
q = np.linspace(a, b, 5)
Uq, Zq = np.meshgrid(q, np.linspace(2.055, 2.295, 3), indexing='ij')
side.grid(S(Uq, Zq, np.full(Uq.shape, .016)), 'ledside', np.stack([(b - Uq) / (b - a), (Zq - 2.055) / .24], -1))

# ── 와이퍼 (돌아가는 축 = 물체의 가운데) ──
wipers = []
for name, s in (('wiper_r', 1), ('wiper_l', -1)):
    u0, z0 = s * .30, 1.015
    o = S(np.array(u0), np.array(z0), .03)
    w = Part(name, o)
    w.ball(.030, o, 'plastic', seg=12)
    pts = [S(np.array(u0 + s * d), np.array(z0 + h), np.array(q)) for d, h, q in ((0, 0, .03), (.10, .14, .045), (.36, .50, .042))]
    w.tube(pts, .010, 'plastic', seg=8)
    pts = [S(np.array(u0 + s * d), np.array(z0 + h), .020) for d, h in ((.10, .20), (.25, .41), (.40, .62), (.52, .79))]
    w.tube(pts, .009, 'rubber', seg=6)
    wipers.append(w)

# ── 바퀴 ──
wheels = []


def wheel(name, s, y, dual=False):
    """s = 바깥쪽 방향 (x)"""
    wd = .27
    x = s * (HALF - .045 - wd / 2)
    p = Part(name, (x, y, R_TIRE))
    at = np.array((x, y, R_TIRE))
    R = R_TIRE
    tyre = [(.285, -wd * .40), (.31, -wd * .46), (.38, -wd * .53), (.435, -wd * .52), (R - .014, -wd * .45), (R, -wd * .34)]
    for k in (-.22, 0, .22):   # 홈 세 줄
        tyre += [(R, wd * (k - .035)), (R - .014, wd * (k - .028)), (R - .014, wd * (k + .028)), (R, wd * (k + .035))]
    tyre += [(R, wd * .34), (R - .014, wd * .45), (.435, wd * .52), (.38, wd * .53), (.31, wd * .46), (.285, wd * .40)]
    p.lathe(tyre, 'rubber', at, 56, flip=True)            # 면의 앞이 바깥을 보게 (게임은 뒷면을 그리지 않음)
    e = s
    rim = [(.292, .108), (.286, .118), (.268, .112), (.262, .060), (.250, .030), (.215, .022), (.150, .040), (.112, .060), (.108, .098), (.085, .108), (.0, .110)]
    p.lathe([(r, e * h) for r, h in rim], 'steel', at, 56, flip=s > 0)
    p.lathe([(.29, -e * .10), (.0, -e * .10)], 'dark', at, 32, flip=s > 0)
    for k in range(10):   # 구멍
        a = math.tau * k / 10
        c = at + np.array((e * .034, math.cos(a) * .196, math.sin(a) * .196))
        p.lathe([(.0, e * .002), (.026, e * .002), (.030, -e * .004)], 'dark', c, 14, flip=s < 0)
    for k in range(10):   # 너트
        a = math.tau * (k + .5) / 10
        c = at + np.array((e * .052, math.cos(a) * .135, math.sin(a) * .135))
        p.lathe([(.0, e * .024), (.010, e * .022), (.012, 0)], 'steel', c, 6, flip=s < 0)
    wheels.append(p)


for n, s, y in (('wheel_fr', -1, Y_FRONT), ('wheel_fl', 1, Y_FRONT), ('wheel_rr', -1, Y_REAR), ('wheel_rl', 1, Y_REAR)):
    wheel(n, s, y)

objs = {p.name: p.build() for p in (body, ins, led, side, *doors, *wipers, *wheels)}


# ── 구석진 곳의 그늘을 꼭짓점 색으로 굽기 ──
def bake_shade(names, floor):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 48
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.light_settings.distance = 1.1
    ground = None
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0))
        ground = bpy.context.object
    for n in names:
        o = objs[n]
        me = o.data
        ao = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = ao
        me.color_attributes.render_color_index = list(me.color_attributes).index(ao)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        ao = me.color_attributes['AO']
        a = np.empty(len(ao.data) * 4)
        ao.data.foreach_get('color', a)
        col = me.color_attributes['Color']
        c = np.empty(len(col.data) * 4)
        col.data.foreach_get('color', c)
        a, c = a.reshape(-1, 4), c.reshape(-1, 4)
        k = .30 + .70 * np.clip(a[:, :1], 0, 1) ** .9
        c[:, :3] *= k
        col.data.foreach_set('color', c.ravel())
        me.color_attributes.remove(me.color_attributes['AO'])
        me.color_attributes.active_color_index = 0          # 내보낼 색 = 'Color' (이것이 풀리면 색이 안 실림)
        me.color_attributes.render_color_index = 0
        print('그늘', n, round(float(np.median(a[:, 0])), 2))
    if ground:
        bpy.data.objects.remove(ground, do_unlink=True)


if not FAST:
    bake_shade(['body', 'inside', *[d.name for d in doors], *[w.name for w in wheels]], True)

tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs.values())
print('세모', tris, '꼭짓점', sum(len(o.data.vertices) for o in objs.values()))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_image_format='NONE',
                          export_animations=False, export_cameras=False, export_lights=False)
print('SAVED', OUT, round(os.path.getsize(OUT) / 1024), 'KB')
json.dump({'P': [P1, P2, P3, P4, P5], 'L': L, 'W': W, 'ZT': ZT, 'yFront': Y_FRONT, 'yRear': Y_REAR, 'rTire': R_TIRE, 'uFront': U_FRONT, 'frontShare': FRONT_SHARE,
           'doorF': DOOR_F, 'doorM': DOOR_M}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bus_size.json'), 'w'), indent=1)

# ── 살펴보기용 그림 (--look) ──
if LOOK:
    os.makedirs(LOOK, exist_ok=True)
    pic = os.path.join(LOOK, 'wrap.png')
    if os.path.exists(pic):
        m = MATS['paint']
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(pic)
        m.node_tree.links.new(t.outputs['Color'], next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'])
    m = MATS['inside']
    v = m.node_tree.nodes.new('ShaderNodeVertexColor')
    v.layer_name = 'Color'
    m.node_tree.links.new(v.outputs['Color'], next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'])
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 10 if FAST else 40
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = (660, 456) if FAST else (1100, 760)
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.view_settings.view_transform = 'Standard'
    w = sc.world
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = lin('#cfe3f4')
    bg.inputs[1].default_value = .9
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
    g = bpy.context.object
    gm = mat('ground', '#8b8e93', .9)
    g.data.materials.append(gm)
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.angle = 3.2, .06
    so = bpy.data.objects.new('sun', sun)
    bpy.context.collection.objects.link(so)
    so.rotation_euler = Vector((.55, .75, -1)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.cameras.new('c')
    co = bpy.data.objects.new('c', cam)
    bpy.context.collection.objects.link(co)
    sc.camera = co
    for name, at, aim, lens in (('front', (-2.6, -13.2, 1.6), (.1, -5, 1.65), 42), ('side', (-13.5, -6.5, 2.2), (0, -.2, 1.45), 36), ('close', (-1.0, -8.6, 1.6), (.15, -5.2, 1.7), 34)):
        co.location = at
        co.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        cam.lens = lens
        sc.render.filepath = os.path.join(LOOK, f'{name}.png')
        bpy.ops.render.render(write_still=True)
        print('그림', name)
