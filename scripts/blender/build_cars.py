# 횡단보도 앞을 지나가는 차 (Blender 5.x, 창 없이 실행)
#   & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --factory-startup --python scripts/blender/build_cars.py -- <나올 폴더> [--quick]
#   python scripts/blender/pack_cars.py <나올 폴더> public/images/scenes/v4
# - 차체는 식으로 만든 매끈한 면(초타원 단면을 이어 붙임) 하나에 창·문·등을 면마다 색칠. 모두 직접 만든 모형, 실제 차 이름·상표 없음
# - 보는 쪽: 인도에 선 사람 눈높이. 앞이 왼쪽 (오른쪽으로 달릴 때는 게임에서 좌우로 뒤집음)
import bpy
import math
import os
import sys
from mathutils import Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(ARGS[0])
QUICK = '--quick' in ARGS
os.makedirs(OUT, exist_ok=True)
FINE = 1 if QUICK else 2


def lin(h):
    h = h.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def mat(name, color, rough=.3, coat=.6, emit=0, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .08
    if emit:
        b.inputs['Emission Color'].default_value = lin(color)
        b.inputs['Emission Strength'].default_value = emit
    return m


def curve(points):
    """(x, 값) 점들을 부드럽게 잇는 함수 (단조 3차 보간)"""
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    n = len(xs)
    d = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(n - 1)]
    m = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) for i in range(1, n - 1)] + [d[-1]]

    def f(x):
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        i = next(k for k in range(n - 1) if x <= xs[k + 1])
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        return (ys[i] * (1 + 2 * t) * (1 - t) ** 2 + m[i] * h * t * (1 - t) ** 2 + ys[i + 1] * t * t * (3 - 2 * t) + m[i + 1] * h * t * t * (t - 1))
    return f


def spow(v, p):
    return math.copysign(abs(v) ** p, v)


def loop(n, p, q):
    """둥근 네모(초타원) 둘레를 고르게 나눈 점들 (가로 -1~1, 세로 -1~1)"""
    raw = [(spow(math.cos(a), p), spow(math.sin(a), q)) for a in (math.tau * k / 6000 for k in range(6001))]
    far = [0]
    for a, b in zip(raw, raw[1:]):
        far.append(far[-1] + math.dist(a, b))
    out, i = [], 0
    for k in range(n):
        want = far[-1] * k / n
        while far[i + 1] < want:
            i += 1
        t = (want - far[i]) / ((far[i + 1] - far[i]) or 1)
        out.append((raw[i][0] + (raw[i + 1][0] - raw[i][0]) * t, raw[i][1] + (raw[i + 1][1] - raw[i][1]) * t))
    return out


def surface(name, rings, paint, mats):
    """고리(점 목록)들을 이어 붙인 닫힌 면. paint(면 가운데 점) → 재질 번호"""
    n = len(rings[0])
    verts = [p for r in rings for p in r]
    faces = []
    for i in range(len(rings) - 1):
        for k in range(n):
            a = i * n + k
            b = i * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    faces.append(tuple(range(n))[::-1])
    faces.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for m in mats:
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
        p.material_index = paint(p.center)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def rounded(x, z, x0, x1, z0, z1, r):
    """둥근 네모까지의 거리 (안쪽이 음수)"""
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    qx = abs(x - cx) - (x1 - x0) / 2 + r
    qz = abs(z - cz) - (z1 - z0) / 2 + r
    return math.hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0) - r


WHEELS = (-1.27, 1.25)
R_WHEEL = .325
top = curve([(-2.02, .60), (-1.9, .74), (-1.5, .86), (-.95, .95), (0, .985), (1.2, 1.0), (1.75, .97), (1.98, .82), (2.02, .68)])
bottom = curve([(-2.02, .36), (-1.8, .27), (-1.2, .24), (1.2, .24), (1.8, .28), (2.02, .40)])
half = curve([(-2.02, .52), (-1.92, .70), (-1.6, .82), (-1, .865), (1, .87), (1.6, .83), (1.93, .74), (2.02, .56)])

# 위쪽 유리집: 높이마다 앞·뒤 끝 x와 반 너비
front = curve([(.86, -1.08), (1.0, -.86), (1.2, -.52), (1.38, -.2), (1.46, .02)])
back = curve([(.86, 1.86), (1.0, 1.80), (1.2, 1.66), (1.38, 1.46), (1.46, 1.24)])
side = curve([(.86, .80), (1.0, .775), (1.2, .715), (1.38, .64), (1.46, .56)])
Z_ROOF = 1.46


def body_paint(c):
    x, z = c.x, c.z
    for w in WHEELS:
        if math.hypot(x - w, z - R_WHEEL) < .395 and abs(c.y) > .3:
            return 1
    if z < .30:
        return 1
    if abs(c.y) > .45:
        for d in (-.80, .28, 1.24):  # 문 선
            lean = d + (.05 * (z - .6) if d != 1.24 else -.32 * max(0, .82 - z))
            if abs(x - lean) < .009 and .36 < z < 1.0:
                return 1
        if .355 < z < .372 and -.82 < x < 1.0:
            return 1
    if x < -1.62 and rounded(x, z, -2.1, -1.68, .63, .745, .05) < 0 and abs(c.y) > .30:
        return 2 if rounded(x, z, -2.1, -1.70, .645, .73, .04) < 0 else 1
    if x > 1.72 and rounded(x, z, 1.80, 2.1, .72, .89, .05) < 0 and abs(c.y) > .34:
        return 3 if rounded(x, z, 1.815, 2.1, .735, .875, .04) < 0 else 1
    if x < -1.9 and .42 < z < .54 and abs(c.y) < .42:
        return 1
    return 0


