# 도우미 '해봇' 만들기 (Blender 5.x, 창 없이 실행)
#   & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --factory-startup --python scripts/blender/build_haebot.py -- <나올 폴더> [bot,hand,bell,strap] [--quick]
# - 로고 속 웃는 해를 닮은 작은 로봇. 모두 직접 만든 모형 (바깥 그림·모형 없음)
# - bot  : 자세마다 8컷씩 그려 <폴더>/bot_<자세>_<번호>.png → scripts/blender/pack_haebot.py 가 한 장으로 묶음
# - hand : 눌러 보이는 손 / bell : 하차벨(꺼짐·켜짐) / strap : 손잡이 고리(strap.glb, three.js 가 흔들어 줌)
# - 교실 컴퓨터에서 가볍게 돌아가도록 게임에서는 미리 그린 그림을 씀
import bpy
import math
import os
import sys
from mathutils import Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(ARGS[0])
WHAT = ARGS[1].split(',') if len(ARGS) > 1 and not ARGS[1].startswith('--') else ['bot', 'hand', 'bell', 'strap']
QUICK = '--quick' in ARGS
os.makedirs(OUT, exist_ok=True)


def lin(h):
    h = h.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


_mats = {}


def mat(name, color, rough=.35, coat=.35, emit=0, metal=0, sss=0):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .12
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (.2, .1, .05)
    if emit:
        b.inputs['Emission Color'].default_value = lin(color)
        b.inputs['Emission Strength'].default_value = emit
    _mats[name] = m
    return m


def smooth(o, m, parent=None):
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.materials.clear()
    o.data.materials.append(m)
    if parent:
        o.parent = parent
    return o


def empty(name, at=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = at
    if parent:
        o.parent = parent
    return o


def ball(m, at, scale, parent=None, rot=(0, 0, 0), seg=64):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=1)
    o = bpy.context.object
    o.scale = scale if hasattr(scale, '__len__') else (scale,) * 3
    o.location = at
    o.rotation_euler = [math.radians(a) for a in rot]
    return smooth(o, m, parent)


def ring(m, at, major, minor, parent=None, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=96, minor_segments=24)
    o = bpy.context.object
    o.location = at
    o.rotation_euler = [math.radians(a) for a in rot]
    o.scale = scale
    return smooth(o, m, parent)


def tube(m, pts, r, parent=None, taper=None):
    """점들을 잇는 둥근 관 (양 끝이 둥긂). taper = 점마다 굵기 배수"""
    c = bpy.data.curves.new('tube', 'CURVE')
    c.dimensions = '3D'
    c.bevel_depth = r
    c.bevel_resolution = 8
    c.use_fill_caps = True
    s = c.splines.new('POLY')
    s.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        s.points[i].co = (*p, 1)
        s.points[i].radius = taper[i] if taper else 1
    o = bpy.data.objects.new('tube', c)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(m)
    if parent:
        o.parent = parent
    for k, p in ((0, pts[0]), (-1, pts[-1])):
        ball(m, p, r * (taper[k] if taper else 1), parent, seg=24)
    return o


