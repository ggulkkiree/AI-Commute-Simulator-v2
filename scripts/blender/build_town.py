# 오픈월드 3D 마을 모형 만들기 (Blender 5.x, 창 없이 실행)
#   & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --factory-startup --python scripts/blender/build_town.py -- public/town/town.glb
# - 모두 직접 만든 모형 (바깥 그림·모형 없음). 앞쪽 = 블렌더 -Y = three.js +Z
# - 건물·소품: 색을 꼭짓점 색으로 칠해 재질 하나로 (그리기 가볍게)
# - 사람: skin/hair/top 재질 이름으로 나눔 → 앱에서 학생이 고른 색으로 바꿈
# - 이름: b_<회사 id>, p_<소품>, c_<사람 부품> — src/scenes/openWorld/Town3D.jsx 와 맞춤
import bpy
import bmesh
import math
import os
import sys
from mathutils import Matrix, Vector

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else os.path.abspath('town.glb')

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)


def lin(h):
    h = h.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def paint_material():
    m = bpy.data.materials.new('paint')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = 0.85
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Color'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    return m


def flat_material(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = lin(color)
    bsdf.inputs['Roughness'].default_value = 0.8
    return m


PAINT = paint_material()
MATS = {k: flat_material(k, c) for k, c in {
    'skin': '#f6d0b1', 'hair': '#4b3224', 'top': '#86bde6', 'pants': '#4a5876', 'shoe': '#fff6e8',
    'dark': '#2b2622', 'blush': '#f59a94', 'white': '#ffffff', 'gold': '#d9a83a', 'tie': '#ffcf5c',
}.items()}


class Asset:
    """도형을 하나씩 더해 한 덩어리로 만듦. color 가 '#...' 이면 꼭짓점 색, 아니면 재질 이름"""

    def __init__(self, name, painted=True):
        self.name = name
        self.painted = painted
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Color') if painted else None
        self.mats = []

    def _add(self, tmp, color, smooth, at=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        m = Matrix.Translation(at)
        for ang, ax in zip(rot, 'XYZ'):
            if ang:
                m = m @ Matrix.Rotation(math.radians(ang), 4, ax)
        m = m @ Matrix.Diagonal((*scale, 1))
        if self.painted:
            idx, c = 0, lin(color)
        else:
            if color not in self.mats:
                self.mats.append(color)
            idx, c = self.mats.index(color), None
        vmap = {v: self.bm.verts.new(m @ v.co) for v in tmp.verts}
        flip = m.determinant() < 0
        for f in tmp.faces:
            vs = [vmap[v] for v in f.verts]
            nf = self.bm.faces.new(vs[::-1] if flip else vs)
            nf.smooth = f.smooth if smooth is None else smooth
            nf.material_index = idx
            if self.painted:
                for lp in nf.loops:
                    lp[self.col] = c
        tmp.free()
        return self

    def box(self, size, at, color, r=0.12, rot=(0, 0, 0), seg=2):
        """바닥 가운데가 at 인 둥근 상자"""
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1)
        bmesh.ops.scale(t, verts=t.verts, vec=size)
        r = min(r, min(size) * 0.45)
        if r > 0.005:
            big = max(size) * 0
            res = bmesh.ops.bevel(t, geom=list(t.edges), offset=r, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
            made = set(res['faces'])
            for f in t.faces:
                f.smooth = f in made and f.calc_area() >= big
        if any(rot):
            return self._add(t, color, None, (at[0], at[1], at[2] + size[2] / 2), rot)
        return self._add(t, color, None, (at[0], at[1], at[2] + size[2] / 2))

    def ball(self, r, at, color, scale=(1, 1, 1), seg=14, cut=None, rot=(0, 0, 0)):
        t = bmesh.new()
        bmesh.ops.create_uvsphere(t, u_segments=seg, v_segments=max(6, seg * 2 // 3), radius=r)
        if cut:
            bmesh.ops.delete(t, geom=[f for f in t.faces if cut(f.calc_center_median())], context='FACES')
        return self._add(t, color, True, at, rot, scale)

    def cyl(self, r1, r2, h, at, color, seg=16, rot=(0, 0, 0), smooth=True):
        """바닥 가운데가 at 인 원기둥·원뿔 (돌리면 바닥 가운데를 축으로)"""
        t = bmesh.new()
        bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=max(r2, 0.001), depth=h)
        bmesh.ops.translate(t, verts=t.verts, vec=(0, 0, h / 2))
        for f in t.faces:
            f.smooth = smooth and len(f.verts) <= 4 and abs(f.normal.z) < 0.98
        return self._add(t, color, None, at, rot)

    def ring(self, R, r, at, color, rot=(0, 0, 0), start=0, end=360, seg=20, side=8):
        """도넛 (start~end 만큼만). 바닥에 눕힌 모양"""
        t = bmesh.new()
        full = end - start >= 360
        n = seg if full else seg + 1
        rows = []
        for i in range(n):
            a = math.radians(start + (end - start) * i / seg)
            rows.append([t.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
                         for b in (2 * math.pi * k / side for k in range(side))])
        for i in range(seg):
            p, q = rows[i], rows[(i + 1) % n]
            for k in range(side):
                t.faces.new((p[k], q[k], q[(k + 1) % side], p[(k + 1) % side]))
        if not full:
            t.faces.new(rows[0])
            t.faces.new(rows[-1][::-1])
        return self._add(t, color, True, at, rot)

    def roof(self, w, d, h, at, color):
        """앞뒤로 기운 지붕 (양옆이 세모)"""
        t = bmesh.new()
        x, y = w / 2, d / 2
        v = [t.verts.new(p) for p in ((-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, 0, h), (x, 0, h))]
        for f in ((3, 2, 1, 0), (0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)):
            t.faces.new([v[i] for i in f])
        res = bmesh.ops.bevel(t, geom=list(t.edges), offset=0.14, segments=2, profile=0.5, affect='EDGES', clamp_overlap=True)
        made = set(res['faces'])
        for f in t.faces:
            f.smooth = f in made
        return self._add(t, color, None, at)

    def done(self, origin=(0, 0, 0)):
        """origin: 돌아가는 축 (팔·다리). 앱에서 이 자리를 기준으로 움직임"""
        bmesh.ops.translate(self.bm, verts=self.bm.verts, vec=-Vector(origin))
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        if self.painted:
            me.materials.append(PAINT)
            me.color_attributes.active_color_index = 0
            me.color_attributes.render_color_index = 0
        else:
            for k in self.mats:
                me.materials.append(MATS[k])
        ob = bpy.data.objects.new(self.name, me)
        ob.location = origin
        bpy.context.scene.collection.objects.link(ob)
        return ob


# ── 건물 ────────────────────────────────────────────────────────────
GLASS, CREAM, WOOD, WHITE = '#bfe6f5', '#fff3dc', '#a9714b', '#ffffff'
W, D = 6.4, 4.8
F = -D / 2  # 앞벽


def window(a, x, z, w=1.15, h=1.1, frame=WHITE, y=F):
    a.box((w + .26, .16, h + .26), (x, y - .02, z - .13), frame, .07)
    a.box((w, .12, h), (x, y - .08, z), GLASS, .05)
    a.box((.07, .06, h), (x, y - .13, z), frame, .01)
    a.box((w + .4, .3, .12), (x, y - .1, z - .24), frame, .05)


def door(a, x=0, color=WOOD, w=1.25, h=1.95):
    a.box((w + .3, .18, h + .18), (x, F - .02, .12), WHITE, .08)
    a.box((w, .14, h), (x, F - .1, .12), color, .07)
    a.box((w * .62, .08, h * .42), (x, F - .16, .12 + h * .45), GLASS, .06)
    a.ball(.08, (x + w * .34, F - .22, .95), '#ffd166', seg=8)
    a.box((w + .7, .9, .12), (x, F - .4, 0), '#d8cdbb', .05)


def awning(a, x, z, w, c1, c2=WHITE, n=6, depth=1.0):
    s = w / n
    for i in range(n):
        cx = x - w / 2 + s * (i + .5)
        c = c1 if i % 2 == 0 else c2
        a.box((s, depth, .12), (cx, F - depth / 2 + .02, z), c, .03, rot=(18, 0, 0))
        a.cyl(s / 2, s / 2, .1, (cx, F - depth + .12, z - .22), c, seg=10, rot=(0, 0, 0))


def body(name, wall, trim, h=3.3, base='#cbbfae'):
    a = Asset(name)
    a.box((W + .3, D + .3, .22), (0, 0, 0), base, .08)
    a.box((W, D, h), (0, 0, .12), wall, .28, seg=3)
    a.box((W + .16, D + .16, .3), (0, 0, h - .02), trim, .13)
    return a


def shrubs(a, c='#8fce7e'):
    for x in (-W / 2 + .45, W / 2 - .45):
        a.box((.95, .5, .36), (x, F - .42, 0), '#c98a5f', .08)
        a.ball(.36, (x - .15, F - .42, .52), c, seg=10)
        a.ball(.3, (x + .22, F - .42, .5), '#a5dc8f', seg=10)
        a.ball(.09, (x - .1, F - .72, .66), '#ff9fb2', seg=6)
        a.ball(.09, (x + .25, F - .68, .6), '#ffd166', seg=6)


def eyes(a, x, y, z, s=1.0):
    """간판 장식에 작은 얼굴 (귀여운 느낌)"""
    for d in (-1, 1):
        a.ball(.1 * s, (x + d * .3 * s, y, z), '#2b2622', (1, .5, 1.25), seg=8)
        a.ball(.1 * s, (x + d * .52 * s, y + .03 * s, z - .16 * s), '#ff9a94', (1.1, .4, .7), seg=8)
    a.ring(.12 * s, .028 * s, (x, y - .01, z - .08 * s), '#2b2622', (90, 0, 0), 200, 340, 8, 6)


# 우리 집
a = Asset('b_home')
a.box((W + .3, D + .3, .22), (0, 0, 0), '#cbbfae', .08)
a.box((W - .6, D - .2, 2.9), (0, 0, .12), '#fff1d6', .25, seg=3)
a.roof(W + .5, D + 1.0, 2.2, (0, 0, 2.85), '#ff8f7a')
a.box((.75, .75, 1.5), (1.75, .7, 3.6), '#e9c7a4', .08)
a.box((.95, .95, .22), (1.75, .7, 5.0), '#ff8f7a', .08)
F = -(D - .2) / 2
door(a, 0, '#6fb7a8')
window(a, -1.85, 1.15); window(a, 1.85, 1.15)
a.ring(.48, .09, (0, -2.05, 3.75), WHITE, (90, 0, 0)); a.ball(.44, (0, -1.98, 3.75), GLASS, (1, .3, 1))
shrubs(a)
F = -D / 2
a.done()

# 햇살 취업센터 — 해님 간판
a = body('b_job-center', '#ffe08a', '#ff9f5a', 3.7)
door(a, 0, '#ff9f5a', 1.7)
window(a, -2.1, 1.2); window(a, 2.1, 1.2)
a.box((2.9, 1.1, .2), (0, F - .5, 2.35), WHITE, .08)
for x in (-1.25, 1.25):
    a.cyl(.11, .11, 2.4, (x, F - .9, 0), WHITE, seg=10)
for i in range(12):
    t = math.radians(i * 30)
    a.ball(.24, (math.cos(t) * 1.28, -.6, 5.25 + math.sin(t) * 1.28), '#ffb13d', (1, .6, 1), seg=8)
a.ball(1.12, (0, -.6, 5.25), '#ffd23f', (1, .55, 1), seg=20)
eyes(a, 0, -1.2, 5.35, 1.25)
shrubs(a)
a.done()

# 햇살 베이커리 — 커다란 식빵
a = body('b_sunshine-bakery', '#ffe9cf', '#e8a565')
door(a, 1.5, '#c77f4a')
window(a, -1.25, 1.0, 2.5, 1.2)
awning(a, 0, 2.75, 6.0, '#ff9b7d', n=8)
for i, x in enumerate((-2.05, -1.25, -.45)):
    a.ball(.24, (x, F - .22, 1.2), ('#d9924f', '#e8b06a', '#c9813f')[i], (1.25, .7, .8), seg=10)
a.box((2.7, 1.1, 1.75), (0, -.4, 3.4), '#e9a95f', .4, seg=4)
a.ball(.9, (-.72, -.4, 5.0), '#dd9850', (1, .61, .8), seg=16)
a.ball(.9, (.72, -.4, 5.0), '#dd9850', (1, .61, .8), seg=16)
a.box((2.25, .3, 1.5), (0, -.87, 3.5), '#ffe7bb', .14, seg=3)
eyes(a, 0, -1.05, 4.45, 1.2)
shrubs(a)
a.done()

# 푸른 도서관 — 펼친 책
a = body('b_blue-library', '#d5e6fb', '#5d8fd6', 3.6)
door(a, 0, '#4d7cc0', 1.5)
window(a, -2.1, 1.2); window(a, 2.1, 1.2)
for x in (-1.15, 1.15):
    a.cyl(.17, .17, 2.6, (x, F - .55, 0), WHITE, seg=12)
    a.box((.5, .5, .16), (x, F - .55, 2.55), WHITE, .05)
a.box((3.1, 1.0, .28), (0, F - .4, 2.68), '#5d8fd6', .1)
for s in (-1, 1):
    a.box((1.75, .32, 1.95), (s * .84, -.55, 3.85), '#3f6fb5', .1, rot=(-12, 0, s * -14))
    a.box((1.6, .3, 1.8), (s * .82, -.72, 3.95), '#fffaf0', .1, rot=(-12, 0, s * -14))
    for k in range(3):
        a.box((1.0, .05, .09), (s * .84, -.98 + k * .07, 5.3 - k * .3), '#b9c9e2', .01, rot=(-12, 0, s * -14))
for i, c in enumerate(('#ff9b7d', '#ffd166', '#7fcfa4')):
    a.box((1.3, .8, .26), (2.1, .3, 3.86 + i * .27), c, .07, rot=(0, 0, i * 9 - 8))
shrubs(a)
a.done()

# 별빛 카페 — 커다란 찻잔
a = body('b_byeolbit-cafe', '#f7d9e3', '#a06a5a')
door(a, -1.5, '#8b5a4a')
window(a, 1.2, 1.0, 2.5, 1.2)
awning(a, 0, 2.75, 6.0, '#c98b7a', '#fff3e6', n=8)
a.cyl(1.55, 1.7, .16, (0, -.3, 3.64), WHITE, seg=24)
a.cyl(.75, 1.2, 1.5, (0, -.3, 3.77), WHITE, seg=24)
a.cyl(1.07, 1.07, .05, (0, -.3, 5.24), '#8b5a3c', seg=24)
a.ring(1.17, .07, (0, -.3, 5.27), WHITE, seg=24)
a.ring(.42, .13, (1.3, -.3, 4.62), WHITE, (90, 0, 0), seg=16)
eyes(a, 0, -1.33, 4.67, 1.15)
for x, z in ((-.4, 5.67), (.1, 5.97), (.5, 5.62)):
    a.ball(.2, (x, -.3, z), '#fff8f2', (.8, .8, 1.35), seg=8)
a.cyl(.6, .6, .1, (2.45, F - 1.5, .85), '#fff3e6', seg=16)
a.cyl(.07, .07, .85, (2.45, F - 1.5, 0), '#a06a5a', seg=8)
shrubs(a)
a.done()

# 햇살 마트 — 장바구니와 과일
a = body('b_haessal-mart', '#d9f2d0', '#5fbf77', 3.4)
door(a, 0, '#5fbf77', 1.9)
window(a, -2.1, 1.05, 1.3, 1.2); window(a, 2.1, 1.05, 1.3, 1.2)
awning(a, 0, 2.8, 6.2, '#6fcf87', n=8)
a.box((2.9, 1.5, 1.15), (0, -.3, 3.65), '#ff8f7a', .22, seg=3)
a.box((3.1, 1.7, .22), (0, -.3, 4.65), '#ff7560', .1)
a.ring(1.2, .1, (0, -.3, 4.75), '#ff7560', (90, 0, 0), 0, 180, 18)
a.ball(.52, (-.85, -.45, 5.0), '#ff5f57', seg=14); a.ball(.5, (.05, -.55, 5.0), '#ffb13d', seg=14)
a.ball(.46, (.9, -.4, 5.0), '#8fd06a', seg=14)
a.box((.08, .08, .3), (-.85, -.45, 5.45), WOOD, .02)
eyes(a, 0, -1.08, 4.25, 1.15)
for i, x in enumerate((-2.2, 2.2)):
    a.box((1.35, .75, .55), (x, F - .75, 0), '#d79a62', .07)
    for k in range(3):
        a.ball(.21, (x - .4 + k * .4, F - .78, .62), (('#ff6b5e', '#ff6b5e', '#ff8a7d'), ('#ffc04d', '#ffb13d', '#ffc04d'))[i][k], seg=8)
a.done()

# 포근 세탁소 — 세탁기
a = body('b_pogeun-laundry', '#dff4f7', '#57b8c9')
door(a, 1.6, '#57b8c9')
window(a, -1.2, 1.0, 2.4, 1.2)
awning(a, 0, 2.75, 6.0, '#7dcfdc', n=8)
a.box((2.4, 1.7, 2.3), (0, -.2, 3.4), WHITE, .3, seg=3)
a.box((2.0, .12, .36), (0, -1.05, 5.12), '#cfeaf0', .05)
a.ball(.1, (.7, -1.13, 5.3), '#ff8f7a', seg=8); a.ball(.1, (.4, -1.13, 5.3), '#ffd166', seg=8)
a.ring(.72, .13, (0, -1.08, 4.3), '#57b8c9', (90, 0, 0), seg=24)
a.ball(.68, (0, -1.0, 4.3), '#a9e2f2', (1, .28, 1), seg=18)
eyes(a, 0, -1.2, 4.38, 1.05)
for x, z, r in ((-1.5, 5.2, .3), (1.55, 5.5, .36), (1.2, 6.15, .22), (-1.15, 5.95, .2)):
    a.ball(r, (x, -.5, z), '#e8fbff', seg=10)
for x in (-3.0, -.9):
    a.cyl(.05, .05, 1.5, (x, F - 1.55, 0), '#c98a5f', seg=8)
a.box((2.1, .03, .03), (-1.95, F - 1.55, 1.42), '#8a8f98', 0)
for x, c in ((-2.55, '#ff9fb2'), (-1.95, '#ffd166'), (-1.35, '#8fc7f2')):
    a.box((.42, .06, .55), (x, F - 1.55, .87), c, .03)
a.done()

# 반짝 청소 — 양동이와 솔
a = body('b_banjjak-clean', '#fff2b8', '#f2b632', 3.4)
door(a, 0, '#e09c2a', 1.5)
window(a, -2.1, 1.2); window(a, 2.1, 1.2)
awning(a, 0, 2.75, 3.0, '#ffd166', n=4)
a.cyl(.95, 1.25, 1.6, (-.3, -.3, 3.62), '#6fb1ea', seg=24)
a.ring(1.25, .1, (-.3, -.3, 5.2), '#4f94d6', seg=24)
a.ring(1.2, .06, (-.3, -.3, 5.2), '#e8edf2', (90, 0, 0), 0, 180, 18)
for x, y, z, r in ((-.9, -.4, 5.35, .4), (-.2, -.6, 5.42, .46), (.4, -.3, 5.35, .4), (-.3, .2, 5.4, .45)):
    a.ball(r, (x, y, z), WHITE, seg=10)
eyes(a, -.3, -1.47, 4.55, 1.15)
a.cyl(.09, .09, 3.0, (1.75, .1, 3.9), '#c98a5f', seg=10, rot=(0, 14, 0))
a.box((1.0, .5, .3), (1.75, .1, 3.62), '#ff8f7a', .08)
a.box((.9, .42, .35), (1.75, .1, 3.45), '#ffe7a8', .05)
shrubs(a)
a.done()

# 초록 물류 — 상자 더미
a = body('b_green-logistics', '#dbe8cf', '#7da35e', 3.5)
a.box((3.3, .16, 2.35), (-1.1, F - .03, .1), '#8a9a86', .06)
for k in range(5):
    a.box((3.0, .08, .36), (-1.1, F - .12, .2 + k * .44), '#c8d4c2', .03)
door(a, 2.1, '#7da35e', 1.1)


def carton(x, y, z, s, rz=0, c='#dba871'):
    a.box((s, s, s * .82), (x, y, z), c, .08, rot=(0, 0, rz))
    a.box((s * .18, s * 1.01, s * .83), (x, y, z), '#f5d9ac', .01, rot=(0, 0, rz))


carton(-.75, -.3, 3.76, 1.5, 6); carton(.95, -.2, 3.76, 1.4, -8, '#cf9a62'); carton(.1, -.3, 4.98, 1.35, 4)
eyes(a, .1, -1.0, 5.55, 1.0)
carton(-3.0, F - 1.0, 0, .85, 12); carton(.95, F - .75, 0, .75, -10, '#cf9a62')
a.done()

# ── 소품 ────────────────────────────────────────────────────────────
a = Asset('p_tree')
a.cyl(.24, .17, 1.2, (0, 0, 0), WOOD, seg=10)
a.ball(1.05, (0, 0, 2.0), '#7cc873', seg=14); a.ball(.72, (.6, -.25, 1.65), '#93d885', seg=12)
a.ball(.68, (-.6, -.1, 1.7), '#6dbb66', seg=12); a.ball(.6, (.05, -.2, 2.85), '#a2e092', seg=12)
a.done()

a = Asset('p_blossom')
a.cyl(.22, .15, 1.2, (0, 0, 0), WOOD, seg=10)
a.ball(1.0, (0, 0, 2.0), '#ffb9cd', seg=14); a.ball(.7, (.6, -.2, 1.7), '#ffcddb', seg=12)
a.ball(.66, (-.58, -.1, 1.75), '#ffa9c1', seg=12); a.ball(.55, (0, -.15, 2.8), '#ffdbe6', seg=12)
a.done()

a = Asset('p_pine')
a.cyl(.2, .16, .7, (0, 0, 0), WOOD, seg=8)
for i, (r, z) in enumerate(((1.0, .6), (.8, 1.35), (.56, 2.1))):
    a.cyl(r, .12, 1.15, (0, 0, z), ('#5fae7a', '#6dbd86', '#7fcc95')[i], seg=12)
a.done()

a = Asset('p_flowers')
for x, y, c in ((-.35, .1, '#ff9fb2'), (0, -.2, '#ffd166'), (.35, .12, '#c5a8ff'), (.1, .35, '#ff8f7a')):
    a.cyl(.03, .03, .3, (x, y, 0), '#6dbb66', seg=5)
    for k in range(5):
        t = k * 2 * math.pi / 5
        a.ball(.08, (x + math.cos(t) * .1, y + math.sin(t) * .1, .32), c, (1, 1, .6), seg=6)
    a.ball(.07, (x, y, .35), '#fff3b0', seg=6)
a.done()

a = Asset('p_bench')
for x in (-.7, .7):
    a.box((.14, .6, .45), (x, 0, 0), '#8a8f98', .04)
a.box((1.9, .65, .12), (0, 0, .43), '#e0a36c', .05)
a.box((1.9, .12, .55), (0, .3, .6), '#e0a36c', .05)
a.done()

a = Asset('p_lamp')
a.cyl(.2, .14, .2, (0, 0, 0), '#5a6b7a', seg=10); a.cyl(.07, .06, 2.7, (0, 0, .1), '#5a6b7a', seg=8)
a.ball(.32, (0, 0, 2.95), '#fff0b5', seg=12); a.cyl(.36, .1, .18, (0, 0, 3.15), '#5a6b7a', seg=12)
a.done()

a = Asset('p_busstop')
a.box((3.2, 1.3, .12), (0, 0, 0), '#d8cdbb', .05)
for x in (-1.4, 1.4):
    a.box((.12, .12, 2.4), (x, .45, .1), '#4f94d6', .03)
a.box((3.0, .08, 1.7), (0, .47, .55), GLASS, .03)
a.box((3.4, 1.5, .18), (0, .05, 2.45), '#4f94d6', .08)
a.box((2.2, .5, .12), (0, .15, .55), '#ffd166', .05)
for x in (-.8, .8):
    a.box((.1, .4, .5), (x, .15, .1), '#8a8f98', .02)
a.cyl(.05, .05, 2.6, (2.0, -.2, 0), '#8a8f98', seg=8)
a.cyl(.42, .42, .1, (2.0, -.15, 2.75), '#4f94d6', seg=18, rot=(90, 0, 0))
a.box((.42, .05, .26), (2.0, -.3, 2.64), WHITE, .05)
a.done()

a = Asset('p_bus')
a.box((4.6, 1.8, 1.75), (0, 0, .38), '#5aa2ea', .35, seg=3)
a.box((4.62, 1.82, .3), (0, 0, .72), WHITE, .1)
for i in range(4):
    a.box((.8, 1.86, .68), (-1.55 + i * .98, 0, 1.2), GLASS, .1)
a.box((.1, 1.4, .75), (2.28, 0, 1.12), GLASS, .04)
for x in (-1.45, 1.45):
    for y in (-.82, .82):
        a.cyl(.4, .4, .26, (x, y + .13, .4), '#3a3f4a', seg=16, rot=(90, 0, 0))
        a.cyl(.18, .18, .3, (x, y + .15, .4), '#e8edf2', seg=10, rot=(90, 0, 0))
for y in (-.6, .6):
    a.ball(.14, (2.28, y, .75), '#fff0b5', seg=8)
a.done()

a = Asset('p_fountain')
a.cyl(1.9, 1.8, .45, (0, 0, 0), '#e9e1d2', seg=28); a.cyl(1.55, 1.55, .06, (0, 0, .42), '#8fd6f0', seg=28)
a.cyl(.3, .22, 1.0, (0, 0, .4), '#e9e1d2', seg=12); a.cyl(.3, .85, .28, (0, 0, 1.3), '#e9e1d2', seg=20)
a.cyl(.72, .72, .05, (0, 0, 1.55), '#a9e2f2', seg=20); a.ball(.26, (0, 0, 1.8), '#e8fbff', (1, 1, 1.5), seg=10)
a.done()

a = Asset('p_cloud')
for x, y, z, r in ((0, 0, 0, 1.1), (1.1, 0, -.15, .8), (-1.15, 0, -.15, .85), (.45, 0, .55, .8), (-.5, .1, .4, .7)):
    a.ball(r, (x, y, z), WHITE, (1, .75, .8), seg=12)
a.done()

a = Asset('p_arrow')  # 오늘 갈 곳
a.cyl(.02, .75, .95, (0, 0, 0), '#ff8a1f', seg=20); a.cyl(.32, .32, .8, (0, 0, .9), '#ff8a1f', seg=16)
a.done()

# ── 사람 (키 약 2.3) ────────────────────────────────────────────────
HZ, HR = 1.62, .62  # 머리 가운데 높이, 반지름

a = Asset('c_head', painted=False)
a.ball(HR, (0, 0, HZ), 'skin', (1, .95, .94), seg=24)
for s in (-1, 1):
    a.ball(.13, (s * .6, .02, HZ - .06), 'skin', seg=10)
    a.ball(.075, (s * .22, -.565, HZ - .03), 'dark', (1, .5, 1.35), seg=10)
    a.ball(.024, (s * .22 + .025, -.605, HZ + .02), 'white', seg=6)
    a.ball(.1, (s * .37, -.49, HZ - .19), 'blush', (1.1, .35, .65), seg=8)
a.ring(.095, .02, (0, -.572, HZ - .15), 'dark', (90, 0, 0), 205, 335, 8, 6)
a.done()

a = Asset('c_body', painted=False)
a.cyl(.4, .27, .62, (0, 0, .5), 'top', seg=20)
a.ball(.4, (0, 0, .52), 'top', (1, 1, .35), seg=20)
a.ball(.28, (0, 0, 1.1), 'top', (1, .95, .5), seg=16)
a.ring(.2, .055, (0, -.02, 1.13), 'white', seg=16)
a.ball(.37, (0, 0, .47), 'pants', (1, 1, .55), seg=16)
a.done()

for s, n in ((-1, 'L'), (1, 'R')):
    # 화면에서 본 왼쪽(-x)이 L
    a = Asset('c_arm' + n, painted=False)
    a.cyl(.1, .125, .46, (s * .5, 0, .62), 'top', seg=10, rot=(0, s * -24, 0))
    a.ball(.125, (s * .315, 0, 1.03), 'top', seg=10)
    a.ball(.115, (s * .53, 0, .57), 'skin', seg=10)
    a.done((s * .3, 0, 1.03))
    a = Asset('c_leg' + n, painted=False)
    a.cyl(.13, .15, .38, (s * .17, 0, .12), 'pants', seg=12)
    a.ball(.17, (s * .17, -.05, .1), 'shoe', (1, 1.35, .62), seg=12)
    a.done((s * .17, 0, .46))


def cap(a, front=.2, back=-.25, r=.69, side=None):
    """머리에 씌운 껍질: 얼굴 쪽은 이마 위까지만, 뒤는 back 까지"""
    side = back if side is None else side

    def cut(p):
        if p.y < -.22:
            return p.z < front
        if p.y < .1:
            return p.z < side
        return p.z < back
    a.ball(r, (0, .03, HZ + .03), 'hair', (1, .97, .95), seg=28, cut=cut)


a = Asset('c_hair_short', painted=False)
cap(a, .24, -.3, side=0)
a.ball(.2, (-.24, -.5, HZ + .38), 'hair', (1.3, .5, .6), seg=10, rot=(0, 18, 0)); a.ball(.2, (.12, -.52, HZ + .4), 'hair', (1.4, .5, .55), seg=10, rot=(0, -12, 0))
a.ball(.13, (.05, .05, HZ + .68), 'hair', (.7, .7, 1.2), seg=8, rot=(0, 25, 0))
a.done()

a = Asset('c_hair_part', painted=False)
cap(a, .26, -.32, side=-.05)
a.ball(.3, (-.3, -.42, HZ + .33), 'hair', (1.0, .55, .7), seg=12, rot=(0, 38, 0)); a.ball(.34, (.25, -.42, HZ + .36), 'hair', (1.25, .55, .6), seg=12, rot=(0, -30, 0))
a.done()

a = Asset('c_hair_curly', painted=False)
cap(a, .28, -.25, side=0)
N = 46
for i in range(N):
    z = 1 - 1.35 * (i + .5) / N
    rr = math.sqrt(max(0, 1 - z * z)); t = i * 2.399963
    x, y = math.cos(t) * rr, math.sin(t) * rr
    if (y < -.3 and z < .5) or z < -.3:
        continue
    a.ball(.18, (x * .64, y * .62 + .03, HZ + .03 + z * .62), 'hair', seg=8)
a.done()

a = Asset('c_hair_bob', painted=False)
cap(a, .2, -.5, .7, side=-.45)
for s in (-1, 1):
    a.ball(.24, (s * .54, -.1, HZ - .26), 'hair', (.62, 1.1, 1.5), seg=12)
a.ball(.42, (0, -.36, HZ + .34), 'hair', (1.15, .6, .42), seg=14)
a.done()

a = Asset('c_hair_long', painted=False)
cap(a, .24, -.5, .7, side=-.45)
for s in (-1, 1):
    a.ball(.22, (s * .55, .0, HZ - .42), 'hair', (.6, 1.1, 2.3), seg=12)
a.ball(.56, (0, .3, HZ - .45), 'hair', (1.02, .5, 1.35), seg=16)
a.ball(.3, (-.26, -.42, HZ + .34), 'hair', (1.1, .5, .6), seg=12, rot=(0, 30, 0)); a.ball(.3, (.26, -.42, HZ + .34), 'hair', (1.1, .5, .6), seg=12, rot=(0, -30, 0))
a.done()

a = Asset('c_hair_pony', painted=False)
cap(a, .24, -.3, side=-.05)
a.ball(.36, (0, -.38, HZ + .36), 'hair', (1.25, .55, .42), seg=12)
a.ball(.13, (0, .66, HZ + .3), 'tie', seg=10)
a.ball(.27, (0, .86, HZ - .02), 'hair', (.85, .8, 1.6), seg=12, rot=(-16, 0, 0))
a.done()

for kind, mat, r in (('round', 'dark', .024), ('thin', 'gold', .015)):
    a = Asset('c_glasses_' + kind, painted=False)
    for s in (-1, 1):
        a.ring(.165, r, (s * .22, -.61, HZ - .03), mat, (90, 0, 0), seg=18, side=6)
        a.box((r * 1.6, .55, r * 1.6), (s * .5, -.32, HZ - .02), mat, 0, rot=(0, 0, s * 17))
    a.box((.13, r * 1.6, r * 1.6), (0, -.62, HZ - .02), mat, 0)
    a.done()
a = Asset('c_glasses_square', painted=False)
for s in (-1, 1):
    for dx, dz, w, h in ((0, .13, .36, .045), (0, -.13, .36, .045), (-.16, 0, .045, .3), (.16, 0, .045, .3)):
        a.box((w, .045, h), (s * .22 + dx, -.61, HZ - .03 + dz - h / 2), 'dark', .01)
    a.box((.04, .55, .04), (s * .5, -.32, HZ - .02), 'dark', 0, rot=(0, 0, s * 17))
a.box((.1, .04, .04), (0, -.62, HZ - .03), 'dark', 0)
a.done()

os.makedirs(os.path.dirname(OUT), exist_ok=True)
want = dict(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True, export_animations=False,
            export_texcoords=False, export_normals=True, export_materials='EXPORT', export_vertex_color='MATERIAL',
            export_cameras=False, export_lights=False)
known = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
bpy.ops.export_scene.gltf(**{k: v for k, v in want.items() if k in known})
print('TOWN_OK', OUT, round(os.path.getsize(OUT) / 1024), 'KB', len(bpy.data.objects), 'objects',
      sum(len(o.data.polygons) for o in bpy.data.objects), 'faces')