def glass_paint(c):
    x, z = c.x, c.z
    f, b = front(z), back(z)
    sidey = abs(c.y) / side(z)
    if sidey > .80:  # 옆 창 두 개 (가운데 기둥 = 검은 띠)
        lo = 1.015
        hi = 1.385
        for x0, x1 in ((f + .20, .255), (.315, b - .30)):
            d = rounded(x, z, x0, x1, lo, hi, .05)
            if d < 0:
                return 4 if d < -.014 else 1
        return 0
    if z < 1.40 and z > 1.0 and (x < f + .32 or x > b - .30):
        return 4
    return 0


def build(color):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    paint = mat('paint', color, .32, .8)
    dark = mat('dark', '#23262b', .55, .1)
    lamp = mat('lamp', '#fff4cf', .15, 1, emit=.55)
    tail = mat('tail', '#e23b32', .2, 1, emit=.25)
    glass = mat('glass', '#5d8296', .08, 1)
    rim = mat('rim', '#d6dbe0', .3, .5, metal=.35)
    mats = [paint, dark, lamp, tail, glass]

    m = 300 * FINE
    shape = loop(340 * FINE, .42, .42)
    rings = []
    for i in range(m + 1):
        x = -2.02 + 4.04 * i / m
        zt, zb, w = top(x), bottom(x), half(x)
        zc, h = (zt + zb) / 2, (zt - zb) / 2
        rings.append([(x, w * u, zc + h * v) for u, v in shape])
    surface('body', rings, body_paint, mats)

    m = 70 * FINE
    shape = loop(420 * FINE, .38, .5)
    rings = []
    for i in range(m + 1):
        z = .86 + (Z_ROOF - .86) * i / m
        x0, x1, w = front(z), back(z), side(z)
        rings.append([((x0 + x1) / 2 + (x1 - x0) / 2 * u, w * v, z) for u, v in shape])
    for i in range(1, 13):  # 지붕: 둥글게 오므려 닫음
        t = i / 12
        s = math.cos(t * math.pi / 2 * .985)
        z = Z_ROOF + .055 * math.sin(t * math.pi / 2)
        x0, x1, w = front(Z_ROOF), back(Z_ROOF), side(Z_ROOF)
        rings.append([((x0 + x1) / 2 + (x1 - x0) / 2 * s * u, w * s * v, z) for u, v in shape])
    surface('glass', rings, glass_paint, mats)

    for x in WHEELS:
        for s in (-1, 1):
            y = .79 * s
            bpy.ops.mesh.primitive_torus_add(major_radius=R_WHEEL - .085, minor_radius=.088, major_segments=96, minor_segments=24, location=(x, y, R_WHEEL), rotation=(math.pi / 2, 0, 0))
            bpy.context.object.data.materials.append(dark)
            bpy.ops.object.shade_smooth()
            bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=R_WHEEL - .10, depth=.12, location=(x, y + .012 * s, R_WHEEL), rotation=(math.pi / 2, 0, 0))
            o = bpy.context.object
            o.data.materials.append(rim)
            b = o.modifiers.new('b', 'BEVEL')
            b.width = .02
            b.segments = 4
            for k in range(5):  # 바퀴 살 사이 구멍
                a = math.tau * k / 5 + .3
                bpy.ops.mesh.primitive_uv_sphere_add(radius=.052, location=(x + math.cos(a) * .125, y + .072 * s, R_WHEEL + math.sin(a) * .125))
                q = bpy.context.object
                q.scale = (1, .25, 1)
                q.data.materials.append(dark)
    for x in (-.02, 1.03):  # 손잡이
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -.875, .845))
        o = bpy.context.object
        o.scale = (.17, .035, .032)
        o.data.materials.append(paint)
        b = o.modifiers.new('b', 'BEVEL')
        b.width = .3
        b.segments = 5
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(-.62, -.93, 1.03))  # 옆거울
    o = bpy.context.object
    o.scale = (.10, .085, .07)
    o.data.materials.append(paint)
    bpy.ops.object.shade_smooth()


def light(at, energy, size, color, aim=(0, 0, .7)):
    d = bpy.data.lights.new('l', 'AREA')
    d.energy = energy
    d.size = size
    d.color = lin(color)[:3]
    o = bpy.data.objects.new('l', d)
    bpy.context.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()


def stage():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 12 if QUICK else 48
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 4
    sc.render.film_transparent = True
    sc.render.resolution_x = 560 if QUICK else 1120
    sc.render.resolution_y = 240 if QUICK else 480
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = lin('#e9f1f7')
    bg.inputs[1].default_value = .75
    cam = bpy.data.cameras.new('c')
    cam.lens = 74
    o = bpy.data.objects.new('c', cam)
    bpy.context.collection.objects.link(o)
    at, aim = Vector((-.25, -9.4, 1.55)), Vector((0, 0, .73))
    o.location = at
    o.rotation_euler = (aim - at).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = o
    light((-3.5, -5, 6), 430, 4, '#fff2da')
    light((4, -4, 2), 120, 4, '#dcecff')
    light((0, 4, 5), 150, 3, '#ffffff')


for i, color in enumerate(('#f4efe4', '#7db4bd', '#e88b5a')):
    build(color)
    stage()
    bpy.context.scene.render.filepath = os.path.join(OUT, f'car_{i}.png')
    bpy.ops.render.render(write_still=True)
    print('차', i, '끝')