def box(m, at, size, bevel, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.location = at
    o.rotation_euler = [math.radians(a) for a in rot]
    b = o.modifiers.new('b', 'BEVEL')
    b.width = bevel
    b.segments = 8
    return smooth(o, m, parent)


def light(kind, at, energy, size, color='#ffffff', aim=(0, 0, 0)):
    d = bpy.data.lights.new('l', kind)
    d.energy = energy
    d.color = lin(color)[:3]
    if kind == 'AREA':
        d.size = size
    o = bpy.data.objects.new('l', d)
    bpy.context.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    return o


def stage(w, h, cam_at, aim, scale, samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 10 if QUICK else samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 5
    sc.render.film_transparent = True
    sc.render.resolution_x = w // 2 if QUICK else w
    sc.render.resolution_y = h // 2 if QUICK else h
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.render.use_persistent_data = True
    w0 = bpy.data.worlds.new('w')
    sc.world = w0
    w0.use_nodes = True
    bg = next(n for n in w0.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = lin('#eaf3ff')
    bg.inputs[1].default_value = .62
    cam = bpy.data.cameras.new('c')
    cam.type = 'PERSP'
    cam.lens = 90
    o = bpy.data.objects.new('c', cam)
    bpy.context.collection.objects.link(o)
    o.location = cam_at
    o.rotation_euler = (Vector(aim) - Vector(cam_at)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = o
    light('AREA', (-3.2, -4.2, 4.6), 330, 3.2, '#fff4e0', aim)
    light('AREA', (4.2, -3.4, 1.8), 95, 3.5, '#dfeeff', aim)
    light('AREA', (1.5, 3.4, 4.2), 240, 2.2, '#ffffff', aim)
    return sc


def shot(name):
    bpy.context.scene.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)


# ── 해봇 ───────────────────────────────────────────────────────────────
HA, HB, HC = .64, .56, .585  # 머리 타원 (가로, 앞뒤, 세로)


def face_y(x, z, lift=0):
    return -HB * math.sqrt(max(.0, 1 - (x / HA) ** 2 - (z / HC) ** 2)) - lift


def mitten(parent, side, point=False):
    """떠다니는 장갑 손. side: 1 = 화면 오른쪽"""
    white = mat('glove', '#fffaf0', .5, .15)
    orange = mat('orange', '#ff8a1f', .35, .4)
    ball(white, (0, 0, 0), (.155, .115, .165), parent)
    if point:
        tube(white, [(0, -.02, .1), (0, -.03, .2), (0, -.035, .30)], .058, parent)  # 가리키는 손가락
        for i in (-1, 0, 1):
            ball(white, (.052 * (i + .9), -.085, .075), (.045, .05, .055), parent, seg=32)
    else:
        for i, a in enumerate((-24, -2, 20)):
            r = math.radians(a)
            tube(white, [(math.sin(r) * .09, -.01, math.cos(r) * .09), (math.sin(r) * .2, -.02, math.cos(r) * .2)], .056, parent)
    tube(white, [(-.09 * side, -.02, -.02), (-.185 * side, -.05, .06)], .052, parent)  # 엄지 (몸 쪽)
    ring(orange, (0, 0, -.15), .105, .045, parent, scale=(1, .82, 1))
    return parent


def build_bot():
    clear()
    yellow = mat('yellow', '#ffc62e', .38, .45, sss=.08)
    orange = mat('orange', '#ff8a1f', .35, .4)
    cream = mat('cream', '#fff7e8', .4, .3)
    brown = mat('brown', '#46230c', .18, .8)
    white = mat('shine', '#ffffff', .2, 0, emit=1.4)
    blush = mat('blush', '#ff8063', .65, 0)
    wine = mat('wine', '#7c2415', .5, .1)
    tongue = mat('tongue', '#ff7e69', .5, .2)
    glow = mat('glow', '#ffe08a', .6, 0, emit=2.2)
    grey = mat('seam', '#f1dcc0', .5, .1)

    root = empty('root')
    head = empty('head', (0, 0, 1.28), root)
    ball(yellow, (0, 0, 0), (HA, HB, HC), head, seg=96)
    # 얼굴 둘레: 크림색 테 + 로고처럼 도톰한 해살 열 개
    ring(cream, (0, .1, 0), .625, .075, head, rot=(90, 0, 0), scale=(1.02, .935, 1.25))
    for i in range(10):
        a = math.tau * i / 10
        d = Vector((math.sin(a), 0, math.cos(a)))
        p0 = Vector((d.x * .75, .13, d.z * .70))
        tube(orange, [p0, p0 + d * .17], .1, head, taper=[1, .92])
    # 눈·볼·입
    parts = {'eyes': [], 'lids': [], 'mouth': None, 'smile': None}
    for s in (-1, 1):
        x, z = .205 * s, .075
        e = empty('eye', (x, face_y(x, z, -.012), z), head)
        e.rotation_euler = (0, 0, math.radians(17 * s))
        ball(brown, (0, 0, 0), (.082, .036, .118), e)
        ball(white, (-.026, -.033, .045), (.027, .012, .032), e, seg=24)
        ball(white, (.026, -.034, -.042), (.013, .008, .015), e, seg=24)
        parts['eyes'].append(e)
        lid = tube(brown, [((x + dx), face_y(x + dx, z - .02 + dz, .006), z - .02 + dz) for dx, dz in ((-.085, -.012), (-.05, .026), (0, .042), (.05, .026), (.085, -.012))], .019, head)
        parts['lids'].append(lid)
        bx, bz = .37 * s, -.095
        c = ball(blush, (bx, face_y(bx, bz, -.017), bz), (.082, .026, .052), head)
        c.rotation_euler = (0, 0, math.radians(38 * s))
    mouth = empty('mouth', (0, face_y(0, -.17, -.02), -.165), head)
    ball(wine, (0, 0, 0), (.115, .05, .085), mouth)
    ball(tongue, (0, -.012, -.042), (.07, .042, .036), mouth)
    parts['mouth'] = mouth
    n = 9
    pts = []
    for i in range(n):
        x = -.145 + .29 * i / (n - 1)
        z = -.195 + .075 * (x / .145) ** 2
        pts.append((x, face_y(x, z, .004), z))
    parts['smile'] = tube(brown, pts, .025, head)
    parts['smile_caps'] = [o for o in head.children if o.type == 'MESH' and o.name.startswith('Sphere') and abs(o.scale.x - .025) < 1e-6]
    parts['lid_caps'] = [o for o in head.children if o.type == 'MESH' and abs(o.scale.x - .019) < 1e-6]
    # 귀 (이어폰처럼)
    for s in (-1, 1):
        ball(cream, (.63 * s, .02, -.02), (.075, .15, .15), head)
        ball(orange, (.69 * s, .02, -.02), (.04, .085, .085), head)

    # 몸: 떠 있는 하얀 알 + 가슴의 작은 해 + 아래 불빛
    body = empty('body', (0, 0, .4), root)
    ball(cream, (0, 0, 0), (.36, .32, .345), body, seg=96)
    ring(orange, (0, 0, .262), .185, .04, body)
    ring(grey, (0, 0, -.06), .357, .008, body, scale=(1, .89, 1))
    ball(yellow, (0, -.31, .075), (.085, .025, .085), body)
    for i in range(8):
        a = math.tau * i / 8
        ball(orange, (math.sin(a) * .122, -.301 + .012 * abs(math.cos(a)), .075 + math.cos(a) * .122), (.021, .014, .021), body, seg=16)
    ring(orange, (0, 0, -.27), .17, .035, body)
    ball(glow, (0, 0, -.325), (.13, .13, .045), body)

    hands = {}
    for key, side in (('L', -1), ('R', 1)):
        h = empty('hand' + key, (.56 * side, -.1, .52), root)
        open_h = empty('open' + key, (0, 0, 0), h)
        mitten(open_h, side)
        point_h = empty('point' + key, (0, 0, 0), h)
        mitten(point_h, side, point=True)
        hands[key] = (h, open_h, point_h)
    return root, head, body, hands, parts


def show(o, on):
    for c in [o, *o.children_recursive]:
        c.hide_render = not on


def rad(*a):
    return [math.radians(x) for x in a]


def pose(bot, name, t):
    """t = 0..1 (한 바퀴). 모든 자세는 처음과 끝이 이어짐"""
    root, head, body, hands, parts = bot
    w = math.sin(t * math.tau)
    c = math.cos(t * math.tau)
    head.location = (0, 0, 1.28 + .012 * w)
    head.rotation_euler = rad(0, 1.5 * w, 0)
    body.location = (0, 0, .4 - .01 * w)
    body.rotation_euler = rad(0, 0, 0)
    root.rotation_euler = rad(0, 0, 0)
    root.location = (0, 0, 0)
    talk = 0
    blink = False
    pointing = {'L': False, 'R': False}
    L, R = [.60, -.12, .50], [.60, -.12, .50]  # 몸에서 떨어진 거리, 앞뒤, 높이
    lr, rr = [0, -14, 0], [0, 14, 0]
    if name == 'idle':
        blink = t == .625
        L[2] += .02 * w
        R[2] += .02 * w
    elif name == 'talk':
        talk = (.35, .8, 1, .55, .2, .75, .95, .5)[round(t * 8) % 8]
        head.rotation_euler = rad(-3 + 2 * w, 3 * c, 4 * w)
        R = [.66, -.26, .74 + .05 * w]
        rr = [10, 26 + 10 * c, 0]
        L[2] += .02 * c
        blink = t == .75
    elif name == 'wave':
        talk = .75
        head.rotation_euler = rad(-4, 5 + 1.5 * w, 0)
        R = [.84 + .05 * w, -.2, 1.16]
        rr = [0, 12 + 22 * w, 0]
    elif name == 'point':
        talk = (.35, .8, 1, .55, .2, .75, .95, .5)[round(t * 8) % 8]
        root.rotation_euler = rad(0, 0, 16)
        root.location = (-.12, 0, 0)
        head.rotation_euler = rad(-2 + 1.5 * w, 2 * c, 8)
        R = [.70 + .03 * w, -.3, .80]
        rr = [0, 82, 0]
        pointing['R'] = True
    elif name == 'cheer':
        talk = 1
        k = abs(w)
        head.location.z += .07 * k
        body.location.z += .05 * k
        head.rotation_euler = rad(-8, 5 * c, 0)
        L = [.74, -.14, 1.24 + .14 * k]
        R = [.74, -.14, 1.24 + .14 * k]
        lr, rr = [0, -20, 0], [0, 20, 0]
    elif name == 'fly':  # 옆으로 슝 (화면 오른쪽으로 기울어 날아감)
        root.rotation_euler = rad(0, 17 + 2 * w, 32)
        head.rotation_euler = rad(0, 4 * w, 8)
        body.location.x -= .07
        L = [.68, .02, .34 + .03 * w]
        R = [.5, .1, .30 - .03 * w]
        lr, rr = [0, 60, 0], [0, 72, 0]
        talk = .5
    for key, p, r, side in (('L', L, lr, -1), ('R', R, rr, 1)):
        h, op, po = hands[key]
        h.location = (p[0] * side, p[1], p[2])
        h.rotation_euler = rad(*r)
        show(op, not pointing[key])
        show(po, pointing[key])
    parts['mouth'].scale = (.75 + .3 * talk, 1, max(.12, talk))
    show(parts['mouth'], talk > 0)
    for o in [parts['smile'], *parts['smile_caps']]:
        o.hide_render = talk > 0
    for e in parts['eyes']:
        show(e, not blink)
    for o in [*parts['lids'], *parts['lid_caps']]:
        o.hide_render = not blink


if 'bot' in WHAT:
    bot = build_bot()
    stage(400, 440, (0, -9.4, 1.5), (0, 0, 1.1), 1, 36)
    bpy.context.scene.camera.data.lens = 131
    for name in ('idle', 'talk', 'wave', 'point', 'cheer', 'fly'):
        for i in ((2,) if QUICK else range(8)):
            pose(bot, name, i / 8)
            shot(f'bot_{name}_{i}.png')

if 'hand' in WHAT:  # 눌러 보이는 손: 손가락 끝이 그림 왼쪽 위
    clear()
    h = empty('h', (0, 0, 0))
    h.rotation_euler = rad(28, -34, 0)
    mitten(h, 1, point=True)
    stage(320, 320, (0, -6, .5), (0, 0, .03), 1, 64)
    bpy.context.scene.camera.data.lens = 210
    shot('hand.png')

if 'bell' in WHAT:  # 하차벨: 기둥에 붙은 빨간 단추 (꺼짐 / 켜짐)
    for on in (0, 1):
        clear()
        _mats.pop('red', None)
        grey = mat('bellcase', '#6d737c', .42, .3, metal=.25)
        dark = mat('belldark', '#30343b', .5, .2)
        rim = mat('bellrim', '#c9ced6', .25, .3, metal=.7)
        red = mat('red', '#ff2a24' if on else '#c01216', .22, .7, emit=1.5 if on else .06)
        root = empty('r')
        box(grey, (0, 0, 0), (.82, .3, 1.34), .16, root)
        box(dark, (0, -.13, 0), (.66, .08, 1.16), .1, root)
        ring(rim, (0, -.19, 0), .275, .035, root, rot=(90, 0, 0))
        ball(red, (0, -.17 + (.035 if on else 0), 0), (.255, .125, .255), root, seg=96)
        for z in (-.5, .5):
            ball(rim, (0, -.17, z), (.035, .02, .035), root, seg=24)
        stage(300, 460, (.7, -8, .9), (0, 0, 0), 1, 64)
        bpy.context.scene.camera.data.lens = 190
        shot(f'bell_{"on" if on else "off"}.png')

if 'strap' in WHAT:  # 손잡이 고리: 매달린 점이 (0,0,0), 아래로 늘어짐
    clear()
    bpy.context.scene.world = None
    strap = mat('strap', '#2c3036', .6, .1)
    clip = mat('clip', '#f0b52a', .4, .3)
    grip = mat('grip', '#23262b', .38, .4)
    root = empty('strap')
    ring(clip, (0, 0, 0), .034, .011, root, rot=(90, 0, 0))
    box(strap, (0, 0, -.13), (.034, .008, .22), .004, root)
    box(clip, (0, 0, -.035), (.044, .018, .03), .006, root)
    box(clip, (0, 0, -.235), (.04, .016, .03), .006, root)
    a, b = .062, .125  # 세모 손잡이
    pts = [(0, 0, -.25), (.02, 0, -.262), (a, 0, -.25 - b + .012), (a - .012, 0, -.25 - b), (-a + .012, 0, -.25 - b), (-a, 0, -.25 - b + .012), (-.02, 0, -.262), (0, 0, -.25)]
    tube(grip, pts, .0095, root)
    for o in list(bpy.data.objects):
        if o.type == 'CURVE':
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.select_all(action='DESELECT')
            o.select_set(True)
            bpy.ops.object.convert(target='MESH')
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
        d = o.modifiers.new('d', 'DECIMATE')
        d.ratio = .16
        bpy.ops.object.modifier_apply(modifier='d')
    for o in meshes:
        o.select_set(True)
    root.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'strap.glb'), export_format='GLB', use_selection=True, export_yup=True)
print('HAEBOT DONE')
